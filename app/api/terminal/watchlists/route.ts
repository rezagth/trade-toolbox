import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"

const DEFAULTS = [
  { name: "Day trading", symbols: ["EURUSD", "GBPUSD", "XAUUSD", "NAS100", "SPX", "GER40", "USDJPY", "BTCUSD"] },
  { name: "Swing actions", symbols: ["AAPL", "MSFT", "NVDA", "AMZN", "META", "GOOGL", "TSLA", "AMD", "AVGO", "JPM"] },
]

export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  let lists = await prisma.watchlist.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { name: "asc" }] })
  if (!lists.length) {
    await prisma.watchlist.createMany({ data: DEFAULTS.map((d, i) => ({ ...d, userId, position: i })), skipDuplicates: true })
    lists = await prisma.watchlist.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { name: "asc" }] })
  }
  return NextResponse.json(lists)
}

const Input = z.object({ name: z.string().trim().min(1).max(40), symbols: z.array(z.string()).max(60) })

export async function PUT(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Liste invalide" }, { status: 400 })
  const symbols = [...new Set(parsed.data.symbols.map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s))]
  const w = await prisma.watchlist.upsert({ where: { userId_name: { userId, name: parsed.data.name } }, create: { userId, name: parsed.data.name, symbols }, update: { symbols } })
  return NextResponse.json(w)
}

export async function DELETE(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const name = new URL(req.url).searchParams.get("name") ?? ""
  const r = await prisma.watchlist.deleteMany({ where: { userId, name } })
  return NextResponse.json({ ok: r.count === 1 })
}
