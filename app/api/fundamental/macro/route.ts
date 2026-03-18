import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
const CACHE_KEY = "fundamental:macro"
const CACHE_SCHEMA_VERSION = "v2"

const FRED_BASE = "https://api.stlouisfed.org/fred/series/observations"

const FRED_SERIES = {
  USD: {
    interestRate: "FEDFUNDS",
    cpi: "CPIAUCSL",
    gdp: "GDPC1",
    unemployment: "UNRATE",
  },
  EUR: {
    interestRate: "ECBDFR",
    cpi: "CP0000EZ19M086NEST",
    gdp: "CLVMNACSCAB1GQEA19",
    unemployment: "LRHUTTTTEUM156S",
  },
  GBP: {
    interestRate: "BOERUKM",
    cpi: "GBRCPIALLMINMEI",
    gdp: "CLVMNACSCAB1GQUK",
    unemployment: "LRHUTTTTGBM156S",
  },
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

async function fetchFREDSeries(seriesId: string, apiKey: string, limit = 4): Promise<number[]> {
  const url = `${FRED_BASE}?series_id=${seriesId}&api_key=${apiKey}&sort_order=desc&limit=${limit}&file_type=json`
  const res = await fetch(url, { next: { revalidate: 0 } })
  if (!res.ok) return []
  const json: { observations: Array<{ value: string }> } = await res.json()
  return (json.observations ?? [])
    .map((o) => parseFloat(o.value))
    .filter((v) => !isNaN(v))
    .reverse() // oldest first
}

function pctChange(prev: number, curr: number): number {
  if (!isFinite(prev) || prev === 0 || !isFinite(curr)) return 0
  return ((curr - prev) / prev) * 100
}

function safeLatest(values: number[], fallback = 0): number {
  return values.length > 0 && isFinite(values[values.length - 1]) ? values[values.length - 1] : fallback
}

function calcCpiYoYFromIndex(indexValues: number[]): { latestYoY: number; trend3m: number } {
  if (indexValues.length < 13) return { latestYoY: 0, trend3m: 0 }

  const yoySeries: number[] = []
  for (let i = 12; i < indexValues.length; i++) {
    yoySeries.push(pctChange(indexValues[i - 12], indexValues[i]))
  }

  const latestYoY = safeLatest(yoySeries, 0)
  const yoY3mAgo = yoySeries.length >= 4 ? yoySeries[yoySeries.length - 4] : latestYoY
  const trend3m = latestYoY - yoY3mAgo

  return {
    latestYoY: +latestYoY.toFixed(2),
    trend3m: +trend3m.toFixed(2),
  }
}

function zScore(value: number, all: number[]): number {
  if (!isFinite(value)) return 0
  const clean = all.filter((v) => isFinite(v))
  if (clean.length < 2) return 0
  const mean = clean.reduce((a, b) => a + b, 0) / clean.length
  const variance = clean.reduce((acc, v) => acc + (v - mean) ** 2, 0) / clean.length
  const std = Math.sqrt(variance)
  if (!isFinite(std) || std < 1e-9) return 0
  return (value - mean) / std
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const cacheKey = `${CACHE_KEY}:${CACHE_SCHEMA_VERSION}`
  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.FRED_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "FRED_API_KEY not configured" }, { status: 500 })
  }

  const currencies = ["USD", "EUR", "GBP"] as const
  const results: Record<string, { score: number; indicators: Array<{ name: string; value: number; trend: string; contribution: number }> }> = {}

  type CurrencyFeatureSet = {
    currency: "USD" | "EUR" | "GBP"
    interestRate: number
    gdpQoq: number
    cpiYoY: number
    cpiTrend3m: number
    unempLatest: number
    unempDelta3m: number
    realRate: number
  }

  // Fetch all 3 currencies in parallel with homogeneous transformations.
  const currencyResults = await Promise.all(
    currencies.map(async (currency) => {
      const series = FRED_SERIES[currency]
      const [rateVals, cpiVals, gdpVals, unempVals] = await Promise.all([
        fetchFREDSeries(series.interestRate, apiKey, 1),
        fetchFREDSeries(series.cpi, apiKey, 24),
        fetchFREDSeries(series.gdp, apiKey, 8),
        fetchFREDSeries(series.unemployment, apiKey, 8),
      ])

      const interestRate = safeLatest(rateVals, 0)
      const { latestYoY: cpiYoY, trend3m: cpiTrend3m } = calcCpiYoYFromIndex(cpiVals)

      const gdpLatest = safeLatest(gdpVals, 0)
      const gdpPrev = gdpVals.length >= 2 ? gdpVals[gdpVals.length - 2] : gdpLatest
      const gdpQoq = +pctChange(gdpPrev, gdpLatest).toFixed(2)

      const unempLatest = safeLatest(unempVals, 0)
      const unemp3mAgo = unempVals.length >= 4 ? unempVals[unempVals.length - 4] : unempLatest
      const unempDelta3m = +(unempLatest - unemp3mAgo).toFixed(2)

      const realRate = +(interestRate - cpiYoY).toFixed(2)

      return {
        currency,
        interestRate: +interestRate.toFixed(2),
        gdpQoq,
        cpiYoY,
        cpiTrend3m,
        unempLatest: +unempLatest.toFixed(2),
        unempDelta3m,
        realRate,
      } satisfies CurrencyFeatureSet
    })
  )

  const realRates = currencyResults.map((d) => d.realRate)
  const gdpQoqs = currencyResults.map((d) => d.gdpQoq)
  const unempDeltasInv = currencyResults.map((d) => -d.unempDelta3m)
  const cpiTrendsInv = currencyResults.map((d) => -d.cpiTrend3m)

  for (const d of currencyResults) {
    const zReal = zScore(d.realRate, realRates)
    const zGdp = zScore(d.gdpQoq, gdpQoqs)
    const zLabor = zScore(-d.unempDelta3m, unempDeltasInv)
    const zInfl = zScore(-d.cpiTrend3m, cpiTrendsInv)

    const composite = 0.4 * zReal + 0.3 * zGdp + 0.2 * zLabor + 0.1 * zInfl
    const score = Math.round(clamp(50 + composite * 15, 0, 100))

    results[d.currency] = {
      score,
      indicators: [
        { name: "Interest Rate", value: d.interestRate, trend: d.interestRate >= 0 ? "stable" : "down", contribution: +((0.4 * zReal) * 100).toFixed(1) },
        { name: "Real GDP QoQ %", value: d.gdpQoq, trend: d.gdpQoq >= 0 ? "up" : "down", contribution: +((0.3 * zGdp) * 100).toFixed(1) },
        { name: "CPI YoY %", value: d.cpiYoY, trend: d.cpiTrend3m <= 0 ? "cooling" : "reheating", contribution: +((0.1 * zInfl) * 100).toFixed(1) },
        { name: "Unemployment %", value: d.unempLatest, trend: d.unempDelta3m <= 0 ? "improving" : "worsening", contribution: +((0.2 * zLabor) * 100).toFixed(1) },
      ],
    }
  }

  const usdScore = results["USD"]?.score ?? 0
  const eurScore = results["EUR"]?.score ?? 0
  const gbpScore = results["GBP"]?.score ?? 0

  const eurusdBias = usdScore > eurScore ? "Bearish" : usdScore < eurScore ? "Bullish" : "Neutral"
  const gbpusdBias = usdScore > gbpScore ? "Bearish" : usdScore < gbpScore ? "Bullish" : "Neutral"

  const payload = {
    scores: results,
    eurusdBias,
    gbpusdBias,
    scoreDiff: { eurusd: usdScore - eurScore, gbpusd: usdScore - gbpScore },
    methodology: "relative-v2",
  }

  await setCached(cacheKey, payload, TTL_MS)
  return NextResponse.json(payload)
}
