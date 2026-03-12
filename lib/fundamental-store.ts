import { create } from "zustand"

export type FundamentalPair = "EURUSD" | "GBPUSD"
export type Bias = "Bullish" | "Bearish" | "Neutral"
export type Direction = "BUY" | "SELL" | "NEUTRAL"
export type NewsRisk = "High" | "Medium" | "Low"

export interface CalendarEvent {
  date: string
  time: string
  name: string
  currency: string
  impact: "High" | "Medium" | "Low"
  actual: string | number | null
  forecast: string | number | null
  previous: string | number | null
  countdownMinutes: number
}

export interface MacroIndicator {
  name: string
  value: number
  trend: string
  contribution: number
}

export interface MacroCurrencyData {
  score: number
  indicators: MacroIndicator[]
}

export interface MacroData {
  scores: Record<string, MacroCurrencyData>
  eurusdBias: string
  gbpusdBias: string
  scoreDiff: Record<string, number>
}

export interface DXYData {
  trend: Bias
  ema50: number
  ema200: number
  currentPrice: number
  strength: "High" | "Medium" | "Low"
  eurusdImplication: Bias
  gbpusdImplication: Bias
  lastUpdated: string
}

export interface HTFData {
  pair: string
  timeframes: Record<string, Bias>
  finalBias: Bias
  lastUpdated: string
}

export interface BiasData {
  pair: string
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: NewsRisk
  finalBias: Direction
  confidence: number
  rawScore: number
  breakdown: {
    macro: { score: number; weight: number; contribution: number }
    dxy: { score: number; weight: number; contribution: number }
    htf: { score: number; weight: number; contribution: number }
    news: { risk: NewsRisk; weight: number }
  }
  lastUpdated: string
}

interface FundamentalState {
  pair: FundamentalPair
  calendarData: { events: CalendarEvent[]; newsRisk: NewsRisk } | null
  macroData: MacroData | null
  dxyData: DXYData | null
  htfData: HTFData | null
  biasData: BiasData | null
  loading: boolean
  loadingCalendar: boolean
  error: string | null
  lastRefresh: Date | null

  setPair: (pair: FundamentalPair) => void
  loadAll: (pair?: FundamentalPair) => Promise<void>
  loadCalendar: () => Promise<void>
}

export const useFundamentalStore = create<FundamentalState>((set, get) => ({
  pair: "EURUSD",
  calendarData: null,
  macroData: null,
  dxyData: null,
  htfData: null,
  biasData: null,
  loading: false,
  loadingCalendar: false,
  error: null,
  lastRefresh: null,

  setPair: (pair) => {
    set({ pair })
    get().loadAll(pair)
  },

  loadCalendar: async () => {
    set({ loadingCalendar: true })
    try {
      const res = await fetch("/api/fundamental/calendar")
      if (res.status === 401) { window.location.href = "/login"; return }
      if (!res.ok) return
      const calendarData = await res.json()
      set({ calendarData })
    } finally {
      set({ loadingCalendar: false })
    }
  },

  loadAll: async (pairOverride?: FundamentalPair) => {
    const pair = pairOverride ?? get().pair
    set({ loading: true, error: null })
    try {
      const [calendarRes, macroRes, dxyRes, htfRes, biasRes] = await Promise.all([
        fetch("/api/fundamental/calendar"),
        fetch("/api/fundamental/macro"),
        fetch("/api/fundamental/dxy"),
        fetch(`/api/fundamental/htf?pair=${pair}`),
        fetch(`/api/fundamental/bias?pair=${pair}`),
      ])

      // Check for auth failure
      if ([calendarRes, macroRes, dxyRes, htfRes, biasRes].some((r) => r.status === 401)) {
        window.location.href = "/login"
        return
      }

      const [calendarData, macroData, dxyData, htfData, biasData] = await Promise.all([
        calendarRes.ok ? calendarRes.json() : null,
        macroRes.ok ? macroRes.json() : null,
        dxyRes.ok ? dxyRes.json() : null,
        htfRes.ok ? htfRes.json() : null,
        biasRes.ok ? biasRes.json() : null,
      ])

      set({
        calendarData,
        macroData,
        dxyData,
        htfData,
        biasData,
        lastRefresh: new Date(),
        error: null,
      })
    } catch (err) {
      set({ error: err instanceof Error ? err.message : "Erreur de chargement" })
    } finally {
      set({ loading: false })
    }
  },
}))
