import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 min — données du jour actualisées fréquemment
const CACHE_SCHEMA_VERSION = "v2"

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

// ─── Session timing (UTC) ─────────────────────────────────────────────────────

type SessionStatus = "inactive" | "active" | "killzone"
type SessionInfo = {
  name: string
  status: SessionStatus
  opensAt: string   // HH:MM UTC
  closesAt: string
  minutesUntilOpen: number | null  // null si déjà ouverte
  minutesUntilClose: number | null // null si fermée
}

function getSessionInfo(nowUtc: Date): {
  sessions: SessionInfo[]
  activeSessions: string[]
  nextEvent: string
} {
  const h = nowUtc.getUTCHours()
  const m = nowUtc.getUTCMinutes()
  const totalMin = h * 60 + m

  const sessionDefs = [
    { name: "Asian Killzone",     open: 0 * 60,        close: 4 * 60,        type: "killzone" as const },
    { name: "London",             open: 7 * 60,         close: 17 * 60,       type: "active"   as const },
    { name: "London Open KZ",     open: 7 * 60,         close: 9 * 60,        type: "killzone" as const },
    { name: "New York",           open: 13 * 60 + 30,   close: 22 * 60,       type: "active"   as const },
    { name: "NY Open KZ",         open: 12 * 60,        close: 13 * 60,       type: "killzone" as const },
    { name: "London Close KZ",    open: 15 * 60,        close: 16 * 60,       type: "killzone" as const },
  ]

  const toHHMM = (min: number) => {
    const hh = Math.floor(min / 60) % 24
    const mm = min % 60
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
  }

  const sessions: SessionInfo[] = sessionDefs.map((s) => {
    const isOpen = totalMin >= s.open && totalMin < s.close
    return {
      name: s.name,
      status: isOpen ? s.type : "inactive",
      opensAt: toHHMM(s.open),
      closesAt: toHHMM(s.close),
      minutesUntilOpen: isOpen ? null : totalMin < s.open ? s.open - totalMin : (24 * 60 - totalMin + s.open),
      minutesUntilClose: isOpen ? s.close - totalMin : null,
    }
  })

  const activeSessions = sessions
    .filter((s) => s.status !== "inactive")
    .map((s) => s.name)

  const nextOpening = sessions
    .filter((s) => s.status === "inactive" && s.minutesUntilOpen !== null)
    .sort((a, b) => (a.minutesUntilOpen ?? 999) - (b.minutesUntilOpen ?? 999))[0]

  const nextEvent = nextOpening
    ? `${nextOpening.name} ouvre dans ${nextOpening.minutesUntilOpen} min (${nextOpening.opensAt} UTC)`
    : "Toutes sessions actives"

  return { sessions, activeSessions, nextEvent }
}

// ─── Insights journaliers ─────────────────────────────────────────────────────

type CalEvent = { date: string; event: string; currency: string; time: string; impact: string; isFuture: boolean; forecast: string | null }
type BiasData = { finalBias: string; confidence: number; macroBias: string; dxyBias: string; htfBias: string; newsRisk: string }
type HTFData  = { weekly?: { bias: string }; daily?: { bias: string }; h4?: { bias: string }; finalBias?: string }
type DXYData  = { price: number; trend: string; ema200: number; ema50: number }
type DXYResponse = { currentPrice?: number; trend?: string; ema200?: number; ema50?: number }

function generateDailyInsights(
  pair: string,
  bias: BiasData,
  htf: HTFData,
  dxy: DXYData,
  todayEvents: CalEvent[]
): string[] {
  const insights: string[] = []
  const dir = bias.finalBias
  const conf = Math.round(bias.confidence ?? 0)

  // HTF
  const frames = [htf.weekly?.bias, htf.daily?.bias, htf.h4?.bias]
  const bullish = frames.filter((b) => b === "Bullish").length
  const bearish = frames.filter((b) => b === "Bearish").length
  if (bullish === 3) insights.push(`Structure W1-D1-H4 entièrement haussière — favoriser les longs sur pullback`)
  else if (bearish === 3) insights.push(`Structure W1-D1-H4 entièrement baissière — favoriser les shorts sur retracement`)
  else if (bullish === 2) insights.push(`Biais HTF majoritairement haussier — H4 divergent, privilégier timeframes intermédiaires`)
  else if (bearish === 2) insights.push(`Biais HTF majoritairement baissier — H4 divergent, attendre alignement`)
  else insights.push(`Structure HTF mixte — réduire la taille de position ou attendre un signal clair`)

  // Bias global — finalBias est "BUY"|"SELL"|"NEUTRAL" (valeurs API)
  if (dir === "BUY" && conf >= 65) insights.push(`Conviction haussière forte (${conf}%) — setup long haute priorité`)
  else if (dir === "SELL" && conf >= 65) insights.push(`Conviction baissière forte (${conf}%) — setup short haute priorité`)
  else if (dir !== "NEUTRAL") insights.push(`Biais ${dir === "BUY" ? "haussier" : "baissier"} modéré (${conf}%) — setups haute conviction uniquement`)
  else insights.push(`Pas de biais clair (${conf}%) — observation recommandée`)

  // DXY
  if (dxy.price && dxy.ema200) {
    const aboveEma200 = dxy.price > dxy.ema200
    const aboveEma50  = dxy.price > dxy.ema50
    if (aboveEma200 && aboveEma50) insights.push(`DXY au-dessus EMA50 et EMA200 (${dxy.price.toFixed(2)}) → pression sur ${pair}`)
    else if (!aboveEma200 && !aboveEma50) insights.push(`DXY sous EMA50 et EMA200 (${dxy.price.toFixed(2)}) → dollar faible, favorable à ${pair}`)
    else insights.push(`DXY en zone de transition (${dxy.price.toFixed(2)} vs EMA200 ${dxy.ema200.toFixed(2)}) — surveillance requise`)
  }

  // News du jour
  const highNews = todayEvents.filter((e) => e.impact === "high" && e.isFuture)
  if (highNews.length === 0) {
    insights.push(`Pas d'événement High Impact prévu aujourd'hui — conditions techniques favorables`)
  } else if (highNews.length >= 2) {
    const names = highNews.slice(0, 2).map((e) => `${e.event} (${e.time} UTC)`).join(", ")
    insights.push(`⚠ ${highNews.length} événements High Impact aujourd'hui : ${names} — réduire l'exposition avant publication`)
  } else {
    const e = highNews[0]
    insights.push(`⚠ ${e.event} à ${e.time} UTC — éviter nouvelle position dans les 30 min précédant la publication`)
  }

  return insights
}

// ─── Trade checklist ──────────────────────────────────────────────────────────

function buildChecklist(
  bias: BiasData,
  todayHighNews: number,
  activeSessions: string[]
): Array<{ label: string; ok: boolean }> {
  const dir = bias.finalBias
  const conf = Math.round(bias.confidence ?? 0)
  const hasSession = activeSessions.some((s) => s.includes("London") || s.includes("New York"))

  return [
    { label: `Biais final défini (${dir})`,           ok: dir !== "NEUTRAL" },
    { label: `Confiance ≥ 50% (actuel : ${conf}%)`,  ok: conf >= 50 },
    { label: `Session active (London/NY)`,             ok: hasSession },
    { label: `Pas de news HIGH dans < 30 min`,         ok: todayHighNews === 0 },
    {
      label: `Macro et DXY alignés avec le biais`,
      // macroBias/dxyBias sont "Bullish"/"Bearish"/"Neutral", finalBias est "BUY"/"SELL"/"NEUTRAL"
      ok: (dir === "BUY"  && bias.macroBias === "Bullish" && bias.dxyBias === "Bullish")
       || (dir === "SELL" && bias.macroBias === "Bearish" && bias.dxyBias === "Bearish"),
    },
  ]
}

// ─── Route GET ────────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const nowUtc = new Date()
  const todayYMD = nowUtc.toISOString().split("T")[0]
  const cacheKey = `daily-report:${CACHE_SCHEMA_VERSION}:${todayYMD}:${Math.floor(nowUtc.getMinutes() / 5)}` // cache 5 min glissant

  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const origin = new URL(req.url).origin
  const cookie = req.headers.get("cookie") ?? ""
  const fwd = { headers: { cookie } }

  // Lundi de la semaine en cours pour le calendrier
  const dayOffset = (nowUtc.getDay() + 6) % 7
  const monday = new Date(Date.UTC(nowUtc.getFullYear(), nowUtc.getMonth(), nowUtc.getDate() - dayOffset))
  const mondayStr = monday.toISOString().split("T")[0]

  // Tout en parallèle
  const [macro, dxy, htfEU, htfGB, biasEU, biasGB, calWeek] = await Promise.all([
    fetch(`${origin}/api/fundamental/macro`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/dxy`,   fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/htf?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/htf?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=EURUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/fundamental/bias?pair=GBPUSD`, fwd).then((r) => r.ok ? r.json() : {}),
    fetch(`${origin}/api/macro-calendar?weekStart=${mondayStr}`, fwd).then((r) => r.ok ? r.json() : null),
  ])

  // Events du jour uniquement
  const allEvents: CalEvent[] = (calWeek as { events?: CalEvent[] })?.events ?? []
  const todayEvents = allEvents
    .filter((e) => e.date === todayYMD)
    .sort((a, b) => a.time.localeCompare(b.time))

  const todayHighFuture = todayEvents.filter((e) => e.impact === "high" && e.isFuture)

  // Sessions
  const { sessions, activeSessions, nextEvent } = getSessionInfo(nowUtc)

  // Types pour accéder aux réponses des APIs internes
  type MacroResponse = { scores?: { USD?: { score?: number }; EUR?: { score?: number }; GBP?: { score?: number } }; eurusdBias?: string; gbpusdBias?: string }
  type HTFResponse   = { timeframes?: { Weekly?: string; Daily?: string; H4?: string }; finalBias?: string }

  // Insights — on reshape le HTF pour correspondre au type HTFData attendu par generateDailyInsights
  const toHTFData = (raw: unknown): HTFData => {
    const r = raw as HTFResponse
    return {
      weekly:    { bias: r.timeframes?.Weekly   ?? "Neutral" },
      daily:     { bias: r.timeframes?.Daily    ?? "Neutral" },
      h4:        { bias: r.timeframes?.H4       ?? "Neutral" },
      finalBias: r.finalBias ?? "Neutral",
    }
  }
  const dxyMapped: DXYData = {
    price:  (dxy as DXYResponse).currentPrice ?? 0,
    trend:  (dxy as DXYResponse).trend        ?? "Neutral",
    ema50:  (dxy as DXYResponse).ema50        ?? 0,
    ema200: (dxy as DXYResponse).ema200       ?? 0,
  }
  const insightsEU = generateDailyInsights("EURUSD", biasEU as BiasData, toHTFData(htfEU), dxyMapped, todayEvents)
  const insightsGB = generateDailyInsights("GBPUSD", biasGB as BiasData, toHTFData(htfGB), dxyMapped, todayEvents)

  // Checklist (uses BUY/SELL/NEUTRAL — must run before normalization)
  const checklistEU = buildChecklist(biasEU as BiasData, todayHighFuture.length, activeSessions)
  const checklistGB = buildChecklist(biasGB as BiasData, todayHighFuture.length, activeSessions)

  // Normalize bias for the page: BUY→Bullish, SELL→Bearish, NEUTRAL→Neutral ; confidence int→decimal
  const normalizeBias = (b: object): BiasData => {
    const raw = b as Record<string, unknown>
    const dir = raw.finalBias as string
    return {
      ...(raw as BiasData),
      finalBias: dir === "BUY" ? "Bullish" : dir === "SELL" ? "Bearish" : "Neutral",
      confidence: typeof raw.confidence === "number" && raw.confidence > 1
        ? raw.confidence / 100
        : (raw.confidence as number) ?? 0,
    }
  }
  const normBiasEU = normalizeBias(biasEU)
  const normBiasGB = normalizeBias(biasGB)

  // Biais macro — structure réelle : { scores: { USD, EUR, GBP }, eurusdBias, gbpusdBias }
  const macroD = macro as MacroResponse

  // Niveau de vigilance global du jour
  const vigilance: "Maximale" | "Élevée" | "Normale" = (
    todayHighFuture.length >= 3 ? "Maximale" :
    todayHighFuture.length >= 1 ? "Élevée"   : "Normale"
  )

  const payload = {
    date: todayYMD,
    dateLabel: nowUtc.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    generatedAt: nowUtc.toISOString(),
    vigilance,
    // Sessions
    sessions,
    activeSessions,
    nextSessionEvent: nextEvent,
    // DXY — l'API retourne currentPrice (pas price)
    dxy: {
      price: (dxy as DXYResponse).currentPrice ?? null,
      trend: (dxy as DXYResponse).trend ?? "Neutral",
      ema50: (dxy as DXYResponse).ema50 ?? null,
      ema200: (dxy as DXYResponse).ema200 ?? null,
    },
    // Macro scores résumés — accès via .scores.USD
    macro: {
      USD: macroD.scores?.USD?.score ?? null,
      EUR: macroD.scores?.EUR?.score ?? null,
      GBP: macroD.scores?.GBP?.score ?? null,
      eurusdBias: macroD.eurusdBias ?? "Neutral",
      gbpusdBias: macroD.gbpusdBias ?? "Neutral",
    },
    // Paires — subBiases extrait depuis biasData, HTF depuis timeframes
    eurusd: {
      bias: normBiasEU,
      subBiases: {
        macro: normBiasEU.macroBias ?? "Neutral",
        dxy:   normBiasEU.dxyBias   ?? "Neutral",
        htf:   normBiasEU.htfBias   ?? "Neutral",
      },
      htf: {
        weekly: (htfEU as HTFResponse).timeframes?.Weekly ?? "Neutral",
        daily:  (htfEU as HTFResponse).timeframes?.Daily  ?? "Neutral",
        h4:     (htfEU as HTFResponse).timeframes?.H4     ?? "Neutral",
      },
      insights: insightsEU,
      checklist: checklistEU,
    },
    gbpusd: {
      bias: normBiasGB,
      subBiases: {
        macro: normBiasGB.macroBias ?? "Neutral",
        dxy:   normBiasGB.dxyBias   ?? "Neutral",
        htf:   normBiasGB.htfBias   ?? "Neutral",
      },
      htf: {
        weekly: (htfGB as HTFResponse).timeframes?.Weekly ?? "Neutral",
        daily:  (htfGB as HTFResponse).timeframes?.Daily  ?? "Neutral",
        h4:     (htfGB as HTFResponse).timeframes?.H4     ?? "Neutral",
      },
      insights: insightsGB,
      checklist: checklistGB,
    },
    // Calendrier du jour
    todayEvents,
    todayHighCount: todayHighFuture.length,
  }

  await setCached(cacheKey, payload, CACHE_TTL_MS)
  return NextResponse.json(payload)
}
