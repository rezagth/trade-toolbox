import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

type SetupPayload = {
  date: string
  session: string
  paire: string
  cassureH1: boolean
  smtM5: boolean
  patternM5: string
  niveaux: {
    h1: { active: boolean; type: string }
    h4: { active: boolean; type: string }
    d1: { active: boolean; type: string }
  }
  scoreNiveaux: number
  dxyAligned?: boolean
  tags?: string[]
  notes?: string
  entry: number
  sl: number
  tp: number
  riskPercent: number
  rrRatio: number
  status: string
}

function mapDbSetup(setup: {
  id: string
  date: string
  session: string
  paire: string
  cassureH1: boolean
  smtM5: boolean
  patternM5: string
  scoreNiveaux: number
  dxyAligned: boolean
  tags: string | null
  notes: string | null
  entry: number
  sl: number
  tp: number
  riskPercent: number
  rrRatio: number
  status: string
  h1Active: boolean
  h1Type: string
  h4Active: boolean
  h4Type: string
  d1Active: boolean
  d1Type: string
}, linkedTrackerId: string | null = null) {
  return {
    id: setup.id,
    date: setup.date,
    session: setup.session,
    paire: setup.paire,
    cassureH1: setup.cassureH1,
    smtM5: setup.smtM5,
    patternM5: setup.patternM5,
    niveaux: {
      h1: { active: setup.h1Active, type: setup.h1Type },
      h4: { active: setup.h4Active, type: setup.h4Type },
      d1: { active: setup.d1Active, type: setup.d1Type },
    },
    scoreNiveaux: setup.scoreNiveaux,
    dxyAligned: setup.dxyAligned,
    tags: (setup.tags ?? "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    notes: setup.notes ?? "",
    entry: setup.entry,
    sl: setup.sl,
    tp: setup.tp,
    riskPercent: setup.riskPercent,
    rrRatio: setup.rrRatio,
    status: setup.status,
    linkedTrackerId,
  }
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

function getTrackerNiveauFromSetup(setup: {
  h1Active: boolean
  h1Type: string
  h4Active: boolean
  h4Type: string
  d1Active: boolean
  d1Type: string
}) {
  const ordered = [
    { active: setup.d1Active, type: setup.d1Type },
    { active: setup.h4Active, type: setup.h4Type },
    { active: setup.h1Active, type: setup.h1Type },
  ]

  const found = ordered.find((item) => item.active && item.type && item.type !== "Aucun")
  return found?.type ?? null
}

async function createTrackerRevision(params: {
  trackerId: string
  userId: string
  action: "create" | "delete"
  snapshot: unknown
}) {
  const lastRevision = await prisma.trackerRevision.findFirst({
    where: { trackerId: params.trackerId },
    orderBy: { version: "desc" },
    select: { version: true },
  })

  await prisma.trackerRevision.create({
    data: {
      trackerId: params.trackerId,
      userId: params.userId,
      version: (lastRevision?.version ?? 0) + 1,
      action: params.action,
      snapshot: params.snapshot as Prisma.JsonObject,
    },
  })
}

async function syncTrackerFromSetup(params: {
  userId: string
  setup: {
    id: string
    session: string
    cassureH1: boolean
    smtM5: boolean
    patternM5: string
    notes: string | null
    createdAt: Date
    h1Active: boolean
    h1Type: string
    h4Active: boolean
    h4Type: string
    d1Active: boolean
    d1Type: string
  }
}) {
  const existing = await prisma.tracker.findFirst({
    where: { userId: params.userId, tradeId: params.setup.id, deletedAt: null },
    select: { id: true },
  })

  if (existing) return

  const createdTracker = await prisma.tracker.create({
    data: {
      userId: params.userId,
      dateTime: params.setup.createdAt,
      session: params.setup.session,
      cassureDr: params.setup.cassureH1 ? "Vraie" : "Fake",
      smt: params.setup.smtM5,
      pattern: params.setup.patternM5,
      niveau: getTrackerNiveauFromSetup(params.setup),
      resultat: "Non testé",
      commentaire: params.setup.notes ?? "",
      screenshotBase64: null,
      tradeId: params.setup.id,
    },
  })

  await createTrackerRevision({
    trackerId: createdTracker.id,
    userId: params.userId,
    action: "create",
    snapshot: {
      id: createdTracker.id,
      trade_id: createdTracker.tradeId,
      pattern: createdTracker.pattern,
      session: createdTracker.session,
      cassure_dr: createdTracker.cassureDr,
      smt: createdTracker.smt,
      resultat: createdTracker.resultat,
      created_at: createdTracker.createdAt.toISOString(),
    },
  })
}

async function deleteLinkedTrackersByTradeIds(userId: string, tradeIds: string[]) {
  if (tradeIds.length === 0) return

  const linkedTrackers = await prisma.tracker.findMany({
    where: {
      userId,
      tradeId: { in: tradeIds },
      deletedAt: null,
    },
  })

  for (const tracker of linkedTrackers) {
    await createTrackerRevision({
      trackerId: tracker.id,
      userId,
      action: "delete",
      snapshot: {
        id: tracker.id,
        trade_id: tracker.tradeId,
        pattern: tracker.pattern,
        session: tracker.session,
        cassure_dr: tracker.cassureDr,
        smt: tracker.smt,
        resultat: tracker.resultat,
        deleted_at: new Date().toISOString(),
      },
    })
  }

  await prisma.tracker.updateMany({
    where: {
      userId,
      tradeId: { in: tradeIds },
    },
    data: {
      deletedAt: new Date(),
    },
  })
}

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) {
    return unauthorized()
  }

  const setups = await prisma.setup.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: "desc" },
  })

  const setupIds = setups.map((setup) => setup.id)
  const linkedTrackers =
    setupIds.length > 0
      ? await prisma.tracker.findMany({
          where: {
            userId,
            tradeId: { in: setupIds },
            deletedAt: null,
          },
          select: { id: true, tradeId: true },
        })
      : []

  const trackerBySetupId = new Map<string, string>()
  for (const tracker of linkedTrackers) {
    if (tracker.tradeId) {
      trackerBySetupId.set(tracker.tradeId, tracker.id)
    }
  }

  return NextResponse.json(
    setups.map((setup) => mapDbSetup(setup, trackerBySetupId.get(setup.id) ?? null))
  )
}

export async function POST(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) {
    return unauthorized()
  }

  const body = (await req.json().catch(() => null)) as SetupPayload | null
  if (!body?.date || !body?.session || !body?.paire) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 })
  }

  const created = await prisma.setup.create({
    data: {
      userId,
      date: body.date,
      session: body.session,
      paire: body.paire,
      cassureH1: !!body.cassureH1,
      smtM5: !!body.smtM5,
      patternM5: body.patternM5,
      scoreNiveaux: body.scoreNiveaux ?? 0,
      dxyAligned: !!body.dxyAligned,
      tags: (body.tags ?? []).join(","),
      notes: body.notes ?? "",
      entry: body.entry ?? 0,
      sl: body.sl ?? 0,
      tp: body.tp ?? 0,
      riskPercent: body.riskPercent ?? 0,
      rrRatio: body.rrRatio ?? 0,
      status: body.status ?? "Valide",
      h1Active: !!body.niveaux?.h1?.active,
      h1Type: body.niveaux?.h1?.type ?? "Aucun",
      h4Active: !!body.niveaux?.h4?.active,
      h4Type: body.niveaux?.h4?.type ?? "Aucun",
      d1Active: !!body.niveaux?.d1?.active,
      d1Type: body.niveaux?.d1?.type ?? "Aucun",
    },
  })

  await syncTrackerFromSetup({ userId, setup: created })

  return NextResponse.json(mapDbSetup(created))
}

export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) {
    return unauthorized()
  }

  const url = new URL(req.url)
  const id = url.searchParams.get("id")

  if (id) {
    await deleteLinkedTrackersByTradeIds(userId, [id])
    await prisma.setup.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    })
  } else {
    const setupIds = (
      await prisma.setup.findMany({
        where: { userId, deletedAt: null },
        select: { id: true },
      })
    ).map((item) => item.id)
    await deleteLinkedTrackersByTradeIds(userId, setupIds)
    await prisma.setup.updateMany({
      where: { userId, deletedAt: null },
      data: { deletedAt: new Date() },
    })
  }

  return NextResponse.json({ ok: true })
}
