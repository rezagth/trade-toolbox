import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { getBars, mapLimit } from "@/lib/terminal/market"
import { lastVal, rsi } from "@/lib/terminal/indicators"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"

const ALERT_KINDS = {
  above: "Cours au-dessus de",
  below: "Cours en dessous de",
  rsi_above: "RSI 14 (jour) au-dessus de",
  rsi_below: "RSI 14 (jour) en dessous de",
  move: "Variation du jour (en valeur absolue, %) supérieure à",
} as const

/** GET : alertes de l'utilisateur ; avec ?check=1, évalue les alertes actives sur les cours et marque celles déclenchées. */
export async function GET(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const check = new URL(req.url).searchParams.get("check") === "1"
  let alerts = await prisma.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 })
  const fired: string[] = []
  if (check) {
    const active = alerts.filter((a) => a.active && !a.triggeredAt)
    const symbols = [...new Set(active.map((a) => a.symbol))]
    const data = Object.fromEntries(await mapLimit(symbols, 5, async (s) => [s, await getBars(s, "1d")] as const))
    for (const a of active) {
      const b = data[a.symbol]?.bars ?? []
      if (b.length < 2 || data[a.symbol].source === "demo") continue
      const price = b.at(-1)!.c, prev = b.at(-2)!.c
      const value = a.kind.startsWith("rsi") ? lastVal(rsi(b.map((x) => x.c))) : a.kind === "move" ? Math.abs((price / prev - 1) * 100) : price
      if (value == null) continue
      const hit = a.kind === "above" || a.kind === "rsi_above" || a.kind === "move" ? value >= a.value : value <= a.value
      await prisma.priceAlert.update({ where: { id: a.id }, data: { lastValue: value, ...(hit ? { triggeredAt: new Date() } : {}) } })
      if (hit) fired.push(a.id)
    }
    alerts = await prisma.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 })
  }
  return NextResponse.json({ alerts, fired, kinds: ALERT_KINDS })
}

const Input = z.object({
  symbol: z.string().refine((s) => !!resolveSymbol(s), "Symbole invalide"),
  kind: z.enum(Object.keys(ALERT_KINDS) as [keyof typeof ALERT_KINDS]),
  value: z.number().finite(),
  note: z.string().max(200).nullish(),
})

export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Alerte invalide" }, { status: 400 })
  const count = await prisma.priceAlert.count({ where: { userId, active: true } })
  if (count >= 100) return NextResponse.json({ error: "100 alertes actives au maximum" }, { status: 400 })
  const { symbol, ...rest } = parsed.data
  return NextResponse.json(await prisma.priceAlert.create({ data: { ...rest, symbol: resolveSymbol(symbol)!.symbol, userId } }))
}

/** PATCH : réarmer une alerte déclenchée. */
export async function PATCH(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const id = new URL(req.url).searchParams.get("id") ?? ""
  const r = await prisma.priceAlert.updateMany({ where: { id, userId }, data: { triggeredAt: null, active: true } })
  return NextResponse.json({ ok: r.count === 1 })
}

export async function DELETE(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const id = new URL(req.url).searchParams.get("id") ?? ""
  const r = await prisma.priceAlert.deleteMany({ where: { id, userId } })
  return NextResponse.json({ ok: r.count === 1 })
}
