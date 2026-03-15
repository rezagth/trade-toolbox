import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const TTL_MS = 15 * 60 * 1000 // 15 minutes

const PAIR_SYMBOLS: Record<string, string> = {
  EURUSD: "EUR/USD",
  GBPUSD: "GBP/USD",
  USDJPY: "USD/JPY",
  XAUUSD: "XAU/USD",
  DXY: "DXY",
}

// Pip unit per instrument (used for EQH/EQL tolerance)
const PIP_UNIT: Record<string, number> = {
  EURUSD: 0.0001,
  GBPUSD: 0.0001,
  USDJPY: 0.01,
  XAUUSD: 0.5,
  DXY: 0.01,
}

// Decimal places for rounding prices
const DECIMALS: Record<string, number> = {
  EURUSD: 6,
  GBPUSD: 6,
  USDJPY: 4,
  XAUUSD: 3,
  DXY: 3,
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

type RawCandle = { datetime: string; open: string; high: string; low: string; close: string }

async function fetchCandles(
  symbol: string,
  interval: string,
  outputsize: number,
  apiKey: string
): Promise<Array<{ datetime: string; open: number; high: number; low: number; close: number }>> {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${outputsize}&timezone=UTC&apikey=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })
  if (!res.ok) return []
  const json: { status?: string; values?: RawCandle[] } = await res.json()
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

async function fetchYahooCandles(
  symbol: string,
  interval: "1d" | "1h",
  range: string
): Promise<Array<{ datetime: string; open: number; high: number; low: number; close: number }>> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=${interval}&range=${range}`
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    next: { revalidate: 0 },
  })
  if (!res.ok) return []
  const json: {
    chart?: {
      result?: Array<{
        timestamp?: number[]
        indicators?: { quote?: Array<{ open?: number[]; high?: number[]; low?: number[]; close?: number[] }> }
      }>
    }
  } = await res.json()
  const result = json.chart?.result?.[0]
  if (!result?.timestamp) return []
  const quote = result.indicators?.quote?.[0] ?? {}
  const candles: Array<{ datetime: string; open: number; high: number; low: number; close: number }> = []
  for (let i = 0; i < result.timestamp.length; i++) {
    const o = quote.open?.[i], h = quote.high?.[i], l = quote.low?.[i], c = quote.close?.[i]
    if (o == null || h == null || l == null || c == null) continue
    const d = new Date(result.timestamp[i] * 1000)
    const datetime = d.toISOString().replace("T", " ").slice(0, 19)
    candles.push({ datetime, open: o, high: h, low: l, close: c })
  }
  return candles
}

function candleDate(datetime: string) {
  return datetime.split(" ")[0]
}

function candleHour(datetime: string) {
  return parseInt(datetime.split(" ")[1].split(":")[0])
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const pair = (searchParams.get("pair") ?? "EURUSD").toUpperCase()

  if (!PAIR_SYMBOLS[pair]) {
    return NextResponse.json({ error: "Paire non supportée" }, { status: 400 })
  }

  const cacheKey = `liquidity-map:v2:${pair}`
  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.TWELVEDATA_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "TWELVEDATA_API_KEY non configuré" }, { status: 500 })
  }

  const symbol = PAIR_SYMBOLS[pair]
  const decimals = DECIMALS[pair] ?? 6
  const pipUnit = PIP_UNIT[pair] ?? 0.0001
  const eqTolerance = pipUnit * 3

  try {
    let dailyCandles: Array<{ datetime: string; open: number; high: number; low: number; close: number }>
    let hourlyCandles: typeof dailyCandles

    if (pair === "DXY") {
      ;[dailyCandles, hourlyCandles] = await Promise.all([
        fetchYahooCandles("DX-Y.NYB", "1d", "10d"),
        fetchYahooCandles("DX-Y.NYB", "1h", "3d"),
      ])
    } else {
      if (!apiKey) {
        return NextResponse.json({ error: "TWELVEDATA_API_KEY non configuré" }, { status: 500 })
      }
      ;[dailyCandles, hourlyCandles] = await Promise.all([
        fetchCandles(symbol, "1day", 3, apiKey),
        fetchCandles(symbol, "1h", 40, apiKey),
      ])
    }

    if (dailyCandles.length < 2) {
      return NextResponse.json({ error: "Données daily insuffisantes" }, { status: 502 })
    }

    const today = dailyCandles[dailyCandles.length - 1]
    const yesterday = dailyCandles[dailyCandles.length - 2]

    const dailyOpen = today.open
    const prevHigh = yesterday.high
    const prevLow = yesterday.low

    // Asia session = 00:00–08:00 UTC
    const todayUtc = new Date().toISOString().split("T")[0]
    const asiaCandles = hourlyCandles.filter(
      (c) => candleDate(c.datetime) === todayUtc && candleHour(c.datetime) < 8
    )
    const asiaHigh =
      asiaCandles.length > 0 ? Math.max(...asiaCandles.map((c) => c.high)) : null
    const asiaLow =
      asiaCandles.length > 0 ? Math.min(...asiaCandles.map((c) => c.low)) : null

    // EQH/EQL detection on last 24 x 1h candles
    const last24h = hourlyCandles.slice(-24)
    const eqHighs: number[] = []
    const eqLows: number[] = []

    for (let i = 0; i < last24h.length - 1; i++) {
      for (let j = i + 1; j < last24h.length; j++) {
        const hDiff = Math.abs(last24h[i].high - last24h[j].high)
        if (hDiff <= eqTolerance) {
          const avg = (last24h[i].high + last24h[j].high) / 2
          if (!eqHighs.some((v) => Math.abs(v - avg) <= eqTolerance)) {
            eqHighs.push(parseFloat(avg.toFixed(decimals)))
          }
        }
        const lDiff = Math.abs(last24h[i].low - last24h[j].low)
        if (lDiff <= eqTolerance) {
          const avg = (last24h[i].low + last24h[j].low) / 2
          if (!eqLows.some((v) => Math.abs(v - avg) <= eqTolerance)) {
            eqLows.push(parseFloat(avg.toFixed(decimals)))
          }
        }
      }
    }

    const payload = {
      pair,
      dailyOpen: parseFloat(dailyOpen.toFixed(decimals)),
      prevHigh: parseFloat(prevHigh.toFixed(decimals)),
      prevLow: parseFloat(prevLow.toFixed(decimals)),
      asiaHigh: asiaHigh !== null ? parseFloat(asiaHigh.toFixed(decimals)) : null,
      asiaLow: asiaLow !== null ? parseFloat(asiaLow.toFixed(decimals)) : null,
      eqHighs: eqHighs.slice(0, 3),
      eqLows: eqLows.slice(0, 3),
      currentPrice: hourlyCandles.length > 0
        ? parseFloat(hourlyCandles[hourlyCandles.length - 1].close.toFixed(decimals))
        : null,
      lastUpdated: new Date().toISOString(),
    }

    await setCached(cacheKey, payload, TTL_MS)
    return NextResponse.json(payload)
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
