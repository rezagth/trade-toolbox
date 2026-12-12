import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { MISTAKES, parseCsv, parsePaste, PROGRAMS } from "@/lib/terminal/journal-calc"

export const dynamic = "force-dynamic"

/** GET : comptes, trades du compte choisi, revues et check-ins du War Room récents. */
export async function GET(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const accountId = new URL(req.url).searchParams.get("account")
  const accounts = await prisma.tradingAccount.findMany({ where: { userId, archived: false }, orderBy: { createdAt: "asc" } })
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? null
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10)
  const [trades, reviews, warRoom] = await Promise.all([
    account ? prisma.trade.findMany({ where: { userId, accountId: account.id }, orderBy: { openTime: "desc" }, take: 5000 }) : [],
    prisma.journalReview.findMany({ where: { userId, date: { gte: since } }, orderBy: { date: "desc" } }),
    prisma.warRoom.findMany({ where: { userId, date: { gte: since } }, orderBy: { date: "desc" }, select: { date: true, session: true, sleepScore: true, focusScore: true, stressScore: true, decision: true } }),
  ])
  return NextResponse.json({ accounts, accountId: account?.id ?? null, trades, reviews, warRoom, programs: PROGRAMS, mistakes: MISTAKES })
}

const Stage = z.object({ name: z.string().min(1).max(60), size: z.number().nonnegative(), target: z.number().min(0).max(100) })
const AccountInput = z.object({
  id: z.string().optional(),
  login: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  firm: z.string().max(40).nullish(),
  program: z.string().max(40).nullish(),
  currency: z.string().max(5).default("USD"),
  size: z.number().positive(),
  stageIndex: z.number().int().min(0).default(0),
  stages: z.array(Stage).max(10).default([]),
  stageFrom: z.string().max(30).nullish(),
  maxLossPct: z.number().positive().max(100),
  dailyLossPct: z.number().positive().max(100).nullish(),
  riskMaxPct: z.number().min(0).max(100),
  maxTradesPerDay: z.number().int().min(1).max(100),
  slRequired: z.boolean(),
})
const TradePatch = z.object({
  id: z.string(),
  stopLoss: z.number().positive().nullish(),
  takeProfit: z.number().positive().nullish(),
  setup: z.string().max(60).nullish(),
  style: z.enum(["day", "swing"]).nullish(),
  emotionBefore: z.string().max(30).nullish(),
  emotionAfter: z.string().max(30).nullish(),
  confidence: z.number().int().min(1).max(5).nullish(),
  planFollowed: z.boolean().nullish(),
  mistakes: z.array(z.string().max(30)).max(10).optional(),
  checklist: z.array(z.string().max(120)).max(20).optional(),
  tags: z.string().max(200).nullish(),
  notes: z.string().max(10000).nullish(),
})
const ManualTrade = z.object({
  accountId: z.string(),
  symbol: z.string().trim().min(1).max(20),
  side: z.enum(["long", "short"]),
  volume: z.number().positive(),
  openPrice: z.number().positive(),
  closePrice: z.number().positive().nullish(),
  openTime: z.string(),
  closeTime: z.string().nullish(),
  stopLoss: z.number().positive().nullish(),
  takeProfit: z.number().positive().nullish(),
  commission: z.number().default(0),
  swap: z.number().default(0),
  profit: z.number().default(0),
})
const Review = z.object({
  kind: z.enum(["day", "week"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plan: z.string().max(10000).nullish(),
  recap: z.string().max(10000).nullish(),
  good: z.string().max(10000).nullish(),
  fix: z.string().max(10000).nullish(),
  mood: z.number().int().min(1).max(5).nullish(),
})

export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { action?: string; [k: string]: unknown } | null
  if (!body?.action) return NextResponse.json({ error: "Action manquante" }, { status: 400 })
  try {
    switch (body.action) {
      case "account.save": {
        const a = AccountInput.parse(body.account)
        const { id, ...data } = a
        if (id) {
          const own = await prisma.tradingAccount.findFirst({ where: { id, userId } })
          if (!own) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
          return NextResponse.json(await prisma.tradingAccount.update({ where: { id }, data }))
        }
        return NextResponse.json(await prisma.tradingAccount.create({ data: { ...data, userId } }))
      }
      case "account.archive": {
        const id = z.string().parse(body.id)
        const r = await prisma.tradingAccount.updateMany({ where: { id, userId }, data: { archived: true } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "stage.next": {
        const id = z.string().parse(body.id)
        const acc = await prisma.tradingAccount.findFirst({ where: { id, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        const stages = (acc.stages as { size: number }[]) ?? []
        const next = Math.min(acc.stageIndex + 1, Math.max(0, stages.length - 1))
        return NextResponse.json(await prisma.tradingAccount.update({ where: { id }, data: { stageIndex: next, size: stages[next]?.size || acc.size, stageFrom: new Date().toISOString() } }))
      }
      case "trades.import": {
        const { accountId, text, format, tz } = z.object({ accountId: z.string(), text: z.string().max(2_000_000), format: z.enum(["paste", "csv"]), tz: z.string().max(40).default("Europe/Paris") }).parse(body)
        const acc = await prisma.tradingAccount.findFirst({ where: { id: accountId, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        const parsed = format === "paste" ? { ...parsePaste(text, tz), skipped: 0 } : { ...parseCsv(text, tz), expected: null }
        const existing = new Set((await prisma.trade.findMany({ where: { accountId }, select: { ticket: true } })).map((t) => t.ticket))
        const fresh = parsed.trades.filter((t) => !existing.has(t.ticket))
        if (fresh.length) {
          await prisma.trade.createMany({
            data: fresh.map((t) => ({
              userId, accountId, ticket: t.ticket, symbol: t.symbol, side: t.side, volume: t.volume, openPrice: t.openPrice, closePrice: t.closePrice,
              openTime: t.openTime, closeTime: t.closeTime, stopLoss: t.stopLoss ?? null, takeProfit: t.takeProfit ?? null, commission: t.commission, swap: t.swap, profit: t.profit,
            })),
            skipDuplicates: true,
          })
        }
        return NextResponse.json({ found: parsed.trades.length, added: fresh.length, duplicates: parsed.trades.length - fresh.length, expected: parsed.expected, skipped: parsed.skipped })
      }
      case "trade.create": {
        const t = ManualTrade.parse(body.trade)
        const acc = await prisma.tradingAccount.findFirst({ where: { id: t.accountId, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        const openTime = new Date(t.openTime), closeTime = t.closeTime ? new Date(t.closeTime) : null
        if (Number.isNaN(openTime.getTime()) || (closeTime && Number.isNaN(closeTime.getTime()))) return NextResponse.json({ error: "Date invalide" }, { status: 400 })
        return NextResponse.json(await prisma.trade.create({ data: { ...t, symbol: t.symbol.toUpperCase(), userId, ticket: `manuel-${Date.now()}`, openTime, closeTime } }))
      }
      case "trade.update": {
        const { id, ...data } = TradePatch.parse(body.trade)
        const r = await prisma.trade.updateMany({ where: { id, userId }, data })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "trade.delete": {
        const id = z.string().parse(body.id)
        const r = await prisma.trade.deleteMany({ where: { id, userId } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "review.save": {
        const r = Review.parse(body.review)
        const saved = await prisma.journalReview.upsert({ where: { userId_kind_date: { userId, kind: r.kind, date: r.date } }, create: { ...r, userId }, update: r })
        return NextResponse.json(saved)
      }
      default:
        return NextResponse.json({ error: "Action inconnue" }, { status: 400 })
    }
  } catch (e) {
    if (e instanceof z.ZodError) return NextResponse.json({ error: "Données invalides", issues: e.issues.slice(0, 5) }, { status: 400 })
    throw e
  }
}
