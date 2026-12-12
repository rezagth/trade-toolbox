"use client"

import { Fragment, useMemo, useState } from "react"
import type { getRisk } from "@/lib/terminal/boards"
import type { getCot, getCurve, getEconomy } from "@/lib/terminal/macro"
import type { Go } from "./panels-market"
import { ErrorBox, fmt, fmtSigned, Gauge, Loading, Spark, Tabs, tone, useApi } from "./ui"

type Eco = Awaited<ReturnType<typeof getEconomy>>

export function EcoPanel() {
  const { data, error } = useApi<Eco>("/api/terminal/data/economy", 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Séries FRED…" />
  const groups = [...new Set(data.indicators.map((i) => i.group))]
  const r = data.regime
  return (
    <div className="t-pad">
      {r && (
        <div className="t-box" style={{ marginBottom: 10 }}>
          <div className="t-row" style={{ justifyContent: "space-between" }}>
            <div><span className="t-muted">Régime macro US</span> <b className="t-amber t-big">{r.name}</b></div>
            <span className="t-muted">croissance {fmtSigned(r.growth, 2)} pt · inflation {fmtSigned(r.inflation, 2)} pt sur 3 mois</span>
          </div>
          <div>{r.text}</div>
          <div><span className="t-up">Favorise :</span> {r.favors.join(", ")} · <span className="t-down">Pénalise :</span> {r.avoid.join(", ")}</div>
        </div>
      )}
      {groups.map((g) => (
        <div key={g}>
          <div className="t-h">{g}</div>
          <table className="t-table">
            <thead><tr><th className="l">Indicateur</th><th>Dernier</th><th>Précédent</th><th>Il y a 1 an</th><th>Date</th><th>2 ans</th></tr></thead>
            <tbody>
              {data.indicators.filter((i) => i.group === g).map((i) => (
                <tr key={i.id}>
                  <td className="l">{i.label} <span className="t-dim">{i.id}</span></td>
                  <td className={i.tone > 0 ? "t-up" : i.tone < 0 ? "t-down" : ""}>{i.value == null ? <span className="t-dim">indisponible</span> : `${fmt(i.value, i.decimals ?? 2)} ${i.unit}`}</td>
                  <td className="t-muted">{fmt(i.prev, i.decimals ?? 2)}</td>
                  <td className="t-muted">{fmt(i.yearAgo, i.decimals ?? 2)}</td>
                  <td className="t-dim">{i.date}</td>
                  <td style={{ width: 90 }}><Spark data={i.spark} color="var(--t-amber)" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="t-dim" style={{ marginTop: 8 }}>Source : FRED (Réserve fédérale de Saint-Louis). Vert ou rouge : évolution favorable ou défavorable à l&apos;économie et aux actifs risqués.</p>
    </div>
  )
}

export function CurvePanel() {
  const { data, error } = useApi<Awaited<ReturnType<typeof getCurve>>>("/api/terminal/data/curve", 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const W = 640, H = 240, pad = 34
  const all = data.curves.flatMap((c) => c.points.map((p) => p.value)).filter((v): v is number => v != null)
  const min = Math.floor(Math.min(...all) * 2) / 2, max = Math.ceil(Math.max(...all) * 2) / 2
  const xs = data.curves[0].points.map((_, i) => pad + (i / (data.curves[0].points.length - 1)) * (W - pad * 2))
  const y = (v: number) => H - pad - ((v - min) / (max - min || 1)) * (H - pad * 2)
  const colors = ["#ff9e1b", "#4ea4ff", "#666"]
  const inverted = (data.spreads["10A − 2A"] ?? 0) < 0
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 16, marginBottom: 6 }}>
        {Object.entries(data.spreads).map(([k, v]) => <span key={k}>{k} : <b className={tone(v)}>{fmtSigned(v, 2)} pt</b></span>)}
        <span className={inverted ? "t-down" : "t-up"}>{inverted ? "Courbe inversée : signal historique de récession" : "Courbe positive"}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", maxHeight: 320 }}>
        {Array.from({ length: Math.round((max - min) * 2) + 1 }, (_, i) => min + i * 0.5).map((v) => (
          <g key={v}><line x1={pad} x2={W - pad} y1={y(v)} y2={y(v)} stroke="#1c1c1c" /><text x={4} y={y(v) + 3} fill="#777" fontSize="10">{v.toFixed(1)}</text></g>
        ))}
        {data.curves[0].points.map((p, i) => <text key={p.label} x={xs[i]} y={H - 10} fill="#777" fontSize="10" textAnchor="middle">{p.label}</text>)}
        {data.curves.map((c, k) => (
          <polyline key={c.name} fill="none" stroke={colors[k]} strokeWidth={k ? 1 : 2} strokeDasharray={k === 2 ? "4 3" : undefined}
            points={c.points.map((p, i) => (p.value == null ? null : `${xs[i]},${y(p.value)}`)).filter(Boolean).join(" ")} />
        ))}
      </svg>
      <div className="t-row" style={{ gap: 16 }}>{data.curves.map((c, k) => <span key={c.name} style={{ color: colors[k] }}>■ {c.name} ({c.date})</span>)}</div>
      <table className="t-table" style={{ marginTop: 8 }}>
        <thead><tr><th className="l">Maturité</th>{data.curves.map((c) => <th key={c.name}>{c.name}</th>)}<th>Var. 1 mois</th></tr></thead>
        <tbody>
          {data.curves[0].points.map((p, i) => {
            const m = data.curves[1].points[i].value
            return <tr key={p.label}><td className="l">{p.label}</td>{data.curves.map((c) => <td key={c.name}>{fmt(c.points[i].value, 2)}</td>)}<td className={tone(p.value != null && m != null ? p.value - m : null)}>{p.value != null && m != null ? fmtSigned((p.value - m) * 100, 0) + " pb" : "—"}</td></tr>
          })}
        </tbody>
      </table>
    </div>
  )
}

type Cot = Awaited<ReturnType<typeof getCot>>

export function CotPanel({ go }: { go: Go }) {
  const { data, error } = useApi<Cot>("/api/terminal/data/cot", 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Rapports CFTC…" />
  const groups = [...new Set(data.map((m) => m.group))]
  return (
    <div>
      <div className="t-pad t-muted">Positions nettes des spéculateurs (non commerciaux), rapport du {data.find((m) => m.date)?.date ?? "—"}. L&apos;indice COT situe la position nette dans sa fourchette de 3 ans (0 = plus vendeur, 100 = plus acheteur).</div>
      {groups.map((g) => (
        <div key={g}>
          <div className="t-h" style={{ padding: "0 8px" }}>{g}</div>
          <table className="t-table">
            <thead><tr><th className="l">Marché</th><th>Position nette</th><th>Var. semaine</th><th>% acheteurs</th><th>Net / intérêt ouvert</th><th style={{ width: 130 }}>Indice COT 3 ans</th><th>52 sem.</th><th className="l">Signal</th></tr></thead>
            <tbody>
              {data.filter((m) => m.group === g).map((m) => {
                const x = m as Cot[number] & Partial<{ net: number; change: number; longPct: number; netPctOI: number; index: number; extreme: string | null; history: number[] }>
                return (
                  <tr key={m.code} data-click={m.symbol ? "1" : undefined} onClick={() => m.symbol && go(m.symbol, "GP")}>
                    <td className="l">{m.name}</td>
                    <td className={tone(x.net)}>{fmt(x.net, 0)}</td>
                    <td className={tone(x.change)}>{fmtSigned(x.change, 0)}</td>
                    <td>{fmt(x.longPct, 0)} %</td>
                    <td className={tone(x.netPctOI)}>{fmtSigned(x.netPctOI, 1)} %</td>
                    <td><div className="t-row" style={{ flexWrap: "nowrap" }}><div style={{ flex: 1 }}><Gauge pct={x.index ?? 0} color={(x.index ?? 50) >= 80 ? "var(--t-up)" : (x.index ?? 50) <= 20 ? "var(--t-down)" : undefined} /></div><span style={{ width: 26 }}>{fmt(x.index, 0)}</span></div></td>
                    <td style={{ width: 80 }}><Spark data={x.history ?? []} color="var(--t-blue)" /></td>
                    <td className="l t-amber">{x.extreme ?? ""}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

export function RiskPanel() {
  const { data, error } = useApi<Awaited<ReturnType<typeof getRisk>>>("/api/terminal/data/risk", 300_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const pct = ((data.score + 1) / 2) * 100
  const demo = Object.values(data.sources).includes("demo")
  return (
    <div>
      {demo && <div className="t-demo">DONNÉES SIMULÉES (mode démonstration) : ne pas utiliser pour trader.</div>}
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <b className={`t-big ${data.regime === "Risk-on" ? "t-up" : data.regime === "Risk-off" ? "t-down" : "t-amber"}`}>{data.regime.toUpperCase()}</b>
          <span className="t-muted">{data.signals.filter((s) => s.vote > 0).length} signaux risk-on sur {data.signals.length}</span>
        </div>
        <div style={{ margin: "8px 0 12px", position: "relative", height: 10, background: "linear-gradient(90deg, #ff5252, #333 50%, #31d17c)" }}>
          <div style={{ position: "absolute", left: `calc(${pct}% - 2px)`, top: -3, width: 4, height: 16, background: "#fff" }} />
        </div>
        <table className="t-table">
          <tbody>
            {data.signals.map((s) => (
              <tr key={s.label}><td className="l">{s.label}</td><td className="l t-muted">{s.detail}</td><td className={s.vote > 0 ? "t-up" : "t-down"}>{s.vote > 0 ? "RISK-ON" : "RISK-OFF"}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="t-muted" style={{ marginTop: 8 }}>En risk-off : taille réduite, préférence pour les achats d&apos;or, de yen et de franc suisse, prudence sur les cassures haussières d&apos;indices et d&apos;actions.</p>
      </div>
    </div>
  )
}

type CalEvent = { id: string; date: string; time: string; event: string; currency: string; impact: "high" | "medium" | "low"; forecast: string | null; previous: string | null; actual: string | null; surpriseDir: "positive" | "negative" | null; isFuture: boolean }

export function CalPanel() {
  const [impact, setImpact] = useState<"high" | "medium" | "all">("medium")
  const { data, error } = useApi<{ events: CalEvent[]; summary: { newsRisk: string; futureHighImpact: number } }>("/api/macro-calendar", 600_000)
  const events = useMemo(() => (data?.events ?? []).filter((e) => impact === "all" || e.impact === "high" || (impact === "medium" && e.impact === "medium")).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), [data, impact])
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const paris = (e: CalEvent) => {
    const d = new Date(`${e.date}T${e.time || "00:00"}:00Z`)
    return Number.isNaN(d.getTime()) ? e.time : d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
  }
  let lastDay = ""
  return (
    <div>
      <div className="t-bar">
        <Tabs value={impact} options={[["high", "Fort impact"], ["medium", "Moyen et fort"], ["all", "Tous"]]} onChange={setImpact} />
        <span className="t-muted">Risque news de la semaine : <b className={data.summary.newsRisk === "High" ? "t-down" : data.summary.newsRisk === "Medium" ? "t-amber" : "t-up"}>{data.summary.newsRisk === "High" ? "élevé" : data.summary.newsRisk === "Medium" ? "moyen" : "faible"}</b> · {data.summary.futureHighImpact} annonces majeures à venir</span>
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Heure (Paris)</th><th className="l">Devise</th><th className="l">Événement</th><th>Réel</th><th>Prévu</th><th>Précédent</th></tr></thead>
        <tbody>
          {events.map((e) => {
            const head = e.date !== lastDay
            lastDay = e.date
            return (
              <Fragment key={e.id}>
                {head && <tr><td colSpan={6} className="l t-amber" style={{ background: "#111" }}>{new Date(e.date + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}</td></tr>}
                <tr style={{ opacity: e.isFuture ? 1 : 0.6 }}>
                  <td className="l">{paris(e)}</td>
                  <td className="l"><b>{e.currency}</b></td>
                  <td className="l"><span style={{ color: e.impact === "high" ? "var(--t-down)" : e.impact === "medium" ? "var(--t-amber)" : "var(--t-dim)" }}>●</span> {e.event}</td>
                  <td className={e.surpriseDir === "positive" ? "t-up" : e.surpriseDir === "negative" ? "t-down" : ""}>{e.actual ?? ""}</td>
                  <td className="t-muted">{e.forecast ?? ""}</td><td className="t-muted">{e.previous ?? ""}</td>
                </tr>
              </Fragment>
            )
          })}
          {!events.length && <tr><td colSpan={6} className="l t-muted">Aucune annonce pour ce filtre (calendrier détaillé : clé Twelve Data requise).</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
