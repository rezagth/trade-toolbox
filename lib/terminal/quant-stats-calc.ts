/**
 * Statistiques quantitatives d'un actif (fonctions pures, testées) : distribution des rendements, volatilité réalisée
 * et son rang, pertes maximales, autocorrélation, ratio de variance, exposant de Hurst, demi-vie de retour à la moyenne,
 * effets calendaires et par session, régression sur un facteur. Rien ici ne dit d'acheter ou de vendre : ce sont des mesures.
 */

export type DBar = { t: number; o: number; h: number; l: number; c: number }

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN)
const variance = (v: number[]) => { const m = mean(v); return v.length > 1 ? v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) : NaN }
const sd = (v: number[]) => Math.sqrt(variance(v))
const quantile = (sorted: number[], q: number) => {
  if (!sorted.length) return NaN
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/** Rendements logarithmiques successifs. */
export function logReturns(closes: number[]): number[] {
  const out: number[] = []
  for (let i = 1; i < closes.length; i++) if (closes[i] > 0 && closes[i - 1] > 0) out.push(Math.log(closes[i] / closes[i - 1]))
  return out
}

/** Périodes par an : 365 pour la crypto (cotée tous les jours), 252 sinon. */
export const periodsPerYear = (cls: string | null | undefined) => (cls === "crypto" ? 365 : 252)

export type Moments = { n: number; mean: number; vol: number; annReturn: number; annVol: number; sharpe: number | null; skew: number; kurt: number; upShare: number; best: number; worst: number }

/** Moments de la distribution (rendements log, annualisés avec `ppy`). Kurtosis = excès (0 pour une loi normale). */
export function moments(r: number[], ppy = 252): Moments {
  const n = r.length, m = mean(r), s = sd(r)
  let m3 = 0, m4 = 0
  for (const x of r) { const d = x - m; m3 += d ** 3; m4 += d ** 4 }
  const s2 = r.reduce((a, x) => a + (x - m) ** 2, 0) / n
  const skew = n > 2 && s2 > 0 ? m3 / n / s2 ** 1.5 : NaN
  const kurt = n > 3 && s2 > 0 ? m4 / n / s2 ** 2 - 3 : NaN
  const annVol = s * Math.sqrt(ppy), annReturn = m * ppy
  return { n, mean: m, vol: s, annReturn, annVol, sharpe: annVol > 0 ? annReturn / annVol : null, skew, kurt, upShare: n ? r.filter((x) => x > 0).length / n : NaN, best: Math.max(...r), worst: Math.min(...r) }
}

/** Valeur en risque et perte moyenne au-delà (historiques), exprimées en rendement (négatif = perte). */
export function tailRisk(r: number[]) {
  const s = [...r].sort((a, b) => a - b)
  const var95 = quantile(s, 0.05), var99 = quantile(s, 0.01)
  const tail = s.filter((x) => x <= var95)
  return { var95, var99, cvar95: mean(tail) }
}

/** Perte maximale depuis un plus haut (sur les clôtures), durée en périodes, et perte actuelle. */
export function drawdown(closes: number[]) {
  let peak = closes[0] ?? NaN, peakI = 0, maxDd = 0, maxStart = 0, maxEnd = 0, longest = 0
  for (let i = 0; i < closes.length; i++) {
    if (closes[i] >= peak) { longest = Math.max(longest, i - peakI); peak = closes[i]; peakI = i }
    const dd = closes[i] / peak - 1
    if (dd < maxDd) { maxDd = dd; maxStart = peakI; maxEnd = i }
  }
  longest = Math.max(longest, closes.length - 1 - peakI)
  return { maxDd, maxStart, maxEnd, longest, current: closes.length ? closes.at(-1)! / peak - 1 : NaN }
}

/** Volatilité réalisée glissante (écart-type des rendements sur `w` périodes), annualisée. */
export function rollingVol(r: number[], w: number, ppy = 252): number[] {
  const out: number[] = []
  for (let i = w; i <= r.length; i++) out.push(sd(r.slice(i - w, i)) * Math.sqrt(ppy))
  return out
}

/** Rang (0 à 100) de la dernière valeur dans l'historique de la série. */
export function percentileRank(series: number[], value = series.at(-1)): number | null {
  if (value == null || series.length < 20) return null
  return Math.round((series.filter((x) => x <= value).length / series.length) * 100)
}

/** Autocorrélation des rendements aux décalages 1 à `maxLag` ; bande de signification ±1,96/√n. */
export function autocorr(r: number[], maxLag = 10) {
  const m = mean(r), den = r.reduce((a, x) => a + (x - m) ** 2, 0)
  const lags: { lag: number; rho: number }[] = []
  for (let k = 1; k <= maxLag; k++) {
    let num = 0
    for (let i = k; i < r.length; i++) num += (r[i] - m) * (r[i - k] - m)
    lags.push({ lag: k, rho: den > 0 ? num / den : NaN })
  }
  return { lags, band: 1.96 / Math.sqrt(r.length) }
}

/**
 * Ratio de variance de Lo et MacKinlay : VR(q) = Var(rendement sur q périodes) / (q × Var(rendement sur 1 période)).
 * Proche de 1 : marche aléatoire ; > 1 : persistance (tendance) ; < 1 : retour à la moyenne. z sous l'hypothèse homoscédastique.
 */
export function varianceRatio(r: number[], q: number) {
  const n = r.length
  if (n < q * 10) return null
  const m = mean(r)
  const v1 = r.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)
  let sq = 0, cnt = 0
  for (let i = q; i <= n; i++) {
    let s = 0
    for (let j = i - q; j < i; j++) s += r[j]
    sq += (s - q * m) ** 2; cnt++
  }
  const vq = sq / cnt
  const vr = vq / (q * v1)
  const phi = (2 * (2 * q - 1) * (q - 1)) / (3 * q * n)
  return { q, vr, z: (vr - 1) / Math.sqrt(phi) }
}

/**
 * Exposant de Hurst par analyse R/S sur des fenêtres de tailles croissantes (pente du log R/S contre le log de la taille).
 * ≈ 0,5 : marche aléatoire ; > 0,5 : persistance ; < 0,5 : antipersistance. L'estimateur R/S est biaisé vers le haut
 * sur les petits échantillons : à lire en comparaison entre actifs plutôt qu'en valeur absolue.
 */
export function hurst(r: number[]): number | null {
  const n = r.length
  if (n < 100) return null
  const sizes: number[] = []
  for (let s = 8; s <= Math.floor(n / 4); s = Math.floor(s * 1.5)) sizes.push(s)
  const xs: number[] = [], ys: number[] = []
  for (const s of sizes) {
    const rs: number[] = []
    for (let start = 0; start + s <= n; start += s) {
      const seg = r.slice(start, start + s), m = mean(seg)
      let cum = 0, mx = -Infinity, mn = Infinity
      for (const x of seg) { cum += x - m; mx = Math.max(mx, cum); mn = Math.min(mn, cum) }
      const sdv = Math.sqrt(seg.reduce((a, x) => a + (x - m) ** 2, 0) / s)
      if (sdv > 0) rs.push((mx - mn) / sdv)
    }
    if (rs.length) { xs.push(Math.log(s)); ys.push(Math.log(mean(rs))) }
  }
  return xs.length >= 3 ? ols(xs, ys).beta : null
}

/** Moindres carrés ordinaires y = alpha + beta·x, avec R², erreur type et t de beta. */
export function ols(x: number[], y: number[]) {
  const n = Math.min(x.length, y.length)
  const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n))
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
  const beta = sxx > 0 ? sxy / sxx : NaN
  const alpha = my - beta * mx
  let sse = 0
  for (let i = 0; i < n; i++) sse += (y[i] - alpha - beta * x[i]) ** 2
  const r2 = syy > 0 ? 1 - sse / syy : NaN
  const se = n > 2 && sxx > 0 ? Math.sqrt(sse / (n - 2) / sxx) : NaN
  return { n, alpha, beta, r2, se, t: se > 0 ? beta / se : NaN, corr: sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN, residSd: n > 2 ? Math.sqrt(sse / (n - 2)) : NaN }
}

/**
 * Demi-vie de retour à la moyenne (modèle d'Ornstein-Uhlenbeck) : régression de Δlog(prix) sur l'écart du log(prix)
 * à sa moyenne de la fenêtre. Demi-vie = −ln 2 / b si b < 0, sinon pas de retour à la moyenne mesurable.
 */
export function halfLife(closes: number[]): { b: number; t: number; halfLife: number | null } | null {
  if (closes.length < 60) return null
  const lp = closes.map(Math.log), m = mean(lp)
  const x = lp.slice(0, -1).map((v) => v - m), y = lp.slice(1).map((v, i) => v - lp[i])
  const f = ols(x, y)
  return { b: f.beta, t: f.t, halfLife: f.beta < 0 ? -Math.log(2) / f.beta : null }
}

/** Écart du prix à sa moyenne en écarts-types (z-score) sur `w` périodes. */
export function zScore(closes: number[], w = 20): number | null {
  if (closes.length < w) return null
  const s = closes.slice(-w), m = mean(s), d = sd(s)
  return d > 0 ? (closes.at(-1)! - m) / d : null
}

/** Rendement moyen et t de Student par jour de la semaine (UTC ; jour Daily daté par son ouverture). */
export function weekdayStats(bars: DBar[]) {
  const names = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"]
  const buckets: number[][] = Array.from({ length: 7 }, () => [])
  for (let i = 1; i < bars.length; i++) {
    if (!(bars[i].c > 0 && bars[i - 1].c > 0)) continue
    buckets[new Date(bars[i].t * 1000).getUTCDay()].push(Math.log(bars[i].c / bars[i - 1].c))
  }
  return buckets.map((b, d) => ({ day: names[d], n: b.length, mean: b.length ? mean(b) : NaN, t: b.length > 2 ? mean(b) / (sd(b) / Math.sqrt(b.length)) : NaN, up: b.length ? b.filter((x) => x > 0).length / b.length : NaN }))
    .filter((x) => x.n >= 10)
}

/** Sessions en heure UTC : Asie 23 h–7 h, Londres 7 h–13 h, New York 13 h–21 h (le reste est rangé en Asie). */
export const SESSION_HOURS = { Asie: "23 h – 7 h UTC", Londres: "7 h – 13 h UTC", "New York": "13 h – 21 h UTC" } as const
const sessionOf = (h: number): keyof typeof SESSION_HOURS => (h >= 7 && h < 13 ? "Londres" : h >= 13 && h < 21 ? "New York" : "Asie")

/** Contribution de chaque session au mouvement (bougies horaires) : rendement moyen, amplitude absolue moyenne, part de la variance. */
export function sessionStats(hourly: DBar[]) {
  const acc: Record<string, number[]> = { Asie: [], Londres: [], "New York": [] }
  for (let i = 1; i < hourly.length; i++) {
    const a = hourly[i - 1], b = hourly[i]
    if (b.t - a.t > 3 * 3600 || !(a.c > 0 && b.c > 0)) continue
    acc[sessionOf(new Date(b.t * 1000).getUTCHours())].push(Math.log(b.c / a.c))
  }
  const totalVar = Object.values(acc).reduce((s, v) => s + v.reduce((a, x) => a + x * x, 0), 0)
  return (Object.keys(acc) as (keyof typeof SESSION_HOURS)[]).map((k) => {
    const v = acc[k]
    return { session: k, hours: SESSION_HOURS[k], n: v.length, meanBp: v.length ? mean(v) * 1e4 : NaN, absBp: v.length ? mean(v.map(Math.abs)) * 1e4 : NaN, varShare: totalVar > 0 ? v.reduce((a, x) => a + x * x, 0) / totalVar : NaN }
  })
}

/** Histogramme des rendements (en %) avec la densité normale de même moyenne et écart-type, pour comparer les queues. */
export function histogram(r: number[], bins = 41) {
  if (r.length < 20) return []
  const m = mean(r), s = sd(r)
  const lo = m - 4 * s, hi = m + 4 * s, w = (hi - lo) / bins
  const counts = new Array(bins).fill(0)
  let below = 0, above = 0
  for (const x of r) {
    if (x < lo) { below++; continue }
    if (x >= hi) { above++; continue }
    counts[Math.min(bins - 1, Math.floor((x - lo) / w))]++
  }
  counts[0] += below; counts[bins - 1] += above
  return counts.map((c, i) => {
    const mid = lo + (i + 0.5) * w
    const normal = (r.length * w * Math.exp(-0.5 * ((mid - m) / s) ** 2)) / (s * Math.sqrt(2 * Math.PI))
    return { x: mid * 100, count: c, normal }
  })
}

/** Aligne deux séries de clôtures datées (même jour UTC) et renvoie leurs rendements log communs. */
export function alignedReturns(a: DBar[], b: DBar[]) {
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const mb = new Map(b.map((x) => [day(x.t), x.c]))
  const pairs = a.map((x) => ({ d: day(x.t), a: x.c, b: mb.get(day(x.t)) })).filter((p): p is { d: string; a: number; b: number } => p.b != null && p.a > 0 && p.b > 0)
  const dates: string[] = [], ra: number[] = [], rb: number[] = []
  for (let i = 1; i < pairs.length; i++) { dates.push(pairs[i].d); ra.push(Math.log(pairs[i].a / pairs[i - 1].a)); rb.push(Math.log(pairs[i].b / pairs[i - 1].b)) }
  return { dates, ra, rb }
}

/**
 * Régression des rendements de l'actif (y) sur ceux d'un facteur (x) : bêta, alpha annualisé, R², t de bêta,
 * corrélation et bêta glissants, et rendement cumulé de l'actif inexpliqué par le facteur (résidu).
 */
export function regression(ra: number[], rb: number[], dates: string[], window = 60, ppy = 252) {
  const full = ols(rb, ra)
  const roll: { date: string; corr: number; beta: number }[] = []
  for (let i = window; i <= ra.length; i++) {
    const f = ols(rb.slice(i - window, i), ra.slice(i - window, i))
    roll.push({ date: dates[i - 1], corr: f.corr, beta: f.beta })
  }
  const recent = ols(rb.slice(-window), ra.slice(-window))
  let cum = 0
  const resid = ra.map((y, i) => { cum += y - full.alpha - full.beta * rb[i]; return { date: dates[i], value: cum * 100 } })
  return { full: { ...full, alphaAnn: full.alpha * ppy }, recent: { ...recent, alphaAnn: recent.alpha * ppy }, rolling: roll, resid }
}
