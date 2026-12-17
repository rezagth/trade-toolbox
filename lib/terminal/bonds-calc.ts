/** Calculs des obligations souveraines (purs, testés) : variations en points de base, pentes, écarts, échantillonnage. */
import type { Obs } from "./macro-calc"

/** Valeur à la date donnée ou à la dernière date antérieure. */
export function valueAt(obs: Obs[], date: string): number | null {
  let lo = 0, hi = obs.length - 1, best: number | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (obs[mid].date <= date) { best = obs[mid].value; lo = mid + 1 } else hi = mid - 1
  }
  return best
}

const shift = (date: string, days: number) => new Date(Date.parse(date + "T00:00:00Z") - days * 86_400_000).toISOString().slice(0, 10)

/** Variation en points de base sur `days` jours calendaires (null si l'historique ne remonte pas assez). */
export function changeBp(obs: Obs[], days: number): number | null {
  const last = obs.at(-1)
  if (!last || !obs.length || obs[0].date > shift(last.date, days)) return null
  const before = valueAt(obs, shift(last.date, days))
  return before == null ? null : Math.round((last.value - before) * 100)
}

export type Tenor = { value: number; date: string; freq: "quotidien" | "mensuel"; source: string; w1: number | null; m1: number | null; y1: number | null; spark: number[] }

export function tenorOf(obs: Obs[] | null | undefined, freq: Tenor["freq"], source: string): Tenor | null {
  if (!obs?.length) return null
  const last = obs.at(-1)!
  const year = obs.filter((o) => o.date >= shift(last.date, 365))
  const step = Math.max(1, Math.floor(year.length / 60))
  return {
    value: last.value, date: last.date, freq, source,
    w1: freq === "quotidien" ? changeBp(obs, 7) : null,
    m1: changeBp(obs, freq === "quotidien" ? 30 : 31),
    y1: changeBp(obs, 365),
    spark: year.filter((_, i) => i % step === 0 || i === year.length - 1).map((o) => o.value),
  }
}

/** Écart en points de base entre deux taux (a − b), seulement si leurs dates sont proches (35 jours au plus). */
export function spreadBp(a: Tenor | null, b: Tenor | null): number | null {
  if (!a || !b) return null
  if (Math.abs(Date.parse(a.date) - Date.parse(b.date)) > 35 * 86_400_000) return null
  return Math.round((a.value - b.value) * 100)
}

/** Série hebdomadaire (dernière valeur de chaque semaine) sur `years` années, pour les graphiques. */
export function weekly(obs: Obs[], years = 2): Obs[] {
  const last = obs.at(-1)
  if (!last) return []
  const from = shift(last.date, Math.round(365 * years))
  const m = new Map<string, Obs>()
  for (const o of obs) {
    if (o.date < from) continue
    const d = new Date(o.date + "T00:00:00Z")
    const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10)
    m.set(monday, o)
  }
  return [...m.values()]
}
