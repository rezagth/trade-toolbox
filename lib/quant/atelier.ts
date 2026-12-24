/**
 * Atelier : backtests instantanés dans le navigateur, avec le code exact du robot (lib/terminal/bot-calc.ts).
 * Prix journaliers Yahoo sur dix ans : la clôture n'est pas celle de 17 h à New York du robot, les résultats sont donc
 * proches mais pas identiques à ceux du labo. Pour décider, le labo fait foi ; l'atelier sert à explorer vite.
 */
import { BOT_RULES, MARKETS, ruleLabel, runRule, type Day, type Rule } from "../terminal/bot-calc"
import { cartesian, STRATEGIES, toBotRule, type ParamDef, type Params } from "../terminal/lab/strategies"
import { marcheAvant, parMois, resume, sharpeDegonfle, surapprentissage, type Resume, type TradeR } from "./calc"

export type MarcheAtelier = { id: string; nom: string; sym: string; sp: number; fin: number; robot: boolean; famille: "Indices" | "Métaux et énergie" | "Forex" }
const SYM: Record<string, [string, MarcheAtelier["famille"]]> = { XAUUSD: ["XAUUSD", "Métaux et énergie"], NSXUSD: ["NAS100", "Indices"], SPXUSD: ["US500", "Indices"], GBPUSD: ["GBPUSD", "Forex"], EURUSD: ["EURUSD", "Forex"], UKXGBP: ["UK100", "Indices"], JPXJPY: ["JP225", "Indices"], XAGUSD: ["XAGUSD", "Métaux et énergie"], BCOUSD: ["UKOIL", "Métaux et énergie"], USDJPY: ["USDJPY", "Forex"], EURJPY: ["EURJPY", "Forex"], GBPJPY: ["GBPJPY", "Forex"], CHFJPY: ["CHFJPY", "Forex"], EURGBP: ["EURGBP", "Forex"] }
/** Les 14 marchés du robot avec ses frais, plus quelques autres. */
export const MARCHES_ATELIER: MarcheAtelier[] = [
  ...MARKETS.map((m) => ({ id: m.key, nom: m.name, sym: SYM[m.key][0], famille: SYM[m.key][1], sp: m.sp, fin: m.fin, robot: true })),
  { id: "US30", nom: "Dow Jones", sym: "US30", sp: 3, fin: 0.05, robot: false, famille: "Indices" }, { id: "GER40", nom: "DAX", sym: "GER40", sp: 1.5, fin: 0.05, robot: false, famille: "Indices" }, { id: "RUT", nom: "Russell 2000", sym: "RUT", sp: 0.6, fin: 0.05, robot: false, famille: "Indices" },
  { id: "USOIL", nom: "Pétrole WTI", sym: "USOIL", sp: 0.03, fin: 0.05, robot: false, famille: "Métaux et énergie" }, { id: "AUDUSD", nom: "AUDUSD", sym: "AUDUSD", sp: 0.00012, fin: 0.02, robot: false, famille: "Forex" }, { id: "USDCAD", nom: "USDCAD", sym: "USDCAD", sp: 0.00016, fin: 0.02, robot: false, famille: "Forex" },
]
/** Règles essayables ici : celles du robot, avec les réglages du labo, plus le suivi de tendance. */
export const REGLES: { id: string; nom: string; famille: string; aide: string; params: ParamDef[] }[] = [
  ...STRATEGIES.filter((s) => s.bot).map((s) => ({ id: s.id, nom: s.name, famille: s.family, aide: s.help, params: s.params })),
  { id: "trend", nom: "Suivi de tendance", famille: "Tendance", aide: "Achat sur cassure du plus haut de N jours au-dessus de la MM200, stop suiveur en ATR 20 jours, sans objectif. C'est la règle de tendance du robot.", params: [{ key: "N", label: "Plus haut de N jours", type: "int", min: 10, max: 120, step: 5, defaults: [20, 40, 55] }, { key: "k", label: "Stop suiveur (× ATR 20 j)", type: "float", min: 1, max: 8, step: 0.5, defaults: [2, 3, 5] }] },
]
/** Réglages proposés par défaut pour une règle (toutes les combinaisons des valeurs du labo). */
export const grille = (ps: ParamDef[], choix?: Record<string, (number | string | boolean)[]>): Params[] => cartesian(Object.fromEntries(ps.map((p) => [p.key, choix?.[p.key]?.length ? choix[p.key] : p.defaults])))
export const regleDe = (id: string, p: Params): Rule | null => (id === "trend" ? { kind: "trend", N: Number(p.N), k: Number(p.k) } : toBotRule(id, p))

export const joue = (D: Day[], r: Rule, m: Pick<MarcheAtelier, "id" | "sp" | "fin">, frais = 1): TradeR[] => (D.length < 260 ? [] : runRule(D, r, m.sp * frais, m.fin * frais, "", m.id).filter((t) => !t.open).map((t) => ({ r: t.r, entree: t.entryDate, sortie: t.exitDate!, m: m.id })))

export type Essai = { p: Params; label: string; trades: TradeR[]; conception: Resume; h1: Resume; h2: Resume; mois: number[] }
export type Epreuve = { nom: string; ok: boolean | null; valeur: string; quoi: string }
/** Part de l'historique réservée à la conception ; le reste ne se regarde qu'une fois, sur le réglage choisi. */
export const PART = 0.65
export function bornes(D: Record<string, Day[]>, ids: string[]) { const l = ids.map((i) => D[i]).filter((d) => d?.length > 260), de = l.map((d) => d[200].date).sort()[0], a = l.map((d) => d[d.length - 1].date).sort().at(-1)!; const c = new Date(Date.parse(de) + (Date.parse(a) - Date.parse(de)) * PART).toISOString().slice(0, 10); return { de, a, coupe: c, milieu: new Date((Date.parse(de) + Date.parse(c)) / 2).toISOString().slice(0, 10) } }

export function essai(p: Params, label: string, trades: TradeR[], b: ReturnType<typeof bornes>): Essai {
  const c = trades.filter((t) => t.sortie < b.coupe)
  return { p, label, trades, conception: resume(c, b.de, b.coupe), h1: resume(c.filter((t) => t.sortie < b.milieu), b.de, b.milieu), h2: resume(c.filter((t) => t.sortie >= b.milieu), b.milieu, b.coupe), mois: parMois(c, b.de, b.coupe).slice(0, -1).map((x) => x.r) }
}

const f1 = (v: number, d = 2) => v.toFixed(d).replace(".", ",")
/** Les épreuves qu'un réglage doit passer avant de mériter un test au labo. `double` : même réglage avec des frais doublés. */
export function epreuves(l: Essai[], i: number, b: ReturnType<typeof bornes>, double: TradeR[] | null, essaisAvant = 0): { liste: Epreuve[]; dsr: ReturnType<typeof sharpeDegonfle>; pbo: ReturnType<typeof surapprentissage>; wf: ReturnType<typeof marcheAvant>; note: number; sur: number } {
  const e = l[i], sr = (x: number[]) => { const n = x.length, m = x.reduce((a, c) => a + c, 0) / n, s = Math.sqrt(x.reduce((a, c) => a + (c - m) ** 2, 0) / (n - 1)); return s > 0 ? m / s : 0 }
  const dsr = sharpeDegonfle(e.mois, l.map((x) => sr(x.mois)), l.length + essaisAvant), pbo = surapprentissage(l.map((x) => x.mois)), wf = marcheAvant(l.map((x) => x.trades.filter((t) => t.sortie < b.coupe)), b.de, b.coupe), part = l.filter((x) => (x.conception.total ?? 0) > 0).length / l.length, d2 = double ? resume(double.filter((t) => t.sortie < b.coupe), b.de, b.coupe) : null, wr = resume(wf.trades, wf.plis[0].de, b.coupe)
  const liste: Epreuve[] = [
    { nom: "Assez de trades", ok: e.conception.n >= 100, valeur: `${e.conception.n}`, quoi: "Sous 100 trades, la moyenne ne veut presque rien dire." },
    { nom: "Gagnant sur les deux moitiés", ok: (e.h1.esp ?? -1) > 0 && (e.h2.esp ?? -1) > 0, valeur: `${f1(e.h1.esp ?? 0)} puis ${f1(e.h2.esp ?? 0)} R`, quoi: "Un avantage réel ne dépend pas d'une seule période." },
    { nom: "Les réglages voisins gagnent aussi", ok: l.length < 3 ? null : part >= 0.6, valeur: l.length < 3 ? "trop peu de réglages" : `${Math.round(part * 100)} % gagnants`, quoi: "Si seul un réglage précis marche, c'est de la chance." },
    { nom: "Mieux que le hasard", ok: dsr ? dsr.dsr >= 0.95 : null, valeur: dsr ? `${Math.round(dsr.dsr * 100)} %` : "pas calculable", quoi: `Sharpe dégonflé : probabilité que l'avantage dépasse le meilleur coup de chance attendu après ${l.length + essaisAvant} essais. Il faut 95 %.` },
    { nom: "Peu de surapprentissage", ok: pbo ? pbo.pbo <= 0.3 : null, valeur: pbo ? `${Math.round(pbo.pbo * 100)} %` : "il faut 4 réglages", quoi: "Probabilité que le meilleur réglage du passé soit ensuite moins bon que la moitié des autres. 50 % : choisir ne sert à rien." },
    { nom: "Tient en marche avant", ok: wr.n < 20 ? null : (wr.esp ?? -1) > 0, valeur: wr.n < 20 ? "trop peu de trades" : `${f1(wr.esp ?? 0)} R par trade`, quoi: "On choisit le réglage avec le passé seulement, puis on mesure la suite, cinq fois." },
    { nom: "Survit à des frais doublés", ok: d2 ? (d2.esp ?? -1) > 0 : null, valeur: d2 ? `${f1(d2.esp ?? 0)} R par trade` : "–", quoi: "Les vrais frais et le glissement sont souvent pires que prévu." },
  ]
  const j = liste.filter((x) => x.ok != null); return { liste, dsr, pbo, wf, note: j.filter((x) => x.ok).length, sur: j.length }
}

/** Les 35 règles du robot rejouées sur les prix chargés. */
export function robotComplet(D: Record<string, Day[]>, frais = 1) {
  return BOT_RULES.flatMap((b) => { const m = MARCHES_ATELIER.find((x) => x.id === b.market)!, d = D[b.market]; return d ? [{ marche: m, label: ruleLabel(b.rule), kind: b.rule.kind, ref: b.exp, trades: joue(d, b.rule, m, frais) }] : [] })
}
