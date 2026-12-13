import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { listTheses, saveThesis, updateThesis } from "@/lib/terminal/bias"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** GET : thèses de l'utilisateur évaluées sur les prix (toutes, ou ?s=SYMBOLE). */
export async function GET(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const s = new URL(req.url).searchParams.get("s") || undefined
  try {
    return NextResponse.json(await listTheses(userId, s?.toUpperCase()))
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur" }, { status: 500 })
  }
}

const Create = z.object({
  symbol: z.string().min(1).max(20),
  side: z.enum(["long", "short"]),
  horizonDays: z.number().int().min(1).max(365),
  invalidation: z.number().positive().nullable(),
  target: z.number().positive().nullable(),
  reasons: z.string().max(2000),
})
const Update = z.object({ id: z.string().uuid(), action: z.enum(["delete", "juste", "fausse"]) })

/** POST : crée une thèse (prix et biais du moment enregistrés) ou la clôture / supprime. */
export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const body = await req.json().catch(() => null)
  try {
    const u = Update.safeParse(body)
    if (u.success) { await updateThesis(userId, u.data.id, u.data.action); return NextResponse.json({ ok: true }) }
    const c = Create.safeParse(body)
    if (!c.success) return NextResponse.json({ error: "Thèse incomplète : symbole, sens, horizon et raisons" }, { status: 400 })
    return NextResponse.json({ ok: true, thesis: await saveThesis(userId, c.data) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur" }, { status: 400 })
  }
}
