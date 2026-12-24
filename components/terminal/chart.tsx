"use client"

import { useContext, useEffect, useMemo, useRef, useState } from "react"
import { createChart, CrosshairMode, LineStyle, type IChartApi, type ISeriesApi, type LogicalRange, type Time, type UTCTimestamp } from "lightweight-charts"
import { bollinger, ema, macd, pivots, rsi, sma, volumeProfile, vwap, type Bar, type Series } from "@/lib/terminal/indicators"
import { zoneOffsetMin } from "@/lib/terminal/journal-calc"
import { findFvgs, ictLevels, sessionStarts, structureBreaks } from "@/lib/terminal/ict"
import { Check, Eraser, Minus, SlidersHorizontal, Square, TrendingUp, Undo2 } from "lucide-react"
import { TOILE, ThemeCtx } from "./theme"
import { ErrorBox, fmt, fmtSigned, Loading, SourceNote, Tabs, tone, useApi } from "./ui"

type BarsResp = { symbol: string; name: string; tf: string; source: string | null; bars: Bar[]; error?: string; currency?: string }

const TFS: [string, string][] = [["1m", "1M"], ["5m", "5M"], ["15m", "15M"], ["1h", "1H"], ["4h", "4H"], ["1d", "J"], ["1wk", "S"]]
const OVERLAYS = ["MM20", "MM50", "MM200", "EMA21", "BOLL", "VWAP", "PIVOTS", "ICT", "FVG", "STRUCT", "SESS", "VOL", "PROFIL"] as const
type Overlay = (typeof OVERLAYS)[number]
/** Nom en clair de chaque couche (menu des indicateurs du thème moderne). */
const NOMS: Record<Overlay, string> = { MM20: "Moyenne 20", MM50: "Moyenne 50", MM200: "Moyenne 200", EMA21: "Moyenne exponentielle 21", BOLL: "Bandes de Bollinger", VWAP: "VWAP (intraday)", PIVOTS: "Points pivots", ICT: "Niveaux ICT (intraday)", FVG: "Déséquilibres (FVG)", STRUCT: "Cassures de structure", SESS: "Ouvertures de session", VOL: "Volume", PROFIL: "Profil de volume" }
const ICT_COLORS: Record<string, string> = { PDH: "#ff5252", PDL: "#31d17c", AH: "#ffb36b", AL: "#ffb36b", MO: "#ff7ad9", WO: "#d36bff", PWH: "#ff8a8a", PWL: "#7fe0a8" }
const DRAW_KEY = (s: string) => `ttb:lines:${s}`

/** Tracés à la main, gardés par symbole dans le navigateur. Les horodatages sont ceux des bougies (UTC, secondes). */
type Drawing = { kind: "h"; price: number } | { kind: "t"; a: { t: number; p: number }; b: { t: number; p: number } } | { kind: "z"; top: number; bottom: number }
type DrawMode = "h" | "t" | "z" | null
const DRAW_HELP: Record<"h" | "t" | "z", [string, string]> = {
  h: ["Clique sur le prix…", "Ligne horizontale : un clic"],
  t: ["Clique 2 points…", "Ligne oblique : deux clics, prolongée jusqu'à la dernière bougie"],
  z: ["Clique haut et bas…", "Zone : deux clics (haut et bas)"],
}
const readDrawings = (raw: unknown): Drawing[] => (Array.isArray(raw) ? raw.flatMap((d): Drawing[] => (typeof d === "number" ? [{ kind: "h", price: d }] : d && typeof d === "object" && "kind" in d ? [d as Drawing] : [])) : [])

const themeDe = (T: (typeof TOILE)[keyof typeof TOILE], moderne: boolean) => ({
  layout: { background: { color: T.fond }, textColor: T.texte, fontFamily: T.police, fontSize: 11 },
  ...(moderne ? { localization: { locale: "fr-FR" } } : {}),
  grid: { vertLines: { color: T.grille, visible: !moderne }, horzLines: { color: T.grille } },
  crosshair: { mode: CrosshairMode.Normal, ...(moderne ? { vertLine: { color: "rgba(255,255,255,.22)", labelBackgroundColor: "#2a2e38" }, horzLine: { color: "rgba(255,255,255,.22)", labelBackgroundColor: "#2a2e38" } } : {}) },
  rightPriceScale: { borderColor: T.bord, borderVisible: !moderne, minimumWidth: 68 },
  timeScale: { borderColor: T.bord, borderVisible: !moderne, timeVisible: true, secondsVisible: false },
})

/** Heure affichée = heure de Paris (le graphique n'a pas de fuseau : on décale les horodatages). */
const local = (t: number) => (t + zoneOffsetMin(t * 1000) * 60) as UTCTimestamp
const line = (bars: Bar[], s: Series) => bars.flatMap((b, i) => (s[i] == null ? [] : [{ time: local(b.t) as Time, value: s[i] as number }]))

/** Même chose en gardant une place vide pour les bougies sans valeur : l'oscillateur reste calé sous le prix. */
const calee = (bars: Bar[], s: Series) => bars.map((b, i) => (s[i] == null ? { time: local(b.t) as Time } : { time: local(b.t) as Time, value: s[i] as number }))

/** Niveaux posés par un autre panneau (setup du poste de séance) : lignes de prix et zone surlignée. */
export type ChartMarks = { lines: { price: number; label: string; color: string; dashed?: boolean }[]; zone?: { top: number; bottom: number; color: string } | null }

export function PriceChart({ symbol, tf, onTf, decimals = 2, marks }: { symbol: string; tf: string; onTf: (tf: string) => void; decimals?: number; marks?: ChartMarks | null }) {
  const moderne = useContext(ThemeCtx) === "moderne", T = TOILE[moderne ? "moderne" : "bloomberg"], COLORS = T.couches
  const { data, error, loading } = useApi<BarsResp>(symbol ? `/api/terminal/data/bars?s=${encodeURIComponent(symbol)}&tf=${tf}` : null, ["1m", "5m", "15m"].includes(tf) ? 30_000 : 120_000)
  const [on, setOn] = useState<Record<Overlay, boolean>>({ MM20: true, MM50: true, MM200: true, EMA21: false, BOLL: false, VWAP: true, PIVOTS: false, ICT: false, FVG: false, STRUCT: false, SESS: false, VOL: true, PROFIL: false })
  const [drawing, setDrawing] = useState<DrawMode>(null)
  const [lines, setLines] = useState<Drawing[]>([])
  const pending = useRef<{ t: number; p: number } | null>(null)
  useEffect(() => { try { setLines(readDrawings(JSON.parse(localStorage.getItem(DRAW_KEY(symbol)) ?? "[]"))) } catch { setLines([]) } }, [symbol])
  const saveLines = (l: Drawing[]) => { setLines(l); try { localStorage.setItem(DRAW_KEY(symbol), JSON.stringify(l)) } catch { /* stockage plein */ } }
  const overlayRef = useRef<HTMLDivElement>(null)
  const [osc, setOsc] = useState<"RSI" | "MACD" | "AUCUN">("RSI")
  const mainRef = useRef<HTMLDivElement>(null), subRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<Bar | null>(null)
  const bars = useMemo(() => data?.bars ?? [], [data])
  const intraday = ["1m", "5m", "15m", "1h", "4h"].includes(tf)

  useEffect(() => {
    if (!mainRef.current || !bars.length) return
    const el = mainRef.current
    // Un canvas ne lit pas var(--police) : on prend la police réellement appliquée
    const theme = themeDe({ ...T, police: moderne ? getComputedStyle(el).fontFamily : T.police } as typeof T, moderne)
    const chart: IChartApi = createChart(el, { ...theme, width: el.clientWidth, height: el.clientHeight })
    const fmtPrice = { type: "price" as const, precision: decimals, minMove: 1 / 10 ** decimals }
    const candles = chart.addCandlestickSeries({ upColor: T.hausse, downColor: T.baisse, borderVisible: false, wickUpColor: T.hausse, wickDownColor: T.baisse, priceFormat: fmtPrice })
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
      vol.setData(bars.map((b) => ({ time: local(b.t) as Time, value: b.v, color: b.c >= b.o ? T.volH : T.volB })))
    }
    if (on.PIVOTS && bars.length > 2) {
      const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
      const lastDay = day(bars[bars.length - 1].t)
      const prev = intraday ? bars.filter((b) => day(b.t) !== lastDay) : bars.slice(0, -1)
      if (prev.length) {
        const pd = intraday ? prev.filter((b) => day(b.t) === day(prev[prev.length - 1].t)) : [prev[prev.length - 1]]
        const p = pivots({ h: Math.max(...pd.map((b) => b.h)), l: Math.min(...pd.map((b) => b.l)), c: pd[pd.length - 1].c }).classic
        for (const [k, v] of Object.entries(p)) candles.createPriceLine({ price: v, color: k === "P" ? T.pivot : k.startsWith("R") ? T.baisse : T.hausse, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: k })
      }
    }
    if (on.ICT && intraday) for (const lv of ictLevels(bars)) candles.createPriceLine({ price: lv.price, color: ICT_COLORS[lv.key] ?? "#ff7ad9", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: lv.key })
    if (on.FVG) for (const g of findFvgs(bars.slice(-300), 4)) {
      const c = g.side === "haussier" ? "rgba(49,209,124,.8)" : "rgba(255,82,82,.8)"
      candles.createPriceLine({ price: g.top, color: c, lineWidth: 1, lineStyle: LineStyle.SparseDotted, axisLabelVisible: false, title: g.side === "haussier" ? "FVG ▲" : "FVG ▼" })
      candles.createPriceLine({ price: g.bottom, color: c, lineWidth: 1, lineStyle: LineStyle.SparseDotted, axisLabelVisible: false, title: "" })
    }
    const markers: { time: Time; position: "aboveBar" | "belowBar"; color: string; shape: "arrowUp" | "arrowDown" | "circle" | "square"; text: string }[] = []
    if (on.STRUCT) for (const b of structureBreaks(bars, intraday ? 3 : 2).breaks.slice(-12)) markers.push({ time: local(b.t) as Time, position: b.dir === "haussier" ? "belowBar" : "aboveBar", color: b.kind === "CHoCH" ? "#ffd84d" : b.dir === "haussier" ? "#31d17c" : "#ff5252", shape: b.dir === "haussier" ? "arrowUp" : "arrowDown", text: b.kind })
    if (on.SESS && intraday && !["4h"].includes(tf)) for (const s of sessionStarts(bars).slice(-15)) markers.push({ time: local(s.t) as Time, position: "aboveBar", color: "#9be15d", shape: "square", text: s.label })
    if (markers.length) candles.setMarkers(markers.sort((a, b) => (a.time as number) - (b.time as number)))
    for (const m of marks?.lines ?? []) candles.createPriceLine({ price: m.price, color: m.color, lineWidth: 1, lineStyle: m.dashed ? LineStyle.Dashed : LineStyle.Solid, axisLabelVisible: true, title: m.label })
    const byTime = new Map(bars.map((b) => [local(b.t) as number, b]))
    // Tracés : lignes horizontales et bords de zones en lignes de prix, obliques en séries de deux points posés sur les bougies.
    for (const d of lines) {
      if (d.kind === "h") candles.createPriceLine({ price: d.price, color: "#ffd84d", lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: "✎" })
      else if (d.kind === "z") {
        candles.createPriceLine({ price: d.top, color: "rgba(78,164,255,.9)", lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: "zone" })
        candles.createPriceLine({ price: d.bottom, color: "rgba(78,164,255,.9)", lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: true, title: "" })
      } else {
        const slope = (d.b.p - d.a.p) / (d.b.t - d.a.t || 1)
        const at = (t: number) => d.a.p + slope * (t - d.a.t)
        const start = bars.find((b) => b.t >= Math.min(d.a.t, d.b.t)), end = bars[bars.length - 1]
        if (!start || start.t >= end.t) continue
        const ser = chart.addLineSeries({ color: "#ffd84d", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: fmtPrice, autoscaleInfoProvider: () => null })
        ser.setData([{ time: local(start.t) as Time, value: at(start.t) }, { time: local(end.t) as Time, value: at(end.t) }])
      }
    }
    chart.subscribeClick((pt) => {
      if (!drawing || !pt.point) return
      const price = candles.coordinateToPrice(pt.point.y)
      if (price == null) return
      const p = +price.toFixed(decimals)
      if (drawing === "h") { saveLines([...lines, { kind: "h", price: p }]); setDrawing(null); return }
      const bar = pt.time != null ? byTime.get(pt.time as number) : undefined
      const t = bar?.t ?? bars[bars.length - 1].t
      if (!pending.current) { pending.current = { t, p }; return }
      const first = pending.current
      pending.current = null
      if (drawing === "z") saveLines([...lines, { kind: "z", top: Math.max(first.p, p), bottom: Math.min(first.p, p) }])
      else if (t !== first.t) saveLines([...lines, { kind: "t", a: first.t < t ? first : { t, p }, b: first.t < t ? { t, p } : first }])
      setDrawing(null)
    })
    chart.timeScale().fitContent()
    if (bars.length > 180) chart.timeScale().setVisibleLogicalRange({ from: bars.length - 180, to: bars.length + 3 })

    // Calque HTML : fond des zones et profil de volume de la partie visible, recalculés à chaque déplacement.
    const paint = () => {
      const ov = overlayRef.current
      if (!ov) return
      ov.replaceChildren()
      const w = el.clientWidth - chart.priceScale("right").width()
      const mz = marks?.zone
      if (mz) {
        const y1 = candles.priceToCoordinate(mz.top), y2 = candles.priceToCoordinate(mz.bottom)
        if (y1 != null && y2 != null) {
          const div = document.createElement("div")
          div.style.cssText = `position:absolute;left:0;width:${w}px;top:${Math.min(y1, y2)}px;height:${Math.max(1, Math.abs(y2 - y1))}px;background:${mz.color}`
          ov.appendChild(div)
        }
      }
      for (const d of lines) {
        if (d.kind !== "z") continue
        const y1 = candles.priceToCoordinate(d.top), y2 = candles.priceToCoordinate(d.bottom)
        if (y1 == null || y2 == null) continue
        const div = document.createElement("div")
        div.style.cssText = `position:absolute;left:0;width:${w}px;top:${Math.min(y1, y2)}px;height:${Math.max(1, Math.abs(y2 - y1))}px;background:rgba(78,164,255,.12)`
        ov.appendChild(div)
      }
      if (!on.PROFIL) return
      const r = chart.timeScale().getVisibleLogicalRange()
      const vis = r ? bars.slice(Math.max(0, Math.floor(r.from)), Math.min(bars.length, Math.ceil(r.to) + 1)) : bars
      if (vis.length < 5) return
      const vp = volumeProfile(vis, 32)
      const max = Math.max(...vp.rows.map((x) => x.vol)) || 1
      const step = vp.rows.length > 1 ? vp.rows[1].price - vp.rows[0].price : 0
      for (const row of vp.rows) {
        const yt = candles.priceToCoordinate(row.price + step / 2), yb = candles.priceToCoordinate(row.price - step / 2)
        if (yt == null || yb == null) continue
        const inVa = vp.vah != null && vp.val != null && row.price <= vp.vah && row.price >= vp.val
        const isPoc = row.price === vp.poc
        const div = document.createElement("div")
        const bw = (row.vol / max) * w * 0.28
        div.style.cssText = `position:absolute;left:${w - bw}px;width:${bw}px;top:${yt + 0.5}px;height:${Math.max(1, yb - yt - 1)}px;background:${isPoc ? "rgba(255,158,27,.55)" : inVa ? "rgba(140,140,140,.32)" : "rgba(140,140,140,.16)"}`
        ov.appendChild(div)
      }
      const poc = vp.poc != null ? candles.priceToCoordinate(vp.poc) : null
      if (poc != null) {
        const lab = document.createElement("div")
        lab.textContent = "POC"
        lab.style.cssText = `position:absolute;left:${w - 34}px;top:${poc - 14}px;font-size:10px;color:#ff9e1b`
        ov.appendChild(lab)
      }
    }
    let raf = 0
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint) }
    chart.timeScale().subscribeVisibleLogicalRangeChange(schedule)
    chart.subscribeCrosshairMove(schedule)
    schedule()
    chart.subscribeCrosshairMove((p) => setHover(p.time ? byTime.get(p.time as number) ?? null : null))

    let sub: IChartApi | null = null
    if (osc !== "AUCUN" && subRef.current) {
      const se = subRef.current
      sub = createChart(se, { ...theme, layout: { ...theme.layout, ...(moderne ? { attributionLogo: false } : {}) }, width: se.clientWidth, height: se.clientHeight, timeScale: { ...theme.timeScale, visible: false } })
      if (osc === "RSI") {
        const r = sub.addLineSeries({ color: T.rsi, lineWidth: moderne ? 2 : 1, priceLineVisible: false })
        r.setData(calee(bars, rsi(closes)))
        r.createPriceLine({ price: 70, color: T.h70, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" })
        r.createPriceLine({ price: 30, color: T.b30, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" })
      } else {
        const m = macd(closes)
        sub.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }).setData(bars.flatMap((b, i) => (m.hist[i] == null ? [{ time: local(b.t) as Time }] : [{ time: local(b.t) as Time, value: m.hist[i] as number, color: (m.hist[i] as number) >= 0 ? "rgba(49,209,124,.6)" : "rgba(255,82,82,.6)" }])))
        sub.addLineSeries({ color: T.macd, lineWidth: 1, priceLineVisible: false }).setData(calee(bars, m.line))
        sub.addLineSeries({ color: T.signal, lineWidth: 1, priceLineVisible: false }).setData(calee(bars, m.signal))
      }
      const sync = (r: LogicalRange | null) => { if (r) sub?.timeScale().setVisibleLogicalRange(r) }
      chart.timeScale().subscribeVisibleLogicalRangeChange(sync)
      const r0 = chart.timeScale().getVisibleLogicalRange()
      if (r0) sub.timeScale().setVisibleLogicalRange(r0)
    }
    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: el.clientWidth, height: el.clientHeight })
      schedule()
      if (sub && subRef.current) sub.applyOptions({ width: subRef.current.clientWidth, height: subRef.current.clientHeight })
    })
    ro.observe(el)
    if (subRef.current) ro.observe(subRef.current)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); chart.remove(); sub?.remove() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bars, on, osc, intraday, decimals, lines, drawing, tf, marks, moderne])

  const last = bars[bars.length - 1], prev = bars[bars.length - 2]
  const shown = hover ?? last
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {moderne ? (
        <div className="m-outils">
          <Tabs value={tf} options={TFS} onChange={onTf} />
          <Indicateurs on={on} setOn={setOn} couleurs={COLORS} osc={osc} setOsc={setOsc} />
          <span className="m-outils-sep" />
          {([["h", <Minus key="h" size={15} />], ["t", <TrendingUp key="t" size={15} />], ["z", <Square key="z" size={14} />]] as const).map(([m, ic]) => (
            <button key={m} className="m-ico" data-on={drawing === m ? "1" : "0"} aria-label={DRAW_HELP[m][1]} title={DRAW_HELP[m][1]} onClick={() => { pending.current = null; setDrawing((d) => (d === m ? null : m)) }}>{ic}</button>
          ))}
          {lines.length > 0 && <button className="m-ico" onClick={() => saveLines(lines.slice(0, -1))} aria-label="Retirer le dernier tracé" title="Retirer le dernier tracé"><Undo2 size={15} /></button>}
          {lines.length > 0 && <button className="m-ico" onClick={() => saveLines([])} aria-label="Effacer tous les tracés" title={`Effacer ${lines.length} tracé(s)`}><Eraser size={15} /></button>}
          {drawing && <span className="m-aide">{DRAW_HELP[drawing][0]}</span>}
        </div>
      ) : (
      <div className="t-bar">
        <Tabs value={tf} options={TFS} onChange={onTf} />
        <div className="t-tabs">
          {OVERLAYS.map((k) => (
            <button key={k} data-on={on[k] ? "1" : "0"} onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))} style={on[k] && COLORS[k] ? { background: COLORS[k], color: "#000" } : undefined}>{k}</button>
          ))}
        </div>
        <Tabs value={osc} options={[["RSI", "RSI"], ["MACD", "MACD"], ["AUCUN", "—"]]} onChange={setOsc} />
        {(["h", "t", "z"] as const).map((m) => (
          <button key={m} className="t-btn" data-on={drawing === m ? "1" : "0"} onClick={() => { pending.current = null; setDrawing((d) => (d === m ? null : m)) }} title={DRAW_HELP[m][1]}>{drawing === m ? DRAW_HELP[m][0] : m === "h" ? "✎ Ligne" : m === "t" ? "╱ Oblique" : "▭ Zone"}</button>
        ))}
        {lines.length > 0 && <button className="t-btn" onClick={() => saveLines(lines.slice(0, -1))} title="Retirer la dernière ligne">↶</button>}
        {lines.length > 0 && <button className="t-btn danger" onClick={() => saveLines([])}>Effacer {lines.length}</button>}
      </div>
      )}
      <SourceNote source={data?.source} />
      {shown && (
        <div className="t-bar m-ohlc" style={{ gap: 12 }}>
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
      <div style={{ flex: 3, minHeight: moderne ? 100 : 160, position: "relative" }}>
        <div ref={mainRef} style={{ position: "absolute", inset: 0 }} />
        <div ref={overlayRef} style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", zIndex: 3 }} />
      </div>
      {osc !== "AUCUN" && <div ref={subRef} style={{ flex: 1, minHeight: moderne ? 46 : 70, borderTop: "1px solid var(--t-line)" }} />}
    </div>
  )
}

type Etat = Record<Overlay, boolean>
/** Menu des indicateurs (thème moderne) : une ligne par couche, avec sa couleur. */
function Indicateurs({ on, setOn, couleurs, osc, setOsc }: { on: Etat; setOn: (f: (o: Etat) => Etat) => void; couleurs: Record<string, string>; osc: "RSI" | "MACD" | "AUCUN"; setOsc: (o: "RSI" | "MACD" | "AUCUN") => void }) {
  const [ouvert, setOuvert] = useState(false), ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const d = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOuvert(false) }, k = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false) }
    window.addEventListener("mousedown", d); window.addEventListener("keydown", k)
    return () => { window.removeEventListener("mousedown", d); window.removeEventListener("keydown", k) }
  }, [ouvert])
  const n = OVERLAYS.filter((k) => on[k]).length
  return (
    <div className="m-menu" ref={ref}>
      <button className="m-btn" aria-label="Indicateurs" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}><SlidersHorizontal size={14} /><span>Indicateurs</span><em>{n}</em></button>
      {ouvert && (
        <div className="m-pop">
          {OVERLAYS.map((k) => <button key={k} role="menuitemcheckbox" aria-checked={on[k]} onClick={() => setOn((o) => ({ ...o, [k]: !o[k] }))}><i style={{ background: couleurs[k] ?? "#8b909c" }} />{NOMS[k]}{on[k] && <Check size={14} />}</button>)}
          <p>Sous le graphique</p>
          <Tabs value={osc} options={[["RSI", "RSI"], ["MACD", "MACD"], ["AUCUN", "Rien"]]} onChange={setOsc} />
        </div>
      )}
    </div>
  )
}
