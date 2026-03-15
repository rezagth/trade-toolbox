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

// ─── GET /api/daily-journal?date=YYYY-MM-DD  ──────────────────────────────
// Sans param → retourne les 30 dernières notes pour le calendrier
export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const { searchParams } = new URL(req.url)
  const date = searchParams.get("date")

  if (date) {
    // Single note
    const note = await prisma.dailyNote.findUnique({
      where: { userId_date: { userId, date } },
    })
    return NextResponse.json(note ?? null)
  }

  // Last 90 notes (for calendar overview)
  const notes = await prisma.dailyNote.findMany({
    where: { userId },
    orderBy: { date: "desc" },
    take: 90,
    select: { date: true, mood: true, content: true, lessons: true, updatedAt: true },
  })
  return NextResponse.json(notes)
}

// ─── PUT /api/daily-journal  (upsert par date) ────────────────────────────
export async function PUT(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = await req.json()
  const { date, content, mood, lessons } = body

  if (!date || typeof date !== "string") {
    return NextResponse.json({ error: "date requis" }, { status: 400 })
  }

  const note = await prisma.dailyNote.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, content: content ?? "", mood: mood ?? null, lessons: lessons ?? null },
    update: {
      ...(content  !== undefined && { content }),
      ...(mood     !== undefined && { mood }),
      ...(lessons  !== undefined && { lessons }),
    },
  })

  return NextResponse.json(note)
}

// ─── DELETE /api/daily-journal?date=YYYY-MM-DD ────────────────────────────
export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const { searchParams } = new URL(req.url)
  const date = searchParams.get("date")
  if (!date) return NextResponse.json({ error: "date requis" }, { status: 400 })

  await prisma.dailyNote.deleteMany({ where: { userId, date } })
  return NextResponse.json({ ok: true })
}
