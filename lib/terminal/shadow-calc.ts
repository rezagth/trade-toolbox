/**
 * Contrôle de la source de prix (logique pure) : le robot calcule ses signaux sur les prix de Yahoo mais exécute chez
 * Capital.com. On recalcule les mêmes règles sur les prix de Capital.com, sans ordre, et on compare les entrées.
 */
import type { Day } from "./bot-calc"

export type CapPrice = { snapshotTimeUTC?: string; openPrice?: { bid?: number; ask?: number }; highPrice?: { bid?: number; ask?: number }; lowPrice?: { bid?: number; ask?: number }; closePrice?: { bid?: number; ask?: number } }

const midOf = (p?: { bid?: number; ask?: number }) => (p?.bid != null && p?.ask != null ? (p.bid + p.ask) / 2 : p?.bid ?? p?.ask ?? null)

/** Bougies Capital.com (cours acheteur et vendeur) → bougies au prix milieu, horodatées en secondes. */
export function capBars(prices: CapPrice[]) {
  const out: { t: number; o: number; h: number; l: number; c: number; v: number }[] = []
  for (const p of prices) {
    const o = midOf(p.openPrice), h = midOf(p.highPrice), l = midOf(p.lowPrice), c = midOf(p.closePrice)
    const t = p.snapshotTimeUTC ? Date.parse(p.snapshotTimeUTC.endsWith("Z") ? p.snapshotTimeUTC : `${p.snapshotTimeUTC}Z`) / 1000 : NaN
    if (o == null || h == null || l == null || c == null || !Number.isFinite(t)) continue
    out.push({ t, o, h, l, c, v: 0 })
  }
  return out
}

/** Remplace les jours recalculés dans l'historique stocké (les jours récents peuvent avoir changé). */
export function mergeDays(old: Day[], fresh: Day[]): Day[] {
  if (!fresh.length) return old
  const from = fresh[0].date
  return [...old.filter((d) => d.date < from), ...fresh]
}

/** Accord des entrées entre deux calculs sur une même période : part des entrées communes (marché, règle, date). */
export function compareEntries(
  a: { market: string; label: string; entryDate: string; dir: 1 | -1; entry?: number; stop?: number }[],
  b: { market: string; label: string; entryDate: string; dir: 1 | -1; entry?: number; stop?: number }[],
  from: string,
) {
  const key = (t: { market: string; label: string; entryDate: string; dir: 1 | -1 }) => `${t.market}|${t.label}|${t.entryDate}|${t.dir}`
  const aa = a.filter((t) => t.entryDate >= from), bb = b.filter((t) => t.entryDate >= from)
  const A = new Set(aa.map(key)), B = new Set(bb.map(key))
  const both = [...A].filter((k) => B.has(k)), union = new Set([...A, ...B]).size
  const bByKey = new Map(bb.map((t) => [key(t), t]))
  const entryGaps: number[] = [], stopGaps: number[] = []
  for (const t of aa) {
    const other = bByKey.get(key(t))
    if (!other || !(t.entry && t.entry > 0)) continue
    if (other.entry != null) entryGaps.push(Math.abs(other.entry / t.entry - 1) * 100)
    if (t.stop != null && other.stop != null) stopGaps.push(Math.abs(other.stop - t.stop) / t.entry * 100)
  }
  const median = (x: number[]) => {
    if (!x.length) return null
    const sorted = [...x].sort((u, v) => u - v), mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  }
  return {
    from, yahoo: A.size, capital: B.size, common: both.length, agreement: union ? both.length / union : null,
    medianEntryGapPct: median(entryGaps), medianStopGapPct: median(stopGaps),
    onlyYahoo: [...A].filter((k) => !B.has(k)).slice(-20), onlyCapital: [...B].filter((k) => !A.has(k)).slice(-20),
  }
}
