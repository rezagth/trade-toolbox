import { NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { putConsensusSnap, putOptionSnap, snapshotLists } from "@/lib/terminal/snapshots"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/** Réservé au job GitHub « market-snapshot » : « Authorization: Bearer <CRON_SECRET> ». */
function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const got = Buffer.from(req.headers.get("authorization") ?? "")
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

const TICKER = /^[\^A-Z0-9.\-=]{1,12}$/

/** Liste des sous-jacents à télécharger (valeurs par défaut et tickers ouverts récemment dans le terminal). */
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  return NextResponse.json(await snapshotLists())
}

/** Réception : { kind: "options", ticker, results } ou { kind: "consensus", items: { SYM: données } }. */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { kind?: string; ticker?: string; results?: unknown[]; items?: Record<string, unknown> } | null
  if (body?.kind === "options" && body.ticker && TICKER.test(body.ticker) && Array.isArray(body.results) && body.results.length) {
    await putOptionSnap(body.ticker, body.results)
    return NextResponse.json({ ok: true, ticker: body.ticker, expiries: body.results.length })
  }
  if (body?.kind === "consensus" && body.items && typeof body.items === "object") {
    const keys = Object.keys(body.items).filter((k) => TICKER.test(k)).slice(0, 100)
    for (const k of keys) await putConsensusSnap(k, body.items[k])
    return NextResponse.json({ ok: true, stored: keys.length })
  }
  return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
}
