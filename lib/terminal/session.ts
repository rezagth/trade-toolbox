import "server-only"
import { prisma } from "@/lib/prisma"
import { ffCalendar } from "./world"
import { getBars, mapLimit, memo } from "./market"
import { marketState, type MarketState } from "./setup-calc"
import { propProgress, rMultiple, type AccountLike, type TradeLike } from "./journal-calc"
import { kvGet } from "./kv"
import { matchPreps, normMarket, POINT_VALUE, type Prep } from "./prep-calc"
import { buildReview } from "./review-calc"
import { assetBiasView } from "./views"
import { fundOf, type BiasFactor, type BiasGroup } from "./fundbias-calc"
import { corrMatrix, edgeStats, scoreByRegime, volRegime } from "./quant-calc"

/**
 * Poste de séance : le setup de l'utilisateur (biais Daily, FVG + CRT H4, CISD M15) sur ses 6 marchés,
 * les annonces fortes qui les touchent et l'état du compte de prop firm.
 * Bougies : H1 sur 3 mois (Daily et H4 reconstruits à partir de 17 h New York), M15 sur 1 mois.
 */
export const SESSION_MARKETS = [
  { symbol: "US500", label: "US500", ccys: ["USD"] },
  { symbol: "NAS100", label: "US100", ccys: ["USD"] },
  { symbol: "US30", label: "US30", ccys: ["USD"] },
  { symbol: "EURUSD", label: "EURUSD", ccys: ["EUR", "USD"] },
  { symbol: "GBPUSD", label: "GBPUSD", ccys: ["GBP", "USD"] },
  { symbol: "XAUUSD", label: "Or", ccys: ["USD"] },
] as const

export type SessionMarket = Omit<MarketState, "results"> & {
  symbol: string; label: string; decimals: number; source: string | null; error: string | null; changePct: number | null; spark: number[]
  vol: ReturnType<typeof volRegime>
  byRegime: ReturnType<typeof scoreByRegime>
  edge: ReturnType<typeof edgeStats>
}

/** Fenêtre « pas de trade » autour d'une annonce forte : 10 min avant, 5 min après. */
export const NO_TRADE = { before: 10 * 60_000, after: 5 * 60_000 }

export async function getMarketStates(now = Date.now()): Promise<SessionMarket[]> {
  return memo("session:markets", 60_000, () =>
    mapLimit([...SESSION_MARKETS], 3, async (m) => {
      const [h1, m15] = await Promise.all([getBars(m.symbol, "1h"), getBars(m.symbol, "15m")])
      const decimals = m.symbol === "EURUSD" || m.symbol === "GBPUSD" ? 5 : 2
      const base = { symbol: m.symbol, label: m.label, decimals, source: m15.source ?? h1.source ?? null }
      if (!h1.bars.length || !m15.bars.length) {
        return { ...base, bias: 0, fvg: null, setup: null, recent: [], nextH4Close: 0, price: null, changePct: null, spark: [], score: { n: 0, wins: 0, avgR: null as number | null, totalR: 0, since: null as number | null }, vol: null, byRegime: [], edge: null, error: h1.error || m15.error || "données indisponibles" }
      }
      const st = marketState(h1.bars, m15.bars, now / 1000, 3600)
      // Variation sur 24 h de cotation
      const last = m15.bars.at(-1)!, prev = h1.bars.length > 24 ? h1.bars[h1.bars.length - 24].c : null
      const { results, ...rest } = st
      return {
        ...base, ...rest, changePct: prev ? ((last.c - prev) / prev) * 100 : null, spark: m15.bars.slice(-96).map((b) => b.c), error: null,
        vol: volRegime(h1.bars, last.c), byRegime: scoreByRegime(results, h1.bars), edge: edgeStats(results.map((x) => x.r)),
      }
    }),
  )
}

export async function getSession(userId: string) {
  const now = Date.now()
  const [rawMarkets, cal, acc, funds] = await Promise.all([
    getMarketStates(now),
    ffCalendar().catch(() => []),
    prisma.tradingAccount.findFirst({ where: { userId, archived: false }, orderBy: { createdAt: "asc" } }),
    // Biais fondamental (vues préparées, recalculées en arrière-plan toutes les 10 min)
    mapLimit([...SESSION_MARKETS], 3, (m) => assetBiasView(m.symbol, false)
      .then((b) => fundOf(b.groups as BiasGroup[], b.factors as unknown as BiasFactor[]))
      .catch(() => null)),
  ])
  const markets = rawMarkets.map((m, i) => ({ ...m, fund: funds[SESSION_MARKETS.findIndex((x) => x.symbol === m.symbol)] ?? funds[i] ?? null }))
  const watched = new Set(["USD", "EUR", "GBP"])
  const events = cal
    .filter((e) => e.impact === "high" && watched.has(e.currency) && e.at > now - NO_TRADE.after && e.at < now + 48 * 3_600_000)
    .map((e) => ({ at: e.at, currency: e.currency, event: e.event, forecast: e.forecast, previous: e.previous }))
  const blocking = events.find((e) => now >= e.at - NO_TRADE.before && now <= e.at + NO_TRADE.after) ?? null
  let prop: (ReturnType<typeof propProgress> & { account: string; lastTrade: string | null; riskMaxPct: number; maxTradesPerDay: number; lossesToday: number }) | null = null
  if (acc) {
    const trades = await prisma.trade.findMany({ where: { userId, accountId: acc.id }, orderBy: { openTime: "desc" }, take: 2000 })
    const a = { ...acc, stages: (acc.stages as AccountLike["stages"]) ?? [] } as unknown as AccountLike
    const day = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })
    const today = day(new Date(now))
    const lossesToday = trades.filter((t) => t.closeTime && day(t.closeTime) === today && t.profit + t.commission + t.swap < 0).length
    prop = { ...propProgress(a, trades as unknown as TradeLike[], now), account: acc.label ?? acc.login, lastTrade: trades[0]?.openTime ? new Date(trades[0].openTime).toISOString() : null, riskMaxPct: acc.riskMaxPct, maxTradesPerDay: acc.maxTradesPerDay, lossesToday }
  }
  // Revue des 7 derniers jours : setups détectés contre trades pris (tous comptes)
  const since = now - 7 * 86_400_000
  const [recentTrades, preps] = await Promise.all([
    prisma.trade.findMany({ where: { userId, openTime: { gte: new Date(since) } }, orderBy: { openTime: "asc" }, take: 500 }),
    kvGet<Prep[]>(`term:prep:${userId}`).then((x) => x ?? []).catch(() => [] as Prep[]),
  ])
  const signals = markets.flatMap((m) => m.recent.filter((s) => s.state === "entree" && s.entry).map((s) => ({ market: m.symbol, dir: s.dir as 1 | -1, t: s.entry!.t, price: s.entry!.price, r: s.result?.r ?? null })))
  const review = buildReview(signals, recentTrades.map((t) => ({ id: t.id, symbol: t.symbol, side: t.side, openTime: t.openTime, closed: !!t.closeTime, r: t.closeTime ? rMultiple(t as unknown as TradeLike) : null })), preps, since)
  // Positions probablement ouvertes : checklists des 4 dernières heures sans trade clôturé correspondant
  const mapped = recentTrades.map((t) => ({ id: t.id, symbol: t.symbol, side: t.side, openTime: t.openTime, r: null, closed: !!t.closeTime }))
  const exposure = matchPreps(preps.filter((p) => p.at > now - 4 * 3_600_000), mapped)
    .filter((x) => !x.trade || !(x.trade as unknown as { closed: boolean }).closed)
    .map((x) => ({ market: x.prep.market as string, dir: x.prep.dir, riskUsd: x.prep.riskUsd, label: (SESSION_MARKETS.find((m) => m.symbol === x.prep.market)?.label ?? x.prep.market) as string, at: x.prep.at }))
  // Trades encore ouverts dans le journal (pas de clôture) : risque au stop, sinon risque max de la règle du compte
  for (const t of recentTrades) {
    const mk = normMarket(t.symbol)
    if (t.closeTime || !mk || now - t.openTime.getTime() > 3 * 86_400_000) continue
    const dir = (/^b|^l|achat/i.test(t.side) ? 1 : -1) as 1 | -1
    if (exposure.some((e) => e.market === mk && e.dir === dir && Math.abs(e.at - t.openTime.getTime()) < 60 * 60_000)) continue
    const risk = t.stopLoss ? t.volume * POINT_VALUE[mk] * Math.abs(t.openPrice - t.stopLoss) : (prop ? prop.balance * (prop.riskMaxPct / 100) : 0)
    exposure.push({ market: mk, dir, riskUsd: Math.round(risk * 100) / 100, label: `${SESSION_MARKETS.find((m) => m.symbol === mk)?.label ?? mk}${t.stopLoss ? "" : " (sans stop)"}`, at: t.openTime.getTime() })
  }
    return { now, markets, events, blocking, noTrade: NO_TRADE, prop, review, corr: await getCorr(), exposure }
}

/** Corrélations des rendements horaires des 6 marchés sur les 10 derniers jours de cotation (240 heures). */
export function getCorr() {
  return memo("session:corr", 30 * 60_000, async () => {
    const res = await mapLimit([...SESSION_MARKETS], 3, (m) => getBars(m.symbol, "1h"))
    const series = Object.fromEntries(SESSION_MARKETS.map((m, i) => [m.symbol, res[i].bars]).filter(([, b]) => (b as unknown[]).length > 50))
    return corrMatrix(series, 240)
  })
}
