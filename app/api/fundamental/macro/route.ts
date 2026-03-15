import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { computeMacroScore, type MacroInputs } from "@/lib/fundamental-engines"

const TTL_MS = 24 * 60 * 60 * 1000 // 24 hours
const CACHE_KEY = "fundamental:macro"

const FRED_BASE = "https://api.stlouisfed.org/fred/series/observations"

const FRED_SERIES = {
  USD: {
    interestRate: "FEDFUNDS",
    cpi: "CPIAUCSL",
    gdp: "A191RL1Q225SBEA",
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

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const cached = await getCached<object>(CACHE_KEY)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.FRED_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "FRED_API_KEY not configured" }, { status: 500 })
  }

  const currencies = ["USD", "EUR", "GBP"] as const
  const results: Record<string, { score: number; indicators: Array<{ name: string; value: number; trend: string; contribution: number }> }> = {}

  // Fetch all 3 currencies in parallel (3× faster than sequential)
  const currencyResults = await Promise.all(
    currencies.map(async (currency) => {
      const series = FRED_SERIES[currency]
      const [rateVals, cpiVals, gdpVals, unempVals] = await Promise.all([
        fetchFREDSeries(series.interestRate, apiKey, 1),
        fetchFREDSeries(series.cpi, apiKey, 4),
        fetchFREDSeries(series.gdp, apiKey, 2),
        fetchFREDSeries(series.unemployment, apiKey, 4),
      ])
      const interestRate = rateVals[0] ?? 0
      const gdpGrowthLatest = gdpVals[gdpVals.length - 1] ?? 0
      const inputs: MacroInputs = { interestRate, gdpGrowthLatest, cpiValues: cpiVals, unempValues: unempVals }
      const score = computeMacroScore(inputs)
      const cpiFirst = cpiVals[0] ?? 0
      const cpiLast = cpiVals[cpiVals.length - 1] ?? 0
      const cpiTrendDown = cpiFirst > 0 && cpiLast < cpiFirst
      const unempFirst = unempVals[0] ?? 0
      const unempLast = unempVals[unempVals.length - 1] ?? 0
      const unempRising = unempFirst > 0 && unempLast > unempFirst
      return {
        currency,
        score,
        indicators: [
          { name: "Interest Rate", value: +interestRate.toFixed(2), trend: interestRate > 3 ? "High" : interestRate > 1 ? "Medium" : "Low", contribution: interestRate > 3 ? 2 : 0 },
          { name: "GDP Growth",    value: +gdpGrowthLatest.toFixed(2), trend: gdpGrowthLatest > 0 ? "up" : "down", contribution: gdpGrowthLatest > 0 ? 1 : 0 },
          { name: "CPI Inflation", value: +cpiLast.toFixed(2), trend: cpiTrendDown ? "down" : "up", contribution: cpiTrendDown ? 1 : 0 },
          { name: "Unemployment",  value: +unempLast.toFixed(2), trend: unempRising ? "up" : "down", contribution: unempRising ? -1 : 0 },
        ],
      }
    })
  )
  for (const d of currencyResults) results[d.currency] = { score: d.score, indicators: d.indicators }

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
  }

  await setCached(CACHE_KEY, payload, TTL_MS)
  return NextResponse.json(payload)
}
