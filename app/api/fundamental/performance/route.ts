import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached } from "@/lib/fundamental-cache"

type BiasHistoryEntry = {
  pair: string
  timestamp: string
  finalBias: "BUY" | "SELL" | "NEUTRAL"
  confidence: number
  rawScore: number
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: "High" | "Medium" | "Low"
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

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const pair = (searchParams.get("pair") ?? "EURUSD").toUpperCase()
  const windowDaysRaw = Number(searchParams.get("windowDays") ?? "30")
  const windowDays = Number.isFinite(windowDaysRaw) ? clamp(Math.round(windowDaysRaw), 1, 365) : 30

  const SUPPORTED_PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"]
  if (!SUPPORTED_PAIRS.includes(pair)) {
    return NextResponse.json({ error: "Invalid pair" }, { status: 400 })
  }

  const historyKey = `fundamental:bias:history:${pair}`
  const history = (await getCached<BiasHistoryEntry[]>(historyKey)) ?? []

  const sinceTs = Date.now() - windowDays * 24 * 60 * 60 * 1000
  const windowed = history.filter((h) => new Date(h.timestamp).getTime() >= sinceTs)

  if (windowed.length === 0) {
    return NextResponse.json({
      pair,
      windowDays,
      totalSignals: 0,
      message: "No signal history available yet for this window.",
      stats: null,
      recentSignals: [],
      generatedAt: new Date().toISOString(),
    })
  }

  const directionCount = { BUY: 0, SELL: 0, NEUTRAL: 0 }
  let confidenceSum = 0
  let rawAbsSum = 0
  let agreementCount = 0
  let highRiskCount = 0

  for (const e of windowed) {
    directionCount[e.finalBias]++
    confidenceSum += e.confidence
    rawAbsSum += Math.abs(e.rawScore)

    const nonZero = [e.macroScore, e.dxyScore, e.htfScore].filter((v) => v !== 0)
    const allBull = nonZero.length >= 2 && nonZero.every((v) => v > 0)
    const allBear = nonZero.length >= 2 && nonZero.every((v) => v < 0)
    if (allBull || allBear) agreementCount++

    if (e.newsRisk === "High") highRiskCount++
  }

  let transitionRegimeChanges = 0
  for (let i = 1; i < windowed.length; i++) {
    if (windowed[i - 1].finalBias !== windowed[i].finalBias) transitionRegimeChanges++
  }

  const avgConfidence = +(confidenceSum / windowed.length).toFixed(2)
  const avgAbsScore = +(rawAbsSum / windowed.length).toFixed(4)
  const agreementRate = +(agreementCount / windowed.length).toFixed(3)
  const regimeChangeRate = +(transitionRegimeChanges / Math.max(1, windowed.length - 1)).toFixed(3)
  const highRiskRate = +(highRiskCount / windowed.length).toFixed(3)

  const stabilityScore = Math.round(clamp((1 - regimeChangeRate) * 100, 0, 100))
  const signalQualityScore = Math.round(
    clamp(avgConfidence * 0.7 + agreementRate * 100 * 0.3 - highRiskRate * 15, 0, 100),
  )

  return NextResponse.json({
    pair,
    windowDays,
    totalSignals: windowed.length,
    stats: {
      directionCount,
      avgConfidence,
      avgAbsScore,
      agreementRate,
      regimeChanges: transitionRegimeChanges,
      regimeChangeRate,
      highRiskRate,
      stabilityScore,
      signalQualityScore,
    },
    recentSignals: windowed.slice(-30),
    generatedAt: new Date().toISOString(),
    methodology: {
      note: "Signal quality is a model-health metric, not realized PnL.",
      components: [
        "avgConfidence",
        "component agreement rate",
        "regime change frequency",
        "high-risk news exposure",
      ],
    },
  })
}
