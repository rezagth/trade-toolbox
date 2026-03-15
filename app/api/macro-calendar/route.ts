import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const CACHE_TTL_MS = 20 * 60 * 1000 // 20 min

// ─── Types ────────────────────────────────────────────────────────────────────

export type MacroCalendarEvent = {
  id: string
  date: string       // YYYY-MM-DD
  time: string       // HH:MM UTC
  event: string
  currency: string
  flag: string
  impact: "high" | "medium" | "low"
  forecast: string | null
  previous: string | null
  actual: string | null
  surpriseDelta: number | null  // actual - forecast
  surpriseDir: "positive" | "negative" | null
  isFuture: boolean
  source: "twelvedata" | "fred" | "static"
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const FLAGS: Record<string, string> = {
  USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧", JPY: "🇯🇵",
  AUD: "🇦🇺", CAD: "🇨🇦", CHF: "🇨🇭", NZD: "🇳🇿",
}

const TRACKED = new Set(["USD", "EUR", "GBP", "JPY"])

function normalizeImpact(raw?: string | null): "high" | "medium" | "low" {
  const s = (raw ?? "").toLowerCase()
  if (s === "high" || s === "3") return "high"
  if (s === "medium" || s === "moderate" || s === "2") return "medium"
  return "low"
}

function parseNum(s: string | null | undefined): number | null {
  if (!s || s.trim() === "" || s === "N/A") return null
  const n = parseFloat(s.replace(/[%,]/g, ""))
  return isNaN(n) ? null : n
}

function computeSurprise(
  actual: string | null,
  forecast: string | null
): { delta: number | null; dir: "positive" | "negative" | null } {
  const a = parseNum(actual)
  const f = parseNum(forecast)
  if (a === null || f === null) return { delta: null, dir: null }
  const delta = Number((a - f).toFixed(3))
  return { delta, dir: delta > 0 ? "positive" : delta < 0 ? "negative" : null }
}

function getMonday(d: Date): Date {
  const day = (d.getDay() + 6) % 7 // 0=Mon
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day)
}

function toYMD(d: Date): string {
  return d.toISOString().split("T")[0]
}

// ─── FRED Release Map ─────────────────────────────────────────────────────────

const FRED_MAP: Record<number, { name: string; currency: string; impact: "high" | "medium" | "low"; time: string }> = {
  10:  { name: "CPI",                        currency: "USD", impact: "high",   time: "13:30" },
  50:  { name: "NFP (Employment Situation)",  currency: "USD", impact: "high",   time: "13:30" },
  101: { name: "FOMC Press Release",          currency: "USD", impact: "high",   time: "19:00" },
  22:  { name: "GDP",                         currency: "USD", impact: "high",   time: "13:30" },
  14:  { name: "Retail Sales",                currency: "USD", impact: "high",   time: "13:30" },
  378: { name: "Fed Rate Decision",           currency: "USD", impact: "high",   time: "19:00" },
  18:  { name: "Industrial Production",       currency: "USD", impact: "medium", time: "14:15" },
  58:  { name: "ISM Manufacturing PMI",       currency: "USD", impact: "high",   time: "15:00" },
  278: { name: "Jobless Claims",              currency: "USD", impact: "medium", time: "13:30" },
  95:  { name: "Trade Balance",               currency: "USD", impact: "medium", time: "13:30" },
  71:  { name: "Housing Starts",              currency: "USD", impact: "low",    time: "13:30" },
  457: { name: "ECB Rate Decision",           currency: "EUR", impact: "high",   time: "13:45" },
  151: { name: "UK GDP",                      currency: "GBP", impact: "high",   time: "07:00" },
  160: { name: "UK CPI",                      currency: "GBP", impact: "high",   time: "07:00" },
}

// ─── Central Bank Meetings (statique 2024-2026) ───────────────────────────────

const CENTRAL_BANKS: Array<{ date: string; event: string; currency: string; time: string }> = [
  // ECB
  ...["2024-01-25","2024-03-07","2024-04-11","2024-06-06","2024-07-18","2024-09-12","2024-10-17","2024-12-12",
      "2025-01-30","2025-03-06","2025-04-17","2025-06-05","2025-07-17","2025-09-11","2025-10-23","2025-12-11",
      "2026-04-15","2026-06-04","2026-07-16","2026-09-10","2026-10-21","2026-12-03"
     ].map((d) => ({ date: d, event: "ECB Rate Decision", currency: "EUR", time: "13:45" })),
  // BoE
  ...["2024-02-01","2024-03-21","2024-05-09","2024-06-20","2024-08-01","2024-09-19","2024-11-07","2024-12-19",
      "2025-02-06","2025-03-20","2025-05-08","2025-06-19","2025-08-07","2025-09-18","2025-10-30","2025-12-11",
      "2026-03-19","2026-05-07","2026-06-18","2026-08-06","2026-09-17","2026-10-29","2026-12-10"
     ].map((d) => ({ date: d, event: "BoE Rate Decision", currency: "GBP", time: "12:00" })),
  // FOMC
  ...["2024-01-31","2024-03-20","2024-05-01","2024-06-12","2024-07-31","2024-09-18","2024-11-07","2024-12-18",
      "2025-01-29","2025-03-19","2025-05-07","2025-06-18","2025-07-30","2025-09-17","2025-10-29","2025-12-10",
      "2026-03-18","2026-04-28","2026-06-09","2026-07-28","2026-09-15","2026-10-27","2026-12-15"
     ].map((d) => ({ date: d, event: "FOMC Rate Decision", currency: "USD", time: "19:00" })),
  // BoJ
  ...["2024-01-23","2024-03-19","2024-04-26","2024-06-14","2024-07-31","2024-09-20","2024-10-31","2024-12-19",
      "2025-01-24","2025-03-19","2025-04-30","2025-06-17","2025-07-31","2025-09-22","2025-10-29","2025-12-18",
      "2026-01-23","2026-03-19","2026-04-30","2026-06-19"
     ].map((d) => ({ date: d, event: "BoJ Rate Decision", currency: "JPY", time: "03:00" })),
]

// ─── Fetchers ─────────────────────────────────────────────────────────────────

type TDRaw = {
  date?: string; time?: string; event?: string; name?: string
  currency?: string; country?: string; impact?: string
  forecast?: string | null; previous?: string | null; actual?: string | null
}

async function fetchTwelveData(
  start: string,
  end: string,
  apiKey: string
): Promise<Omit<MacroCalendarEvent, "id" | "isFuture">[]> {
  try {
    const url = `https://api.twelvedata.com/economic_calendar?start_date=${start}&end_date=${end}&apikey=${apiKey}`
    const res = await fetch(url, { next: { revalidate: 0 } })
    if (!res.ok) return []

    const json = (await res.json()) as {
      status?: string; code?: number; result?: { list?: TDRaw[] }
    }
    if (json.status === "error" || json.code) return []

    const now = new Date()
    return (json.result?.list ?? [])
      .filter((e) => TRACKED.has((e.currency ?? "").toUpperCase()) && e.date && e.time)
      .map((e) => {
        const currency = (e.currency ?? "USD").toUpperCase()
        const { delta, dir } = computeSurprise(e.actual ?? null, e.forecast ?? null)
        const eventTime = new Date(`${e.date}T${(e.time ?? "12:00").slice(0, 5)}:00Z`)
        return {
          date: e.date!,
          time: (e.time ?? "12:00").slice(0, 5),
          event: e.event ?? e.name ?? "Unknown",
          currency,
          flag: FLAGS[currency] ?? "",
          impact: normalizeImpact(e.impact),
          forecast: e.forecast ?? null,
          previous: e.previous ?? null,
          actual: e.actual ?? null,
          surpriseDelta: delta,
          surpriseDir: dir,
          isFuture: eventTime > now,
          source: "twelvedata" as const,
        }
      })
  } catch {
    return []
  }
}

async function fetchFred(
  start: string,
  end: string,
  apiKey: string
): Promise<Omit<MacroCalendarEvent, "id" | "isFuture">[]> {
  try {
    const url = `https://api.stlouisfed.org/fred/releases/dates?api_key=${apiKey}&realtime_start=${start}&realtime_end=${end}&sort_order=asc&include_release_dates_with_no_data=false&file_type=json`
    const res = await fetch(url, { next: { revalidate: 0 } })
    if (!res.ok) return []

    const json: { release_dates?: Array<{ release_id: number; date: string }> } = await res.json()
    const now = new Date()

    return (json.release_dates ?? [])
      .filter((r) => FRED_MAP[r.release_id])
      .map((r) => {
        const meta = FRED_MAP[r.release_id]!
        const eventTime = new Date(`${r.date}T${meta.time}:00Z`)
        return {
          date: r.date,
          time: meta.time,
          event: meta.name,
          currency: meta.currency,
          flag: FLAGS[meta.currency] ?? "",
          impact: meta.impact,
          forecast: null,
          previous: null,
          actual: null,
          surpriseDelta: null,
          surpriseDir: null,
          isFuture: eventTime > now,
          source: "fred" as const,
        }
      })
  } catch {
    return []
  }
}

function getStaticEvents(
  start: string,
  end: string
): Omit<MacroCalendarEvent, "id" | "isFuture">[] {
  const now = new Date()
  return CENTRAL_BANKS.filter((e) => e.date >= start && e.date <= end).map((e) => {
    const eventTime = new Date(`${e.date}T${e.time}:00Z`)
    return {
      date: e.date,
      time: e.time,
      event: e.event,
      currency: e.currency,
      flag: FLAGS[e.currency] ?? "",
      impact: "high" as const,
      forecast: null,
      previous: null,
      actual: null,
      surpriseDelta: null,
      surpriseDir: null,
      isFuture: eventTime > now,
      source: "static" as const,
    }
  })
}

function dedup(
  events: Omit<MacroCalendarEvent, "id" | "isFuture">[]
): Omit<MacroCalendarEvent, "id">[] {
  const seen = new Map<string, Omit<MacroCalendarEvent, "id" | "isFuture">>()

  // TD events win over FRED/static (they have more data)
  const priority = { twelvedata: 3, fred: 2, static: 1 }
  for (const e of events) {
    const key = `${e.date}|${e.event}|${e.currency}`
    const existing = seen.get(key)
    if (!existing || priority[e.source] > priority[existing.source]) {
      seen.set(key, e)
    }
  }

  const now = new Date()
  return [...seen.values()]
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    .map((e, i) => ({
      ...e,
      isFuture: new Date(`${e.date}T${e.time}:00Z`) > now,
      id: `${e.date}-${e.currency}-${i}`,
    }))
}

// ─── Route GET ────────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { searchParams } = new URL(req.url)

  // Compute week Mon→Sun from weekStart param (or current week)
  const weekStartParam = searchParams.get("weekStart")
  let monday: Date
  if (weekStartParam) {
    monday = new Date(weekStartParam + "T00:00:00Z")
  } else {
    const now = new Date()
    const offset = (now.getDay() + 6) % 7 // 0=Mon
    monday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - offset))
  }
  const sunday = new Date(monday.getTime() + 6 * 86400000)

  const startStr = toYMD(monday)
  const endStr = toYMD(sunday)

  const cacheKey = `macro-calendar:${startStr}:${endStr}`
  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const tdKey = process.env.TWELVEDATA_API_KEY
  const fredKey = process.env.FRED_API_KEY

  const [tdEvents, fredEvents] = await Promise.all([
    tdKey ? fetchTwelveData(startStr, endStr, tdKey) : Promise.resolve([]),
    fredKey ? fetchFred(startStr, endStr, fredKey) : Promise.resolve([]),
  ])
  const staticEvents = getStaticEvents(startStr, endStr)

  const events = dedup([...tdEvents, ...fredEvents, ...staticEvents])

  const highCount = events.filter((e) => e.impact === "high").length
  const futureHighCount = events.filter((e) => e.impact === "high" && e.isFuture).length
  const newsRisk: "High" | "Medium" | "Low" =
    futureHighCount >= 3 ? "High" : futureHighCount >= 1 ? "Medium" : "Low"

  const payload = {
    weekStart: startStr,
    weekEnd: endStr,
    events,
    summary: {
      total: events.length,
      highImpact: highCount,
      futureHighImpact: futureHighCount,
      newsRisk,
    },
  }

  await setCached(cacheKey, payload, CACHE_TTL_MS)
  return NextResponse.json(payload)
}
