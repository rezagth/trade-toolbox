import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { aggregateBias, biasToScore, type Bias, type NewsRisk } from "@/lib/fundamental-engines"

const LAST_SIGNAL_TTL_MS = 7 * 24 * 60 * 60 * 1000
const HISTORY_TTL_MS = 365 * 24 * 60 * 60 * 1000
const HISTORY_LIMIT = 1500

type BiasHistoryEntry = {
  pair: string
  timestamp: string
  finalBias: "BUY" | "SELL" | "NEUTRAL"
  confidence: number
  rawScore: number
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: NewsRisk
  macroScore: number
  dxyScore: number
  htfScore: number
  regimeChanged: boolean
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

async function fetchInternal(path: string, baseUrl: string, pair?: string): Promise<object> {
  const url = pair ? `${baseUrl}${path}?pair=${pair}` : `${baseUrl}${path}`
  const res = await fetch(url, {
    headers: { Cookie: `${AUTH_COOKIE_NAME}=${baseUrl}` }, // auth forwarded via cookie
    next: { revalidate: 0 },
  })
  if (!res.ok) return {}
  return res.json()
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const pair = (searchParams.get("pair") ?? "EURUSD").toUpperCase()

  const SUPPORTED_PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"]
  if (!SUPPORTED_PAIRS.includes(pair)) {
    return NextResponse.json({ error: "Invalid pair" }, { status: 400 })
  }

  // Get the base origin from the request
  const origin = new URL(req.url).origin

  // Fetch all engines in parallel
  const [calendarData, macroData, dxyData, htfData] = await Promise.all([
    fetch(`${origin}/api/fundamental/calendar`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
    }).then((r) => (r.ok ? r.json() : {})),
    fetch(`${origin}/api/fundamental/macro`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
    }).then((r) => (r.ok ? r.json() : {})),
    fetch(`${origin}/api/fundamental/dxy`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
    }).then((r) => (r.ok ? r.json() : {})),
    fetch(`${origin}/api/fundamental/htf?pair=${pair}`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
    }).then((r) => (r.ok ? r.json() : {})),
  ])

  // Extract biases
  const newsRisk: NewsRisk = (calendarData as { newsRisk?: string })?.newsRisk as NewsRisk ?? "Low"

  const usdScore: number = (macroData as { scores?: { USD?: { score?: number } } })?.scores?.USD?.score ?? 0

  // Macro bias depends on the pair semantics
  let macroBiasRaw: string
  if (pair === "EURUSD") {
    macroBiasRaw = (macroData as { eurusdBias?: string })?.eurusdBias ?? "Neutral"
  } else if (pair === "GBPUSD") {
    macroBiasRaw = (macroData as { gbpusdBias?: string })?.gbpusdBias ?? "Neutral"
  } else if (pair === "USDJPY") {
    // USD strong → USDJPY bullish (no JPY data, proxy: USD score direction)
    macroBiasRaw = usdScore >= 55 ? "Bullish" : usdScore <= 45 ? "Bearish" : "Neutral"
  } else {
    // XAUUSD: USD strong → Gold bearish (inverse)
    macroBiasRaw = usdScore >= 55 ? "Bearish" : usdScore <= 45 ? "Bullish" : "Neutral"
  }

  // DXY implication depends on the pair
  let dxyBiasRaw: string
  if (pair === "EURUSD") {
    dxyBiasRaw = (dxyData as { eurusdImplication?: string })?.eurusdImplication ?? "Neutral"
  } else if (pair === "GBPUSD") {
    dxyBiasRaw = (dxyData as { gbpusdImplication?: string })?.gbpusdImplication ?? "Neutral"
  } else if (pair === "USDJPY") {
    // DXY and USDJPY move together
    const dxyTrend: string = (dxyData as { trend?: string })?.trend ?? "Neutral"
    dxyBiasRaw = dxyTrend === "Bullish" ? "Bullish" : dxyTrend === "Bearish" ? "Bearish" : "Neutral"
  } else {
    // XAUUSD inverse of DXY
    const dxyTrend: string = (dxyData as { trend?: string })?.trend ?? "Neutral"
    dxyBiasRaw = dxyTrend === "Bullish" ? "Bearish" : dxyTrend === "Bearish" ? "Bullish" : "Neutral"
  }

  const htfBiasRaw: string = (htfData as { finalBias?: string })?.finalBias ?? "Neutral"

  // Convert to scores (+1 Bullish, -1 Bearish, 0 Neutral)
  const macroScore = biasToScore(macroBiasRaw as Bias)
  const dxyScore = biasToScore(dxyBiasRaw as Bias)
  const htfScore = biasToScore(htfBiasRaw as Bias)

  const result = aggregateBias({ macroScore, dxyScore, htfScore, newsRisk })

  const macroScorePair = pair === "EURUSD"
    ? (macroData as { scores?: { EUR?: { score?: number } } })?.scores?.EUR?.score ?? 0
    : pair === "GBPUSD"
      ? (macroData as { scores?: { GBP?: { score?: number } } })?.scores?.GBP?.score ?? 0
      : usdScore

  const confidenceLabel = result.confidence >= 70
    ? "Forte"
    : result.confidence >= 45
      ? "Moyenne"
      : "Faible"

  const reasonLines = [
    `Macro: ${macroBiasRaw} (USD ${usdScore} vs pair ${macroScorePair})`,
    `DXY: ${dxyBiasRaw}`,
    `HTF: ${htfBiasRaw}`,
    `News risk: ${newsRisk}`,
  ]

  const previousKey = `fundamental:bias:last:${pair}`
  const previous = await getCached<{ finalBias: string; confidence: number; rawScore: number }>(previousKey)
  const regimeChange = {
    changed: previous ? previous.finalBias !== result.direction : false,
    from: previous?.finalBias ?? null,
    to: result.direction,
    confidenceDelta: previous ? +(result.confidence - previous.confidence).toFixed(2) : 0,
    scoreDelta: previous ? +(result.rawScore - previous.rawScore).toFixed(4) : 0,
  }

  const payload = {
    pair,
    macroBias: macroBiasRaw,
    dxyBias: dxyBiasRaw,
    htfBias: htfBiasRaw,
    newsRisk,
    finalBias: result.direction,
    confidence: result.confidence,
    confidenceLabel,
    rawScore: result.rawScore,
    reasons: reasonLines,
    breakdown: {
      macro: { score: macroScore, weight: 0.4, contribution: +(macroScore * 0.4).toFixed(3) },
      dxy: { score: dxyScore, weight: 0.25, contribution: +(dxyScore * 0.25).toFixed(3) },
      htf: { score: htfScore, weight: 0.25, contribution: +(htfScore * 0.25).toFixed(3) },
      news: { risk: newsRisk, weight: 0.1 },
    },
    explanation: {
      summary: `${pair}: ${result.direction} (${result.confidence}%, ${confidenceLabel})`,
      drivers: {
        macro: macroBiasRaw,
        dxy: dxyBiasRaw,
        htf: htfBiasRaw,
        newsRisk,
      },
    },
    regimeChange,
    dataQuality: {
      macroMethodology: (macroData as { methodology?: string })?.methodology ?? "unknown",
      dxySymbol: (dxyData as { symbol?: string })?.symbol ?? "DX-Y.NYB",
      dxyLastUpdated: (dxyData as { lastUpdated?: string })?.lastUpdated ?? null,
      dxyCandleCount: (dxyData as { dataQuality?: { candleCount?: number } })?.dataQuality?.candleCount ?? null,
      htfFinalBias: (htfData as { finalBias?: string })?.finalBias ?? "Neutral",
    },
    lastUpdated: new Date().toISOString(),
  }

  const historyKey = `fundamental:bias:history:${pair}`
  const existingHistory = await getCached<BiasHistoryEntry[]>(historyKey)
  const history = Array.isArray(existingHistory) ? existingHistory : []

  const nowIso = new Date().toISOString()
  const latest = history.length > 0 ? history[history.length - 1] : null
  const minutesSinceLast = latest ? (Date.now() - new Date(latest.timestamp).getTime()) / 60000 : Number.POSITIVE_INFINITY
  const shouldAppend =
    !latest ||
    latest.finalBias !== result.direction ||
    Math.abs(latest.confidence - result.confidence) >= 5 ||
    Math.abs(latest.rawScore - result.rawScore) >= 0.05 ||
    minutesSinceLast >= 30

  if (shouldAppend) {
    const entry: BiasHistoryEntry = {
      pair,
      timestamp: nowIso,
      finalBias: result.direction,
      confidence: result.confidence,
      rawScore: result.rawScore,
      macroBias: macroBiasRaw,
      dxyBias: dxyBiasRaw,
      htfBias: htfBiasRaw,
      newsRisk,
      macroScore,
      dxyScore,
      htfScore,
      regimeChanged: regimeChange.changed,
    }

    const trimmed = [...history, entry].slice(-HISTORY_LIMIT)
    await setCached(historyKey, trimmed, HISTORY_TTL_MS)
  }

  await setCached(
    previousKey,
    { finalBias: result.direction, confidence: result.confidence, rawScore: result.rawScore },
    LAST_SIGNAL_TTL_MS,
  )

  return NextResponse.json(payload)
}
