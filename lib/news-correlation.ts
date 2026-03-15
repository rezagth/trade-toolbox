// ─── Types publics ───────────────────────────────────────────────────────────

export type RawNewsEvent = {
  date: string      // YYYY-MM-DD
  time: string      // HH:MM (UTC)
  event: string
  currency: string  // "USD" | "EUR" | "GBP" | "JPY" ...
  impact: "high" | "medium" | "low"
}

export type TradeFact = {
  id: string
  dateTime: Date
  resultat: "TP" | "SL" | "Non testé"
  rrRatio: number
  pattern: string
  session: string
  paire: string
}

export type TimingLabel = "no_news" | "pre" | "during" | "post"

export type EnrichedTrade = TradeFact & {
  timing: TimingLabel
  nearestEvent: RawNewsEvent | null
  resultR: number  // +rrRatio (TP) | -1 (SL) | 0 (Non testé)
}

export type StatsGroup = {
  label: string
  trades: number   // décidés seulement (TP + SL)
  wins: number
  losses: number
  winrate: number  // 0–100
  avgR: number
  totalR: number
  profitFactor: number
}

export type NewsAnalyticsResult = {
  totalTrades: number     // tous les trades (incl. Non testé)
  totalAnalyzed: number   // TP + SL seulement
  newsDataAvailable: boolean
  byTiming: StatsGroup[]   // [no_news, pre, during, post]
  byEventType: StatsGroup[] // par nom d'événement
  byImpact: StatsGroup[]   // [high, medium, low]
  byCurrency: StatsGroup[] // [USD, EUR, GBP, ...]
}

// ─── Calcul du R résultant ───────────────────────────────────────────────────

function toResultR(resultat: string, rrRatio: number): number {
  if (resultat === "TP") return rrRatio > 0 ? rrRatio : 1
  if (resultat === "SL") return -1
  return 0
}

// ─── Classification timing ───────────────────────────────────────────────────

// Priorités: during > pre > post > no_news (prend le plus dangereux si plusieurs)
const TIMING_PRIORITY: Record<TimingLabel, number> = {
  during: 3,
  pre: 2,
  post: 1,
  no_news: 0,
}

export function classifyTrade(
  tradeTime: Date,
  events: RawNewsEvent[]
): { timing: TimingLabel; nearestEvent: RawNewsEvent | null } {
  let bestTiming: TimingLabel = "no_news"
  let bestEvent: RawNewsEvent | null = null
  let bestDist = Infinity

  for (const event of events) {
    const eventMs = new Date(`${event.date}T${event.time}:00Z`).getTime()
    if (isNaN(eventMs)) continue

    // diff positif = news dans le futur par rapport à l'entrée du trade
    const diff = (eventMs - tradeTime.getTime()) / 60000

    let timing: TimingLabel
    if (Math.abs(diff) <= 15) timing = "during"
    else if (diff > 0 && diff <= 30) timing = "pre"
    else if (diff >= -60 && diff < -15) timing = "post"
    else continue // hors fenêtre de 60 min

    const dist = Math.abs(diff)
    const higherPriority = TIMING_PRIORITY[timing] > TIMING_PRIORITY[bestTiming]
    const samePriorityCloser =
      TIMING_PRIORITY[timing] === TIMING_PRIORITY[bestTiming] && dist < bestDist

    if (higherPriority || samePriorityCloser) {
      bestTiming = timing
      bestEvent = event
      bestDist = dist
    }
  }

  return { timing: bestTiming, nearestEvent: bestEvent }
}

// ─── Calcul de stats pour un groupe de trades ────────────────────────────────

function groupStats(trades: EnrichedTrade[], label: string): StatsGroup {
  const decided = trades.filter((t) => t.resultat !== "Non testé")
  const wins = decided.filter((t) => t.resultat === "TP")
  const losses = decided.filter((t) => t.resultat === "SL")

  const totalR = decided.reduce((s, t) => s + t.resultR, 0)
  const winR = wins.reduce((s, t) => s + t.resultR, 0)
  const lossR = Math.abs(losses.reduce((s, t) => s + t.resultR, 0))

  return {
    label,
    trades: decided.length,
    wins: wins.length,
    losses: losses.length,
    winrate:
      decided.length > 0
        ? Number(((wins.length / decided.length) * 100).toFixed(1))
        : 0,
    avgR: decided.length > 0 ? Number((totalR / decided.length).toFixed(2)) : 0,
    totalR: Number(totalR.toFixed(2)),
    profitFactor:
      lossR > 0 ? Number((winR / lossR).toFixed(2)) : winR > 0 ? 99 : 0,
  }
}

// ─── Moteur principal ────────────────────────────────────────────────────────

export function computeNewsAnalytics(
  trades: TradeFact[],
  events: RawNewsEvent[],
  newsDataAvailable: boolean
): NewsAnalyticsResult {
  // Enrichir chaque trade
  const enriched: EnrichedTrade[] = trades.map((trade) => {
    const { timing, nearestEvent } = classifyTrade(trade.dateTime, events)
    return {
      ...trade,
      timing,
      nearestEvent,
      resultR: toResultR(trade.resultat, trade.rrRatio),
    }
  })

  // ── By Timing ──
  const timingDefs: Array<{ key: TimingLabel; label: string }> = [
    { key: "no_news", label: "Sans news" },
    { key: "pre", label: "Pré-news (0–30 min avant)" },
    { key: "during", label: "Pendant (±15 min)" },
    { key: "post", label: "Post-news (15–60 min après)" },
  ]
  const byTiming = timingDefs.map(({ key, label }) =>
    groupStats(
      enriched.filter((t) => t.timing === key),
      label
    )
  )

  // ── By Event Type ──
  const eventNames = [...new Set(events.map((e) => e.event))].sort()
  const byEventType = eventNames
    .map((name) =>
      groupStats(
        enriched.filter(
          (t) => t.nearestEvent?.event === name && t.timing !== "no_news"
        ),
        name
      )
    )
    .filter((s) => s.trades > 0)
    .sort((a, b) => b.trades - a.trades)

  // ── By Impact ──
  const impactDefs = [
    { key: "high", label: "High Impact" },
    { key: "medium", label: "Medium Impact" },
    { key: "low", label: "Low Impact" },
  ]
  const byImpact = impactDefs.map(({ key, label }) =>
    groupStats(
      enriched.filter(
        (t) => t.nearestEvent?.impact === key && t.timing !== "no_news"
      ),
      label
    )
  )

  // ── By Currency ──
  const currencies = [...new Set(events.map((e) => e.currency))].sort()
  const byCurrency = currencies
    .map((currency) =>
      groupStats(
        enriched.filter(
          (t) =>
            t.nearestEvent?.currency === currency && t.timing !== "no_news"
        ),
        currency
      )
    )
    .filter((s) => s.trades > 0)

  const decided = enriched.filter((t) => t.resultat !== "Non testé")

  return {
    totalTrades: trades.length,
    totalAnalyzed: decided.length,
    newsDataAvailable,
    byTiming,
    byEventType,
    byImpact,
    byCurrency,
  }
}
