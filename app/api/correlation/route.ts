import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const TTL_MS = 60 * 60 * 1000 // 60 minutes

const PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "DXY"] as const
const TD_SYMBOLS: Record<string, string> = {
  EURUSD: "EUR/USD",
  GBPUSD: "GBP/USD",
  USDJPY: "USD/JPY",
  XAUUSD: "XAU/USD",
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

async function fetchTwelveDataCloses(symbol: string, apiKey: string, outputsize: number): Promise<number[]> {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=1day&outputsize=${outputsize}&apikey=${apiKey}`
  const res = await fetch(url, { next: { revalidate: 0 } })
  if (!res.ok) return []
  const json: { status?: string; values?: Array<{ close: string }> } = await res.json()
  if (!json.values || json.status === "error") return []
  return json.values
    .slice()
    .reverse()
    .map((v) => parseFloat(v.close))
    .filter((v) => !isNaN(v))
}

async function fetchYahooCloses(outputsize: number): Promise<number[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?interval=1d&range=2mo`
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    next: { revalidate: 0 },
  })
  if (!res.ok) return []
  const json: {
    chart?: {
      result?: Array<{
        indicators?: { quote?: Array<{ close?: number[] }> }
      }>
    }
  } = await res.json()
  const closes = json.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? []
  return closes
    .filter((v): v is number => v != null && !isNaN(v))
    .slice(-outputsize)
}

function pearsonCorrelation(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length)
  if (n < 5) return NaN
  const xs = x.slice(-n)
  const ys = y.slice(-n)
  const mx = xs.reduce((s, v) => s + v, 0) / n
  const my = ys.reduce((s, v) => s + v, 0) / n
  let num = 0, denX = 0, denY = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    num += dx * dy
    denX += dx * dx
    denY += dy * dy
  }
  if (denX === 0 || denY === 0) return 0
  return num / Math.sqrt(denX * denY)
}

export async function GET(request: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const url = new URL(request.url)
  const period = Number(url.searchParams.get("period") ?? "30")
  const cacheKey = `correlation:matrix:${period}`

  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.TWELVEDATA_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "TWELVEDATA_API_KEY non configuré" }, { status: 500 })
  }

  // Fetch all closes in parallel
  const [eurCloses, gbpCloses, jpyCloses, xauCloses, dxyCloses] = await Promise.all([
    fetchTwelveDataCloses(TD_SYMBOLS.EURUSD, apiKey, period),
    fetchTwelveDataCloses(TD_SYMBOLS.GBPUSD, apiKey, period),
    fetchTwelveDataCloses(TD_SYMBOLS.USDJPY, apiKey, period),
    fetchTwelveDataCloses(TD_SYMBOLS.XAUUSD, apiKey, period),
    fetchYahooCloses(period),
  ])

  const closes: Record<string, number[]> = {
    EURUSD: eurCloses,
    GBPUSD: gbpCloses,
    USDJPY: jpyCloses,
    XAUUSD: xauCloses,
    DXY: dxyCloses,
  }

  // Build full 5×5 correlation matrix
  const matrix: Record<string, Record<string, number | null>> = {}
  for (const p1 of PAIRS) {
    matrix[p1] = {}
    for (const p2 of PAIRS) {
      if (p1 === p2) {
        matrix[p1][p2] = 1
      } else {
        const r = pearsonCorrelation(closes[p1], closes[p2])
        matrix[p1][p2] = isNaN(r) ? null : parseFloat(r.toFixed(3))
      }
    }
  }

  const dataAvailable: Record<string, number> = {}
  for (const p of PAIRS) dataAvailable[p] = closes[p].length

  const payload = {
    pairs: [...PAIRS],
    matrix,
    dataPoints: dataAvailable,
    lastUpdated: new Date().toISOString(),
  }

  await setCached(cacheKey, payload, TTL_MS)
  return NextResponse.json(payload)
}
