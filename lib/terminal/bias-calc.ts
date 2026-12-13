/**
 * Calculs purs du biais multi-actifs et du suivi des thèses (testables sans réseau).
 * Convention : un vote va de −1 (baissier pour l'actif) à +1 (haussier).
 */

export type Group = "macro" | "positionnement" | "technique"
export type Factor = { group: Group; label: string; value: string; vote: number; detail: string }

export const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v))

/** Poids des familles : la macro donne la direction, la technique le moment, le positionnement le risque de foule. */
export const GROUP_WEIGHTS: Record<Group, number> = { macro: 0.45, positionnement: 0.15, technique: 0.4 }

export function combine(factors: Factor[]) {
  const groups = (Object.keys(GROUP_WEIGHTS) as Group[]).map((g) => {
    const f = factors.filter((x) => x.group === g)
    return { group: g, n: f.length, score: f.length ? f.reduce((s, x) => s + x.vote, 0) / f.length : null }
  })
  const used = groups.filter((g) => g.score != null)
  const w = used.reduce((s, g) => s + GROUP_WEIGHTS[g.group], 0)
  const score = w ? used.reduce((s, g) => s + GROUP_WEIGHTS[g.group] * g.score!, 0) / w : 0
  const macro = groups.find((g) => g.group === "macro")!.score
  const tech = groups.find((g) => g.group === "technique")!.score
  const conflict = macro != null && tech != null && Math.abs(macro) >= 0.2 && Math.abs(tech) >= 0.2 && Math.sign(macro) !== Math.sign(tech)
  return { score, label: biasLabel(score), groups, conflict }
}

export function biasLabel(score: number) {
  return score >= 0.5 ? "Haussier fort" : score >= 0.2 ? "Haussier" : score > -0.2 ? "Neutre" : score > -0.5 ? "Baissier" : "Baissier fort"
}

/** Lecture du COT : suivre la foule tant qu'elle n'est pas à l'extrême, s'en méfier au-delà de 85/100 ou en deçà de 15/100. */
export function cotVote(index: number): { vote: number; detail: string } {
  if (index >= 85) return { vote: -0.6, detail: "Spéculateurs très acheteurs : position chargée, risque de retournement" }
  if (index <= 15) return { vote: 0.6, detail: "Spéculateurs très vendeurs : rebond possible si les nouvelles s'améliorent" }
  return { vote: ((index - 50) / 50) * 0.5, detail: "Positionnement dans la moyenne : on suit la tendance des spéculateurs" }
}

// ─── Thèses ─────────────────────────────────────────────────────────────────

export type Side = "long" | "short"
export type Thesis = {
  id: string
  symbol: string
  side: Side
  horizonDays: number
  createdAt: string
  entry: number
  invalidation: number | null
  target: number | null
  reasons: string
  bias: { score: number; label: string } | null
  closedAt?: string | null
  manual?: "juste" | "fausse" | null
}
export type DayBar = { t: number; h: number; l: number; c: number }
export type Outcome = { status: "ouverte" | "juste" | "fausse" | "invalidée" | "objectif atteint"; movePct: number | null; at: string | null; daysLeft: number | null }

const DAY = 86_400_000

/**
 * Évalue une thèse sur les bougies journalières postérieures à sa création :
 * invalidation ou objectif touché d'abord (le premier dans le temps l'emporte ; s'ils tombent le même jour, prudence : invalidée),
 * sinon verdict à l'horizon selon le sens du mouvement.
 */
export function evaluateThesis(t: Thesis, bars: DayBar[], now = Date.now()): Outcome {
  const start = Date.parse(t.createdAt)
  const end = start + t.horizonDays * DAY
  const dir = t.side === "long" ? 1 : -1
  // Seules les bougies ouvertes après la création comptent : pas de regard sur le prix d'avant la thèse.
  const after = bars.filter((b) => b.t * 1000 > start)
  const move = (p: number) => (dir * (p / t.entry - 1)) * 100
  if (t.manual) return { status: t.manual, movePct: after.length ? move(after.at(-1)!.c) : null, at: t.closedAt ?? null, daysLeft: null }
  for (const b of after) {
    const day = new Date(b.t * 1000).toISOString().slice(0, 10)
    if (b.t * 1000 > end + DAY) break
    const inv = t.invalidation != null && (dir > 0 ? b.l <= t.invalidation : b.h >= t.invalidation)
    const tgt = t.target != null && (dir > 0 ? b.h >= t.target : b.l <= t.target)
    if (inv) return { status: "invalidée", movePct: move(t.invalidation!), at: day, daysLeft: null }
    if (tgt) return { status: "objectif atteint", movePct: move(t.target!), at: day, daysLeft: null }
  }
  const inWindow = after.filter((b) => b.t * 1000 <= end + DAY)
  const lastBar = inWindow.at(-1)
  if (now < end) return { status: "ouverte", movePct: lastBar ? move(lastBar.c) : null, at: null, daysLeft: Math.ceil((end - now) / DAY) }
  if (!lastBar) return { status: "ouverte", movePct: null, at: null, daysLeft: 0 }
  const m = move(lastBar.c)
  return { status: m > 0 ? "juste" : "fausse", movePct: m, at: new Date(lastBar.t * 1000).toISOString().slice(0, 10), daysLeft: null }
}

export const isWin = (o: Outcome) => o.status === "juste" || o.status === "objectif atteint"
export const isDone = (o: Outcome) => o.status !== "ouverte"

/** Statistiques de tes thèses : globalement, quand le terminal était d'accord, quand il ne l'était pas. */
export function thesisStats(rows: { t: Thesis; o: Outcome }[]) {
  const done = rows.filter((r) => isDone(r.o))
  const stat = (xs: typeof done) => ({ n: xs.length, hit: xs.length ? xs.filter((r) => isWin(r.o)).length / xs.length : null, avgMove: xs.length ? xs.reduce((s, r) => s + (r.o.movePct ?? 0), 0) / xs.length : null })
  const agree = (r: (typeof done)[number]) => r.t.bias && Math.abs(r.t.bias.score) >= 0.2 && Math.sign(r.t.bias.score) === (r.t.side === "long" ? 1 : -1)
  const against = (r: (typeof done)[number]) => r.t.bias && Math.abs(r.t.bias.score) >= 0.2 && Math.sign(r.t.bias.score) !== (r.t.side === "long" ? 1 : -1)
  return {
    open: rows.length - done.length,
    all: stat(done),
    withTerminal: stat(done.filter(agree)),
    againstTerminal: stat(done.filter(against)),
    invalidated: done.filter((r) => r.o.status === "invalidée").length,
  }
}

// ─── Le biais du terminal a-t-il raison ? ───────────────────────────────────
export type BiasSnap = { date: string; rows: { symbol: string; cls: string; score: number }[] }
export type TrackItem = { symbol: string; cls: string; score: number; move: number; date: string }

/** Variation (%) entre la clôture du jour du relevé et `horizon` séances plus tard ; null si pas encore connue. */
export function forwardMove(bars: DayBar[], date: string, horizon = 5): number | null {
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const i = bars.findIndex((b) => day(b.t) >= date)
  if (i < 0 || !bars[i + horizon]) return null
  return (bars[i + horizon].c / bars[i].c - 1) * 100
}

/** Taux de réussite du biais par force et par classe d'actifs (le biais neutre, |score| < 0,2, est écarté). */
export function trackStats(items: TrackItem[]) {
  const taken = items.filter((x) => Math.abs(x.score) >= 0.2 && x.move !== 0)
  const stat = (xs: TrackItem[]) => ({
    n: xs.length,
    hit: xs.length ? xs.filter((x) => Math.sign(x.score) === Math.sign(x.move)).length / xs.length : null,
    avg: xs.length ? xs.reduce((s, x) => s + Math.sign(x.score) * x.move, 0) / xs.length : null,
  })
  const by = <K extends string>(key: (x: TrackItem) => K) => {
    const m = new Map<K, TrackItem[]>()
    for (const x of taken) { const k = key(x); m.set(k, [...(m.get(k) ?? []), x]) }
    return [...m.entries()].map(([k, xs]) => ({ key: k, ...stat(xs) })).sort((a, b) => b.n - a.n)
  }
  return {
    all: stat(taken),
    strong: stat(taken.filter((x) => Math.abs(x.score) >= 0.5)),
    moderate: stat(taken.filter((x) => Math.abs(x.score) < 0.5)),
    byClass: by((x) => x.cls),
    bySymbol: by((x) => x.symbol).filter((r) => r.n >= 3),
    neutral: items.length - taken.length,
  }
}
