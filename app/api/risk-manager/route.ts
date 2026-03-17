import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

function unauthorized() {
  return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
}

// ─── GET: état du circuit breaker + limites ────────────────────────────────

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  // Upsert settings (defaults if first time)
  const settings = await prisma.riskSettings.upsert({
    where: { userId },
    create: { userId },
    update: {},
  })

  // Fetch decided trackers with setup join
  const trackers = await prisma.tracker.findMany({
    where: { userId, deletedAt: null, resultat: { not: "Non testé" } },
    orderBy: { dateTime: "asc" },
    select: { dateTime: true, resultat: true, tradeId: true },
  })

  const setupIds = trackers.flatMap((t) => t.tradeId ? [t.tradeId] : [])
  const setups = await prisma.setup.findMany({
    where: { id: { in: setupIds }, deletedAt: null },
    select: { id: true, rrRatio: true, riskPercent: true },
  })
  const setupMap = new Map(setups.map((s) => [s.id, s]))

  const nowUtc = new Date()
  const todayStr = nowUtc.toISOString().split("T")[0]
  const dayOfWeek = (nowUtc.getUTCDay() + 6) % 7 // 0=Mon
  const monday = new Date(Date.UTC(nowUtc.getUTCFullYear(), nowUtc.getUTCMonth(), nowUtc.getUTCDate() - dayOfWeek))
  const mondayStr = monday.toISOString().split("T")[0]

  // Compute P&L in R and % per trade (use each trade's own riskPercent)
  let dailyPnlR = 0
  let weeklyPnlR = 0
  let dailyPnlPctRaw = 0
  let weeklyPnlPctRaw = 0
  let dailyTrades = 0
  let weeklyTrades = 0

  for (const t of trackers) {
    const dateStr = t.dateTime.toISOString().split("T")[0]
    const setup = t.tradeId ? setupMap.get(t.tradeId) : null
    const setupRiskPct = setup?.riskPercent ?? 0
    // Ignore invalid setup risk values (0/negative) and fallback to global risk setting.
    const riskPct = setupRiskPct > 0
      ? setupRiskPct
      : (settings.riskPerTrade > 0 ? settings.riskPerTrade : 1)
    const rr = setup?.rrRatio ?? 1.5
    const pnlR = t.resultat === "TP" ? (rr > 0 ? rr : 1) : -1
    const pnlPct = t.resultat === "TP" ? riskPct * (rr > 0 ? rr : 1) : -riskPct

    if (dateStr === todayStr) { dailyPnlR += pnlR; dailyPnlPctRaw += pnlPct; dailyTrades++ }
    if (dateStr >= mondayStr) { weeklyPnlR += pnlR; weeklyPnlPctRaw += pnlPct; weeklyTrades++ }
  }

  const dailyPnlPct  = Number(dailyPnlPctRaw.toFixed(2))
  const weeklyPnlPct = Number(weeklyPnlPctRaw.toFixed(2))

  // Circuit breaker state
  const dailyLimitHit   = dailyPnlPct  <= -settings.dailyLimitPct
  const weeklyLimitHit  = weeklyPnlPct <= -settings.weeklyLimitPct
  const dailyPct  = Math.min(100, Math.abs(dailyPnlPct)  / settings.dailyLimitPct  * 100)
  const weeklyPct = Math.min(100, Math.abs(weeklyPnlPct) / settings.weeklyLimitPct * 100)

  // Consecutive losses today
  const todayTrades = trackers
    .filter((t) => t.dateTime.toISOString().split("T")[0] === todayStr)
    .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime())
  let consecLossesToday = 0
  for (let i = todayTrades.length - 1; i >= 0; i--) {
    if (todayTrades[i].resultat === "SL") consecLossesToday++
    else break
  }

  const maxTradesHit = dailyTrades >= settings.maxTradesDay

  return NextResponse.json({
    settings: {
      accountBalance: settings.accountBalance,
      riskPerTrade: settings.riskPerTrade,
      dailyLimitPct: settings.dailyLimitPct,
      weeklyLimitPct: settings.weeklyLimitPct,
      maxTradesDay: settings.maxTradesDay,
    },
    today: {
      date: todayStr,
      trades: dailyTrades,
      pnlR: Number(dailyPnlR.toFixed(2)),
      pnlPct: dailyPnlPct,
      limitUsedPct: Number(dailyPct.toFixed(1)),
      limitHit: dailyLimitHit,
      consecLosses: consecLossesToday,
    },
    week: {
      weekStart: mondayStr,
      trades: weeklyTrades,
      pnlR: Number(weeklyPnlR.toFixed(2)),
      pnlPct: weeklyPnlPct,
      limitUsedPct: Number(weeklyPct.toFixed(1)),
      limitHit: weeklyLimitHit,
    },
    breaker: {
      active: dailyLimitHit || weeklyLimitHit || maxTradesHit || consecLossesToday >= 3,
      reasons: [
        dailyLimitHit   && `Limite journalière atteinte (${dailyPnlPct}% / -${settings.dailyLimitPct}%)`,
        weeklyLimitHit  && `Limite hebdomadaire atteinte (${weeklyPnlPct}% / -${settings.weeklyLimitPct}%)`,
        maxTradesHit    && `Limite trades/jour atteinte (${dailyTrades}/${settings.maxTradesDay})`,
        consecLossesToday >= 3 && `3 SL consécutifs aujourd'hui — pause recommandée`,
      ].filter(Boolean) as string[],
    },
  })
}

// ─── PUT: mise à jour des settings ────────────────────────────────────────

export async function PUT(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = await req.json()
  const { accountBalance, riskPerTrade, dailyLimitPct, weeklyLimitPct, maxTradesDay } = body

  const updated = await prisma.riskSettings.upsert({
    where: { userId },
    create: {
      userId,
      accountBalance: accountBalance ?? 10000,
      riskPerTrade:   riskPerTrade   ?? 1.0,
      dailyLimitPct:  dailyLimitPct  ?? 2.0,
      weeklyLimitPct: weeklyLimitPct ?? 5.0,
      maxTradesDay:   maxTradesDay   ?? 3,
    },
    update: {
      ...(accountBalance  !== undefined && { accountBalance }),
      ...(riskPerTrade    !== undefined && { riskPerTrade }),
      ...(dailyLimitPct   !== undefined && { dailyLimitPct }),
      ...(weeklyLimitPct  !== undefined && { weeklyLimitPct }),
      ...(maxTradesDay    !== undefined && { maxTradesDay }),
    },
  })

  return NextResponse.json({ ok: true, settings: updated })
}
