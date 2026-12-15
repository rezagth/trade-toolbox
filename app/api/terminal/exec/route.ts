import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { checkBroker, closeAllRobot, getExecStatus, rearmHalt, retryFailed, setPaused } from "@/lib/terminal/exec"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** État de l'exécution du robot sur le compte démo. */
export async function GET() {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  return NextResponse.json(await getExecStatus())
}

const Body = z.object({ action: z.enum(["pause", "resume", "check", "closeAll", "retry", "rearm"]) })

/** Arrêt d'urgence, reprise, vérification de la connexion (sans ordre), fermeture de tout ce que le robot a ouvert, rattrapage des ouvertures refusées. */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Action invalide" }, { status: 400 })
  try {
    switch (parsed.data.action) {
      case "pause": await setPaused(true); return NextResponse.json({ ok: true })
      case "resume": await setPaused(false); return NextResponse.json({ ok: true })
      case "check": return NextResponse.json(await checkBroker())
      case "closeAll": return NextResponse.json(await closeAllRobot())
      case "retry": return NextResponse.json(await retryFailed())
      case "rearm": return NextResponse.json(await rearmHalt())
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
