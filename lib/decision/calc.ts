/**
 * Décisions de trading : chaque occasion vue, prise ou refusée, avec son contexte au moment du clic (fonctions pures, testées).
 * Pris et refusés sont jugés par la même mesure mécanique (stop ou cible touché en premier) : c'est la seule comparaison juste.
 */
import { killzoneOf, sessionOf } from "../journal/analytics"
import { rng } from "../terminal/quant-calc"

export type Sens = "long" | "short"
export type OrderFlow = "confirme" | "contre" | "neutre" | "absent"
export type Contexte = {
  session: string; killzone: string | null
  biais: { score: number; label: string } | null
  mtf: { up: number; down: number; of: number } | null
  jv: { z: number; ecartPct: number; fiabilite: string } | null
  /** ATR journalier et zones fortes (force 3 et plus), ramenés au prix saisi. */
  atr: number | null; zones: { bas: number; haut: number; force: number; nom: string }[] | null
  annonces: { at: number; ccy: string; nom: string }[] | null
  of: { etat: OrderFlow; phrase: string | null }
}
export type Issue = { statut: "gagnant" | "perdant" | "expire"; r: number; at: number; mfe: number; mae: number; tf: string }
export type Decision = {
  id: string; at: number; sym: string; sens: Sens; choix: "pris" | "refuse"; prix: number; stop: number; cible: number
  raison: string | null; setup: string | null; note: string | null; outre: boolean; ctx: Contexte
  /** Mesure mécanique, la même pour tous. */
  issue: Issue | null
  /** Résultat réel en R : saisi à la main, ou repris du trade du journal. */
  reel: { r: number; at: number; source: "saisi" | "journal" } | null
  tradeId: string | null
}
export type Reglages = { pertes: number; maxJour: number; actif: boolean }
export const REGLAGES: Reglages = { pertes: 2, maxJour: 5, actif: true }
export const RAISONS = ["Pas de confirmation", "Contre le biais", "Annonce proche", "Mauvais ratio", "Trop tard", "Pas dans le bon état", "Frein activé", "Autre"] as const

const ALIAS: Record<string, string[]> = { NAS100: ["US100", "USTEC", "NDX", "NDX100", "NQ", "USTECH", "NASDAQ"], US500: ["SPX500", "SPX", "SP500", "ES", "US500CASH"], US30: ["DJ30", "DOW", "WS30", "YM"], XAUUSD: ["GOLD", "XAU"], USOIL: ["WTI", "XTIUSD"] }
/** « US100.cash », « XAUUSDm », « GOLD » → symbole du terminal. */
export function symbole(s: string): string { const b = s.toUpperCase().replace(/[._#-].*$/, ""), t = [b, b.replace(/(PRO|CASH|M|I|C)$/, "")]; for (const x of t) { if (ALIAS[x]) return x; const k = Object.keys(ALIAS).find((q) => ALIAS[q].includes(x)); if (k) return k } return /^[A-Z]{6}[A-Z]$/.test(b) ? b.slice(0, 6) : b }

export const dirDe = (s: Sens) => (s === "long" ? 1 : -1)
export const risque = (d: Pick<Decision, "prix" | "stop">) => Math.abs(d.prix - d.stop)
export const ratio = (d: Pick<Decision, "prix" | "stop" | "cible">) => { const r = risque(d); return r ? Math.abs(d.cible - d.prix) / r : 0 }
export function verifie(d: { sens: Sens; prix: number; stop: number; cible: number }): string | null {
  const s = dirDe(d.sens); if (![d.prix, d.stop, d.cible].every((x) => Number.isFinite(x) && x > 0)) return "Il manque un prix."
  if ((d.prix - d.stop) * s <= 0) return d.sens === "long" ? "Pour un achat, le stop doit être sous l'entrée." : "Pour une vente, le stop doit être au-dessus de l'entrée."
  if ((d.cible - d.prix) * s <= 0) return d.sens === "long" ? "Pour un achat, la cible doit être au-dessus de l'entrée." : "Pour une vente, la cible doit être sous l'entrée."
  return risque(d) / d.prix > 0.2 ? "Le stop est à plus de 20 % du prix : vérifie les chiffres." : null
}

// ─── Mesure mécanique ────────────────────────────────────────────────────────
type B = { t: number; o: number; h: number; l: number; c: number }
export const HORIZON = 5 * 86_400_000
/**
 * Stop ou cible en premier, sur les bougies qui suivent le clic. On compare des distances, pas des prix : l'écart entre ton courtier
 * et la source de prix ne compte pas. Les deux touchés dans la même bougie : perdu, par prudence. Rien au bout de cinq jours : résultat du moment.
 */
export function mesure(d: Pick<Decision, "at" | "sens" | "prix" | "stop" | "cible">, bars: B[], secs: number, tf: string, now: number): Issue | null {
  const t = d.at / 1000, s = dirDe(d.sens), R = risque(d), C = Math.abs(d.cible - d.prix); let i = bars.findIndex((b) => b.t + secs > t); if (i < 0 || !(R > 0) || bars[0].t > t) return null
  let ref: number; if (bars[i].t <= t) { const b = bars[i]; ref = b.o + (b.c - b.o) * Math.min(1, (t - b.t) / secs); i++ } else ref = bars[i].o
  let mfe = 0, mae = 0
  for (; i < bars.length; i++) {
    const b = bars[i], pour = s > 0 ? b.h - ref : ref - b.l, contre = s > 0 ? ref - b.l : b.h - ref, o = (b.o - ref) * s, at = (b.t + secs) * 1000
    if (b.t * 1000 > d.at + HORIZON) return { statut: "expire", r: o / R, at: b.t * 1000, mfe, mae, tf }
    mae = Math.max(mae, contre / R)
    if (contre >= R) return { statut: "perdant", r: Math.min(-1, o / R), at, mfe, mae, tf }
    mfe = Math.max(mfe, pour / R)
    if (pour >= C) return { statut: "gagnant", r: C / R, at, mfe, mae, tf }
  }
  return now > d.at + HORIZON + 3 * 86_400_000 && bars.length ? { statut: "expire", r: ((bars[bars.length - 1].c - ref) * s) / R, at: now, mfe, mae, tf } : null
}
/** Unité de temps la plus fine qui couvre encore l'instant du clic (profondeur des historiques gratuits). */
export const uniteDe = (age: number): { tf: "5m" | "15m" | "1h"; secs: number } | null => { const j = age / 86_400_000; return j < 4.5 ? { tf: "5m", secs: 300 } : j < 27 ? { tf: "15m", secs: 900 } : j < 85 ? { tf: "1h", secs: 3600 } : null }

// ─── Contexte lu pour un sens ────────────────────────────────────────────────
export type Lecture = { cle: string; nom: string; val: string; ton: 1 | -1 | 0; txt: string }
const f1 = (v: number, n = 1) => `${v > 0 ? "+" : ""}${v.toFixed(n).replace(".", ",")}`
/** Le contexte, traduit pour ce trade : avec toi (1), contre toi (−1), sans effet (0). `val` est la case retenue pour l'analyse. */
export function lis(c: Contexte, d: { at: number; sens: Sens; prix: number; stop: number | null; cible: number | null }): Lecture[] {
  const s = dirDe(d.sens), L: Lecture[] = [], add = (cle: string, nom: string, val: string, ton: 1 | -1 | 0, txt: string) => L.push({ cle, nom, val, ton, txt })
  if (c.biais) { const v = c.biais.score * s, t = v >= 0.2 ? 1 : v <= -0.2 ? -1 : 0; add("biais", "Biais de fond", t > 0 ? "Dans le sens du biais" : t < 0 ? "Contre le biais" : "Biais neutre", t, `${c.biais.label.toLowerCase()} (${f1(c.biais.score * 100, 0)} sur 100)`) }
  if (c.mtf) { const v = ((c.mtf.up - c.mtf.down) * s) / c.mtf.of, t = v >= 0.34 ? 1 : v <= -0.34 ? -1 : 0; add("tendance", "Unités de temps", t > 0 ? "Tendance avec toi" : t < 0 ? "Tendance contre toi" : "Tendance partagée", t, `${c.mtf.up} en hausse, ${c.mtf.down} en baisse sur ${c.mtf.of}`) }
  add("orderflow", "Order flow", { confirme: "Confirmé", contre: "Contre l'entrée", neutre: "Sans confirmation", absent: "Non mesuré" }[c.of.etat], { confirme: 1, contre: -1, neutre: 0, absent: 0 }[c.of.etat] as 1 | -1 | 0, c.of.phrase ?? (c.of.etat === "absent" ? "ouvre l'app Order Flow pour le mesurer" : ""))
  if (c.zones && d.stop != null) { const z = c.zones.filter((x) => (s > 0 ? x.haut <= d.prix && x.haut >= d.stop! : x.bas >= d.prix && x.bas <= d.stop!)).sort((a, b) => b.force - a.force)[0]; add("abri", "Zone devant le stop", z ? "Stop protégé par une zone" : "Stop sans zone devant", z ? 1 : 0, z ? `${z.nom.toLowerCase()} (force ${z.force})` : "aucune zone forte entre l'entrée et le stop") }
  if (c.zones && d.cible != null) { const m = d.prix + (d.cible - d.prix) * 0.9, z = c.zones.filter((x) => (s > 0 ? x.bas > d.prix && x.bas < m : x.haut < d.prix && x.haut > m)).sort((a, b) => b.force - a.force)[0]; add("obstacle", "Route vers la cible", z ? "Zone avant la cible" : "Route libre", z ? -1 : 1, z ? `${z.nom.toLowerCase()} (force ${z.force}) avant la cible` : "aucune zone forte avant la cible") }
  if (c.jv && c.jv.fiabilite !== "faible") { const v = -c.jv.z * s, t = v >= 1 ? 1 : v <= -1 ? -1 : 0; add("valeur", "Juste valeur", t > 0 ? "Prix avantageux" : t < 0 ? "Prix déjà étiré" : "Prix normal", t, `${f1(c.jv.ecartPct)} % face à ses moteurs`) }
  if (c.annonces) { const a = c.annonces.filter((x) => x.at > d.at - 60_000 && x.at < d.at + 60 * 60_000).sort((x, y) => x.at - y.at)[0]; add("annonce", "Annonce", a ? "Annonce forte dans l'heure" : "Pas d'annonce proche", a ? -1 : 0, a ? `${a.ccy} ${a.nom} dans ${Math.max(0, Math.round((a.at - d.at) / 60_000))} min` : "rien de fort dans l'heure") }
  add("session", "Session", c.session, 0, c.killzone ?? "hors killzone")
  return L
}
export const contexteHeure = (at: number) => ({ session: sessionOf(new Date(at)) as string, killzone: killzoneOf(new Date(at)) })

// ─── Rapprochement avec le journal ───────────────────────────────────────────
export type TradeJ = { id: string; symbol: string; side: string; openTime: string | Date; closeTime?: string | Date | null; r: number | null; profit: number }
const ms = (x: string | Date) => (x instanceof Date ? x.getTime() : Date.parse(x))
/** Relie chaque décision prise au trade du journal ouvert au même moment (20 minutes au plus), un pour un, au plus proche. */
export function rapproche(D: Decision[], T: TradeJ[], tol = 20 * 60_000): Map<string, string> {
  const deja = new Set(D.map((d) => d.tradeId).filter(Boolean)), P: [number, string, string][] = []
  for (const d of D) if (d.choix === "pris" && !d.tradeId) for (const t of T) { if (deja.has(t.id) || t.side !== d.sens || symbole(t.symbol) !== d.sym) continue; const e = Math.abs(ms(t.openTime) - d.at); if (e <= tol) P.push([e, d.id, t.id]) }
  const out = new Map<string, string>(), pris = new Set<string>(); for (const [, d, t] of P.sort((a, b) => a[0] - b[0])) if (!out.has(d) && !pris.has(t)) { out.set(d, t); pris.add(t) } return out
}

// ─── Frein ───────────────────────────────────────────────────────────────────
export const jourParis = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" })
export type Frein = { arret: boolean; motif: string | null; suite: number; pris: number; r: number; ouverts: number }
/** État du jour : pertes d'affilée, trades pris, total en R. Les trades du journal sans décision reliée comptent aussi. */
export function frein(D: Decision[], T: TradeJ[], reg: Reglages, now: number): Frein {
  const j = jourParis(now), lies = new Set(D.map((d) => d.tradeId).filter(Boolean)), prisD = D.filter((d) => d.choix === "pris"), L: { fin: number; r: number }[] = []
  for (const d of prisD) { const x = d.reel ?? d.issue; if (x && jourParis(x.at) === j) L.push({ fin: x.at, r: x.r }) }
  const seuls = T.filter((t) => !lies.has(t.id)); for (const t of seuls) if (t.closeTime && jourParis(ms(t.closeTime)) === j) L.push({ fin: ms(t.closeTime), r: t.r ?? Math.sign(t.profit) })
  L.sort((a, b) => a.fin - b.fin); let suite = 0; for (const x of L) if (x.r < -0.1) suite++; else if (x.r > 0.1) suite = 0
  const pris = prisD.filter((d) => jourParis(d.at) === j).length + seuls.filter((t) => jourParis(ms(t.openTime)) === j).length, r = L.reduce((a, x) => a + x.r, 0), ouverts = prisD.filter((d) => !d.reel && !d.issue).length
  const motif = !reg.actif ? null : suite >= reg.pertes ? `${suite} pertes d'affilée aujourd'hui : ton plan dit d'arrêter.` : pris >= reg.maxJour ? `${pris} trades pris aujourd'hui : ton maximum est de ${reg.maxJour}.` : null
  return { arret: !!motif, motif, suite, pris, r, ouverts }
}

// ─── Analyse ─────────────────────────────────────────────────────────────────
const moy = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null)
const ec = (x: number[]) => { const m = moy(x) ?? 0; return x.length > 1 ? Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)) : 0 }
export const MINIMUM = 30
export type Tri = { pris: { n: number; m: number | null }; refuse: { n: number; m: number | null }; ecart: number | null; proba: number | null; assez: boolean }
/** Tes choix valent-ils mieux que tes refus ? Probabilité par tirages : 50 % = ton tri ne change rien. */
export function tri(D: Decision[], graine = 4): Tri {
  const p = D.filter((d) => d.choix === "pris" && d.issue).map((d) => d.issue!.r), q = D.filter((d) => d.choix === "refuse" && d.issue).map((d) => d.issue!.r), mp = moy(p), mq = moy(q); let proba: number | null = null
  if (p.length >= 5 && q.length >= 5) { const r = rng(graine), tire = (x: number[]) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[Math.floor(r() * x.length)]; return s / x.length }; let ok = 0; for (let i = 0; i < 3000; i++) { const e = tire(p) - tire(q); ok += e > 1e-9 ? 1 : e < -1e-9 ? 0 : 0.5 } proba = ok / 3000 }
  return { pris: { n: p.length, m: mp }, refuse: { n: q.length, m: mq }, ecart: mp != null && mq != null ? mp - mq : null, proba, assez: p.length >= MINIMUM && q.length >= MINIMUM }
}
/** Ta gestion (sorties anticipées, stop déplacé) face au même trade laissé tranquille jusqu'au stop ou à la cible. */
export function gestion(D: Decision[]) { const l = D.filter((d) => d.choix === "pris" && d.reel && d.issue); return { n: l.length, reel: moy(l.map((d) => d.reel!.r)), meca: moy(l.map((d) => d.issue!.r)), ecart: moy(l.map((d) => d.reel!.r - d.issue!.r)) } }
export type Case = { dim: string; val: string; n: number; m: number; prudent: number; net: boolean; pris: number }
/** R moyen selon le contexte, sur toutes les occasions (prises ou non). `prudent` : ramené vers la moyenne générale quand il y a peu de cas. */
export function contextes(D: Decision[]): { base: number | null; n: number; cases: Case[] } {
  const F = D.filter((d) => d.issue), b = moy(F.map((d) => d.issue!.r)), G = new Map<string, Decision[]>(); if (b == null) return { base: null, n: 0, cases: [] }
  for (const d of F) {
    const L = lis(d.ctx, d).map((x) => [x.nom, x.val] as [string, string]).filter(([, v]) => v !== "Non mesuré"); L.push(["Marché", d.sym], ["Sens", d.sens === "long" ? "Achat" : "Vente"])
    const q = ratio(d); L.push(["Ratio visé", q < 1.75 ? "Moins de 1,75 R" : q <= 2.5 ? "Autour de 2 R" : "Plus de 2,5 R"]); if (d.ctx.atr) { const a = risque(d) / d.ctx.atr; L.push(["Taille du stop", a < 0.15 ? "Très serré" : a < 0.4 ? "Moyen" : "Large"]) }
    for (const [k, v] of L) { const c = `${k}|${v}`; (G.get(c) ?? G.set(c, []).get(c)!).push(d) }
  }
  const cases = [...G].filter(([, l]) => l.length >= 5 && l.length < F.length).map(([c, l]) => { const [dim, val] = c.split("|"), r = l.map((d) => d.issue!.r), m = moy(r)!, se = ec(r) / Math.sqrt(r.length); return { dim, val, n: l.length, m, prudent: b + ((m - b) * l.length) / (l.length + 30), net: l.length >= 20 && se > 0 && Math.abs(m - b) / se > 2.3, pris: l.filter((d) => d.choix === "pris").length } })
  return { base: b, n: F.length, cases: cases.sort((x, y) => y.prudent - x.prudent) }
}
/** Ce que coûtent les trades pris malgré le frein. */
export const passeOutre = (D: Decision[]) => { const l = D.filter((d) => d.choix === "pris" && d.outre).map((d) => (d.reel ?? d.issue)?.r).filter((x): x is number => x != null); return { n: l.length, m: moy(l), total: l.reduce((a, x) => a + x, 0) } }
