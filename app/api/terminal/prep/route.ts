import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { kvGet, kvPut } from "@/lib/terminal/kv"
import { rMultiple, type TradeLike } from "@/lib/terminal/journal-calc"
import { CRITERIA, ctxStats, matchPreps, PREP_MARKETS, prepStats, type Prep } from "@/lib/terminal/prep-calc"

export const dynamic = "force-dynamic"
const key = (userId: string) => `term:prep:${userId}`

/** GET : checklists enregistrées, reliées aux trades importés, et R des setups complets contre incomplets. */
export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const preps = (await kvGet<Prep[]>(key(userId))) ?? []
  const since = new Date((preps[0]?.at ?? Date.now()) - 86_400_000)
  const trades = preps.length ? await prisma.trade.findMany({ where: { userId, openTime: { gte: since } }, orderBy: { openTime: "asc" }, take: 3000 }) : []
  const matched = matchPreps(preps, trades.map((t) => ({ id: t.id, symbol: t.symbol, side: t.side, openTime: t.openTime, r: t.closeTime ? rMultiple(t as unknown as TradeLike) : null, net: t.closeTime ? t.profit + t.commission + t.swap : null })))
  return NextResponse.json({ stats: prepStats(matched), ctx: ctxStats(matched), recent: matched.slice(-30).reverse() })
}

const Input = z.object({
  market: z.enum(PREP_MARKETS),
  dir: z.union([z.literal(1), z.literal(-1)]),
  checks: z.record(z.enum(CRITERIA.map(([k]) => k) as [string, ...string[]]), z.boolean()),
  stopDist: z.number().nonnegative().max(1e6),
  riskUsd: z.number().nonnegative().max(1e7),
  lots: z.number().nonnegative().max(1e4).nullable(),
  warnings: z.array(z.string().max(300)).max(20),
  ctx: z.object({
    fund: z.enum(["avec", "contre", "neutre"]).nullable(),
    vol: z.enum(["calme", "normal", "agité"]).nullable(),
    linked: z.boolean(),
    session: z.enum(["Asie", "Londres", "New York", "hors séance"]),
    eventSoon: z.boolean(),
  }).optional(),
})

/** POST : enregistre une checklist (gardées : les 500 dernières). */
export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Checklist invalide" }, { status: 400 })
  const list = (await kvGet<Prep[]>(key(userId))) ?? []
  const prep = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), ...parsed.data } as Prep
  await kvPut(key(userId), [...list, prep].slice(-500))
  return NextResponse.json({ ok: true, prep })
}
