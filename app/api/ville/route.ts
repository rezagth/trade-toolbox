import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { kvPut } from "@/lib/terminal/kv"

export const dynamic = "force-dynamic"

/**
 * Sauvegarde de la partie « Trade Toolbox Capital » (/ville.html) : un jeu, de l'argent fictif.
 * Rien ici ne lit ni n'écrit les comptes, les trades ou le robot. Rangé dans cache_entries, sans migration.
 */
const MAX = 200_000
const cle = (userId: string) => `ville:${userId}`
const Partie = z.looseObject({ jour: z.number().int().min(1), tres: z.number(), enc: z.number(), vu: z.number() })

export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  try {
    // Lecture directe : une panne de base doit se voir, sinon une partie neuve écraserait l'ancienne.
    const e = await prisma.cacheEntry.findUnique({ where: { key: cle(userId) } })
    return NextResponse.json({ partie: e?.data ?? null })
  } catch {
    return NextResponse.json({ error: "Sauvegarde indisponible" }, { status: 503 })
  }
}

export async function PUT(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const texte = await req.text()
  if (texte.length > MAX) return NextResponse.json({ error: "Partie trop volumineuse" }, { status: 413 })
  let corps: unknown
  try { corps = JSON.parse(texte) } catch { return NextResponse.json({ error: "Format invalide" }, { status: 400 }) }
  const r = z.object({ partie: Partie }).safeParse(corps)
  if (!r.success) return NextResponse.json({ error: "Partie invalide" }, { status: 400 })
  try {
    await kvPut(cle(userId), r.data.partie)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Sauvegarde indisponible" }, { status: 503 })
  }
}
