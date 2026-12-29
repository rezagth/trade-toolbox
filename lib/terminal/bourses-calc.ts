/** Bourses mondiales : indices par région, performance en monnaie locale et en dollars, mouvement comparé à l'habitude. */
import { dailySigma } from "./intel-calc"

/** `fx` : paire qui convertit en dollars ; `inv` quand la devise est au dénominateur (USDJPY). `iso` : pays colorés sur la carte. */
export type Bourse = { symbol: string; label: string; region: "Amériques" | "Europe et Moyen-Orient" | "Asie et Pacifique"; iso: string[]; fx?: string; inv?: boolean; etf?: boolean }
const A = "Amériques", E = "Europe et Moyen-Orient", P = "Asie et Pacifique"
export const BOURSES: Bourse[] = [
  { symbol: "SPX", label: "S&P 500", region: A, iso: ["USA"] }, { symbol: "DJIA", label: "Dow Jones", region: A, iso: [] }, { symbol: "COMP", label: "Nasdaq Composite", region: A, iso: [] },
  { symbol: "TSX", label: "S&P/TSX (Canada)", region: A, iso: ["CAN"], fx: "USDCAD", inv: true }, { symbol: "IPC", label: "IPC (Mexique)", region: A, iso: ["MEX"], fx: "USDMXN", inv: true }, { symbol: "IBOV", label: "Bovespa (Brésil)", region: A, iso: ["BRA"], fx: "USDBRL", inv: true },
  { symbol: "ARGT", label: "Argentine", region: A, iso: ["ARG"], etf: true }, { symbol: "ECH", label: "Chili", region: A, iso: ["CHL"], etf: true }, { symbol: "EPU", label: "Pérou", region: A, iso: ["PER"], etf: true },
  { symbol: "STOXX50", label: "Euro Stoxx 50", region: E, iso: [], fx: "EURUSD" }, { symbol: "UK100", label: "FTSE 100", region: E, iso: ["GBR"], fx: "GBPUSD" }, { symbol: "FRA40", label: "CAC 40", region: E, iso: ["FRA"], fx: "EURUSD" }, { symbol: "GER40", label: "DAX", region: E, iso: ["DEU"], fx: "EURUSD" },
  { symbol: "IBEX35", label: "IBEX 35 (Espagne)", region: E, iso: ["ESP"], fx: "EURUSD" }, { symbol: "MIB40", label: "FTSE MIB (Italie)", region: E, iso: ["ITA"], fx: "EURUSD" }, { symbol: "AEX25", label: "AEX (Pays-Bas)", region: E, iso: ["NLD"], fx: "EURUSD" }, { symbol: "BEL20", label: "BEL 20 (Belgique)", region: E, iso: ["BEL"], fx: "EURUSD" },
  { symbol: "CH20", label: "SMI (Suisse)", region: E, iso: ["CHE"], fx: "USDCHF", inv: true }, { symbol: "OMXS30", label: "OMX Stockholm 30", region: E, iso: ["SWE"], fx: "USDSEK", inv: true },
  { symbol: "EPOL", label: "Pologne", region: E, iso: ["POL"], etf: true }, { symbol: "TUR", label: "Turquie", region: E, iso: ["TUR"], etf: true }, { symbol: "EIS", label: "Israël", region: E, iso: ["ISR"], etf: true }, { symbol: "KSA", label: "Arabie saoudite", region: E, iso: ["SAU"], etf: true }, { symbol: "EZA", label: "Afrique du Sud", region: E, iso: ["ZAF"], etf: true },
  { symbol: "JP225", label: "Nikkei 225", region: P, iso: ["JPN"], fx: "USDJPY", inv: true }, { symbol: "HK50", label: "Hang Seng", region: P, iso: ["HKG"], fx: "USDHKD", inv: true }, { symbol: "SSEC", label: "Shanghai Composite", region: P, iso: ["CHN"], fx: "USDCNY", inv: true }, { symbol: "KOSPI", label: "KOSPI (Corée du Sud)", region: P, iso: ["KOR"], fx: "USDKRW", inv: true },
  { symbol: "TAIEX", label: "TAIEX (Taïwan)", region: P, iso: ["TWN"], fx: "USDTWD", inv: true }, { symbol: "NIFTY50", label: "Nifty 50 (Inde)", region: P, iso: ["IND"], fx: "USDINR", inv: true }, { symbol: "AUS200", label: "ASX 200 (Australie)", region: P, iso: ["AUS"], fx: "AUDUSD" },
  { symbol: "EIDO", label: "Indonésie", region: P, iso: ["IDN"], etf: true }, { symbol: "EWM", label: "Malaisie", region: P, iso: ["MYS"], etf: true }, { symbol: "THD", label: "Thaïlande", region: P, iso: ["THA"], etf: true },
]

export type DayClose = { d: string; c: number }
const lastBefore = (s: DayClose[], d: string) => { for (let i = s.length - 1; i >= 0; i--) if (s[i].d <= d) return s[i].c; return null }

export function bourseStats(s: DayClose[], fx: DayClose[] | null, inv = false) {
  if (s.length < 2) return null
  const l = s.at(-1)!, p = s.at(-2)!, chgPct = p.c > 0 ? (l.c / p.c - 1) * 100 : null, sig = dailySigma(s.map((x) => x.c))
  // Référence : dernière clôture de l'année précédente
  const ref = `${Number(l.d.slice(0, 4)) - 1}-12-31`, base = lastBefore(s, ref), ytd = base ? (l.c / base - 1) * 100 : null
  let ytdUsd: number | null = null
  if (fx && ytd != null) { const a = lastBefore(fx, ref), b = lastBefore(fx, l.d); if (a && b) ytdUsd = ((1 + ytd / 100) * (inv ? a / b : b / a) - 1) * 100 }
  return { date: l.d, value: l.c, chg: l.c - p.c, chgPct, ytd, ytdUsd, sigma: chgPct != null && sig ? chgPct / sig : null, spark: s.slice(-22).map((x) => x.c) }
}

/** Échelle de la carte et des barres : rouge à -2 %, vert à +2 %, gris autour de zéro. */
export function moveColor(v: number | null | undefined, scale = 2) {
  if (v == null) return "#1b1e22"
  const a = Math.min(1, Math.abs(v) / scale)
  if (Math.abs(v) < 0.05) return "#4a4f57"
  const mix = (x: number[], y: number[]) => `rgb(${x.map((n, i) => Math.round(n + (y[i] - n) * a)).join(",")})`
  return v > 0 ? mix([30, 58, 44], [40, 200, 112]) : mix([66, 32, 36], [238, 58, 64])
}
