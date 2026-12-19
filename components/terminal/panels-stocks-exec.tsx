"use client"

import { useState } from "react"
import type { getExecStatus } from "@/lib/terminal/exec"
import type { checkStocks, getStocksExec } from "@/lib/terminal/exec-stocks"
import { bestPlan, cheapestFor, fits, PLAN, planRow, R_UNIT, rPerMonth, TARGET_R, type Limits, type PlanRow } from "@/lib/terminal/risk-plan"
import { fmt, fmtSigned, postJson, useApi } from "./ui"

type Status = Awaited<ReturnType<typeof getExecStatus>> & { stocks: Awaited<ReturnType<typeof getStocksExec>> }
type Check = Awaited<ReturnType<typeof checkStocks>>

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
const frDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })

/** Exécution de la stratégie actions sur le compte démo Capital.com (avant la clôture de New York). */
export function StocksExec() {
  const { data: s, error, reload } = useApi<Status>("/api/terminal/exec", 120_000)
  const [check, setCheck] = useState<Check | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const runCheck = async () => {
    setBusy(true); setMsg(null)
    try { setCheck(await postJson<Check>("/api/terminal/exec", { action: "stockscheck" })); reload() } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) }
  }
  if (error) return <div className="t-box t-down">Exécution des actions : {error}</div>
  if (!s?.stocks) return <div className="t-box t-dim">Exécution des actions : chargement…</div>
  const k = s.stocks
  const bal = s.broker?.balance ?? null, cur = s.broker?.currency ?? ""
  const perTrade = bal != null ? (bal * k.riskPct) / 100 : null
  return (
    <div className="t-box" style={{ margin: "8px 0" }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b>Exécution sur le compte démo Capital.com</b>
        {s.config.configured && <button className="t-btn" disabled={busy} onClick={runCheck}>{busy ? "Vérification…" : "Vérifier les 99 actions chez Capital.com"}</button>}
      </div>
      <p style={{ margin: "6px 0" }}>
        {s.config.configured ? (s.paused ? <b className="t-amber">Arrêt d&apos;urgence actif : aucun ordre. </b> : s.halt ? <b className="t-amber">Arrêt automatique actif : sorties seulement. </b> : null) : <b className="t-down">Exécution non configurée. </b>}
        Risque <b>{fmt(k.riskPct, 2)} % par trade</b>{perTrade != null ? <> (≈ {fmt(perTrade, 2)} {cur} sur {fmt(bal!, 0)} {cur})</> : null} ; quand la taille minimale de Capital.com fait risquer plus, elle est acceptée jusqu&apos;à {k.maxOver} fois ce risque.
        {" "}Un passage par jour de séance, <b>entre 15 h 30 et 15 h 58 à New York</b> (21 h 30 à Paris la plupart de l&apos;année) : sorties dues, puis achats du jour.
        Stop posé chez le courtier, une position à la fois par action, aucune entrée en retard. L&apos;arrêt d&apos;urgence et « tout fermer » s&apos;appliquent aussi aux actions.
      </p>
      <div className="t-row" style={{ gap: 16, flexWrap: "wrap" }}>
        <span>Dernier passage : <b>{k.last ? `${frDay(k.last.date)} à ${when(k.last.at).split(" ").pop()}` : "aucun pour l'instant"}</b>{k.last ? ` · ${k.last.opened} achat(s), ${k.last.closed} sortie(s), ${k.last.skipped} ignoré(s)${k.last.errors ? `, ${k.last.errors} erreur(s)` : ""}` : ""}</span>
        <span>Positions ouvertes : <b>{k.deals.length}</b></span>
        <span>Trades clos réels : <b>{k.live.trades}</b>{k.live.exp != null ? ` · ${fmtSigned(k.live.exp, 2)} R par trade` : ""}</span>
      </div>
      {k.deals.length > 0 && (
        <table className="t-table" style={{ marginTop: 6 }}>
          <thead><tr><th className="l">Action</th><th>Entrée</th><th>Taille</th><th>Prix</th><th>Distance du stop</th><th>Risque</th></tr></thead>
          <tbody>{k.deals.map((d) => <tr key={d.dealId}><td className="l t-amber">{d.key.split("|")[0]}</td><td>{frDay(d.key.split("|")[2])}</td><td>{d.size}</td><td>{d.fill ?? "—"}</td><td>{fmt(d.stopDist, 2)}</td><td>{d.riskAcct != null ? `${fmt(d.riskAcct, 2)} ${cur}` : "—"}</td></tr>)}</tbody>
        </table>
      )}
      {msg && <p className="t-down">{msg}</p>}
      {check && (
        <>
          <div className="t-h">{check.found} actions sur 99 trouvées chez Capital.com · {check.tradable} tradables ({fmt(check.target, 2)} {check.account.currency} visés par trade, jusqu&apos;à {fmt(check.target * check.maxOver, 2)} accepté)</div>
          {check.atMin > 0 && <p className="t-amber">{check.atMin} d&apos;entre elles seront prises à la taille minimale de Capital.com, qui fait risquer plus que les {fmt(check.target, 2)} {check.account.currency} visés (jusqu&apos;à {check.maxOver} fois).</p>}
          {check.tradable < check.found && <p className="t-dim">Les {check.found - check.tradable} autres feraient risquer plus de {fmt(check.target * check.maxOver, 2)} {check.account.currency} à la taille minimale : leurs achats seront ignorés (et notés dans le journal).</p>}
          <table className="t-table"><thead><tr><th className="l">Action</th><th className="l">Chez Capital.com</th><th>Taille min.</th><th>Risque à la taille min.</th><th>Tradable</th></tr></thead>
            <tbody>{check.rows.map((r) => <tr key={r.symbol}><td className="l t-amber">{r.symbol}</td><td className={`l ${r.found ? "" : "t-down"}`}>{r.found ? r.name : "introuvable"}</td><td>{r.minSize ?? "—"}</td><td>{r.riskAtMin != null ? `${fmt(r.riskAtMin, 2)} ${check.account.currency}` : "—"}</td><td className={r.tradable ? (r.atMin ? "t-amber" : "t-up") : "t-down"}>{r.tradable ? (r.atMin ? "oui (taille min.)" : "oui") : "non"}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </div>
  )
}

const LS = "ttb:risk-limits:v1"
function loadLimits(): Limits {
  try { const v = JSON.parse(localStorage.getItem(LS) ?? "null"); if (v && v.daily > 0 && v.total > 0 && v.margin > 0) return v } catch { /* stockage indisponible */ }
  return { daily: 5, total: 10, margin: 0.5 }
}

/** Plan de risque : quel risque par trade (robot et actions) tient dans les limites de la prop firm, sur 2019–2026. */
export function RiskPlan({ robotRisk, stockRisk }: { robotRisk: number; stockRisk: number }) {
  const [l, setL] = useState<Limits>(() => (typeof window === "undefined" ? { daily: 5, total: 10, margin: 0.5 } : loadLimits()))
  const set = (p: Partial<Limits>) => { const n = { ...l, ...p }; setL(n); try { localStorage.setItem(LS, JSON.stringify(n)) } catch { /* rien */ } }
  const cur = planRow(robotRisk, stockRisk), best = bestPlan(l), five = cheapestFor(TARGET_R)
  const row = (name: string, r: PlanRow | null, note?: string) => r && (
    <tr key={name}>
      <td className="l">{name}</td><td>{fmt(r.robot, 2)} %</td><td>{fmt(r.stocks, 3)} %</td>
      <td className="t-up">{fmtSigned(r.pctMonth, 2)} %</td><td><b>{fmt(rPerMonth(r), 1)} R</b></td>
      <td className={r.worstDay > l.daily * l.margin ? "t-down" : ""}>−{fmt(r.worstDay, 1)} %</td>
      <td className={r.maxDD > l.total * l.margin ? "t-down" : ""}>−{fmt(r.maxDD, 1)} %</td>
      <td>−{fmt(r.worstMonth, 1)} %</td><td>{fmt(r.negMonths * 100, 0)} %</td>
      <td className={fits(r, l) ? "t-up" : "t-down"}>{fits(r, l) ? "oui" : "non"}{note ? <span className="t-dim"> {note}</span> : null}</td>
    </tr>
  )
  const num = (v: number, on: (x: number) => void) => <input type="number" step="0.5" min="0.5" value={v} onChange={(e) => { const x = Number(e.target.value); if (x > 0) on(x) }} style={{ width: 64 }} />
  return (
    <>
      <div className="t-h">Plan de risque : robot + actions, mesuré sur {PLAN.period}</div>
      <div className="t-row" style={{ gap: 14, flexWrap: "wrap", marginBottom: 6 }}>
        <label>Perte max par jour {num(l.daily, (x) => set({ daily: x }))} %</label>
        <label>Perte max totale {num(l.total, (x) => set({ total: x }))} %</label>
        <label>Part des limites laissée au passé{" "}
          <select value={l.margin} onChange={(e) => set({ margin: Number(e.target.value) })}>
            <option value={0.5}>50 % (prudent)</option><option value={0.75}>75 %</option><option value={1}>100 % (aucune marge)</option>
          </select>
        </label>
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Réglage</th><th>Robot</th><th>Actions</th><th>% / mois</th><th>En R ({fmt(R_UNIT, 2)} %)</th><th>Pire journée</th><th>Pire baisse</th><th>Pire mois</th><th>Mois négatifs</th><th>Dans tes limites</th></tr></thead>
        <tbody>
          {row("Réglage actuel", cur)}
          {best ? row("Le plus rentable dans tes limites", best) : <tr><td className="l" colSpan={10}>Aucun réglage ne tient dans ces limites avec cette marge.</td></tr>}
          {five ? row(`Ce qu'il faut pour ${TARGET_R} R par mois`, five) : <tr><td className="l" colSpan={10}>{`Aucun réglage jusqu'à ${fmt(Math.max(...PLAN.rows.map((x) => x.robot)), 0)} % par trade n'atteint ${TARGET_R} R par mois (${fmt(TARGET_R * R_UNIT, 2)} % du compte) sur ${PLAN.period}.`}</td></tr>}
        </tbody>
      </table>
      <p className="t-dim">Une prop firm coupe le compte dès qu&apos;une limite est touchée, même une seule fois. Ces années ont déjà été vues par la recherche et le passé ne montre jamais le pire : d&apos;où la marge (avec 50 %, le passé n&apos;a le droit d&apos;utiliser que la moitié de tes limites). Les actions perdent souvent toutes ensemble le même jour (27/02/2020 : −43 R pour elles seules) : c&apos;est ce qui limite leur part. Rien n&apos;est changé dans l&apos;exécution : c&apos;est toi qui décides du réglage.</p>
    </>
  )
}
