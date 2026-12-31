/** Structure du marché façon ICT/SMC : cassures, FVG, order blocks, breakers, CRT, SMT. Fonctions pures, sans regard vers le futur. */
import { atr, type Bougie } from "./calculs"
import { caseDe } from "./barres"

export type Cote = 1 | -1
/** BOS : cassure dans le sens de la tendance. MSS : première cassure dans l'autre sens. `t` : bougie qui casse, connue à sa clôture. */
export type Cassure = { t: number; i: number; p: number; s: Cote; type: "BOS" | "MSS"; tPivot: number; iPivot: number }
export function structure(bs: Bougie[], n = 2): { ev: Cassure[]; tendance: Cote | 0 } {
  const ev: Cassure[] = []; let H: { p: number; i: number } | null = null, L: { p: number; i: number } | null = null, td: Cote | 0 = 0
  for (let i = 0; i < bs.length; i++) {
    const j = i - n
    if (j >= n) { let h = true, l = true; for (let k = j - n; k <= j + n; k++) if (k !== j) { if (bs[k].h > bs[j].h || (bs[k].h === bs[j].h && k < j)) h = false; if (bs[k].l < bs[j].l || (bs[k].l === bs[j].l && k < j)) l = false } if (h) H = { p: bs[j].h, i: j }; if (l) L = { p: bs[j].l, i: j } }
    const c = bs[i].c
    if (H && c > H.p) { ev.push({ t: bs[i].t, i, p: H.p, s: 1, type: td === -1 ? "MSS" : "BOS", tPivot: bs[H.i].t, iPivot: H.i }); td = 1; H = null }
    if (L && c < L.p) { ev.push({ t: bs[i].t, i, p: L.p, s: -1, type: td === 1 ? "MSS" : "BOS", tPivot: bs[L.i].t, iPivot: L.i }); td = -1; L = null }
  }
  return { ev, tendance: td }
}

export type ZoneS = { genre: "FVG" | "OB" | "Breaker"; t: number; bas: number; haut: number; s: Cote; etat: "intacte" | "touchee" | "morte"; tFin?: number }
/** Trous de prix entre la première et la troisième bougie. Morte quand le prix l'a entièrement traversée. */
export function fvgs(bs: Bougie[], mini = 0): ZoneS[] {
  const out: ZoneS[] = []
  for (let i = 2; i < bs.length; i++) {
    const a = bs[i - 2], c = bs[i]; let z: ZoneS | null = null
    if (c.l - a.h > mini) z = { genre: "FVG", t: c.t, bas: a.h, haut: c.l, s: 1, etat: "intacte" }; else if (a.l - c.h > mini) z = { genre: "FVG", t: c.t, bas: c.h, haut: a.l, s: -1, etat: "intacte" }
    if (!z) continue
    for (let k = i + 1; k < bs.length; k++) { const b = bs[k]; if (z.s > 0 ? b.l <= z.bas : b.h >= z.haut) { z.etat = "morte"; z.tFin = b.t; break } if (z.s > 0 ? b.l <= z.haut : b.h >= z.bas) z.etat = "touchee" }
    out.push(z)
  }
  return out
}
export type Tf = "H4" | "D" | "W" | "M"
/** Zone d'une grande unité de temps ; `des` : clôture de la bougie qui l'a créée, donc le moment où elle devient connue. */
export type ZoneH = ZoneS & { tf: Tf; des: number }
const JOUR = 86_400_000
/** Semaine (lundi) et mois d'une bougie du jour. Le décalage de 3 h garde la bonne date quel que soit le fuseau de la source. */
const semaine = (t: number) => { const n = Math.floor((t + 3 * 3_600_000) / JOUR); return (n - ((n + 3) % 7)) * JOUR }
const mois = (t: number) => { const d = new Date(t + 3 * 3_600_000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) }
const finMois = (t: number) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) }
export function parPeriode(jours: Bougie[], cle: (t: number) => number): Bougie[] { const out: Bougie[] = []; for (const b of jours) { const t = cle(b.t), k = out[out.length - 1]; if (!k || k.t !== t) out.push({ ...b, t }); else { if (b.h > k.h) k.h = b.h; if (b.l < k.l) k.l = b.l; k.c = b.c; k.v += b.v } } return out }
/**
 * FVG en H4, jour, semaine et mois, jamais comblés. Seules les bougies closes créent une zone ;
 * la bougie en cours et le prix récent (`recent`) peuvent seulement la toucher ou la combler.
 */
export function zonesHautes(h4: Bougie[], jours: Bougie[], recent: Bougie[], t: number): ZoneH[] {
  const H4 = 4 * 3_600_000, W = parPeriode(jours, semaine), Mo = parPeriode(jours, mois), out: ZoneH[] = []
  const passe = (tf: Tf, bs: Bougie[], fin: (t: number) => number) => {
    const clos = bs.filter((b) => fin(b.t) <= t); if (clos.length < 3) return
    const suite = bs.filter((b) => fin(b.t) > t), depuis = fin(clos[clos.length - 1].t), fil = [...suite, ...recent.filter((b) => b.t >= depuis)]
    for (const z of fvgs(clos, atr(clos, 40) * 0.1)) { if (z.etat === "morte") continue; const x: ZoneH = { ...z, tf, des: fin(z.t) }; let morte = false; for (const b of fil) { if (x.s > 0 ? b.l <= x.bas : b.h >= x.haut) { morte = true; break } if (x.s > 0 ? b.l <= x.haut : b.h >= x.bas) x.etat = "touchee" } if (!morte) out.push(x) }
  }
  passe("H4", h4, (a) => a + H4); passe("D", jours, (a) => a + JOUR); passe("W", W, (a) => a + 7 * JOUR); passe("M", Mo, finMois)
  return out
}
/** Dernière bougie contraire avant le mouvement qui casse la structure. Traversée en clôture, elle devient un breaker de l'autre côté. */
export function orderBlocks(bs: Bougie[], ev: Cassure[]): ZoneS[] {
  const out: ZoneS[] = []
  for (const e of ev) {
    let k = e.i - 1; while (k > e.iPivot && (bs[k].c - bs[k].o) * e.s >= 0) k--
    if (k <= e.iPivot || k < 0) continue
    const z: ZoneS = { genre: "OB", t: bs[k].t, bas: bs[k].l, haut: bs[k].h, s: e.s, etat: "intacte" }; if (out.some((x) => x.t === z.t && x.s === z.s)) continue
    let q = e.i + 1; for (; q < bs.length; q++) { const b = bs[q]; if (z.s > 0 ? b.c < z.bas : b.c > z.haut) { z.etat = "morte"; z.tFin = b.t; break } if (z.s > 0 ? b.l <= z.haut : b.h >= z.bas) z.etat = "touchee" }
    out.push(z)
    if (z.etat === "morte") { const w: ZoneS = { genre: "Breaker", t: z.tFin!, bas: z.bas, haut: z.haut, s: -z.s as Cote, etat: "intacte" }; for (let r = q + 1; r < bs.length; r++) { const b = bs[r]; if (w.s > 0 ? b.c < w.bas : b.c > w.haut) { w.etat = "morte"; w.tFin = b.t; break } if (w.s > 0 ? b.l <= w.haut : b.h >= w.bas) w.etat = "touchee" } out.push(w) }
  }
  return out
}

/** Bougie de déplacement : grand corps, dans un sens net. */
export const deplacement = (b: Bougie, a: number): Cote | 0 => { const c = b.c - b.o; return Math.abs(c) > a * 1.3 && Math.abs(c) > (b.h - b.l) * 0.6 ? (c > 0 ? 1 : -1) : 0 }

export type Crt = { T: number; ref: { t: number; h: number; l: number }; cote: Cote; ext: number; tSweep: number; reintegre: boolean; close: boolean; objectif: number }
/**
 * CRT : une bougie sert de range, la suivante dépasse un seul de ses bords puis revient dedans.
 * Deux cas : la deuxième bougie est en cours, ou elle vient de clôturer dans le range et la troisième se joue.
 */
export function crt(bs: Bougie[], heures: number, t: number): Crt | null {
  const T = heures * 3_600_000, c0 = caseDe(t - 1, T), avant = caseDe(c0 - 1, T), av2 = caseDe(avant - 1, T)
  const ext = (a: number, z: number) => { let h = -Infinity, l = Infinity, n = 0, c = 0; for (let i = bs.length - 1; i >= 0 && bs[i].t >= a; i--) if (bs[i].t < z) { if (!n) c = bs[i].c; n++; if (bs[i].h > h) h = bs[i].h; if (bs[i].l < l) l = bs[i].l } return n ? { h, l, n, c } : null }
  const A = ext(av2, avant), B = ext(avant, c0), C = ext(c0, t), fin = bs[bs.length - 1]; if (!B || !C || !fin) return null
  const sweep = (r: { h: number; l: number }, x: { h: number; l: number }, deb: number): { cote: Cote; ext: number; tSweep: number } | null => {
    const hh = x.h > r.h, ll = x.l < r.l; if (hh === ll) return null
    const cote: Cote = hh ? -1 : 1, b = bs.find((y) => y.t >= deb && (hh ? y.h > r.h : y.l < r.l)); return { cote, ext: hh ? x.h : x.l, tSweep: b?.t ?? deb }
  }
  if (A) { const s = sweep(A, B, avant); if (s && B.c < A.h && B.c > A.l && (s.cote > 0 ? C.l > B.l && C.h < A.h : C.h < B.h && C.l > A.l)) return { T: heures, ref: { t: av2, h: A.h, l: A.l }, ...s, reintegre: true, close: true, objectif: s.cote > 0 ? A.h : A.l } }
  const s = sweep(B, C, c0); if (!s) return null
  return { T: heures, ref: { t: avant, h: B.h, l: B.l }, ...s, reintegre: fin.c < B.h && fin.c > B.l, close: false, objectif: s.cote > 0 ? B.h : B.l }
}

export type Smt = { cote: Cote; p: number; t: number; meneur: "ce marché" | "l'autre"; avec: string }
/** SMT : l'un des deux marchés fait un nouvel extrême, l'autre non. `inverse` : les deux marchés bougent à l'opposé. */
export function smt(a: Bougie[], b: Bougie[], nom: string, inverse = false, recent = 12, passe = 48): Smt | null {
  const B = new Map(b.map((x) => [x.t, x])), l = a.filter((x) => B.has(x.t)).slice(-(recent + passe)); if (l.length < recent + passe * 0.7) return null
  const n = l.slice(-recent), v = l.slice(0, -recent), u = atr(l, 50) * 0.1, ub = atr(l.map((x) => B.get(x.t)!), 50) * 0.1
  const bas = (q: Bougie[]) => Math.min(...q.map((x) => x.l)), haut = (q: Bougie[]) => Math.max(...q.map((x) => x.h)), y = (q: Bougie[]) => q.map((x) => B.get(x.t)!)
  const out: Smt[] = []
  for (const cote of [1, -1] as const) {
    const ea = cote > 0 ? bas(v) - bas(n) : haut(n) - haut(v), cb = inverse ? -cote : cote, eb = cb > 0 ? bas(y(v)) - bas(y(n)) : haut(y(n)) - haut(y(v))
    const na = ea > u, nb = eb > ub; if (na === nb || (na ? eb > 0 : ea > 0)) continue
    const p = cote > 0 ? bas(n) : haut(n); out.push({ cote, p, t: n.find((x) => (cote > 0 ? x.l : x.h) === p)!.t, meneur: na ? "ce marché" : "l'autre", avec: nom })
  }
  return out.length === 1 ? out[0] : null
}

/** Où se trouve le prix dans un range : 0 en bas, 1 en haut. Sous 0,5 : discount ; au-dessus : premium. */
export const place = (P: number, bas: number, haut: number) => (haut > bas ? (P - bas) / (haut - bas) : 0.5)
