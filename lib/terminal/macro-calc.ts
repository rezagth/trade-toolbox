/** Calculs macro purs : lecture des séries FRED, transformations, régime macro, indice COT. */

export type Obs = { date: string; value: number }
export type Transform = "level" | "yoy" | "mom" | "diff" | "qoqAnn"

export type IndicatorDef = {
  id: string
  label: string
  group: string
  unit: string
  tf: Transform
  /** +1 : une hausse est favorable à l'économie et aux actifs risqués ; −1 : défavorable ; 0 : neutre */
  good: 1 | -1 | 0
  decimals?: number
}

export const INDICATORS: IndicatorDef[] = [
  { id: "DFF", label: "Taux directeur Fed (effectif)", group: "Banques centrales", unit: "%", tf: "level", good: 0 },
  { id: "ECBDFR", label: "BCE : taux de dépôt", group: "Banques centrales", unit: "%", tf: "level", good: 0 },
  { id: "IUDSOIA", label: "BoE : SONIA", group: "Banques centrales", unit: "%", tf: "level", good: 0 },
  { id: "WALCL", label: "Bilan de la Fed", group: "Banques centrales", unit: "% a/a", tf: "yoy", good: 1, decimals: 1 },
  { id: "CPIAUCSL", label: "Inflation CPI", group: "Inflation", unit: "% a/a", tf: "yoy", good: -1 },
  { id: "CPILFESL", label: "Inflation CPI sous-jacente", group: "Inflation", unit: "% a/a", tf: "yoy", good: -1 },
  { id: "PCEPILFE", label: "PCE sous-jacent (cible Fed)", group: "Inflation", unit: "% a/a", tf: "yoy", good: -1 },
  { id: "T10YIE", label: "Inflation anticipée 10 ans", group: "Inflation", unit: "%", tf: "level", good: -1 },
  { id: "T5YIFR", label: "Inflation anticipée 5 ans dans 5 ans", group: "Inflation", unit: "%", tf: "level", good: -1 },
  { id: "UNRATE", label: "Taux de chômage", group: "Emploi", unit: "%", tf: "level", good: -1, decimals: 1 },
  { id: "PAYEMS", label: "Créations d'emplois (NFP)", group: "Emploi", unit: "k", tf: "diff", good: 1, decimals: 0 },
  { id: "ICSA", label: "Inscriptions hebdo au chômage", group: "Emploi", unit: "k", tf: "level", good: -1, decimals: 0 },
  { id: "JTSJOL", label: "Offres d'emploi (JOLTS)", group: "Emploi", unit: "M", tf: "level", good: 1, decimals: 2 },
  { id: "GDPC1", label: "PIB réel (trimestre annualisé)", group: "Croissance", unit: "%", tf: "qoqAnn", good: 1, decimals: 1 },
  { id: "INDPRO", label: "Production industrielle", group: "Croissance", unit: "% a/a", tf: "yoy", good: 1, decimals: 1 },
  { id: "RSAFS", label: "Ventes au détail", group: "Croissance", unit: "% m/m", tf: "mom", good: 1, decimals: 1 },
  { id: "UMCSENT", label: "Confiance des ménages (Michigan)", group: "Croissance", unit: "pts", tf: "level", good: 1, decimals: 1 },
  { id: "HOUST", label: "Mises en chantier", group: "Croissance", unit: "k", tf: "level", good: 1, decimals: 0 },
  { id: "NFCI", label: "Conditions financières (NFCI)", group: "Marchés et crédit", unit: "", tf: "level", good: -1, decimals: 3 },
  { id: "BAMLH0A0HYM2", label: "Écart de crédit high yield", group: "Marchés et crédit", unit: "%", tf: "level", good: -1 },
  { id: "VIXCLS", label: "VIX (clôture)", group: "Marchés et crédit", unit: "", tf: "level", good: -1 },
  { id: "DTWEXBGS", label: "Dollar large (Fed)", group: "Marchés et crédit", unit: "", tf: "level", good: 0, decimals: 1 },
  { id: "MORTGAGE30US", label: "Taux immobilier 30 ans", group: "Marchés et crédit", unit: "%", tf: "level", good: -1 },
  { id: "M2SL", label: "Masse monétaire M2", group: "Marchés et crédit", unit: "% a/a", tf: "yoy", good: 1, decimals: 1 },
  { id: "DGS2", label: "Taux US 2 ans", group: "Taux", unit: "%", tf: "level", good: 0 },
  { id: "DGS10", label: "Taux US 10 ans", group: "Taux", unit: "%", tf: "level", good: 0 },
  { id: "DGS30", label: "Taux US 30 ans", group: "Taux", unit: "%", tf: "level", good: 0 },
  { id: "T10Y2Y", label: "Pente 10 ans − 2 ans", group: "Taux", unit: "pts", tf: "level", good: 1 },
  { id: "T10Y3M", label: "Pente 10 ans − 3 mois", group: "Taux", unit: "pts", tf: "level", good: 1 },
  { id: "DFII10", label: "Taux réel 10 ans (TIPS)", group: "Taux", unit: "%", tf: "level", good: -1 },
]

export const CURVE: { id: string; label: string; years: number }[] = [
  { id: "DGS1MO", label: "1M", years: 1 / 12 }, { id: "DGS3MO", label: "3M", years: 0.25 }, { id: "DGS6MO", label: "6M", years: 0.5 },
  { id: "DGS1", label: "1A", years: 1 }, { id: "DGS2", label: "2A", years: 2 }, { id: "DGS3", label: "3A", years: 3 }, { id: "DGS5", label: "5A", years: 5 },
  { id: "DGS7", label: "7A", years: 7 }, { id: "DGS10", label: "10A", years: 10 }, { id: "DGS20", label: "20A", years: 20 }, { id: "DGS30", label: "30A", years: 30 },
]

/** CSV FRED (« observation_date,SERIE ») → observations numériques, valeurs manquantes (« . » ou vide) ignorées. */
export function parseFredCsv(csv: string): Obs[] {
  const out: Obs[] = []
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const [date, raw] = line.split(",")
    const v = parseFloat(raw)
    if (date && Number.isFinite(v)) out.push({ date, value: v })
  }
  return out
}

/** Valeur la plus proche à une date (au plus tard cette date). */
function atOrBefore(obs: Obs[], date: string): Obs | null {
  let lo = 0, hi = obs.length - 1, best: Obs | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (obs[mid].date <= date) { best = obs[mid]; lo = mid + 1 } else hi = mid - 1
  }
  return best
}

const shift = (date: string, days: number) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10)

/** Applique la transformation : série transformée alignée sur les dates d'origine. */
export function transform(obs: Obs[], tf: Transform): Obs[] {
  if (tf === "level") return obs
  const out: Obs[] = []
  for (let i = 1; i < obs.length; i++) {
    const o = obs[i]
    if (tf === "yoy") {
      const a = atOrBefore(obs, shift(o.date, 360))
      if (a && a.value && Date.parse(o.date) - Date.parse(a.date) > 300 * 86_400_000) out.push({ date: o.date, value: (o.value / a.value - 1) * 100 })
    } else if (tf === "mom") out.push({ date: o.date, value: obs[i - 1].value ? (o.value / obs[i - 1].value - 1) * 100 : 0 })
    else if (tf === "diff") out.push({ date: o.date, value: o.value - obs[i - 1].value })
    else if (tf === "qoqAnn") out.push({ date: o.date, value: obs[i - 1].value ? ((o.value / obs[i - 1].value) ** 4 - 1) * 100 : 0 })
  }
  return out
}

export type IndicatorValue = IndicatorDef & {
  value: number | null
  prev: number | null
  date: string | null
  yearAgo: number | null
  spark: number[]
  /** +1 l'évolution récente est favorable, −1 défavorable, 0 neutre */
  tone: 1 | -1 | 0
}

export function summarize(def: IndicatorDef, raw: Obs[]): IndicatorValue {
  const s = transform(raw, def.tf)
  const last = s.at(-1), prev = s.at(-2)
  const yearAgo = last ? atOrBefore(s, shift(last.date, 365)) : null
  // Aperçu : un point par mois environ, 24 points
  const spark: number[] = []
  if (last) for (let k = 23; k >= 0; k--) { const o = atOrBefore(s, shift(last.date, k * 30.4)); if (o) spark.push(o.value) }
  const delta = last && prev ? last.value - prev.value : 0
  const tone = def.good === 0 || Math.abs(delta) < 1e-9 ? 0 : ((Math.sign(delta) * def.good) as 1 | -1)
  return { ...def, value: last?.value ?? null, prev: prev?.value ?? null, date: last?.date ?? null, yearAgo: yearAgo?.value ?? null, spark, tone }
}

/** Valeur à une date donnée (courbe des taux passée). */
export function valueAt(obs: Obs[], date: string) {
  return atOrBefore(obs, date)?.value ?? null
}

export type Regime = {
  name: "Goldilocks" | "Reflation" | "Stagflation" | "Désinflation"
  growth: number
  inflation: number
  text: string
  favors: string[]
  avoid: string[]
}

/**
 * Régime macro à partir de la tendance sur 3 mois de la croissance (production industrielle a/a)
 * et de l'inflation (CPI a/a) : les quatre quadrants classiques.
 */
export function macroRegime(growthYoY: Obs[], inflYoY: Obs[]): Regime | null {
  const d = (s: Obs[]) => {
    const l = s.at(-1)
    if (!l) return null
    const a = atOrBefore(s, shift(l.date, 90))
    return a ? l.value - a.value : null
  }
  const g = d(growthYoY), i = d(inflYoY)
  if (g == null || i == null) return null
  if (g >= 0 && i < 0) return { name: "Goldilocks", growth: g, inflation: i, text: "Croissance qui accélère et inflation qui ralentit.", favors: ["Actions de croissance (tech)", "Obligations", "Crédit"], avoid: ["Dollar", "Matières premières"] }
  if (g >= 0 && i >= 0) return { name: "Reflation", growth: g, inflation: i, text: "Croissance et inflation en hausse.", favors: ["Matières premières", "Actions cycliques et valeur", "Devises pro-cycliques (AUD, CAD)"], avoid: ["Obligations longues"] }
  if (g < 0 && i >= 0) return { name: "Stagflation", growth: g, inflation: i, text: "Croissance qui ralentit avec une inflation qui monte.", favors: ["Or", "Dollar", "Énergie", "Liquidités"], avoid: ["Actions de croissance", "Obligations longues"] }
  return { name: "Désinflation", growth: g, inflation: i, text: "Croissance et inflation en baisse : ralentissement.", favors: ["Obligations longues", "Valeurs défensives", "Yen, franc suisse"], avoid: ["Matières premières", "Actions cycliques"] }
}

export type CotRow = { date: string; long: number; short: number; oi: number; commLong: number; commShort: number }

export function cotSummary(rows: CotRow[]) {
  const s = [...rows].sort((a, b) => a.date.localeCompare(b.date))
  const nets = s.map((r) => r.long - r.short)
  const last = s.at(-1)
  if (!last) return null
  const net = nets.at(-1)!, prevNet = nets.at(-2) ?? net
  const win = nets.slice(-156)
  const min = Math.min(...win), max = Math.max(...win)
  const index = max === min ? 50 : ((net - min) / (max - min)) * 100
  return {
    date: last.date,
    net,
    change: net - prevNet,
    longPct: last.long + last.short ? (last.long / (last.long + last.short)) * 100 : 50,
    netPctOI: last.oi ? (net / last.oi) * 100 : 0,
    commNet: last.commLong - last.commShort,
    index,
    extreme: index >= 90 ? "Spéculateurs très acheteurs (risque de retournement)" : index <= 10 ? "Spéculateurs très vendeurs (risque de retournement)" : null,
    history: nets.slice(-52),
  }
}
