/**
 * Test sans argent n° 2 : IBS sur 99 grosses actions US (calculs purs, testés).
 * Règle (recherche v12, candidat « MR IBS | stocks | ibs<0.1 libre stop2 ») : achat à la clôture quand la clôture est dans
 * les 10 % bas de la bougie du jour (IBS < 0,1), sans filtre de tendance ; stop 2 ATR(10) ; sortie à la clôture qui dépasse
 * le plus haut de la veille, 10 jours au plus. Même code que le robot (runRule « ibs »).
 */
import { runRule, summary, type Day, type Rule, type Trade } from "./bot-calc"

export const STOCK_RULE: Rule = { kind: "ibs", th: 0.1, trend: false, k: 2 }
export const STOCK_SPREAD = 0.001          // 0,10 % du prix, payé une fois par trade (comme la recherche)
export const STOCK_FIN = (0.04 + 0.025) * 360 / 252   // financement CFD : taux court ≈ 4 % + 2,5 %/an, compté par séance

/** Les 99 grosses valeurs réellement testées par la recherche (data_v12.STOCKS sans BK, absente des données), écrites comme le terminal les reconnaît. */
export const STOCKS = `AAPL MSFT NVDA AMZN GOOGL META BRK.B TSLA AVGO JPM LLY V UNH XOM MA JNJ PG HD COST ABBV MRK CVX KO PEP WMT BAC
ORCL CRM ADBE AMD NFLX TMO CSCO ACN MCD ABT LIN DHR WFC TXN DIS PM VZ INTU AMGN CMCSA NEE IBM QCOM CAT GE UNP LOW HON SPGI
RTX AXP GS BKNG ISRG MS BLK PFE T SBUX ELV MDT DE LMT PLD GILD ADP MDLZ C SCHW CVS BMY MO TJX SO DUK CL MMM USB GD EMR
NKE UPS COP AMT CI MET AIG F GM INTC COF FDX TGT`.split(/\s+/)

/** Repère du backtest (2018-2026, déjà vu par la recherche : à lire comme un ordre de grandeur, pas une promesse). */
export const STOCK_REF = { tradesPerMonth: 167, exp: 0.026, rPerMonth: 4.3, riskEqualRPerMonth: 0.95, period: "2018-2026" }

type Bar = { t: number; o: number; h: number; l: number; c: number }

const nyDate = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms))
const nyMinutes = (ms: number) => {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms))
  return Number(p.find((x) => x.type === "hour")!.value) * 60 + Number(p.find((x) => x.type === "minute")!.value)
}

/** Bougies journalières Yahoo → jours complets (la séance du jour est écartée avant 16 h 20 à New York). */
export function toDays(bars: Bar[], now = Date.now()): Day[] {
  const today = nyDate(now)
  const done = nyMinutes(now) >= 16 * 60 + 20
  const days = bars.filter((b) => b.c > 0 && b.h >= b.l).map((b) => ({ date: nyDate(b.t * 1000), o: b.o, h: b.h, l: b.l, c: b.c }))
  const seen = new Set<string>()
  return days.filter((d) => (d.date < today || done) && !seen.has(d.date) && seen.add(d.date)).sort((a, z) => a.date.localeCompare(z.date))
}

/** Écart achat/vente en unités de prix pour une action (0,10 % de la clôture médiane des 60 dernières séances). */
export function stockSpread(days: Day[]): number {
  const c = days.slice(-60).map((d) => d.c).sort((a, b) => a - b)
  return c.length ? c[Math.floor(c.length / 2)] * STOCK_SPREAD : 0
}

export function stockTrades(symbol: string, days: Day[]): Trade[] {
  if (days.length < 30) return []
  return runRule(days, STOCK_RULE, stockSpread(days), STOCK_FIN, "IBS < 0,1 actions US", symbol)
}

/** Positions ouvertes en même temps, jour par jour : le vrai risque d'une stratégie à beaucoup de petits trades corrélés. */
export function concurrency(trades: Trade[], dates: string[]) {
  let max = 0, sum = 0, maxDate: string | null = null
  for (const d of dates) {
    const n = trades.filter((t) => t.entryDate <= d && (t.exitDate == null || t.exitDate > d)).length
    sum += n
    if (n > max) { max = n; maxDate = d }
  }
  return { max, maxDate, avg: dates.length ? sum / dates.length : 0 }
}

/** R réalisés par jour de sortie : pire journée et pire baisse (en R), R par mois. */
export function dailyR(trades: Trade[]) {
  const byDay = new Map<string, number>()
  for (const t of trades) if (!t.open && t.exitDate) byDay.set(t.exitDate, (byDay.get(t.exitDate) ?? 0) + t.r)
  const days = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  let eq = 0, peak = 0, dd = 0, worst = 0, worstDate: string | null = null
  for (const [d, r] of days) {
    eq += r; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq)
    if (r < worst) { worst = r; worstDate = d }
  }
  const months = new Map<string, number>()
  for (const [d, r] of days) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + r)
  return { maxDrawdownR: dd, worstDayR: worst, worstDate, months: [...months.entries()].map(([month, r]) => ({ month, r })) }
}

/** Synthèse d'un ensemble de trades, avec la conversion en % du compte pour un risque par trade donné. */
export function report(trades: Trade[], dates: string[], riskPct = 0.15) {
  const s = summary(trades)
  const d = dailyR(trades)
  const c = concurrency(trades, dates)
  return {
    ...s, ...d, concurrency: c, riskPct,
    pctPerMonth: s.perMonth != null ? s.perMonth * riskPct : null,
    maxDrawdownPct: d.maxDrawdownR * riskPct,
    worstDayPct: d.worstDayR * riskPct,
    peakRiskPct: c.max * riskPct,
  }
}
