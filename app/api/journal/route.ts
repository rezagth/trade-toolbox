import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { MISTAKES, PROGRAMS } from "@/lib/terminal/journal-calc"
import { applyR, parseBacktest, type BtImported } from "@/lib/journal/backtest-import"

export const dynamic = "force-dynamic"

/**
 * Journal à part (/journal). GET : tous les comptes et tous leurs trades, setups, revues, check-ins, règles et backtests.
 * Les modifications des comptes, trades, setups, revues et règles passent par /api/terminal/journal (mêmes données) ;
 * cette route gère les backtests.
 */
export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const [accounts, trades, setups, reviews, warRoom, rules, runs] = await Promise.all([
    prisma.tradingAccount.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.trade.findMany({ where: { userId }, orderBy: { openTime: "asc" }, take: 20000 }),
    prisma.journalSetup.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    prisma.journalReview.findMany({ where: { userId }, orderBy: { date: "desc" }, take: 400 }),
    prisma.warRoom.findMany({ where: { userId }, orderBy: { date: "desc" }, take: 120, select: { date: true, session: true, sleepScore: true, focusScore: true, stressScore: true, decision: true } }),
    prisma.tradingRule.findMany({ where: { userId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    prisma.backtestRun.findMany({
      where: { userId }, orderBy: { createdAt: "desc" },
      include: { trades: { orderBy: { openTime: "asc" }, select: { symbol: true, side: true, openTime: true, closeTime: true, profit: true, r: true } } },
    }),
  ])
  return NextResponse.json({ accounts, trades, setups, reviews, warRoom, rules, backtests: runs, programs: PROGRAMS, mistakes: MISTAKES })
}

const RunMeta = z.object({
  name: z.string().trim().min(1).max(80),
  setup: z.string().trim().max(60).nullish(),
  symbol: z.string().trim().max(20).nullish(),
  timeframe: z.string().trim().max(20).nullish(),
  notes: z.string().max(5000).nullish(),
  riskAmount: z.number().positive().nullish(),
})

const toRow = (runId: string, t: BtImported) => ({
  runId, symbol: t.symbol, side: t.side, openTime: t.openTime, closeTime: t.closeTime, openPrice: t.openPrice, closePrice: t.closePrice,
  profit: t.profit, r: t.r != null && Number.isFinite(t.r) ? t.r : null, runUp: t.runUp, drawdown: t.drawdown,
})

export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { action?: string; [k: string]: unknown } | null
  if (!body?.action) return NextResponse.json({ error: "Action manquante" }, { status: 400 })
  try {
    switch (body.action) {
      case "backtest.import": {
        const { text, tz, skipExisting, ...meta } = RunMeta.extend({ text: z.string().min(1).max(15_000_000), tz: z.string().max(40).default("Europe/Paris"), skipExisting: z.boolean().optional() }).parse(body.run)
        const parsed = parseBacktest(text, { tz, symbol: meta.symbol ?? undefined, riskAmount: meta.riskAmount })
        if (!parsed.trades.length) return NextResponse.json({ error: parsed.warnings[0] ?? "Aucun trade reconnu dans ce fichier : il faut l'export « Liste des trades » de TradingView ou un CSV avec une date et un résultat (R ou $)." }, { status: 400 })
        if (parsed.trades.length > 50_000) return NextResponse.json({ error: "Plus de 50 000 trades : découpe le fichier." }, { status: 400 })
        // Import en lot : un fichier déjà importé (même nom, même nombre de trades) est ignoré au lieu d'être doublé
        if (skipExisting) {
          const dup = await prisma.backtestRun.findFirst({ where: { userId, name: meta.name }, include: { _count: { select: { trades: true } } } })
          if (dup && dup._count.trades === parsed.trades.length) return NextResponse.json({ id: dup.id, duplicate: true, trades: parsed.trades.length })
        }
        // Actif du backtest : celui du fichier quand il n'y en a qu'un
        const symbols = [...new Set(parsed.trades.map((t) => t.symbol))]
        const run = await prisma.backtestRun.create({ data: { userId, ...meta, symbol: meta.symbol?.toUpperCase() ?? (symbols.length === 1 ? symbols[0] : null), source: parsed.format, rMode: parsed.rMode } })
        await prisma.backtestTrade.createMany({ data: parsed.trades.map((t) => toRow(run.id, t)) })
        return NextResponse.json({ id: run.id, format: parsed.format, trades: parsed.trades.length, skipped: parsed.skipped, rMode: parsed.rMode, currency: parsed.currency, warnings: parsed.warnings })
      }
      case "backtest.update": {
        const { id, ...meta } = RunMeta.extend({ id: z.string() }).parse(body.run)
        const run = await prisma.backtestRun.findFirst({ where: { id, userId }, include: { trades: true } })
        if (!run) return NextResponse.json({ error: "Backtest introuvable" }, { status: 404 })
        let rMode = run.rMode
        // Nouveau risque par trade : les R sont recalculés (sauf si le fichier donnait déjà les R)
        if (run.rMode !== "file" && (meta.riskAmount ?? null) !== run.riskAmount) {
          const list: BtImported[] = run.trades.map((t) => ({ ...t, side: t.side as "long" | "short" }))
          const res = applyR(list, "risk", meta.riskAmount)
          rMode = res.rMode
          await prisma.$transaction(res.trades.map((t, i) => prisma.backtestTrade.update({ where: { id: run.trades[i].id }, data: { r: t.r != null && Number.isFinite(t.r) ? t.r : null } })))
        }
        const saved = await prisma.backtestRun.update({ where: { id }, data: { ...meta, symbol: meta.symbol?.toUpperCase() ?? null, rMode } })
        return NextResponse.json({ ok: true, rMode: saved.rMode })
      }
      case "backtest.delete": {
        const r = await prisma.backtestRun.deleteMany({ where: { id: z.string().parse(body.id), userId } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      default:
        return NextResponse.json({ error: "Action inconnue" }, { status: 400 })
    }
  } catch (e) {
    if (e instanceof z.ZodError) return NextResponse.json({ error: "Données invalides", issues: e.issues.slice(0, 5) }, { status: 400 })
    throw e
  }
}
