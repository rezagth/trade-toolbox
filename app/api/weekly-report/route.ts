import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const CACHE_TTL_MS = 15 * 60 * 1000 // 15 min

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

// ─── Types internes ───────────────────────────────────────────────────────────

type HTFFrame = { bias: string; ema50: number; ema200: number; close: number }
// Keys match INTERVAL_LABELS used in /api/fundamental/htf: "Weekly", "Daily", "H4"
type HTFData  = { pair: string; timeframes?: { Weekly?: HTFFrame; Daily?: HTFFrame; H4?: HTFFrame }; finalBias: string }
type MacroIndicator = { score: number; interestRate: number; gdp: number; cpi: number; unemployment: number }
type MacroData = { USD: MacroIndicator; EUR: MacroIndicator; GBP: MacroIndicator; eurusdBias: string; gbpusdBias: string }
type MacroAPIRaw = { scores?: { USD?: { score: number; indicators: Array<{ name: string; value: number }> }; EUR?: { score: number; indicators: Array<{ name: string; value: number }> }; GBP?: { score: number; indicators: Array<{ name: string; value: number }> } }; eurusdBias?: string; gbpusdBias?: string }
type DXYData   = { price: number; trend: string; ema50: number; ema200: number; eurusdImplication: string; gbpusdImplication: string; strength: number }
type BiasData  = { pair: string; finalBias: string; confidence: number; macroBias: string; dxyBias: string; htfBias: string; newsRisk: string }
type CalEvent  = { date: string; time: string; event: string; currency: string; flag: string; impact: string; isFuture: boolean; actual: string | null; forecast: string | null; surpriseDir: string | null }
type CalWeek   = { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; futureHighImpact: number; highImpact: number } }

function transformMacroData(raw: MacroAPIRaw): MacroData {
  const extract = (currency: "USD" | "EUR" | "GBP"): MacroIndicator => {
    const curr = raw.scores?.[currency]
    const indicators = curr?.indicators ?? []
    const byName = (name: string) => indicators.find((i) => i.name === name)?.value ?? 0
    return {
      score: curr?.score ?? 0,
      interestRate: byName("Interest Rate"),
      gdp: byName("GDP Growth"),
      cpi: byName("CPI Inflation"),
      unemployment: byName("Unemployment"),
    }
  }
  return {
    USD: extract("USD"),
    EUR: extract("EUR"),
    GBP: extract("GBP"),
    eurusdBias: raw.eurusdBias ?? "Neutral",
    gbpusdBias: raw.gbpusdBias ?? "Neutral",
  }
}

// ─── Génération des insights ──────────────────────────────────────────────────

function htfInsight(htf: HTFData, pair: string): string {
  const frames = [htf.timeframes?.Weekly?.bias, htf.timeframes?.Daily?.bias, htf.timeframes?.H4?.bias]
  const bullish = frames.filter((b) => b === "Bullish").length
  const bearish = frames.filter((b) => b === "Bearish").length

  if (bullish === 3) return `Alignement W1-D1-H4 haussier — structure macro ${pair} confirmée à la hausse`
  if (bearish === 3) return `Alignement W1-D1-H4 baissier — structure macro ${pair} confirmée à la baisse`
  if (bullish === 2) return `Majorité haussière (W1-D1) — H4 divergent, attendre confirmation sur le timeframe d'entrée`
  if (bearish === 2) return `Majorité baissière (W1-D1) — H4 divergent, attendre confirmation sur le timeframe d'entrée`
  return `Structure HTF mixte — absence de consensus, patience recommandée`
}

function macroInsight(macro: MacroData, pair: string): string {
  if (pair === "EURUSD") {
    const diff = (macro.USD?.score ?? 0) - (macro.EUR?.score ?? 0)
    if (diff > 15) return `Dollar macro nettement dominant (USD ${macro.USD?.score ?? 0} vs EUR ${macro.EUR?.score ?? 0}) — contexte fondamental bearish pour EURUSD`
    if (diff > 5)  return `Légère dominance macro USD (${macro.USD?.score ?? 0} vs ${macro.EUR?.score ?? 0}) — avantage modéré pour le dollar`
    if (diff < -15) return `Euro macro dominant (EUR ${macro.EUR?.score ?? 0} vs USD ${macro.USD?.score ?? 0}) — contexte fondamental bullish pour EURUSD`
    if (diff < -5)  return `Légère dominance macro EUR — avantage modéré pour l'euro`
    return `Équilibre macro USD/EUR — pas d'avantage fondamental clair, suivre le momentum technique`
  } else {
    const diff = (macro.USD?.score ?? 0) - (macro.GBP?.score ?? 0)
    if (diff > 15) return `Dollar macro nettement dominant (USD ${macro.USD?.score ?? 0} vs GBP ${macro.GBP?.score ?? 0}) — contexte fondamental bearish pour GBPUSD`
    if (diff > 5)  return `Légère dominance macro USD (${macro.USD?.score ?? 0} vs ${macro.GBP?.score ?? 0}) — avantage modéré pour le dollar`
    if (diff < -15) return `Sterling macro dominant (GBP ${macro.GBP?.score ?? 0} vs USD ${macro.USD?.score ?? 0}) — contexte fondamental bullish pour GBPUSD`
    if (diff < -5)  return `Légère dominance macro GBP — avantage modéré pour la livre`
    return `Équilibre macro USD/GBP — pas d'avantage fondamental clair, suivre le momentum technique`
  }
}

function dxyInsight(dxy: DXYData, pair: string): string {
  const p = dxy.price ?? 0
  const e50 = dxy.ema50 ?? 0
  const e200 = dxy.ema200 ?? 0
  const impl = pair === "EURUSD" ? dxy.eurusdImplication : dxy.gbpusdImplication
  const dir = impl === "Bullish" ? "haussier" : impl === "Bearish" ? "baissier" : "neutre"

  if (p > e200 && p > e50) return `DXY au-dessus EMA50 et EMA200 (${p.toFixed(2)}) — dollar en tendance structurelle → biais ${dir} sur ${pair}`
  if (p < e200 && p < e50) return `DXY sous EMA50 et EMA200 (${p.toFixed(2)}) — dollar en distribution → biais ${dir} sur ${pair}`
  if (p > e200 && p < e50) return `DXY au-dessus EMA200 mais sous EMA50 (${p.toFixed(2)}) — dollar en phase de correction dans une tendance haussière`
  return `DXY sous EMA200 mais au-dessus EMA50 (${p.toFixed(2)}) — rebond technique dans une tendance baissière du dollar`
}

function newsInsight(nextWeek: CalWeek | null): string {
  if (!nextWeek) return `Données calendrier indisponibles`
  const n = nextWeek.summary.futureHighImpact
  const events = nextWeek.events.filter((e) => e.impact === "high" && e.isFuture)
  const hasFOMC = events.some((e) => e.event.toLowerCase().includes("fomc") || e.event.toLowerCase().includes("rate decision") && e.currency === "USD")
  const hasNFP  = events.some((e) => e.event.toLowerCase().includes("nfp") || e.event.toLowerCase().includes("employment"))
  const hasECB  = events.some((e) => e.event.toLowerCase().includes("ecb"))
  const hasBOE  = events.some((e) => e.event.toLowerCase().includes("boe") || e.event.toLowerCase().includes("boe rate"))

  const keyEvents = [hasFOMC && "FOMC", hasNFP && "NFP", hasECB && "ECB", hasBOE && "BoE"].filter(Boolean).join(", ")

  if (n === 0) return `Semaine macro légère — pas d'événement High Impact à venir, conditions favorables au trading`
  if (n >= 4)  return `Semaine très chargée (${n} événements High Impact${keyEvents ? ` : ${keyEvents}` : ""}) — gestion du risque prioritaire, réduire l'exposition`
  if (n >= 2)  return `Semaine active (${n} événements High Impact${keyEvents ? ` : ${keyEvents}` : ""}) — vigilance accrue aux heures de publication`
  return `${n} événement High Impact${keyEvents ? ` (${keyEvents})` : ""} — surveiller l'horaire de publication`
}

function globalReco(bias: BiasData): { reco: string; detail: string } {
  const conf = bias.confidence ?? 0
  const dir = bias.finalBias

  if (dir === "Bullish" && conf >= 0.65) return { reco: "LONG privilégié", detail: `Confiance ${Math.round(conf * 100)}% — chercher setups haussiers sur pullback, invalidation si bris de structure baissier` }
  if (dir === "Bullish" && conf >= 0.4)  return { reco: "Tendance LONG modérée", detail: `Confiance ${Math.round(conf * 100)}% — biais haussier mais signal mixte, privilégier les setups haute conviction` }
  if (dir === "Bearish" && conf >= 0.65) return { reco: "SHORT privilégié", detail: `Confiance ${Math.round(conf * 100)}% — chercher setups baissiers sur retracement, invalidation si bris de structure haussier` }
  if (dir === "Bearish" && conf >= 0.4)  return { reco: "Tendance SHORT modérée", detail: `Confiance ${Math.round(conf * 100)}% — biais baissier mais signal mixte, privilégier les setups haute conviction` }
  return { reco: "NEUTRE — pas de biais", detail: `Confiance ${Math.round(conf * 100)}% — conditions macro/HTF contradictoires, rester observateur ou réduire la taille des positions` }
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

  const cacheKey = `weekly-report:${new Date().toISOString().slice(0, 13)}` // cache par heure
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
  const [macro, dxy, htfEU, htfGB, biasEU, biasGB, calThis, calNext] = await Promise.all([
    fetch(`${origin}/api/fundamental/macro`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/dxy`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/htf?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/htf?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/macro-calendar?weekStart=${thisMondayStr}`, fwd).then((r) => r.ok ? r.json() : null),
    fetch(`${origin}/api/macro-calendar?weekStart=${nextMondayStr}`, fwd).then((r) => r.ok ? r.json() : null),
  ])

  const macroD  = transformMacroData(macro as MacroAPIRaw)
  const dxyD    = dxy    as DXYData
  const htfEUD  = htfEU  as HTFData
  const htfGBD  = htfGB  as HTFData
  const biasEUD = biasEU as BiasData
  const biasGBD = biasGB as BiasData
  const calThisD = calThis as CalWeek | null
  const calNextD = calNext as CalWeek | null

  // Bâtir le rapport
  const recoEU = globalReco(biasEUD)
  const recoGB = globalReco(biasGBD)

  const weekLabel = (() => {
    const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }
    const sun = new Date(thisMonday.getTime() + 6 * 86400000)
    return `Semaine du ${thisMonday.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} au ${sun.toLocaleDateString("fr-FR", opts)}`
  })()

  const payload = {
    weekLabel,
    generatedAt: new Date().toISOString(),
    // ── Macro global ──
    macro: {
      USD: macroD.USD,
      EUR: macroD.EUR,
      GBP: macroD.GBP,
      eurusdBias: macroD.eurusdBias,
      gbpusdBias: macroD.gbpusdBias,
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
      htf: { weekly: htfEUD.timeframes?.Weekly?.bias, daily: htfEUD.timeframes?.Daily?.bias, h4: htfEUD.timeframes?.H4?.bias, final: htfEUD.finalBias },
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
      htf: { weekly: htfGBD.timeframes?.Weekly?.bias, daily: htfGBD.timeframes?.Daily?.bias, h4: htfGBD.timeframes?.H4?.bias, final: htfGBD.finalBias },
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
