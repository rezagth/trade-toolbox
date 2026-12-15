import { NextResponse } from "next/server"
import { telegramReady } from "@/lib/terminal/notify"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { ALERT_KINDS, checkAlerts } from "@/lib/terminal/alerts-check"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"



/** GET : alertes de l'utilisateur ; avec ?check=1, évalue les alertes actives sur les cours et marque celles déclenchées. */
export async function GET(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const check = new URL(req.url).searchParams.get("check") === "1"
  let alerts = await prisma.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 })
  let fired: string[] = []
  if (check) {
    fired = (await checkAlerts(userId)).map((f) => f.id)
    alerts = await prisma.priceAlert.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 })
  }
  return NextResponse.json({ alerts, fired, kinds: ALERT_KINDS, telegram: telegramReady() })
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
