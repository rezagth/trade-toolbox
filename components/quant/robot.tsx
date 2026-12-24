"use client"

import { useMemo } from "react"
import type { BotState } from "@/lib/terminal/bot"
import type { getExecStatus } from "@/lib/terminal/exec"
import { DECISION, decisionFor } from "@/lib/terminal/exec-calc"
import { MARKETS } from "@/lib/terminal/bot-calc"
import { ErrorBox, fmt, fmtSigned, useApi } from "@/components/terminal/ui"
import { MARCHES_ATELIER, robotComplet } from "@/lib/quant/atelier"
import { croyance, eventail, garch, moments, regimes, rupture, sequentiel, tradesNecessaires, type TradeR } from "@/lib/quant/calc"
import { Attente, Bloc, C, Chiffre, Courbes, jourFr, pc, R, ton, useJours, Voyant } from "./kit"

export type Exec = Awaited<ReturnType<typeof getExecStatus>>
export const useBot = () => useApi<BotState>("/api/terminal/data/bot", 600_000)
export const useExec = () => useApi<Exec>("/api/terminal/exec", 120_000)
const SYM_ROBOT = MARCHES_ATELIER.filter((m) => m.robot).map((m) => m.sym)

/** Les 35 règles rejouées ici sur dix ans : sert de référence (moyenne, dispersion) et de réservoir pour les simulations. */
export function useRejeu() {
  const { D, pret, erreurs } = useJours(SYM_ROBOT)
  const l = useMemo(() => (Object.keys(D).length ? robotComplet(Object.fromEntries(MARCHES_ATELIER.map((m) => [m.id, D[m.sym]]).filter(([, d]) => (d as unknown[])?.length))) : []), [D])
  const trades = useMemo<TradeR[]>(() => l.flatMap((x) => x.trades).sort((a, b) => a.sortie.localeCompare(b.sortie)), [l])
  return { regles: l, trades, D, pret, erreurs, q: useMemo(() => moments(trades.map((t) => t.r)), [trades]) }
}
export const VERDICTS: Record<string, [string, string]> = { attendre: ["Trop tôt pour juger", "t-muted"], continuer: ["Continuer le test", "t-amber"], "arrêter": ["Arrêter : il ne se comporte pas comme prévu", "t-down"], "réel possible": ["Passage en réel envisageable", "t-up"] }

function Eventail({ r, mu, sd, h = 250 }: { r: number[]; mu: number; sd: number; h?: number }) {
  const n = Math.max(40, Math.ceil(r.length * 1.25)), e = eventail(n, mu, sd); let c = 0; const v: (number | null)[] = [0, ...r.map((x) => (c += x))]; while (v.length <= n) v.push(null)
  return <Courbes h={h} x={e.map((q) => `${q.k}`)} xf={(k) => `${k} trades`} f={(q) => `${fmt(q, 0)} R`} zero series={[{ nom: "Test réel", couleur: C[0], v }, { nom: "Attendu", couleur: C[1], v: e.map((q) => q.m), pointille: true }]} bandes={[{ bas: e.map((q) => q.bas), haut: e.map((q) => q.haut), couleur: C[1], nom: "9 fois sur 10 si le robot est sain" }]} />
}

// ─── Poste ───────────────────────────────────────────────────────────────────
export function Poste({ aller }: { aller: (v: string) => void }) {
  const bot = useBot(), ex = useExec(), rj = useRejeu(), d = bot.data, s = ex.data
  const vols = useMemo(() => MARKETS.map((m) => { const a = MARCHES_ATELIER.find((x) => x.id === m.key)!, j = rj.D[a.sym]; if (!j || j.length < 300) return { nom: m.name, x: null }; const r = j.slice(1).map((q, i) => Math.log(q.c / j[i].c)).slice(-1500), g = garch(r), h = regimes(r, 40); return { nom: m.name, x: g && h ? { v: g.demain, rap: g.demain / g.longue, p: h.maintenant } : null } }), [rj.D])
  const r = d ? [...d.closed].sort((a, b) => (a.exitDate ?? "").localeCompare(b.exitDate ?? "")).map((t) => t.r) : [], dec = d ? decisionFor(d.forward.trades, d.forward.exp) : null
  const erreurs = (s?.issues ?? []).filter((i) => i.level === "error").length
  const V: [string, boolean | null, string][] = s ? [
    ["Exécution démo", s.config.configured ? !s.paused && !s.halt : null, !s.config.configured ? "pas configurée" : s.halt ? `arrêt automatique (baisse de ${fmt(s.halt.ddR, 1)} R)` : s.paused ? "arrêt d'urgence activé" : "active"],
    ["Passage du soir", s.heartbeat.state === "ok" ? true : s.heartbeat.state === "manqué" ? false : null, s.heartbeat.state === "ok" ? `fait, clôture du ${jourFr(s.heartbeat.asOf)}` : s.heartbeat.state === "manqué" ? "aucune trace de passage" : s.heartbeat.state === "attente" ? "attendu ce soir" : "non fait"],
    ["Modèle et courtier", s.issues == null ? null : erreurs === 0, s.issues == null ? "indisponible" : s.issues.length ? `${s.issues.length} écart(s) à regarder` : "tout correspond"],
    ["Marge avant l'arrêt automatique", s.ddR == null ? null : s.ddR < s.haltR * 0.6, s.ddR == null ? "pas encore de mesure" : `baisse de ${fmt(s.ddR, 1)} R sur ${fmt(s.haltR, 0)} permis`],
    ["Données des 14 marchés", d ? d.markets.every((m) => !m.error) : null, d ? (d.markets.some((m) => m.error) ? `${d.markets.filter((m) => m.error).length} marché(s) sans données` : "complètes") : "chargement"],
    ["Signaux figés", d ? !d.mismatches.length : null, d ? (d.mismatches.length ? `${d.mismatches.length} signal(aux) disparu(s) après correction des prix` : `${d.snapshots} soir(s), aucun écart`) : "chargement"],
  ] : []
  return (
    <div className="q-page">
      {bot.error && <ErrorBox error={`Robot : ${bot.error}`} />}
      <div className="q-gr">
        <Bloc c="c8" titre="Le test, face à ce qui était prévu" droite={dec && <b className={VERDICTS[dec.verdict][1]}>{VERDICTS[dec.verdict][0]}</b>} aide={d ? `Chaque trade clôturé depuis le ${jourFr(d.start?.date)}. Tant que la courbe reste dans la bande, le robot se comporte comme son backtest.` : undefined}>
          {!d ? (bot.error ? <p className="q-txt">Indisponible pour l&apos;instant.</p> : <Attente t="Calcul des 35 règles…" />) : <><Eventail r={r} mu={d.backtest.exp} sd={rj.q.s || 0.9} />
            <div className="q-chif" style={{ marginTop: 12 }}><Chiffre nom="Trades clôturés" v={d.forward.trades} sous={`≈ ${fmt(d.backtest.tradesPerMonth, 0)} prévus par mois`} /><Chiffre nom="Par trade" v={R(d.forward.exp)} cls={ton(d.forward.exp)} sous={`${R(d.backtest.exp, 3)} au backtest`} /><Chiffre nom="Total" v={R(d.forward.total, 1)} cls={ton(d.forward.total)} /><Chiffre nom="Ce mois" v={R(d.month.realizedR, 1)} cls={ton(d.month.realizedR)} sous={d.month.paused ? "en pause : −3 R atteint" : "pause à −3 R"} /></div></>}
        </Bloc>
        <Bloc c="c4" titre="Contrôles" droite={<button className="t-btn" onClick={() => aller("robot.pilotage")}>Piloter</button>}>
          {ex.error ? <ErrorBox error={ex.error} /> : !s ? <Attente /> : V.map(([n, ok, t]) => <div key={n} className="q-epr"><Voyant ok={ok} /><b>{n}</b><span /><small>{t}</small></div>)}
          {s?.broker && <div className="q-chif" style={{ marginTop: 10 }}><Chiffre nom="Solde démo" v={`${fmt(s.broker.balance, 0)} ${s.broker.currency}`} /><Chiffre nom="Positions" v={s.deals.length} sous={s.openRisk.known && s.openRisk.positions ? `risque ${fmt(s.openRisk.total ?? 0, 0)} ${s.broker.currency}` : undefined} /></div>}
        </Bloc>
        <Bloc c="c6" titre={d ? `Signaux du ${jourFr(d.asOf)}` : "Signaux du soir"} droite={<button className="t-btn" onClick={() => aller("robot.signaux")}>Tout voir</button>}>
          {!d ? (bot.error ? <p className="q-txt">Indisponible pour l&apos;instant.</p> : <Attente />) : !d.signals.length ? <p className="q-txt">Aucun nouveau signal. {d.open.length ? `${d.open.length} position(s) déjà ouverte(s).` : "Aucune position ouverte."}</p> : <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Sens</th><th>Entrée</th><th>Stop</th></tr></thead><tbody>{d.signals.map((t, i) => <tr key={i}><td className="l"><b>{t.name}</b></td><td className="l t-muted">{t.label}</td><td className={t.dir === 1 ? "t-up" : "t-down"}>{t.dir === 1 ? "Achat" : "Vente"}</td><td>{fmt(t.entry, t.entry > 100 ? 2 : 4)}</td><td>{fmt(t.stop, t.stop > 100 ? 2 : 4)}</td></tr>)}</tbody></table></div>}
        </Bloc>
        <Bloc c="c6" titre="Climat des 14 marchés" aide="Volatilité prévue demain (GARCH) rapportée à sa normale, et probabilité d'être dans un régime agité." droite={<button className="t-btn" onClick={() => aller("stats.regimes")}>Régimes</button>}>
          {!rj.pret ? <Attente t="Dix ans d'historique par marché…" /> : <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th>Volatilité demain</th><th>Contre la normale</th><th style={{ width: "34%" }}>Régime agité</th></tr></thead><tbody>{vols.map((v) => <tr key={v.nom}><td className="l">{v.nom}</td><td>{v.x ? pc(v.x.v, 2) : "–"}</td><td className={v.x && v.x.rap > 1.3 ? "t-down" : ""}>{v.x ? `× ${fmt(v.x.rap, 2)}` : "–"}</td><td>{v.x && <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="q-barre" style={{ flex: 1 }}><i style={{ width: `${v.x.p * 100}%`, background: v.x.p > 0.6 ? "#d08a1e" : undefined }} /></span><span style={{ width: 40 }}>{pc(v.x.p)}</span></span>}</td></tr>)}</tbody></table></div>}
        </Bloc>
      </div>
      {rj.erreurs.length > 0 && <p className="q-txt">Historique indisponible : {rj.erreurs.join(" · ")}</p>}
    </div>
  )
}

// ─── Santé du robot ──────────────────────────────────────────────────────────
export function Sante() {
  const { data: d, error } = useBot(), rj = useRejeu()
  const S = useMemo(() => {
    if (!d) return null
    const r = [...d.closed].sort((a, b) => (a.exitDate ?? "").localeCompare(b.exitDate ?? "")).map((t) => t.r), mu = d.backtest.exp, sd = rj.q.s || 0.9
    return { r, mu, sd, sq: sequentiel(r, mu, sd), cr: croyance(r, mu, sd), ru: rupture(r, mu, sd), be: tradesNecessaires(mu, sd) }
  }, [d, rj.q])
  if (error) return <div className="q-page"><ErrorBox error={error} /></div>
  if (!d || !S) return <Attente t="Calcul des 35 règles…" />
  const { r, sq, cr, ru, mu, sd, be } = S, n = r.length, x = ["0", ...r.map((_, i) => `${i + 1}`)], dec = decisionFor(d.forward.trades, d.forward.exp), prochain = DECISION.find((q) => q.n > n), mois = be && d.backtest.tradesPerMonth ? Math.max(0, be - n) / d.backtest.tradesPerMonth : null
  return (
    <div className="q-page">
      <Bloc titre={<span className="q-gros">{ru.alerte ? "Rupture : les derniers trades sont nettement sous l'attendu" : n < 30 ? "Trop peu de trades pour parler de santé" : sq.verdict === "avantage" ? "L'avantage est visible" : sq.verdict === "rien" ? "Aucune trace de l'avantage du backtest" : "Rien d'anormal, et rien de prouvé non plus"}</span>} aide={`Référence : ${R(mu, 3)} par trade (backtest 2019-2026), dispersion de ${fmt(sd, 2)} R ${rj.pret && rj.trades.length ? `mesurée sur ${fmt(rj.trades.length, 0)} trades rejoués ici` : "supposée en attendant le rejeu"}. La règle de décision écrite avant le test reste la seule qui compte ; ces mesures disent pourquoi elle penche d'un côté.`}>
        <div className="q-chif">
          <Chiffre nom="Trades clôturés" v={n} sous={prochain ? `prochaine décision à ${prochain.n}` : "dernière étape passée"} />
          <Chiffre nom="Chance d'un avantage réel" v={pc(cr.pPos)} sous="en partant de la moitié du backtest" />
          <Chiffre nom="Espérance probable" v={R(cr.m, 3)} cls={ton(cr.m)} sous={`entre ${fmtSigned(cr.bas, 2)} et ${fmtSigned(cr.haut, 2)}`} />
          <Chiffre nom="Trades pour être sûr" v={be ? fmt(be, 0) : "–"} sous={mois != null ? `encore ${mois < 24 ? `${fmt(mois, 0)} mois` : `${fmt(mois / 12, 1)} ans`} à ce rythme` : undefined} />
          <Chiffre nom="Règle de décision" v={<span className={VERDICTS[dec.verdict][1]} style={{ fontSize: 14, whiteSpace: "normal" }}>{VERDICTS[dec.verdict][0]}</span>} />
        </div>
      </Bloc>
      <div className="q-gr">
        <Bloc c="c6" titre="Parcours attendu" aide="Cumul du test et bande où il doit rester 9 fois sur 10 si le robot vaut son backtest."><Eventail r={r} mu={mu} sd={sd} /></Bloc>
        <Bloc c="c6" titre="Avantage ou hasard ?" aide="Test séquentiel de Wald, mis à jour à chaque trade. En haut : l'avantage est là. En bas : il n'y est pas. Au milieu : continuer.">
          {n < 2 ? <p className="q-txt">Le test commence avec les premiers trades clôturés.</p> : <Courbes h={250} x={x} xf={(k) => `${k} trades`} f={(v) => fmt(v, 1)} series={[{ nom: "Preuve accumulée", couleur: C[0], v: [0, ...sq.chemin] }]} reperes={[{ v: sq.haut, nom: "avantage confirmé" }, { v: sq.bas, nom: "pas d'avantage" }]} />}
        </Bloc>
        <Bloc c="c6" titre="Détecteur de rupture" aide="Compteur qui monte quand les trades passent sous l'attendu et revient à zéro quand ils se redressent. Au-dessus du seuil : une fausse alerte tous les 1 100 trades environ si le robot est sain.">
          {n < 2 ? <p className="q-txt">Pas encore de trades.</p> : <Courbes h={210} x={x} xf={(k) => `${k} trades`} f={(v) => fmt(v, 0)} zero series={[{ nom: "Compteur", couleur: C[2], v: [0, ...ru.serie] }]} reperes={[{ v: ru.seuil, nom: "alerte" }]} />}
        </Bloc>
        <Bloc c="c6" titre="Règle par règle" aide="Rejeu sur dix ans face au backtest d'origine. Beaucoup de règles sous leur repère dirait que l'avantage s'use.">
          {!rj.pret ? <Attente t="Rejeu des 35 règles sur dix ans…" /> : <div className="q-tab" style={{ maxHeight: 250, overflow: "auto" }}><table className="t-table"><thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Trades</th><th>10 ans</th><th>2 ans</th><th>Backtest</th></tr></thead><tbody>{rj.regles.map((x, i) => { const c = new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10), t = x.trades.map((q) => q.r), u = x.trades.filter((q) => q.sortie >= c).map((q) => q.r), a = (l: number[]) => (l.length ? l.reduce((p, q) => p + q, 0) / l.length : null); return <tr key={i}><td className="l">{x.marche.nom}</td><td className="l t-muted">{x.label}</td><td>{t.length}</td><td className={ton(a(t))}>{R(a(t))}</td><td className={ton(a(u))}>{R(a(u))} <span className="t-dim">({u.length})</span></td><td className="t-dim">{R(x.ref)}</td></tr> })}</tbody></table></div>}
        </Bloc>
      </div>
    </div>
  )
}
