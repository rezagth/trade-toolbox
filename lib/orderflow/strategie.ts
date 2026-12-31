/**
 * Cinq setups codés (CRT, continuation, SMT, sweep avec absorption, cassure). Chaque condition est remplie, en attente, ratée ou
 * inconnue : faute de données, le setup ne se valide pas. Rien ici n'est un ordre ; la preuve par les chiffres vient de `rejoue`.
 */
import { atr, wilson, type Barre, type Bougie } from "./calculs"
import { regroupeSeance } from "./barres"
import { pointsDeLiquidite, type Point } from "./niveaux"
import { crt, deplacement, fvgs, orderBlocks, place, smt, structure, zonesHautes, type Cote, type Crt, type Smt, type ZoneH, type ZoneS } from "./structure"
import type { Signal } from "./moteur"

export type Etat = "oui" | "attente" | "non" | "inconnu"
export type Condition = { nom: string; etat: Etat; txt: string; /** Nécessaire pour que le setup soit complet. */ req: boolean; /** Demande le flux en direct. */ flux?: boolean }
export type SetupId = "crt" | "suite" | "smt" | "sweep" | "cassure"
export const SETUPS: Record<SetupId, { nom: string; quoi: string }> = {
  crt: { nom: "CRT, retournement", quoi: "Une bougie H4 prend la liquidité de la précédente, revient dans son range, puis la structure M5 tourne." },
  suite: { nom: "CRT, continuation", quoi: "Tendance nette en H4 et D1, repli sur un FVG H4, D, W ou M, et reprise dans le sens du mouvement." },
  smt: { nom: "SMT, retournement", quoi: "Deux marchés liés se contredisent sur un extrême, puis la structure M5 tourne." },
  sweep: { nom: "Sweep et absorption", quoi: "Un niveau évident est pris, les ordres agressifs sont encaissés et le prix revient." },
  cassure: { nom: "Cassure", quoi: "Compression, sortie avec du volume, le prix s'installe dehors puis reteste le bord." },
}
export type Setup = { id: SetupId; cote: Cote; cle: string; t: number; etat: "complet" | "en cours" | "sans flux" | "rate"; conditions: Condition[]; fait: number; zone: ZoneS | null; stop: number | null; objectif: { nom: string; p: number } | null; manque: string | null }
export type Flux5 = { signaux: Signal[]; minutes: Barre[]; pression: number | null }
export type Ctx = { t: number; b5: Bougie[]; h1: Bougie[]; h4: Bougie[]; d1: Bougie[]; /** Bougies du jour sur deux ans : zones D, W et M. */ j?: Bougie[]; autre: { nom: string; b5: Bougie[]; inverse: boolean } | null; flux: Flux5 | null; fmt?: (p: number) => string; /** Pourquoi le flux ne compte pas en ce moment. */ sansFlux?: string }
export type Biais = { cote: Cote | 0; d1: Cote | 0; h4: Cote | 0; place: number | null; txt: string }
export type Etude = { biais: Biais; crt: Crt[]; smt: Smt | null; points: Point[]; zones: ZoneS[]; zonesHT: ZoneH[]; cassures: ReturnType<typeof structure>["ev"]; atr: number; setups: Setup[] }

const M = 60_000
const sens = (c: Cote | 0) => (c > 0 ? "haussier" : c < 0 ? "baissier" : "neutre")
export function biais(h4: Bougie[], d1: Bougie[], P: number): Biais {
  const a = structure(d1.slice(-60), 1).tendance, b = structure(h4.slice(-90), 2).tendance, l = d1.slice(-20), q = l.length > 5 ? place(P, Math.min(...l.map((x) => x.l)), Math.max(...l.map((x) => x.h))) : null, cote = (a === b ? a : a === 0 ? b : b === 0 ? a : 0) as Cote | 0
  return { cote, d1: a, h4: b, place: q, txt: d1.length < 10 ? "historique trop court" : a && b && a !== b ? `partagé : D1 ${sens(a)}, H4 ${sens(b)}` : `${sens(cote)} (D1 ${sens(a)}, H4 ${sens(b)})` }
}

export function etudie(x: Ctx): Etude | null {
  const { b5, t } = x, fin = b5[b5.length - 1]; if (!fin || b5.length < 120) return null
  const P = fin.c, f = x.fmt ?? ((p: number) => String(+p.toFixed(5))), a5 = atr(b5, 60), B = biais(x.h4, x.d1, P), pts = pointsDeLiquidite(b5.slice(-1200), t)
  const r5 = b5.slice(-320), s5 = structure(r5, 2), z5 = [...fvgs(r5, a5 * 0.15), ...orderBlocks(r5, s5.ev)], h4 = x.h4.slice(-90), sH = structure(h4, 2), zH = zonesHautes(x.h4, x.j?.length ? x.j : x.d1, b5, t)
  const C = [crt(b5, 4, t)].filter((c): c is Crt => !!c), S = x.autre ? smt(b5, x.autre.b5, x.autre.nom, x.autre.inverse) : null, setups: Setup[] = []
  const sansFlux = x.sansFlux ?? "pas de flux en direct"
  const c = (nom: string, etat: Etat, txt: string, req = true, flux = false): Condition => ({ nom, etat, txt, req, ...(flux ? { flux: true } : {}) })
  const contexte = (cote: Cote) => c("Contexte D1 et H4", B.cote === cote ? "oui" : B.cote === 0 ? "attente" : "non", B.txt, false)
  /** Cassure de structure M5 dans le bon sens depuis l'événement, et zone laissée par ce mouvement. */
  const retourne = (cote: Cote, depuis: number) => {
    const e = s5.ev.find((y) => y.s === cote && y.t >= depuis), Z = e ? z5.filter((z) => z.s === cote && z.genre !== "Breaker" && z.etat !== "morte" && z.t >= depuis - 15 * M && z.t <= e.t + 10 * M).sort((p, q) => (cote > 0 ? q.haut - p.haut : p.bas - q.bas))[0] ?? null : null
    const bord = Z ? (cote > 0 ? Z.haut : Z.bas) : null, revenu = Z && e ? r5.some((b) => b.t > Math.max(Z.t, e.t) && (cote > 0 ? b.l <= bord! + a5 * 0.1 : b.h >= bord! - a5 * 0.1)) : false
    return { e, Z, bord, revenu }
  }
  const cMss = (r: ReturnType<typeof retourne>) => c("Structure M5 (MSS)", r.e ? "oui" : "attente", r.e ? `${r.e.type} : ${f(r.e.p)} cassé` : "pas encore de cassure M5 dans ce sens")
  const cRetour = (r: ReturnType<typeof retourne>) => c("Retour sur FVG ou OB", !r.e ? "attente" : !r.Z ? "non" : r.revenu ? "oui" : "attente", !r.e ? "après la cassure" : !r.Z ? "le mouvement n'a laissé aucune zone propre" : `${r.Z.genre} M5 de ${f(r.Z.bas)} à ${f(r.Z.haut)}${r.revenu ? "" : ", pas encore retesté"}`)
  const reac = (cote: Cote, depuis: number, types: string[]) => x.flux?.signaux.filter((s) => s.cote === cote && s.t >= depuis - 5 * M && s.t <= t && types.includes(s.type)).at(-1)
  const cAbs = (cote: Cote, depuis: number) => { const s = reac(cote, depuis, ["absorption", "iceberg", "divergence"]); return c("Absorption ou divergence Delta", !x.flux ? "inconnu" : s ? "oui" : "attente", !x.flux ? sansFlux : s ? s.txt : "rien de net pour l'instant", true, true) }
  const cDelta = (cote: Cote) => { const m = x.flux?.minutes.slice(-3) ?? [], v = m.reduce((p, b) => p + b.v, 0), d = m.reduce((p, b) => p + b.d, 0), r = v ? d / v : 0; return c("Delta du bon côté", !x.flux || !v ? "inconnu" : r * cote > 0.08 ? "oui" : r * cote < -0.15 ? "non" : "attente", !x.flux || !v ? sansFlux : `${r >= 0 ? "+" : "−"}${Math.round(Math.abs(r) * 100)} % du volume sur 3 minutes`, true, true) }
  const cible = (cote: Cote, plus?: { nom: string; p: number }) => { const l = pts.filter((p) => p.etat === "intact" && (p.p - P) * cote > a5).map((p) => ({ nom: p.nom, p: p.p })); if (plus && (plus.p - P) * cote > 0) l.push(plus); return l.sort((p, q) => (p.p - q.p) * cote)[0] ?? null }
  const pose = (id: SetupId, cote: Cote, t0: number, conditions: Condition[], stop: number | null, zone: ZoneS | null, obj: Setup["objectif"]) => {
    // Trop tard : le prix est déjà parti à plus d'une fois et demie le risque de la zone d'entrée
    if (zone && stop != null) { const e = cote > 0 ? zone.haut : zone.bas, R = Math.abs(e - stop); if (R > 0 && (P - e) * cote > R * 1.5) conditions.push(c("Pas trop tard", "non", "le prix est déjà loin de la zone d'entrée")) }
    if (stop != null && (P - stop) * cote <= 0) conditions.push(c("Invalidation", "non", `${f(stop)} dépassé`))
    const q = conditions.filter((y) => y.req), rate = q.some((y) => y.etat === "non"), reste = q.filter((y) => y.etat !== "oui"), inconnu = reste.length > 0 && reste.every((y) => y.etat === "inconnu")
    setups.push({ id, cote, cle: `${id}:${cote}:${t0}`, t: t0, etat: rate ? "rate" : !reste.length ? "complet" : inconnu ? "sans flux" : "en cours", conditions, fait: q.filter((y) => y.etat === "oui").length / q.length, zone, stop, objectif: obj, manque: rate ? q.find((y) => y.etat === "non")!.nom : reste[0]?.nom ?? null })
  }

  // 1. CRT, retournement
  for (const k of C) { const r = retourne(k.cote, k.tSweep); pose("crt", k.cote, k.tSweep, [contexte(k.cote), c(`Range H${k.T} et sweep`, "oui", `${k.cote > 0 ? "bas" : "haut"} H${k.T} (${f(k.cote > 0 ? k.ref.l : k.ref.h)}) dépassé jusqu'à ${f(k.ext)}`), c("Réintégration", k.reintegre ? "oui" : "attente", k.reintegre ? (k.close ? "clôture revenue dans le range" : "prix revenu dans le range, bougie encore ouverte") : "le prix est encore hors du range"), cMss(r), cRetour(r), cAbs(k.cote, k.tSweep)], k.ext - k.cote * a5 * 0.25, r.Z, { nom: `Autre bord du range H${k.T}`, p: k.objectif }) }

  // 2. Continuation
  if (B.cote) {
    const cote = B.cote, e = sH.ev.filter((y) => y.s === cote).at(-1), d2 = h4.slice(-2), exp = !!e && t - e.t < 5 * 86_400_000 || (d2.length === 2 && (cote > 0 ? d2[1].c > d2[0].h : d2[1].c < d2[0].l))
    const l = h4.slice(-30), lo = Math.min(...l.map((b) => b.l)), hi = Math.max(...l.map((b) => b.h)), q = place(P, lo, hi), rep = cote > 0 ? q < 0.62 : q > 0.38, j = r5.slice(-36), z = zH.filter((y) => y.s === cote && j.some((b) => b.t >= y.des && b.l <= y.haut && b.h >= y.bas)).at(-1) ?? null
    const tz = z ? j.find((b) => b.t >= z.des && b.l <= z.haut && b.h >= z.bas)!.t : null, apres = tz ? r5.filter((b) => b.t >= tz) : [], ext = apres.length ? (cote > 0 ? Math.min(...apres.map((b) => b.l)) : Math.max(...apres.map((b) => b.h))) : null
    const dep = tz != null && (s5.ev.some((y) => y.s === cote && y.t >= tz) || apres.some((b) => deplacement(b, a5) === cote))
    pose("suite", cote, tz ?? e?.t ?? fin.t, [c("Contexte D1 et H4", "oui", B.txt), c("Expansion", exp ? "oui" : "attente", exp ? "cassure récente dans le sens du mouvement" : "pas de poussée récente"), c("Repli", rep ? "oui" : "attente", `prix à ${Math.round(q * 100)} % du mouvement H4`), c("Zone H4 ou plus", z ? "oui" : "attente", z ? `${z.genre} ${z.tf} de ${f(z.bas)} à ${f(z.haut)}` : "aucun FVG H4, D, W ou M touché depuis trois heures"), c("Reprise M5", dep ? "oui" : "attente", dep ? "bougie de déplacement ou cassure M5" : "le prix ne repart pas encore"), cDelta(cote)], ext != null ? ext - cote * a5 * 0.25 : null, null, cible(cote))
  }

  // 3. SMT
  if (S) {
    const r = retourne(S.cote, S.t), pr = pts.find((p) => p.tPris != null && t - p.tPris < 3 * 3_600_000 && (p.type === "bas" ? 1 : -1) === S.cote), h = zH.find((z) => z.s === S.cote && S.p <= z.haut + a5 * 0.3 && S.p >= z.bas - a5 * 0.3)
    pose("smt", S.cote, S.t, [contexte(S.cote), c(`Divergence avec ${S.avec}`, "oui", S.meneur === "ce marché" ? `nouvel extrême ici, pas sur ${S.avec}` : `nouvel extrême sur ${S.avec}, pas ici`), c("Sweep de liquidité", pr || S.meneur === "ce marché" ? "oui" : "attente", pr ? `${pr.nom} pris` : S.meneur === "ce marché" ? "extrême précédent dépassé" : "aucun niveau pris de ce côté"), c("Zone H4 ou plus", h ? "oui" : "attente", h ? `${h.genre} ${h.tf} au même prix` : "pas de FVG H4, D, W ou M au même prix", false), cMss(r), cRetour(r), cDelta(S.cote)], S.p - S.cote * a5 * 0.25, r.Z, cible(S.cote))
  }

  // 4. Sweep et absorption
  const pris = pts.filter((p) => p.tPris != null && t - p.tPris < 60 * M && p.force >= 2).sort((p, q) => q.tPris! - p.tPris!)[0]
  if (pris) {
    const cote: Cote = pris.type === "haut" ? -1 : 1, e = s5.ev.find((y) => y.s === cote && y.t >= pris.tPris!), ab = reac(cote, pris.tPris!, ["absorption", "iceberg"]), ag = reac(-cote as Cote, pris.tPris!, ["gros", "balayage", "empile"]), rent = pris.etat === "pris"
    pose("sweep", cote, pris.tPris!, [contexte(cote), c("Niveau pris", "oui", `${pris.nom} (${f(pris.p)})`), c("Ordres agressifs", !x.flux ? "inconnu" : ag || ab ? "oui" : "attente", !x.flux ? sansFlux : (ag ?? ab)?.txt ?? "pas d'agressivité marquée", false, true), c("Absorption", !x.flux ? "inconnu" : ab ? "oui" : "attente", !x.flux ? sansFlux : ab ? ab.txt : "le prix ne montre pas encore qu'il est retenu", true, true), c("Réintégration", rent ? "oui" : pris.etat === "accepte" ? "non" : "attente", rent ? "prix revenu de l'autre côté du niveau" : "prix encore au-delà du niveau"), c("Structure M5", e ? "oui" : "attente", e ? `${f(e.p)} cassé` : "pas encore de cassure M5")], (pris.ext ?? pris.p) - cote * a5 * 0.25, null, cible(cote))
  }

  // 5. Cassure d'une compression
  const N = 24, aL = atr(b5.slice(-300), 200)
  for (let k = Math.max(N, r5.length - 14); k < r5.length; k++) {
    const box = r5.slice(k - N, k), hi = Math.max(...box.map((b) => b.h)), lo = Math.min(...box.map((b) => b.l)), b = r5[k]; if (hi - lo > aL * 4.5 || (b.c <= hi && b.c >= lo)) continue
    const cote: Cote = b.c > hi ? 1 : -1, bord = cote > 0 ? hi : lo, v = box.reduce((p, y) => p + y.v, 0) / N, ap = r5.slice(k + 1), acc = ap.length > 0 && (ap[0].c - bord) * cote > 0, rt = ap.slice(1).find((y) => (cote > 0 ? y.l <= bord + a5 * 0.35 : y.h >= bord - a5 * 0.35)), tient = !!rt && (P - bord) * cote > 0, rentre = (P - bord) * cote < -a5 * 0.5
    const em = reac(cote, b.t, ["empile"])
    pose("cassure", cote, b.t, [contexte(cote), c("Compression", "oui", `deux heures entre ${f(lo)} et ${f(hi)}`), c("Volume en hausse", v > 0 ? (b.v > v * 1.5 ? "oui" : "non") : "inconnu", v > 0 ? `${(b.v / v).toFixed(1).replace(".", ",")} fois la normale` : "volume inconnu"), c("Acceptation", rentre ? "non" : acc ? "oui" : "attente", rentre ? "le prix est rentré dans le range" : acc ? "deuxième clôture dehors" : "attendre une deuxième clôture dehors"), c("Retest", tient ? "oui" : "attente", tient ? "le bord a tenu" : "le bord n'a pas été retesté"), c("Déséquilibres empilés", !x.flux ? "inconnu" : em ? "oui" : "attente", !x.flux ? sansFlux : em ? em.txt : "pas encore vus", false, true), cDelta(cote)], bord - cote * a5 * 1.2, { genre: "OB", t: b.t, bas: cote > 0 ? bord : bord - a5 * 0.35, haut: cote > 0 ? bord + a5 * 0.35 : bord, s: cote, etat: "intacte" }, cible(cote)); break
  }
  const ordre = { complet: 0, "sans flux": 1, "en cours": 2, rate: 3 }
  // Un seul setup par type et par sens : le plus avancé
  const vus = new Set<string>(), tries = setups.sort((p, q) => ordre[p.etat] - ordre[q.etat] || q.fait - p.fait).filter((s) => { const k = s.id + s.cote; if (vus.has(k)) return false; vus.add(k); return true })
  return { biais: B, crt: C, smt: S, points: pts, zones: z5, zonesHT: zH, cassures: s5.ev, atr: a5, setups: tries }
}

// ─── Mesure ─────────────────────────────────────────────────────────────────
export type Essai = { cle: string; m: string; id: SetupId; cote: Cote; t: number; prix: number; stop: number; rr: number; r?: number; tFin?: number }
export const HORIZON = 24 * 3_600_000
/** Stop ou objectif touché en premier ; les deux dans la même bougie : perdu. Au bout de 24 heures : résultat du moment. */
export function issue(e: Pick<Essai, "t" | "cote" | "prix" | "stop" | "rr">, bs: Bougie[], de = 0): { r: number; t: number } | null {
  const R = Math.abs(e.prix - e.stop), O = e.prix + e.cote * R * e.rr; if (!(R > 0)) return null
  for (let i = de; i < bs.length; i++) { const b = bs[i]; if (b.t < e.t) continue; if (b.t > e.t + HORIZON) return { r: ((b.o - e.prix) * e.cote) / R, t: b.t }; if (e.cote > 0 ? b.l <= e.stop : b.h >= e.stop) return { r: -1, t: b.t }; if (e.cote > 0 ? b.h >= O : b.l <= O) return { r: e.rr, t: b.t } }
  return null
}
export type Bilan = { id: SetupId | "tous"; n: number; gagne: number; moy: number; total: number; bas: number; haut: number; creux: number; avis: "court" | "utile" | "perdant" | "hasard" }
/** Moyenne en R, frais retirés, avec sa marge d'erreur : sous 30 cas, on ne conclut pas. */
export function bilan(id: Bilan["id"], r: number[]): Bilan {
  const n = r.length, moy = n ? r.reduce((a, b) => a + b, 0) / n : 0, et = n > 1 ? Math.sqrt(r.reduce((a, b) => a + (b - moy) ** 2, 0) / (n - 1)) : 0, e = n ? (1.96 * et) / Math.sqrt(n) : 0; let c = 0, h = 0, creux = 0; for (const x of r) { c += x; h = Math.max(h, c); creux = Math.max(creux, h - c) }
  return { id, n, gagne: r.filter((x) => x > 0).length, moy, total: c, bas: moy - e, haut: moy + e, creux, avis: n < 30 ? "court" : moy - e > 0 ? "utile" : moy + e < 0 ? "perdant" : "hasard" }
}
export { wilson }

/**
 * Rejoue les setups sur l'historique M5, bougie par bougie, sans jamais montrer la suite. Les conditions de flux sont ignorées :
 * aucun historique gratuit de carnet n'existe. Entrée à l'ouverture suivante, frais du marché retirés.
 */
export async function rejoue(b5: Bougie[], autre: Ctx["autre"], o: { rr: number; cout: number; avance?: (p: number) => void; arret?: () => boolean }): Promise<Essai[]> {
  const H1 = regroupeSeance(b5, 3600), H4 = regroupeSeance(b5, 14400), D1 = regroupeSeance(b5, 86400), out: Essai[] = [], vus = new Set<string>(), occupe = new Map<SetupId, number>(); let i1 = 0, i4 = 0, id = 0, ia = 0, pause = Date.now()
  for (let i = 900; i < b5.length - 1; i++) {
    const t = b5[i].t + 5 * M
    while (i1 < H1.length && H1[i1].t + 3_600_000 <= t) i1++; while (i4 < H4.length && H4[i4].t + 4 * 3_600_000 <= t) i4++; while (id < D1.length && D1[id].t + 86_400_000 <= t) id++; if (autre) while (ia < autre.b5.length && autre.b5[ia].t < t) ia++
    const e = etudie({ t, b5: b5.slice(i - 899, i + 1), h1: H1.slice(Math.max(0, i1 - 160), i1), h4: H4.slice(Math.max(0, i4 - 90), i4), d1: D1.slice(Math.max(0, id - 60), id), autre: autre ? { ...autre, b5: autre.b5.slice(Math.max(0, ia - 80), ia) } : null, flux: null })
    for (const s of e?.setups ?? []) {
      if (s.stop == null || vus.has(s.cle) || s.conditions.some((q) => q.req && !q.flux && q.etat !== "oui")) continue; vus.add(s.cle)
      // Un seul trade à la fois par setup : des trades superposés gonfleraient le nombre de cas
      if (t < (occupe.get(s.id) ?? 0)) continue
      const prix = b5[i + 1].o, R = Math.abs(prix - s.stop); if ((prix - s.stop) * s.cote <= 0 || R < o.cout * 2) continue
      const x: Essai = { cle: s.cle, m: "", id: s.id, cote: s.cote, t: b5[i + 1].t, prix, stop: s.stop, rr: o.rr }, z = issue(x, b5, i + 1); if (z) { x.r = z.r - o.cout / R; x.tFin = z.t; occupe.set(s.id, z.t); out.push(x) }
    }
    if (Date.now() - pause > 14) { o.avance?.((i - 900) / (b5.length - 900)); await new Promise((ok) => setTimeout(ok, 0)); if (o.arret?.()) return out; pause = Date.now() }
  }
  return out
}
