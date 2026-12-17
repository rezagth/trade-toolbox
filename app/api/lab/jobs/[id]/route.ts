import { NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { jobSpec, saveResult } from "@/lib/terminal/lab/jobs"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Point d'échange avec le workflow GitHub Actions « lab-backtest » : GET = ce qu'il faut calculer, POST = statut ou résultat.
 * Protégé par « Authorization: Bearer <CRON_SECRET> » (même secret que les tâches planifiées, déjà dans GitHub).
 */
function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const got = Buffer.from(req.headers.get("authorization") ?? "")
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}
const ID = /^[a-z0-9]{6,12}-[a-z0-9]{4,8}$/

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  const { id } = await ctx.params
  if (!ID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 })
  const spec = await jobSpec(id)
  return spec ? NextResponse.json(spec) : NextResponse.json({ error: "Test introuvable" }, { status: 404 })
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  const { id } = await ctx.params
  if (!ID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 })
  const text = await req.text()
  if (text.length > 4_000_000) return NextResponse.json({ error: "Résultat trop volumineux" }, { status: 413 })
  let body: Record<string, unknown>
  try { body = JSON.parse(text) } catch { return NextResponse.json({ error: "JSON invalide" }, { status: 400 }) }
  try {
    await saveResult(id, body as Parameters<typeof saveResult>[1])
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
