/**
 * « Et si ? » : rejoue tes trades déjà pris (journal ou backtests) avec d'autres règles. Fonctions pures, testées dans tests/etsi.test.ts.
 *
 * Trois précautions :
 * - une règle ne connaît que le passé : une perte ne compte que si le trade était déjà fermé quand le suivant s'est ouvert,
 *   et un trade évité ne compte plus dans la suite de la journée ;
 * - le hasard est mesuré : on mélange les résultats entre les trades, on rejoue la règle, et on regarde combien de mélanges font aussi bien ;
 * - la recherche automatique corrige du nombre de règles essayées (loi du meilleur écart parmi toutes les règles, à chaque mélange).
 *
 * Tout est en R. Sans stop connu, 1 R vaut la perte moyenne du compte (R estimé, compté à part).
 */
import { BIAS_LABEL, killzoneOf, ORDERFLOW_LABEL, SESSIONS, sessionOf, WEEKDAYS } from "./analytics"
import { rng } from "@/lib/quant/calc"
import { localParts } from "@/lib/terminal/journal-calc"

export type Source = { id: string; symbol: string; side: string; openTime: string | Date; closeTime: string | Date | null; net: number; r: number | null; compte: string; setup?: string | null; biais?: string | null; of?: string | null; note?: string | null; emotion?: string | null }

export const DIMS = { jour: "Jours", session: "Sessions", killzone: "Killzones", marche: "Marchés", sens: "Sens", setup: "Setups", biais: "Biais", of: "Order flow", note: "Notes", emotion: "Émotion avant" } as const
export type Dim = keyof typeof DIMS
export type Regles = {
  pertes?: number; maxJour?: number; perteJour?: number; gainJour?: number; pause?: number
  /** Heure de Paris, en minutes depuis minuit ; `a` avant `de` = plage qui passe minuit. */
  heures?: { de: number; a: number }
  unSeul?: boolean; moitie?: boolean; coupe?: boolean
  exclus?: Partial<Record<Dim, string[]>>
}
type Ligne = { s: Source; open: number; close: number; jour: string; jourFin: string; minute: number; dims: Partial<Record<Dim, string>>; v: number | null; estime: boolean; net: number }
/** Trades fermés dans l'ordre d'ouverture ; `fin` : leurs indices dans l'ordre de clôture. */
export type Lot = { l: Ligne[]; fin: number[]; estimes: number; sansValeur: number; doublons: number }

const t = (d: string | Date) => (d instanceof Date ? d.getTime() : Date.parse(d))
const MIN = 60_000

export function prepare(src: Source[]): Lot {
  const ok = src.filter((s) => Number.isFinite(t(s.openTime)) && Number.isFinite(s.net))
  const pertes = new Map<string, { s: number; n: number }>(); for (const s of ok) if (s.net < 0) { const p = pertes.get(s.compte) ?? { s: 0, n: 0 }; p.s -= s.net; p.n++; pertes.set(s.compte, p) }
  const l: Ligne[] = ok.map((s) => {
    const o = localParts(s.openTime), open = t(s.openTime), c = s.closeTime == null ? NaN : t(s.closeTime), close = Number.isFinite(c) && c > open ? c : open + 1
    const p = pertes.get(s.compte), aR = s.r != null && Number.isFinite(s.r), v = aR ? s.r! : p ? s.net / (p.s / p.n) : null
    const dims: Ligne["dims"] = { jour: WEEKDAYS[o.weekday], session: sessionOf(s.openTime), killzone: killzoneOf(s.openTime) ?? "Hors killzone", marche: s.symbol, sens: s.side === "long" ? "Achats" : "Ventes" }
    if (s.setup) dims.setup = s.setup; if (s.biais) dims.biais = BIAS_LABEL[s.biais] ?? s.biais; if (s.of) dims.of = ORDERFLOW_LABEL[s.of] ?? s.of; if (s.note) dims.note = s.note; if (s.emotion) dims.emotion = s.emotion
    return { s, open, close, jour: o.date, jourFin: localParts(new Date(close)).date, minute: o.hour * 60 + new Date(open).getUTCMinutes(), dims, v, estime: !aR && v != null, net: s.net }
  }).sort((a, b) => a.open - b.open || a.close - b.close)
  let doublons = 0; for (let i = 1; i < l.length; i++) for (let k = i - 1; k >= 0 && l[i].open - l[k].open < 2 * MIN; k--) if (l[k].s.compte !== l[i].s.compte && l[k].s.symbol === l[i].s.symbol && l[k].s.side === l[i].s.side) { doublons++; break }
  return { l, fin: l.map((_, i) => i).sort((a, b) => l[a].close - l[b].close || a - b), estimes: l.filter((x) => x.estime).length, sansValeur: l.filter((x) => x.v == null).length, doublons }
}

/** Valeurs présentes dans chaque dimension, avec leur nombre de trades. */
export function valeurs(P: Lot): { dim: Dim; vals: { v: string; n: number }[] }[] {
  const ordre: Partial<Record<Dim, readonly string[]>> = { jour: WEEKDAYS, session: SESSIONS }
  return (Object.keys(DIMS) as Dim[]).map((dim) => {
    const m = new Map<string, number>(); for (const x of P.l) { const v = x.dims[dim]; if (v) m.set(v, (m.get(v) ?? 0) + 1) }
    const o = ordre[dim]; return { dim, vals: [...m].map(([v, n]) => ({ v, n })).sort((a, b) => (o ? o.indexOf(a.v) - o.indexOf(b.v) : b.n - a.n)) }
  }).filter((d) => d.vals.length > 1)
}

export type Raison = "pertes" | "maxJour" | "perteJour" | "gainJour" | "pause" | "heures" | "unSeul" | "exclus"
export const RAISON: Record<Raison, string> = { pertes: "Trop de pertes d'affilée", maxJour: "Maximum de trades atteint", perteJour: "Perte du jour atteinte", gainJour: "Gain du jour atteint", pause: "Pause après une perte", heures: "Hors de tes heures", unSeul: "Un trade était déjà ouvert", exclus: "Type de trade enlevé" }
const dansHeures = (m: number, h: { de: number; a: number }) => (h.de <= h.a ? m >= h.de && m < h.a : m >= h.de || m < h.a)
/** Une règle qui dépend des résultats précédents doit être rejouée à chaque mélange ; les autres donnent toujours le même tri. */
const depend = (R: Regles) => !!(R.pertes || R.perteJour || R.gainJour || R.pause || R.moitie)
/** Plafond de perte : sans objet sur un R estimé, où 1 R est une moyenne et non un stop. */
const coupeA = (x: Ligne, R: Regles) => (R.coupe && !x.estime && x.v! < -1.1 ? -1 : x.v!)

/**
 * Rejoue les règles. `f` : part du risque gardée par trade (0 = évité, 0,5 = risque divisé par deux, 1 = pris).
 * `perm` : le trade i reçoit le résultat du trade perm[i] (sert à mesurer le hasard).
 */
export function rejoue(P: Lot, R: Regles, perm?: Int32Array): { f: Float64Array; raison: (Raison | null)[] } {
  const n = P.l.length, f = new Float64Array(n), raison: (Raison | null)[] = new Array(n).fill(null), attente: number[] = []
  const exclus = R.exclus ? (Object.entries(R.exclus) as [Dim, string[]][]).filter(([, v]) => v.length) : []
  let jour = "", suite = 0, somme = 0, jourPris = "", pris = 0, serie = 0, derniere = -Infinity
  for (let i = 0; i < n; i++) {
    const x = P.l[i]
    // Ce qui s'est fermé avant cette ouverture, dans l'ordre de clôture
    while (attente.length && P.l[attente[0]].close <= x.open) {
      const k = attente.shift()!, y = P.l[k], z = P.l[perm ? perm[k] : k], v = z.v == null ? 0 : coupeA(z, R)
      if (y.jourFin !== jour) { jour = y.jourFin; suite = 0; somme = 0 }
      somme += v * f[k]; if (v < -0.1) { suite++; serie++; derniere = y.close } else if (v > 0.1) { suite = 0; serie = 0 }
    }
    const m = jour === x.jour; if (jourPris !== x.jour) { jourPris = x.jour; pris = 0 }
    const r: Raison | null =
      exclus.some(([d, v]) => x.dims[d] != null && v.includes(x.dims[d]!)) ? "exclus"
      : R.heures && !dansHeures(x.minute, R.heures) ? "heures"
      : R.pertes && m && suite >= R.pertes ? "pertes"
      : R.perteJour && m && somme <= -R.perteJour + 1e-9 ? "perteJour"
      : R.gainJour && m && somme >= R.gainJour - 1e-9 ? "gainJour"
      : R.maxJour && pris >= R.maxJour ? "maxJour"
      : R.pause && x.open - derniere < R.pause * MIN ? "pause"
      : R.unSeul && attente.length ? "unSeul" : null
    if (r) { raison[i] = r; continue }
    f[i] = R.moitie && serie >= 2 ? 0.5 : 1; pris++
    let k = attente.length; attente.push(i); while (k > 0 && P.l[attente[k - 1]].close > x.close) { attente[k] = attente[k - 1]; k-- } attente[k] = i
  }
  return { f, raison }
}

export type Bilan = { n: number; total: number; moyenne: number | null; reussite: number | null; creux: number; pireJour: number; net: number; courbe: number[] }
/** Résultats dans l'ordre de clôture, où un trade évité compte zéro. */
export function bilan(P: Lot, f?: Float64Array, R: Regles = {}): Bilan {
  let n = 0, g = 0, eq = 0, haut = 0, creux = 0, net = 0, d = "", j = 0, pire = 0; const courbe = [0]
  for (const i of P.fin) {
    const x = P.l[i], p = f ? f[i] : 1, c = x.v == null ? null : coupeA(x, R), v = (c ?? 0) * p
    if (x.jourFin !== d) { d = x.jourFin; j = 0 }
    if (p > 0 && c != null) { n++; if (c > 0) g++ } net += p * (x.v && c != null ? (x.net * c) / x.v : x.net)
    eq += v; j += v; pire = Math.min(pire, j); haut = Math.max(haut, eq); creux = Math.max(creux, haut - eq); courbe.push(eq)
  }
  return { n, total: eq, moyenne: n ? eq / n : null, reussite: n ? (g / n) * 100 : null, creux, pireJour: pire, net, courbe }
}

const melange = (n: number, r: () => number) => { const p = new Int32Array(n); for (let i = 0; i < n; i++) p[i] = i; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), x = p[i]; p[i] = p[j]; p[j] = x } return p }
/** Gain de la règle hors effet du plafond de perte (il gagne toujours, quel que soit l'ordre des résultats). */
const gainDe = (P: Lot, R: Regles, f: Float64Array, perm?: Int32Array) => { let s = 0; for (let i = 0; i < f.length; i++) if (f[i] !== 1) { const z = P.l[perm ? perm[i] : i]; if (z.v != null) s += (f[i] - 1) * coupeA(z, R) } return s }

export type Effet = {
  avant: Bilan; apres: Bilan; gain: number; f: Float64Array; raison: (Raison | null)[]
  evites: { n: number; total: number; moyenne: number | null }; reduits: number
  moities: [number, number]
  /** Part du gain due au seul plafond de perte. */
  plafond: number
  /** Part des mélanges au hasard qui font au moins aussi bien ; null si la règle ne trie rien. */
  hasard: number | null
  verdict: "vide" | "peu" | "net" | "piste" | "hasard" | "coute"
}
export const MIN_TRADES = 30, MIN_TOUCHES = 5
export function effet(P: Lot, R: Regles, tirages = 400, graine = 7): Effet {
  const { f, raison } = rejoue(P, R), avant = bilan(P), apres = bilan(P, f, R), n = f.length, gain = apres.total - avant.total
  let ne = 0, te = 0, nv = 0, reduits = 0; for (let i = 0; i < n; i++) { if (f[i] === 0) { ne++; const v = P.l[i].v; if (v != null) { te += v; nv++ } } else if (f[i] < 1) reduits++ }
  const c = apres.courbe, a = avant.courbe, mi = Math.floor(n / 2), g1 = n ? c[mi] - a[mi] : 0, tries = ne + reduits
  let hasard: number | null = null
  if (tries) { const g = gainDe(P, R, f), r = rng(graine), dep = depend(R); let ok = 0; for (let k = 0; k < tirages; k++) { const p = melange(n, r); if (gainDe(P, R, dep ? rejoue(P, R, p).f : f, p) >= g - 1e-9) ok++ } hasard = (ok + 1) / (tirages + 1) }
  const touches = tries || P.l.filter((x) => x.v != null && coupeA(x, R) !== x.v).length
  const verdict: Effet["verdict"] = !touches ? "vide" : n < MIN_TRADES || touches < MIN_TOUCHES ? "peu" : gain <= 0 ? "coute" : hasard == null ? "piste" : hasard <= 0.05 && g1 > 0 && gain - g1 > 0 ? "net" : hasard <= 0.2 ? "piste" : "hasard"
  return { avant, apres, gain, f, raison, evites: { n: ne, total: te, moyenne: nv ? te / nv : null }, reduits, moities: [g1, gain - g1], plafond: gain - gainDe(P, R, f), hasard, verdict }
}

// ─── Recherche automatique ───────────────────────────────────────────────────
const h = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`, nb = (x: number) => String(x).replace(".", ",")
/** Phrases courtes décrivant les règles actives. */
export function phrases(R: Regles): string[] {
  const o: string[] = []
  if (R.pertes) o.push(`Stop après ${R.pertes} perte${R.pertes > 1 ? "s" : ""} d'affilée`); if (R.maxJour) o.push(`${R.maxJour} trade${R.maxJour > 1 ? "s" : ""} maximum par jour`)
  if (R.perteJour) o.push(`Stop du jour à −${nb(R.perteJour)} R`); if (R.gainJour) o.push(`Stop du jour à +${nb(R.gainJour)} R`); if (R.pause) o.push(`Pause de ${R.pause} min après une perte`)
  if (R.heures) o.push(`Entrées de ${h(R.heures.de)} à ${h(R.heures.a)}`); if (R.unSeul) o.push("Un seul trade à la fois"); if (R.moitie) o.push("Risque divisé par 2 après 2 pertes d'affilée"); if (R.coupe) o.push("Perte plafonnée à 1 R")
  for (const [d, v] of Object.entries(R.exclus ?? {}) as [Dim, string[]][]) for (const x of v) o.push(`Sans « ${x} » (${DIMS[d].toLowerCase()})`)
  return o
}
export function candidats(P: Lot): Regles[] {
  const o: Regles[] = [...[1, 2, 3].map((pertes) => ({ pertes })), ...[1, 2, 3, 4, 5].map((maxJour) => ({ maxJour })), ...[1, 2, 3].map((perteJour) => ({ perteJour })), ...[1, 2, 3, 4].map((gainJour) => ({ gainJour })), ...[30, 60, 120].map((pause) => ({ pause })), { unSeul: true }, { moitie: true }]
  for (const d of valeurs(P)) for (const x of d.vals.slice(0, 12)) o.push({ exclus: { [d.dim]: [x.v] } })
  return o
}
export type Trouvaille = { regle: Regles; nom: string; touches: number; gain: number; creux: number; moities: [number, number]; hasard: number; verdict: "net" | "piste" | "hasard" }
/**
 * Essaie chaque règle seule. Le hasard est corrigé du nombre d'essais : à chaque mélange on garde le meilleur écart
 * parmi toutes les règles, et une règle n'est « nette » que si elle bat ces meilleurs écarts-là.
 * Générateur : rend la main entre deux paquets de calculs (avancement de 0 à 1).
 */
export function* cherche(P: Lot, tirages = 300, graine = 11): Generator<number, { essais: number; lignes: Trouvaille[] }> {
  const n = P.l.length, avant = bilan(P), mi = Math.floor(n / 2), vus = new Set<string>()
  const C = candidats(P).map((R) => { const { f } = rejoue(P, R); let z = 0; for (const x of f) if (x !== 1) z++; return { R, f, z, g: gainDe(P, R, f), dep: depend(R) } }).filter((c) => { const k = c.f.join(); if (c.z < MIN_TOUCHES || n - c.z < 10 || vus.has(k)) return false; vus.add(k); return true })
  if (n < MIN_TRADES || !C.length) return { essais: C.length, lignes: [] }
  const r = rng(graine), G = C.map(() => new Float64Array(tirages))
  for (let k = 0; k < tirages; k++) { const p = melange(n, r); C.forEach((c, i) => { G[i][k] = gainDe(P, c.R, c.dep ? rejoue(P, c.R, p).f : c.f, p) }); if (k % 10 === 9) yield (k + 1) / tirages }
  const S = G.map((g) => { let m = 0; for (const x of g) m += x / tirages; let s = 0; for (const x of g) s += (x - m) ** 2 / tirages; return { m, s: Math.sqrt(s) || 1e-9 } }), max = new Float64Array(tirages).fill(-Infinity)
  G.forEach((g, i) => { for (let k = 0; k < tirages; k++) max[k] = Math.max(max[k], (g[k] - S[i].m) / S[i].s) })
  const lignes = C.map((c, i): Trouvaille => {
    const z = (c.g - S[i].m) / S[i].s, b = bilan(P, c.f, c.R), g1 = b.courbe[mi] - avant.courbe[mi]; let ok = 0, seul = 0; for (let k = 0; k < tirages; k++) { if (max[k] >= z - 1e-9) ok++; if (G[i][k] >= c.g - 1e-9) seul++ }
    const hasard = (ok + 1) / (tirages + 1), p1 = (seul + 1) / (tirages + 1), deux = g1 > 0 && c.g - g1 > 0
    return { regle: c.R, nom: phrases(c.R)[0], touches: c.z, gain: c.g, creux: b.creux, moities: [g1, c.g - g1], hasard, verdict: hasard <= 0.1 && deux ? "net" : p1 <= 0.05 && deux ? "piste" : "hasard" }
  }).filter((x) => x.gain > 0).sort((a, b) => a.hasard - b.hasard || b.gain - a.gain)
  return { essais: C.length, lignes }
}
