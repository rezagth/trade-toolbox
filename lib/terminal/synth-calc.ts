/** Calculs purs de synthèse : saisonnalité, étude d'événements, dates des grands rendez-vous. */
import type { Bar } from "./indicators"

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]
const DAYS = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."]

/** Rendement de chaque mois civil, reconstruit à partir de barres (hebdomadaires ou journalières). */
export function monthlyReturns(bars: Bar[]) {
  const byMonth = new Map<string, { first: number; last: number }>()
  let prevClose: number | null = null
  for (const b of bars) {
    const d = new Date(b.t * 1000)
    const k = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
    const m = byMonth.get(k)
    if (!m) byMonth.set(k, { first: prevClose ?? b.o, last: b.c })
    else m.last = b.c
    prevClose = b.c
  }
  return [...byMonth.entries()].map(([k, v]) => ({ year: +k.slice(0, 4), month: +k.slice(5) - 1, ret: (v.last / v.first - 1) * 100 }))
}

export function seasonality(weekly: Bar[], daily: Bar[], hourly: Bar[]) {
  const mr = monthlyReturns(weekly)
  const now = new Date()
  // On écarte le mois en cours, incomplet
  const done = mr.filter((r) => !(r.year === now.getUTCFullYear() && r.month === now.getUTCMonth()))
  const months = MONTHS.map((label, m) => {
    const v = done.filter((r) => r.month === m).map((r) => r.ret)
    return { label, month: m, avg: avg(v), median: v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] : null, up: v.length ? (v.filter((x) => x > 0).length / v.length) * 100 : null, n: v.length }
  })
  const years = [...new Set(done.map((r) => r.year))].sort()
  const grid = years.map((y) => ({ year: y, months: MONTHS.map((_, m) => done.find((r) => r.year === y && r.month === m)?.ret ?? null) }))
  const dow = DAYS.map((label, d) => {
    const v: number[] = []
    for (let i = 1; i < daily.length; i++) if (new Date(daily[i].t * 1000).getUTCDay() === d) v.push((daily[i].c / daily[i - 1].c - 1) * 100)
    return { label, avg: avg(v), up: v.length ? (v.filter((x) => x > 0).length / v.length) * 100 : null, n: v.length }
  }).filter((x) => x.n > 0)
  const hours = Array.from({ length: 24 }, (_, h) => {
    const v = hourly.filter((b) => new Date(b.t * 1000).getUTCHours() === h).map((b) => (b.c / b.o - 1) * 100)
    const range = hourly.filter((b) => new Date(b.t * 1000).getUTCHours() === h).map((b) => ((b.h - b.l) / b.o) * 100)
    return { hour: h, avg: avg(v), range: avg(range), n: v.length }
  }).filter((x) => x.n > 0)
  return { months, grid, dow, hours, years: years.length, current: months[now.getUTCMonth()] }
}

/** Dates des réunions du FOMC (décision le second jour, 20 h heure de Paris environ). */
export const FOMC_DATES = [
  "2024-01-31", "2024-03-20", "2024-05-01", "2024-06-12", "2024-07-31", "2024-09-18", "2024-11-07", "2024-12-18",
  "2025-01-29", "2025-03-19", "2025-05-07", "2025-06-18", "2025-07-30", "2025-09-17", "2025-10-29", "2025-12-10",
  "2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28", "2026-12-09",
]
/** Premier vendredi du mois (règle approximative de publication de l'emploi américain). */
export function firstFridays(fromYear: number, toDate = new Date()) {
  const out: string[] = []
  for (let y = fromYear; y <= toDate.getUTCFullYear(); y++) for (let m = 0; m < 12; m++) {
    const d = new Date(Date.UTC(y, m, 1))
    while (d.getUTCDay() !== 5) d.setUTCDate(d.getUTCDate() + 1)
    if (d <= toDate) out.push(d.toISOString().slice(0, 10))
  }
  return out
}

/** Réaction moyenne d'un actif autour d'une liste de dates (barres journalières). */
export function eventStudy(daily: Bar[], dates: string[]) {
  const idxOf = (date: string) => { const t = Date.parse(date) / 1000; return daily.findIndex((b) => b.t >= t - 6 * 3600) }
  const rows = dates.map((date) => {
    const i = idxOf(date)
    if (i < 2 || i >= daily.length) return null
    const prev = daily[i - 1].c
    const d0 = daily[i]
    return {
      date, day: (d0.c / prev - 1) * 100, range: ((d0.h - d0.l) / prev) * 100,
      next: daily[i + 1] ? (daily[i + 1].c / d0.c - 1) * 100 : null,
      week: daily[i + 5] ? (daily[i + 5].c / prev - 1) * 100 : null,
    }
  }).filter((r): r is NonNullable<typeof r> => !!r)
  const normalRange = avg(daily.slice(-250).map((b, i, a) => (i ? ((b.h - b.l) / a[i - 1].c) * 100 : 0)).slice(1))
  const days = rows.map((r) => r.day)
  return {
    rows: rows.reverse(), n: rows.length, avgMove: avg(days), avgAbs: avg(days.map(Math.abs)), up: days.length ? (days.filter((x) => x > 0).length / days.length) * 100 : null,
    avgRange: avg(rows.map((r) => r.range)), normalRange, rangeRatio: normalRange ? (avg(rows.map((r) => r.range)) ?? 0) / normalRange : null,
  }
}

/** Les plus fortes séances (hausses et baisses) d'une série journalière. */
export function bigMoves(daily: Bar[], n = 10) {
  const moves = daily.slice(1).map((b, i) => ({ date: new Date(b.t * 1000).toISOString().slice(0, 10), move: (b.c / daily[i].c - 1) * 100 }))
  const s = [...moves].sort((a, b) => b.move - a.move)
  return { up: s.slice(0, n), down: s.slice(-n).reverse() }
}
