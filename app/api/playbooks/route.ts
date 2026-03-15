import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

type PlaybookPayload = {
  id?: string
  name?: string
  description?: string | null
  conditions?: string[]
  entrySetup?: string
  slLogic?: string
  tpLogic?: string
  tags?: string | null
  active?: boolean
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

function mapPlaybook(p: {
  id: string
  name: string
  description: string | null
  conditions: unknown
  entrySetup: string
  slLogic: string
  tpLogic: string
  tags: string | null
  active: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    conditions: Array.isArray(p.conditions)
      ? (p.conditions as string[])
      : [],
    entry_setup: p.entrySetup,
    sl_logic: p.slLogic,
    tp_logic: p.tpLogic,
    tags: p.tags,
    active: p.active,
    created_at: p.createdAt.toISOString(),
    updated_at: p.updatedAt.toISOString(),
  }
}

function validatePayload(payload: PlaybookPayload) {
  const name = (payload.name ?? "").trim()
  if (!name) return { ok: false as const, error: "Nom requis" }

  const conditions = Array.isArray(payload.conditions) ? payload.conditions : []

  const entrySetup = (payload.entrySetup ?? "").trim()
  if (!entrySetup) return { ok: false as const, error: "Entry setup requis" }

  const slLogic = (payload.slLogic ?? "").trim()
  if (!slLogic) return { ok: false as const, error: "SL logic requis" }

  const tpLogic = (payload.tpLogic ?? "").trim()
  if (!tpLogic) return { ok: false as const, error: "TP logic requis" }

  return {
    ok: true as const,
    data: {
      name,
      description: (payload.description ?? "").trim() || null,
      conditions,
      entrySetup,
      slLogic,
      tpLogic,
      tags: (payload.tags ?? "").trim() || null,
      active: payload.active !== false,
    },
  }
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const playbooks = await prisma.playbook.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json(playbooks.map(mapPlaybook))
}

export async function POST(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as PlaybookPayload | null
  if (!body) return badRequest("Payload invalide")

  const validated = validatePayload(body)
  if (!validated.ok) return badRequest(validated.error)

  const created = await prisma.playbook.create({
    data: {
      userId,
      ...validated.data,
      conditions: validated.data.conditions as unknown as Prisma.JsonArray,
    },
  })

  return NextResponse.json(mapPlaybook(created))
}

export async function PUT(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as PlaybookPayload | null
  if (!body?.id) return badRequest("id requis")

  const existing = await prisma.playbook.findFirst({
    where: { id: body.id, userId, deletedAt: null },
  })

  if (!existing) {
    return NextResponse.json({ error: "Playbook introuvable" }, { status: 404 })
  }

  const validated = validatePayload(body)
  if (!validated.ok) return badRequest(validated.error)

  const updated = await prisma.playbook.update({
    where: { id: existing.id },
    data: {
      ...validated.data,
      conditions: validated.data.conditions as unknown as Prisma.JsonArray,
    },
  })

  return NextResponse.json(mapPlaybook(updated))
}

export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return badRequest("id requis")

  await prisma.playbook.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  })

  return NextResponse.json({ ok: true })
}
