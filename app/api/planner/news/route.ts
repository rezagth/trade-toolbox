import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const TTL_MS = 30 * 60 * 1000 // 30 minutes

// Currencies relevant to our traded pairs (EUR/USD, GBP/USD, USD/JPY, XAU/USD)
const TRACKED_CURRENCIES = new Set(["USD", "EUR", "GBP", "JPY"])

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

type TDEvent = {
  id?: string
  event?: string
  name?: string
  date?: string
  time?: string
  country?: string
  currency?: string
  impact?: string
  forecast?: string | null
  previous?: string | null
  actual?: string | null
}

export type NewsEvent = {
  time: string
  currency: string
  event: string
  impact: string
  forecast: string | null
  actual: string | null
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const todayUtc = new Date().toISOString().split("T")[0] // YYYY-MM-DD
  const cacheKey = `planner:news:${todayUtc}`

  const cached = await getCached<object>(cacheKey)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.TWELVEDATA_API_KEY
  if (!apiKey) {
    return NextResponse.json({ events: [], date: todayUtc, source: "unavailable" })
  }

  try {
    const url = `https://api.twelvedata.com/economic_calendar?start_date=${todayUtc}&end_date=${todayUtc}&apikey=${apiKey}`
    const res = await fetch(url, { next: { revalidate: 0 } })

    if (!res.ok) {
      return NextResponse.json({ events: [], date: todayUtc, source: "unavailable" })
    }

    const json = await res.json() as {
      status?: string
      code?: number
      message?: string
      result?: { list?: TDEvent[] }
    }

    // Free plan may return a 400/403 code in the JSON body
    if (json.code === 400 || json.code === 401 || json.code === 403 || json.status === "error") {
      return NextResponse.json({ events: [], date: todayUtc, source: "unavailable" })
    }

    const rawList: TDEvent[] = json.result?.list ?? []

    const events: NewsEvent[] = rawList
      .filter((e) => {
        const currency = (e.currency ?? "").toUpperCase()
        const impact = (e.impact ?? "").toLowerCase()
        return TRACKED_CURRENCIES.has(currency) && impact === "high"
      })
      .map((e) => ({
        time: (e.time ?? "00:00").slice(0, 5), // HH:MM
        currency: (e.currency ?? "").toUpperCase(),
        event: e.event ?? e.name ?? "—",
        impact: e.impact ?? "High",
        forecast: e.forecast ?? null,
        actual: e.actual ?? null,
      }))
      .sort((a, b) => a.time.localeCompare(b.time))

    const payload = {
      events,
      date: todayUtc,
      lastUpdated: new Date().toISOString(),
      source: "twelvedata",
    }

    await setCached(cacheKey, payload, TTL_MS)
    return NextResponse.json(payload)
  } catch {
    return NextResponse.json({ events: [], date: todayUtc, source: "error" })
  }
}
