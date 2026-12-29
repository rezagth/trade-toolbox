/** Obligations : prix, rendement, sensibilités, courbe zéro-coupon, taux forward, chocs de courbe, défaut implicite (purs, testés). */
export type Point = { t: number; y: number }
/** Interpolation linéaire, plate aux extrémités. */
export function interp(c: Point[], t: number) {
  if (!c.length) return NaN
  if (t <= c[0].t) return c[0].y
  for (let i = 1; i < c.length; i++) if (t <= c[i].t) return c[i - 1].y + ((c[i].y - c[i - 1].y) * (t - c[i - 1].t)) / (c[i].t - c[i - 1].t)
  return c[c.length - 1].y
}
/** Interpolation cubique monotone (Fritsch et Carlson) : évite les faux pics de taux forward aux nœuds de la courbe. */
export function lisse(c: Point[]) {
  const n = c.length; if (n < 3) return (t: number) => interp(c, t)
  const h = c.slice(1).map((p, i) => p.t - c[i].t), d = c.slice(1).map((p, i) => (p.y - c[i].y) / h[i])
  const m = c.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i])))
  return (t: number) => { if (t <= c[0].t || t >= c[n - 1].t) return interp(c, t); let i = 0; while (c[i + 1].t < t) i++; const x = (t - c[i].t) / h[i]; return c[i].y * (1 + 2 * x) * (1 - x) ** 2 + m[i] * h[i] * x * (1 - x) ** 2 + c[i + 1].y * x * x * (3 - 2 * x) + m[i + 1] * h[i] * x * x * (x - 1) }
}
/** Flux d'une obligation de nominal 100 ; le premier coupon peut être fractionnaire (prix coupon couru compris). */
export function flux(coupon: number, ans: number, f = 2) {
  const n = Math.max(1, Math.ceil(ans * f - 1e-9)), t0 = ans - (n - 1) / f
  return Array.from({ length: n }, (_, i) => ({ t: t0 + i / f, c: coupon / f + (i === n - 1 ? 100 : 0) }))
}
/** Prix plein (coupon couru compris) pour un rendement actuariel `y` en %, composé f fois l'an. */
export const prix = (coupon: number, ans: number, y: number, f = 2) => flux(coupon, ans, f).reduce((s, x) => s + x.c / (1 + y / 100 / f) ** (x.t * f), 0)
export const couru = (coupon: number, ans: number, f = 2) => { const n = Math.ceil(ans * f - 1e-9), reste = ans * f - (n - 1); return (coupon / f) * (1 - reste) }
export function rendement(coupon: number, ans: number, p: number, f = 2, remb = 100): number {
  let lo = -20, hi = 200
  const v = (y: number) => flux(coupon, ans, f).reduce((s, x, i, a) => s + (x.c + (i === a.length - 1 ? remb - 100 : 0)) / (1 + y / 100 / f) ** (x.t * f), 0)
  for (let k = 0; k < 120; k++) { const m = (lo + hi) / 2; if (v(m) > p) lo = m; else hi = m }
  return (lo + hi) / 2
}
/** Rendement le plus défavorable : à l'échéance, ou à chaque date de rappel. */
export const rendementPire = (coupon: number, ans: number, p: number, rappels: { t: number; prix: number }[], f = 2) => Math.min(rendement(coupon, ans, p, f), ...rappels.filter((r) => r.t > 0 && r.t < ans).map((r) => rendement(coupon, r.t, p, f, r.prix)))
/** Macaulay et modifiée en années ; DV01 pour 100 de nominal ; convexité en années². */
export function sensibilites(coupon: number, ans: number, y: number, f = 2) {
  const i = y / 100 / f, F = flux(coupon, ans, f).map((x) => ({ ...x, v: x.c / (1 + i) ** (x.t * f) })), P = F.reduce((s, x) => s + x.v, 0)
  const mac = F.reduce((s, x) => s + x.t * x.v, 0) / P, mod = mac / (1 + i), cvx = F.reduce((s, x) => s + x.v * x.t * (x.t + 1 / f), 0) / P / (1 + i) ** 2
  return { prix: P, macaulay: mac, modifiee: mod, convexite: cvx, dv01: (mod * P) / 10000 }
}
/** Courbe zéro-coupon par « bootstrap » d'une courbe au pair (rendements du Trésor), pas semestriel. */
export function zeroCoupon(pair: Point[], max = 30) {
  const out: { t: number; df: number; z: number }[] = []; let somme = 0; const y = lisse(pair)
  for (let k = 1; k <= max * 2; k++) { const t = k / 2, c = y(t) / 200, df = (1 - c * somme) / (1 + c); somme += df; out.push({ t, df, z: 200 * (df ** (-1 / k) - 1) }) }
  return out
}
/** Taux forward annualisé (composition semestrielle) entre t1 et t2. */
export function forward(z: { t: number; df: number }[], t1: number, t2: number) {
  const d = (t: number) => (t === 0 ? 1 : z.find((x) => Math.abs(x.t - t) < 1e-9)?.df), a = d(t1), b = d(t2)
  return a && b && t2 > t1 ? 200 * ((a / b) ** (1 / ((t2 - t1) * 2)) - 1) : null
}
export const CHOCS: { id: string; nom: string; pb: (t: number) => number }[] = [
  { id: "h", nom: "Hausse de 1 point partout", pb: () => 100 }, { id: "b", nom: "Baisse de 1 point partout", pb: () => -100 },
  { id: "p", nom: "Pentification (le long monte)", pb: (t) => (Math.min(t, 30) / 30) * 100 }, { id: "a", nom: "Aplatissement (le court monte)", pb: (t) => (1 - Math.min(t, 30) / 30) * 100 },
  { id: "v", nom: "Bosse (le milieu monte)", pb: (t) => 100 * Math.exp(-(((t - 7) / 6) ** 2)) },
]
/** Variation de prix, flux par flux sur la courbe zéro : exacte, sans l'approximation de la duration. */
export function chocCourbe(coupon: number, ans: number, z: Point[], pb: (t: number) => number) {
  const v = (d: (t: number) => number) => flux(coupon, ans).reduce((s, x) => s + x.c / (1 + (interp(z, x.t) + d(x.t) / 100) / 200) ** (x.t * 2), 0), a = v(() => 0), b = v(pb)
  return { avant: a, apres: b, pct: (b / a - 1) * 100 }
}
/** Probabilité de défaut cumulée que l'écart de crédit suppose, avec un taux de recouvrement (approximation du « triangle de crédit »). */
export const defautImplicite = (ecartPb: number, ans: number, recouvrement = 0.4) => 1 - Math.exp((-ecartPb / 10000 / (1 - recouvrement)) * ans)
