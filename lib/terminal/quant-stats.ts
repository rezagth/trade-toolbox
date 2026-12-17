import "server-only"
import { dailyHistory, hourlyHistory } from "./market"
import { resolveSymbol } from "./symbols"
import {
  alignedReturns, autocorr, drawdown, halfLife, histogram, hurst, logReturns, moments, percentileRank, periodsPerYear,
  regression, rollingVol, sessionStats, tailRisk, varianceRatio, weekdayStats, zScore,
} from "./quant-stats-calc"

/** Statistiques quant d'un actif sur 10 ans de journalier (et 2 ans d'horaire pour les sessions). */
export async function getQuantStats(input: string) {
  const info = resolveSymbol(input)
  if (!info) throw new Error("Symbole invalide")
  const [d, h] = await Promise.all([dailyHistory(info.symbol), hourlyHistory(info.symbol).catch(() => ({ bars: [], source: null }))])
  const bars = d.bars
  if (bars.length < 120) throw new Error(d.error ?? "Historique insuffisant")
  const ppy = periodsPerYear(info.cls)
  const closes = bars.map((b) => b.c)
  const r = logReturns(closes)
  const r1y = r.slice(-ppy), r3y = r.slice(-3 * ppy)
  const vol20 = rollingVol(r, 20, ppy)
  const dd = drawdown(closes)
  const hl = halfLife(closes.slice(-250))
  const hlLong = halfLife(closes.slice(-750))
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const step = Math.max(1, Math.floor(vol20.length / 260))
  return {
    symbol: info.symbol, name: info.name, cls: info.cls, decimals: info.decimals, source: d.source, warning: d.error ?? null,
    from: day(bars[0].t), to: day(bars.at(-1)!.t), days: bars.length, ppy,
    periods: [
      { label: "1 an", ...moments(r1y, ppy), ...tailRisk(r1y) },
      { label: "3 ans", ...moments(r3y, ppy), ...tailRisk(r3y) },
      { label: "Tout", ...moments(r, ppy), ...tailRisk(r) },
    ],
    vol: {
      v20: vol20.at(-1) ?? null, v60: rollingVol(r.slice(-60), 60, ppy).at(-1) ?? null, v250: rollingVol(r.slice(-250), 250, ppy).at(-1) ?? null,
      rank20: percentileRank(vol20),
      series: vol20.map((v, i) => ({ date: day(bars[i + 20]?.t ?? bars.at(-1)!.t), value: v * 100 })).filter((_, i, a) => i % step === 0 || i === a.length - 1),
    },
    drawdown: { max: dd.maxDd, from: day(bars[dd.maxStart].t), to: day(bars[dd.maxEnd].t), longestDays: dd.longest, current: dd.current },
    autocorr: autocorr(r.slice(-750), 10),
    varianceRatios: [2, 5, 10, 20].map((q) => varianceRatio(r.slice(-750), q)).filter((x) => x != null),
    hurst: { y3: hurst(r.slice(-750)), all: hurst(r) },
    meanReversion: { halfLife1y: hl?.halfLife ?? null, t1y: hl?.t ?? null, halfLife3y: hlLong?.halfLife ?? null, t3y: hlLong?.t ?? null, z20: zScore(closes, 20), z60: zScore(closes, 60) },
    weekdays: weekdayStats(bars.slice(-750)),
    sessions: h.bars.length > 500 ? sessionStats(h.bars) : null,
    hist: histogram(r.slice(-750)),
  }
}

/** Facteurs proposés pour la régression. */
export const FACTORS = ["DXY", "US10Y", "US2Y", "VIX", "US500", "NAS100", "XAUUSD", "USOIL", "EURUSD", "USDJPY", "BTCUSD", "COPPER"]

/** Régression des rendements journaliers d'un actif sur ceux d'un facteur, fenêtre glissante `window`. */
export async function getRegression(input: string, factorIn: string, window = 60) {
  const info = resolveSymbol(input), f = resolveSymbol(factorIn)
  if (!info || !f) throw new Error("Symbole invalide")
  if (info.symbol === f.symbol) throw new Error("Choisis un facteur différent de l'actif")
  const [a, b] = await Promise.all([dailyHistory(info.symbol), dailyHistory(f.symbol)])
  if (a.bars.length < 120 || b.bars.length < 120) throw new Error(a.error ?? b.error ?? "Historique insuffisant")
  // Taux (rendement en %) : on régresse sur la variation du taux, pas sur son rendement log.
  const aligned = f.cls === "taux" ? alignedLevels(a.bars, b.bars) : alignedReturns(a.bars, b.bars)
  const ppy = periodsPerYear(info.cls)
  const w = Math.max(20, Math.min(250, window))
  const res = regression(aligned.ra, aligned.rb, aligned.dates, w, ppy)
  const take = (n: number) => regression(aligned.ra.slice(-n), aligned.rb.slice(-n), aligned.dates.slice(-n), Math.min(w, Math.floor(n / 2)), ppy).full
  const step = Math.max(1, Math.floor(res.rolling.length / 300))
  return {
    symbol: info.symbol, name: info.name, factor: f.symbol, factorName: f.name, factorIsRate: f.cls === "taux", window: w, n: aligned.ra.length,
    from: aligned.dates[0], to: aligned.dates.at(-1),
    windows: [{ label: "1 an", ...take(252) }, { label: "3 ans", ...take(756) }, { label: "Tout", ...res.full }],
    recent: res.recent,
    rolling: res.rolling.filter((_, i, arr) => i % step === 0 || i === arr.length - 1),
    resid: res.resid.filter((_, i, arr) => i % step === 0 || i === arr.length - 1),
    factors: FACTORS.filter((x) => x !== info.symbol),
  }
}

/** Rendements log de l'actif contre variation (en points de %) du taux, dates communes. */
function alignedLevels(a: { t: number; c: number }[], b: { t: number; c: number }[]) {
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const mb = new Map(b.map((x) => [day(x.t), x.c]))
  const pairs = a.map((x) => ({ d: day(x.t), a: x.c, b: mb.get(day(x.t)) })).filter((p): p is { d: string; a: number; b: number } => p.b != null && p.a > 0)
  const dates: string[] = [], ra: number[] = [], rb: number[] = []
  for (let i = 1; i < pairs.length; i++) { dates.push(pairs[i].d); ra.push(Math.log(pairs[i].a / pairs[i - 1].a)); rb.push(pairs[i].b - pairs[i - 1].b) }
  return { dates, ra, rb }
}
