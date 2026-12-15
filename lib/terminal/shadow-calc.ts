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
export function compareEntries(a: { market: string; label: string; entryDate: string }[], b: { market: string; label: string; entryDate: string }[], from: string) {
  const key = (t: { market: string; label: string; entryDate: string }) => `${t.market}|${t.label}|${t.entryDate}`
  const A = new Set(a.filter((t) => t.entryDate >= from).map(key)), B = new Set(b.filter((t) => t.entryDate >= from).map(key))
  const both = [...A].filter((k) => B.has(k))
  const union = new Set([...A, ...B]).size
  return { from, yahoo: A.size, capital: B.size, common: both.length, agreement: union ? both.length / union : null, onlyYahoo: [...A].filter((k) => !B.has(k)).slice(-20), onlyCapital: [...B].filter((k) => !A.has(k)).slice(-20) }
}
