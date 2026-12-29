import "server-only"
import { dailyHistory, getBars, mapLimit, memo } from "./market"
import { fredSeries } from "./macro"
import { marketRates, pairSpread } from "./fxrates"
import { atr } from "./indicators"
import { resolveSymbol } from "./symbols"
import { chanceTouche, epreuveZones, justeValeur, reperes, semaines, zones, type Moteur, type Semaines } from "./expert-calc"

const H = 3_600_000, DEBUT = "2018-01-01"
type Pt = { date: string; value: number }
/** Clôtures datées (le forex de Yahoo est daté de 23 h UTC l'été : décalage de six heures). */
const clotures = async (s: string): Promise<Pt[]> => (await dailyHistory(s)).bars.filter((b) => b.c > 0).map((b) => ({ date: new Date(b.t * 1000 + 6 * H).toISOString().slice(0, 10), value: b.c }))
const fred = async (id: string): Promise<Pt[]> => (await fredSeries(id, DEBUT)).map((o) => ({ date: o.date, value: o.value }))

type Def = { nom: string; unite: string; log?: boolean; retard?: boolean; src: () => Promise<Pt[]> }
const REEL: Def = { nom: "Taux réel américain à 10 ans", unite: "%", retard: true, src: () => fred("DFII10") }
const CREDIT: Def = { nom: "Écart de crédit (Baa contre Trésor)", unite: "%", retard: true, src: () => fred("BAA10Y") }
const INFLA: Def = { nom: "Inflation anticipée à 10 ans", unite: "%", retard: true, src: () => fred("T10YIE") }
const P = (s: string, nom: string): Def => ({ nom, unite: "", log: true, src: () => clotures(s) })
const DOLLAR = P("DXY", "Dollar (DXY)"), CUIVRE = P("COPPER", "Cuivre"), VIX = P("VIX", "Peur (VIX)"), PETROLE = P("USOIL", "Pétrole (WTI)"), SP = P("SPX", "S&P 500"), OR = P("XAUUSD", "Or")

/** Moteurs retenus par actif : ceux que la littérature et les banques utilisent, jamais l'actif lui-même. */
function moteurs(sym: string, cls: string): Def[] {
  if (cls === "forex") {
    const a = sym.slice(0, 3), b = sym.slice(3), l: Def[] = [{ nom: `Écart de taux ${a} − ${b}`, unite: "pt", retard: true, src: async () => pairSpread(await marketRates(), a, b)?.series.map((x) => ({ date: x.date, value: x.value })) ?? [] }, VIX]
    if ([a, b].includes("CAD") || [a, b].includes("NOK")) l.push(PETROLE)
    if ([a, b].includes("AUD") || [a, b].includes("NZD")) l.push(CUIVRE)
    if ([a, b].includes("CHF")) l.push(OR)
    if ([a, b].includes("JPY")) l.push(SP)
    return l
  }
  switch (sym) {
    case "XAUUSD": return [REEL, DOLLAR, INFLA, VIX]
    case "XAGUSD": case "PLATINUM": return [OR, CUIVRE, DOLLAR, REEL]
    case "COPPER": return [DOLLAR, CREDIT, REEL, SP]
    case "USOIL": case "UKOIL": return [CUIVRE, DOLLAR, CREDIT]
    case "GER40": case "FRA40": case "STOXX50": return [P("EURUSD", "Euro"), CREDIT, REEL, CUIVRE]
    case "UK100": return [P("GBPUSD", "Livre"), CREDIT, REEL, PETROLE]
    case "JP225": return [P("USDJPY", "Dollar contre yen"), CREDIT, SP]
    case "DXY": return [REEL, CREDIT, VIX]
  }
  if (cls === "crypto") return [P("NAS100", "Nasdaq 100"), DOLLAR, REEL]
  if (cls === "action" || cls === "etf") return [SP, REEL, CREDIT]
  if (cls === "indice") return [REEL, CREDIT, DOLLAR, INFLA]
  return [DOLLAR, CREDIT, CUIVRE]
}

export async function getFairValue(s: string) {
  const r = resolveSymbol(s); if (!r) throw new Error("Symbole inconnu")
  return memo(`jv:${r.symbol}`, 3 * H, async () => {
    const defs = moteurs(r.symbol, r.cls), [y, src] = await Promise.all([clotures(r.symbol), mapLimit(defs, 3, async (d) => ({ d, s: await d.src().catch(() => [] as Pt[]) }))])
    if (y.length < 400) throw new Error("Historique trop court pour calculer une juste valeur.")
    const ok = src.filter((x) => x.s.length >= 40), manque = src.filter((x) => x.s.length < 40).map((x) => x.d.nom)
    const j = justeValeur(y, ok.map(({ d, s }) => ({ nom: d.nom, unite: d.unite, log: d.log, retard: d.retard, s }) as Moteur)); if (!j) throw new Error("Pas assez d'historique commun entre le prix et ses moteurs.")
    return { symbol: r.symbol, name: r.name, decimals: r.decimals ?? 2, cls: r.cls, manque, ...j }
  })
}

const TABLEAU = ["US500", "NAS100", "US30", "GER40", "JP225", "XAUUSD", "XAGUSD", "USOIL", "COPPER", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "BTCUSD"]
/** Juste valeur de tous les marchés suivis, du plus cher au meilleur marché. */
export async function getFairBoard() {
  const l = await mapLimit(TABLEAU, 2, async (s) => { const j = await getFairValue(s).catch(() => null); return j && { symbol: j.symbol, name: j.name, prix: j.maintenant.prix, juste: j.maintenant.juste, ecartPct: j.maintenant.ecartPct, z: j.maintenant.z, r2: j.maintenant.r2, fiabilite: j.fiabilite, epreuve: j.epreuve, moteur: j.moteurs[0]?.nom ?? "", effet: j.moteurs[0]?.effetPct ?? 0, decimals: j.decimals } })
  return { rows: l.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.z - a.z), asOf: new Date().toISOString() }
}

const FACTEURS: { id: string; nom: string; unite: string; diff?: boolean; ech?: number; src: () => Promise<Pt[]> }[] = [
  { id: "taux", nom: "Taux américain à 10 ans", unite: "pb", diff: true, ech: 100, src: () => fred("DGS10") }, { id: "dollar", nom: "Dollar (DXY)", unite: "%", src: () => clotures("DXY") }, { id: "vix", nom: "Peur (VIX)", unite: "pts", diff: true, src: () => clotures("VIX") },
  { id: "petrole", nom: "Pétrole (WTI)", unite: "%", src: () => clotures("USOIL") }, { id: "actions", nom: "S&P 500", unite: "%", src: () => clotures("SPX") }, { id: "credit", nom: "Écart de crédit", unite: "pb", diff: true, ech: 100, src: () => fred("BAA10Y") }, { id: "inflation", nom: "Inflation attendue à 5 ans", unite: "pb", diff: true, ech: 100, src: () => fred("T5YIE") },
]
const EXPOSES = ["US500", "NAS100", "US30", "RUT", "GER40", "UK100", "JP225", "XAUUSD", "XAGUSD", "COPPER", "USOIL", "NATGAS", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "BTCUSD", "XLK", "XLE", "XLF", "XLU"]
/** Variations hebdomadaires de cinq ans des facteurs et des actifs ; les chocs se calculent ensuite dans le navigateur. */
export async function getScenarios(): Promise<Semaines & { manque: string[] }> {
  return memo("scen:v2", 6 * H, async () => {
    const [f, a] = await Promise.all([mapLimit(FACTEURS, 3, async (x) => ({ x, m: semaines(await x.src().catch(() => []), x.diff) })), mapLimit(EXPOSES, 3, async (s) => ({ s, m: semaines(await clotures(s).catch(() => [])) }))])
    const F = f.filter((x) => x.m.size > 150), A = a.filter((x) => x.m.size > 150); if (F.length < 2 || !A.length) throw new Error("Historique des facteurs indisponible.")
    const auj = new Date(); auj.setUTCDate(auj.getUTCDate() - ((auj.getUTCDay() + 6) % 7)); const cette = auj.toISOString().slice(0, 10)
    const dates = [...F[0].m.keys()].filter((d) => d < cette && F.every((x) => x.m.has(d)) && A.every((x) => x.m.has(d))).slice(-260), n = (v: number) => +v.toFixed(3)
    if (dates.length < 100) throw new Error("Pas assez de semaines communes.")
    return { dates, facteurs: F.map(({ x, m }) => ({ id: x.id, nom: x.nom, unite: x.unite, v: dates.map((d) => n(m.get(d)! * (x.ech ?? 1))) })), actifs: A.map(({ s, m }) => ({ sym: s, nom: resolveSymbol(s)?.name ?? s, v: dates.map((d) => n(m.get(d)!)) })), manque: [...f.filter((x) => x.m.size <= 150).map((x) => x.x.nom), ...a.filter((x) => x.m.size <= 150).map((x) => x.s)] }
  })
}

export async function getZones(s: string) {
  const r = resolveSymbol(s); if (!r) throw new Error("Symbole inconnu")
  return memo(`niv:${r.symbol}`, 10 * 60_000, async () => {
    const [court, long] = await Promise.all([getBars(r.symbol, "1d"), dailyHistory(r.symbol).catch(() => ({ bars: [] }))]), b = court.bars; if (b.length < 120) throw new Error("Historique trop court.")
    const a = atr(b, 14)[b.length - 1]!, prix = b[b.length - 1].c, L = long.bars.length > b.length ? long.bars : b
    const Z = zones(reperes(b), a).filter((z) => Math.abs(z.centre - prix) < 8 * a).map((z) => { const d = z.bas > prix ? z.bas - prix : z.haut < prix ? prix - z.haut : 0, sens: 1 | -1 | 0 = z.bas > prix ? 1 : z.haut < prix ? -1 : 0; return { ...z, cote: sens, distPct: (sens * d * 100) / prix, distAtr: d / a, un: sens ? chanceTouche(L, d / a, sens, 1) : 1, cinq: sens ? chanceTouche(L, d / a, sens, 5) : 1 } }).sort((x, y) => y.centre - x.centre)
    const ep = await memo(`nivep:${r.symbol}`, 24 * H, async () => epreuveZones(L))
    return { symbol: r.symbol, name: r.name, decimals: r.decimals ?? 2, prix, atr: a, atrPct: (a / prix) * 100, zones: Z, epreuve: ep, bougies: b.slice(-90).map((x) => [x.o, x.h, x.l, x.c]), source: court.source }
  })
}
