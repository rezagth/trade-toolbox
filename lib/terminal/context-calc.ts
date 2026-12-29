/** Volets macro et géopolitique de la fiche d'un actif : quels pays, quels thèmes, quels détroits le concernent (sans réseau). */
import { CHOKEPOINTS, GPR_COUNTRIES } from "./geo2-calc"
import { GEO_THEMES } from "./world-calc"

const CCY_ISO: Record<string, string[]> = { USD: ["USA"], EUR: ["DEU", "FRA", "ITA", "ESP"], GBP: ["GBR"], JPY: ["JPN"], CHF: ["CHE"], CAD: ["CAN"], AUD: ["AUS"], NZD: [], CNY: ["CHN"], SEK: ["SWE"], NOK: ["NOR"] }
/** Actifs qui réagissent au même risque : l'indice et son contrat, le WTI et le Brent. */
const SAME: string[][] = [["SPX", "US500", "US30", "DJIA", "COMP", "RUT"], ["USOIL", "UKOIL"], ["GER40", "STOXX50", "FRA40"], ["XAUUSD", "XAGUSD", "GC"]]
export const kin = (s: string) => SAME.find((g) => g.includes(s)) ?? [s]
const EXTRA: Record<string, string[]> = { XAUUSD: ["USA", "CHN", "RUS", "ISR"], XAGUSD: ["USA", "MEX", "CHN"], USOIL: ["SAU", "RUS", "USA", "VEN"], UKOIL: ["SAU", "RUS", "NOR"], NATGAS: ["USA", "RUS", "UKR"], NAS100: ["USA", "TWN", "CHN"], US500: ["USA", "CHN"], SPX: ["USA", "CHN"], US30: ["USA", "CHN"] }

export function exposures(symbol: string, currencies: string[]) {
  const k = kin(symbol)
  const iso = [...new Set([...(EXTRA[symbol] ?? []), ...currencies.flatMap((c) => CCY_ISO[c] ?? []), ...GPR_COUNTRIES.filter((c) => c.assets.some((a) => a.symbol === symbol)).map((c) => c.iso)])].slice(0, 6)
  const themes = GEO_THEMES.flatMap((t) => { const a = t.assets.find((x) => x.symbol === symbol) ?? t.assets.find((x) => k.includes(x.symbol)); return a ? [{ id: t.id, label: t.label, dir: a.dir, why: a.why }] : [] })
  const chokes = CHOKEPOINTS.flatMap((c) => { const a = c.assets.find((x) => x.symbol === symbol) ?? c.assets.find((x) => k.includes(x.symbol)); return a ? [{ id: c.id, name: c.name, why: a.why }] : [] })
  return { iso, themes, chokes }
}

export type EcoRow = { ccy: string; name: string; flag: string; rate: number | null; realRate: number | null; cpi: number | null; unemployment: number | null; uneChg6m: number | null; gdp: number | null; cliChg3m: number | null; debt: number | null }
/** Lignes comparées ; `sens` : 1 si une valeur plus haute soutient la devise, -1 si elle lui nuit. Un écart trop faible ne donne d'avantage à personne. */
const LINES: { key: keyof EcoRow; label: string; unit: string; dec: number; sens: 1 | -1 | 0; min: number }[] = [
  { key: "rate", label: "Taux directeur", unit: "%", dec: 2, sens: 1, min: 0.25 }, { key: "realRate", label: "Taux réel (taux moins inflation)", unit: "%", dec: 2, sens: 1, min: 0.25 },
  { key: "cpi", label: "Inflation sur un an", unit: "%", dec: 1, sens: 0, min: 0 }, { key: "gdp", label: "Croissance sur un an", unit: "%", dec: 1, sens: 1, min: 0.3 },
  { key: "unemployment", label: "Chômage", unit: "%", dec: 1, sens: 0, min: 0 }, { key: "uneChg6m", label: "Chômage sur 6 mois", unit: "pt", dec: 1, sens: -1, min: 0.2 },
  { key: "cliChg3m", label: "Indicateur avancé sur 3 mois", unit: "pt", dec: 2, sens: 1, min: 0.1 }, { key: "debt", label: "Dette publique, en % du PIB", unit: "%", dec: 0, sens: 0, min: 0 },
]
export function compareEconomies(a: EcoRow | null, b: EcoRow | null) {
  const lines = LINES.map((l) => {
    const x = (a?.[l.key] as number | null | undefined) ?? null, y = (b?.[l.key] as number | null | undefined) ?? null
    const adv = a && b && l.sens && x != null && y != null && Math.abs(x - y) >= l.min ? ((x - y) * l.sens > 0 ? a.ccy : b.ccy) : null
    return { label: l.label, unit: l.unit, dec: l.dec, a: x, b: y, adv }
  }).filter((l) => l.a != null || l.b != null)
  const n = (c: string | undefined) => lines.filter((l) => l.adv && l.adv === c).length, na = n(a?.ccy), nb = n(b?.ccy)
  return { lines, reading: !a || !b ? null : na === nb ? `Avantages partagés entre ${a.ccy} et ${b.ccy} (${na} chacun)` : `Avantage à ${na > nb ? a.ccy : b.ccy} : ${Math.max(na, nb)} mesure${Math.max(na, nb) > 1 ? "s" : ""} contre ${Math.min(na, nb)}` }
}

// ─── Nature d'une nouvelle ──────────────────────────────────────────────────
export type NewsKind = "militaire" | "énergie" | "cyber" | "commerce" | "politique" | "économie" | "autre"
const KINDS: [NewsKind, RegExp][] = [
  ["cyber", /\b(cyber\w*|ransomware|hack(ed|ers?|ing)?|data breach|malware)\b/i],
  ["commerce", /\b(tariffs?|sanctions?|embargo|export (controls?|curbs?|ban)|trade (war|deal|talks|truce)|customs duties)\b/i],
  ["militaire", /\b(war|strikes?(?! (?:by|over) (?:workers|unions?|pay))|airstrikes?|missiles?|drones?|troops|military|army|navy|ceasefire|invasion|attacks?|bomb\w*|nato|hostages?|shelling)\b/i],
  ["énergie", /\b(oil|crude|opec\+?|gas|lng|pipelines?|refiner(y|ies)|power grid|nuclear plant)\b/i],
  ["politique", /\b(elections?|vote[sd]?|president|prime minister|parliament|congress|senate|coalition|protests?|coup|resign\w*|impeach\w*|government|summit)\b/i],
  ["économie", /\b(inflation|rates?|central bank|fed|ecb|economy|economic|gdp|jobs|unemployment|stocks?|markets?|bonds?|yields?|currency|dollar|yen|euro|earnings|budget|debt)\b/i],
]
export const newsKind = (title: string): NewsKind => KINDS.find(([, re]) => re.test(title))?.[0] ?? "autre"
export const KIND_COLOR: Record<NewsKind, string> = { militaire: "#ff5a5f", énergie: "#ffb020", cyber: "#4fd1ff", commerce: "#ff7ad9", politique: "#ffe066", économie: "#4fd08a", autre: "#9aa4b2" }
/** Nature dominante des titres qui citent chaque pays (pour colorer la carte). */
export function kindByCountry(items: { countries: string[]; kind: NewsKind }[]) {
  const n: Record<string, Partial<Record<NewsKind, number>>> = {}
  for (const i of items) if (i.kind !== "autre") for (const c of i.countries) { (n[c] ??= {})[i.kind] = (n[c][i.kind] ?? 0) + 1 }
  return Object.fromEntries(Object.entries(n).map(([c, k]) => [c, Object.entries(k).sort((a, b) => b[1] - a[1])[0][0] as NewsKind]))
}
