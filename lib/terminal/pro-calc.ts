/**
 * Outils quant et techniques avancés : facteurs cross-asset, paires et cointégration, confluence multi-unités
 * de temps, force relative. Fonctions pures, sans réseau. Des mesures, jamais des signaux d'entrée.
 */
import { atr, rsi, sma, type Bar } from "./indicators"

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN)
const sd = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }

// ─── Facteurs cross-asset ───────────────────────────────────────────────────
export type FactorRow = { symbol: string; cls: string; mom12: number | null; mom3: number | null; trend: number | null; vol: number | null; carry: number | null; value: number | null }

/** Momentum 12 mois hors dernier mois, momentum 3 mois, écart à la moyenne 200 jours, volatilité 60 jours. */
export function priceFactors(closes: number[]) {
  const n = closes.length, last = closes[n - 1]
  const at = (k: number) => (n > k ? closes[n - 1 - k] : null)
  const r = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? a / b - 1 : null)
  const ma200 = n >= 200 ? mean(closes.slice(-200)) : null
  const lr = closes.slice(-61).slice(1).map((x, i) => Math.log(x / closes.slice(-61)[i]))
  return {
    mom12: r(at(21), at(252)),
    mom3: r(last, at(63)),
    trend: ma200 ? last / ma200 - 1 : null,
    vol: lr.length >= 40 ? sd(lr) * Math.sqrt(252) : null,
  }
}

/** Score composite : moyenne des scores standardisés (momentum, tendance, portage, valeur ; volatilité basse). */
export function factorScores(rows: FactorRow[]) {
  const keys: { k: keyof FactorRow; sign: 1 | -1 }[] = [{ k: "mom12", sign: 1 }, { k: "mom3", sign: 1 }, { k: "trend", sign: 1 }, { k: "carry", sign: 1 }, { k: "value", sign: 1 }, { k: "vol", sign: -1 }]
  const z: Record<string, Record<string, number | null>> = {}
  for (const { k, sign } of keys) {
    const vals = rows.map((r) => r[k] as number | null).filter((v): v is number => v != null && Number.isFinite(v))
    const m = mean(vals), s = sd(vals)
    for (const r of rows) {
      const v = r[k] as number | null
      ;(z[r.symbol] ??= {})[k] = v != null && Number.isFinite(v) && s > 0 ? Math.max(-3, Math.min(3, (sign * (v - m)) / s)) : null
    }
  }
  return rows.map((r) => {
    const zs = z[r.symbol]
    const avail = Object.values(zs).filter((v): v is number => v != null)
    return { ...r, z: zs, score: avail.length ? mean(avail) : null }
  }).sort((a, b) => (b.score ?? -9) - (a.score ?? -9))
}

// ─── Paires et cointégration (Engle-Granger) ────────────────────────────────
/** Aligne deux séries datées (AAAA-MM-JJ) sur leurs dates communes. */
export function align(a: { d: string; c: number }[], b: { d: string; c: number }[]) {
  const mb = new Map(b.map((x) => [x.d, x.c]))
  const out: { d: string; a: number; b: number }[] = []
  for (const x of a) { const y = mb.get(x.d); if (y != null && x.c > 0 && y > 0) out.push({ d: x.d, a: x.c, b: y }) }
  return out
}

function olsFit(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y)
  let sxy = 0, sxx = 0
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2 }
  const beta = sxx > 0 ? sxy / sxx : NaN
  return { alpha: my - beta * mx, beta }
}

/**
 * Test ADF (une retard) sur une série : Δe(t) = γ·e(t−1) + φ·Δe(t−1) + ε. Renvoie la statistique t de γ.
 * Sans constante : les résidus d'une régression sont centrés.
 */
export function adfStat(e: number[]) {
  const n = e.length
  if (n < 30) return null
  const y: number[] = [], x1: number[] = [], x2: number[] = []
  for (let t = 2; t < n; t++) { y.push(e[t] - e[t - 1]); x1.push(e[t - 1]); x2.push(e[t - 1] - e[t - 2]) }
  // Moindres carrés à deux variables sans constante
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0
  for (let i = 0; i < y.length; i++) { a11 += x1[i] ** 2; a12 += x1[i] * x2[i]; a22 += x2[i] ** 2; b1 += x1[i] * y[i]; b2 += x2[i] * y[i] }
  const det = a11 * a22 - a12 * a12
  if (!(Math.abs(det) > 0)) return null
  const g = (b1 * a22 - b2 * a12) / det, p = (a11 * b2 - a12 * b1) / det
  let sse = 0
  for (let i = 0; i < y.length; i++) sse += (y[i] - g * x1[i] - p * x2[i]) ** 2
  const s2 = sse / (y.length - 2)
  const seG = Math.sqrt((s2 * a22) / det)
  return { gamma: g, t: g / seG }
}

/** Valeurs critiques d'Engle-Granger (deux variables, avec constante). */
export const EG_CRIT = { "1 %": -3.9, "5 %": -3.34, "10 %": -3.04 } as const

/** Analyse d'une paire : rapport de couverture, test de cointégration, demi-vie, écart actuel en écarts-types. */
export function pairAnalysis(rows: { d: string; a: number; b: number }[]) {
  if (rows.length < 120) return null
  const la = rows.map((r) => Math.log(r.a)), lb = rows.map((r) => Math.log(r.b))
  const { alpha, beta } = olsFit(lb, la)
  const e = la.map((v, i) => v - alpha - beta * lb[i])
  const adf = adfStat(e)
  // Demi-vie : régression de Δe sur e(t−1)
  const de = e.slice(1).map((v, i) => v - e[i]), el = e.slice(0, -1)
  const k = olsFit(el, de).beta
  const hl = k < 0 ? -Math.log(2) / Math.log(1 + k) : null
  const m = mean(e), s = sd(e)
  const z = e.map((v) => (v - m) / s)
  const ra = la.slice(1).map((v, i) => v - la[i]), rb = lb.slice(1).map((v, i) => v - lb[i])
  const corr = (x: number[], y: number[]) => { const mx = mean(x), my = mean(y); let n = 0, dx = 0, dy = 0; for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2 } return dx > 0 && dy > 0 ? n / Math.sqrt(dx * dy) : null }
  const level = adf == null ? null : adf.t < EG_CRIT["1 %"] ? "1 %" : adf.t < EG_CRIT["5 %"] ? "5 %" : adf.t < EG_CRIT["10 %"] ? "10 %" : null
  return {
    n: rows.length, beta, alpha, adf: adf?.t ?? null, level,
    cointegrated: level === "1 %" || level === "5 %",
    halfLife: hl, z: z.at(-1)!, zMax: Math.max(...z.map(Math.abs)),
    corr1y: corr(ra.slice(-252), rb.slice(-252)), corr60: corr(ra.slice(-60), rb.slice(-60)),
    chart: rows.map((r, i) => ({ date: r.d, value: z[i] })),
  }
}

// ─── Confluence multi-unités de temps ───────────────────────────────────────
/** Structure des derniers sommets et creux (pivots de `k` barres de chaque côté). */
export function swingStructure(bars: Bar[], k = 3) {
  const highs: number[] = [], lows: number[] = []
  for (let i = k; i < bars.length - k; i++) {
    const w = bars.slice(i - k, i + k + 1)
    if (w.every((b) => b.h <= bars[i].h)) highs.push(bars[i].h)
    if (w.every((b) => b.l >= bars[i].l)) lows.push(bars[i].l)
  }
  if (highs.length < 2 || lows.length < 2) return { label: "indéterminée", dir: 0 as -1 | 0 | 1 }
  const hh = highs.at(-1)! > highs.at(-2)!, hl = lows.at(-1)! > lows.at(-2)!
  if (hh && hl) return { label: "sommets et creux montants", dir: 1 as const }
  if (!hh && !hl) return { label: "sommets et creux descendants", dir: -1 as const }
  return { label: hh ? "sommets montants, creux descendants" : "sommets descendants, creux montants", dir: 0 as const }
}

/** État d'une unité de temps : tendance (moyennes 20/50/200), RSI, structure, position dans le range, volatilité. */
export function timeframeState(bars: Bar[]) {
  if (bars.length < 30) return null
  const c = bars.map((b) => b.c), last = c.at(-1)!
  const m20 = sma(c, 20).at(-1) ?? null, m50 = sma(c, 50).at(-1) ?? null, m200 = c.length >= 200 ? sma(c, 200).at(-1) ?? null : null
  const r = rsi(c, 14).at(-1) ?? null
  const a = atr(bars, 14).at(-1) ?? null
  const look = bars.slice(-50)
  const hi = Math.max(...look.map((b) => b.h)), lo = Math.min(...look.map((b) => b.l))
  const st = swingStructure(bars.slice(-120))
  let votes = 0, n = 0
  for (const m of [m20, m50, m200]) if (m != null) { votes += last > m ? 1 : -1; n++ }
  if (m50 != null && m200 != null) { votes += m50 > m200 ? 1 : -1; n++ }
  votes += st.dir; n++
  const score = n ? votes / n : 0
  return {
    last, m20, m50, m200, rsi: r, atrPct: a != null ? (a / last) * 100 : null,
    rangePos: hi > lo ? ((last - lo) / (hi - lo)) * 100 : null, hi, lo,
    structure: st.label, score,
    trend: score >= 0.5 ? "haussière" : score <= -0.5 ? "baissière" : "neutre",
  }
}

/** Regroupe des bougies hebdomadaires en mensuelles. */
export function toMonthly(weekly: Bar[]): Bar[] {
  const m = new Map<string, Bar>()
  for (const b of weekly) {
    const k = new Date(b.t * 1000).toISOString().slice(0, 7)
    const x = m.get(k)
    if (!x) m.set(k, { ...b })
    else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.v += b.v }
  }
  return [...m.values()]
}

// ─── Force relative ─────────────────────────────────────────────────────────
export function relativeStrength(rows: { d: string; a: number; b: number }[]) {
  if (rows.length < 60) return null
  const ratio = rows.map((r) => r.a / r.b)
  const base = ratio[0]
  const norm = ratio.map((v) => (v / base) * 100)
  const ma50 = sma(norm, 50)
  const ch = (k: number) => (ratio.length > k ? ratio.at(-1)! / ratio.at(-1 - k)! - 1 : null)
  const y1 = norm.slice(-252)
  const last = norm.at(-1)!
  const ra = rows.slice(1).map((r, i) => Math.log(r.a / rows[i].a)), rb = rows.slice(1).map((r, i) => Math.log(r.b / rows[i].b))
  const w = Math.min(252, ra.length)
  const { beta } = olsFit(rb.slice(-w), ra.slice(-w))
  return {
    ch1m: ch(21), ch3m: ch(63), ch1y: ch(252),
    pct1y: (y1.filter((v) => v <= last).length / y1.length) * 100,
    aboveMa: ma50.at(-1) != null ? last > (ma50.at(-1) as number) : null,
    beta,
    chart: rows.map((r, i) => ({ date: r.d, value: norm[i] })),
    ma: rows.map((r, i) => ({ date: r.d, value: ma50[i] })).filter((x): x is { date: string; value: number } => x.value != null),
  }
}
