"use client"

/** Courbes datées du thème moderne : moteur TradingView Lightweight Charts, lecture au survol et choix de la période. */
import { createChart, CrosshairMode, LineStyle, LineType, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts"
import { useEffect, useMemo, useRef, useState } from "react"
import { alpha, couleurReelle, TOILE } from "./theme"
import type { LineSeries } from "./ui"

const nombre = (v: number) => (Math.abs(v) >= 1000 ? new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(v) : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 2, minimumFractionDigits: Math.abs(v) >= 100 ? 0 : 2 }).format(v))
const PERIODES: [string, number][] = [["3 m", 92], ["6 m", 183], ["1 a", 366], ["3 a", 1097], ["Tout", 0]]
const jourTexte = (t: number) => new Date(t * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })

export function CourbeModerne({ series, h = 170, unitLeft = "", unitRight = "", zero = false }: { series: LineSeries[]; h?: number; unitLeft?: string; unitRight?: string; zero?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), graphe = useRef<IChartApi | null>(null)
  const [lu, setLu] = useState<{ t: number; v: (number | null)[] } | null>(null), [per, setPer] = useState(0)
  // Dates en secondes, triées et sans doublon : le moteur l'exige
  const S = useMemo(() => series.map((s) => { const m = new Map<number, number>(); for (const p of s.points) { const t = Date.parse(p.date) / 1000; if (Number.isFinite(t) && Number.isFinite(p.value)) m.set(t, p.value) } return { ...s, d: [...m].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v })) } }).filter((s) => s.d.length > 1), [series])
  const bornes = useMemo(() => { const a = Math.min(...S.map((s) => s.d[0].time as number)), z = Math.max(...S.map((s) => s.d[s.d.length - 1].time as number)); return [a, z] }, [S])
  const deux = S.some((s) => s.right) && S.some((s) => !s.right), un = (s: { right?: boolean }) => (s.right ? unitRight : unitLeft)
  useEffect(() => {
    const el = ref.current; if (!el || !S.length) return
    const T = TOILE.moderne, c = createChart(el, {
      width: el.clientWidth, height: h, layout: { background: { color: "transparent" }, textColor: T.texte, fontFamily: getComputedStyle(el).fontFamily, fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: T.grille } }, crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: "rgba(255,255,255,.28)", width: 1, style: LineStyle.Solid, labelVisible: false }, horzLine: { visible: false, labelVisible: false } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.1, bottom: 0.06 } }, leftPriceScale: { visible: deux, borderVisible: false, scaleMargins: { top: 0.1, bottom: 0.06 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, lockVisibleTimeRangeOnResize: true }, handleScroll: { mouseWheel: false, pressedMouseMove: true, vertTouchDrag: false, horzTouchDrag: true }, handleScale: false, localization: { locale: "fr-FR" },
    })
    graphe.current = c
    const L = S.map((s, i) => {
      const col = couleurReelle(el, s.color), fond = i === 0 && !s.dashed && S.filter((x) => !x.dashed).length <= 2
      const o = { lineWidth: 2 as const, priceScaleId: deux && !s.right ? "left" : "right", priceLineVisible: false, lastValueVisible: false, lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid, lineType: s.d.length < 60 ? LineType.Curved : LineType.Simple, crosshairMarkerRadius: 4, crosshairMarkerBorderColor: "#101216", crosshairMarkerBorderWidth: 2, priceFormat: { type: "custom" as const, minMove: 0.0001, formatter: (v: number) => nombre(v) + un(s) }, ...(zero && !s.right ? { autoscaleInfoProvider: (f: () => { priceRange: { minValue: number; maxValue: number } } | null) => { const r = f(); return r && { ...r, priceRange: { minValue: Math.min(0, r.priceRange.minValue), maxValue: Math.max(0, r.priceRange.maxValue) } } } } : {}) }
      const ser: ISeriesApi<"Area"> | ISeriesApi<"Line"> = fond ? c.addAreaSeries({ ...o, lineColor: col, topColor: alpha(col, 0.26), bottomColor: alpha(col, 0) }) : c.addLineSeries({ ...o, color: col })
      ser.setData(s.d); if (i === 0 && zero) ser.createPriceLine({ price: 0, color: "rgba(255,255,255,.22)", lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: "" })
      return ser
    })
    c.subscribeCrosshairMove((p) => { if (p.time == null || !p.point) { setLu(null); return } setLu({ t: p.time as number, v: L.map((s) => { const q = p.seriesData.get(s) as { value?: number } | undefined; return q?.value ?? null }) }) })
    c.timeScale().fitContent()
    const ro = new ResizeObserver(() => { c.applyOptions({ width: el.clientWidth }); c.timeScale().fitContent() }); ro.observe(el)
    return () => { ro.disconnect(); graphe.current = null; c.remove() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, h, deux, zero, unitLeft, unitRight])
  useEffect(() => { const c = graphe.current; if (!c) return; if (!per) c.timeScale().fitContent(); else c.timeScale().setVisibleRange({ from: Math.max(bornes[0], bornes[1] - per * 86400) as UTCTimestamp, to: bornes[1] as UTCTimestamp }) }, [per, bornes])
  if (!S.length) return <div className="t-dim">Pas assez de données pour le graphique.</div>
  const duree = (bornes[1] - bornes[0]) / 86400, choix = PERIODES.filter(([, j]) => !j || j < duree * 0.8)
  return (
    <div className="m-courbe">
      <div className="m-legende">
        {S.map((s, i) => { const v = lu ? lu.v[i] : s.d[s.d.length - 1].value; return <span key={s.name}><i data-tirets={s.dashed ? "1" : undefined} style={{ background: s.color }} />{s.name}<b>{v == null ? "–" : `${nombre(v)}${un(s)}`}</b></span> })}
        <span className="m-legende-date">{lu ? jourTexte(lu.t) : null}</span>
        {choix.length > 1 && <span className="m-periodes">{choix.map(([n, j]) => <button key={n} data-on={per === j ? "1" : "0"} onClick={() => setPer(j)}>{n}</button>)}</span>}
      </div>
      <div ref={ref} style={{ height: h }} />
    </div>
  )
}
