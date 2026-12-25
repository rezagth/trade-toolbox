import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { GENRES, type Donnees, type Genre } from "@/lib/invest/types"

export const dynamic = "force-dynamic"

/**
 * Apps d'investissement (/invest/*). GET : toutes les fiches de l'utilisateur, par genre. POST : enregistre ou supprime une fiche.
 * Une ligne par fiche dans cache_entries (aucune migration) ; l'échéance en 2100 la protège du nettoyage des caches expirés.
 * Une panne de la base renvoie une erreur, jamais une liste vide : l'écran ne doit pas faire croire que tout a disparu.
 */
const FOREVER = new Date("2100-01-01T00:00:00Z")
const PRE = (u: string) => `inv:v1:${u}:`

export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  try {
    const pre = PRE(userId), rows = await prisma.cacheEntry.findMany({ where: { key: { startsWith: pre } }, orderBy: { key: "asc" } })
    const out = Object.fromEntries(GENRES.map((g) => [g, []])) as unknown as Record<Genre, unknown[]>
    for (const r of rows) { const g = r.key.slice(pre.length).split(":")[0] as Genre; if (g in out) out[g].push(r.data) }
    return NextResponse.json(out as unknown as Donnees)
  } catch { return NextResponse.json({ error: "Base de données indisponible" }, { status: 503 }) }
}

const Id = z.string().regex(/^[\w-]{1,40}$/)
const Valeur = z.union([z.string().max(8000), z.number(), z.boolean(), z.null()])
const Corps = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enregistre"), genre: z.enum(GENRES), fiche: z.object({ id: Id }).catchall(z.union([Valeur, z.record(z.string().max(60), Valeur)])) }),
  z.object({ action: z.literal("supprime"), genre: z.enum(GENRES), id: Id }),
])

export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const p = Corps.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: "Fiche invalide" }, { status: 400 })
  try {
    if (p.data.action === "supprime") { await prisma.cacheEntry.deleteMany({ where: { key: `${PRE(userId)}${p.data.genre}:${p.data.id}` } }); return NextResponse.json({ ok: true }) }
    const data = p.data.fiche as object, key = `${PRE(userId)}${p.data.genre}:${p.data.fiche.id}`
    if (JSON.stringify(data).length > 40_000) return NextResponse.json({ error: "Fiche trop longue" }, { status: 400 })
    await prisma.cacheEntry.upsert({ where: { key }, update: { data, expiresAt: FOREVER }, create: { key, data, expiresAt: FOREVER } })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: "Enregistrement impossible, réessaie." }, { status: 503 }) }
}
