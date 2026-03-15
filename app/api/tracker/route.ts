import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

const SESSION_VALUES = ["London", "NY"] as const
const CASSURE_VALUES = ["Sweep", "Vraie", "Fake"] as const
const RESULTAT_VALUES = ["TP", "SL", "Non testé"] as const

const MAX_SCREENSHOT_BASE64_LENGTH = 2_000_000

type TrackerPayload = {
  id?: string
  date_time?: string
  session?: string
  cassure_dr?: string
  smt?: boolean
  pattern?: string
  niveau?: string | null
  resultat?: string
  commentaire?: string | null
  screenshot_base64?: string | null
  trade_id?: string | null
  playbook_id?: string | null
}

function unauthorized() {
  return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

function mapTracker(tracker: {
  id: string
  dateTime: Date
  session: string
  cassureDr: string
  smt: boolean
  pattern: string
  niveau: string | null
  resultat: string
  commentaire: string | null
  screenshotBase64: string | null
  tradeId: string | null
  playbookId: string | null
  planRespected: boolean | null
  entryQuality: number | null
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: tracker.id,
    date_time: tracker.dateTime.toISOString(),
    session: tracker.session,
    cassure_dr: tracker.cassureDr,
    smt: tracker.smt,
    pattern: tracker.pattern,
    niveau: tracker.niveau,
    resultat: tracker.resultat,
    commentaire: tracker.commentaire,
    screenshot_base64: tracker.screenshotBase64,
    trade_id: tracker.tradeId,
    playbook_id: tracker.playbookId,
    plan_respected: tracker.planRespected,
    entry_quality: tracker.entryQuality,
    created_at: tracker.createdAt.toISOString(),
    updated_at: tracker.updatedAt.toISOString(),
  }
}

async function getAuthenticatedUserId() {
  const cookieStore = await cookies()
  const sessionRaw = cookieStore.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionRaw)
  return session?.userId ?? null
}

function normalizeString(value: string | null | undefined) {
  const normalized = (value ?? "").trim()
  return normalized.length > 0 ? normalized : null
}

function validatePayload(payload: TrackerPayload) {
  const dateTime = payload.date_time ? new Date(payload.date_time) : null
  if (!dateTime || Number.isNaN(dateTime.getTime())) {
    return { ok: false as const, error: "date_time invalide" }
  }

  const session = normalizeString(payload.session)
  if (!session || !SESSION_VALUES.includes(session as (typeof SESSION_VALUES)[number])) {
    return { ok: false as const, error: "session invalide" }
  }

  const cassureDr = normalizeString(payload.cassure_dr)
  if (!cassureDr || !CASSURE_VALUES.includes(cassureDr as (typeof CASSURE_VALUES)[number])) {
    return { ok: false as const, error: "cassure_dr invalide" }
  }

  const pattern = normalizeString(payload.pattern)
  if (!pattern) {
    return { ok: false as const, error: "pattern requis" }
  }

  const resultat = normalizeString(payload.resultat)
  if (!resultat || !RESULTAT_VALUES.includes(resultat as (typeof RESULTAT_VALUES)[number])) {
    return { ok: false as const, error: "resultat invalide" }
  }

  if (typeof payload.smt !== "boolean") {
    return { ok: false as const, error: "smt requis" }
  }

  const screenshot = normalizeString(payload.screenshot_base64)
  if (screenshot && screenshot.length > MAX_SCREENSHOT_BASE64_LENGTH) {
    return {
      ok: false as const,
      error: `screenshot_base64 trop volumineux (max ${MAX_SCREENSHOT_BASE64_LENGTH} caractères)`,
    }
  }

  return {
    ok: true as const,
    data: {
      dateTime,
      session,
      cassureDr,
      smt: payload.smt,
      pattern,
      niveau: normalizeString(payload.niveau),
      resultat,
      commentaire: normalizeString(payload.commentaire),
      screenshotBase64: screenshot,
      tradeId: normalizeString(payload.trade_id),
      playbookId: normalizeString(payload.playbook_id),
    },
  }
}

async function getNextVersion(trackerId: string) {
  const lastRevision = await prisma.trackerRevision.findFirst({
    where: { trackerId },
    orderBy: { version: "desc" },
    select: { version: true },
  })

  return (lastRevision?.version ?? 0) + 1
}

async function createRevision(params: {
  trackerId: string
  userId: string
  action: "create" | "update" | "delete"
  snapshot: unknown
}) {
  const version = await getNextVersion(params.trackerId)

  await prisma.trackerRevision.create({
    data: {
      trackerId: params.trackerId,
      userId: params.userId,
      version,
      action: params.action,
      snapshot: params.snapshot as Prisma.JsonObject,
    },
  })
}

function buildSetupFieldsFromTracker(data: {
  dateTime: Date
  session: string
  cassureDr: string
  smt: boolean
  pattern: string
  niveau: string | null
  commentaire: string | null
}) {
  const niveau = data.niveau ?? "Aucun"
  const hasNiveau = niveau !== "Aucun"

  return {
    date: data.dateTime.toISOString().split("T")[0],
    session: data.session,
    paire: "EURUSD",
    cassureH1: data.cassureDr !== "Fake",
    smtM5: data.smt,
    patternM5: data.pattern,
    scoreNiveaux: hasNiveau ? 3 : 0,
    dxyAligned: false,
    tags: "tracker-auto",
    notes: data.commentaire ?? "",
    entry: 0,
    sl: 0,
    tp: 0,
    riskPercent: 0,
    rrRatio: 0,
    status: "Valide",
    h1Active: hasNiveau,
    h1Type: hasNiveau ? niveau : "Aucun",
    h4Active: false,
    h4Type: "Aucun",
    d1Active: false,
    d1Type: "Aucun",
  }
}

async function ensureLinkedSetup(params: {
  tradeId: string | null
  userId: string
  data: {
    dateTime: Date
    session: string
    cassureDr: string
    smt: boolean
    pattern: string
    niveau: string | null
    commentaire: string | null
  }
}) {
  if (!params.tradeId) {
    const createdSetup = await prisma.setup.create({
      data: {
        userId: params.userId,
        ...buildSetupFieldsFromTracker(params.data),
      },
      select: { id: true },
    })

    return { ok: true as const, tradeId: createdSetup.id }
  }

  const linkedSetup = await prisma.setup.findFirst({
    where: { id: params.tradeId, userId: params.userId, deletedAt: null },
    select: { id: true },
  })

  if (!linkedSetup) {
    return {
      ok: false as const,
      error: "trade_id invalide: setup validé introuvable pour cet utilisateur",
    }
  }

  return { ok: true as const, tradeId: linkedSetup.id }
}

async function syncSetupFromTracker(params: {
  userId: string
  tradeId: string | null
  data: {
    dateTime: Date
    session: string
    cassureDr: string
    smt: boolean
    pattern: string
    niveau: string | null
    commentaire: string | null
  }
}) {
  if (!params.tradeId) return

  await prisma.setup.updateMany({
    where: { id: params.tradeId, userId: params.userId, deletedAt: null },
    data: buildSetupFieldsFromTracker(params.data),
  })
}

function buildWhere(url: URL, userId: string): Prisma.TrackerWhereInput {
  const session = url.searchParams.get("session")
  const pattern = url.searchParams.get("pattern")
  const cassureDr = url.searchParams.get("cassure_dr")
  const resultat = url.searchParams.get("resultat")
  const niveau = url.searchParams.get("niveau")
  const smt = url.searchParams.get("smt")
  const query = url.searchParams.get("query")

  const where: Prisma.TrackerWhereInput = { userId, deletedAt: null }

  if (session) where.session = session
  if (pattern) where.pattern = pattern
  if (cassureDr) where.cassureDr = cassureDr
  if (resultat) where.resultat = resultat
  if (niveau) where.niveau = niveau
  if (smt === "true") where.smt = true
  if (smt === "false") where.smt = false

  if (query?.trim()) {
    where.OR = [
      { pattern: { contains: query.trim(), mode: "insensitive" } },
      { session: { contains: query.trim(), mode: "insensitive" } },
      { cassureDr: { contains: query.trim(), mode: "insensitive" } },
      { niveau: { contains: query.trim(), mode: "insensitive" } },
      { resultat: { contains: query.trim(), mode: "insensitive" } },
      { commentaire: { contains: query.trim(), mode: "insensitive" } },
      { tradeId: { contains: query.trim(), mode: "insensitive" } },
    ]
  }

  return where
}

export async function GET(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const mode = url.searchParams.get("mode")

  if (mode === "revisions") {
    const trackerId = url.searchParams.get("tracker_id")
    if (!trackerId) return badRequest("tracker_id requis")

    const tracker = await prisma.tracker.findFirst({
      where: { id: trackerId, userId },
      select: { id: true },
    })

    if (!tracker) {
      return NextResponse.json([], { status: 200 })
    }

    const revisions = await prisma.trackerRevision.findMany({
      where: { trackerId, userId },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(
      revisions.map((revision) => ({
        id: revision.id,
        tracker_id: revision.trackerId,
        version: revision.version,
        action: revision.action,
        snapshot: revision.snapshot,
        created_at: revision.createdAt.toISOString(),
      }))
    )
  }

  const where = buildWhere(url, userId)
  const sortBy = url.searchParams.get("sort_by")
  const sortDir = url.searchParams.get("sort_dir") === "asc" ? "asc" : "desc"
  const rawLimit = Number(url.searchParams.get("limit") ?? "200")
  const rawOffset = Number(url.searchParams.get("offset") ?? "0")
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 200
  const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0

  const sortable: Record<string, Prisma.TrackerOrderByWithRelationInput> = {
    date_time: { dateTime: sortDir },
    session: { session: sortDir },
    pattern: { pattern: sortDir },
    cassure_dr: { cassureDr: sortDir },
    resultat: { resultat: sortDir },
    updated_at: { updatedAt: sortDir },
    created_at: { createdAt: sortDir },
  }

  const orderBy = sortable[sortBy ?? ""] ?? { dateTime: "desc" as const }

  const trackers = await prisma.tracker.findMany({
    where,
    orderBy,
    skip: mode === "stats" ? undefined : offset,
    take: mode === "stats" ? undefined : limit,
  })

  if (mode === "stats") {
    const total = trackers.length
    const tp = trackers.filter((item) => item.resultat === "TP").length
    const sl = trackers.filter((item) => item.resultat === "SL").length

    const byPattern = Object.entries(
      trackers.reduce<Record<string, { total: number; wins: number }>>((acc, item) => {
        if (!acc[item.pattern]) acc[item.pattern] = { total: 0, wins: 0 }
        acc[item.pattern].total += 1
        if (item.resultat === "TP") acc[item.pattern].wins += 1
        return acc
      }, {})
    ).map(([key, value]) => ({
      key,
      total: value.total,
      wins: value.wins,
      winrate: value.total > 0 ? Number(((value.wins / value.total) * 100).toFixed(2)) : 0,
    }))

    const bySession = Object.entries(
      trackers.reduce<Record<string, { total: number; wins: number }>>((acc, item) => {
        if (!acc[item.session]) acc[item.session] = { total: 0, wins: 0 }
        acc[item.session].total += 1
        if (item.resultat === "TP") acc[item.session].wins += 1
        return acc
      }, {})
    ).map(([key, value]) => ({
      key,
      total: value.total,
      wins: value.wins,
      winrate: value.total > 0 ? Number(((value.wins / value.total) * 100).toFixed(2)) : 0,
    }))

    const bySmt = [
      {
        key: "SMT Oui",
        total: trackers.filter((item) => item.smt).length,
        wins: trackers.filter((item) => item.smt && item.resultat === "TP").length,
      },
      {
        key: "SMT Non",
        total: trackers.filter((item) => !item.smt).length,
        wins: trackers.filter((item) => !item.smt && item.resultat === "TP").length,
      },
    ].map((entry) => ({
      ...entry,
      winrate: entry.total > 0 ? Number(((entry.wins / entry.total) * 100).toFixed(2)) : 0,
    }))

    const drDistribution = Object.entries(
      trackers.reduce<Record<string, number>>((acc, item) => {
        acc[item.cassureDr] = (acc[item.cassureDr] ?? 0) + 1
        return acc
      }, {})
    ).map(([key, count]) => ({ key, count }))

    return NextResponse.json({
      total,
      tp,
      sl,
      winrate: total > 0 ? Number(((tp / total) * 100).toFixed(2)) : 0,
      byPattern,
      bySession,
      bySmt,
      drDistribution,
    })
  }

  return NextResponse.json(trackers.map(mapTracker))
}

export async function POST(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as TrackerPayload | null
  if (!body) return badRequest("Payload invalide")

  const validated = validatePayload(body)
  if (!validated.ok) return badRequest(validated.error)

  const linked = await ensureLinkedSetup({
    tradeId: validated.data.tradeId,
    userId,
    data: {
      dateTime: validated.data.dateTime,
      session: validated.data.session,
      cassureDr: validated.data.cassureDr,
      smt: validated.data.smt,
      pattern: validated.data.pattern,
      niveau: validated.data.niveau,
      commentaire: validated.data.commentaire,
    },
  })
  if (!linked.ok) return badRequest(linked.error)

  const duplicate = await prisma.tracker.findFirst({
    where: {
      userId,
      tradeId: linked.tradeId,
      deletedAt: null,
    },
    select: { id: true },
  })

  if (duplicate) {
    return NextResponse.json(
      { error: "Un tracker existe déjà pour ce setup validé" },
      { status: 409 }
    )
  }

  const created = await prisma.tracker.create({
    data: {
      userId,
      dateTime: validated.data.dateTime,
      session: validated.data.session,
      cassureDr: validated.data.cassureDr,
      smt: validated.data.smt,
      pattern: validated.data.pattern,
      niveau: validated.data.niveau,
      resultat: validated.data.resultat,
      commentaire: validated.data.commentaire,
      screenshotBase64: validated.data.screenshotBase64,
      tradeId: linked.tradeId,
      playbookId: validated.data.playbookId,
    },
  })

  await createRevision({
    trackerId: created.id,
    userId,
    action: "create",
    snapshot: mapTracker(created),
  })

  return NextResponse.json(mapTracker(created))
}

export async function PUT(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const body = (await req.json().catch(() => null)) as TrackerPayload | null
  if (!body?.id) return badRequest("id requis")

  const existing = await prisma.tracker.findFirst({
    where: { id: body.id, userId, deletedAt: null },
  })

  if (!existing) {
    return NextResponse.json({ error: "Setup introuvable" }, { status: 404 })
  }

  const validated = validatePayload(body)
  if (!validated.ok) return badRequest(validated.error)

  const linked = await ensureLinkedSetup({
    tradeId: validated.data.tradeId,
    userId,
    data: {
      dateTime: validated.data.dateTime,
      session: validated.data.session,
      cassureDr: validated.data.cassureDr,
      smt: validated.data.smt,
      pattern: validated.data.pattern,
      niveau: validated.data.niveau,
      commentaire: validated.data.commentaire,
    },
  })
  if (!linked.ok) return badRequest(linked.error)

  await syncSetupFromTracker({
    userId,
    tradeId: linked.tradeId,
    data: {
      dateTime: validated.data.dateTime,
      session: validated.data.session,
      cassureDr: validated.data.cassureDr,
      smt: validated.data.smt,
      pattern: validated.data.pattern,
      niveau: validated.data.niveau,
      commentaire: validated.data.commentaire,
    },
  })

  const updated = await prisma.tracker.update({
    where: { id: existing.id },
    data: {
      dateTime: validated.data.dateTime,
      session: validated.data.session,
      cassureDr: validated.data.cassureDr,
      smt: validated.data.smt,
      pattern: validated.data.pattern,
      niveau: validated.data.niveau,
      resultat: validated.data.resultat,
      commentaire: validated.data.commentaire,
      screenshotBase64: validated.data.screenshotBase64,
      tradeId: linked.tradeId,
      playbookId: validated.data.playbookId,
    },
  })

  await createRevision({
    trackerId: existing.id,
    userId,
    action: "update",
    snapshot: {
      before: mapTracker(existing),
      after: mapTracker(updated),
    },
  })

  return NextResponse.json(mapTracker(updated))
}

export async function DELETE(req: Request) {
  const userId = await getAuthenticatedUserId()
  if (!userId) return unauthorized()

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  if (!id) return badRequest("id requis")

  const existing = await prisma.tracker.findFirst({
    where: { id, userId, deletedAt: null },
  })

  if (!existing) {
    return NextResponse.json({ ok: true })
  }

  await createRevision({
    trackerId: existing.id,
    userId,
    action: "delete",
    snapshot: mapTracker(existing),
  })

  if (existing.tradeId) {
    await prisma.setup.updateMany({
      where: {
        id: existing.tradeId,
        userId,
        deletedAt: null,
      },
      data: {
        deletedAt: new Date(),
      },
    })
  }

  await prisma.tracker.update({
    where: { id: existing.id },
    data: { deletedAt: new Date() },
  })

  return NextResponse.json({ ok: true })
}
