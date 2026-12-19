"use client"

import { useState } from "react"
import type { checkBroker, getExecStatus } from "@/lib/terminal/exec"
import { MAX_OPEN_RISK_PCT, MAX_US_RISK_PCT, RISK_PCT } from "@/lib/terminal/exec-calc"
import { fmt, fmtSigned, postJson, tone, useApi } from "./ui"

type Status = Awaited<ReturnType<typeof getExecStatus>>
type Check = Awaited<ReturnType<typeof checkBroker>>
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
const KIND: Record<string, [string, string]> = {
  open: ["Ouverture", "t-up"], close: ["Fermeture", "t-amber"], gone: ["Stop courtier", "t-amber"], missed: ["Manquée", "t-dim"],
  skip: ["Ignorée", "t-dim"], trail: ["Stop suiveur", "t-dim"], error: ["Erreur", "t-down"], info: ["Info", "t-dim"],
}

const HB: Record<string, [string, string]> = { ok: ["fait", "t-up"], attente: ["attendu ce soir", "t-dim"], "manqué": ["MANQUÉ : aucune trace de passage, vérifier les tâches planifiées", "t-down"], "arrêt": ["non fait (arrêt d'urgence)", "t-amber"] }
const rr = (v: number | null) => (v == null ? "—" : `${fmtSigned(v, 2)} R`)

/** Contrôles de niveau professionnel : passage du soir, rapprochement modèle / courtier, exposition, résultat réel face au modèle. */
function Controls({ s }: { s: Status }) {
  const [label, cls] = HB[s.heartbeat.state]
  const issues = s.issues ?? []
  const errs = issues.filter((i) => i.level === "error").length
  return (
    <div style={{ marginTop: 6 }}>
      <div className="t-h">Contrôles</div>
      <table className="t-table"><tbody>
        <tr><td className="l">Passage du soir du {s.heartbeat.asOf ?? "—"}</td><td className={`l ${cls}`}>{label}{s.heartbeat.at ? ` (${when(s.heartbeat.at)})` : ""}</td></tr>
        <tr><td className="l">Modèle contre courtier</td><td className={`l ${s.issues == null ? "t-dim" : errs ? "t-down" : issues.length ? "t-amber" : "t-up"}`}>
          {s.issues == null ? "indisponible" : !issues.length ? "tout correspond" : issues.map((i, k) => <div key={k}>{i.epic} : {i.text}</div>)}
        </td></tr>
        <tr><td className="l">Contrôle des prix avant ordre</td><td className="l t-dim">ordre bloqué si le prix de Capital.com s&apos;écarte de plus de 5 % de celui du modèle</td></tr>
        <tr><td className="l">Exposition nette par devise (en positions ≈ R)</td><td className="l">{s.exposure.length ? s.exposure.map((e) => <span key={e.ccy} style={{ marginRight: 10 }}><b className="t-amber">{e.ccy}</b> <span className={tone(e.net)}>{fmtSigned(e.net, 0)}</span> <span className="t-dim">(brut {e.gross})</span></span>) : <span className="t-dim">aucune position</span>}</td></tr>
        <tr><td className="l">Risque initial des positions robot</td><td className="l">{s.openRisk.positions === 0 ? <b className="t-dim">0,00 {s.broker?.currency ?? ""}</b> : s.openRisk.known ? <><b className="t-amber">{fmt(s.openRisk.total, 2)} {s.broker?.currency ?? ""}</b> sur {s.openRisk.known} position(s)</> : <span className="t-dim">indisponible</span>}{s.openRisk.unknown > 0 ? <span className="t-amber"> · {s.openRisk.unknown} ancienne(s) position(s) sans montant enregistré</span> : null}<span className="t-dim"> · budget à l&apos;ouverture, avant frais; le stop suiveur peut l&apos;avoir réduit.</span></td></tr>
        <tr><td className="l">Résultat réel face au modèle</td><td className="l">{s.live.compared ? <>réel <b className={tone(s.live.live)}>{rr(s.live.live)}</b> contre modèle {rr(s.live.model)} par trade, écart <b className={tone(s.live.gap)}>{rr(s.live.gap)}</b> sur {s.live.compared} trade(s){s.live.estimated ? <span className="t-dim"> ({s.live.estimated} sortie(s) au stop estimée(s))</span> : null}</> : <span className="t-dim">aucun trade fermé pour l&apos;instant</span>}</td></tr>
      </tbody></table>
      {s.live.recent.length > 0 && (
        <table className="t-table" style={{ marginTop: 4 }}><thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Fermé</th><th>Réel</th><th>Modèle</th><th className="l">Sortie</th></tr></thead><tbody>
          {s.live.recent.map((x) => <tr key={x.key + x.closedAt}><td className="l t-amber">{x.epic}</td><td className="l">{x.key.split("|")[1]}</td><td>{when(x.closedAt)}</td><td className={tone(x.liveR)}>{rr(x.liveR)}{x.estimated ? "*" : ""}</td><td className={tone(x.modelR)}>{rr(x.modelR)}</td><td className="l t-dim">{x.reason}</td></tr>)}
        </tbody></table>
      )}
    </div>
  )
}

/** Exécution du robot sur le compte démo Capital.com : état, arrêt d'urgence, positions, journal des ordres et écart de prix. */
export function ExecSection() {
  const { data: s, error, reload } = useApi<Status>("/api/terminal/exec", 120_000)
  const [check, setCheck] = useState<Check | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const act = async (action: "pause" | "resume" | "check" | "closeAll" | "retry" | "rearm") => {
    if (action === "rearm" && !confirm("Réarmer l'arrêt automatique ? Le robot recommencera à ouvrir des positions, et la baisse sera mesurée à partir du solde actuel.")) return
    if (action === "closeAll" && !confirm("Fermer toutes les positions ouvertes par le robot sur le compte démo et activer l'arrêt d'urgence ?")) return
    if (action === "retry" && !confirm(`Ouvrir maintenant, sur le compte démo, les positions que le robot tient encore mais que Capital.com a refusées ? Entrée en retard (prix différent du modèle), même stop que le modèle, ${RISK_PCT.toLocaleString("fr-FR")} % de risque.`)) return
    setBusy(true); setMsg(null)
    try {
      const r = await postJson<Check & { closed?: number; left?: number; candidates?: number; opened?: number }>("/api/terminal/exec", { action })
      if (action === "check") setCheck(r)
      if (action === "closeAll") setMsg(`${r.closed ?? 0} position(s) fermée(s)${r.left ? `, ${r.left} en échec` : ""}.`)
      if (action === "retry") setMsg(r.candidates ? `Rattrapage : ${r.opened ?? 0} position(s) ouverte(s) sur ${r.candidates} (détail dans le journal).` : "Rattrapage : aucune position refusée que le robot tienne encore.")
      reload()
    } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) }
  }
  if (error) return <div className="t-box t-down">Exécution démo : {error}</div>
  if (!s) return <div className="t-box t-dim">Exécution démo : chargement…</div>
  const c = s.config
  return (
    <div className="t-box" style={{ marginBottom: 8 }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b>Exécution sur compte démo (Capital.com)</b>
        <span className="t-row">
          {c.configured && (s.paused
            ? <button className="t-btn primary" disabled={busy} onClick={() => act("resume")}>Réactiver</button>
            : <button className="t-btn danger" disabled={busy} onClick={() => act("pause")}>Arrêt d&apos;urgence</button>)}
          {c.configured && <button className="t-btn" disabled={busy} onClick={() => act("check")}>Vérifier la connexion</button>}
          {c.configured && !s.paused && s.log.some((e) => e.kind === "error" && e.text.startsWith("ouverture impossible")) && <button className="t-btn" disabled={busy} onClick={() => act("retry")}>Rattraper les ordres refusés</button>}
          {c.configured && s.deals.length > 0 && <button className="t-btn danger" disabled={busy} onClick={() => act("closeAll")}>Tout fermer</button>}
        </span>
      </div>
      {!c.configured ? (
        <p className="t-amber" style={{ margin: "4px 0" }}>
          {c.refusedEnv ? "CAPITAL_ENV doit valoir « demo » : l'exécution réelle n'est pas activée." : <>Pas encore configurée. Sur Vercel, ajoute : {c.missing.join(", ")} (CAPITAL_ENV = demo). Les identifiants sont ceux de la clé API du compte démo.</>}
        </p>
      ) : (
        <p className="t-dim" style={{ margin: "4px 0" }}>
          {s.paused ? <b className="t-down">Arrêt d&apos;urgence actif{s.pausedAt ? ` depuis le ${when(s.pausedAt)}` : ""} : aucun ordre n&apos;est passé. </b> : <b className="t-up">Active. </b>}
          Chaque soir de séance, juste après la clôture de New York (dimanche soir pour les signaux du vendredi), le robot ouvre ses nouvelles positions avec un stop garanti posé chez le courtier (obligatoire en France), ferme celles qu&apos;il quitte et remonte le stop suiveur. Risque : {fmt(s.riskPct, 2)} % du solde démo par trade. Jamais d&apos;entrée en retard, un seul passage par soir. <b>Forex : les 13 règles sont suivies sans argent (aucun nouvel ordre depuis le 19/12/2026)</b> ; une position forex déjà ouverte va jusqu&apos;à sa sortie normale. Plafonds de risque : {MAX_OPEN_RISK_PCT} % du solde au total (robot + actions), dont {MAX_US_RISK_PCT} % au plus sur les actions américaines (Nasdaq, S&amp;P 500, actions US) ; au-delà, le trade est noté dans le journal sans être ouvert.
        </p>
      )}
      {c.configured && (s.halt
        ? <p className="t-down" style={{ margin: "4px 0" }}><b>Arrêt automatique actif depuis le {when(s.halt.at)}</b> : le compte a baissé de {fmt(s.halt.ddR, 1)} R depuis son plus haut (seuil {s.haltR} R). Plus aucune nouvelle position ; celles déjà ouvertes restent gérées avec leur stop. <button className="t-btn" disabled={busy} onClick={() => act("rearm")}>Réarmer</button></p>
        : s.ddR != null && <p className="t-dim" style={{ margin: "4px 0" }}>Arrêt automatique : baisse actuelle <b className={s.ddR >= s.haltR * 0.6 ? "t-down" : undefined}>{fmt(s.ddR, 1)} R</b> depuis le plus haut du compte, arrêt à {s.haltR} R (pire baisse du backtest). Il bloque les nouvelles positions, sans fermer celles en cours.</p>)}
      {msg && <p className="t-amber">{msg}</p>}
      {s.brokerError && <p className="t-down">Capital.com : {s.brokerError}</p>}
      {s.broker && (
        <div className="t-row" style={{ gap: 16, margin: "4px 0" }}>
          <span>Solde démo <b>{fmt(s.broker.balance, 2)} {s.broker.currency}</b></span>
          <span>Disponible <b>{fmt(s.broker.available, 2)}</b></span>
          <span>Positions du robot <b>{s.deals.length}</b>{s.broker.positions.some((p) => !p.robot) && <span className="t-dim"> (+ {s.broker.positions.filter((p) => !p.robot).length} manuelles, jamais touchées)</span>}</span>
          <span title="Prix obtenu face au prix du modèle, en R : positif = moins bon que le backtest">Écart de prix moyen <b className={tone(s.slippage.avgR == null ? null : -s.slippage.avgR)}>{s.slippage.avgR == null ? "—" : `${fmtSigned(s.slippage.avgR, 3)} R`}</b> <span className="t-dim">({s.slippage.n} ordre(s))</span></span>
        </div>
      )}
      {s.fees && (
        <div className="t-row" style={{ gap: 16, margin: "4px 0" }} title={`Mouvements du compte depuis le ${when(s.fees.from)} : ${Object.entries(s.fees.types).map(([k, v]) => `${k} ${fmtSigned(v, 2)}`).join(" · ") || "aucun"}`}>
          <span className="t-dim">Frais réels depuis la première ouverture :</span>
          <span>Stop garanti <b className={tone(s.fees.gsl)}>{fmtSigned(s.fees.gsl, 2)}</b></span>
          <span>Nuits <b className={tone(s.fees.swap)}>{fmtSigned(s.fees.swap, 2)}</b></span>
          <span>Résultats des trades <b className={tone(s.fees.trades)}>{fmtSigned(s.fees.trades, 2)}</b></span>
          <span className="t-dim">({s.fees.n} mouvement(s))</span>
        </div>
      )}
      {s.feesError && <p className="t-dim">Frais réels indisponibles : {s.feesError}</p>}
      {s.broker && s.broker.positions.length > 0 && (
        <table className="t-table"><thead><tr><th className="l">Marché</th><th className="l">Sens</th><th>Taille</th><th>Entrée</th><th>Stop chez Capital.com</th><th>Résultat latent</th><th className="l">Origine</th></tr></thead><tbody>
          {s.broker.positions.map((p) => <tr key={p.dealId}><td className="l t-amber">{p.epic}</td><td className={`l ${p.dir === 1 ? "t-up" : "t-down"}`}>{p.dir === 1 ? "Achat" : "Vente"}</td><td>{p.size}</td><td>{p.level}</td><td className={p.stopLevel == null ? "t-down" : undefined}>{p.stopLevel == null ? "AUCUN" : `${p.stopLevel}${p.guaranteed ? " (garanti)" : ""}`}</td><td className={tone(p.upl)}>{p.upl == null ? "—" : fmtSigned(p.upl, 2)}</td><td className="l t-dim">{p.robot ? "robot" : "manuelle"}</td></tr>)}
        </tbody></table>
      )}
      {c.configured && <Controls s={s} />}
      {check && (
        <div style={{ marginTop: 6 }}>
          <div className="t-h">Connexion OK · compte en {check.account.currency} · {check.markets.filter((m) => m.found).length}/{check.markets.length} marchés trouvés</div>
          <table className="t-table"><tbody>
            {check.markets.map((m) => <tr key={m.key}><td className="l">{m.key}</td><td className="l t-amber">{m.epic}</td><td className={`l ${m.found ? "" : "t-down"}`}>{m.found ? m.name : "introuvable : ce marché sera ignoré"}</td><td className="t-dim">{m.currency ?? ""}</td><td className="t-dim">{m.minSize != null ? `min ${m.minSize}` : ""}</td><td className="t-dim">{m.status ?? ""}</td></tr>)}
          </tbody></table>
        </div>
      )}
      {s.log.length > 0 && (
        <>
          <div className="t-h" style={{ marginTop: 6 }}>Journal des ordres</div>
          <table className="t-table"><tbody>
            {s.log.slice(0, 25).map((e, i) => (
              <tr key={i}>
                <td className="l t-dim">{when(e.at)}</td>
                <td className={`l ${KIND[e.kind]?.[1] ?? ""}`}>{KIND[e.kind]?.[0] ?? e.kind}</td>
                <td className="l t-amber">{e.market ?? e.epic ?? ""}</td>
                <td className="l t-dim">{e.label ?? ""}</td>
                <td>{e.size ?? ""}</td>
                <td>{e.fill ?? ""}</td>
                <td className={e.slipR == null ? "t-dim" : tone(-e.slipR)}>{e.slipR == null ? "" : `${fmtSigned(e.slipR, 3)} R`}</td>
                <td className="l" style={{ whiteSpace: "normal" }}>{e.text}</td>
              </tr>
            ))}
          </tbody></table>
        </>
      )}
    </div>
  )
}
