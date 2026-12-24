/** Calculs purs de l'order flow : barres, profils, déséquilibres, carnets, statistiques. Volumes en dollars. */

/** Une transaction : `s` = côté de celui qui a pris le prix (1 achat agressif, -1 vente agressive). */
export type Trade = { t: number; p: number; q: number; s: 1 | -1; v: string; ach?: string; ven?: string }
/** Volume d'un prix : [ventes agressives (au bid), achats agressifs (à l'ask)]. */
export type Cellule = [number, number]
export type Barre = { t: number; o: number; h: number; l: number; c: number; v: number; d: number; dMax: number; dMin: number; n: number; cel: Map<number, Cellule>; partiel?: boolean }
export type Bougie = { t: number; o: number; h: number; l: number; c: number; v: number; d: number | null }
export type Niveaux = [number, number][]

export const idx = (p: number, pas: number) => Math.round(p / pas)

export const nouvelleBarre = (t: number, p: number): Barre => ({ t, o: p, h: p, l: p, c: p, v: 0, d: 0, dMax: 0, dMin: 0, n: 0, cel: new Map() })

export function ajoute(b: Barre, tr: Pick<Trade, "p" | "q" | "s">, pas: number) {
  if (tr.p > b.h) b.h = tr.p
  if (tr.p < b.l) b.l = tr.p
  b.c = tr.p; b.v += tr.q; b.d += tr.s * tr.q; b.n++
  if (b.d > b.dMax) b.dMax = b.d
  if (b.d < b.dMin) b.dMin = b.d
  const i = idx(tr.p, pas), c = b.cel.get(i)
  if (c) c[tr.s > 0 ? 1 : 0] += tr.q
  else b.cel.set(i, tr.s > 0 ? [0, tr.q] : [tr.q, 0])
}

/** Ajoute une petite barre à une plus grande (15 s vers 1 min, 5 min…). */
export function fusionne(dans: Barre, b: Barre) {
  dans.h = Math.max(dans.h, b.h); dans.l = Math.min(dans.l, b.l); dans.c = b.c
  dans.dMax = Math.max(dans.dMax, dans.d + b.dMax); dans.dMin = Math.min(dans.dMin, dans.d + b.dMin)
  dans.v += b.v; dans.d += b.d; dans.n += b.n
  for (const [i, c] of b.cel) { const x = dans.cel.get(i); if (x) { x[0] += c[0]; x[1] += c[1] } else dans.cel.set(i, [c[0], c[1]]) }
}

export function regroupe(barres: Barre[], secondes: number): Barre[] {
  const out: Barre[] = [], T = secondes * 1000
  for (const b of barres) {
    const t = Math.floor(b.t / T) * T
    let k = out[out.length - 1]
    if (!k || k.t !== t) { k = nouvelleBarre(t, b.o); k.h = b.h; k.l = b.l; out.push(k) }
    fusionne(k, b)
  }
  return out
}

export function regroupeBougies(bs: Bougie[], secondes: number): Bougie[] {
  const out: Bougie[] = [], T = secondes * 1000
  for (const b of bs) {
    const t = Math.floor(b.t / T) * T, k = out[out.length - 1]
    if (!k || k.t !== t) out.push({ ...b, t })
    else { k.h = Math.max(k.h, b.h); k.l = Math.min(k.l, b.l); k.c = b.c; k.v += b.v; k.d = k.d == null || b.d == null ? null : k.d + b.d }
  }
  return out
}

/** Réunit des lignes voisines pour qu'elles restent lisibles (n lignes de footprint par ligne affichée). */
export function grossit(cel: Map<number, Cellule>, n: number): Map<number, Cellule> {
  if (n <= 1) return cel
  const out = new Map<number, Cellule>()
  for (const [i, c] of cel) { const k = Math.floor(i / n), x = out.get(k); if (x) { x[0] += c[0]; x[1] += c[1] } else out.set(k, [c[0], c[1]]) }
  return out
}

export type Desequilibre = { i: number; s: 1 | -1 }
/**
 * Déséquilibres en diagonale : les achats à l'ask d'un prix comparés aux ventes au bid du prix juste en dessous
 * (et l'inverse). `mini` écarte les lignes trop petites pour compter.
 */
export function desequilibres(cel: Map<number, Cellule>, ratio = 3, mini = 0): Desequilibre[] {
  const out: Desequilibre[] = []
  for (const [i, c] of cel) {
    // Au bord de la barre, il n'y a rien en face : pas de comparaison possible
    const sous = cel.get(i - 1), sur = cel.get(i + 1)
    if (sous && c[1] > mini && c[1] >= ratio * Math.max(sous[0], mini * 0.1)) out.push({ i, s: 1 })
    if (sur && c[0] > mini && c[0] >= ratio * Math.max(sur[1], mini * 0.1)) out.push({ i, s: -1 })
  }
  return out.sort((a, b) => a.i - b.i)
}

/** Trois déséquilibres ou plus, du même côté, sur des prix qui se suivent. */
export function empiles(ds: Desequilibre[], n = 3): { bas: number; haut: number; s: 1 | -1 }[] {
  const out: { bas: number; haut: number; s: 1 | -1 }[] = []
  for (const s of [1, -1] as const) {
    const is = ds.filter((d) => d.s === s).map((d) => d.i)
    let a = 0
    for (let k = 1; k <= is.length; k++) if (k === is.length || is[k] !== is[k - 1] + 1) { if (k - a >= n) out.push({ bas: is[a], haut: is[k - 1], s }); a = k }
  }
  return out
}

/** Prix le plus traité et zone de valeur (70 % du volume), en partant du prix le plus traité vers les plus gros voisins. */
export function zoneDeValeur(vol: Map<number, number>, part = 0.7): { poc: number; bas: number; haut: number; total: number } | null {
  let poc: number | null = null, mx = -1, total = 0, lo = Infinity, hi = -Infinity
  for (const [i, v] of vol) { total += v; if (v > mx || (v === mx && poc != null && i < poc)) { mx = v; poc = i } if (i < lo) lo = i; if (i > hi) hi = i }
  if (poc == null || total <= 0) return null
  let bas = poc, haut = poc, som = mx
  while (som < total * part && (bas > lo || haut < hi)) {
    const u = haut < hi ? vol.get(haut + 1) ?? 0 : -1, d = bas > lo ? vol.get(bas - 1) ?? 0 : -1
    if (u >= d) { haut++; som += Math.max(0, u) } else { bas--; som += Math.max(0, d) }
  }
  return { poc, bas, haut, total }
}

export const volumes = (cel: Map<number, Cellule>) => { const m = new Map<number, number>(); for (const [i, c] of cel) m.set(i, c[0] + c[1]); return m }

export function profil(barres: { cel: Map<number, Cellule> }[]): Map<number, Cellule> {
  const m = new Map<number, Cellule>()
  for (const b of barres) for (const [i, c] of b.cel) { const x = m.get(i); if (x) { x[0] += c[0]; x[1] += c[1] } else m.set(i, [c[0], c[1]]) }
  return m
}

/** Profil à partir de bougies sans détail : le volume de chaque bougie est réparti sur ses prix. */
export function profilBougies(bs: { h: number; l: number; v: number }[], pas: number): Map<number, number> {
  const m = new Map<number, number>()
  for (const b of bs) {
    if (!(b.v > 0)) continue
    const a = idx(b.l, pas), z = idx(b.h, pas), n = Math.min(z - a + 1, 4000)
    for (let i = a; i < a + n; i++) m.set(i, (m.get(i) ?? 0) + b.v / n)
  }
  return m
}

export function quantile(v: number[], q: number): number {
  if (!v.length) return 0
  const s = [...v].sort((a, b) => a - b), k = (s.length - 1) * q, i = Math.floor(k)
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i)
}

/** Amplitude moyenne des n dernières bougies. */
export function atr(bs: { h: number; l: number; c: number }[], n = 14): number {
  const x = bs.slice(-(n + 1)); let s = 0, k = 0
  for (let i = 1; i < x.length; i++) { s += Math.max(x[i].h, x[i - 1].c) - Math.min(x[i].l, x[i - 1].c); k++ }
  return k ? s / k : 0
}

/** Prix moyen pondéré par le volume et son écart type. */
export function vwap(bs: { h: number; l: number; c: number; v: number }[]): { v: number; e: number } | null {
  let q = 0, pq = 0, p2 = 0
  for (const b of bs) { const p = (b.h + b.l + b.c) / 3; q += b.v; pq += p * b.v; p2 += p * p * b.v }
  if (!(q > 0)) return null
  const v = pq / q
  return { v, e: Math.sqrt(Math.max(0, p2 / q - v * v)) }
}

/** Intervalle de confiance à 95 % d'une proportion (Wilson), pour ne rien conclure d'un petit échantillon. */
export function wilson(ok: number, n: number): [number, number] {
  if (!n) return [0, 1]
  const z = 1.96, p = ok / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), e = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))
  return [(m - e) / d, (m + e) / d]
}

/** Carnet d'une place : prix vers taille en dollars. */
export class Carnet {
  achats = new Map<number, number>(); ventes = new Map<number, number>(); t = 0
  remplace(b: Niveaux, a: Niveaux, t: number) { this.achats = new Map(b.filter((x) => x[1] > 0)); this.ventes = new Map(a.filter((x) => x[1] > 0)); this.t = t }
  change(b: Niveaux, a: Niveaux, t: number) {
    for (const [p, q] of b) if (q > 0) this.achats.set(p, q); else this.achats.delete(p)
    for (const [p, q] of a) if (q > 0) this.ventes.set(p, q); else this.ventes.delete(p)
    this.t = t
  }
  meilleur(): [number, number] | null {
    let b = -Infinity, a = Infinity
    for (const p of this.achats.keys()) if (p > b) b = p
    for (const p of this.ventes.keys()) if (p < a) a = p
    return Number.isFinite(b) && Number.isFinite(a) ? [b, a] : null
  }
}

/** Début de la séance de marché (17 h, New York) qui contient l'instant t. */
export function debutSeance(t: number): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t))
  const g = (k: string) => Number(f.find((x) => x.type === k)?.value ?? 0)
  const m = ((g("hour") - 17 + 24) % 24) * 60 + g("minute")
  return Math.floor(t / 60_000) * 60_000 - m * 60_000
}

/** 1 234 567 $ s'écrit 1,2M ; 45 300 s'écrit 45k. */
export function court(v: number): string {
  const a = Math.abs(v), s = v < 0 ? "−" : ""
  if (a >= 1e9) return s + (a / 1e9).toFixed(1).replace(".", ",") + "Md"
  if (a >= 1e6) return s + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(".", ",") + "M"
  if (a >= 1e3) return s + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(".", ",") + "k"
  return s + a.toFixed(0)
}
