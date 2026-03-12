import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { computeDXYAnalysis, type Candle } from "@/lib/fundamental-engines"

const TTL_MS = 5 * 60 * 1000 // 5 minutes
const CACHE_KEY = "fundamental:dxy"

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const cached = await getCached<object>(CACHE_KEY)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.TWELVEDATA_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "TWELVEDATA_API_KEY not configured" }, { status: 500 })
  }

  const url = `https://api.twelvedata.com/time_series?symbol=DX&interval=1day&outputsize=200&apikey=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })

  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch DXY data" }, { status: 502 })
  }

  const json: {
    status?: string
    values?: Array<{ datetime: string; open: string; high: string; low: string; close: string }>
    message?: string
  } = await res.json()

  if (json.status === "error" || !json.values || json.values.length === 0) {
    return NextResponse.json({ error: json.message ?? "No DXY data" }, { status: 502 })
  }

  // Twelve Data returns newest-first — reverse to oldest-first for EMA
  const candles: Candle[] = json.values
    .slice()
    .reverse()
    .map((v) => ({
      datetime: v.datetime,
      open: parseFloat(v.open),
      high: parseFloat(v.high),
      low: parseFloat(v.low),
      close: parseFloat(v.close),
    }))

  const analysis = computeDXYAnalysis(candles)

  const payload = {
    ...analysis,
    lastUpdated: new Date().toISOString(),
    // Implication for pairs
    eurusdImplication: analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
    gbpusdImplication: analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
  }

  await setCached(CACHE_KEY, payload, TTL_MS)
  return NextResponse.json(payload)
}
