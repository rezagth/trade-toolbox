"use client"

import { useMemo, useState } from "react"
import { calendarMonth, periods, periodStats, shortDate, summarize, WEEKDAYS, type Row, type Unit } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Bars, Card, color, Empty, Kpi, num, perTrade, result, rr, Seg, tone, usd, type Trade } from "./ui"
import { TradeDrawer } from "./view-trades"

const MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"]

/** Calendrier mensuel avec le total de chaque semaine ; un clic sur un jour montre ses trades. */
export function CalendarCard({ rows }: { rows: Row[] }) {
  const last = rows.at(-1)?.date ?? new Date().toISOString().slice(0, 10)
  const [ym, setYm] = useState<[number, number]>([+last.slice(0, 4), +last.slice(5, 7)])
  const [day, setDay] = useState<string | null>(null)
  const [open, setOpen] = useState<Row["t"] | null>(null)
  const cal = useMemo(() => calendarMonth(rows, ym[0], ym[1]), [rows, ym])
  const useR = cal.total.useR
  const max = Math.max(1e-9, ...cal.weeks.flatMap((w) => w.days.map((d) => Math.abs(useR ? d.r ?? 0 : d.net))))
  const shift = (k: number) => { const m = ym[1] + k; setYm(m < 1 ? [ym[0] - 1, 12] : m > 12 ? [ym[0] + 1, 1] : [ym[0], m]); setDay(null) }
  const dayRows = day ? rows.filter((x) => x.date === day) : []
  const tint = (v: number) => { const a = (0.1 + (Math.abs(v) / max) * 0.34).toFixed(2); return v >= 0 ? `rgba(47,212,138,${a})` : `rgba(255,107,115,${a})` }
  return (
    <Card title="Calendrier" sub={`${MONTHS[ym[1] - 1]} ${ym[0]} : ${result(cal.total)} sur ${cal.total.n} trades`} right={
      <div className="j-flex"><button className="j-btn sm" aria-label="Mois précédent" onClick={() => shift(-1)}>‹</button><b className="mo" style={{ minWidth: 130, textAlign: "center" }}>{MONTHS[ym[1] - 1]} {ym[0]}</b><button className="j-btn sm" aria-label="Mois suivant" onClick={() => shift(1)}>›</button></div>
    }>
      <div className="j-scroll">
        <div className="j-cal">
          {[...WEEKDAYS.map((d) => d.slice(0, 3)), "Semaine"].map((d) => <div key={d} className="j-lb" style={{ padding: "2px 8px" }}>{d}</div>)}
          {cal.weeks.flatMap((w, wi) => [
            ...w.days.map((c, i) => {
              const v = useR ? c.r ?? 0 : c.net
              if (!c.date) return <div key={`${wi}-${i}`} />
              return (
                <button key={c.date} className="cell" disabled={!c.n} onClick={() => setDay(day === c.date ? null : c.date)} style={{ background: c.n ? tint(v) : "rgba(255,255,255,.035)", borderColor: day === c.date ? "#e8eaee" : c.n ? "transparent" : "rgba(255,255,255,.05)" }} aria-label={`${c.day} : ${c.n} trades`}>
                  <span className="mo j-muted" style={{ fontSize: 11.5, alignSelf: "flex-end" }}>{c.day}</span>
                  {c.n > 0 && <span><b className="mo" style={{ display: "block", fontSize: 13, color: v >= 0 ? "#6ff2b4" : "#ffa0a6" }}>{useR ? rr(c.r, 1) : usd(c.net)}</b><span className="mo j-muted" style={{ fontSize: 10.5 }}>{c.n} trade{c.n > 1 ? "s" : ""} · {c.wins} G</span></span>}
                </button>
              )
            }),
            <div key={`w${wi}`} className="cell" style={{ background: "rgba(255,255,255,.07)", borderColor: "rgba(255,255,255,.1)" }}>
              <span className="mo j-muted" style={{ fontSize: 11.5, alignSelf: "flex-end" }}>S{wi + 1}</span>
              <span><b className="mo" style={{ display: "block", fontSize: 13, color: color(useR ? w.r : w.net) }}>{w.n ? (useR ? rr(w.r, 1) : usd(w.net)) : "—"}</b><span className="mo j-muted" style={{ fontSize: 10.5 }}>{w.n ? `${w.n} trades` : ""}</span></span>
            </div>,
          ])}
        </div>
      </div>
      {day && dayRows.length > 0 && (
        <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <div className="j-between"><b>{WEEKDAYS[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7]} {shortDate(day)}</b><b className={`mo ${tone(summarize(dayRows).net)}`}>{result(summarize(dayRows))}</b></div>
          <div className="j-scroll"><table className="j-t" style={{ minWidth: 620 }}>
            <thead><tr><th style={{ width: "14%" }}>Heure</th><th style={{ width: "16%" }}>Actif</th><th style={{ width: "12%" }}>Sens</th><th style={{ width: "20%" }}>Setup</th><th style={{ width: "14%" }}>Session</th><th className="r" style={{ width: "10%" }}>R</th><th className="r" style={{ width: "14%" }}>Net</th></tr></thead>
            <tbody>{dayRows.map((x) => (
              <tr key={x.t.id} data-click onClick={() => setOpen(x.t)}><td className="mo">{String(x.hour).padStart(2, "0")} h</td><td><b>{x.t.symbol}</b></td><td>{x.t.side === "long" ? "Achat" : "Vente"}</td><td>{x.t.setup ?? "—"}</td><td className="j-muted">{x.session}</td><td className={`r mo ${tone(x.r)}`}>{rr(x.r)}</td><td className={`r mo ${tone(x.net)}`}>{usd(x.net, 2)}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {open && <TradeDrawer t={open as Trade} onClose={() => setOpen(null)} />}
    </Card>
  )
}

export function PeriodsView({ rows }: ViewProps) {
  const [unit, setUnit] = useState<Unit>("week")
  const list = useMemo(() => periods(rows, unit), [rows, unit])
  const st = periodStats(list)
  const unitTxt = { day: "jour", week: "semaine", month: "mois", year: "année" }[unit]
  if (!rows.length) return <Empty>Aucun trade fermé sur cette période. Importe tes trades ou élargis la période.</Empty>
  const chrono = [...list].reverse().slice(-60)
  const useR = summarize(rows).useR
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <CalendarCard rows={rows} />
      <div className="j-flex"><Seg label="Découpage" value={unit} onChange={setUnit} options={[["day", "Jour"], ["week", "Semaine"], ["month", "Mois"], ["year", "Année"]]} /></div>
      {st && (
        <div className="j-kpis">
          <Kpi label={unit === "day" ? "Jours gagnants" : unit === "week" ? "Semaines gagnantes" : unit === "month" ? "Mois gagnants" : "Années gagnantes"} value={`${st.positive} / ${st.count}`} sub={`${num((st.positive / st.count) * 100, 0)} % des périodes`} />
          <Kpi label={`Moyenne par ${unitTxt}`} value={useR && st.avgR != null ? rr(st.avgR) : usd(st.avgNet)} cls={tone(useR ? st.avgR : st.avgNet)} sub={useR ? usd(st.avgNet) : undefined} />
          <Kpi label={`Meilleur(e) ${unitTxt}`} value={result(st.best)} cls="j-up" sub={st.best.label} />
          <Kpi label={`Pire ${unitTxt}`} value={result(st.worst)} cls="j-down" sub={st.worst.label} />
        </div>
      )}
      <Card title={`Résultat par ${unitTxt}`} sub={chrono.length < list.length ? `les ${chrono.length} dernières périodes` : undefined}>
        <Bars items={chrono.map((g) => ({ label: g.label, value: useR && g.totalR != null ? g.totalR : g.net, title: `${g.label} : ${result(g)} · ${g.n} trades` }))} label={`Résultat par ${unitTxt}`} />
      </Card>
      <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="j-scroll"><table className="j-t" style={{ minWidth: 960 }}>
          <thead><tr><th style={{ width: "20%" }}>Période</th><th className="r" style={{ width: "8%" }}>Trades</th><th className="r" style={{ width: "9%" }}>Réussite</th><th className="r" style={{ width: "10%" }}>R</th><th className="r" style={{ width: "11%" }}>Net</th><th className="r" style={{ width: "10%" }}>Par trade</th><th className="r" style={{ width: "9%" }}>Fact. profit</th><th className="r" style={{ width: "10%" }}>Meilleur</th><th className="r" style={{ width: "10%" }}>Pire</th></tr></thead>
          <tbody>{list.map((g) => (
            <tr key={g.key}>
              <td><b>{g.label}</b></td><td className="r mo">{g.n}</td><td className="r mo">{num(g.winRate, 0)} %</td>
              <td className={`r mo ${tone(g.totalR)}`}>{rr(g.totalR, 1)}</td><td className={`r mo ${tone(g.net)}`} style={{ fontWeight: 600 }}>{usd(g.net)}</td>
              <td className={`r mo ${tone(g.useR ? g.avgR : g.expectancy)}`}>{perTrade(g)}</td><td className="r mo">{g.profitFactor === Infinity ? "∞" : num(g.profitFactor)}</td>
              <td className="r mo j-up">{usd(g.best)}</td><td className="r mo j-down">{usd(g.worst)}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>
    </div>
  )
}
