/** Détection de configurations techniques et statistiques horaires (calculs purs). */
import { adx, atr, lastVal, rsi, sma, type Bar } from "./indicators"

export type ScanSignal = { key: string; label: string; side: 1 | -1 | 0 }

const lastN = <T,>(a: T[], n: number) => a.slice(Math.max(0, a.length - n))

/** Configurations sur bougies journalières (la dernière bougie peut être en cours). */
export function scanBars(bars: Bar[]): { signals: ScanSignal[]; adx: number | null; regime: "Tendance" | "Range" | "Transition" | null; rsi: number | null; atrPct: number | null } {
  if (bars.length < 60) return { signals: [], adx: null, regime: null, rsi: null, atrPct: null }
  const closes = bars.map((b) => b.c)
  const last = bars.at(-1)!, prev = bars.slice(-21, -1)
  const out: ScanSignal[] = []
  const hi20 = Math.max(...prev.map((b) => b.h)), lo20 = Math.min(...prev.map((b) => b.l))
  if (last.c > hi20) out.push({ key: "brk20up", label: "Cassure du plus haut 20 jours", side: 1 })
  if (last.c < lo20) out.push({ key: "brk20dn", label: "Cassure du plus bas 20 jours", side: -1 })
  const y = lastN(bars, 252)
  const hi52 = Math.max(...y.map((b) => b.h)), lo52 = Math.min(...y.map((b) => b.l))
  if (last.c >= hi52 * 0.99) out.push({ key: "hi52", label: "À moins de 1 % du plus haut 1 an", side: 1 })
  if (last.c <= lo52 * 1.01) out.push({ key: "lo52", label: "À moins de 1 % du plus bas 1 an", side: -1 })
  const r = rsi(closes), rv = lastVal(r)
  if (rv != null && rv >= 70) out.push({ key: "rsi70", label: `RSI en surachat (${rv.toFixed(0)})`, side: -1 })
  if (rv != null && rv <= 30) out.push({ key: "rsi30", label: `RSI en survente (${rv.toFixed(0)})`, side: 1 })
  // Divergence : nouveau plus haut (bas) des prix sur 10 jours sans nouveau plus haut (bas) du RSI sur la même fenêtre
  const w = 10, pPrev = closes.slice(-2 * w, -w), pNow = closes.slice(-w), rPrev = r.slice(-2 * w, -w).filter((x): x is number => x != null), rNow = r.slice(-w).filter((x): x is number => x != null)
  if (pPrev.length && rPrev.length && rNow.length) {
    if (Math.max(...pNow) > Math.max(...pPrev) && Math.max(...rNow) < Math.max(...rPrev) - 2) out.push({ key: "divbear", label: "Divergence baissière prix / RSI", side: -1 })
    if (Math.min(...pNow) < Math.min(...pPrev) && Math.min(...rNow) > Math.min(...rPrev) + 2) out.push({ key: "divbull", label: "Divergence haussière prix / RSI", side: 1 })
  }
  const s50 = sma(closes, 50), s200 = sma(closes, 200)
  for (let k = 1; k <= 10 && bars.length > 201; k++) {
    const i = bars.length - k, a0 = s50[i - 1], a1 = s50[i], b0 = s200[i - 1], b1 = s200[i]
    if (a0 == null || a1 == null || b0 == null || b1 == null) continue
    if (a0 <= b0 && a1 > b1) { out.push({ key: "golden", label: `Croisement MM50 au-dessus de la MM200 (${k === 1 ? "aujourd'hui" : `il y a ${k - 1} j`})`, side: 1 }); break }
    if (a0 >= b0 && a1 < b1) { out.push({ key: "death", label: `Croisement MM50 sous la MM200 (${k === 1 ? "aujourd'hui" : `il y a ${k - 1} j`})`, side: -1 }); break }
  }
  const ranges = lastN(bars, 7).map((b) => b.h - b.l)
  if (ranges.at(-1)! === Math.min(...ranges)) out.push({ key: "nr7", label: "Range le plus étroit des 7 jours : compression avant mouvement", side: 0 })
  const pb = bars.at(-2)!
  if (last.h <= pb.h && last.l >= pb.l) out.push({ key: "inside", label: "Inside day (dans la bougie de la veille)", side: 0 })
  const a = atr(bars), av = lastVal(a)
  if (av && last.h - last.l > 2 * av) out.push({ key: "expand", label: "Range du jour supérieur à 2 ATR : expansion de volatilité", side: last.c >= last.o ? 1 : -1 })
  const ad = adx(bars), adv = lastVal(ad.adx)
  const regime = adv == null ? null : adv >= 25 ? "Tendance" : adv < 20 ? "Range" : "Transition"
  return { signals: out, adx: adv, regime, rsi: rv, atrPct: av ? (av / last.c) * 100 : null }
}

/** Statistiques horaires (heure de Paris) sur un historique de bougies d'une heure. */
export function hourStats(bars: Bar[], tz = "Europe/Paris") {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23", weekday: "short" })
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, n: 0, absMove: 0, range: 0, up: 0 }))
  const days: Record<string, { n: number; range: number }> = {}
  const byDay = new Map<string, { h: number; l: number; o: number; wd: string }>()
  for (const b of bars) {
    if (!b.o) continue
    const p = Object.fromEntries(fmt.formatToParts(new Date(b.t * 1000)).map((x) => [x.type, x.value]))
    const h = Number(p.hour) % 24
    const x = hours[h]
    x.n++; x.absMove += Math.abs(b.c / b.o - 1) * 100; x.range += ((b.h - b.l) / b.o) * 100; if (b.c > b.o) x.up++
    const dk = new Date(b.t * 1000).toLocaleDateString("en-CA", { timeZone: tz })
    const d = byDay.get(dk)
    if (!d) byDay.set(dk, { h: b.h, l: b.l, o: b.o, wd: p.weekday }); else { d.h = Math.max(d.h, b.h); d.l = Math.min(d.l, b.l) }
  }
  for (const d of byDay.values()) { const k = d.wd; days[k] ??= { n: 0, range: 0 }; days[k].n++; days[k].range += ((d.h - d.l) / d.o) * 100 }
  const rows = hours.map((x) => ({ hour: x.hour, n: x.n, avgAbsPct: x.n ? x.absMove / x.n : null, avgRangePct: x.n ? x.range / x.n : null, upShare: x.n ? x.up / x.n : null }))
  const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sun", "Sat"]
  const fr: Record<string, string> = { Mon: "Lundi", Tue: "Mardi", Wed: "Mercredi", Thu: "Jeudi", Fri: "Vendredi", Sat: "Samedi", Sun: "Dimanche" }
  const weekdays = order.filter((k) => days[k]?.n > 4).map((k) => ({ day: fr[k], n: days[k].n, avgRangePct: days[k].range / days[k].n }))
  const best = [...rows].filter((r) => r.n > 20).sort((a, b) => (b.avgRangePct ?? 0) - (a.avgRangePct ?? 0)).slice(0, 3).map((r) => r.hour)
  return { rows, weekdays, best, days: byDay.size }
}
