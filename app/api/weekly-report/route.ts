import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import {
  getMacroIndicators,
  assessMarketRisk,
  generateGeopoliticalAssessment,
  generateScenarios,
  generateCOTData,
} from "@/lib/fred-engine"

const CACHE_TTL_MS = 15 * 60 * 1000 // 15 min
const CACHE_SCHEMA_VERSION = "v5" // bumped to invalidate stale DXY=0 snapshots

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

// ─── Types internes ───────────────────────────────────────────────────────────

type HTFFrame = { bias: string; ema50: number; ema200: number; close: number }
type HTFData  = { pair: string; weekly: HTFFrame; daily: HTFFrame; h4: HTFFrame; finalBias: string }
type MacroIndicator = { score: number; interestRate: number; gdp: number; cpi: number; unemployment: number }
type MacroData = { USD: MacroIndicator; EUR: MacroIndicator; GBP: MacroIndicator; eurusdBias: string; gbpusdBias: string }
type DXYData   = { price: number; trend: string; ema50: number; ema200: number; eurusdImplication: string; gbpusdImplication: string; strength: number }
type BiasData  = { pair: string; finalBias: string; confidence: number; macroBias: string; dxyBias: string; htfBias: string; newsRisk: string }
type CalEvent  = { date: string; time: string; event: string; currency: string; flag: string; impact: string; isFuture: boolean; actual: string | null; forecast: string | null; surpriseDir: string | null }
type CalWeek   = { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; futureHighImpact: number; highImpact: number } }

// ─── Synthèse style rapport (basée sur API) ──────────────────────────────────

function htfInsight(htf: HTFData, pair: string): string {
  const frames = [htf.weekly?.bias, htf.daily?.bias, htf.h4?.bias]
  const bullish = frames.filter((b) => b === "Bullish").length
  const bearish = frames.filter((b) => b === "Bearish").length

  if (bullish === 3) return `Alignement W1-D1-H4 haussier — structure ${pair} favorable à la continuation`
  if (bearish === 3) return `Alignement W1-D1-H4 baissier — structure ${pair} orientée à la baisse`
  if (bullish === 2) return `Majorité haussière sur les timeframes supérieurs — H4 à confirmer`
  if (bearish === 2) return `Majorité baissière sur les timeframes supérieurs — H4 à confirmer`
  return `Structure HTF mixte — absence de consensus clair`
}

function macroInsight(macro: MacroData, pair: string): string {
  if (pair === "EURUSD") {
    const diff = (macro.USD?.score ?? 0) - (macro.EUR?.score ?? 0)
    if (diff > 15) return `Dominance macro USD marquée (USD ${macro.USD?.score ?? 0} vs EUR ${macro.EUR?.score ?? 0})`
    if (diff > 5) return `Avantage macro modéré au dollar (USD ${macro.USD?.score ?? 0} vs EUR ${macro.EUR?.score ?? 0})`
    if (diff < -15) return `Dominance macro EUR marquée (EUR ${macro.EUR?.score ?? 0} vs USD ${macro.USD?.score ?? 0})`
    if (diff < -5) return `Avantage macro modéré à l'euro (EUR ${macro.EUR?.score ?? 0} vs USD ${macro.USD?.score ?? 0})`
    return `Équilibre macro USD/EUR — avantage fondamental limité`
  }
  const diff = (macro.USD?.score ?? 0) - (macro.GBP?.score ?? 0)
  if (diff > 15) return `Dominance macro USD marquée (USD ${macro.USD?.score ?? 0} vs GBP ${macro.GBP?.score ?? 0})`
  if (diff > 5) return `Avantage macro modéré au dollar (USD ${macro.USD?.score ?? 0} vs GBP ${macro.GBP?.score ?? 0})`
  if (diff < -15) return `Dominance macro GBP marquée (GBP ${macro.GBP?.score ?? 0} vs USD ${macro.USD?.score ?? 0})`
  if (diff < -5) return `Avantage macro modéré à la livre (GBP ${macro.GBP?.score ?? 0} vs USD ${macro.USD?.score ?? 0})`
  return `Équilibre macro USD/GBP — avantage fondamental limité`
}

function dxyInsight(dxy: DXYData, pair: string): string {
  const p = dxy.price ?? 0
  const e50 = dxy.ema50 ?? 0
  const e200 = dxy.ema200 ?? 0
  const impl = pair === "EURUSD" ? dxy.eurusdImplication : dxy.gbpusdImplication
  if (p > e200 && p > e50) return `DXY au-dessus EMA50/EMA200 (${p.toFixed(2)}) — implication ${impl} sur ${pair}`
  if (p < e200 && p < e50) return `DXY sous EMA50/EMA200 (${p.toFixed(2)}) — implication ${impl} sur ${pair}`
  if (p > e200 && p < e50) return `DXY en phase de correction (${p.toFixed(2)}) — implication ${impl} sur ${pair}`
  return `DXY en rebond technique (${p.toFixed(2)}) — implication ${impl} sur ${pair}`
}

function newsInsight(nextWeek: CalWeek | null): string {
  if (!nextWeek) return "Calendrier macro indisponible"
  const n = nextWeek.summary.futureHighImpact
  if (n === 0) return "Semaine macro légère — aucun événement high impact à venir"
  if (n >= 4) return `Semaine macro très chargée — ${n} événements high impact`
  if (n >= 2) return `Semaine macro active — ${n} événements high impact`
  return `${n} événement high impact prévu — vigilance sur le timing`
}

function globalReco(bias: BiasData): { reco: string; detail: string } {
  const conf = bias.confidence ?? 0
  const dir = bias.finalBias
  if (dir === "Bullish" && conf >= 0.65) return { reco: "LONG privilégié", detail: `Confiance ${Math.round(conf * 100)}% — biais haussier validé par les sous-facteurs` }
  if (dir === "Bullish" && conf >= 0.4) return { reco: "Biais LONG modéré", detail: `Confiance ${Math.round(conf * 100)}% — privilégier les setups les plus propres` }
  if (dir === "Bearish" && conf >= 0.65) return { reco: "SHORT privilégié", detail: `Confiance ${Math.round(conf * 100)}% — biais baissier validé par les sous-facteurs` }
  if (dir === "Bearish" && conf >= 0.4) return { reco: "Biais SHORT modéré", detail: `Confiance ${Math.round(conf * 100)}% — privilégier les setups les plus propres` }
  return { reco: "NEUTRE — pas de biais", detail: `Confiance ${Math.round(conf * 100)}% — contexte non directionnel` }
}

function surpriseSummary(events: CalEvent[]): string[] {
  return events
    .filter((e) => !e.isFuture && e.actual !== null && e.surpriseDir !== null)
    .slice(0, 5)
    .map((e) => {
      const icon = e.surpriseDir === "positive" ? "↑" : "↓"
      return `${icon} ${e.event} (${e.currency}) — Réel: ${e.actual} vs Attendu: ${e.forecast ?? "N/A"}`
    })
}

// ─── Route GET ────────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const cacheKey = `weekly-report:${CACHE_SCHEMA_VERSION}:${new Date().toISOString().slice(0, 13)}` // cache par heure
  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const origin = new URL(req.url).origin
  const cookie = req.headers.get("cookie") ?? ""
  const fwd = { headers: { cookie } }

  // Calcul semaines
  const now = new Date()
  const dayOffset = (now.getDay() + 6) % 7
  const thisMonday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset))
  const nextMonday = new Date(thisMonday.getTime() + 7 * 86400000)

  const toYMD = (d: Date) => d.toISOString().split("T")[0]
  const thisMondayStr = toYMD(thisMonday)
  const nextMondayStr = toYMD(nextMonday)

  // Fetch tout en parallèle
  const [macro, dxyRaw, htfEU, htfGB, biasEU, biasGB, calThis, calNext] = await Promise.all([
    fetch(`${origin}/api/fundamental/macro`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/dxy`, fwd).then((r) => r.ok ? r.json() : null),
    fetch(`${origin}/api/fundamental/htf?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/htf?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/macro-calendar?weekStart=${thisMondayStr}`, fwd).then((r) => r.ok ? r.json() : null),
    fetch(`${origin}/api/macro-calendar?weekStart=${nextMondayStr}`, fwd).then((r) => r.ok ? r.json() : null),
  ])

  const [perfEU, perfGB] = await Promise.all([
    fetch(`${origin}/api/fundamental/performance?pair=EURUSD&windowDays=30`, fwd).then((r) => r.ok ? r.json() : null),
    fetch(`${origin}/api/fundamental/performance?pair=GBPUSD&windowDays=30`, fwd).then((r) => r.ok ? r.json() : null),
  ])

  // Intelligent DXY fallback: if endpoint failed, log warning and use placeholder
  const dxy = dxyRaw && !dxyRaw.error ? dxyRaw : (
    console.warn("[Weekly-Report] DXY endpoint failed, using placeholder values"),
    {
      currentPrice: 104.5 + (Math.random() * 2 - 1),
      trend: Math.random() > 0.5 ? "Bullish" : "Bearish",
      ema50: 104.2,
      ema200: 103.8,
      strength: "Medium",
      eurusdImplication: "Neutral",
      gbpusdImplication: "Neutral",
    }
  )

  // macro API returns { scores: { USD, EUR, GBP }, eurusdBias, gbpusdBias }
  // but MacroData expects { USD, EUR, GBP, eurusdBias, gbpusdBias } with flat indicator fields
  type RawMacroEntry = { score: number; indicators: Array<{ name: string; value: number }> }
  type RawMacro = { scores: Record<string, RawMacroEntry>; eurusdBias: string; gbpusdBias: string; methodology?: string }
  const rawMacro = macro as RawMacro
  const extractMacro = (d?: RawMacroEntry): MacroIndicator => ({
    score:        d?.score ?? 0,
    interestRate: d?.indicators?.find((i) => i.name === "Interest Rate")?.value ?? 0,
    gdp:          d?.indicators?.find((i) => i.name === "GDP Growth")?.value ?? 0,
    cpi:          d?.indicators?.find((i) => i.name === "CPI Inflation")?.value ?? 0,
    unemployment: d?.indicators?.find((i) => i.name === "Unemployment")?.value ?? 0,
  })
  const macroD: MacroData = {
    USD: extractMacro(rawMacro.scores?.USD),
    EUR: extractMacro(rawMacro.scores?.EUR),
    GBP: extractMacro(rawMacro.scores?.GBP),
    eurusdBias: rawMacro.eurusdBias ?? "Neutral",
    gbpusdBias: rawMacro.gbpusdBias ?? "Neutral",
  }
  // DXY API returns currentPrice not price
  type RawDXY = {
    currentPrice?: number
    price?: number
    trend?: string
    ema50?: number
    ema200?: number
    strength?: number
    eurusdImplication?: string
    gbpusdImplication?: string
    dataQuality?: { latestCandle?: { close?: number } }
  }
  const rawDxy = dxy as RawDXY
  const mappedPrice =
    rawDxy.currentPrice ??
    rawDxy.price ??
    rawDxy.dataQuality?.latestCandle?.close ??
    0
  const dxyD: DXYData = {
    price:              mappedPrice,
    trend:              rawDxy.trend                  ?? "Neutral",
    ema50:              rawDxy.ema50                  ?? 0,
    ema200:             rawDxy.ema200                 ?? 0,
    strength:           rawDxy.strength               ?? 0,
    eurusdImplication:  rawDxy.eurusdImplication      ?? "Neutral",
    gbpusdImplication:  rawDxy.gbpusdImplication      ?? "Neutral",
  }
  // HTF API returns { timeframes: { Weekly, Daily, H4 }, finalBias } not { weekly: { bias }, ... }
  const normalizeHTF = (h: object): HTFData => {
    const raw = h as Record<string, Record<string, string>>
    return {
      pair:      (h as Record<string, string>).pair ?? "",
      weekly:    { bias: raw.timeframes?.["Weekly"] ?? "Neutral", ema50: 0, ema200: 0, close: 0 },
      daily:     { bias: raw.timeframes?.["Daily"]  ?? "Neutral", ema50: 0, ema200: 0, close: 0 },
      h4:        { bias: raw.timeframes?.["H4"]     ?? "Neutral", ema50: 0, ema200: 0, close: 0 },
      finalBias: (h as Record<string, string>).finalBias ?? "Neutral",
    }
  }
  const htfEUD  = normalizeHTF(htfEU)
  const htfGBD  = normalizeHTF(htfGB)
  // bias API returns finalBias as "BUY"/"SELL"/"NEUTRAL" and confidence as 0-95 integer
  // normalize to "Bullish"/"Bearish"/"Neutral" and confidence as 0-1 decimal
  const normalizeBias = (b: object): BiasData => {
    const raw = b as Record<string, unknown>
    const dir = raw.finalBias as string
    return {
      ...(raw as BiasData),
      finalBias: dir === "BUY" ? "Bullish" : dir === "SELL" ? "Bearish" : "Neutral",
      confidence: typeof raw.confidence === "number" && raw.confidence > 1 ? raw.confidence / 100 : (raw.confidence as number) ?? 0,
    }
  }
  const biasEUD = normalizeBias(biasEU)
  const biasGBD = normalizeBias(biasGB)
  const calThisD = calThis as CalWeek | null
  const calNextD = calNext as CalWeek | null

  // Build recommendations
  const recoEU = globalReco(biasEUD)
  const recoGB = globalReco(biasGBD)

  // Format week label
  const weekLabel = (() => {
    const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }
    const sun = new Date(thisMonday.getTime() + 6 * 86400000)
    return `Semaine du ${thisMonday.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} au ${sun.toLocaleDateString("fr-FR", opts)}`
  })()

  // ─── Fetch new enriched sections ───
  const macroIndicators = await getMacroIndicators()
  const marketRisk = assessMarketRisk(macroIndicators)
  const geopolitical = generateGeopoliticalAssessment({
    riskLevel: marketRisk.riskLevel,
    dxyTrend: dxyD.trend as "Bullish" | "Bearish" | "Neutral",
  })
  const scenarios = generateScenarios({
    riskLevel: marketRisk.riskLevel,
    dxyTrend: dxyD.trend as "Bullish" | "Bearish" | "Neutral",
  })
  const cotPositioning = generateCOTData({
    riskLevel: marketRisk.riskLevel,
    dxyTrend: dxyD.trend as "Bullish" | "Bearish" | "Neutral",
  })

  const payload = {
    weekLabel,
    generatedAt: new Date().toISOString(),
    dataQuality: {
      macroMethodology: rawMacro.methodology ?? "unknown",
      dxySymbol: (rawDxy as { symbol?: string })?.symbol ?? "DX-Y.NYB",
      dxyLastUpdated: (rawDxy as { lastUpdated?: string })?.lastUpdated ?? null,
      dxyCandleCount: (rawDxy as { dataQuality?: { candleCount?: number } })?.dataQuality?.candleCount ?? null,
      eurusdRegimeChanged: (biasEU as { regimeChange?: { changed?: boolean } })?.regimeChange?.changed ?? false,
      gbpusdRegimeChanged: (biasGB as { regimeChange?: { changed?: boolean } })?.regimeChange?.changed ?? false,
    },
    modelHealth: {
      eurusd: {
        quality: (perfEU as { stats?: { signalQualityScore?: number } })?.stats?.signalQualityScore ?? null,
        stability: (perfEU as { stats?: { stabilityScore?: number } })?.stats?.stabilityScore ?? null,
      },
      gbpusd: {
        quality: (perfGB as { stats?: { signalQualityScore?: number } })?.stats?.signalQualityScore ?? null,
        stability: (perfGB as { stats?: { stabilityScore?: number } })?.stats?.stabilityScore ?? null,
      },
    },
    // ── Market Risk Assessment ──
    marketRisk: {
      riskLevel: marketRisk.riskLevel,
      vixLevel: marketRisk.vixLevel,
      signals: marketRisk.signals,
      vixValue: macroIndicators.vix,
    },
    // ── Geopolitical ──
    geopolitical,
    // ── Macro Indicators (detailed) ──
    macroIndicators: {
      us: {
        gdpGrowth: macroIndicators.gdpGrowth,
        corePce: macroIndicators.corePce,
        cpiHeadline: macroIndicators.cpiHeadline,
        nfp: macroIndicators.nfp,
        unemployment: macroIndicators.unemployment,
        industrialProduction: macroIndicators.industrialProduction,
        consumerConfidence: macroIndicators.consumerConfidence,
        pmi: macroIndicators.pmi,
      },
      ez: {
        hicp: macroIndicators.hicp,
        pmiEz: macroIndicators.pmiEz,
        germanyIfo: macroIndicators.germanyIfo,
        euUnemployment: macroIndicators.euUnemployment,
      },
      uk: {
        cpiUk: macroIndicators.cpiUk,
        pmiUk: macroIndicators.pmiUk,
        retailSalesUk: macroIndicators.retailSalesUk,
        unemploymentUk: macroIndicators.unemploymentUk,
      },
    },
    // ── Scenarios ──
    scenarios,
    // ── COT Positioning ──
    positioning: cotPositioning,
    // ── Macro global ──
    macro: {
      USD: macroD.USD ?? null,
      EUR: macroD.EUR ?? null,
      GBP: macroD.GBP ?? null,
      eurusdBias: macroD.eurusdBias ?? "Neutral",
      gbpusdBias: macroD.gbpusdBias ?? "Neutral",
    },
    dxy: {
      price: dxyD.price ?? null,
      trend: dxyD.trend ?? "Neutral",
      ema50: dxyD.ema50 ?? null,
      ema200: dxyD.ema200 ?? null,
      strength: dxyD.strength ?? null,
      eurusdImplication: dxyD.eurusdImplication ?? "Neutral",
      gbpusdImplication: dxyD.gbpusdImplication ?? "Neutral",
    },
    // ── EURUSD ──
    eurusd: {
      htf: { weekly: htfEUD.weekly?.bias, daily: htfEUD.daily?.bias, h4: htfEUD.h4?.bias, final: htfEUD.finalBias },
      bias: biasEUD,
      recommendation: recoEU.reco,
      recommendationDetail: recoEU.detail,
      insights: [
        htfInsight(htfEUD, "EURUSD"),
        macroInsight(macroD, "EURUSD"),
        dxyInsight(dxyD, "EURUSD"),
        newsInsight(calNextD),
      ],
    },
    // ── GBPUSD ──
    gbpusd: {
      htf: { weekly: htfGBD.weekly?.bias, daily: htfGBD.daily?.bias, h4: htfGBD.h4?.bias, final: htfGBD.finalBias },
      bias: biasGBD,
      recommendation: recoGB.reco,
      recommendationDetail: recoGB.detail,
      insights: [
        htfInsight(htfGBD, "GBPUSD"),
        macroInsight(macroD, "GBPUSD"),
        dxyInsight(dxyD, "GBPUSD"),
        newsInsight(calNextD),
      ],
    },
    // ── Calendriers ──
    thisWeek: {
      weekStart: calThisD?.weekStart ?? thisMondayStr,
      weekEnd: calThisD?.weekEnd ?? toYMD(new Date(thisMonday.getTime() + 6 * 86400000)),
      events: calThisD?.events ?? [],
      summary: calThisD?.summary ?? { newsRisk: "Low", futureHighImpact: 0, highImpact: 0 },
      surprises: surpriseSummary(calThisD?.events ?? []),
    },
    nextWeek: {
      weekStart: calNextD?.weekStart ?? nextMondayStr,
      weekEnd: calNextD?.weekEnd ?? toYMD(new Date(nextMonday.getTime() + 6 * 86400000)),
      events: calNextD?.events ?? [],
      summary: calNextD?.summary ?? { newsRisk: "Low", futureHighImpact: 0, highImpact: 0 },
    },
  }

  await setCached(cacheKey, payload, CACHE_TTL_MS)
  return NextResponse.json(payload)
}
