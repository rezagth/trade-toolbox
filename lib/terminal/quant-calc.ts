/**
 * Outils quantitatifs du terminal (fonctions pures, testées) :
 * corrélations entre marchés et risque combiné, solidité statistique d'un avantage,
 * probabilité de passer une étape de prop firm, régime de volatilité du jour.
 */
import { groupCandles } from "./setup-calc"

type Bar = { t: number; o: number; h: number; l: number; c: number; v?: number }

// ─── Générateur pseudo-aléatoire reproductible (mêmes chiffres à chaque rechargement) ───
export function rng(seed = 42) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ─── 1. Corrélations et risque combiné ───────────────────────────────────────
/** Matrice de corrélation des rendements horaires alignés (mêmes heures pour tous), sur les `n` dernières heures. */
export function corrMatrix(series: Record<string, Bar[]>, n = 240): Record<string, Record<string, number | null>> {
  const keys = Object.keys(series)
  const maps = keys.map((k) => new Map(series[k].map((b) => [b.t, b.c])))
  const times = [...maps[0]?.keys() ?? []].filter((t) => maps.every((m) => m.has(t))).sort((a, b) => a - b).slice(-(n + 1))
  const rets = maps.map((m) => times.slice(1).map((t, i) => Math.log(m.get(t)! / m.get(times[i])!)))
  const out: Record<string, Record<string, number | null>> = {}
  keys.forEach((a, i) => { out[a] = {}; keys.forEach((b, j) => { out[a][b] = i === j ? 1 : pearson(rets[i], rets[j]) }) })
  return out
}

export function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length)
  if (n < 20) return null
  let sa = 0, sb = 0
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i] }
  const ma = sa / n, mb = sb / n
  let c = 0, va = 0, vb = 0
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; c += x * y; va += x * x; vb += y * y }
  return va && vb ? c / Math.sqrt(va * vb) : null
}

export type Position = { market: string; dir: 1 | -1; riskUsd: number; label?: string }
/**
 * Risque combiné de plusieurs positions : √(Σᵢ Σⱼ rᵢ rⱼ dᵢ dⱼ ρᵢⱼ). Deux positions corrélées à 0,95 dans le même sens
 * comptent presque double ; deux positions opposées sur des marchés liés se compensent.
 * `linked` : paires qui font le même pari (corrélation effective ≥ 0,6).
 */
export function combinedRisk(pos: Position[], corr: Record<string, Record<string, number | null>>) {
  let v = 0
  const linked: { a: Position; b: Position; rho: number }[] = []
  for (let i = 0; i < pos.length; i++) for (let j = 0; j < pos.length; j++) {
    const rho = i === j ? 1 : corr[pos[i].market]?.[pos[j].market] ?? 0
    const eff = (rho ?? 0) * pos[i].dir * pos[j].dir
    v += pos[i].riskUsd * pos[j].riskUsd * eff
    if (j > i && eff >= 0.6) linked.push({ a: pos[i], b: pos[j], rho: eff })
  }
  const sum = pos.reduce((a, p) => a + p.riskUsd, 0)
  return { combined: Math.sqrt(Math.max(0, v)), sum, linked, equivalent: pos.length ? Math.sqrt(Math.max(0, v)) / (sum / pos.length || 1) : 0 }
}

// ─── 2. Chance ou avantage ? ─────────────────────────────────────────────────
/**
 * Solidité statistique d'une série de résultats (en R ou en $) :
 * moyenne, écart type, marge d'erreur à 95 %, probabilité (bootstrap) que la vraie moyenne soit positive,
 * et nombre de trades nécessaires pour que la marge d'erreur devienne plus petite que la moyenne observée.
 */
export function edgeStats(xs: number[], B = 4000, seed = 7) {
  const n = xs.length
  if (n < 2) return null
  const mean = xs.reduce((a, b) => a + b, 0) / n
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
  const se = sd / Math.sqrt(n)
  const t = tCrit(n - 1)
  const r = rng(seed)
  let pos = 0
  const means: number[] = []
  for (let k = 0; k < B; k++) {
    let s = 0
    for (let i = 0; i < n; i++) s += xs[Math.floor(r() * n)]
    const m = s / n
    means.push(m)
    if (m > 0) pos++
  }
  means.sort((a, b) => a - b)
  const needed = mean !== 0 && sd > 0 ? Math.ceil(((1.96 * sd) / Math.abs(mean)) ** 2) : null
  const lo = mean - t * se, hi = mean + t * se
  const verdict: "avantage probable" | "perte probable" | "pas encore prouvé" = lo > 0 ? "avantage probable" : hi < 0 ? "perte probable" : "pas encore prouvé"
  return { n, mean, sd, se, lo, hi, bootLo: means[Math.floor(B * 0.025)], bootHi: means[Math.floor(B * 0.975)], pPositive: pos / B, needed, missing: needed != null ? Math.max(0, needed - n) : null, verdict }
}

/** Valeur critique de Student à 95 % (bilatéral) : table pour les petits échantillons, 1,96 au-delà. */
export function tCrit(df: number) {
  const T = [12.71, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]
  return df < 1 ? Infinity : df <= 30 ? T[df - 1] : df <= 60 ? 2.0 : df <= 120 ? 1.98 : 1.96
}

// ─── 3. Probabilité de passer l'étape ────────────────────────────────────────
export type PassInput = {
  balance: number; size: number; target: number | null; floor: number; dailyLimitPct: number | null
  maxTradesPerDay: number; tradesPerDay: number
  /** Résultats en R (si les stops sont connus) : on peut alors tester plusieurs risques par trade. */
  rs?: number[]
  /** Sinon : résultats en $ tels quels (même taille de position que par le passé). */
  pnls?: number[]
  horizonTrades?: number
}
export type PassResult = { riskPct: number | null; pass: number; bust: number; open: number; medianTrades: number | null }

/**
 * Monte-Carlo par rééchantillonnage des vrais trades, en deux temps pour tenir compte de l'incertitude :
 * chaque simulation tire d'abord un « historique possible » (les n trades rééchantillonnés, donc une moyenne
 * qui varie d'une simulation à l'autre), puis enchaîne des trades tirés dans cet historique jusqu'à l'objectif,
 * le plancher (ou la perte du jour) ou la fin de l'horizon.
 * `zeroEdge` : même dispersion mais moyenne ramenée à 0 (ce que donnerait la seule chance).
 */
export function passProbability(x: PassInput, sims = 3000, seed = 11): { mode: "R" | "$"; rows: PassResult[]; best: PassResult | null; zeroEdge: PassResult | null } {
  const horizon = x.horizonTrades ?? 200
  const run = (xs: number[], scale: (v: number) => number): PassResult => {
    const r = rng(seed)
    const n = xs.length
    let pass = 0, bust = 0
    const lens: number[] = []
    const pool = new Array<number>(n)
    for (let s = 0; s < sims; s++) {
      for (let i = 0; i < n; i++) pool[i] = xs[Math.floor(r() * n)]
      let bal = x.balance, dayStart = bal, inDay = 0
      for (let k = 1; k <= horizon; k++) {
        if (inDay >= Math.max(1, x.tradesPerDay)) { inDay = 0; dayStart = bal }
        bal += scale(pool[Math.floor(r() * n)]); inDay++
        if (bal <= x.floor || (x.dailyLimitPct != null && dayStart - bal >= dayStart * (x.dailyLimitPct / 100))) { bust++; break }
        if (x.target != null && bal >= x.target) { pass++; lens.push(k); break }
      }
    }
    lens.sort((a, b) => a - b)
    return { riskPct: null, pass: pass / sims, bust: bust / sims, open: 1 - (pass + bust) / sims, medianTrades: lens.length ? lens[Math.floor(lens.length / 2)] : null }
  }
  const demean = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return xs.map((v) => v - m) }
  if (x.rs && x.rs.length >= 10) {
    const rs = x.rs
    const rows = [0.25, 0.5, 0.75, 1, 1.5, 2].map((pct) => ({ ...run(rs, (v) => v * x.size * (pct / 100)), riskPct: pct }))
    const best = [...rows].sort((a, b) => b.pass - a.pass || a.bust - b.bust)[0]
    return { mode: "R", rows, best, zeroEdge: { ...run(demean(rs), (v) => v * x.size * (best.riskPct! / 100)), riskPct: best.riskPct } }
  }
  const p = x.pnls ?? []
  if (p.length < 5) return { mode: "$", rows: [], best: null, zeroEdge: null }
  const row = run(p, (v) => v)
  return { mode: "$", rows: [row], best: row, zeroEdge: run(demean(p), (v) => v) }
}

// ─── 4. Régime de volatilité du jour ─────────────────────────────────────────
export type VolRegime = {
  adr: number; todayRange: number; todayHigh: number; todayLow: number; usedPct: number
  pctile: number; regime: "calme" | "normal" | "agité"
  roomDown: number; roomUp: number
}
/**
 * À partir des bougies H1 : amplitude des journées (17 h New York → 17 h), amplitude moyenne sur 20 jours,
 * rang de l'amplitude récente (ATR 5 jours) parmi les 3 derniers mois, part de l'amplitude moyenne déjà faite aujourd'hui,
 * et marge restante vers le bas et vers le haut si la journée fait son amplitude moyenne.
 */
export function volRegime(h1: Bar[], price: number): VolRegime | null {
  const days = groupCandles(h1 as never, 86_400, 3600)
  if (days.length < 25) return null
  const today = days[days.length - 1], past = days.slice(0, -1)
  const ranges = past.map((d) => d.h - d.l)
  const adr = avg(ranges.slice(-20))
  const atr5 = ranges.map((_, i) => (i >= 4 ? avg(ranges.slice(i - 4, i + 1)) : null)).filter((v): v is number => v != null)
  const cur = atr5[atr5.length - 1]
  const pctile = atr5.filter((v) => v <= cur).length / atr5.length
  const todayRange = today.h - today.l
  return {
    adr, todayRange, todayHigh: today.h, todayLow: today.l, usedPct: (todayRange / adr) * 100,
    pctile, regime: pctile >= 0.7 ? "agité" : pctile <= 0.3 ? "calme" : "normal",
    roomDown: Math.max(0, price - (today.h - adr)), roomUp: Math.max(0, today.l + adr - price),
  }
}

/** Score du détecteur par régime de volatilité au moment de chaque setup (rang de l'ATR 5 jours ce jour-là). */
export function scoreByRegime(results: { t: number; r: number }[], h1: Bar[]) {
  const days = groupCandles(h1 as never, 86_400, 3600)
  const ranges = days.map((d) => d.h - d.l)
  const atr = ranges.map((_, i) => (i >= 5 ? avg(ranges.slice(i - 5, i)) : null))
  const regimeAt = (t: number) => {
    const i = days.findIndex((d) => t >= d.t && t < d.tEnd)
    if (i < 0 || atr[i] == null) return null
    const hist = atr.slice(0, i + 1).filter((v): v is number => v != null)
    const p = hist.filter((v) => v <= atr[i]!).length / hist.length
    return p >= 0.7 ? "agité" : p <= 0.3 ? "calme" : "normal"
  }
  const out: Record<string, { n: number; total: number }> = { calme: { n: 0, total: 0 }, normal: { n: 0, total: 0 }, agité: { n: 0, total: 0 } }
  for (const s of results) {
    const g = regimeAt(s.t)
    if (!g) continue
    out[g].n++; out[g].total += s.r
  }
  return Object.entries(out).map(([k, v]) => ({ regime: k as "calme" | "normal" | "agité", n: v.n, avgR: v.n ? v.total / v.n : null }))
}

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
