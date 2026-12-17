import "server-only"
import { kvGet, kvList, kvPut } from "../kv"
import research from "./research.json"
import { configKey, strategyOf, toBotRule, validateRequest, ROBOT_MARKETS, type LabRequest, type Params } from "./strategies"

/**
 * Labo de backtest : les tests sont demandés ici, exécutés par GitHub Actions (workflow lab-backtest, moteur Python
 * lab/run.py) et renvoyés par /api/lab/jobs/<id>. Tout est gardé dans la table de cache (clés lab:…).
 * Garde-fous : chaque réglage testé s'ajoute au total des essais (filtre anti-chance) ; la période 2018-2026 ne
 * s'ouvre qu'une fois par configuration figée ; une règle « promue » ne fait que du test sans argent dans BOT.
 */
const JOB = "lab:job:", RES = "lab:res:", OOS = "lab:oos:", TRIALS = "lab:trials", PROMOTED = "lab:promoted"

export type JobStatus = "queued" | "running" | "done" | "error"
export type Job = LabRequest & {
  id: string; createdAt: string; status: JobStatus; trialsBefore: number; dispatched: boolean; dispatchError?: string | null
  updatedAt?: string; error?: string | null; seconds?: number; summary?: unknown; best?: { label: string; sharpe: number | null } | null
}
export type Promoted = { id: string; market: string; rule: NonNullable<ReturnType<typeof toBotRule>>; strategy: string; params: Params; jobId: string; at: string; note: string }

const PRIOR = research.trials.prior
const VAR_SR = research.trials.var_sr_daily

export function labConfig() {
  const token = process.env.LAB_GITHUB_TOKEN
  return { ready: !!token, repo: process.env.LAB_GITHUB_REPO || "rezagth/trade-toolbox", ref: process.env.LAB_GITHUB_REF || "main", missing: token ? [] : ["LAB_GITHUB_TOKEN"] }
}

export async function trialsCount(): Promise<{ prior: number; lab: number; total: number }> {
  const lab = (await kvGet<{ count: number }>(TRIALS))?.count ?? 0
  return { prior: PRIOR, lab, total: PRIOR + lab }
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Lance le workflow GitHub Actions pour un test (jeton à portée minimale : Actions en écriture sur ce seul dépôt). */
async function dispatch(id: string): Promise<string | null> {
  const c = labConfig()
  if (!c.ready) return "LAB_GITHUB_TOKEN manquant : ajoute-le dans les variables d'environnement de Vercel"
  try {
    const res = await fetch(`https://api.github.com/repos/${c.repo}/actions/workflows/lab.yml/dispatches`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.LAB_GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      body: JSON.stringify({ ref: c.ref, inputs: { job_id: id } }),
      signal: AbortSignal.timeout(15000),
    })
    if (res.status === 204) return null
    const t = await res.text().catch(() => "")
    return `GitHub a refusé le lancement (HTTP ${res.status}) ${t.slice(0, 200)}`
  } catch (e) {
    return `GitHub injoignable : ${(e as Error).message}`
  }
}

export async function createJob(q: LabRequest): Promise<Job> {
  const err = validateRequest(q)
  if (err) throw new Error(err)
  const markets = q.markets?.length ? [...new Set(q.markets)].filter((m) => ROBOT_MARKETS.includes(m)) : undefined
  if (q.mode === "oos") {
    const key = configKey(q.strategy, q.universe, markets, q.grid[0])
    const lock = await kvGet<{ jobId: string; at: string }>(`${OOS}${key}`)
    if (lock) throw new Error(`La période 2018-2026 a déjà été ouverte pour ce réglage (test ${lock.jobId}, ${lock.at.slice(0, 10)}) : on ne la rouvre pas, pour ne pas choisir après coup`)
  }
  const t = await trialsCount()
  const job: Job = { ...q, markets, id: newId(), createdAt: new Date().toISOString(), status: "queued", trialsBefore: t.total, dispatched: false }
  // Les essais comptent dès la demande (on ne retire pas un test parce que son résultat déplaît)
  if (q.mode === "is") await kvPut(TRIALS, { count: t.lab + q.grid.length })
  if (q.mode === "oos") await kvPut(`${OOS}${configKey(q.strategy, q.universe, markets, q.grid[0])}`, { jobId: job.id, at: job.createdAt })
  const dErr = await dispatch(job.id)
  job.dispatched = !dErr
  job.dispatchError = dErr
  if (dErr) { job.status = "error"; job.error = dErr }
  await kvPut(`${JOB}${job.id}`, job)
  return job
}

/**
 * Relance un test en erreur (lancement refusé, machine GitHub en échec, données absentes…) : même demande, même total
 * d'essais (une panne n'est pas un nouvel essai). Un test terminé ne se relance pas.
 */
export async function retryJob(id: string): Promise<Job> {
  const job = await kvGet<Job>(`${JOB}${id}`)
  if (!job) throw new Error("Test introuvable")
  const lost = (job.status === "queued" || job.status === "running") && Date.now() - Date.parse(job.updatedAt ?? job.createdAt) > 40 * 60_000
  if (job.status !== "error" && !lost) throw new Error("Seul un test en erreur peut être relancé")
  const dErr = await dispatch(id)
  const next: Job = { ...job, dispatched: !dErr, dispatchError: dErr, status: dErr ? "error" : "queued", error: dErr, updatedAt: new Date().toISOString() }
  await kvPut(`${JOB}${id}`, next)
  return next
}

export async function listJobs(): Promise<Job[]> {
  const rows = await kvList<Job>(JOB)
  // Un test sans nouvelles depuis 40 minutes est considéré comme perdu (le workflow s'arrête au bout de 30)
  const now = Date.now()
  return rows.map((r) => r.data).map((j) => ((j.status === "queued" || j.status === "running") && now - Date.parse(j.updatedAt ?? j.createdAt) > 40 * 60_000 ? { ...j, status: "error" as const, error: j.error ?? "Aucune réponse du workflow GitHub (voir l'onglet Actions du dépôt)" } : j))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200)
}

export async function getJob(id: string) {
  const job = await kvGet<Job>(`${JOB}${id}`)
  if (!job) return null
  const result = job.status === "done" ? await kvGet<unknown>(`${RES}${id}`) : null
  return { job, result }
}

/** Spécification envoyée au workflow (moteur Python). */
export async function jobSpec(id: string) {
  const job = await kvGet<Job>(`${JOB}${id}`)
  if (!job) return null
  return { id: job.id, strategy: job.strategy, universe: job.universe, markets: job.markets ?? null, grid: job.grid, mode: job.mode, prior_trials: job.trialsBefore, var_sr: VAR_SR }
}

type RunResult = { error?: string; seconds?: number; summary?: unknown; results?: { params: Params; is: { sharpe: number | null } }[] }

/** Retour du workflow : statut « running », résultat complet ou erreur. */
export async function saveResult(id: string, body: RunResult & { status?: string }) {
  const job = await kvGet<Job>(`${JOB}${id}`)
  if (!job) throw new Error("Test introuvable")
  const now = new Date().toISOString()
  if (body.status === "running") { await kvPut(`${JOB}${id}`, { ...job, status: "running", updatedAt: now }); return }
  if (body.error || !Array.isArray(body.results)) {
    await kvPut(`${JOB}${id}`, { ...job, status: "error", error: String(body.error ?? "Résultat vide").slice(0, 600), updatedAt: now })
    return
  }
  const best = body.results.slice().sort((a, b) => (b.is.sharpe ?? -9) - (a.is.sharpe ?? -9))[0]
  await kvPut(`${RES}${id}`, body)
  await kvPut(`${JOB}${id}`, { ...job, status: "done", error: null, updatedAt: now, seconds: body.seconds, summary: body.summary, best: best ? { label: JSON.stringify(best.params), sharpe: best.is.sharpe } : null })
}

// ─── Promotion vers le test sans argent du robot ────────────────────────────
export async function listPromoted(): Promise<Promoted[]> {
  return (await kvGet<Promoted[]>(PROMOTED)) ?? []
}

export async function promote(input: { jobId: string; strategy: string; params: Params; market: string; note?: string }) {
  const s = strategyOf(input.strategy)
  if (!s?.bot) throw new Error("Cette stratégie n'existe pas dans le robot : elle ne peut pas y être suivie")
  if (!ROBOT_MARKETS.includes(input.market)) throw new Error("Seuls les 14 marchés du robot peuvent être suivis")
  const rule = toBotRule(input.strategy, input.params)
  if (!rule) throw new Error("Règle non reconnue par le robot")
  const job = await kvGet<Job>(`${JOB}${input.jobId}`)
  if (!job || job.status !== "done" || job.universe !== "robot") throw new Error("La promotion part d'un test terminé sur les marchés du robot")
  const list = await listPromoted()
  const dup = list.find((p) => p.market === input.market && JSON.stringify(p.rule) === JSON.stringify(rule))
  if (dup) throw new Error("Cette règle est déjà suivie sur ce marché")
  if (list.length >= 20) throw new Error("20 règles suivies au plus : retire-en une d'abord")
  const p: Promoted = { id: newId(), market: input.market, rule, strategy: input.strategy, params: input.params, jobId: input.jobId, at: new Date().toISOString(), note: (input.note ?? "").slice(0, 200) }
  await kvPut(PROMOTED, [...list, p])
  return p
}

export async function unpromote(id: string) {
  const list = await listPromoted()
  await kvPut(PROMOTED, list.filter((p) => p.id !== id))
}

/** Historique de recherche (v12 à v15) : variantes, candidats, courbes, rapports. */
export function researchHistory() {
  return research
}
