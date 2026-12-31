/** Points de liquidité : les endroits où des stops s'accumulent (plus hauts, plus bas, égalités, sessions), et leur état. */
import { atr, type Bougie } from "./calculs"
import { caseDe, seance } from "./barres"

export type Point = {
  id: string; nom: string; p: number; type: "haut" | "bas"; force: 1 | 2 | 3
  /** Le niveau n'existe qu'à partir de cet instant. */
  t: number
  etat: "intact" | "pris" | "accepte"; tPris?: number
  /** Extrême atteint au-delà du niveau. */
  ext?: number
}

/** Heure locale décimale, gardée en mémoire heure par heure (les formats de date coûtent cher). */
const h = (tz: string) => { const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }), memo = new Map<number, number>(); return (t: number) => { const k = Math.floor(t / 3_600_000); let v = memo.get(k); if (v == null) { v = Number(f.formatToParts(new Date(k * 3_600_000)).find((x) => x.type === "hour")?.value); if (memo.size > 50_000) memo.clear(); memo.set(k, v) } return v + (t / 3_600_000 - k) } }
export const hNY = h("America/New_York"), hLon = h("Europe/London")
const ext = (b: Bougie[]) => ({ h: b.reduce((a, x) => Math.max(a, x.h), -Infinity), l: b.reduce((a, x) => Math.min(a, x.l), Infinity) })

/** Pivots : plus haut (ou plus bas) entouré de n bougies moins extrêmes de chaque côté. */
export function pivots(bs: Bougie[], n = 3): { t: number; p: number; type: "haut" | "bas" }[] {
  const out: { t: number; p: number; type: "haut" | "bas" }[] = []
  for (let i = n; i < bs.length - n; i++) {
    let hi = true, lo = true
    for (let k = i - n; k <= i + n; k++) if (k !== i) { if (bs[k].h > bs[i].h || (bs[k].h === bs[i].h && k < i)) hi = false; if (bs[k].l < bs[i].l || (bs[k].l === bs[i].l && k < i)) lo = false }
    if (hi) out.push({ t: bs[i].t, p: bs[i].h, type: "haut" })
    if (lo) out.push({ t: bs[i].t, p: bs[i].l, type: "bas" })
  }
  return out
}

/** Points de liquidité d'un historique de bougies d'une minute (ou de cinq), dans l'unité de prix du marché suivi. */
export function pointsDeLiquidite(bs: Bougie[], maintenant: number): Point[] {
  if (bs.length < 30) return []
  const S = seance(maintenant), J = 86_400_000, out: Point[] = []
  const pousse = (id: string, nom: string, b: Bougie[], fin: number, force: 1 | 2 | 3) => { if (b.length < 2) return; const e = ext(b); out.push({ id: id + "H", nom: "Haut " + nom, p: e.h, type: "haut", force, t: fin, etat: "intact" }, { id: id + "B", nom: "Bas " + nom, p: e.l, type: "bas", force, t: fin, etat: "intact" }) }
  // Veille : la dernière séance qui contient des bougies (le lundi, c'est vendredi)
  for (let k = 1; k <= 4; k++) { const v = bs.filter((x) => x.t >= S - k * J && x.t < S - (k - 1) * J); if (v.length > 30) { pousse("V", "de la veille", v, S, 3); break } }
  const jour = bs.filter((x) => x.t >= S)
  const asie = jour.filter((x) => { const a = hNY(x.t); return a >= 18 || a < 2 }), lon = jour.filter((x) => { const a = hLon(x.t); return a >= 8 && a < 13 }), ny = jour.filter((x) => { const a = hNY(x.t); return a >= 9.5 && a < 16 })
  const fini = (x: Bougie[]) => x.length > 0 && maintenant - x[x.length - 1].t > 5 * 60_000
  if (fini(asie)) pousse("A", "Asie", asie, asie[asie.length - 1].t + 60_000, 2)
  if (fini(lon)) pousse("L", "Londres", lon, lon[lon.length - 1].t + 60_000, 2)
  if (fini(ny)) pousse("N", "New York", ny, ny[ny.length - 1].t + 60_000, 2)
  // Bougie H4 précédente : la référence du CRT
  const H = 3_600_000, h0 = caseDe(maintenant, 4 * H), av = caseDe(h0 - 1, 4 * H), prec = bs.filter((x) => x.t >= av && x.t < h0)
  if (prec.length > 5) pousse("H", "H4 précédent", prec, h0, 2)
  // Égalités : deux pivots ou plus au même prix, là où les stops sont les plus visibles
  const cinq: Bougie[] = []
  for (const b of bs.filter((x) => x.t > maintenant - 2 * J)) { const t = Math.floor(b.t / 300_000) * 300_000, k = cinq[cinq.length - 1]; if (!k || k.t !== t) cinq.push({ ...b, t }); else { k.h = Math.max(k.h, b.h); k.l = Math.min(k.l, b.l); k.c = b.c } }
  const tol = atr(cinq, 50) * 0.25, pv = pivots(cinq, 3)
  for (const type of ["haut", "bas"] as const) {
    const l = pv.filter((x) => x.type === type).sort((a, b) => a.p - b.p)
    for (let i = 0; i < l.length;) {
      let k = i + 1
      while (k < l.length && l[k].p - l[i].p <= tol) k++
      if (k - i >= 2) { const g = l.slice(i, k), t = Math.max(...g.map((x) => x.t)) + 20 * 60_000; out.push({ id: `E${type[0]}${Math.round(g[0].t / 60000)}`, nom: `${g.length} ${type === "haut" ? "hauts égaux" : "bas égaux"}`, p: type === "haut" ? g[g.length - 1].p : g[0].p, type, force: g.length > 2 ? 3 : 2, t, etat: "intact" }) }
      i = k
    }
  }
  for (const n of out) for (const b of bs) if (b.t >= n.t) suit(n, b)
  // Les niveaux dépassés depuis longtemps n'attirent plus personne ; deux niveaux au même prix n'en font qu'un.
  const garde = out.filter((n) => n.etat === "intact" || (n.etat === "pris" && maintenant - (n.tPris ?? 0) < 4 * H)).sort((a, b) => b.force - a.force)
  const uniq: Point[] = []
  for (const n of garde) { const x = uniq.find((u) => u.type === n.type && Math.abs(u.p - n.p) <= tol * 0.6); if (x) { if (!x.nom.includes(n.nom) && x.nom.length < 34) x.nom += ` + ${n.nom.charAt(0).toLowerCase()}${n.nom.slice(1)}` } else uniq.push(n) }
  return uniq.sort((a, b) => b.p - a.p)
}

/** Fait vivre un niveau avec une bougie : intact, pris (traversé puis refusé) ou accepté (le prix s'installe au-delà). */
export function suit(n: Point, b: { t: number; h: number; l: number; c: number }): "prise" | null {
  if (n.etat === "accepte" || b.t < n.t) return null
  const sg = n.type === "haut" ? 1 : -1, loin = sg > 0 ? b.h : b.l, au = (loin - n.p) * sg > 0, clos = (b.c - n.p) * sg > 0
  if (n.tPris != null && b.t - n.tPris > 30 * 60_000) { if (clos) n.etat = "accepte"; return null }
  if (!au && n.ext == null) return null
  if (au) { n.tPris ??= b.t; n.ext = n.ext == null ? loin : sg > 0 ? Math.max(n.ext, loin) : Math.min(n.ext, loin) }
  if (n.etat === "intact" && !clos) { n.etat = "pris"; return "prise" }
  if (clos && n.tPris != null && b.t - n.tPris >= 15 * 60_000) n.etat = "accepte"
  return null
}
