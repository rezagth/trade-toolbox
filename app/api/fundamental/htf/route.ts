import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { computeHTFBias, majorityBias, type Candle, type Bias } from "@/lib/fundamental-engines"

const TTL_MS = 5 * 60 * 1000 // 5 minutes

const PAIR_SYMBOLS: Record<string, string> = {
  EURUSD: "EUR/USD",
  GBPUSD: "GBP/USD",
  USDJPY: "USD/JPY",
  XAUUSD: "XAU/USD",
}

const INTERVALS = ["1week", "1day", "4h"] as const
const INTERVAL_LABELS = { "1week": "Weekly", "1day": "Daily", "4h": "H4" } as const

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

async function fetchCandles(symbol: string, interval: string, apiKey: string): Promise<Candle[]> {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=200&apikey=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })
  if (!res.ok) return []
  const json: {
    status?: string
    values?: Array<{ datetime: string; open: string; high: string; low: string; close: string }>
  } = await res.json()
  if (!json.values || json.status === "error") return []
  return json.values
    .slice()
    .reverse()
    .map((v) => ({
      datetime: v.datetime,
      open: parseFloat(v.open),
      high: parseFloat(v.high),
      low: parseFloat(v.low),
      close: parseFloat(v.close),
    }))
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const pair = (searchParams.get("pair") ?? "EURUSD").toUpperCase()

  if (!PAIR_SYMBOLS[pair]) {
    return NextResponse.json({ error: "Paire invalide. Utilise EURUSD, GBPUSD, USDJPY ou XAUUSD." }, { status: 400 })
  }

  const cacheKey = `fundamental:htf:${pair}`
  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.TWELVEDATA_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "TWELVEDATA_API_KEY not configured" }, { status: 500 })
  }

  const symbol = PAIR_SYMBOLS[pair]

  // Fetch all 3 timeframes in parallel
  const [weeklyCandles, dailyCandles, h4Candles] = await Promise.all(
    INTERVALS.map((interval) => fetchCandles(symbol, interval, apiKey))
  )

  const weeklyBias: Bias = computeHTFBias(weeklyCandles)
  const dailyBias: Bias = computeHTFBias(dailyCandles)
  const h4Bias: Bias = computeHTFBias(h4Candles)
  const finalBias: Bias = majorityBias([weeklyBias, dailyBias, h4Bias])

  const payload = {
    pair,
    timeframes: {
      [INTERVAL_LABELS["1week"]]: weeklyBias,
      [INTERVAL_LABELS["1day"]]: dailyBias,
      [INTERVAL_LABELS["4h"]]: h4Bias,
    },
    finalBias,
    lastUpdated: new Date().toISOString(),
  }

  await setCached(cacheKey, payload, TTL_MS)
  return NextResponse.json(payload)
}
