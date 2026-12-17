import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { createJob, getJob, labConfig, listJobs, listPromoted, promote, retryJob, trialsCount, unpromote } from "@/lib/terminal/lab/jobs"
import type { LabRequest, Params } from "@/lib/terminal/lab/strategies"

export const dynamic = "force-dynamic"

const ID = /^[a-z0-9]{6,12}-[a-z0-9]{4,8}$/

/** GET : tests, total des essais, état de la configuration, règles suivies ; ?id= : un test et son résultat. */
export async function GET(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const id = new URL(req.url).searchParams.get("id")
  if (id) {
    if (!ID.test(id)) return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 })
    const r = await getJob(id)
    return r ? NextResponse.json(r) : NextResponse.json({ error: "Test introuvable" }, { status: 404 })
  }
  const [jobs, trials, promoted] = await Promise.all([listJobs(), trialsCount(), listPromoted()])
  const c = labConfig()
  return NextResponse.json({ jobs, trials, promoted, config: { ready: c.ready, repo: c.repo, missing: c.missing } })
}

/** POST : { action: "run" | "retry" | "promote" | "unpromote", … } */
export async function POST(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!b || typeof b.action !== "string") return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
  try {
    switch (b.action) {
      case "run": {
        const q: LabRequest = { strategy: String(b.strategy ?? ""), universe: String(b.universe ?? ""), markets: Array.isArray(b.markets) ? b.markets.map(String) : undefined, grid: Array.isArray(b.grid) ? (b.grid as Params[]) : [], mode: b.mode === "oos" ? "oos" : "is" }
        return NextResponse.json({ job: await createJob(q) })
      }
      case "retry":
        if (!ID.test(String(b.id))) throw new Error("Identifiant invalide")
        return NextResponse.json({ job: await retryJob(String(b.id)) })
      case "promote":
        if (!ID.test(String(b.jobId))) throw new Error("Identifiant invalide")
        return NextResponse.json({ promoted: await promote({ jobId: String(b.jobId), strategy: String(b.strategy), params: (b.params ?? {}) as Params, market: String(b.market), note: typeof b.note === "string" ? b.note : "" }) })
      case "unpromote":
        await unpromote(String(b.id))
        return NextResponse.json({ ok: true })
      default:
        return NextResponse.json({ error: "Action inconnue" }, { status: 400 })
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
