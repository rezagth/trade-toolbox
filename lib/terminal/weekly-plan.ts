import "server-only"
import { getBars, mapLimit } from "./market"
import { kvGet, kvPut } from "./kv"
import { ffCalendar } from "./world"
import { SESSION_MARKETS } from "./session"
import { buildPlan, mondayOf, weekResult, type WeekPlan } from "./weekly-plan-calc"

const CCYS: Record<string, string[]> = { US500: ["USD"], NAS100: ["USD"], US30: ["USD"], EURUSD: ["EUR", "USD"], GBPUSD: ["GBP", "USD"], XAUUSD: ["USD"] }

/** Semaine planifiée : du samedi au dimanche soir on prépare la semaine suivante, sinon la semaine en cours. */
export function plannedWeek(now = Date.now()): string {
  const paris = new Date(new Date(now).toLocaleString("en-US", { timeZone: "Europe/Paris" }))
  const day = paris.getDay() // 0 dimanche, 6 samedi
  const d = new Date(Date.UTC(paris.getFullYear(), paris.getMonth(), paris.getDate()))
  if (day === 6) d.setUTCDate(d.getUTCDate() + 2)
  if (day === 0) d.setUTCDate(d.getUTCDate() + 1)
  return mondayOf(d.toISOString().slice(0, 10))
}

type Stored = { week: string; at: number; markets: { symbol: string; label: string; decimals: number; plan: WeekPlan | null; events: { at: number; currency: string; event: string; impact: string }[] }[] }

/**
 * Plan de la semaine figé à sa première construction (normalement le dimanche soir), gardé en base,
 * et résultat de la semaine recalculé avec les bougies Daily du moment.
 */
export async function getWeeklyPlan(week?: string, now = Date.now()) {
  const wk = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? mondayOf(week) : plannedWeek(now)
  const key = `term:wplan:${wk}`
  const daily = Object.fromEntries(await mapLimit([...SESSION_MARKETS], 3, async (m) => [m.symbol, (await getBars(m.symbol, "1d")).bars] as const))
  let stored = await kvGet<Stored>(key)
  if (!stored) {
    const cal = await ffCalendar().catch(() => [])
    const end = Date.parse(`${wk}T00:00:00Z`) + 6 * 86_400_000
    const startMs = Date.parse(`${wk}T00:00:00Z`) - 86_400_000
    const markets = SESSION_MARKETS.map((m) => {
      const decimals = m.symbol === "EURUSD" || m.symbol === "GBPUSD" ? 5 : 2
      const events = cal
        .filter((e) => (e.impact === "high" || e.impact === "medium") && CCYS[m.symbol].includes(e.currency) && e.at >= startMs && e.at < end)
        .map((e) => ({ at: e.at, currency: e.currency, event: e.event, impact: e.impact }))
      return { symbol: m.symbol, label: m.label, decimals, plan: buildPlan(daily[m.symbol] ?? [], wk, decimals), events }
    })
    stored = { week: wk, at: now, markets }
    // On ne fige que si les données sont là (sinon nouvel essai au prochain appel)
    if (markets.every((x) => x.plan)) await kvPut(key, stored)
  }
  const weekEnd = new Date(Date.parse(`${wk}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10)
  const markets = stored.markets.map((m) => {
    const days = (daily[m.symbol] ?? []).filter((b) => { const d = new Date(b.t * 1000).toISOString().slice(0, 10); return d >= wk && d < weekEnd })
    return { ...m, result: m.plan ? weekResult(m.plan, days) : null }
  })
  const prev = new Date(Date.parse(`${wk}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10)
  return { week: wk, builtAt: stored.at, prevWeek: prev, nextWeek: wk < plannedWeek(now) ? weekEnd : null, markets }
}
