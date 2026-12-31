/**
 * Moteur d'un marché : reçoit les transactions et les carnets de toutes les places, les aligne sur la place de
 * référence, et en tire barres, delta, heatmap, signaux et acteurs. Aucune dépendance au navigateur : testable tel quel.
 */
import { ajoute, atr, Carnet, desequilibres, empiles, fusionne, idx, nouvelleBarre, quantile, regroupe, regroupeBougies, type Barre, type Bougie, type Cellule, type Niveaux, type Trade } from "./calculs"
import type { Marche } from "./marches"
import { caseDe, Decoupe, heikin, regroupeSeance, seance, tailleAuto, type Style } from "./barres"
import { pointsDeLiquidite, suit, type Point } from "./niveaux"

export const BASE = 15
export type TypeSignal = "absorption" | "iceberg" | "balayage" | "gros" | "prise" | "divergence" | "empile" | "epuisement" | "mur" | "piege" | "inacheve" | "carnet"
/** `mesure` : lu tel quel dans les données. Sinon c'est une déduction, qui peut être fausse. */
import { calme, ouvert } from "./fiabilite"

export const SIGNAUX: Record<TypeSignal, { nom: string; quoi: string; mesure?: boolean }> = {
  prise: { nom: "Prise de liquidité", quoi: "Le prix dépasse un niveau évident, prend les stops, puis revient de l'autre côté." },
  absorption: { nom: "Absorption", quoi: "Beaucoup d'ordres agressifs d'un côté, et pourtant le prix ne bouge plus : quelqu'un encaisse tout." },
  iceberg: { nom: "Iceberg", quoi: "Bien plus de volume traité à un prix que ce que le carnet montrait : un gros ordre se recharge en cachette." },
  divergence: { nom: "Divergence CVD", quoi: "Le prix fait un nouvel extrême, mais les ordres agressifs ne suivent plus.", mesure: true },
  empile: { nom: "Déséquilibres empilés", quoi: "Un côté domine l'autre d'au moins 3 contre 1 sur trois prix d'affilée.", mesure: true },
  epuisement: { nom: "Épuisement", quoi: "Nouvel extrême avec presque plus personne pour le pousser." },
  balayage: { nom: "Balayage", quoi: "Un seul ordre traverse plusieurs prix d'un coup.", mesure: true },
  gros: { nom: "Gros ordre", quoi: "Une transaction parmi les 0,2 % les plus grosses du moment.", mesure: true },
  mur: { nom: "Mur retiré", quoi: "Un gros ordre visible disparaît sans avoir été traité : il ne voulait pas être exécuté." },
  piege: { nom: "Traders piégés", quoi: "Gros volume agressif à un bout de la bougie, qui clôture à l'opposé : ces positions sont en perte et leurs stops sont proches." },
  inacheve: { nom: "Enchère inachevée", quoi: "Acheteurs et vendeurs se battaient encore à l'extrême de la bougie. Le prix revient souvent finir le travail à cet endroit.", mesure: true },
  carnet: { nom: "Carnet qui se vide", quoi: "Un côté du carnet proche perd d'un coup plus de la moitié de ses ordres sans qu'ils soient traités.", mesure: true },
}
export type Signal = {
  id: string; m: string; t: number; type: TypeSignal; cote: 1 | -1; p: number; force: number; txt: string
  /** Extrême à ne pas revoir pour que la lecture tienne. */
  ext?: number
  /** Unité de mesure du résultat : amplitude moyenne d'une minute au moment du signal. */
  u: number
  /** Né marché fermé ou trop calme : affiché en gris, ne compte pas. */
  faible?: boolean
  r5?: number; r15?: number; r30?: number
}
export type Zone = { t: number; bas: number; haut: number; s: 1 | -1; morte?: number }
export type Colonne = { t: number; base: number; v: Float32Array }
export type Acteur = { id: string; achA: number; venA: number; achP: number; venP: number; n: number; max: number; t: number; pos?: { taille: number; entree: number; liq: number | null; pnl: number; valeur: number; levier: number } | null; tPos?: number }
export type Source = {
  cle: string; place: string; nom: string; etat: "attente" | "direct" | "muet" | "erreur" | "absent"; dernier: number; vol24: number; n: number
  /** Le prix de cette place n'est pas à l'échelle du marché (ETF). */
  echelle?: boolean
  /** Cotée en USDT, qui s'écarte un peu du dollar : référence seulement si aucune autre place ne répond. */
  secours?: boolean
  k: number | null; msg?: string; carnet: Carnet; large?: { c: Carnet; pas: number }; /** Carnet proche à la seconde précédente, et ce qui a été traité depuis. */ avant?: { q: Map<number, number>; lo: number; hi: number; c: number; w: number }; ex?: Map<number, number>; prix: number | null; tPrix: number; actif: boolean
}
export const NH = 220
/** Façon de découper le graphique : durée, ou taille de barre avec un multiplicateur. */
export type Decoupage = { style: Style; T: number; k: number }
/** Ordres ajoutés, retirés sans être traités, et traités, à un prix, sur la dizaine de secondes passée. */
export type Mouvement = { aj: number; ret: number; ex: number }

export class Moteur {
  barres: Barre[] = []
  hist: Bougie[] = []
  sources = new Map<string, Source>()
  ref: Source | null = null
  heat: Colonne[] = []
  ruban: Trade[] = []
  tous: Trade[] = []
  signaux: Signal[] = []
  zones: Zone[] = []
  points: Point[] = []
  acteurs = new Map<string, Acteur>()
  oi: { t: number; v: number }[] = []
  funding: number | null = null
  version = 0
  premier = 0
  /** Bougies longues du CME ramenées au prix d'ici : contexte des setups. */
  long: { m5: Bougie[]; h1: Bougie[]; j?: Bougie[] } = { m5: [], h1: [] }
  /** Heure du replay ; vide en direct. */
  horloge: number | null = null
  mouvements = new Map<number, Mouvement>()
  liquidite: { t: number; aj: number; ret: number; ex: number; b: number; a: number; n: number }[] = []
  private decoupes = new Map<string, Decoupe>()
  private tailles2 = new Map<string, number>()
  onSignal: ((s: Signal) => void) | null = null
  onBarre: ((b: Barre) => void) | null = null
  private series = new Map<number, Barre[]>()
  private tailles: number[] = []
  private seuils = { gros: Infinity, p95: Infinity, med30: 0, p90: 0 }
  private cotes30: number[] = []
  private tMinute = 0
  private tSeuils = 0
  private dernierSignal = new Map<string, { t: number; p: number }>()
  private affiche = new Map<number, { max: number; exA: number; exV: number; t: number }>()
  private murs = new Map<string, { q: number; t: number; ex: number }>()
  private balai: { v: string; s: 1 | -1; t: number; q: number; a: number; z: number } | null = null
  private cacheFond: { t: number; pas: number; m: Map<number, Cellule> } | null = null
  constructor(public m: Marche) {}

  // ─── Places ───────────────────────────────────────────────────────────────
  source(place: string, nom: string, opt: Partial<Source> = {}): Source {
    const cle = `${place}:${nom}`; let s = this.sources.get(cle)
    if (!s) { s = { cle, place, nom, etat: "attente", dernier: 0, vol24: 0, n: 0, k: null, carnet: new Carnet(), prix: null, tPrix: 0, actif: true, ...opt }; this.sources.set(cle, s) } else Object.assign(s, opt)
    return s
  }
  /** Référence : la place la plus active qui cote à l'échelle du marché ; elle ne change que si elle se tait. */
  choisitRef(t: number) {
    const ok = [...this.sources.values()].filter((s) => s.actif && !s.echelle && s.prix != null && t - s.tPrix < 45_000).sort((a, b) => Number(!!a.secours) - Number(!!b.secours) || b.vol24 - a.vol24)
    if (this.ref && !(this.ref.secours && !ok[0]?.secours) && ok.includes(this.ref) && (this.ref.vol24 >= (ok[0]?.vol24 ?? 0) * 0.5 || this.barres.length > 8)) return
    if (ok[0] && ok[0] !== this.ref) { const avant = this.ref; this.ref = ok[0]; for (const s of this.sources.values()) s.k = s === this.ref ? 1 : null; if (avant) this.heat = [] ; this.cacheFond = null }
  }
  private aligne(s: Source, t: number) {
    const r = this.ref; if (!r) return
    if (s === r) { s.k = 1; return }
    if (s.prix == null || r.prix == null || t - r.tPrix > 20_000) return
    const k = r.prix / s.prix; s.k = s.k == null ? k : s.k + (k - s.k) * 0.03
  }
  get prix(): number | null { const b = this.barres[this.barres.length - 1], h = this.hist[this.hist.length - 1]; return this.ref?.prix ?? (b && (!h || b.t >= h.t) ? b.c : h ? h.c : null) }

  onCarnet(s: Source, t: number) {
    const m = s.carnet.meilleur(); s.etat = "direct"; s.dernier = t
    if (m && m[1] >= m[0]) { s.prix = (m[0] + m[1]) / 2; s.tPrix = t }
    if (!this.ref) this.choisitRef(t)
    this.aligne(s, t)
  }

  onTrade(s: Source, brut: Omit<Trade, "v">) {
    s.etat = "direct"; s.dernier = brut.t; s.n++
    if (!s.actif) return
    if (s.prix == null || brut.t - s.tPrix > 5000) { s.prix = brut.p; s.tPrix = brut.t }
    if (!this.ref) this.choisitRef(brut.t)
    this.aligne(s, brut.t)
    if (s.k == null || !(brut.q > 0)) return
    const tr: Trade = { ...brut, p: brut.p * s.k, v: s.place }
    ;(s.ex ??= new Map()).set(brut.p, (s.ex.get(brut.p) ?? 0) + brut.q)
    this.enBarre(tr); this.premier ||= tr.t
    this.tous.push(tr); if (this.tous.length > 60_000) this.tous.splice(0, 12_000)
    this.ruban.unshift(tr); if (this.ruban.length > 700) this.ruban.length = 600
    this.tailles.push(tr.q); if (this.tailles.length > 4000) this.tailles.splice(0, 1000)
    const d = this.affiche.get(idx(tr.p, this.m.pas)); if (d) { if (tr.s > 0) d.exA += tr.q; else d.exV += tr.q }
    this.acteur(tr); this.suitBalai(tr); this.version++
  }

  private enBarre(tr: Trade) {
    const t = Math.floor(tr.t / (BASE * 1000)) * BASE * 1000; let b = this.barres[this.barres.length - 1]
    if (!b || t > b.t) { if (b) this.onBarre?.(b); b = nouvelleBarre(t, tr.p); this.barres.push(b); if (this.barres.length > 7200) { this.barres.splice(0, 1200); this.series.clear() } }
    else if (t < b.t) { const x = this.barres.findLast((y) => y.t <= t); if (!x || x.t !== t) return; b = x }
    ajoute(b, tr, this.m.pas)
    for (const [T, s] of this.series) { const tt = Math.floor(tr.t / (T * 1000)) * T * 1000; let k = s[s.length - 1]; if (!k || tt > k.t) { k = nouvelleBarre(tt, tr.p); s.push(k) } else if (tt < k.t) { const x = s.findLast((y) => y.t === tt); if (!x) continue; k = x } ajoute(k, tr, this.m.pas) }
    for (const q of this.decoupes.values()) q.trade(tr)
  }
  maintenant() { return this.horloge ?? Date.now() }
  /** Barres selon le découpage choisi ; hors durée fixe, elles sont construites transaction par transaction. */
  vue(d: Decoupage): (Bougie & { f?: Barre })[] {
    if (d.style === "temps") return this.bougies(d.T); if (d.style === "heikin") return heikin(this.bougies(d.T))
    const q = this.decoupe(d); return q ? q.l.filter((b) => b.v > 0).map((b) => ({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, d: b.d, f: b })) : []
  }
  taille(d: Decoupage): number { const c = d.style; let t = this.tailles2.get(c); if (t == null) { const r = this.serie(60).slice(-120); if (r.length < 2) return 0; t = tailleAuto(c, this.unite(), this.m.pas, r); this.tailles2.set(c, t) } return t * d.k }
  private decoupe(d: Decoupage): Decoupe | null {
    const taille = this.taille(d); if (!taille) return null; const cle = `${d.style}${taille}`; let q = this.decoupes.get(cle)
    if (!q) { q = new Decoupe(d.style as "range", taille, this.m.pas); const t0 = this.tous.length ? Math.ceil(this.tous[0].t / (BASE * 1000)) * BASE * 1000 : Infinity; for (const b of this.barres.slice(-5000)) if (b.t < t0) q.barre(b); for (const x of this.tous) if (x.t >= t0) q.trade(x); if (this.decoupes.size > 3) this.decoupes.delete(this.decoupes.keys().next().value!); this.decoupes.set(cle, q) }
    return q
  }
  /** Bougies de 5 minutes les plus complètes : historique d'ici, prolongé par le CME. */
  m5(): Bougie[] { const l = regroupeBougies(this.bougies(60), 300), t0 = l.length ? l[0].t + 300_000 : Infinity; return [...this.long.m5.filter((b) => b.t < t0), ...l.filter((b) => b.t >= t0 || !this.long.m5.length)] }
  /** Bougies longues terminées à l'instant t (H1, H4, journée). */
  finies(secondes: number, t: number): Bougie[] { return this.bougies(secondes).filter((b) => caseDe(b.t, secondes * 1000) + secondes * 1000 <= t) }

  /** Barres avec footprint, dans l'unité de temps voulue (gardées à jour à chaque transaction). */
  serie(T: number): Barre[] { let s = this.series.get(T); if (!s) { s = regroupe(this.barres, T); this.series.set(T, s) } return s }
  /** Barres relues de la mémoire locale, ou transactions passées récupérées à la connexion. */
  ajouteBarres(bs: Barre[]) {
    if (!bs.length) return
    const m = new Map(this.barres.map((b) => [b.t, b])); for (const b of bs) { const x = m.get(b.t); if (!x || x.v < b.v) m.set(b.t, b) }
    this.barres = [...m.values()].sort((a, b) => a.t - b.t); this.series.clear(); this.decoupes.clear(); this.version++
  }
  /** Ajoute une petite barre plus récente que toutes les autres, sans rien recalculer (replay). */
  pousseBarre(b: Barre) {
    this.barres.push(b); for (const [T, s] of this.series) { const t = Math.floor(b.t / (T * 1000)) * T * 1000; let k = s[s.length - 1]; if (!k || k.t !== t) { k = nouvelleBarre(t, b.o); k.h = b.h; k.l = b.l; s.push(k) } fusionne(k, b) }
    for (const q of this.decoupes.values()) q.barre(b)
  }
  injecte(trades: Omit<Trade, "v">[]) {
    const m = new Map<number, Barre>()
    for (const tr of trades) { const t = Math.floor(tr.t / (BASE * 1000)) * BASE * 1000; let b = m.get(t); if (!b) { b = nouvelleBarre(t, tr.p); m.set(t, b) } ajoute(b, tr, this.m.pas) }
    this.ajouteBarres([...m.values()]); for (const x of trades.slice(-2000)) this.tailles.push(x.q)
  }

  /** Bougies complètes : historique de la place de référence, puis le direct. */
  bougies(T: number): (Bougie & { f?: Barre })[] {
    // H4 et journée : calées sur la séance, l'historique horaire du CME complète le direct
    if (T > 3600) { const q = this.bougies(900), r = regroupeSeance(q, T), base = regroupeSeance(this.long.h1, T), t1 = r.length > 1 ? r[1].t : r[0]?.t ?? Infinity; return base.length ? [...base.filter((b) => b.t < t1), ...r.filter((b) => b.t >= t1)] : r }
    const f = this.serie(T), out = new Map<number, Bougie & { f?: Barre }>()
    if (T === 3600 && this.long.h1.length) { const t0 = this.hist.length ? Math.floor(this.hist[0].t / 3_600_000) * 3_600_000 + 3_600_000 : f[0]?.t ?? Infinity; for (const b of this.long.h1) { const t = Math.floor(b.t / 3_600_000) * 3_600_000; if (t < t0) out.set(t, { ...b, t }) } }
    if (T >= 60) for (const b of regroupeBougies(this.hist, T)) if (!out.has(b.t)) out.set(b.t, b)
    for (const b of f) {
      const x = out.get(b.t)
      if (!x) out.set(b.t, { t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, d: b.d, f: b })
      else { const dernier = b === f[f.length - 1]; const plein = b.v >= x.v * 0.6; out.set(b.t, { ...x, h: Math.max(x.h, b.h), l: Math.min(x.l, b.l), c: dernier ? b.c : x.c, v: Math.max(x.v, b.v), d: plein ? b.d : x.d ?? b.d, f: b }) }
    }
    return [...out.values()].sort((a, b) => a.t - b.t)
  }

  // ─── Carnet réuni ─────────────────────────────────────────────────────────
  /** Toutes les places réunies, tailles en dollars, par ligne de prix. Au loin, le carnet élargi prend le relais. */
  fond(pas: number, t: number): Map<number, Cellule> {
    if (this.cacheFond && this.cacheFond.pas === pas && t - this.cacheFond.t < 150) return this.cacheFond.m
    const m = new Map<number, Cellule>(), P = this.ref?.prix
    const met = (p: number, q: number, c: 0 | 1) => { if (P != null && (c === 0 ? p > P + pas : p < P - pas)) return; const i = idx(p, pas), x = m.get(i); if (x) x[c] += q; else m.set(i, c ? [0, q] : [q, 0]) }
    for (const s of this.sources.values()) {
      if (!s.actif || s.k == null || t - s.dernier > 30_000) continue
      let bas = Infinity, haut = -Infinity
      for (const [p, q] of s.carnet.achats) { if (p < bas) bas = p; met(p * s.k, q, 0) }
      for (const [p, q] of s.carnet.ventes) { if (p > haut) haut = p; met(p * s.k, q, 1) }
      if (s.large) { for (const [p, q] of s.large.c.achats) if (p < bas) etale(p * s.k, q, 0, s.large.pas); for (const [p, q] of s.large.c.ventes) if (p > haut) etale(p * s.k, q, 1, s.large.pas) }
    }
    function etale(p: number, q: number, c: 0 | 1, large: number) { const n = Math.max(1, Math.round(large / pas)); for (let k = 0; k < n; k++) met(p + (c ? -1 : 1) * k * pas, q / n, c) }
    this.cacheFond = { t, pas, m }; return m
  }
  /** Déséquilibre du carnet près du prix : -1 (vendeurs) à 1 (acheteurs). */
  pression(t: number, n = 10): number | null {
    const P = this.prix; if (P == null) return null
    const f = this.fond(this.m.pas, t), i0 = idx(P, this.m.pas); let b = 0, a = 0
    for (let k = 0; k <= n; k++) { b += f.get(i0 - k)?.[0] ?? 0; a += f.get(i0 + k)?.[1] ?? 0 }
    return b + a > 0 ? (b - a) / (b + a) : null
  }

  // ─── Une fois par seconde ─────────────────────────────────────────────────
  tic(t: number) {
    for (const s of this.sources.values()) if (s.etat === "direct" && t - s.dernier > 60_000) s.etat = "muet"
    this.choisitRef(t)
    const P = this.prix; if (P == null || !this.ref) return
    this.colonne(t, P); this.suitCarnet(t, P)
    if (t - this.tSeuils > 10_000) this.recalcule(t)
    this.absorption(t, P); this.icebergs(t, P); this.suitMurs(t, P); this.finBalai(t)
    const min = Math.floor(t / 60_000) * 60_000
    if (min > this.tMinute) { if (this.tMinute) this.finMinute(min); this.tMinute = min }
    this.resultats(t, P); this.version++
  }
  private colonne(t: number, P: number) {
    const pas = this.m.pasHeat, f = this.fond(pas, t); if (!f.size) return
    const base = idx(P, pas) - NH / 2, v = new Float32Array(NH); for (const [i, c] of f) { const k = i - base; if (k >= 0 && k < NH) v[k] = c[0] + c[1] }
    this.heat.push({ t, base, v }); if (this.heat.length > 9000) this.heat.splice(0, 900)
  }
  private recalcule(t: number) {
    this.tSeuils = t
    if (this.tailles.length >= 80) { this.seuils.gros = Math.max(quantile(this.tailles, 0.998), quantile(this.tailles, 0.5) * 15); this.seuils.p95 = quantile(this.tailles, 0.95) }
    const f = this.fenetre(t, 30_000); this.cotes30.push(Math.max(f.a, f.v)); if (this.cotes30.length > 360) this.cotes30.shift()
    this.seuils.med30 = quantile(this.cotes30, 0.5); this.seuils.p90 = quantile(this.cotes30, 0.9)
  }
  fenetre(t: number, ms: number) {
    let a = 0, v = 0, h = -Infinity, l = Infinity; const l0: Trade[] = []
    for (let i = this.tous.length - 1; i >= 0 && this.tous[i].t > t - ms; i--) { const x = this.tous[i]; l0.push(x); if (x.s > 0) a += x.q; else v += x.q; if (x.p > h) h = x.p; if (x.p < l) l = x.p }
    return { a, v, h, l, trades: l0 }
  }
  /** Amplitude moyenne d'une minute : l'unité de tous les seuils de distance. */
  unite(): number { const b = this.bougies(60).slice(-40); return Math.max(atr(b, 30), this.m.pas) }

  /** Calculé au plus une fois toutes les dix secondes. */
  private dernierCalme = { k: -1, v: false }
  private faible(t: number) { const k = Math.floor(t / 10_000); if (this.dernierCalme.k !== k) this.dernierCalme = { k, v: !ouvert(this.m.id, t) || calme(this, t) }; return this.dernierCalme.v }
  private signale(s: Omit<Signal, "id" | "m" | "u">, repos = 60_000, proche = 3) {
    const cle = `${s.type}${s.cote}`, d = this.dernierSignal.get(cle), u = this.unite()
    if (d && s.t - d.t < repos && Math.abs(d.p - s.p) < u * proche) return
    this.dernierSignal.set(cle, { t: s.t, p: s.p })
    const x: Signal = { ...s, u, m: this.m.id, id: `${this.m.id}-${s.type}-${s.cote}-${Math.round(s.t)}-${idx(s.p, this.m.pas)}`, ...(this.faible(s.t) ? { faible: true } : {}) }
    if (this.signaux.some((y) => y.id === x.id)) return
    this.signaux.push(x); if (this.signaux.length > 1500) this.signaux.splice(0, 300)
    this.onSignal?.(x)
  }

  private absorption(t: number, P: number) {
    if (this.cotes30.length < 6) return
    const w = this.fenetre(t, 30_000), u = this.unite(), seuil = Math.max(this.seuils.med30 * 2.5, this.seuils.p90); if (w.trades.length < 12 || !(seuil > 0)) return
    for (const cote of [1, -1] as const) {
      // cote 1 : des vendeurs agressifs encaissés par des acheteurs passifs, au bas de la fenêtre
      const fort = cote > 0 ? w.v : w.a, faible = cote > 0 ? w.a : w.v; if (fort < seuil || fort < faible * 1.8) continue
      const bord = cote > 0 ? w.l : w.h, zone = Math.max(u * 0.35, this.m.pas * 2)
      let pres = 0; for (const x of w.trades) if (x.s === -cote && Math.abs(x.p - bord) <= zone) pres += x.q
      if (pres < fort * 0.6) continue
      const vieux = w.trades.filter((x) => x.t < t - 12_000), e = vieux.length ? (cote > 0 ? Math.min(...vieux.map((x) => x.p)) : Math.max(...vieux.map((x) => x.p))) : null
      if (e == null || Math.abs(bord - e) > Math.max(u * 0.12, this.m.pas) || (P - bord) * cote < 0 || w.h - w.l > u * 1.2) continue
      this.signale({ t, type: "absorption", cote, p: bord, ext: bord, force: fort / seuil, txt: `${cote > 0 ? "Les ventes agressives sont encaissées" : "Les achats agressifs sont encaissés"} : ${fmtQ(pres)} sans faire ${cote > 0 ? "baisser" : "monter"} le prix` }, 90_000)
    }
  }
  private icebergs(t: number, P: number) {
    const pas = this.m.pas, f = this.fond(pas, t), i0 = idx(P, pas)
    for (let i = i0 - 12; i <= i0 + 12; i++) {
      const c = f.get(i), vu = Math.max(c?.[0] ?? 0, c?.[1] ?? 0); let d = this.affiche.get(i)
      if (!d || t - d.t > 60_000) { d = { max: vu, exA: 0, exV: 0, t }; this.affiche.set(i, d); continue }
      if (vu > d.max) d.max = vu
      for (const cote of [1, -1] as const) {
        const ex = cote > 0 ? d.exV : d.exA, reste = cote > 0 ? c?.[0] ?? 0 : c?.[1] ?? 0
        if (d.max > 0 && this.cotes30.length >= 6 && ex > d.max * 4 && ex > this.seuils.p90 * 0.8 && ex > this.seuils.p95 && reste > d.max * 0.25 && ex < Infinity) {
          this.signale({ t, type: "iceberg", cote, p: i * pas, ext: i * pas, force: ex / d.max, txt: `${fmtQ(ex)} traités à ce prix alors que le carnet n'a jamais montré plus de ${fmtQ(d.max)}` }, 120_000); d.exA = d.exV = 0; d.t = t; d.max = vu
        }
      }
    }
    if (this.affiche.size > 400) for (const [i, d] of this.affiche) if (t - d.t > 60_000) this.affiche.delete(i)
  }
  private suitMurs(t: number, P: number) {
    const pas = this.m.pasHeat, f = this.fond(pas, t), i0 = idx(P, pas), tailles: number[] = []
    for (let k = -40; k <= 40; k++) { const c = f.get(i0 + k); if (c) tailles.push(c[0] + c[1]) }
    if (tailles.length < 15) return
    const gros = Math.max(quantile(tailles, 0.5) * 8, quantile(tailles, 0.97))
    for (let k = -40; k <= 40; k++) { const c = f.get(i0 + k); if (!c) continue; for (const s of [0, 1] as const) { const cle = `${s}${i0 + k}`, x = this.murs.get(cle); if (c[s] >= gros && !x) this.murs.set(cle, { q: c[s], t, ex: 0 }); else if (x && c[s] > x.q) x.q = c[s] } }
    for (const [cle, x] of this.murs) {
      const s = Number(cle[0]) as 0 | 1, i = Number(cle.slice(1)), reste = f.get(i)?.[s] ?? 0
      if (Math.abs(i - i0) > 60) { this.murs.delete(cle); continue }
      if (reste > x.q * 0.3) continue
      this.murs.delete(cle); if (t - x.t < 20_000 || Math.abs(i - i0) < 2) continue
      let ex = 0; for (let j = this.tous.length - 1; j >= 0 && this.tous[j].t > t - 5000; j--) if (idx(this.tous[j].p, pas) === i) ex += this.tous[j].q
      if (ex < x.q * 0.2) this.signale({ t, type: "mur", cote: s === 0 ? -1 : 1, p: i * pas, force: x.q / gros, txt: `${fmtQ(x.q)} ${s === 0 ? "à l'achat" : "à la vente"} retirés sans être traités` }, 4 * 60_000, 8)
    }
  }
  /**
   * Ce qui bouge dans le carnet proche : ajouts, retraits, exécutions. Comparé place par place et dans ses propres prix, seulement là où
   * elle montrait déjà son carnet : un prix qui sort de la profondeur publiée n'est pas un ordre retiré.
   */
  private suitCarnet(t: number, P: number) {
    const pas = this.m.pas, i0 = idx(P, pas), R = 50; let aj = 0, ret = 0, tr = 0, b = 0, a = 0, n = 0
    for (const [i, m] of this.mouvements) { m.aj *= 0.9; m.ret *= 0.9; m.ex *= 0.9; if (Math.abs(i - i0) > R * 2 || m.aj + m.ret + m.ex < 1) this.mouvements.delete(i) }
    for (const s of this.sources.values()) {
      const ex = s.ex; s.ex = new Map(); if (!s.actif || s.k == null || t - s.dernier > 5000 || !s.carnet.achats.size || !s.carnet.ventes.size) { s.avant = undefined; continue }
      n++; const k = s.k, w = (R * pas) / k, c = P / k, q = new Map<number, number>(); let lo = Infinity, hi = -Infinity
      for (const [p, v] of s.carnet.achats) { if (p < lo) lo = p; if (Math.abs(p - c) <= w) { q.set(p, v); b += v } } for (const [p, v] of s.carnet.ventes) { if (p > hi) hi = p; if (Math.abs(p - c) <= w) { q.set(p, v); a += v } }
      const av = s.avant; s.avant = { q, lo, hi, c, w }; if (!av) continue
      const bas = Math.max(lo, av.lo, c - w, av.c - av.w), haut = Math.min(hi, av.hi, c + w, av.c + av.w)
      for (const p of new Set([...q.keys(), ...av.q.keys(), ...(ex?.keys() ?? [])])) {
        const e = ex?.get(p) ?? 0; tr += e; if (p < bas || p > haut) continue
        const o = av.q.get(p) ?? 0, d = (q.get(p) ?? 0) - o + Math.min(e, o); if (Math.abs(d) < 1 && !e) continue
        const i = idx(p * k, pas), m = this.mouvements.get(i) ?? { aj: 0, ret: 0, ex: 0 }; if (d > 0) { m.aj += d; aj += d } else { m.ret -= d; ret -= d } m.ex += e; this.mouvements.set(i, m)
      }
    }
    const l = this.liquidite; l.push({ t, aj, ret, ex: tr, b, a, n }); if (l.length > 1800) l.splice(0, 300); const y = l[l.length - 6]
    // Un côté qui fond de plus de moitié en cinq secondes, alors qu'il était bien rempli et presque rien n'a été traité
    if (l.length < 90 || !y || t - y.t > 9000 || l.slice(-90).some((x) => x.n !== n)) return
    const w = l.slice(-90, -6), ref = (k: "a" | "b") => quantile(w.map((x) => x[k]), 0.5), fait = l.slice(-6).reduce((s, x) => s + x.ex, 0)
    for (const [k, cote] of [["b", -1], ["a", 1]] as const) { const v = k === "b" ? b : a, m = ref(k); if (m > 0 && y[k] > m * 0.75 && v < m * 0.4 && fait < (y[k] - v) * 0.4) this.signale({ t, type: "carnet", cote, p: P, force: m / Math.max(v, m * 0.05), txt: `${fmtQ(y[k] - v)} retirés ${k === "b" ? "à l'achat" : "à la vente"} en cinq secondes` }, 3 * 60_000, 6) }
  }
  private suitBalai(tr: Trade) {
    const b = this.balai, i = idx(tr.p, this.m.pas)
    if (b && b.v === tr.v && b.s === tr.s && tr.t - b.t <= 60) { b.q += tr.q; b.z = i; b.t = tr.t; return }
    this.finBalai(Infinity); this.balai = { v: tr.v, s: tr.s, t: tr.t, q: tr.q, a: i, z: i }
  }
  private finBalai(t: number) {
    const b = this.balai; if (!b || t - b.t < 60) return; this.balai = null
    if (!Number.isFinite(this.seuils.gros)) return
    const n = Math.abs(b.z - b.a) + 1, sens = b.s > 0 ? "achat" : "vente"
    if (n >= 4 && b.q >= this.seuils.p95) this.signale({ t: b.t, type: "balayage", cote: b.s, p: b.z * this.m.pas, force: b.q / this.seuils.p95, txt: `${sens === "achat" ? "Achat" : "Vente"} de ${fmtQ(b.q)} à travers ${n} prix d'un coup` }, 30_000)
    else if (b.q >= this.seuils.gros * 1.2) this.signale({ t: b.t, type: "gros", cote: b.s, p: b.z * this.m.pas, force: b.q / this.seuils.gros, txt: `${sens === "achat" ? "Achat agressif" : "Vente agressive"} de ${fmtQ(b.q)}` }, 45_000, 1.5)
  }

  /** À la fin de chaque minute : déséquilibres empilés, divergence, épuisement, prises de liquidité. */
  private finMinute(fin: number) {
    const t = fin - 60_000, s = this.serie(60), b = s.findLast((x) => x.t === t), pas = this.m.pas
    const bs = this.bougies(60).filter((x) => x.t <= t)
    if (fin % 300_000 === 0 || !this.points.length) this.majPoints(fin)
    else { const k = bs[bs.length - 1]; if (k?.t === t) for (const n of this.points) this.prise(n, k, fin) }
    if (!b || b.n < 10) return
    const v = [...b.cel.values()].map((c) => c[0] + c[1]), mini = quantile(v, 0.5)
    for (const e of empiles(desequilibres(b.cel, 3, mini))) { this.zones.push({ t, bas: e.bas * pas, haut: e.haut * pas, s: e.s }); this.signale({ t: fin, type: "empile", cote: e.s, p: (e.s > 0 ? e.bas : e.haut) * pas, ext: (e.s > 0 ? e.bas : e.haut) * pas, force: e.haut - e.bas + 1, txt: `${e.haut - e.bas + 1} prix d'affilée dominés par les ${e.s > 0 ? "acheteurs" : "vendeurs"}` }, 60_000, 1) }
    for (const z of this.zones) if (!z.morte && t > z.t && (z.s > 0 ? b.c < z.bas : b.c > z.haut)) z.morte = fin
    if (this.zones.length > 120) this.zones.splice(0, 40)
    // Traders piégés et enchères inachevées
    const R = b.h - b.l, pg = pieges(b, pas); if (R > this.unite() * 0.8 && b.v > quantile(s.slice(-60).map((x) => x.v), 0.6)) for (const [q, cote] of [[pg.a, -1], [pg.v, 1]] as const) if (q > b.v * 0.25) this.signale({ t: fin, type: "piege", cote, p: cote > 0 ? b.l : b.h, ext: cote > 0 ? b.l : b.h, force: q / b.v * 4, txt: `${fmtQ(q)} ${cote > 0 ? "vendus en bas" : "achetés en haut"} d'une bougie qui clôture à l'opposé` }, 3 * 60_000)
    const ina = inacheve(b, pas); for (const [oui, cote] of [[ina.haut, 1], [ina.bas, -1]] as const) if (oui && b.cel.size >= 6 && (cote > 0 ? b.h >= Math.max(...s.slice(-11, -1).map((x) => x.h)) : b.l <= Math.min(...s.slice(-11, -1).map((x) => x.l)))) this.signale({ t: fin, type: "inacheve", cote, p: cote > 0 ? b.h : b.l, force: 1, txt: `Les deux côtés traitaient encore au ${cote > 0 ? "plus haut" : "plus bas"}` }, 10 * 60_000)
    const u = this.unite(), w = s.filter((x) => x.t > t - 20 * 60_000 && x.t <= t); if (w.length < 12) return
    let cvd = 0; const c = w.map((x) => ({ x, avant: cvd, d: (cvd += x.d) }))
    const fait = c.slice(0, -4), neuf = c.slice(-3)
    for (const cote of [1, -1] as const) {
      const pire = (l: typeof c) => l.reduce((a, y) => (cote > 0 ? y.x.l < a.x.l : y.x.h > a.x.h) ? y : a), A = pire(fait), N = pire(neuf), pA = cote > 0 ? A.x.l : A.x.h, pN = cote > 0 ? N.x.l : N.x.h
      const ampl = Math.max(...c.map((y) => y.d)) - Math.min(...c.map((y) => y.d))
      if ((pA - pN) * cote > u * 0.15 && ampl > 0 && (N.d - A.d) * cote > ampl * 0.2) this.signale({ t: fin, type: "divergence", cote, p: pN, ext: pN, force: Math.abs(N.d - A.d) / ampl * 3, txt: `Nouveau ${cote > 0 ? "plus bas" : "plus haut"} du prix, mais le CVD ne suit pas (écart de ${fmtQ(Math.abs(N.d - A.d))})` }, 6 * 60_000)
      const e = cote > 0 ? Math.min(...w.slice(0, -1).map((x) => x.l)) : Math.max(...w.slice(0, -1).map((x) => x.h)), bord = cote > 0 ? b.l : b.h
      if ((e - bord) * cote >= pas && b.cel.size >= 5) { const x = b.cel.get(idx(bord, pas)), bout = x ? x[0] + x[1] : 0, mx = Math.max(...v); if (bout < mx * 0.06 && (b.c - bord) * cote > (b.h - b.l) * 0.4) this.signale({ t: fin, type: "epuisement", cote, p: bord, ext: bord, force: 1, txt: `${cote > 0 ? "Plus de vendeurs" : "Plus d'acheteurs"} à l'extrême : ${fmtQ(bout)} seulement` }, 5 * 60_000) }
    }
  }
  private prise(n: Point, k: Bougie, t: number) {
    if (suit(n, k) !== "prise" || t - (n.tPris ?? t) > 10 * 60_000) return
    const cote = n.type === "haut" ? -1 : 1
    this.signale({ t, type: "prise", cote, p: n.p, ext: n.ext, force: n.force, txt: `Dépassé puis refusé : ${n.nom.charAt(0).toLowerCase()}${n.nom.slice(1)}` }, 30_000, 0.3)
  }
  /** Bougies utilisées pour les points de liquidité : l'historique le plus long disponible. */
  majPoints(t: number) {
    const avant = new Map(this.points.map((p) => [p.id, p])), k = this.bougies(60).filter((b) => b.t < t)
    this.points = pointsDeLiquidite(k, t)
    const der = k[k.length - 1]; if (!der) return
    for (const n of this.points) { const a = avant.get(n.id); if (n.etat === "pris" && (n.tPris ?? 0) >= der.t - 5 * 60_000 && a && a.etat === "intact") { const cote = n.type === "haut" ? -1 : 1; this.signale({ t, type: "prise", cote, p: n.p, ext: n.ext, force: n.force, txt: `Dépassé puis refusé : ${n.nom.charAt(0).toLowerCase()}${n.nom.slice(1)}` }, 30_000, 0.3) } }
  }
  private resultats(t: number, P: number) {
    for (let i = this.signaux.length - 1; i >= 0; i--) {
      const s = this.signaux[i], a = t - s.t; if (a > 31 * 60_000) break
      const r = ((P - s.p) * s.cote) / s.u; let neuf = false
      for (const [k, m] of [["r5", 5], ["r15", 15], ["r30", 30]] as const) if (s[k] == null && a >= m * 60_000 && a < (m + 1) * 60_000) { s[k] = Math.round(r * 100) / 100; neuf = true }
      if (neuf) this.onSignal?.(s)
    }
  }

  // ─── Acteurs (Hyperliquid publie l'adresse de l'acheteur et du vendeur) ────
  private acteur(tr: Trade) {
    if (!tr.ach || !tr.ven) return
    for (const [id, ach] of [[tr.ach, true], [tr.ven, false]] as const) {
      let a = this.acteurs.get(id); if (!a) { a = { id, achA: 0, venA: 0, achP: 0, venP: 0, n: 0, max: 0, t: 0 }; this.acteurs.set(id, a) }
      const agressif = ach === tr.s > 0
      if (ach) { if (agressif) a.achA += tr.q; else a.achP += tr.q } else if (agressif) a.venA += tr.q; else a.venP += tr.q
      a.n++; a.t = tr.t; if (tr.q > a.max) a.max = tr.q
    }
    if (this.acteurs.size > 4000) { const l = [...this.acteurs.values()].sort((x, y) => total(y) - total(x)).slice(0, 1500); this.acteurs = new Map(l.map((a) => [a.id, a])) }
  }
  get debutJour() { return seance(this.maintenant()) }
}

/** Volume agressif du tiers haut (acheteurs) et du tiers bas (vendeurs) quand la bougie clôture à l'opposé. */
export function pieges(b: Pick<Barre, "h" | "l" | "c" | "cel">, pas: number) { const R = b.h - b.l, h = b.h - R / 3, l = b.l + R / 3; let a = 0, v = 0; if (R > 0) for (const [i, c] of b.cel) { const p = i * pas; if (p >= h && b.c < b.l + R / 2) a += c[1]; if (p <= l && b.c > b.h - R / 2) v += c[0] } return { a, v } }
/** Enchère inachevée : au dernier prix de la bougie, acheteurs et vendeurs agressifs étaient encore tous les deux là. */
export function inacheve(b: Pick<Barre, "h" | "l" | "cel">, pas: number) { const f = (p: number) => { const c = b.cel.get(idx(p, pas)); return !!c && Math.min(c[0], c[1]) > Math.max(c[0], c[1]) * 0.1 }; return { haut: f(b.h), bas: f(b.l) } }
/** Vitesse des transactions : dernières secondes face à la minute passée. */
export function vitesse(m: Moteur, t: number) { const a = m.fenetre(t, 5000), z = m.fenetre(t, 60_000), v = a.trades.length / 5, n = z.trades.length / 60; return { parSeconde: v, normale: n, rapport: n > 0 ? v / n : null, volume: z.a + z.v } }

export const total = (a: Acteur) => a.achA + a.venA + a.achP + a.venP
export const fmtQ = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", ",")} M$` : v >= 1000 ? `${Math.round(v / 1000)} k$` : `${Math.round(v)} $`)
export { fusionne }
export type { Niveaux, Trade }
