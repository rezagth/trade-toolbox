import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import { getCached, setCached } from "@/lib/fundamental-cache"

const TTL_MS = 60 * 60 * 1000 // 1 hour
const CACHE_KEY = "fundamental:calendar"

// FRED release ID → { name, currency, impact }
const RELEASE_MAP: Record<number, { name: string; currency: string; impact: "High" | "Medium" | "Low" }> = {
  10:  { name: "CPI (Consumer Price Index)", currency: "USD", impact: "High" },
  50:  { name: "Employment Situation (NFP)", currency: "USD", impact: "High" },
  101: { name: "FOMC Press Release", currency: "USD", impact: "High" },
  22:  { name: "Gross Domestic Product (GDP)", currency: "USD", impact: "High" },
  14:  { name: "Retail Sales", currency: "USD", impact: "High" },
  378: { name: "Federal Funds Rate Decision", currency: "USD", impact: "High" },
  18:  { name: "Industrial Production", currency: "USD", impact: "Medium" },
  58:  { name: "ISM Manufacturing PMI", currency: "USD", impact: "High" },
  278: { name: "Jobless Claims", currency: "USD", impact: "Medium" },
  95:  { name: "Trade Balance", currency: "USD", impact: "Medium" },
  71:  { name: "Housing Starts", currency: "USD", impact: "Low" },
  502: { name: "Euro Short-Term Rate (ESTR)", currency: "EUR", impact: "High" },
  457: { name: "ECB MRO Rate", currency: "EUR", impact: "High" },
  151: { name: "UK GDP", currency: "GBP", impact: "High" },
  160: { name: "UK CPI", currency: "GBP", impact: "High" },
}

// Central bank meeting schedules (official dates published in advance)
const UPCOMING_FOMC: string[] = [
  "2026-03-18", "2026-03-19",
  "2026-04-28", "2026-04-29",
  "2026-06-09", "2026-06-10",
  "2026-07-28", "2026-07-29",
  "2026-09-15", "2026-09-16",
  "2026-10-27", "2026-10-28",
  "2026-12-15", "2026-12-16",
]

const UPCOMING_ECB: string[] = [
  "2026-04-15", "2026-06-04",
  "2026-07-16", "2026-09-10",
  "2026-10-21", "2026-12-03",
]

const UPCOMING_BOE: string[] = [
  "2026-03-19", "2026-05-07",
  "2026-06-18", "2026-08-06",
  "2026-09-17", "2026-10-29",
  "2026-12-10",
]

const CURRENCY_FLAGS: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧" }

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const cached = await getCached<object>(CACHE_KEY)
  if (cached) return NextResponse.json(cached)

  const apiKey = process.env.FRED_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: "FRED_API_KEY not configured" }, { status: 500 })
  }

  const today = new Date()
  const todayStr = today.toISOString().split("T")[0]
  const futureDate = new Date(today.getTime() + 21 * 24 * 60 * 60 * 1000)
  const futureStr = futureDate.toISOString().split("T")[0]

  const res = await fetch(
    `https://api.stlouisfed.org/fred/releases/dates?api_key=${apiKey}&realtime_start=${todayStr}&realtime_end=${futureStr}&sort_order=asc&include_release_dates_with_no_data=false&file_type=json`,
    { next: { revalidate: 0 } }
  )

  if (!res.ok) {
    return NextResponse.json({ error: "Failed to fetch FRED releases" }, { status: 502 })
  }

  const json: { release_dates: Array<{ release_id: number; release_name: string; date: string }> } = await res.json()
  const now = Date.now()

  // Map FRED releases to events
  const fredEvents = (json.release_dates ?? [])
    .filter((r) => RELEASE_MAP[r.release_id])
    .map((r) => {
      const meta = RELEASE_MAP[r.release_id]!
      const eventDate = new Date(r.date + "T12:30:00Z")
      const countdownMinutes = Math.round((eventDate.getTime() - now) / 60000)
      return {
        date: r.date,
        time: "12:30",
        name: meta.name,
        currency: meta.currency,
        flag: CURRENCY_FLAGS[meta.currency] ?? "",
        impact: meta.impact,
        actual: null,
        forecast: null,
        previous: null,
        countdownMinutes,
      }
    })

  // Add central bank meeting dates
  const centralBankEvents = [
    ...UPCOMING_FOMC.map((d) => ({ date: d, name: "FOMC Rate Decision", currency: "USD", impact: "High" as const, time: "18:00" })),
    ...UPCOMING_ECB.map((d) => ({ date: d, name: "ECB Rate Decision", currency: "EUR", impact: "High" as const, time: "13:45" })),
    ...UPCOMING_BOE.map((d) => ({ date: d, name: "BoE Rate Decision", currency: "GBP", impact: "High" as const, time: "12:00" })),
  ]
    .filter((e) => e.date >= todayStr && e.date <= futureStr)
    .map((e) => {
      const eventDate = new Date(`${e.date}T${e.time}:00Z`)
      const countdownMinutes = Math.round((eventDate.getTime() - now) / 60000)
      return {
        date: e.date,
        time: e.time,
        name: e.name,
        currency: e.currency,
        flag: CURRENCY_FLAGS[e.currency] ?? "",
        impact: e.impact,
        actual: null,
        forecast: null,
        previous: null,
        countdownMinutes,
      }
    })

  // Merge, deduplicate by date+name, sort by countdown
  const allEvents = [...fredEvents, ...centralBankEvents]
    .sort((a, b) => a.countdownMinutes - b.countdownMinutes)
    .filter((e, idx, arr) => arr.findIndex((e2) => e2.date === e.date && e2.name === e.name) === idx)

  const highImpactSoon = allEvents.some(
    (e) => e.impact === "High" && e.countdownMinutes >= 0 && e.countdownMinutes <= 60
  )
  const newsRisk: "High" | "Medium" | "Low" = highImpactSoon
    ? "High"
    : allEvents.some((e) => e.impact !== "Low" && e.countdownMinutes >= 0 && e.countdownMinutes <= 60)
    ? "Medium"
    : "Low"

  const payload = { events: allEvents, newsRisk }
  await setCached(CACHE_KEY, payload, TTL_MS)

  return NextResponse.json(payload)
}
