/**
 * Lecture guidée : contexte, lieu, réaction, confirmation, invalidation. Elle range les faits mesurés du côté acheteur
 * ou vendeur ; elle ne donne ni entrée ni objectif, et rien ici n'a été validé par un backtest (voir « Preuves »).
 */
import { court, debutSeance, quantile, volumes, vwap, wilson, zoneDeValeur, type Barre, type Bougie } from "./calculs"
import { caseDe } from "./barres"
import { regime, type Gamma } from "./gamma"
import { fmtQ, SIGNAUX, type Moteur, type Signal, type Trade, type TypeSignal } from "./moteur"

export type Fait = { c: 1 | -1 | 0; txt: string }
export type Etape = { nom: string; quoi: string; ok: boolean; faits: Fait[] }
export type Cible = { nom: string; p: number; genre: "liquidite" | "gamma" | "volume" }
export type Lecture = { etat: "attendre" | "surveiller" | "reaction" | "confirmation"; phrase: string; cote: 1 | -1 | 0; etapes: Etape[]; invalidation: { p: number; txt: string } | null; dessus: Cible[]; dessous: Cible[]; lieu: Cible | null }

/** Zone de valeur du CME du jour et de la veille, déjà ramenée au prix du marché suivi. */
export type VolumeCme = { poc: number; bas: number; haut: number; pocV: number | null; basV: number | null; hautV: number | null }

export function cibles(m: Moteur, g: Gamma | null, cme: VolumeCme | null): Cible[] {
  const l: Cible[] = m.points.filter((p) => p.etat !== "accepte").map((p) => ({ nom: p.nom + (p.etat === "pris" ? " (déjà pris)" : ""), p: p.p, genre: "liquidite" }))
  if (g) for (const [nom, p] of [["Mur de calls", g.murHaut], ["Mur de puts", g.murBas], ["Bascule gamma", g.bascule]] as const) if (p) l.push({ nom, p, genre: "gamma" })
  if (cme) for (const [nom, p] of [["POC CME", cme.poc], ["Haut de valeur CME", cme.haut], ["Bas de valeur CME", cme.bas], ["POC CME veille", cme.pocV]] as const) if (p) l.push({ nom, p, genre: "volume" })
  return l.sort((a, b) => a.p - b.p)
}

export function lit(m: Moteur, g: Gamma | null, cme: VolumeCme | null, t: number, fmt: (p: number) => string): Lecture | null {
  const P = m.prix; if (P == null) return null
  const u = m.unite(), bs = m.bougies(60), S = debutSeance(t), jour = bs.filter((b) => b.t >= S), h0 = caseDe(t, 4 * 3_600_000), av = caseDe(h0 - 1, 4 * 3_600_000)
  const C = cibles(m, g, cme), dessus = C.filter((c) => c.p > P).slice(0, 4), dessous = C.filter((c) => c.p <= P).reverse().slice(0, 4)
  const pres = [...C].sort((a, b) => Math.abs(a.p - P) - Math.abs(b.p - P))[0], recents = m.signaux.filter((s) => !s.faible && s.t > t - 15 * 60_000 && s.t <= t)

  // 1. Contexte
  const ctx: Fait[] = [], reg = g ? regime(g, P) : null
  if (g && reg) ctx.push({ c: 0, txt: reg === "freine" ? `Gamma positif : les teneurs de marché freinent, les excès reviennent plus souvent vers le milieu` : `Gamma négatif : les mouvements s'amplifient, ne pas contrer une vraie impulsion` })
  const vw = vwap(jour); if (vw) ctx.push({ c: P > vw.v ? 1 : -1, txt: `Prix ${P > vw.v ? "au-dessus" : "en dessous"} du prix moyen du jour (${fmt(vw.v)})` })
  if (cme) ctx.push(P > cme.haut ? { c: 1, txt: "Au-dessus de la zone de valeur du CME : le marché cherche plus haut" } : P < cme.bas ? { c: -1, txt: "Sous la zone de valeur du CME : le marché cherche plus bas" } : { c: 0, txt: "Dans la zone de valeur du CME : équilibre, le milieu ne donne rien" })
  const ph = bs.filter((b) => b.t >= av && b.t < h0), ch = bs.filter((b) => b.t >= h0)
  if (ph.length > 5 && ch.length) {
    const hh = Math.max(...ph.map((b) => b.h)), hl = Math.min(...ph.map((b) => b.l)), ah = Math.max(...ch.map((b) => b.h)), al = Math.min(...ch.map((b) => b.l))
    if (ah > hh && P < hh && P > hl) ctx.push({ c: -1, txt: `CRT H4 : haut précédent (${fmt(hh)}) dépassé, prix revenu dans la bougie` })
    else if (al < hl && P > hl && P < hh) ctx.push({ c: 1, txt: `CRT H4 : bas précédent (${fmt(hl)}) dépassé, prix revenu dans la bougie` })
    else ctx.push({ c: 0, txt: `Bougie H4 précédente : ${fmt(hl)} à ${fmt(hh)}` })
  }
  // 2. Lieu
  const lieu = pres && Math.abs(pres.p - P) <= u * 2.5 ? pres : null, touche = recents.filter((s) => s.type === "prise").at(-1), aLieu = !!lieu || !!touche
  const fl: Fait[] = lieu ? [{ c: 0, txt: `Prix sur un niveau : ${lieu.nom} (${fmt(lieu.p)})` }] : []
  if (touche) fl.push({ c: touche.cote, txt: `${touche.txt} (${fmt(touche.p)})` })
  if (!fl.length) fl.push({ c: 0, txt: pres ? `Entre deux niveaux. Le plus proche : ${pres.nom} (${fmt(pres.p)})` : "Pas encore de niveau connu" })
  // 3. Réaction
  const reac = recents.filter((s) => ["absorption", "iceberg", "epuisement", "divergence", "prise"].includes(s.type) && !(s.ext != null && (P - s.ext) * s.cote < -u * 0.5))
  const fr: Fait[] = reac.slice(-4).reverse().map((s) => ({ c: s.cote, txt: `${SIGNAUX[s.type].nom} à ${fmt(s.p)} : ${s.txt.charAt(0).toLowerCase()}${s.txt.slice(1)}` })); if (!fr.length) fr.push({ c: 0, txt: "Rien d'anormal dans les 15 dernières minutes" })
  // 4. Confirmation
  const f = m.serie(60).filter((b) => b.t > t - 6 * 60_000), d3 = f.slice(-3).reduce((a, b) => a + b.d, 0), v3 = f.slice(-3).reduce((a, b) => a + b.v, 0), fc: Fait[] = []
  if (v3 > 0) { const r = d3 / v3; fc.push({ c: Math.abs(r) < 0.12 ? 0 : r > 0 ? 1 : -1, txt: `Delta des 3 dernières minutes : ${d3 >= 0 ? "+" : ""}${court(d3)} $ (${Math.round(Math.abs(r) * 100)} % du volume)` }) }
  const em = recents.filter((s) => s.type === "empile" && s.t > t - 8 * 60_000).at(-1); if (em) fc.push({ c: em.cote, txt: `${em.txt.charAt(0).toUpperCase()}${em.txt.slice(1)} vers ${fmt(em.p)}` })
  const pr = m.pression(t); if (pr != null) fc.push({ c: Math.abs(pr) < 0.25 ? 0 : pr > 0 ? 1 : -1, txt: `Carnet proche : ${Math.round(50 + pr * 50)} % à l'achat` })
  const o = m.oi, o0 = o.find((x) => x.t > t - 10 * 60_000), o1 = o.at(-1), b0 = bs.findLast((b) => b.t <= t - 10 * 60_000)
  if (o0 && o1 && b0 && o1.t - o0.t > 4 * 60_000) { const dv = (o1.v / o0.v - 1) * 100, dp = P - b0.c; if (Math.abs(dv) > 0.15 && Math.abs(dp) > u) fc.push({ c: dv > 0 ? (dp > 0 ? 1 : -1) : 0, txt: dv > 0 ? `De nouvelles positions ${dp > 0 ? "acheteuses" : "vendeuses"} s'ouvrent (contrats ouverts +${dv.toFixed(1)} %)` : `Mouvement fait par des fermetures de positions (contrats ouverts ${dv.toFixed(1)} %)` }) }

  const cotes = reac.map((s) => s.cote), som = cotes.reduce((a: number, b) => a + b, 0), cote = (cotes.length && Math.abs(som) / cotes.length >= 0.6 ? Math.sign(som) : 0) as 1 | -1 | 0, contre = cotes.length > 1 && cote === 0, conf = cote !== 0 && fc.filter((x) => x.c === cote).length >= 2 && !fc.some((x) => x.c === -cote && x.txt.startsWith("Delta"))
  const etat = aLieu && cote && conf ? "confirmation" : aLieu && cote ? "reaction" : aLieu ? "surveiller" : "attendre"
  const nomC = cote > 0 ? "acheteurs" : "vendeurs"
  const phrase = etat === "confirmation" ? `Les ${nomC} réagissent sur un niveau et le flux suit` : etat === "reaction" ? `Les ${nomC} réagissent sur un niveau, le flux ne confirme pas encore` : etat === "surveiller" ? (contre ? "Prix sur un niveau, mais les signaux se contredisent" : "Prix sur un niveau, aucune réaction nette pour l'instant") : "Prix entre deux niveaux : rien à lire ici"
  const exts = reac.filter((s) => s.cote === cote && s.ext != null).map((s) => s.ext!), inv = cote && exts.length ? (cote > 0 ? Math.min(...exts) : Math.max(...exts)) : null
  return {
    etat, phrase, cote, lieu, dessus, dessous,
    etapes: [
      { nom: "Contexte", quoi: "Le marché est-il calme ou nerveux, haut ou bas ?", ok: ctx.length > 0, faits: ctx },
      { nom: "Lieu", quoi: "Le prix est-il là où des ordres s'accumulent ?", ok: aLieu, faits: fl },
      { nom: "Réaction", quoi: "Quelqu'un défend-il ce prix ?", ok: aLieu && cote !== 0, faits: fr },
      { nom: "Confirmation", quoi: "Le flux part-il dans le sens de la réaction ?", ok: conf, faits: fc },
    ],
    invalidation: inv != null ? { p: inv, txt: `La lecture ${cote > 0 ? "acheteuse" : "vendeuse"} ne tient plus ${cote > 0 ? "sous" : "au-dessus de"} ${fmt(inv)}` } : null,
  }
}

// ─── Rayon X d'une bougie ou de plusieurs ────────────────────────────────────
export type RayonX = {
  v: number; d: number; ach: number; ven: number; n: number
  piegesA: number; piegesV: number; poc: number | null
  tailles: { nom: string; ach: number; ven: number }[]; oi: number | null
  acteurs: { id: string; achA: number; venA: number; achP: number; venP: number }[]; detail: boolean; verdict: string[]
}
export function rayonX(m: Moteur, b: Bougie & { f?: Barre }, fin: number): RayonX | null {
  const f = b.f; if (!f || !(f.v > 0)) return null
  const pas = m.m.pas, tr: Trade[] = m.tous.filter((x) => x.t >= b.t && x.t < fin), R = b.h - b.l, haut = b.h - R / 3, bas = b.l + R / 3
  let ach = 0, ven = 0, pA = 0, pV = 0
  for (const [i, c] of f.cel) { const p = i * pas; ven += c[0]; ach += c[1]; if (p >= haut && b.c < haut) pA += c[1]; if (p <= bas && b.c > bas) pV += c[0] }
  const z = zoneDeValeur(volumes(f.cel)), q = tr.map((x) => x.q), q1 = quantile(q, 0.75), q2 = quantile(q, 0.95)
  const cl = [{ nom: "Petits", ach: 0, ven: 0 }, { nom: "Moyens", ach: 0, ven: 0 }, { nom: "Gros", ach: 0, ven: 0 }]
  const ac = new Map<string, RayonX["acteurs"][number]>(), A = (id: string) => { let a = ac.get(id); if (!a) { a = { id, achA: 0, venA: 0, achP: 0, venP: 0 }; ac.set(id, a) } return a }
  for (const x of tr) {
    const k = cl[x.q > q2 ? 2 : x.q > q1 ? 1 : 0]; if (x.s > 0) k.ach += x.q; else k.ven += x.q
    if (x.ach && x.ven) { if (x.s > 0) { A(x.ach).achA += x.q; A(x.ven).venP += x.q } else { A(x.ven).venA += x.q; A(x.ach).achP += x.q } }
  }
  const o0 = m.oi.findLast((o) => o.t <= b.t + 6000), o1 = m.oi.findLast((o) => o.t <= fin), oi = o0 && o1 && o1.t > o0.t ? (o1.v / o0.v - 1) * 100 : null
  const T = ach + ven, d = ach - ven, monte = b.c > b.o, verdict: string[] = []
  if (Math.abs(d) > T * 0.12 && d > 0 !== monte && Math.abs(b.c - b.o) > R * 0.1) verdict.push(d > 0 ? `Les acheteurs ont mis ${fmtQ(d)} de plus que les vendeurs et la bougie baisse quand même : ils se font absorber.` : `Les vendeurs ont mis ${fmtQ(-d)} de plus que les acheteurs et la bougie monte quand même : ils se font absorber.`)
  if (pA > T * 0.18) verdict.push(`${fmtQ(pA)} achetés dans le haut de la bougie, qui clôture plus bas : acheteurs piégés, leurs stops sont en dessous.`)
  if (pV > T * 0.18) verdict.push(`${fmtQ(pV)} vendus dans le bas de la bougie, qui clôture plus haut : vendeurs piégés, leurs stops sont au-dessus.`)
  const G = cl[2], dg = G.ach - G.ven, dp = cl[0].ach - cl[0].ven; if (Math.abs(dg) > (G.ach + G.ven) * 0.2 && dg * dp < 0) verdict.push(dg > 0 ? "Les gros ordres achètent pendant que les petits vendent." : "Les gros ordres vendent pendant que les petits achètent.")
  if (oi != null && Math.abs(oi) > 0.1) verdict.push(oi > 0 ? `Contrats ouverts +${oi.toFixed(2)} % : de nouvelles positions entrent.` : `Contrats ouverts ${oi.toFixed(2)} % : des positions se ferment, le mouvement manque de fond.`)
  if (!verdict.length) verdict.push("Bougie équilibrée : personne n'a pris le dessus.")
  const tot = (a: RayonX["acteurs"][number]) => a.achA + a.venA + a.achP + a.venP
  return { v: T, d, ach, ven, n: f.n, piegesA: pA, piegesV: pV, poc: z ? z.poc * pas : null, tailles: cl, oi, acteurs: [...ac.values()].sort((a, b2) => tot(b2) - tot(a)).slice(0, 6), detail: tr.length > 0, verdict }
}

// ─── Preuves : ce que les signaux ont donné ──────────────────────────────────
export type Preuve = { type: TypeSignal; n: number; ok: number; moy: number; bas: number; haut: number; avis: "utile" | "inverse" | "hasard" | "court" }
export function preuves(l: Signal[], horizon: "r5" | "r15" | "r30"): Preuve[] {
  return (Object.keys(SIGNAUX) as TypeSignal[]).map((type) => {
    const r = l.filter((s) => s.type === type && s[horizon] != null).map((s) => s[horizon]!), ok = r.filter((x) => x > 0).length, [bas, haut] = wilson(ok, r.length)
    return { type, n: r.length, ok, moy: r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0, bas, haut, avis: r.length < 30 ? "court" : bas > 0.5 ? "utile" : haut < 0.5 ? "inverse" : "hasard" }
  })
}
