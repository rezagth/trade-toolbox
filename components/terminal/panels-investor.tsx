"use client"

import type { InvestorSheet as Sheet } from "@/lib/terminal/investor"
import type { Light, LightState } from "@/lib/terminal/investor-calc"
import { ErrorBox, fmt, fmtSigned, Kpi, Loading, tone, useApi } from "./ui"

const DOT: Record<LightState, [string, string]> = { vert: ["●", "t-up"], orange: ["●", "t-amber"], rouge: ["●", "t-down"], attente: ["○", "t-dim"] }
const WORD: Record<LightState, string> = { vert: "atteint", orange: "à surveiller", rouge: "problème", attente: "en attente de données" }
const pc = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${fmtSigned(v * 100, d)} %`)
const pa = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${fmt(v * 100, d)} %`)
const r3 = (v: number | null | undefined) => (v == null ? "—" : `${fmtSigned(v, 3)} R`)
const frDate = (d: string | null | undefined) => (d ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—")

function Lights({ title, items }: { title: string; items: Light[] }) {
  return (
    <>
      <div className="t-h">{title}</div>
      <table className="t-table">
        <thead><tr><th className="l">Critère</th><th>Valeur actuelle</th><th className="l">Objectif</th><th className="l">État</th></tr></thead>
        <tbody>{items.map((l) => <tr key={l.id}><td className="l">{l.label}</td><td>{l.value}</td><td className="l t-dim">{l.target}</td><td className={`l ${DOT[l.state][1]}`}>{DOT[l.state][0]} {WORD[l.state]}</td></tr>)}</tbody>
      </table>
    </>
  )
}

/** Version imprimable (PDF via l'impression du navigateur). */
function printable(s: Sheet) {
  const e = s.equity, t = s.trades
  const row = (a: string, b: string) => `<tr><td>${a}</td><td style="text-align:right">${b}</td></tr>`
  const lights = (items: Light[]) => items.map((l) => `<tr><td>${l.label}</td><td style="text-align:right">${l.value}</td><td>${l.target}</td><td>${WORD[l.state]}</td></tr>`).join("")
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Fiche investisseur — ${frDate(s.asOf)}</title>
<style>body{font:13px/1.45 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111;margin:32px;max-width:820px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}th{background:#f4f4f4}.n{color:#666;font-size:12px}</style></head><body>
<h1>Fiche investisseur — stratégie systématique sur indices, or, argent, Brent et actions US</h1>
<div class="n">Compte démo Capital.com · établie le ${frDate(s.asOf)} · premier ordre réel : ${frDate(s.firstOpen)} · risque par trade du robot : ${s.riskPct} % du solde</div>
<h2>Résultats du compte</h2><table>${row("Période des relevés", `${frDate(e.from)} → ${frDate(e.to)} (${e.points} relevés)`)}${row("Rendement depuis le début", pc(e.total, 2))}${row("Rendement annualisé", e.annual == null ? "— (moins d'un mois)" : pc(e.annual))}
${row("Volatilité annualisée", pa(e.vol))}${row("Sharpe", e.sharpe == null ? "—" : fmt(e.sharpe, 2))}${row("Sortino", e.sortino == null ? "—" : fmt(e.sortino, 2))}${row("Pire baisse", pa(e.maxDD))}${row("Calmar", e.calmar == null ? "—" : fmt(e.calmar, 2))}
${row("Mois positifs", e.monthsPositive == null ? "—" : `${pa(e.monthsPositive, 0)} sur ${e.months.length} mois`)}${row("Meilleur / pire mois", `${pc(e.bestMonth)} / ${pc(e.worstMonth)}`)}</table>
<h2>Rendement par mois</h2><table><tr><th>Mois</th><th style="text-align:right">Rendement</th></tr>${e.months.map((m) => row(m.month, pc(m.r, 2))).join("")}</table>
<h2>Trades réellement fermés</h2><table><tr><th></th><th style="text-align:right">Robot</th><th style="text-align:right">Actions</th></tr>
<tr><td>Nombre</td><td style="text-align:right">${t.robot.n}</td><td style="text-align:right">${t.stocks.n}</td></tr><tr><td>Gagnants</td><td style="text-align:right">${pa(t.robot.hit, 0)}</td><td style="text-align:right">${pa(t.stocks.hit, 0)}</td></tr>
<tr><td>Espérance par trade</td><td style="text-align:right">${r3(t.robot.exp)}</td><td style="text-align:right">${r3(t.stocks.exp)}</td></tr><tr><td>Facteur de profit</td><td style="text-align:right">${t.robot.profitFactor == null ? "—" : fmt(t.robot.profitFactor, 2)}</td><td style="text-align:right">${t.stocks.profitFactor == null ? "—" : fmt(t.stocks.profitFactor, 2)}</td></tr></table>
<p class="n">Robot : réel ${r3(s.liveVsModel.live)} par trade contre ${r3(s.liveVsModel.model)} pour le modèle sur les mêmes trades (écart ${r3(s.liveVsModel.gap)}, ${s.liveVsModel.compared} trades comparés).</p>
<h2>Étape 1 — validation en démo</h2><table><tr><th>Critère</th><th style="text-align:right">Valeur</th><th>Objectif</th><th>État</th></tr>${lights(s.lights.stage1)}</table>
<h2>Étape 2 — niveau investisseur</h2><table><tr><th>Critère</th><th style="text-align:right">Valeur</th><th>Objectif</th><th>État</th></tr>${lights(s.lights.stage2)}</table>
<p><b>${s.lights.verdict.text}</b></p>
<p class="n">Méthode : règles fixées à l'avance (recherches v12 à v19, 716 essais, protocoles enregistrés avant calcul). Résultats d'un compte démo : ils ne garantissent pas les résultats futurs.</p>
</body></html>`
}

/** Fiche investisseur : ratios du compte réel, trades fermés, feux d'étape du plan, export PDF. */
export function InvestorSheet() {
  const { data: s, error } = useApi<Sheet>("/api/terminal/data/investor", 600_000)
  const head = <div className="t-h">Fiche investisseur (compte démo réel)</div>
  if (error) return <>{head}<ErrorBox error={error} /></>
  if (!s) return <>{head}<Loading text="Calcul de la fiche investisseur…" /></>
  const e = s.equity, t = s.trades
  const exportPdf = () => {
    const w = window.open("", "_blank")
    if (!w) return
    w.document.write(printable(s)); w.document.close(); w.focus(); setTimeout(() => w.print(), 300)
  }
  return (
    <div className="t-box" style={{ margin: "8px 0" }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b>Fiche investisseur — ce que le compte démo prouve vraiment</b>
        <button className="t-btn" onClick={exportPdf}>Exporter (PDF)</button>
      </div>
      <p className={`${s.lights.verdict.state === "rouge" ? "t-down" : s.lights.verdict.state === "vert" ? "t-up" : "t-amber"}`} style={{ margin: "6px 0" }}><b>{s.lights.verdict.text}</b></p>
      <div className="t-kpis">
        <Kpi label="Depuis le début" value={pc(e.total, 2)} cls={tone(e.total)} sub={e.from ? `relevés du ${frDate(e.from)} au ${frDate(e.to)}` : "premier relevé au prochain passage de la tâche planifiée"} />
        <Kpi label="Sharpe" value={e.sharpe == null ? "—" : fmt(e.sharpe, 2)} sub={`Sortino ${e.sortino == null ? "—" : fmt(e.sortino, 2)} · il faut 20 jours de relevés`} />
        <Kpi label="Pire baisse" value={pa(e.maxDD)} cls={e.maxDD != null && e.maxDD >= 0.15 ? "t-down" : undefined} sub={`Calmar ${e.calmar == null ? "—" : fmt(e.calmar, 2)}`} />
        <Kpi label="Mois positifs" value={e.monthsPositive == null ? "—" : pa(e.monthsPositive, 0)} sub={`${e.months.length} mois · meilleur ${pc(e.bestMonth)} · pire ${pc(e.worstMonth)}`} />
        <Kpi label="Trades réels (robot)" value={t.robot.n} sub={`espérance ${r3(t.robot.exp)} · gagnants ${pa(t.robot.hit, 0)}`} />
        <Kpi label="Réel − modèle" value={r3(s.liveVsModel.gap)} cls={tone(s.liveVsModel.gap)} sub={`${s.liveVsModel.compared} trades comparés`} />
      </div>
      <Lights title="Étape 1 — la démo valide-t-elle le robot ?" items={s.lights.stage1} />
      <Lights title="Étape 2 — l'historique atteint-il le niveau d'un investisseur ?" items={s.lights.stage2} />
      {e.months.length > 0 && (
        <>
          <div className="t-h">Rendement du compte par mois</div>
          <table className="t-table"><thead><tr>{e.months.map((m) => <th key={m.month}>{m.month}</th>)}</tr></thead><tbody><tr>{e.months.map((m) => <td key={m.month} className={tone(m.r)}>{pc(m.r, 2)}</td>)}</tr></tbody></table>
        </>
      )}
      <p className="t-dim" style={{ margin: "6px 0 0" }}>
        La valeur du compte est relevée une fois par jour par la tâche planifiée. Sur Telegram : un point chaque lundi matin, un bilan au début de chaque mois, et une alerte immédiate si un passage du soir ou des actions est manqué, si le réel s'écarte du modèle d'au moins 0,1 R par trade (sur 20 trades), en cas d'erreurs d'ordre répétées ou de position incohérente. Les seuils sont ceux du plan du 19/12/2026 et ne bougent pas : rien n&apos;est modifié automatiquement, les décisions restent les tiennes.
        {s.crypto.start ? ` Corrélation avec la crypto en tendance mesurée sur ${s.crypto.days} jours communs (il en faut 60).` : ""}
      </p>
    </div>
  )
}
