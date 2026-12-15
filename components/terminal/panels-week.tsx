"use client"

import { useState } from "react"
import type { getWeeklyPlan } from "@/lib/terminal/weekly-plan"
import { ErrorBox, fmt, fmtSigned, Loading, tone, useApi } from "./ui"

type Data = Awaited<ReturnType<typeof getWeeklyPlan>>
type Mkt = Data["markets"][number]

const trendTxt = (v: number) => (v === 1 ? <span className="t-up">▲ haussière</span> : v === -1 ? <span className="t-down">▼ baissière</span> : <span className="t-dim">neutre</span>)
const outcomeCls = (o: string | null) => (o === "objectif atteint" ? "t-up" : o === "invalidé" ? "t-down" : o === "zone touchée, en cours" ? "t-amber" : "t-dim")
const day = (ms: number) => new Date(ms).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })

function MarketPlan({ m }: { m: Mkt }) {
  const p = m.plan, r = m.result, d = m.decimals
  if (!p) return <div className="t-box"><b className="t-amber">{m.label}</b> <span className="t-muted">données Daily indisponibles</span></div>
  const near = [...p.fvgW.map((g) => ({ ...g, tf: "hebdo" })), ...p.fvgD.map((g) => ({ ...g, tf: "Daily" }))]
    .sort((a, b) => Math.abs((a.top + a.bottom) / 2 - p.price) - Math.abs((b.top + b.bottom) / 2 - p.price)).slice(0, 4)
  return (
    <div className="t-box" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b className="t-amber" style={{ fontSize: 14 }}>{m.label}</b>
        <span>Scénario principal : {p.main ? <b className={p.main === "haussier" ? "t-up" : "t-down"}>{p.main}</b> : <span className="t-dim">aucun (structures opposées)</span>}</span>
      </div>
      <div className="t-muted">Structure : mensuelle {trendTxt(p.trends.M)} · hebdo {trendTxt(p.trends.W)} · Daily {trendTxt(p.trends.D)} · clôture {fmt(p.price, d)}</div>
      <table className="t-table">
        <tbody>
          {p.levels.map((l) => <tr key={l.label}><td className="l t-muted">{l.label}</td><td className={l.price > p.price ? "t-down" : "t-up"}>{fmt(l.price, d)}</td></tr>)}
          {near.map((g) => <tr key={`${g.tf}${g.t}`}><td className="l t-muted">FVG {g.tf} {g.side}</td><td className={g.side === "haussier" ? "t-up" : "t-down"}>{fmt(g.bottom, d)} – {fmt(g.top, d)}</td></tr>)}
        </tbody>
      </table>
      {p.bull && <div><b className="t-up">Haussier</b> : {p.bull.text}{r?.bull && <> <b className={outcomeCls(r.bull)}>→ {r.bull}</b></>}</div>}
      {!p.bull && <div className="t-dim">Haussier : aucune zone d'achat sous le prix (plus bas récents cassés).</div>}
      {!p.bear && <div className="t-dim">Baissier : aucune zone de vente au-dessus du prix (plus hauts récents cassés).</div>}
      {p.bear && <div><b className="t-down">Baissier</b> : {p.bear.text}{r?.bear && <> <b className={outcomeCls(r.bear)}>→ {r.bear}</b></>}</div>}
      {m.events.length > 0 && (
        <div className="t-muted" style={{ fontSize: 11 }}>
          Annonces : {m.events.map((e) => <span key={`${e.at}${e.event}`} style={{ marginRight: 10, color: e.impact === "high" ? "var(--t-down)" : undefined }}>{day(e.at)} {e.currency} {e.event}</span>)}
        </div>
      )}
      {r && <div style={{ borderTop: "1px solid var(--t-line)", paddingTop: 4 }}>Semaine ({r.days} j) : <b className={tone(r.changePct)}>{fmtSigned(r.changePct)} %</b> <span className="t-muted">plus haut {fmt(r.high, d)} · plus bas {fmt(r.low, d)} · dernier {fmt(r.close, d)}</span></div>}
    </div>
  )
}

/** Plan de la semaine : figé le dimanche soir (première ouverture), résultat recalculé jusqu'au vendredi. */
export function WeekPanel() {
  const [week, setWeek] = useState<string | null>(null)
  const { data, error } = useApi<Data>(`/api/terminal/data/wplan${week ? `?w=${week}` : ""}`, 10 * 60_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Plan de la semaine…" />
  const label = new Date(`${data.week}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
  return (
    <div>
      <div className="t-bar" style={{ gap: 10 }}>
        <button className="t-btn" onClick={() => setWeek(data.prevWeek)}>◀ Semaine précédente</button>
        <b>Semaine du {label}</b>
        {data.nextWeek && <button className="t-btn" onClick={() => setWeek(data.nextWeek)}>Semaine suivante ▶</button>}
        <span className="t-dim">Plan établi le {new Date(data.builtAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}, puis figé</span>
      </div>
      <div className="t-pad">
        <div className="t-grid2">{data.markets.map((m) => <MarketPlan key={m.symbol} m={m} />)}</div>
        <p className="t-dim" style={{ marginTop: 8 }}>Niveaux et FVG calculés sur les bougies Daily des contrats à terme (Yahoo) clôturées avant la semaine. Les scénarios donnent les zones où chercher ton setup (CRT H4 puis CISD M15), pas des ordres.</p>
      </div>
    </div>
  )
}
