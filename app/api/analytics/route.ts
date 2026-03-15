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

function bucketRR(rr: number): string {
  if (rr <= 0) return "Non défini"
  if (rr < 1.5) return "< 1:1.5"
  if (rr < 2) return "1:1.5–1:2"
  if (rr < 3) return "1:2–1:3"
  return "> 1:3"
}

function groupByWinrate<T extends { resultat: string }>(
  items: T[],
  keyFn: (item: T) => string
): Array<{ key: string; total: number; wins: number; losses: number; winrate: number }> {
  const map: Record<string, { total: number; wins: number; losses: number }> = {}

  for (const item of items) {
    if (item.resultat === "Non testé") continue
    const key = keyFn(item)
    if (!map[key]) map[key] = { total: 0, wins: 0, losses: 0 }
    map[key].total += 1
    if (item.resultat === "TP") map[key].wins += 1
    else map[key].losses += 1
  }

  return Object.entries(map)
    .map(([key, v]) => ({
      key,
      total: v.total,
      wins: v.wins,
      losses: v.losses,
      winrate: v.total > 0 ? Number(((v.wins / v.total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total)
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const trackers = await prisma.tracker.findMany({
    where: { userId, deletedAt: null },
    orderBy: { dateTime: "asc" },
  })

  const setups = await prisma.setup.findMany({
    where: { userId, deletedAt: null },
    select: { id: true, paire: true, rrRatio: true, riskPercent: true },
  })

  const setupMap = new Map(setups.map((s) => [s.id, s]))

  const enriched = trackers.map((t) => {
    const setup = t.tradeId ? setupMap.get(t.tradeId) : null
    return {
      ...t,
      paire: setup?.paire ?? "N/A",
      rrRatio: setup?.rrRatio ?? 0,
      riskPercent: setup?.riskPercent ?? 1,
    }
  })

  const decidedTrades = enriched.filter((t) => t.resultat !== "Non testé")
  const tp = decidedTrades.filter((t) => t.resultat === "TP").length
  const sl = decidedTrades.filter((t) => t.resultat === "SL").length
  const total = decidedTrades.length
  const winrate = total > 0 ? Number(((tp / total) * 100).toFixed(1)) : 0

  const tpRRs = decidedTrades
    .filter((t) => t.resultat === "TP" && t.rrRatio > 0)
    .map((t) => t.rrRatio)
  const avgRR =
    tpRRs.length > 0
      ? Number((tpRRs.reduce((s, r) => s + r, 0) / tpRRs.length).toFixed(2))
      : 0

  // Capital curve (compound, starting at 10 000)
  let equity = 10000
  const capitalCurve: Array<{ date: string; equity: number; tradeNum: number }> = []
  let tradeNum = 0

  for (const t of enriched) {
    if (t.resultat === "Non testé") continue
    tradeNum++
    const risk = t.riskPercent > 0 ? t.riskPercent : 1
    const rr = t.rrRatio > 0 ? t.rrRatio : 1.5
    if (t.resultat === "TP") {
      equity = equity * (1 + (risk * rr) / 100)
    } else {
      equity = equity * (1 - risk / 100)
    }
    capitalCurve.push({
      date: t.dateTime.toISOString().split("T")[0],
      equity: Number(equity.toFixed(2)),
      tradeNum,
    })
  }

  // Group by date for calendar view
  const dateMap: Record<string, { tp: number; sl: number }> = {}
  for (const t of enriched) {
    if (t.resultat === "Non testé") continue
    const date = t.dateTime.toISOString().split("T")[0]
    if (!dateMap[date]) dateMap[date] = { tp: 0, sl: 0 }
    if (t.resultat === "TP") dateMap[date].tp++
    else dateMap[date].sl++
  }
  const byDate = Object.entries(dateMap)
    .map(([date, v]) => ({
      date,
      tp: v.tp,
      sl: v.sl,
      total: v.tp + v.sl,
      winrate: v.tp + v.sl > 0 ? Number(((v.tp / (v.tp + v.sl)) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))

  // ── Heatmap par heure UTC (0-23) ────────────────────────────────────────────
  const hourMap: Record<number, { tp: number; sl: number }> = {}
  for (let h = 0; h < 24; h++) hourMap[h] = { tp: 0, sl: 0 }
  for (const t of decidedTrades) {
    const h = new Date(t.dateTime).getUTCHours()
    if (t.resultat === "TP") hourMap[h].tp++
    else hourMap[h].sl++
  }
  const byHour = Array.from({ length: 24 }, (_, h) => {
    const v = hourMap[h]
    const tot = v.tp + v.sl
    return {
      hour: h,
      label: `${String(h).padStart(2, "0")}:00`,
      tp: v.tp,
      sl: v.sl,
      total: tot,
      winrate: tot > 0 ? Number(((v.tp / tot) * 100).toFixed(1)) : 0,
    }
  })

  // ── Performance mensuelle (YYYY-MM) ─────────────────────────────────────────
  const monthMap: Record<string, { tp: number; sl: number; pnlR: number }> = {}
  for (const t of enriched) {
    if (t.resultat === "Non testé") continue
    const month = t.dateTime.toISOString().slice(0, 7)
    if (!monthMap[month]) monthMap[month] = { tp: 0, sl: 0, pnlR: 0 }
    if (t.resultat === "TP") {
      monthMap[month].tp++
      monthMap[month].pnlR += t.rrRatio > 0 ? t.rrRatio : 1
    } else {
      monthMap[month].sl++
      monthMap[month].pnlR -= 1
    }
  }
  const byMonth = Object.entries(monthMap)
    .map(([month, v]) => {
      const tot = v.tp + v.sl
      return {
        month,
        tp: v.tp,
        sl: v.sl,
        total: tot,
        winrate: tot > 0 ? Number(((v.tp / tot) * 100).toFixed(1)) : 0,
        pnlR: Number(v.pnlR.toFixed(2)),
      }
    })
    .sort((a, b) => a.month.localeCompare(b.month))

  // ── Métriques de discipline ──────────────────────────────────────────────────
  // Trades par jour
  const tradesPerDay = Object.values(dateMap).map((v) => v.tp + v.sl)
  const avgTradesPerDay = tradesPerDay.length > 0
    ? Number((tradesPerDay.reduce((a, b) => a + b, 0) / tradesPerDay.length).toFixed(2))
    : 0
  const maxTradesInDay = tradesPerDay.length > 0 ? Math.max(...tradesPerDay) : 0
  const overtradingDays = tradesPerDay.filter((n) => n > 3).length

  // Séquences consécutives
  let maxConsecLosses = 0
  let maxConsecWins = 0
  let curLoss = 0
  let curWin = 0
  for (const t of decidedTrades) {
    if (t.resultat === "SL") { curLoss++; curWin = 0 }
    else { curWin++; curLoss = 0 }
    if (curLoss > maxConsecLosses) maxConsecLosses = curLoss
    if (curWin > maxConsecWins) maxConsecWins = curWin
  }

  // Plan respected rate (from new postMortem fields)
  const withPlanField = enriched.filter((t) => t.planRespected !== null && t.planRespected !== undefined)
  const planRespectedRate = withPlanField.length > 0
    ? Number(((withPlanField.filter((t) => t.planRespected).length / withPlanField.length) * 100).toFixed(1))
    : null

  // Avg entry quality
  const withQuality = enriched.filter((t) => t.entryQuality !== null && t.entryQuality !== undefined)
  const avgEntryQuality = withQuality.length > 0
    ? Number((withQuality.reduce((s, t) => s + (t.entryQuality ?? 0), 0) / withQuality.length).toFixed(2))
    : null

  const discipline = {
    avgTradesPerDay,
    maxTradesInDay,
    overtradingDays,
    maxConsecutiveLosses: maxConsecLosses,
    maxConsecutiveWins: maxConsecWins,
    planRespectedRate,
    avgEntryQuality,
    totalWithPostMortem: withPlanField.length,
  }

  return NextResponse.json({
    total,
    tp,
    sl,
    nonTeste: enriched.length - decidedTrades.length,
    winrate,
    avgRR,
    byPattern: groupByWinrate(enriched, (t) => t.pattern),
    bySession: groupByWinrate(enriched, (t) => t.session),
    byCassureDr: groupByWinrate(enriched, (t) => t.cassureDr),
    bySmt: groupByWinrate(enriched, (t) => (t.smt ? "Avec SMT" : "Sans SMT")),
    byPair: groupByWinrate(enriched, (t) => t.paire),
    byRR: groupByWinrate(enriched, (t) => bucketRR(t.rrRatio)),
    capitalCurve,
    byDate,
    byHour,
    byMonth,
    discipline,
  })
}

