/**
 * Suivi « sur papier » de la tendance crypto (recherche v14, règle C2) : on détient BTC ou ETH au comptant quand sa
 * moyenne des 10 derniers jours est au-dessus de celle des 50 jours, sinon on est hors du marché. Panier à parts égales,
 * 0,10 % de frais à chaque entrée ou sortie, décision à la clôture (UTC) et effet le lendemain. Aucun ordre n'est passé.
 */
export const CRYPTO_FEE = 0.001
export type Close = { date: string; c: number }

const sma = (c: number[], n: number, i: number) => (i + 1 < n ? NaN : c.slice(i + 1 - n, i + 1).reduce((s, v) => s + v, 0) / n)

/** Position (1 = détenu, 0 = dehors) décidée à chaque clôture. */
export function maSignal(c: number[], fast = 10, slow = 50): number[] {
  return c.map((_, i) => { const f = sma(c, fast, i), s = sma(c, slow, i); return Number.isFinite(f) && Number.isFinite(s) && f > s ? 1 : 0 })
}

/** Rendement journalier de la règle à partir de `start` (inclus : le premier jour compté est celui qui suit la décision de `start`). */
export function paperReturns(closes: Close[], start: string): { date: string; r: number; pos: number }[] {
  const c = closes.map((x) => x.c), sig = maSignal(c)
  const out: { date: string; r: number; pos: number }[] = []
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1].date < start) continue
    const p = sig[i - 1], prev = i >= 2 && closes[i - 2].date >= start ? sig[i - 2] : 0
    const r = p * (c[i] / c[i - 1] - 1) - Math.abs(p - prev) * CRYPTO_FEE
    out.push({ date: closes[i].date, r, pos: p })
  }
  return out
}

/** Rendement journalier du panier à parts égales (moyenne des pièces disponibles ce jour-là). */
export function basketSeries(series: { date: string; r: number }[][]): { date: string; r: number }[] {
  const by = new Map<string, number[]>()
  for (const s of series) for (const x of s) by.set(x.date, [...(by.get(x.date) ?? []), x.r])
  return [...by.keys()].sort().map((date) => { const v = by.get(date)!; return { date, r: v.reduce((a, b) => a + b, 0) / v.length } })
}

/** Panier à parts égales : moyenne des rendements des pièces disponibles chaque jour, puis cumul. */
export function basketPaper(series: { date: string; r: number }[][]): { days: number; total: number; maxDD: number } {
  const by = new Map<string, number[]>()
  for (const s of series) for (const x of s) by.set(x.date, [...(by.get(x.date) ?? []), x.r])
  let eq = 1, peak = 1, maxDD = 0
  const dates = [...by.keys()].sort()
  for (const d of dates) { const v = by.get(d)!; eq *= 1 + v.reduce((a, b) => a + b, 0) / v.length; peak = Math.max(peak, eq); maxDD = Math.max(maxDD, 1 - eq / peak) }
  return { days: dates.length, total: eq - 1, maxDD }
}
