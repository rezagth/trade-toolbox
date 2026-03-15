import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"
import {
  computeNewsAnalytics,
  type RawNewsEvent,
  type TradeFact,
} from "@/lib/news-correlation"

const CACHE_TTL_MS = 6 * 60 * 60 * 1000   // 6 heures
const CACHE_TTL_EMPTY = 30 * 60 * 1000     // 30 min pour les résultats vides

const TRACKED_CURRENCIES = new Set(["USD", "EUR", "GBP", "JPY"])

// ─── Auth ────────────────────────────────────────────────────────────────────

async function getAuthenticatedUserId(): Promise<string | null> {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

// ─── Normalisation impact ─────────────────────────────────────────────────────

function normalizeImpact(raw?: string | null): "high" | "medium" | "low" {
  const s = (raw ?? "").toLowerCase()
  if (s === "high" || s === "3") return "high"
  if (s === "medium" || s === "moderate" || s === "2") return "medium"
  return "low"
}

// ─── Twelve Data fetch ────────────────────────────────────────────────────────

type TDEventRaw = {
  date?: string
  time?: string
  event?: string
  name?: string
  currency?: string
  impact?: string
  actual?: string | null
  forecast?: string | null
  previous?: string | null
}

type TDResult = {
  events: RawNewsEvent[]
  error: string | null
}

async function fetchTwelveData(
  start: string,
  end: string,
  apiKey: string
): Promise<TDResult> {
  try {
    const url = `https://api.twelvedata.com/economic_calendar?start_date=${start}&end_date=${end}&apikey=${apiKey}`
    const res = await fetch(url, { next: { revalidate: 0 } })

    if (!res.ok) {
      return { events: [], error: `HTTP ${res.status}` }
    }

    const json = (await res.json()) as {
      status?: string
      code?: number
      message?: string
      result?: { list?: TDEventRaw[] }
    }

    if (json.status === "error" || json.code) {
      return {
        events: [],
        error: `TD API error ${json.code ?? ""}: ${json.message ?? json.status ?? "unknown"}`,
      }
    }

    const list: TDEventRaw[] = json.result?.list ?? []
    const events = list
      .filter((e) => TRACKED_CURRENCIES.has((e.currency ?? "").toUpperCase()) && e.date && e.time)
      .map((e) => ({
        date: e.date!,
        time: (e.time ?? "12:00").slice(0, 5),
        event: e.event ?? e.name ?? "Unknown",
        currency: (e.currency ?? "USD").toUpperCase(),
        impact: normalizeImpact(e.impact),
      }))

    return { events, error: null }
  } catch (err) {
    return { events: [], error: String(err) }
  }
}

// ─── FRED fallback (données historiques USD/EUR/GBP) ─────────────────────────

// release_id → { name, currency, impact, time UTC }
const FRED_RELEASE_MAP: Record<
  number,
  { name: string; currency: string; impact: "high" | "medium" | "low"; time: string }
> = {
  10:  { name: "CPI",                       currency: "USD", impact: "high",   time: "13:30" },
  50:  { name: "NFP (Employment Situation)", currency: "USD", impact: "high",   time: "13:30" },
  101: { name: "FOMC Press Release",         currency: "USD", impact: "high",   time: "19:00" },
  22:  { name: "GDP",                        currency: "USD", impact: "high",   time: "13:30" },
  14:  { name: "Retail Sales",               currency: "USD", impact: "high",   time: "13:30" },
  378: { name: "Fed Rate Decision",          currency: "USD", impact: "high",   time: "19:00" },
  18:  { name: "Industrial Production",      currency: "USD", impact: "medium", time: "14:15" },
  58:  { name: "ISM Manufacturing PMI",      currency: "USD", impact: "high",   time: "15:00" },
  278: { name: "Jobless Claims",             currency: "USD", impact: "medium", time: "13:30" },
  95:  { name: "Trade Balance",              currency: "USD", impact: "medium", time: "13:30" },
  71:  { name: "Housing Starts",             currency: "USD", impact: "low",    time: "13:30" },
  457: { name: "ECB Rate Decision",          currency: "EUR", impact: "high",   time: "13:45" },
  151: { name: "UK GDP",                     currency: "GBP", impact: "high",   time: "07:00" },
  160: { name: "UK CPI",                     currency: "GBP", impact: "high",   time: "07:00" },
}

async function fetchFredEvents(
  start: string,
  end: string,
  apiKey: string
): Promise<RawNewsEvent[]> {
  try {
    const url = `https://api.stlouisfed.org/fred/releases/dates?api_key=${apiKey}&realtime_start=${start}&realtime_end=${end}&sort_order=asc&include_release_dates_with_no_data=false&file_type=json`
    const res = await fetch(url, { next: { revalidate: 0 } })
    if (!res.ok) return []

    const json: { release_dates?: Array<{ release_id: number; date: string }> } =
      await res.json()

    return (json.release_dates ?? [])
      .filter((r) => FRED_RELEASE_MAP[r.release_id])
      .map((r) => {
        const meta = FRED_RELEASE_MAP[r.release_id]!
        return {
          date: r.date,
          time: meta.time,
          event: meta.name,
          currency: meta.currency,
          impact: meta.impact,
        }
      })
  } catch {
    return []
  }
}

// ─── Réunions banques centrales (passées + futures) ───────────────────────────

// format YYYY-MM-DD → heure UTC annonce
const CENTRAL_BANK_MEETINGS: Array<{
  date: string
  event: string
  currency: string
  time: string
}> = [
  // ── ECB 2024-2026 ──
  ...([
    "2024-01-25","2024-03-07","2024-04-11","2024-06-06",
    "2024-07-18","2024-09-12","2024-10-17","2024-12-12",
    "2025-01-30","2025-03-06","2025-04-17","2025-06-05",
    "2025-07-17","2025-09-11","2025-10-23","2025-12-11",
    "2026-04-15","2026-06-04","2026-07-16","2026-09-10",
    "2026-10-21","2026-12-03",
  ].map((date) => ({ date, event: "ECB Rate Decision", currency: "EUR", time: "13:45" }))),

  // ── BoE 2024-2026 ──
  ...([
    "2024-02-01","2024-03-21","2024-05-09","2024-06-20",
    "2024-08-01","2024-09-19","2024-11-07","2024-12-19",
    "2025-02-06","2025-03-20","2025-05-08","2025-06-19",
    "2025-08-07","2025-09-18","2025-10-30","2025-12-11",
    "2026-03-19","2026-05-07","2026-06-18","2026-08-06",
    "2026-09-17","2026-10-29","2026-12-10",
  ].map((date) => ({ date, event: "BoE Rate Decision", currency: "GBP", time: "12:00" }))),
]

function getCentralBankEvents(start: string, end: string): RawNewsEvent[] {
  return CENTRAL_BANK_MEETINGS.filter(
    (e) => e.date >= start && e.date <= end
  ).map((e) => ({
    date: e.date,
    time: e.time,
    event: e.event,
    currency: e.currency,
    impact: "high" as const,
  }))
}

// ─── Découpage en mois ────────────────────────────────────────────────────────

function monthChunks(start: Date, end: Date): Array<{ start: string; end: string }> {
  const toYMD = (d: Date) => d.toISOString().split("T")[0]
  const chunks: Array<{ start: string; end: string }> = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1)

  while (cursor <= end) {
    const monthStart = toYMD(new Date(Math.max(cursor.getTime(), start.getTime())))
    const monthEndRaw = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
    const monthEnd = toYMD(new Date(Math.min(monthEndRaw.getTime(), end.getTime())))
    chunks.push({ start: monthStart, end: monthEnd })
    cursor.setMonth(cursor.getMonth() + 1)
  }

  return chunks
}

// ─── Déduplication events ─────────────────────────────────────────────────────

function deduplicateEvents(events: RawNewsEvent[]): RawNewsEvent[] {
  const seen = new Set<string>()
  return events.filter((e) => {
    const key = `${e.date}|${e.event}|${e.currency}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// ─── Route GET ────────────────────────────────────────────────────────────────

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId)
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  // 1. Trades + Setups
  const [trackers, setups] = await Promise.all([
    prisma.tracker.findMany({
      where: { userId, deletedAt: null },
      orderBy: { dateTime: "asc" },
    }),
    prisma.setup.findMany({
      where: { userId, deletedAt: null },
      select: { id: true, paire: true, rrRatio: true },
    }),
  ])

  const setupMap = new Map(setups.map((s) => [s.id, s]))

  const trades: TradeFact[] = trackers.map((t) => {
    const setup = t.tradeId ? setupMap.get(t.tradeId) : null
    return {
      id: t.id,
      dateTime: t.dateTime,
      resultat: t.resultat as "TP" | "SL" | "Non testé",
      rrRatio: setup?.rrRatio ?? 0,
      pattern: t.pattern,
      session: t.session,
      paire: setup?.paire ?? "N/A",
    }
  })

  if (trades.length === 0) {
    return NextResponse.json({ ...computeNewsAnalytics([], [], false), _debug: { source: "no_trades" } })
  }

  // 2. Plage de dates
  const tradeStart = trades[0].dateTime
  const tradeEnd = new Date(Math.max(trades[trades.length - 1].dateTime.getTime(), Date.now()))
  const startStr = tradeStart.toISOString().split("T")[0]
  const endStr = tradeEnd.toISOString().split("T")[0]

  const tdApiKey = process.env.TWELVEDATA_API_KEY
  const fredApiKey = process.env.FRED_API_KEY

  const allEvents: RawNewsEvent[] = []
  const debugInfo: Record<string, unknown> = {
    tradeRange: `${startStr} → ${endStr}`,
    tdKeyPresent: !!tdApiKey,
    fredKeyPresent: !!fredApiKey,
  }

  const chunks = monthChunks(tradeStart, tradeEnd)
  const tdErrors: string[] = []

  // 3a. Twelve Data (par mois, cache-first)
  if (tdApiKey) {
    await Promise.all(
      chunks.map(async (chunk) => {
        const cacheKey = `news-impact:td:${chunk.start}:${chunk.end}`
        const cached = await getCached<RawNewsEvent[]>(cacheKey)

        if (cached !== null) {
          allEvents.push(...cached)
          return
        }

        const { events, error } = await fetchTwelveData(chunk.start, chunk.end, tdApiKey)
        if (error) tdErrors.push(`${chunk.start}: ${error}`)

        // Cache même si vide (pour éviter de spammer l'API)
        await setCached(cacheKey, events, events.length > 0 ? CACHE_TTL_MS : CACHE_TTL_EMPTY)
        allEvents.push(...events)
      })
    )
    debugInfo.tdErrors = tdErrors
    debugInfo.tdEventCount = allEvents.length
  }

  // 3b. FRED fallback (données historiques USD/EUR/GBP fiables)
  if (fredApiKey) {
    const cacheKey = `news-impact:fred:${startStr}:${endStr}`
    const cached = await getCached<RawNewsEvent[]>(cacheKey)

    const fredEvents = cached !== null
      ? cached
      : await fetchFredEvents(startStr, endStr, fredApiKey)

    if (cached === null) {
      await setCached(cacheKey, fredEvents, fredEvents.length > 0 ? CACHE_TTL_MS : CACHE_TTL_EMPTY)
    }

    allEvents.push(...fredEvents)
    debugInfo.fredEventCount = fredEvents.length
  }

  // 3c. Réunions banques centrales (statiques, toujours disponibles)
  const centralEvents = getCentralBankEvents(startStr, endStr)
  allEvents.push(...centralEvents)
  debugInfo.centralBankEventCount = centralEvents.length

  // 4. Déduplication + analytics
  const uniqueEvents = deduplicateEvents(allEvents)
  debugInfo.totalUniqueEvents = uniqueEvents.length

  const newsDataAvailable = uniqueEvents.length > 0
  const result = computeNewsAnalytics(trades, uniqueEvents, newsDataAvailable)

  return NextResponse.json({ ...result, _debug: debugInfo })
}
