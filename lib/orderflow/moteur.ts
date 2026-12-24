/**
 * Moteur d'un marché : reçoit les transactions et les carnets de toutes les places, les aligne sur la place de
 * référence, et en tire barres, delta, heatmap, signaux et acteurs. Aucune dépendance au navigateur : testable tel quel.
 */
import { ajoute, atr, Carnet, debutSeance, desequilibres, empiles, fusionne, idx, nouvelleBarre, quantile, regroupe, regroupeBougies, type Barre, type Bougie, type Cellule, type Niveaux, type Trade } from "./calculs"
import type { Marche } from "./marches"
import { pointsDeLiquidite, suit, type Point } from "./niveaux"

export const BASE = 15
export type TypeSignal = "absorption" | "iceberg" | "balayage" | "gros" | "prise" | "divergence" | "empile" | "epuisement" | "mur"
export const SIGNAUX: Record<TypeSignal, { nom: string; quoi: string }> = {
  prise: { nom: "Prise de liquidité", quoi: "Le prix dépasse un niveau évident, prend les stops, puis revient de l'autre côté." },
  absorption: { nom: "Absorption", quoi: "Beaucoup d'ordres agressifs d'un côté, et pourtant le prix ne bouge plus : quelqu'un encaisse tout." },
  iceberg: { nom: "Iceberg", quoi: "Bien plus de volume traité à un prix que ce que le carnet montrait : un gros ordre se recharge en cachette." },
  divergence: { nom: "Divergence CVD", quoi: "Le prix fait un nouvel extrême, mais les ordres agressifs ne suivent plus." },
  empile: { nom: "Déséquilibres empilés", quoi: "Un côté domine l'autre d'au moins 3 contre 1 sur trois prix d'affilée." },
  epuisement: { nom: "Épuisement", quoi: "Nouvel extrême avec presque plus personne pour le pousser." },
  balayage: { nom: "Balayage", quoi: "Un seul ordre traverse plusieurs prix d'un coup." },
  gros: { nom: "Gros ordre", quoi: "Une transaction parmi les 0,2 % les plus grosses du moment." },
  mur: { nom: "Mur retiré", quoi: "Un gros ordre visible disparaît sans avoir été traité : il ne voulait pas être exécuté." },
}
export type Signal = {
  id: string; m: string; t: number; type: TypeSignal; cote: 1 | -1; p: number; force: number; txt: string
  /** Extrême à ne pas revoir pour que la lecture tienne. */
  ext?: number
  /** Unité de mesure du résultat : amplitude moyenne d'une minute au moment du signal. */
  u: number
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
  k: number | null; msg?: string; carnet: Carnet; large?: { c: Carnet; pas: number }; prix: number | null; tPrix: number; actif: boolean
}
export const NH = 220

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
  get prix(): number | null { return this.ref?.prix ?? (this.barres.length ? this.barres[this.barres.length - 1].c : this.hist.length ? this.hist[this.hist.length - 1].c : null) }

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
  }
  /** Barres avec footprint, dans l'unité de temps voulue (gardées à jour à chaque transaction). */
  serie(T: number): Barre[] { let s = this.series.get(T); if (!s) { s = regroupe(this.barres, T); this.series.set(T, s) } return s }
  /** Barres relues de la mémoire locale, ou transactions passées récupérées à la connexion. */
  ajouteBarres(bs: Barre[]) {
    if (!bs.length) return
    const m = new Map(this.barres.map((b) => [b.t, b])); for (const b of bs) { const x = m.get(b.t); if (!x || x.v < b.v) m.set(b.t, b) }
    this.barres = [...m.values()].sort((a, b) => a.t - b.t); this.series.clear(); this.version++
  }
  injecte(trades: Omit<Trade, "v">[]) {
    const m = new Map<number, Barre>()
    for (const tr of trades) { const t = Math.floor(tr.t / (BASE * 1000)) * BASE * 1000; let b = m.get(t); if (!b) { b = nouvelleBarre(t, tr.p); m.set(t, b) } ajoute(b, tr, this.m.pas) }
    this.ajouteBarres([...m.values()]); for (const x of trades.slice(-2000)) this.tailles.push(x.q)
  }

  /** Bougies complètes : historique de la place de référence, puis le direct. */
  bougies(T: number): (Bougie & { f?: Barre })[] {
    const f = this.serie(T), out = new Map<number, Bougie & { f?: Barre }>()
    if (T >= 60) for (const b of regroupeBougies(this.hist, T)) out.set(b.t, b)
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
    this.colonne(t, P)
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

  private signale(s: Omit<Signal, "id" | "m" | "u">, repos = 60_000, proche = 3) {
    const cle = `${s.type}${s.cote}`, d = this.dernierSignal.get(cle), u = this.unite()
    if (d && s.t - d.t < repos && Math.abs(d.p - s.p) < u * proche) return
    this.dernierSignal.set(cle, { t: s.t, p: s.p })
    const x: Signal = { ...s, u, m: this.m.id, id: `${this.m.id}-${s.type}-${s.cote}-${Math.round(s.t)}-${idx(s.p, this.m.pas)}` }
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
  get debutJour() { return debutSeance(Date.now()) }
}

export const total = (a: Acteur) => a.achA + a.venA + a.achP + a.venP
export const fmtQ = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace(".", ",")} M$` : v >= 1000 ? `${Math.round(v / 1000)} k$` : `${Math.round(v)} $`)
export { fusionne }
export type { Niveaux, Trade }
