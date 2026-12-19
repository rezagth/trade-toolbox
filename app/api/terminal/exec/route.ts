import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { checkBroker, closeAllRobot, getExecStatus, rearmHalt, retryFailed, setPaused } from "@/lib/terminal/exec"
import { checkStocks, closeAllStocks, getStocksExec } from "@/lib/terminal/exec-stocks"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** État de l'exécution du robot sur le compte démo. */
export async function GET() {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const [status, stocks] = await Promise.all([getExecStatus(), getStocksExec()])
  return NextResponse.json({ ...status, stocks })
}

const Body = z.object({ action: z.enum(["pause", "resume", "check", "closeAll", "retry", "rearm", "stockscheck"]) })

/** Arrêt d'urgence, reprise, vérification de la connexion (sans ordre), fermeture de tout ce que le robot et la stratégie actions ont ouvert, rattrapage des ouvertures refusées, contrôle des 99 actions (sans ordre). */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Action invalide" }, { status: 400 })
  try {
    switch (parsed.data.action) {
      case "pause": await setPaused(true); return NextResponse.json({ ok: true })
      case "resume": await setPaused(false); return NextResponse.json({ ok: true })
      case "check": return NextResponse.json(await checkBroker())
      case "closeAll": { const a = await closeAllRobot(); const b = await closeAllStocks(); return NextResponse.json({ closed: a.closed + b.closed, left: a.left + b.left }) }
      case "retry": return NextResponse.json(await retryFailed())
      case "rearm": return NextResponse.json(await rearmHalt())
      case "stockscheck": return NextResponse.json(await checkStocks())
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
