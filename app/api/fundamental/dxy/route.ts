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

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?interval=1d&range=2y`
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    next: { revalidate: 0 },
  })

  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch DXY data" }, { status: 502 })
  }

  const json: {
    chart?: {
      result?: Array<{
        timestamp?: number[]
        indicators?: { quote?: Array<{ open?: number[]; high?: number[]; low?: number[]; close?: number[] }> }
      }>
    }
  } = await res.json()

  const result = json.chart?.result?.[0]
  if (!result?.timestamp || !result.indicators?.quote?.[0]) {
    return NextResponse.json({ error: "No DXY data" }, { status: 502 })
  }

  const quote = result.indicators.quote[0]
  const candles: Candle[] = []

  // Yahoo Finance returns oldest-first — no reversal needed
  for (let i = 0; i < result.timestamp.length; i++) {
    const o = quote.open?.[i], h = quote.high?.[i], l = quote.low?.[i], c = quote.close?.[i]
    if (o == null || h == null || l == null || c == null) continue
    const dt = new Date(result.timestamp[i] * 1000)
    candles.push({
      datetime: dt.toISOString().split("T")[0],
      open: o,
      high: h,
      low: l,
      close: c,
    })
  }

  if (candles.length < 50) {
    return NextResponse.json({ error: "Données DXY insuffisantes" }, { status: 502 })
  }

  const analysis = computeDXYAnalysis(candles)

  const payload = {
    ...analysis,
    lastUpdated: new Date().toISOString(),
    eurusdImplication: analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
    gbpusdImplication: analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
    // Add weekly change calculation for extra insight
    weeklyChange: candles.length >= 5 ? ((candles[candles.length - 1].close - candles[candles.length - 5].close) / candles[candles.length - 5].close) * 100 : 0,
  }

  await setCached(CACHE_KEY, payload, TTL_MS)
  return NextResponse.json(payload)
}
