/**
 * Dashboard Type Contracts - Enhanced V2
 * Complete data types for the Ultimate Trader Cockpit Dashboard
 */

// ─── Session & Header Types ───────────────────────────────────

export type SessionStatus = "inactive" | "active" | "killzone"

export interface SessionInfo {
  name: string
  status: SessionStatus
  opensAt: string
  closesAt: string
  minutesUntilOpen: number | null
  minutesUntilClose: number | null
}

export interface HeaderData {
  utcNow: string
  sessions: SessionInfo[]
  activeSessions: string[]
  vigilance: "Normale" | "Élevée" | "Maximale"
  breaker: {
    active: boolean
    reasons: string[]
  }
  lastRefresh: string
  nextSessionEvent: string
}

// ─── Live Price Types ────────────────────────────────────────

export interface LivePrice {
  symbol: string
  price: number
  change: number
  changePct: number
  high: number
  low: number
  timestamp: string
}

export interface PriceTickerData {
  eurusd: LivePrice | null
  gbpusd: LivePrice | null
  dxy: LivePrice | null
  gold: LivePrice | null
}

// ─── Fundamental Types ────────────────────────────────────────

export interface BiasData {
  finalBias: "BUY" | "SELL" | "NEUTRAL"
  confidence: number // 0-100
}

export interface SubBiasData {
  macro: string
  dxy: string
  htf: string
}

export interface HTFStructure {
  weekly: string
  daily: string
  h4: string
  h1?: string
  finalBias: string
}

export interface MacroScores {
  USD: number | null
  EUR: number | null
  GBP: number | null
}

export interface DXYInfo {
  currentPrice: number | null
  trend: string
  ema50: number | null
  ema200: number | null
  dailyChange: number | null
  weeklyChange: number | null
  positionVsEma: "above" | "below" | "at"
}

export interface PairFundamental {
  pair: "EURUSD" | "GBPUSD"
  bias: BiasData
  subBiases: SubBiasData
  htf: HTFStructure
  insights: string[]
  checklist: Array<{ label: string; ok: boolean }>
  nextHighImpactInMin: number | null
}

export interface FundamentalData {
  eurusd: PairFundamental
  gbpusd: PairFundamental
  macroScores: MacroScores
  dxy: DXYInfo
}

// ─── News Event Types ─────────────────────────────────────────

export interface NewsEvent {
  time: string
  currency: string
  event: string
  impact: "high" | "medium" | "low"
  isFuture: boolean
  forecast?: string | null
  previous?: string | null
  actual?: string | null
}

export interface NewsRadarData {
  today: NewsEvent[]
  nextHighImpactInMin: number | null
  nextHighImpactEvent: NewsEvent | null
  highImpactCount: number
  riskLevel: "safe" | "caution" | "danger"
  correlationInsights?: {
    riskScore: number
    mostVolatileEvent: string | null
    tradingAdvice: string | null
  } | null
}

// ─── Validator Types ──────────────────────────────────────────

export interface SetupSummary {
  id: string
  pair: string
  direction: "long" | "short"
  status: "valid" | "invalid" | "pending"
  score: number
  createdAt: string
}

export interface ValidatorData {
  latestSetups: SetupSummary[]
  latestCount: number
  blockers: string[]
  checklistPassRate: number | null
  todaySetups: number
  validSetups: number
}

// ─── Risk & Execution Types ───────────────────────────────────

export interface DailyStats {
  pnlPct: number
  pnlR: number
  limitUsedPct: number
  trades: number
  maxConsecutiveLosses: number | null
  winrate: number | null
}

export interface RiskData {
  today: DailyStats
  week: DailyStats
  month: DailyStats
  breaker: {
    active: boolean
    reasons: string[]
    severity: "none" | "warning" | "critical"
  }
  settings: {
    dailyLimit: number
    weeklyLimit: number
    riskPerTrade: number
    maxTradesPerDay: number
  }
  positionSizer: {
    suggestedRiskPct: number
    suggestedLots: number
    accountBalance: number
  }
}

// ─── Performance Types ────────────────────────────────────────

export interface PerformanceData {
  dayStats: {
    tp: number
    sl: number
    be: number
    winrate: number | null
    expectancy: number | null
    avgRR: number | null
  }
  weekStats: {
    tp: number
    sl: number
    be: number
    winrate: number | null
    pnlR: number
  }
  sessionHeat: {
    bestSession: string | null
    worstSession: string | null
    bestHour: string | null
    worstHour: string | null
  }
  planRespectedRate: number | null
  entryQuality: number | null
  behaviorDrift: boolean
  streak: {
    current: number
    type: "win" | "loss" | "none"
  }
}

// ─── War Room Types ───────────────────────────────────────────

export interface WarRoomData {
  decision: "TRADE" | "NO_TRADE" | "PENDING"
  decisionReason: string | null
  mentalState: {
    sleep: number // 1-5
    focus: number // 1-5
    stress: number // 1-5
    overall: "green" | "yellow" | "red"
  }
  preSessionChecklist: {
    completed: boolean
    passRate: number
  }
  tradingPlan: {
    imported: boolean
    pairsToWatch: string[]
    keyLevels: string[]
  }
}

// ─── Market Structure Types ───────────────────────────────────

export interface MarketStructure {
  pair: string
  trend: "bullish" | "bearish" | "ranging"
  lastBOS: string | null
  lastCHOCH: string | null
  keyPOIs: string[]
  liquidityZones: Array<{
    type: "buy" | "sell"
    price: number
    strength: "weak" | "medium" | "strong"
  }>
}

// ─── Alert Types ──────────────────────────────────────────────

export type AlertLevel = "critical" | "warning" | "info"

export interface DashboardAlert {
  id: string
  level: AlertLevel
  title: string
  message?: string
  actionHref?: string
  timestamp: string
  dismissable: boolean
}

// ─── Go/No-Go Signal ──────────────────────────────────────────

export interface GoNoGoSignal {
  status: "GO" | "NO_GO" | "CAUTION"
  score: number // 0-100
  factors: Array<{
    name: string
    status: "pass" | "fail" | "warning"
    weight: number
  }>
  recommendation: string
}

// ─── Aggregated Dashboard Response ────────────────────────────

export interface DashboardHealth {
  partial: boolean
  failedSources: string[]
  lastSuccessfulFetch: string | null
}

export interface DashboardResponse {
  generatedAt: string
  health: DashboardHealth
  header: HeaderData
  prices: PriceTickerData
  fundamental: FundamentalData
  news: NewsRadarData
  validator: ValidatorData
  risk: RiskData
  performance: PerformanceData
  warRoom: WarRoomData
  goNoGo: GoNoGoSignal
  alerts: DashboardAlert[]
}

// ─── Pair Context ─────────────────────────────────────────────

export type TradingPair = "EURUSD" | "GBPUSD"
