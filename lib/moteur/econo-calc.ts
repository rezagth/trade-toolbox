/** Économétrie et risque entre marchés : MCO, Ridge, Lasso, VAR, Granger, ACP, contagion, stress inversé (purs, testés). */
import { resous } from "@/lib/terminal/expert-calc"
import { rng } from "@/lib/terminal/quant-calc"

export const moy = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0)
export const ecart = (x: number[]) => { const m = moy(x); return x.length > 1 ? Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / (x.length - 1)) : 0 }
export const cov = (a: number[], b: number[]) => { const x = moy(a), y = moy(b); return a.reduce((s, v, i) => s + (v - x) * (b[i] - y), 0) / Math.max(1, a.length - 1) }
export const corr = (a: number[], b: number[]) => { const d = ecart(a) * ecart(b); return d ? cov(a, b) / d : 0 }
const inverse = (A: number[][]) => { const n = A.length, c = A.map((_, j) => resous(A, A.map((_, i) => (i === j ? 1 : 0)))); return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => c[j][i])) }

// ─── Lois ───────────────────────────────────────────────────────────────────
function lgamma(x: number) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log((2.5066282746310005 * s) / x) }
/** Bêta incomplète régularisée (fraction continue). */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (x > (a + 1) / (a + b + 2)) return 1 - betaInc(1 - x, b, a)
  let c = 1, d = 1 - ((a + b) * x) / (a + 1); d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d
  for (let m = 1; m < 300; m++) { const pas = (n: number) => { d = 1 + n * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + n / c; if (Math.abs(c) < 1e-30) c = 1e-30; const e = d * c; h *= e; return e }; pas((m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m))); if (Math.abs(pas((-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))) - 1) < 1e-10) break }
  return (Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)) * h) / a
}
export const pStudent = (t: number, ddl: number) => betaInc(ddl / (ddl + t * t), ddl / 2, 0.5)
export const pFisher = (f: number, a: number, b: number) => (f > 0 ? betaInc(b / (b + a * f), b / 2, a / 2) : 1)

// ─── Régressions ────────────────────────────────────────────────────────────
/** MCO avec constante ; X[j] = colonne j. */
export function mco(X: number[][], y: number[]) {
  const n = y.length, C = [Array(n).fill(1) as number[], ...X], k = C.length, XtX = C.map((a) => C.map((b) => a.reduce((s, v, t) => s + v * b[t], 0))), inv = inverse(XtX), Xy = C.map((a) => a.reduce((s, v, t) => s + v * y[t], 0))
  const b = inv.map((l) => l.reduce((s, v, j) => s + v * Xy[j], 0)), res = y.map((v, t) => v - C.reduce((s, c, j) => s + b[j] * c[t], 0)), sce = res.reduce((s, v) => s + v * v, 0), m = moy(y), sct = y.reduce((s, v) => s + (v - m) ** 2, 0), s2 = sce / Math.max(1, n - k)
  const es = inv.map((l, i) => Math.sqrt(Math.max(0, l[i] * s2)))
  return { b, es, t: b.map((v, i) => v / (es[i] || 1e-12)), p: b.map((v, i) => pStudent(v / (es[i] || 1e-12), Math.max(1, n - k))), r2: sct ? 1 - sce / sct : 0, r2aj: sct ? 1 - sce / Math.max(1, n - k) / (sct / Math.max(1, n - 1)) : 0, sce, res, n, k }
}
const norme = (X: number[][]) => { const m = X.map(moy), s = X.map((x) => ecart(x) || 1); return { m, s, Z: X.map((x, j) => x.map((v) => (v - m[j]) / s[j])) } }
/** Coefficients par écart-type ; Lasso par descente de coordonnées (annule les variables inutiles), Ridge en solution directe. */
export function penalisee(X: number[][], y: number[], lambda: number, type: "ridge" | "lasso") {
  const { m, s, Z } = norme(X), my = moy(y), sy = ecart(y) || 1, Y = y.map((v) => (v - my) / sy), n = y.length
  let b: number[]
  if (type === "ridge") b = resous(Z.map((a, i) => Z.map((c, j) => a.reduce((q, v, t) => q + v * c[t], 0) / n + (i === j ? lambda : 0))), Z.map((a) => a.reduce((q, v, t) => q + v * Y[t], 0) / n))
  else {
    b = Z.map(() => 0); const r = [...Y]
    for (let it = 0; it < 500; it++) { let d = 0; Z.forEach((z, j) => { const v = z.reduce((q, w) => q + w * w, 0) / n, rho = z.reduce((q, w, t) => q + w * r[t], 0) / n + v * b[j], nb = (Math.sign(rho) * Math.max(0, Math.abs(rho) - lambda)) / (v || 1), e = nb - b[j]; if (e) { for (let t = 0; t < n; t++) r[t] -= e * z[t]; b[j] = nb; d = Math.max(d, Math.abs(e)) } }); if (d < 1e-7) break }
  }
  return { poids: b, prevoit: (x: number[]) => my + sy * b.reduce((q, v, j) => q + v * ((x[j] - m[j]) / s[j]), 0) }
}
/** R² hors échantillon en marche avant : chaque bloc est prévu avec un modèle qui n'a vu que le passé ; référence = moyenne passée. */
export function marcheAvant(X: number[][], y: number[], ajuste: (X: number[][], y: number[]) => (x: number[]) => number, plis = 5) {
  const n = y.length, d = Math.floor(n * 0.5); if (n < 40) return null
  let a = 0, b = 0
  for (let k = 0; k < plis; k++) { const i0 = d + Math.floor(((n - d) * k) / plis), i1 = d + Math.floor(((n - d) * (k + 1)) / plis), f = ajuste(X.map((x) => x.slice(0, i0)), y.slice(0, i0)), m = moy(y.slice(0, i0)); for (let t = i0; t < i1; t++) { a += (y[t] - f(X.map((x) => x[t]))) ** 2; b += (y[t] - m) ** 2 } }
  return b ? 1 - a / b : null
}
/** Pénalité choisie sur la première moitié seulement, puis jugée sur la seconde. */
export function choisitLambda(X: number[][], y: number[], type: "ridge" | "lasso") {
  const n = Math.floor(y.length / 2), c = Math.floor(n * 0.7), L = type === "lasso" ? [0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3] : [0.01, 0.05, 0.1, 0.3, 1, 3]
  let best = L[0], e0 = Infinity
  for (const l of L) { const f = penalisee(X.map((x) => x.slice(0, c)), y.slice(0, c), l, type).prevoit; let e = 0; for (let t = c; t < n; t++) e += (y[t] - f(X.map((x) => x[t]))) ** 2; if (e < e0 * 0.999) { e0 = e; best = l } }
  return best
}

// ─── VAR ────────────────────────────────────────────────────────────────────
/** VAR(p) par MCO équation par équation, causalité de Granger (test F) et réponses à un choc d'un écart-type (Cholesky, ordre donné). */
export function modeleVar(Y: number[][], p = 1, h = 12) {
  const k = Y.length, n = Y[0].length, lag = (j: number, l: number) => Y[j].slice(p - l, n - l), R: number[][] = []
  for (let l = 1; l <= p; l++) for (let j = 0; j < k; j++) R.push(lag(j, l))
  const eq = Y.map((y) => mco(R, y.slice(p))), granger = eq.map((e, i) => Y.map((_, j) => { if (i === j) return null; const r = mco(R.filter((_, c) => c % k !== j), Y[i].slice(p)), f = (r.sce - e.sce) / p / (e.sce / Math.max(1, e.n - e.k)); return { f, p: pFisher(f, p, Math.max(1, e.n - e.k)) } }))
  const S = eq.map((a) => eq.map((b) => cov(a.res, b.res))), P = S.map((l) => l.map(() => 0))
  for (let i = 0; i < k; i++) for (let j = 0; j <= i; j++) { let s = S[i][j]; for (let m = 0; m < j; m++) s -= P[i][m] * P[j][m]; P[i][j] = i === j ? Math.sqrt(Math.max(s, 0)) : s / (P[j][j] || 1e-12) }
  const irf: number[][][] = [P]
  for (let s = 1; s <= h; s++) irf.push(P.map((l, i) => l.map((_, c) => { let v = 0; for (let g = 1; g <= Math.min(p, s); g++) for (let j = 0; j < k; j++) v += eq[i].b[1 + (g - 1) * k + j] * irf[s - g][j][c]; return v })))
  return { eq, granger, irf }
}

// ─── ACP ────────────────────────────────────────────────────────────────────
/** Valeurs et vecteurs propres d'une matrice symétrique (rotations de Jacobi), triés du plus grand au plus petit. */
export function propres(M: number[][]) {
  const n = M.length, A = M.map((l) => [...l]), V: number[][] = M.map((_, i) => M.map((_, j) => (i === j ? 1 : 0)))
  for (let it = 0; it < 100; it++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2
    if (off < 1e-18) break
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(A[p][q]) < 1e-15) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c; for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y } for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y } for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y } }
  }
  return A.map((l, i) => ({ val: l[i], vec: V.map((r) => r[i]) })).sort((a, b) => b.val - a.val)
}
export function acp(X: number[][]) {
  const C = X.map((a) => X.map((b) => corr(a, b))), P = propres(C), T = X.length
  return P.map((p) => { const s = p.vec.reduce((a, b) => a + b, 0) < 0 ? -1 : 1; return { part: p.val / T, poids: p.vec.map((v) => v * s), charges: p.vec.map((v) => v * s * Math.sqrt(Math.max(0, p.val))) } })
}

// ─── Contagion ──────────────────────────────────────────────────────────────
/** Corrélation à la référence, tous les jours puis les 10 % de pires jours de la référence. Corrigée de la hausse mécanique due à la volatilité (Forbes et Rigobon). */
export function contagion(ref: number[], X: { sym: string; r: number[] }[]) {
  const seuil = [...ref].sort((a, b) => a - b)[Math.floor(ref.length * 0.1)], I = ref.flatMap((v, i) => (v <= seuil ? [i] : [])), J = ref.flatMap((v, i) => (v > seuil ? [i] : [])), g = (r: number[], k: number[]) => k.map((i) => r[i])
  const vh = cov(g(ref, I), g(ref, I)), vb = cov(g(ref, J), g(ref, J)), d = vb ? vh / vb - 1 : 0
  return X.map((x) => { const calme = corr(g(ref, J), g(x.r, J)), crise = corr(g(ref, I), g(x.r, I)), corrigee = crise / Math.sqrt(1 + d * (1 - crise * crise)); return { sym: x.sym, calme, crise, corrigee: Number.isFinite(corrigee) ? corrigee : crise, moyenne: moy(g(x.r, I)) } })
}

// ─── Stress ─────────────────────────────────────────────────────────────────
export type Poche = { sym: string; poids: number }
/** Choc le plus plausible qui fait perdre `perte` % : minimise la distance de Mahalanobis (x = Σb·L / b'Σb). */
export function stressInverse(F: number[][], b: number[], perte: number) {
  const S = F.map((a) => F.map((c) => cov(a, c))), Sb = S.map((l) => l.reduce((s, v, j) => s + v * b[j], 0)), v = b.reduce((s, x, i) => s + x * Sb[i], 0)
  if (!(v > 0)) return null
  return { choc: Sb.map((x) => (-perte * x) / v), distance: perte / Math.sqrt(v) }
}
export function bootstrapPertes(r: number[], jours: number, n = 4000, bloc = 5, graine = 9) {
  const g = rng(graine), out: number[] = []
  for (let k = 0; k < n; k++) { let s = 0; for (let d = 0; d < jours; d += bloc) { const i = Math.floor(g() * Math.max(1, r.length - bloc)); for (let j = 0; j < bloc && d + j < jours; j++) s += Math.log(1 + r[i + j] / 100) } out.push((Math.exp(s) - 1) * 100) }
  return out.sort((a, b) => a - b)
}
/** Part du risque total portée par chaque ligne, nombre de paris vraiment indépendants et effet de la diversification. */
export function concentration(F: number[][], w: number[]) {
  const S = F.map((a) => F.map((c) => cov(a, c))), m = S.map((l) => l.reduce((s, v, j) => s + v * w[j], 0)), v = w.reduce((s, x, i) => s + x * m[i], 0), brut = w.reduce((s, x) => s + Math.abs(x), 0)
  if (!(v > 0) || !brut) return null
  const parts = w.map((x, i) => (x * m[i]) / v), hhi = w.reduce((s, x) => s + (x / brut) ** 2, 0), seuls = w.reduce((s, x, i) => s + Math.abs(x) * Math.sqrt(S[i][i]), 0)
  return { parts, lignes: 1 / hhi, diversification: seuls / Math.sqrt(v), vol: Math.sqrt(v * 252) }
}
/** Paires dont le lien récent s'écarte le plus de l'habitude (z de Fisher). */
export function divergences(X: { sym: string; r: number[] }[], court = 60, n = 8) {
  const z = (r: number) => Math.atanh(Math.max(-0.999, Math.min(0.999, r))), out: { a: string; b: string; avant: number; recent: number; z: number }[] = []
  for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) { const a = X[i].r, b = X[j].r, avant = corr(a.slice(0, -court), b.slice(0, -court)), recent = corr(a.slice(-court), b.slice(-court)); out.push({ a: X[i].sym, b: X[j].sym, avant, recent, z: (z(recent) - z(avant)) / Math.sqrt(1 / (court - 3) + 1 / Math.max(1, a.length - court - 3)) }) }
  return out.sort((p, q) => Math.abs(q.z) - Math.abs(p.z)).slice(0, n)
}
