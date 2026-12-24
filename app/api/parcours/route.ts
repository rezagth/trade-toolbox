import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { lireReglages } from "@/lib/decision/serveur"
import { CAUSES, VIDE, type Cause, type Parcours } from "@/lib/journal/parcours"
import { prisma } from "@/lib/prisma"
import { kvPut } from "@/lib/terminal/kv"

export const dynamic = "force-dynamic"
const non = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })
const cle = (u: string) => `parcours:v1:${u}`
/** Lecture directe : une panne de base doit remonter, sinon le prochain enregistrement effacerait tout. */
async function lire(u: string): Promise<Parcours> { const e = await prisma.cacheEntry.findUnique({ where: { key: cle(u) } }), p = e?.data as Partial<Parcours> | undefined; return { objectif: { ...VIDE.objectif, ...p?.objectif }, mouvements: p?.mouvements ?? [], perdus: p?.perdus ?? [] } }

export async function GET() {
  const u = await getSessionUserId(); if (!u) return non("Non authentifié", 401)
  try { const [parcours, r] = await Promise.all([lire(u), lireReglages(u)]); return NextResponse.json({ parcours, regles: { pertes: r.pertes, maxJour: r.maxJour } }) } catch (e) { return non((e as Error).message || "Erreur", 500) }
}

const Jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => Number.isFinite(Date.parse(d))), Montant = z.number().finite().min(0).max(10_000_000), Id = z.string().max(40).optional(), Nom = z.string().trim().min(1).max(60)
const Objectif = z.object({ salaire: Montant.nullable(), fonds: Montant.nullable(), risque: z.number().min(0.1).max(5), part: z.number().min(10).max(100) })
const Mouvement = z.object({ id: Id, date: Jour, type: z.enum(["achat", "payout"]), montant: Montant.refine((x) => x > 0), compte: Nom })
const Perdu = z.object({ id: Id, date: Jour, nom: Nom, cout: Montant, cause: z.enum(Object.keys(CAUSES) as [Cause, ...Cause[]]).nullable(), lecon: z.string().trim().max(400).nullable() })

export async function POST(req: Request) {
  const u = await getSessionUserId(); if (!u) return non("Non authentifié", 401)
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  try {
    const P = await lire(u), pose = <T extends { id?: string }>(l: (T & { id: string })[], x: T) => { const y = { ...x, id: x.id ?? randomBytes(6).toString("hex") }, i = l.findIndex((q) => q.id === y.id); return i >= 0 ? l.map((q, k) => (k === i ? y : q)) : [...l, y].slice(-500) }
    switch (b?.action) {
      case "objectif": P.objectif = Objectif.parse(b.objectif); break
      case "mouvement": P.mouvements = pose(P.mouvements, Mouvement.parse(b.mouvement)); break
      case "perdu": P.perdus = pose(P.perdus, Perdu.parse(b.perdu)); break
      case "supprimer": { const id = z.string().parse(b.id); P.mouvements = P.mouvements.filter((x) => x.id !== id); P.perdus = P.perdus.filter((x) => x.id !== id); break }
      default: return non("Action inconnue")
    }
    await kvPut(cle(u), P); return NextResponse.json({ parcours: P })
  } catch (e) { return e instanceof z.ZodError ? non("Données invalides") : non((e as Error).message || "Erreur", 500) }
}
