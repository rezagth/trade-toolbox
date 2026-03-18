import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { computeDXYAnalysis, type Candle } from "@/lib/fundamental-engines"

const TTL_MS = 5 * 60 * 1000 // 5 minutes
const CACHE_KEY = "fundamental:dxy"
const YAHOO_DXY_SYMBOL = "DX-Y.NYB"

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

async function fetchDXYFromYahoo(): Promise<Candle[] | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${YAHOO_DXY_SYMBOL}?interval=1d&range=2y`
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json",
      },
      next: { revalidate: 0 },
    })

    if (!res.ok) return null

    const json: {
      chart?: {
        result?: Array<{
          timestamp?: number[]
          indicators?: { quote?: Array<{ open?: number[]; high?: number[]; low?: number[]; close?: number[] }> }
        }>
      }
    } = await res.json()

    const result = json.chart?.result?.[0]
    if (!result?.timestamp || !result.indicators?.quote?.[0]) return null

    const quote = result.indicators.quote[0]
    const candles: Candle[] = []

    // Yahoo Finance returns oldest-first; no reversal needed.
    for (let i = 0; i < result.timestamp.length; i++) {
      const o = quote.open?.[i]
      const h = quote.high?.[i]
      const l = quote.low?.[i]
      const c = quote.close?.[i]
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

    return candles.length >= 50 ? candles : null
  } catch {
    return null
  }
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifie" }, { status: 401 })

  const cached = await getCached<object>(CACHE_KEY)
  if (cached) return NextResponse.json(cached)

  const candles = await fetchDXYFromYahoo()
  if (!candles || candles.length === 0) {
    return NextResponse.json({ error: "Failed to fetch DXY data" }, { status: 502 })
  }

  const analysis = computeDXYAnalysis(candles)
  const payload = {
    ...analysis,
    symbol: YAHOO_DXY_SYMBOL,
    lastUpdated: new Date().toISOString(),
    eurusdImplication:
      analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
    gbpusdImplication:
      analysis.trend === "Bullish" ? "Bearish" : analysis.trend === "Bearish" ? "Bullish" : "Neutral",
    weeklyChange:
      candles.length >= 5
        ? ((candles[candles.length - 1].close - candles[candles.length - 5].close) / candles[candles.length - 5].close) *
          100
        : 0,
    dataQuality: {
      candleCount: candles.length,
      latestCandle: candles[candles.length - 1],
    },
  }

  await setCached(CACHE_KEY, payload, TTL_MS)
  return NextResponse.json(payload)
}
