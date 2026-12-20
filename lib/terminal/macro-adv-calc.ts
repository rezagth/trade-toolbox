/** Calculs macro avancés (purs) : chemin de la Fed, surprises économiques, régimes macro. */

export const MONTH_CODES = ["F", "G", "H", "J", "K", "M", "N", "Q", "U", "V", "X", "Z"]
/** Ticker Yahoo du contrat à terme fed funds 30 jours d'un mois (ex. 2027-01 → ZQF27.CBT). */
export const zqTicker = (ym: string) => `ZQ${MONTH_CODES[Number(ym.slice(5, 7)) - 1]}${ym.slice(2, 4)}.CBT`
const daysIn = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()
const nextYm = (ym: string) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 1)); return d.toISOString().slice(0, 7) }

export type FedStep = { date: string; before: number; after: number; changeBp: number; cumBp: number; moves: number; probMove: number; dir: "hausse" | "baisse" | "statu quo" }

/**
 * Méthode du CME (FedWatch) : le contrat du mois de la réunion donne le taux moyen du mois ;
 * on en déduit le taux après la décision, pondéré par les jours restants. Réunion dans la dernière semaine du mois :
 * on prend le contrat du mois suivant s'il n'y a pas de réunion ce mois-là.
 */
export function fedPath(meetings: string[], avgByMonth: Record<string, number>, start: number): FedStep[] {
  const out: FedStep[] = []
  let rate = start
  const meetingMonths = new Set(meetings.map((m) => m.slice(0, 7)))
  for (const m of meetings) {
    const ym = m.slice(0, 7), N = daysIn(ym), d = Number(m.slice(8, 10))
    const nm = nextYm(ym)
    let after: number | null = null
    if (N - d < 7 && avgByMonth[nm] != null && !meetingMonths.has(nm)) after = avgByMonth[nm]
    else if (avgByMonth[ym] != null) after = (avgByMonth[ym] - rate * (d / N)) / ((N - d) / N)
    if (after == null || !Number.isFinite(after)) break
    const change = after - rate
    const moves = change / 0.25
    const cumBp = Math.round((after - start) * 100)
    out.push({ date: m, before: rate, after, changeBp: Math.round(change * 100), cumBp, moves, probMove: Math.min(1, Math.abs(moves)), dir: Math.abs(change) < 0.02 ? "statu quo" : change > 0 ? "hausse" : "baisse" })
    rate = after
  }
  return out
}

/** Nombre d'un chiffre ForexFactory : « 2.5% », « 225K », « -1.2B », « 0.3 » ; null si absent. */
export function ffNumber(v: string | null | undefined): number | null {
  if (!v) return null
  const m = /^\s*([<>]?)(-?\d+(?:\.\d+)?)\s*([%KMBT]?)/i.exec(v)
  if (!m) return null
  const mult: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }
  return Number(m[2]) * (mult[m[3].toUpperCase()] ?? 1)
}

/** Annonces où un chiffre plus haut est une mauvaise nouvelle pour l'économie (et la devise). */
export const INVERSE = /unemployment|jobless|claimant|claims|deficit|bankrupt|insolven/i

export type Archived = { id: string; at: number; currency: string; event: string; impact: string; actual: number; forecast: number }

/**
 * Indice de surprises par devise : pour chaque annonce, (réel − prévision) rapporté à l'écart-type des surprises
 * passées de la même annonce (repli : 10 % de la valeur absolue de la prévision), signé selon que la hausse est bonne ou mauvaise,
 * borné à ±3 puis moyenné avec une demi-vie de 30 jours. Les annonces fortes pèsent double.
 */
export function surpriseIndex(rows: Archived[], now = Date.now(), halfLifeDays = 30) {
  const byEvent = new Map<string, number[]>()
  for (const r of rows) { const k = `${r.currency}|${r.event}`; const a = byEvent.get(k) ?? []; a.push(r.actual - r.forecast); byEvent.set(k, a) }
  const sd = (a: number[]) => { if (a.length < 4) return null; const m = a.reduce((s, x) => s + x, 0) / a.length; const v = a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); return Math.sqrt(v) || null }
  const out: Record<string, { index: number | null; n: number; recent: { event: string; at: number; z: number }[] }> = {}
  for (const r of rows) {
    const k = `${r.currency}|${r.event}`
    const scale = sd(byEvent.get(k)!) ?? Math.max(Math.abs(r.forecast) * 0.1, 1e-9)
    let z = (r.actual - r.forecast) / scale
    if (INVERSE.test(r.event)) z = -z
    z = Math.max(-3, Math.min(3, z))
    const o = (out[r.currency] ??= { index: null, n: 0, recent: [] })
    o.recent.push({ event: r.event, at: r.at, z })
  }
  for (const [ccy, o] of Object.entries(out)) {
    let num = 0, den = 0
    for (const x of o.recent) {
      const age = (now - x.at) / 86_400_000
      if (age < 0 || age > 120) continue
      const row = rows.find((r) => r.currency === ccy && r.at === x.at && r.event === x.event)
      const w = Math.pow(0.5, age / halfLifeDays) * (row?.impact === "high" ? 2 : 1)
      num += w * x.z; den += w
    }
    o.n = o.recent.filter((x) => now - x.at < 120 * 86_400_000).length
    o.index = den ? num / den : null
    o.recent = o.recent.sort((a, b) => b.at - a.at).slice(0, 8)
  }
  return out
}

export type Regime = { key: "goldilocks" | "reflation" | "stagflation" | "ralentissement"; label: string; growthUp: boolean; inflUp: boolean; assets: string }

/** Quadrant croissance / inflation : sens de l'indicateur avancé et de l'inflation sur 3 mois. */
export function macroRegime(cliChg3m: number | null, cpiChg3m: number | null): Regime | null {
  if (cliChg3m == null || cpiChg3m == null) return null
  const g = cliChg3m >= 0, i = cpiChg3m >= 0
  if (g && !i) return { key: "goldilocks", label: "Croissance en hausse, inflation en baisse", growthUp: g, inflUp: i, assets: "Historiquement favorable aux actions (tech et croissance) et aux obligations ; banque centrale sans pression" }
  if (g && i) return { key: "reflation", label: "Croissance et inflation en hausse", growthUp: g, inflUp: i, assets: "Historiquement favorable aux matières premières, aux cycliques et à la devise si la banque centrale durcit ; mauvais pour les obligations" }
  if (!g && i) return { key: "stagflation", label: "Croissance en baisse, inflation en hausse", growthUp: g, inflUp: i, assets: "Historiquement le pire pour les actions et les obligations ; l'or et le cash résistent mieux, la devise souffre si la banque centrale hésite" }
  return { key: "ralentissement", label: "Croissance et inflation en baisse", growthUp: g, inflUp: i, assets: "Historiquement favorable aux obligations, aux valeurs défensives et aux devises refuges (yen, franc) ; la banque centrale finit par baisser ses taux" }
}

/** Prévision enregistrée avant l'annonce, en attente de son chiffre réel. */
export type Pending = { at: number; currency: string; event: string; impact: string; forecast: number }
type CalLike = { at: number; currency: string; event: string; impact: string; forecast: string | null; previous: string | null; actual: string | null }

/**
 * ForexFactory ne publie pas le chiffre réel, mais l'annonce suivante du même indicateur affiche le « précédent » :
 * c'est le réel de l'annonce d'avant. On garde donc chaque prévision et on la solde dès que l'annonce suivante paraît.
 * Renvoie les prévisions encore en attente et les annonces soldées (réel contre prévision).
 */
export function resolvePending(pending: Pending[], cal: CalLike[], now = Date.now()): { pending: Pending[]; resolved: Archived[] } {
  const key = (x: { currency: string; event: string }) => `${x.currency}|${x.event}`
  const all = new Map<string, Pending>()
  for (const p of pending) all.set(`${key(p)}|${p.at}`, p)
  for (const e of cal) {
    const f = ffNumber(e.forecast)
    if (f == null || e.impact === "low") continue
    all.set(`${key(e)}|${e.at}`, { at: e.at, currency: e.currency, event: e.event, impact: e.impact, forecast: f })
  }
  const resolved: Archived[] = []
  const done = new Set<string>()
  for (const e of cal) {
    // Le réel publié directement, s'il existe, prime.
    const direct = ffNumber(e.actual)
    const own = all.get(`${key(e)}|${e.at}`)
    if (direct != null && own && e.at < now) { resolved.push({ id: `${key(e)}|${e.at}`, ...own, actual: direct }); done.add(`${key(e)}|${e.at}`); continue }
    const prev = ffNumber(e.previous)
    if (prev == null) continue
    // La dernière prévision du même indicateur, antérieure à cette annonce (et passée).
    let best: Pending | null = null
    for (const p of all.values()) if (key(p) === key(e) && p.at < e.at && p.at < now && (!best || p.at > best.at)) best = p
    if (!best) continue
    const id = `${key(best)}|${best.at}`
    if (done.has(id)) continue
    // Un « précédent » vieux de plus de 100 jours appartient à une autre annonce.
    if (e.at - best.at > 100 * 86_400_000) continue
    resolved.push({ id, ...best, actual: prev }); done.add(id)
  }
  const left = [...all.entries()].filter(([id, p]) => !done.has(id) && now - p.at < 120 * 86_400_000).map(([, p]) => p)
  return { pending: left, resolved }
}
