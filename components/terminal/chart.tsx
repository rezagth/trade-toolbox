"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createChart, CrosshairMode, LineStyle, type IChartApi, type ISeriesApi, type LogicalRange, type Time, type UTCTimestamp } from "lightweight-charts"
import { bollinger, ema, macd, pivots, rsi, sma, vwap, type Bar, type Series } from "@/lib/terminal/indicators"
import { zoneOffsetMin } from "@/lib/terminal/journal-calc"
import { ErrorBox, fmt, fmtSigned, Loading, SourceNote, Tabs, tone, useApi } from "./ui"

type BarsResp = { symbol: string; name: string; tf: string; source: string | null; bars: Bar[]; error?: string; currency?: string }

const TFS: [string, string][] = [["5m", "5M"], ["15m", "15M"], ["1h", "1H"], ["4h", "4H"], ["1d", "J"], ["1wk", "S"]]
const OVERLAYS = ["MM20", "MM50", "MM200", "EMA21", "BOLL", "VWAP", "PIVOTS", "VOL"] as const
type Overlay = (typeof OVERLAYS)[number]
const COLORS: Record<string, string> = { MM20: "#4ea4ff", MM50: "#ff9e1b", MM200: "#d36bff", EMA21: "#00d1c1", BOLL: "#777", VWAP: "#ffd84d" }

const theme = {
  layout: { background: { color: "#0a0a0a" }, textColor: "#8c8c8c", fontFamily: "ui-monospace, Menlo, monospace", fontSize: 11 },
  grid: { vertLines: { color: "#151515" }, horzLines: { color: "#151515" } },
  crosshair: { mode: CrosshairMode.Normal },
  rightPriceScale: { borderColor: "#262626" },
  timeScale: { borderColor: "#262626", timeVisible: true, secondsVisible: false },
}

/** Heure affichée = heure de Paris (le graphique n'a pas de fuseau : on décale les horodatages). */
const local = (t: number) => (t + zoneOffsetMin(t * 1000) * 60) as UTCTimestamp
const line = (bars: Bar[], s: Series) => bars.flatMap((b, i) => (s[i] == null ? [] : [{ time: local(b.t) as Time, value: s[i] as number }]))

export function PriceChart({ symbol, tf, onTf, decimals = 2 }: { symbol: string; tf: string; onTf: (tf: string) => void; decimals?: number }) {
  const { data, error, loading } = useApi<BarsResp>(symbol ? `/api/terminal/data/bars?s=${encodeURIComponent(symbol)}&tf=${tf}` : null, ["5m", "15m"].includes(tf) ? 30_000 : 120_000)
  const [on, setOn] = useState<Record<Overlay, boolean>>({ MM20: true, MM50: true, MM200: true, EMA21: false, BOLL: false, VWAP: true, PIVOTS: false, VOL: true })
  const [osc, setOsc] = useState<"RSI" | "MACD" | "AUCUN">("RSI")
  const mainRef = useRef<HTMLDivElement>(null), subRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Bar | null>(null)
  const bars = useMemo(() => data?.bars ?? [], [data])
  const intraday = ["5m", "15m", "1h", "4h"].includes(tf)

  useEffect(() => {
    if (!mainRef.current || !bars.length) return
    const el = mainRef.current
    const chart: IChartApi = createChart(el, { ...theme, width: el.clientWidth, height: el.clientHeight })
    const fmtPrice = { type: "price" as const, precision: decimals, minMove: 1 / 10 ** decimals }
    const candles = chart.addCandlestickSeries({ upColor: "#31d17c", downColor: "#ff5252", borderVisible: false, wickUpColor: "#31d17c", wickDownColor: "#ff5252", priceFormat: fmtPrice })
    candles.setData(bars.map((b) => ({ time: local(b.t) as Time, open: b.o, high: b.h, low: b.l, close: b.c })))
    const closes = bars.map((b) => b.c)
    const add = (key: string, s: Series, style = LineStyle.Solid) => {
      const ser = chart.addLineSeries({ color: COLORS[key] ?? "#888", lineWidth: 1, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: fmtPrice })
      ser.setData(line(bars, s))
    }
    if (on.MM20) add("MM20", sma(closes, 20))
    if (on.MM50) add("MM50", sma(closes, 50))
    if (on.MM200) add("MM200", sma(closes, 200))
    if (on.EMA21) add("EMA21", ema(closes, 21))
    if (on.BOLL) { const b = bollinger(closes); add("BOLL", b.upper, LineStyle.Dashed); add("BOLL", b.lower, LineStyle.Dashed) }
    if (on.VWAP && intraday) add("VWAP", vwap(bars))
    if (on.VOL) {
      const vol: ISeriesApi<"Histogram"> = chart.addHistogramSeries({ priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false })
      chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
      vol.setData(bars.map((b) => ({ time: local(b.t) as Time, value: b.v, color: b.c >= b.o ? "rgba(49,209,124,.35)" : "rgba(255,82,82,.35)" })))
    }
    if (on.PIVOTS && bars.length > 2) {
      const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
      const lastDay = day(bars[bars.length - 1].t)
      const prev = intraday ? bars.filter((b) => day(b.t) !== lastDay) : bars.slice(0, -1)
      if (prev.length) {
        const pd = intraday ? prev.filter((b) => day(b.t) === day(prev[prev.length - 1].t)) : [prev[prev.length - 1]]
        const p = pivots({ h: Math.max(...pd.map((b) => b.h)), l: Math.min(...pd.map((b) => b.l)), c: pd[pd.length - 1].c }).classic
        for (const [k, v] of Object.entries(p)) candles.createPriceLine({ price: v, color: k === "P" ? "#ff9e1b" : k.startsWith("R") ? "#ff5252" : "#31d17c", lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: k })
      }
    }
    chart.timeScale().fitContent()
    if (bars.length > 180) chart.timeScale().setVisibleLogicalRange({ from: bars.length - 180, to: bars.length + 3 })
    const byTime = new Map(bars.map((b) => [local(b.t) as number, b]))
    chart.subscribeCrosshairMove((p) => setHover(p.time ? byTime.get(p.time as number) ?? null : null))

    let sub: IChartApi | null = null
    if (osc !== "AUCUN" && subRef.current) {
      const se = subRef.current
      sub = createChart(se, { ...theme, width: se.clientWidth, height: se.clientHeight, timeScale: { ...theme.timeScale, visible: false } })
      if (osc === "RSI") {
        const r = sub.addLineSeries({ color: "#d36bff", lineWidth: 1, priceLineVisible: false })
        r.setData(line(bars, rsi(closes)))
        r.createPriceLine({ price: 70, color: "#5a2a2a", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" })
        r.createPriceLine({ price: 30, color: "#1f4a33", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" })
      } else {
        const m = macd(closes)
        sub.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }).setData(bars.flatMap((b, i) => (m.hist[i] == null ? [] : [{ time: local(b.t) as Time, value: m.hist[i] as number, color: (m.hist[i] as number) >= 0 ? "rgba(49,209,124,.6)" : "rgba(255,82,82,.6)" }])))
        sub.addLineSeries({ color: "#4ea4ff", lineWidth: 1, priceLineVisible: false }).setData(line(bars, m.line))
        sub.addLineSeries({ color: "#ff9e1b", lineWidth: 1, priceLineVisible: false }).setData(line(bars, m.signal))
      }
      const sync = (r: LogicalRange | null) => { if (r) sub?.timeScale().setVisibleLogicalRange(r) }
      chart.timeScale().subscribeVisibleLogicalRangeChange(sync)
      const r0 = chart.timeScale().getVisibleLogicalRange()
      if (r0) sub.timeScale().setVisibleLogicalRange(r0)
    }
    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth, height: el.clientHeight })
      if (sub && subRef.current) sub.applyOptions({ width: subRef.current.clientWidth, height: subRef.current.clientHeight })
    })
    ro.observe(el)
    if (subRef.current) ro.observe(subRef.current)
    return () => { ro.disconnect(); chart.remove(); sub?.remove() }
  }, [bars, on, osc, intraday, decimals])

  const last = bars[bars.length - 1], prev = bars[bars.length - 2]
  const shown = hover ?? last
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="t-bar">
        <Tabs value={tf} options={TFS} onChange={onTf} />
        <div className="t-tabs">
          {OVERLAYS.map((k) => (
            <button key={k} data-on={on[k] ? "1" : "0"} onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))} style={on[k] && COLORS[k] ? { background: COLORS[k], color: "#000" } : undefined}>{k}</button>
          ))}
        </div>
        <Tabs value={osc} options={[["RSI", "RSI"], ["MACD", "MACD"], ["AUCUN", "—"]]} onChange={setOsc} />
      </div>
      <SourceNote source={data?.source} />
      {shown && (
        <div className="t-bar" style={{ gap: 12 }}>
          <b className="t-amber">{data?.symbol}</b>
          <span className="t-muted">{data?.name}</span>
          <span>O <b>{fmt(shown.o, decimals)}</b></span>
          <span>H <b>{fmt(shown.h, decimals)}</b></span>
          <span>B <b>{fmt(shown.l, decimals)}</b></span>
          <span>C <b>{fmt(shown.c, decimals)}</b></span>
          {!hover && last && prev && <span className={tone(last.c - prev.c)}>{fmtSigned(last.c - prev.c, decimals)} ({fmtSigned((last.c / prev.c - 1) * 100)} %)</span>}
          {shown.v > 0 && <span className="t-muted">Vol {fmt(shown.v, 0)}</span>}
          <span className="t-dim">{new Date(shown.t * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: intraday ? "short" : undefined })}</span>
        </div>
      )}
      {error && <ErrorBox error={error} />}
      {data?.error && !bars.length && <ErrorBox error={data.error} />}
      {loading && !bars.length && !error && <Loading />}
      <div ref={mainRef} style={{ flex: 3, minHeight: 160 }} />
      {osc !== "AUCUN" && <div ref={subRef} style={{ flex: 1, minHeight: 70, borderTop: "1px solid var(--t-line)" }} />}
    </div>
  )
}
