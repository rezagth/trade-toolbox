import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { aggregateBias, biasToScore, type Bias, type NewsRisk } from "@/lib/fundamental-engines"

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
    lastUpdated: new Date().toISOString(),
  }

  return NextResponse.json(payload)
}
