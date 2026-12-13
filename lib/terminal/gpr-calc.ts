/** Indice de risque géopolitique (Caldara et Iacoviello) : lecture, pics et réaction des actifs (calculs purs). */
import type { Bar } from "./indicators"

export type GprRow = { date: string; gpr: number; acts: number; threats: number }

/** Lignes du fichier quotidien : DAY au format AAAAMMJJ, GPRD, GPRD_ACT, GPRD_THREAT. */
export function parseGprRows(rows: Record<string, unknown>[]): GprRow[] {
  const out: GprRow[] = []
  for (const r of rows) {
    const d = String(r.DAY ?? "")
    const g = Number(r.GPRD), a = Number(r.GPRD_ACT), t = Number(r.GPRD_THREAT)
    if (!/^\d{8}$/.test(d) || !Number.isFinite(g)) continue
    out.push({ date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, gpr: g, acts: Number.isFinite(a) ? a : NaN, threats: Number.isFinite(t) ? t : NaN })
  }
  return out.sort((x, y) => x.date.localeCompare(y.date))
}

export function percentileOf(values: number[], v: number): number {
  if (!values.length) return 50
  return (values.filter((x) => x <= v).length / values.length) * 100
}

/** Jours de pic : moyenne sur 3 jours au-dessus du centile `p` des 3 dernières années ; un pic par épisode (écart minimal en jours). */
export function gprSpikes(rows: GprRow[], p = 95, gapDays = 15): string[] {
  const out: string[] = []
  for (let i = 3; i < rows.length; i++) {
    const day = rows[i].date
    const from = new Date(Date.parse(day) - 3 * 365 * 86_400_000).toISOString().slice(0, 10)
    const hist = rows.slice(0, i).filter((r) => r.date >= from).map((r) => r.gpr)
    if (hist.length < 300) continue
    const sorted = [...hist].sort((a, b) => a - b)
    const thr = sorted[Math.floor((p / 100) * (sorted.length - 1))]
    const ma3 = (rows[i].gpr + rows[i - 1].gpr + rows[i - 2].gpr) / 3
    if (ma3 > thr && (!out.length || Date.parse(day) - Date.parse(out.at(-1)!) > gapDays * 86_400_000)) out.push(day)
  }
  return out
}

/** Performance moyenne d'un actif 1 et 5 séances après chaque date de pic (clôture du jour du pic comme référence). */
export function reactionAfter(bars: Bar[], dates: string[]) {
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const r1: number[] = [], r5: number[] = []
  for (const d of dates) {
    const i = bars.findIndex((b) => day(b.t) >= d)
    if (i < 0) continue
    const base = bars[i].c
    if (bars[i + 1]) r1.push((bars[i + 1].c / base - 1) * 100)
    if (bars[i + 5]) r5.push((bars[i + 5].c / base - 1) * 100)
  }
  const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null)
  return { n: r5.length, d1: avg(r1), d5: avg(r5), up5: r5.length ? r5.filter((x) => x > 0).length / r5.length : null }
}
