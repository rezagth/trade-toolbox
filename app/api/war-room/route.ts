import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

type WarRoomPayload = {
  date: string
  session: string
  eurusdBias?: string
  gbpusdBias?: string
  keyLevels?: string
  rulesChecked?: string[]
  sleepScore?: number
  focusScore?: number
  stressScore?: number
  decision?: string
  notes?: string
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

function getTodayDate() {
  return new Date().toISOString().slice(0, 10)
}

function mapWarRoom(w: {
  id: string
  date: Date
  session: string
  eurusdBias: string | null
  gbpusdBias: string | null
  keyLevels: string | null
  rulesChecked: unknown
  sleepScore: number | null
  focusScore: number | null
  stressScore: number | null
  decision: string | null
  notes: string | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: w.id,
    date: w.date.toISOString().slice(0, 10),
    session: w.session,
    eurusd_bias: w.eurusdBias,
    gbpusd_bias: w.gbpusdBias,
    key_levels: w.keyLevels,
    rules_checked: Array.isArray(w.rulesChecked)
      ? (w.rulesChecked as string[])
      : [],
    sleep_score: w.sleepScore,
    focus_score: w.focusScore,
    stress_score: w.stressScore,
    decision: w.decision,
    notes: w.notes,
    created_at: w.createdAt.toISOString(),
    updated_at: w.updatedAt.toISOString(),
  }
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const limitParam = url.searchParams.get("limit")

  if (limitParam !== null) {
    const limit = parseInt(limitParam, 10)
    if (isNaN(limit) || limit < 1) return badRequest("limit doit être un entier positif")

    const sessions = await prisma.warRoom.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      take: limit,
    })

    return NextResponse.json(sessions.map(mapWarRoom))
  }

  const dateParam = url.searchParams.get("date") ?? getTodayDate()

  const sessions = await prisma.warRoom.findMany({
    where: {
      userId,
      date: new Date(dateParam),
    },
    orderBy: { session: "asc" },
  })

  return NextResponse.json(sessions.map(mapWarRoom))
}

export async function POST(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as WarRoomPayload | null
  if (!body) return badRequest("Payload invalide")

  const date = (body.date ?? "").trim()
  if (!date) return badRequest("date requis")

  const session = (body.session ?? "").trim()
  if (!session) return badRequest("session requise")

  const dateObj = new Date(date)
  if (isNaN(dateObj.getTime())) return badRequest("date invalide")

  const rulesChecked = Array.isArray(body.rulesChecked) ? body.rulesChecked : []

  const upsertData = {
    eurusdBias: body.eurusdBias ?? null,
    gbpusdBias: body.gbpusdBias ?? null,
    keyLevels: body.keyLevels ?? null,
    rulesChecked,
    sleepScore: body.sleepScore ?? null,
    focusScore: body.focusScore ?? null,
    stressScore: body.stressScore ?? null,
    decision: body.decision ?? null,
    notes: body.notes ?? null,
  }

  const result = await prisma.warRoom.upsert({
    where: {
      userId_date_session: {
        userId,
        date: dateObj,
        session,
      },
    },
    update: upsertData,
    create: {
      userId,
      date: dateObj,
      session,
      ...upsertData,
    },
  })

  return NextResponse.json(mapWarRoom(result))
}

export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return badRequest("id requis")

  const existing = await prisma.warRoom.findFirst({
    where: { id, userId },
  })

  if (!existing) {
    return NextResponse.json({ error: "Session introuvable" }, { status: 404 })
  }

  await prisma.warRoom.delete({
    where: { id },
  })

  return NextResponse.json({ ok: true })
}
