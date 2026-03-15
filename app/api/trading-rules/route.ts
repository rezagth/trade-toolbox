import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

type TradingRulePayload = {
  id?: string
  text?: string
  active?: boolean
  order?: number
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

function unauthorized() {
  return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

function mapRule(r: {
  id: string
  text: string
  active: boolean
  order: number
  createdAt: Date
}) {
  return {
    id: r.id,
    text: r.text,
    active: r.active,
    order: r.order,
    created_at: r.createdAt.toISOString(),
  }
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const rules = await prisma.tradingRule.findMany({
    where: { userId, active: true },
    orderBy: { order: "asc" },
  })

  return NextResponse.json(rules.map(mapRule))
}

export async function POST(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as TradingRulePayload | null
  if (!body) return badRequest("Payload invalide")

  const text = (body.text ?? "").trim()
  if (!text) return badRequest("text requis")

  const aggregate = await prisma.tradingRule.aggregate({
    where: { userId },
    _max: { order: true },
  })
  const nextOrder = (aggregate._max.order ?? 0) + 1

  const created = await prisma.tradingRule.create({
    data: {
      userId,
      text,
      order: nextOrder,
      active: true,
    },
  })

  return NextResponse.json(mapRule(created))
}

export async function PUT(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as TradingRulePayload | null
  if (!body?.id) return badRequest("id requis")

  const existing = await prisma.tradingRule.findFirst({
    where: { id: body.id, userId },
  })

  if (!existing) {
    return NextResponse.json({ error: "Règle introuvable" }, { status: 404 })
  }

  const updateData: {
    text?: string
    active?: boolean
    order?: number
  } = {}

  if (body.text !== undefined) {
    const text = body.text.trim()
    if (!text) return badRequest("text ne peut pas être vide")
    updateData.text = text
  }

  if (body.active !== undefined) {
    updateData.active = body.active
  }

  if (body.order !== undefined) {
    updateData.order = body.order
  }

  const updated = await prisma.tradingRule.update({
    where: { id: existing.id },
    data: updateData,
  })

  return NextResponse.json(mapRule(updated))
}

export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return badRequest("id requis")

  const existing = await prisma.tradingRule.findFirst({
    where: { id, userId },
  })

  if (!existing) {
    return NextResponse.json({ error: "Règle introuvable" }, { status: 404 })
  }

  await prisma.tradingRule.delete({
    where: { id },
  })

  return NextResponse.json({ ok: true })
}
