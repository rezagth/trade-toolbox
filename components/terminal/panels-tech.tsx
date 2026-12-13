"use client"

import { useMemo, useState } from "react"
import type { getHourStats, getScan } from "@/lib/terminal/scan"
import type { Go } from "./panels-market"
import { ErrorBox, fmt, fmtSigned, Loading, SourceNote, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const FILTERS: [string, string][] = [["all", "Tout"], ["signals", "Avec signal"], ["brk", "Cassures"], ["div", "Divergences"], ["comp", "Compressions"], ["trend", "En tendance"], ["range", "En range"]]

// ─── SCAN : scanner technique ───────────────────────────────────────────────
export function ScanPanel({ go }: { go: Go }) {
  const [g, setG] = useState("Tous")
  const [f, setF] = useState("signals")
  const { data: d, error } = useApi<R<typeof getScan>>(`${D}scan?g=${encodeURIComponent(g)}`, 900_000)
  const rows = useMemo(() => (d?.rows ?? []).filter((r) => {
    const k = r.signals.map((x) => x.key)
    return f === "all" ? true : f === "signals" ? k.length > 0 : f === "brk" ? k.some((x) => x.startsWith("brk") || x === "hi52" || x === "lo52") : f === "div" ? k.some((x) => x.startsWith("div")) : f === "comp" ? k.includes("nr7") || k.includes("inside") : f === "trend" ? r.regime === "Tendance" : r.regime === "Range"
  }), [d, f])
  const bar = (
    <div className="t-bar">
      <Tabs value={g} options={(d?.groups ?? ["Tous", "Forex", "Indices", "Matières premières", "Crypto", "Actions"]).map((x) => [x, x] as [string, string])} onChange={setG} />
      <Tabs value={f} options={FILTERS} onChange={setF} />
    </div>
  )
  if (error) return <div>{bar}<ErrorBox error={error} /></div>
  if (!d) return <div>{bar}<Loading text="Bougies journalières de tout l'univers…" /></div>
  return (
    <div>
      {bar}
      <table className="t-table">
        <thead><tr><th className="l">Actif</th><th>Cours</th><th>Jour</th><th className="l">Note technique</th><th className="l">Régime</th><th>ADX</th><th>RSI</th><th>ATR</th><th className="l">Structure</th><th className="l">Signaux</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} data-click="1" onClick={() => go(r.symbol, "GP")}>
              <td className="l"><b className="t-amber">{r.symbol}</b></td>
              <td>{fmt(r.price, r.decimals)}</td>
              <td className={tone(r.changePct)}>{fmtSigned(r.changePct, 2)} %</td>
              <td className={`l ${r.score >= 0.15 ? "t-up" : r.score <= -0.15 ? "t-down" : "t-muted"}`}>{r.rating ?? "—"}</td>
              <td className={`l ${r.regime === "Tendance" ? "t-amber" : "t-muted"}`}>{r.regime ?? "—"}</td>
              <td>{fmt(r.adx, 0)}</td>
              <td className={r.rsi != null && (r.rsi >= 70 || r.rsi <= 30) ? "t-amber" : ""}>{fmt(r.rsi, 0)}</td>
              <td className="t-muted">{r.atrPct != null ? `${fmt(r.atrPct, 2)} %` : "—"}</td>
              <td className={`l ${r.structure === "haussier" ? "t-up" : r.structure === "baissier" ? "t-down" : "t-muted"}`}>{r.lastBreak ? `${r.lastBreak.kind} ${r.lastBreak.dir} · ${r.lastBreak.date.slice(5)}` : "—"}</td>
              <td className="l" style={{ whiteSpace: "normal" }}>{r.signals.map((x, i) => <span key={x.key} className={x.side > 0 ? "t-up" : x.side < 0 ? "t-down" : "t-amber"}>{i ? " · " : ""}{x.label}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="t-msg">Aucun actif ne correspond à ce filtre aujourd&apos;hui.</div>}
      <p className="t-dim t-pad">Bougies journalières. Régime : ADX ≥ 25 tendance, &lt; 20 range. Structure : dernière cassure en clôture d&apos;un sommet ou d&apos;un creux de swing (BOS dans le sens de la tendance, CHoCH à contre-sens). NR7 et inside day annoncent souvent un mouvement. Clic : graphique.</p>
    </div>
  )
}

// ─── HOUR : statistiques horaires ───────────────────────────────────────────
export function HourPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getHourStats>>(`${D}hour?s=${encodeURIComponent(symbol)}`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Deux ans de bougies horaires…" />
  const max = Math.max(...d.rows.map((r) => r.avgRangePct ?? 0)) || 1
  return (
    <div className="t-pad">
      <SourceNote source={d.source} />
      <div className="t-h">{d.symbol} : amplitude moyenne par heure (heure de Paris, {d.days} jours)</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(24, 1fr)", gap: 2, alignItems: "end", height: 140 }}>
        {d.rows.map((r) => (
          <div key={r.hour} title={`${r.hour} h : amplitude ${fmt(r.avgRangePct, 3)} %, mouvement ${fmt(r.avgAbsPct, 3)} %, hausse ${fmt((r.upShare ?? 0) * 100, 0)} % du temps`} style={{ height: `${((r.avgRangePct ?? 0) / max) * 100}%`, background: d.best.includes(r.hour) ? "var(--t-amber)" : "var(--t-blue)", opacity: 0.85 }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(24, 1fr)", gap: 2 }}>{d.rows.map((r) => <span key={r.hour} className="t-dim" style={{ fontSize: 10, textAlign: "center" }}>{r.hour}</span>)}</div>
      <p className="t-dim">En orange, les trois heures les plus agitées : {d.best.map((h) => `${h} h`).join(", ")}. Trader en dehors de ces heures, c&apos;est souvent subir un marché sans direction.</p>
      <div className="t-grid2" style={{ marginTop: 10 }}>
        <div className="t-box">
          <div className="t-h">Amplitude moyenne par jour de la semaine</div>
          <table className="t-table"><tbody>{d.weekdays.map((w) => <tr key={w.day}><td className="l">{w.day}</td><td>{fmt(w.avgRangePct, 2)} %</td><td className="t-dim">{w.n} jours</td></tr>)}</tbody></table>
        </div>
        <div className="t-box">
          <div className="t-h">Niveaux du jour (méthode ICT)</div>
          {d.levels.length ? <table className="t-table"><tbody>{d.levels.map((l) => <tr key={l.key}><td className="l">{l.label}</td><td className="t-amber">{l.key}</td><td>{fmt(l.price, d.decimals)}</td></tr>)}</tbody></table> : <div className="t-msg">Niveaux indisponibles.</div>}
          <p className="t-dim">Séances à New York : Asie 20 h – minuit, killzone de Londres 2 h – 5 h, de New York 7 h – 10 h. Affichables sur le graphique (boutons ICT, FVG, STRUCT, SESS).</p>
        </div>
      </div>
    </div>
  )
}
