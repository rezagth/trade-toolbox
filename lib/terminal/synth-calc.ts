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

const MONTH_NUM: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
/**
 * Dates de décision du FOMC lues sur la page officielle de la Fed (federalreserve.gov/monetarypolicy/fomccalendars.htm) :
 * le jour de la décision est le dernier jour de la réunion (« 27-28 » → le 28, « April/May 30-1 » → le 1er mai).
 */
export function parseFomcCalendar(html: string): string[] {
  const out = new Set<string>()
  const parts = html.split(/<h4[^>]*>/i)
  for (const part of parts) {
    const y = /(\d{4}) FOMC Meetings/i.exec(part.slice(0, 400))?.[1]
    if (!y) continue
    for (const m of part.matchAll(/fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>[\s\S]*?fomc-meeting__date[^>]*>([^<]+)</gi)) {
      const months = m[1].split("/").map((x) => MONTH_NUM[x.trim().slice(0, 3).toLowerCase()])
      const days = m[2].replace(/[^0-9-]/g, "").split("-").filter(Boolean).map(Number)
      if (!days.length || months.some((x) => !x)) continue
      const day = days[days.length - 1], month = months[months.length - 1]
      if (/unscheduled|notation vote|cancel/i.test(m[2])) continue
      out.add(`${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    }
  }
  return [...out].sort()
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
