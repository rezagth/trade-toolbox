import { NextResponse } from "next/server"
import { cookies } from "next/headers"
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
}) {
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

export async function GET() {
  const userId = await getAuthenticatedUserId()
  if (!userId) {
    return unauthorized()
  }

  const setups = await prisma.setup.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json(setups.map(mapDbSetup))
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
    await prisma.setup.deleteMany({ where: { id, userId } })
  } else {
    await prisma.setup.deleteMany({ where: { userId } })
  }

  return NextResponse.json({ ok: true })
}
