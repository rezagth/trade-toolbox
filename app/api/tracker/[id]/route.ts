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

// PATCH /api/tracker/[id] — update post-mortem fields only
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { id } = await params
  const body = await req.json()
  const { postMortem, planRespected, entryQuality } = body

  // Validate entryQuality range
  if (entryQuality !== undefined && entryQuality !== null) {
    const q = Number(entryQuality)
    if (!Number.isInteger(q) || q < 1 || q > 5) {
      return NextResponse.json({ error: "entryQuality doit être entre 1 et 5" }, { status: 400 })
    }
  }

  // Verify ownership
  const tracker = await prisma.tracker.findFirst({
    where: { id, userId, deletedAt: null },
    select: { id: true },
  })
  if (!tracker) return NextResponse.json({ error: "Non trouvé" }, { status: 404 })

  const updated = await prisma.tracker.update({
    where: { id },
    data: {
      ...(postMortem     !== undefined && { postMortem: postMortem ?? null }),
      ...(planRespected  !== undefined && { planRespected: planRespected ?? null }),
      ...(entryQuality   !== undefined && { entryQuality: entryQuality ?? null }),
    },
    select: { id: true, postMortem: true, planRespected: true, entryQuality: true, updatedAt: true },
  })

  return NextResponse.json(updated)
}

// GET /api/tracker/[id] — fetch single tracker including post-mortem
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })

  const { id } = await params

  const tracker = await prisma.tracker.findFirst({
    where: { id, userId, deletedAt: null },
  })
  if (!tracker) return NextResponse.json({ error: "Non trouvé" }, { status: 404 })

  return NextResponse.json({
    id: tracker.id,
    postMortem: tracker.postMortem,
    planRespected: tracker.planRespected,
    entryQuality: tracker.entryQuality,
    resultat: tracker.resultat,
    pattern: tracker.pattern,
    session: tracker.session,
    dateTime: tracker.dateTime.toISOString(),
    commentaire: tracker.commentaire,
  })
}
