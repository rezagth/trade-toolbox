/**
 * Calculs de l'app Quant (fonctions pures, testées) : résultats en R, validation d'une recherche (Sharpe dégonflé,
 * probabilité de surapprentissage, marche avant), suivi d'un robot en direct, Monte-Carlo, portefeuille, régimes.
 */
import { rng } from "../terminal/quant-calc"

export { rng }
const moy = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0)
const ec = (x: number[], m = moy(x)) => (x.length > 1 ? Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)) : 0)
export const quantile = (x: number[], q: number) => { if (!x.length) return 0; const s = [...x].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i) }

export function moments(x: number[]) {
  const n = x.length, m = moy(x), s = ec(x, m), p = n ? Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / n) : 0
  return { n, m, s, skew: p ? moy(x.map((v) => ((v - m) / p) ** 3)) : 0, kurt: p ? moy(x.map((v) => ((v - m) / p) ** 4)) : 3 }
}

/** Fonction de répartition normale et son inverse (Acklam). */
export const Phi = (x: number) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804 * Math.exp((-x * x) / 2), p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - p : p }
export function PhiInv(p: number): number {
  if (p <= 0) return -Infinity
  if (p >= 1) return Infinity
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const bout = (q: number) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  if (p < 0.02425) return bout(Math.sqrt(-2 * Math.log(p)))
  if (p > 0.97575) return -bout(Math.sqrt(-2 * Math.log(1 - p)))
  const q = p - 0.5, r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

// ─── Résultats d'une suite de trades en R ────────────────────────────────────
export type TradeR = { r: number; entree: string; sortie: string; m?: string }
export type Resume = { n: number; gagnants: number | null; esp: number | null; total: number; parMois: number | null; fp: number | null; sharpe: number | null; baisse: number; baisseMois: number; moisNeg: number | null; serie: number }

const moisApres = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}` }
/** R de chaque mois entre deux dates, mois vides compris (un robot qui ne trade pas fait 0). */
export function parMois(tr: TradeR[], de: string, a: string): { mois: string; r: number }[] {
  const v = new Map<string, number>(); for (const t of tr) { const m = t.sortie.slice(0, 7); v.set(m, (v.get(m) ?? 0) + t.r) }
  const out: { mois: string; r: number }[] = []; for (let m = de.slice(0, 7), i = 0; m <= a.slice(0, 7) && i < 1200; m = moisApres(m), i++) out.push({ mois: m, r: v.get(m) ?? 0 })
  return out
}
export function baisseMax(x: number[]) { let c = 0, h = 0, d = 0, l = 0, lm = 0; for (const v of x) { c += v; if (c >= h) { h = c; l = 0 } else { l++; d = Math.max(d, h - c); lm = Math.max(lm, l) } } return { max: d, longueur: lm } }
export function resume(tr: TradeR[], de: string, a: string): Resume {
  const s = [...tr].sort((x, y) => x.sortie.localeCompare(y.sortie)), r = s.map((t) => t.r), m = parMois(s, de, a).map((x) => x.r), g = r.filter((x) => x > 0), p = r.filter((x) => x < 0), pertes = -p.reduce((x, y) => x + y, 0), sd = ec(m)
  let c = 0, serie = 0; for (const x of r) { c = x < 0 ? c + 1 : 0; serie = Math.max(serie, c) }
  const b = baisseMax(r)
  return { n: r.length, gagnants: r.length ? g.length / r.length : null, esp: r.length ? moy(r) : null, total: r.reduce((x, y) => x + y, 0), parMois: m.length ? moy(m) : null, fp: pertes > 0 ? g.reduce((x, y) => x + y, 0) / pertes : null, sharpe: m.length > 5 && sd > 0 ? (moy(m) / sd) * Math.sqrt(12) : null, baisse: b.max, baisseMois: baisseMax(m).longueur, moisNeg: m.length ? m.filter((x) => x < 0).length / m.length : null, serie }
}

// ─── Validation d'une recherche ──────────────────────────────────────────────
/** Meilleur Sharpe attendu du seul hasard après `essais` tentatives (Bailey et López de Prado). `v` : variance des Sharpe essayés. */
export function sharpeDuHasard(essais: number, v: number) { if (essais < 2) return 0; const g = 0.5772156649; return Math.sqrt(v) * ((1 - g) * PhiInv(1 - 1 / essais) + g * PhiInv(1 - 1 / (essais * Math.E))) }
/** Sharpe dégonflé : probabilité que le vrai Sharpe dépasse celui du hasard. `x` : rendements de la règle, `sharpes` : Sharpe par période de tous les réglages essayés. */
export function sharpeDegonfle(x: number[], sharpes: number[], essais = sharpes.length): { dsr: number; seuil: number; sr: number } | null {
  const q = moments(x); if (q.n < 12 || !(q.s > 0)) return null
  const sr = q.m / q.s, seuil = sharpeDuHasard(Math.max(essais, sharpes.length), Math.max(ec(sharpes) ** 2, 1 / q.n)), den = 1 - q.skew * sr + ((q.kurt - 1) / 4) * sr * sr
  return { sr, seuil, dsr: Phi(((sr - seuil) * Math.sqrt(q.n - 1)) / Math.sqrt(Math.max(den, 1e-6))) }
}

/**
 * Probabilité de surapprentissage (validation croisée combinatoire symétrique) : on coupe l'historique en blocs, on choisit
 * le meilleur réglage sur la moitié des blocs et on regarde son rang sur l'autre moitié, pour toutes les combinaisons.
 * `X[réglage][période]`. 0 = le meilleur le reste ; 0,5 = choisir le meilleur ne vaut rien.
 */
export function surapprentissage(X: number[][], blocs = 10): { pbo: number; combinaisons: number; perte: number } | null {
  const N = X.length, T = X[0]?.length ?? 0; if (N < 4 || T < blocs * 3) return null
  const L = Math.floor(T / blocs), S = X.map((x) => Array.from({ length: blocs }, (_, b) => { let s = 0, q = 0; for (let i = b * L; i < (b + 1) * L; i++) { s += x[i]; q += x[i] * x[i] } return [s, q] as const }))
  const sr = (k: number, bs: number[]) => { let s = 0, q = 0; for (const b of bs) { s += S[k][b][0]; q += S[k][b][1] } const n = bs.length * L, m = s / n, v = q / n - m * m; return v > 1e-12 ? m / Math.sqrt(v) : 0 }
  let mauvais = 0, n = 0, perte = 0
  const va = (de: number, pris: number[]) => {
    if (pris.length === blocs / 2) {
      if (!pris.includes(0)) return // chaque partage et son symétrique comptent deux fois : on garde les deux ci-dessous
      const autres = Array.from({ length: blocs }, (_, i) => i).filter((i) => !pris.includes(i))
      for (const [a, b] of [[pris, autres], [autres, pris]]) { let best = 0, bv = -Infinity; for (let k = 0; k < N; k++) { const v = sr(k, a); if (v > bv) { bv = v; best = k } } const o = sr(best, b); let rang = 0; for (let k = 0; k < N; k++) if (sr(k, b) < o) rang++; if (rang / (N - 1) < 0.5) mauvais++; if (o <= 0) perte++; n++ }
      return
    }
    for (let i = de; i < blocs; i++) va(i + 1, [...pris, i])
  }
  va(0, []); return { pbo: mauvais / n, combinaisons: n, perte: perte / n }
}

/** Marche avant : sur chaque pli, on choisit le meilleur réglage du passé et on ne garde que ce qu'il fait ensuite. */
export function marcheAvant(regl: TradeR[][], de: string, a: string, plis = 5): { plis: { de: string; a: string; choix: number; passe: number | null; suite: Resume }[]; trades: TradeR[]; efficacite: number | null } {
  const t0 = Date.parse(de), t1 = Date.parse(a), D = (x: number) => new Date(x).toISOString().slice(0, 10), pas = (t1 - t0) / (plis + 2), out: ReturnType<typeof marcheAvant>["plis"] = [], tous: TradeR[] = [], ratios: [number, number][] = []
  for (let k = 0; k < plis; k++) {
    const c = D(t0 + pas * (k + 2)), f = k === plis - 1 ? a : D(t0 + pas * (k + 3)); let choix = 0, best = -Infinity, bm: number | null = null
    regl.forEach((l, i) => { const q = resume(l.filter((t) => t.sortie < c), de, c); const v = q.n >= 8 ? q.sharpe ?? -9 : -9; if (v > best) { best = v; choix = i; bm = q.parMois } })
    const s = regl[choix].filter((t) => t.entree >= c && t.entree < f), q = resume(s, c, f); out.push({ de: c, a: f, choix, passe: bm, suite: q }); tous.push(...s); if (bm != null && bm > 0 && q.parMois != null) ratios.push([q.parMois, bm])
  }
  return { plis: out, trades: tous, efficacite: ratios.length ? ratios.reduce((x, y) => x + y[0], 0) / ratios.reduce((x, y) => x + y[1], 0) : null }
}

// ─── Suivi d'un robot en direct ──────────────────────────────────────────────
/** Nombre de trades pour distinguer une espérance `mu` de zéro (risques d'erreur 5 % et 20 %, test unilatéral). */
export const tradesNecessaires = (mu: number, sd: number, alpha = 0.05, puissance = 0.8) => (mu > 0 && sd > 0 ? Math.ceil((((PhiInv(1 - alpha) + PhiInv(puissance)) * sd) / mu) ** 2) : null)
/**
 * Test séquentiel de Wald : à chaque trade, le rapport de vraisemblance entre « le robot vaut `mu` » et « il ne vaut rien ».
 * Au-dessus de `haut` : l'avantage est là. En dessous de `bas` : il n'y est pas. Entre les deux : continuer.
 */
export function sequentiel(r: number[], mu: number, sd: number, alpha = 0.05, beta = 0.2) {
  let s = 0; const chemin = r.map((x) => (s += (mu / (sd * sd)) * (x - mu / 2))), haut = Math.log((1 - beta) / alpha), bas = Math.log(beta / (1 - alpha))
  const i = chemin.findIndex((v) => v >= haut || v <= bas)
  return { chemin, haut, bas, verdict: (i < 0 ? "continuer" : chemin[i] >= haut ? "avantage" : "rien") as "continuer" | "avantage" | "rien", au: i < 0 ? null : i + 1 }
}
/** Probabilité que la vraie espérance soit positive, en partant de ce que le backtest laissait croire (loi normale, prudente). */
export function croyance(r: number[], mu0: number, sd: number, poids = 60) {
  const n = r.length, prec = poids / (sd * sd), a = mu0 * 0.5, m = (a * prec + (n ? moy(r) : 0) * (n / (sd * sd))) / (prec + n / (sd * sd)), s = Math.sqrt(1 / (prec + n / (sd * sd)))
  return { m, bas: m - 1.96 * s, haut: m + 1.96 * s, pPos: 1 - Phi(-m / s) }
}
/** Éventail attendu du cumul en R après chaque trade, si le robot vaut `mu`. */
export const eventail = (n: number, mu: number, sd: number) => Array.from({ length: n + 1 }, (_, k) => ({ k, m: k * mu, bas: k * mu - 1.645 * sd * Math.sqrt(k), haut: k * mu + 1.645 * sd * Math.sqrt(k) }))
/**
 * Rupture récente (cumul CUSUM) : chaque trade pire qu'un demi-écart-type sous l'attendu fait monter le compteur, les bons le ramènent à zéro.
 * Seuil 10 : sur un robot sain, une fausse alerte tous les 1 100 trades environ ; un vrai décrochage d'un demi écart-type se voit en 40 trades.
 */
export function rupture(r: number[], mu: number, sd: number, h = 10) { let c = 0; const l = r.map((x) => (c = Math.max(0, c + (mu - 0.25 * sd - x) / sd))); const i = l.findIndex((v) => v > h); return { serie: l, seuil: h, alerte: i >= 0 && l[l.length - 1] > h * 0.6, au: i < 0 ? null : i + 1 } }

// ─── Monte-Carlo d'un compte ─────────────────────────────────────────────────
export type Compte = { risque: number; trades: number; parJour: number; objectif: number | null; perteTotale: number; perteJour: number | null; suiveuse: boolean }
/** Rejoue le compte `sims` fois en tirant dans les trades connus. Chaque simulation retire d'abord un historique possible : l'incertitude sur l'espérance compte aussi. */
export function simule(rs: number[], c: Compte, sims = 3000, graine = 5) {
  const r = rng(graine), n = rs.length, P = Math.min(c.trades, 2000), fin: number[] = [], bas: number[] = [], durees: number[] = [], jalons = Array.from({ length: 41 }, (_, i) => Math.round((i / 40) * P)), par: number[][] = jalons.map(() => []); let ok = 0, ko = 0; const chemins: number[][] = [], pool = new Float64Array(n)
  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < n; i++) pool[i] = rs[Math.floor(r() * n)]
    let v = 100, h = 100, dj = 100, b = 0, etat = 0, j = 0; const ch: number[] = []
    for (let k = 0; k <= P; k++) {
      if (k === jalons[j]) { par[j].push(v); if (s < 24) ch.push(v); while (jalons[j] === k) j++ }
      if (k === P || etat) { if (etat) continue; break }
      if (k % c.parJour === 0) dj = v
      v += v * (c.risque / 100) * pool[Math.floor(r() * n)]; if (v > h) h = v; b = Math.max(b, (h - v) / h)
      const plancher = c.suiveuse ? h - c.perteTotale : 100 - c.perteTotale
      if (v <= plancher || (c.perteJour != null && dj - v >= c.perteJour)) { etat = -1; ko++; durees.push(k + 1) } else if (c.objectif != null && v >= 100 + c.objectif) { etat = 1; ok++; durees.push(k + 1) }
    }
    fin.push(v); bas.push(b); if (s < 24) chemins.push(ch)
  }
  return { reussi: ok / sims, perdu: ko / sims, encours: 1 - (ok + ko) / sims, median: quantile(fin, 0.5), p5: quantile(fin, 0.05), p95: quantile(fin, 0.95), baisse50: quantile(bas, 0.5), baisse95: quantile(bas, 0.95), duree: durees.length ? quantile(durees, 0.5) : null, jalons, bandes: par.map((x) => [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => quantile(x, q))), chemins }
}
/** Fraction de Kelly : part du compte par trade qui fait croître le plus vite, calculée sur la vraie distribution des R. */
export function kelly(rs: number[]) { const pire = Math.min(...rs); if (!(moy(rs) > 0) || pire >= 0) return 0; let bf = 0, bv = 0; const mx = -0.99 / pire; for (let i = 1; i <= 400; i++) { const f = (mx * i) / 400, v = moy(rs.map((x) => Math.log(1 + f * x))); if (v > bv) { bv = v; bf = f } } return bf }
/** Plus longue série de pertes à attendre sur n trades. */
export const serieAttendue = (perdants: number, n: number) => (perdants <= 0 || perdants >= 1 || n < 1 ? 0 : Math.round(Math.log(n * (1 - perdants)) / Math.log(1 / perdants) + 0.5772 / Math.log(1 / perdants)))

// ─── Portefeuille ────────────────────────────────────────────────────────────
export function covariance(X: number[][]): number[][] { const m = X.map(moy), n = X[0].length; return X.map((a, i) => X.map((b, j) => { let s = 0; for (let k = 0; k < n; k++) s += (a[k] - m[i]) * (b[k] - m[j]); return s / (n - 1) })) }
/** Covariance rétrécie vers la diagonale : les corrélations estimées sur peu de données sont trop extrêmes. */
export const retrecie = (C: number[][], d = 0.15) => C.map((l, i) => l.map((v, j) => (i === j ? v : v * (1 - d))))
export const correlation = (C: number[][]) => C.map((l, i) => l.map((v, j) => v / Math.sqrt(C[i][i] * C[j][j] || 1)))
const Cw = (C: number[][], w: number[]) => C.map((l) => l.reduce((a, v, j) => a + v * w[j], 0))
export const vol = (C: number[][], w: number[]) => Math.sqrt(Math.max(0, Cw(C, w).reduce((a, v, i) => a + v * w[i], 0)))
export const contributions = (C: number[][], w: number[]) => { const v = vol(C, w) || 1, m = Cw(C, w); return w.map((x, i) => (x * m[i]) / (v * v)) }
export type Methode = "egal" | "inverse" | "parite" | "minimum" | "diversifie"
const norme = (w: number[]) => { const s = w.reduce((a, b) => a + b, 0) || 1; return w.map((x) => x / s) }
export function poids(C: number[][], m: Methode): number[] {
  const n = C.length, s = C.map((l, i) => Math.sqrt(l[i])); if (m === "egal") return Array(n).fill(1 / n)
  if (m === "inverse") return norme(s.map((x) => 1 / x))
  if (m === "parite") { // même contribution au risque pour chacun (descente par coordonnée)
    let w = s.map((x) => 1 / x); for (let it = 0; it < 300; it++) for (let i = 0; i < n; i++) { const a = C[i][i], b = C[i].reduce((x, v, j) => x + (j === i ? 0 : v * w[j]), 0); w[i] = (-b + Math.sqrt(b * b + 4 * a / n)) / (2 * a) } w = norme(w); return w
  }
  // Variance minimale, ou diversification maximale (variance minimale sur les corrélations, puis division par la volatilité)
  const M = m === "minimum" ? C : correlation(C); let w = Array(n).fill(1 / n) as number[]; const L = Math.max(...M.map((l) => l.reduce((a, v) => a + Math.abs(v), 0)))
  for (let it = 0; it < 4000; it++) { const g = Cw(M, w); w = simplexe(w.map((x, i) => x - g[i] / L)) }
  return m === "minimum" ? w : norme(w.map((x, i) => x / s[i]))
}
/** Projection sur les poids positifs de somme 1. */
function simplexe(v: number[]) { const u = [...v].sort((a, b) => b - a); let c = 0, t = 0; for (let i = 0; i < u.length; i++) { c += u[i]; const x = (c - 1) / (i + 1); if (u[i] - x > 0) t = x } return v.map((x) => Math.max(0, x - t)) }
/** Nombre de paris vraiment indépendants : carré du ratio de diversification (volatilité moyenne / volatilité du tout). */
export const nombreEffectif = (C: number[][], w: number[]) => { const v = vol(C, w); return v ? (w.reduce((a, x, i) => a + x * Math.sqrt(C[i][i]), 0) / v) ** 2 : 0 }
export function risquesExtremes(r: number[], a = 0.95) { const q = quantile(r, 1 - a), p = r.filter((x) => x <= q); return { var: q, cvar: p.length ? moy(p) : q } }

// ─── Volatilité et régimes ───────────────────────────────────────────────────
/** GARCH(1,1) à variance ciblée : cherche alpha et bêta par vraisemblance, puis prévoit la volatilité des prochains jours. */
export function garch(r: number[]) {
  const n = r.length; if (n < 250) return null
  const m = moy(r), x = r.map((v) => (v - m) ** 2), v0 = moy(x)
  const ll = (a: number, b: number) => { if (a < 0 || b < 0 || a + b > 0.9995) return -Infinity; const w = v0 * (1 - a - b); let h = v0, s = 0; for (let i = 0; i < n; i++) { s -= Math.log(h) + x[i] / h; h = w + a * x[i] + b * h } return s }
  let A = 0.06, B = 0.9, best = ll(A, B); for (let pas = 0.04; pas > 0.0008; pas /= 1.7) for (let ok = true; ok;) { ok = false; for (const [da, db] of [[pas, 0], [-pas, 0], [0, pas], [0, -pas], [pas, -pas], [-pas, pas]]) { const v = ll(A + da, B + db); if (v > best + 1e-9) { best = v; A += da; B += db; ok = true } } }
  const w = v0 * (1 - A - B); let h = v0; const serie: number[] = []; for (let i = 0; i < n; i++) { serie.push(Math.sqrt(h)); h = w + A * x[i] + B * h }
  const prevision = Array.from({ length: 20 }, (_, k) => Math.sqrt(v0 + (A + B) ** k * (h - v0)))
  return { alpha: A, beta: B, longue: Math.sqrt(v0), demain: Math.sqrt(h), prevision, serie, demiVie: Math.log(0.5) / Math.log(A + B) }
}
/** Deux régimes cachés (calme, agité) estimés sur les rendements (Baum-Welch). Rend la probabilité du régime agité, jour par jour. */
export function regimes(r: number[], tours = 60) {
  const n = r.length; if (n < 250) return null
  const s0 = ec(r); let mu = [moy(r), moy(r)], sg = [s0 * 0.6, s0 * 1.7], P = [[0.98, 0.02], [0.05, 0.95]], pi = [0.7, 0.3]; const g: [number, number][] = Array.from({ length: n }, () => [0.5, 0.5])
  const d = (x: number, k: number) => Math.exp(-0.5 * ((x - mu[k]) / sg[k]) ** 2) / sg[k] + 1e-300
  const A: [number, number][] = Array.from({ length: n }, () => [0, 0]), B: [number, number][] = Array.from({ length: n }, () => [1, 1]), c = new Float64Array(n)
  for (let it = 0; it < tours; it++) {
    for (let t = 0; t < n; t++) { let s = 0; for (let k = 0; k < 2; k++) { A[t][k] = (t ? A[t - 1][0] * P[0][k] + A[t - 1][1] * P[1][k] : pi[k]) * d(r[t], k); s += A[t][k] } c[t] = s; A[t][0] /= s; A[t][1] /= s }
    B[n - 1] = [1, 1]; const X = [[0, 0], [0, 0]]
    for (let t = n - 2; t >= 0; t--) for (let i = 0; i < 2; i++) { let s = 0; for (let k = 0; k < 2; k++) { const v = P[i][k] * d(r[t + 1], k) * B[t + 1][k]; s += v; X[i][k] += (A[t][i] * v) / c[t + 1] } B[t][i] = s / c[t + 1] }
    const G = [0, 0], M = [0, 0], S = [0, 0]
    for (let t = 0; t < n; t++) { const s = A[t][0] * B[t][0] + A[t][1] * B[t][1]; for (let k = 0; k < 2; k++) { g[t][k] = (A[t][k] * B[t][k]) / s; G[k] += g[t][k]; M[k] += g[t][k] * r[t] } }
    mu = M.map((v, k) => v / G[k]); for (let t = 0; t < n; t++) for (let k = 0; k < 2; k++) S[k] += g[t][k] * (r[t] - mu[k]) ** 2
    sg = S.map((v, k) => Math.max(Math.sqrt(v / G[k]), s0 * 0.05)); P = X.map((l) => { const s = l[0] + l[1] || 1; return [l[0] / s, l[1] / s] }); pi = [g[0][0], g[0][1]]
  }
  const h = sg[0] > sg[1] ? 0 : 1, b = 1 - h
  // La probabilité filtrée (sans le futur) est la seule honnête pour « aujourd'hui »
  return { agite: g.map((x) => x[h]), filtre: A.map((x) => x[h]), maintenant: A[n - 1][h], calme: { mu: mu[b], sd: sg[b], duree: 1 / (1 - P[b][b]) }, nerveux: { mu: mu[h], sd: sg[h], duree: 1 / (1 - P[h][h]) }, part: moy(g.map((x) => x[h])) }
}

/** Rendements alignés sur les dates communes à tous les actifs. */
export function aligne(L: { date: string; c: number }[][]): { dates: string[]; X: number[][] } {
  if (!L.length) return { dates: [], X: [] }
  const M = L.map((l) => new Map(l.map((d) => [d.date, d.c]))), dates = L[0].map((d) => d.date).filter((d) => M.every((m) => m.has(d)))
  return { dates: dates.slice(1), X: M.map((m) => dates.slice(1).map((d, i) => Math.log(m.get(d)! / m.get(dates[i])!))) }
}
/** Chaque méthode jouée sans connaître la suite : poids calculés sur la dernière année, gardés un mois, puis recalculés. */
export function essaiMethodes(X: number[][], ms: Methode[], fen = 252, pas = 21): Record<string, number[]> {
  const T = X[0]?.length ?? 0, out: Record<string, number[]> = Object.fromEntries(ms.map((m) => [m, [] as number[]]))
  for (let t = fen; t < T; t += pas) { const Q = retrecie(covariance(X.map((x) => x.slice(t - fen, t)))); for (const m of ms) { const w = poids(Q, m); for (let k = t; k < Math.min(T, t + pas); k++) out[m].push(X.reduce((a, x, i) => a + w[i] * x[k], 0)) } }
  return out
}
