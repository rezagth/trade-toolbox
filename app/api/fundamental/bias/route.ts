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

  if (!["EURUSD", "GBPUSD"].includes(pair)) {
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

  const macroBiasRaw: string =
    pair === "EURUSD"
      ? ((macroData as { eurusdBias?: string })?.eurusdBias ?? "Neutral")
      : ((macroData as { gbpusdBias?: string })?.gbpusdBias ?? "Neutral")

  const dxyBiasRaw: string =
    pair === "EURUSD"
      ? ((dxyData as { eurusdImplication?: string })?.eurusdImplication ?? "Neutral")
      : ((dxyData as { gbpusdImplication?: string })?.gbpusdImplication ?? "Neutral")

  const htfBiasRaw: string = (htfData as { finalBias?: string })?.finalBias ?? "Neutral"

  // Convert to scores (+1 Bullish, -1 Bearish, 0 Neutral)
  const macroScore = biasToScore(macroBiasRaw as Bias)
  const dxyScore = biasToScore(dxyBiasRaw as Bias)
  const htfScore = biasToScore(htfBiasRaw as Bias)

  const result = aggregateBias({ macroScore, dxyScore, htfScore, newsRisk })

  const payload = {
    pair,
    macroBias: macroBiasRaw,
    dxyBias: dxyBiasRaw,
    htfBias: htfBiasRaw,
    newsRisk,
    finalBias: result.direction,
    confidence: result.confidence,
    rawScore: result.rawScore,
    breakdown: {
      macro: { score: macroScore, weight: 0.4, contribution: +(macroScore * 0.4).toFixed(3) },
      dxy: { score: dxyScore, weight: 0.25, contribution: +(dxyScore * 0.25).toFixed(3) },
      htf: { score: htfScore, weight: 0.25, contribution: +(htfScore * 0.25).toFixed(3) },
      news: { risk: newsRisk, weight: 0.1 },
    },
    lastUpdated: new Date().toISOString(),
  }

  return NextResponse.json(payload)
}
