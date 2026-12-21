/**
 * Journal à part : analyses avancées des trades réels (sessions, killzones, périodes, calendrier, setups, biais,
 * order flow, constats) et des backtests. Fonctions pures, partagées client et serveur, testées dans tests/journal-analytics.test.ts.
 * Les calculs de base (R, risque, fuseau de Paris) viennent de lib/terminal/journal-calc.
 */
import { localParts, MISTAKES, netOf, rMultiple, type TradeLike } from "@/lib/terminal/journal-calc"

export type JTrade = TradeLike & {
  id: string
  accountId: string
  ticket?: string | null
  htfBias?: string | null
  orderFlow?: string | null
  grade?: string | null
  checklist?: string[] | null
  emotionAfter?: string | null
  confidence?: number | null
  tags?: string | null
  notes?: string | null
  comment?: string | null
}

export const SESSIONS = ["Asie", "Londres", "New York", "Hors session"] as const
export type Session = (typeof SESSIONS)[number]
export const KILLZONES = ["Asie (20h–00h NY)", "Londres (02h–05h NY)", "New York AM (07h–10h NY)", "Fin de Londres (10h–12h NY)", "New York PM (13h–16h NY)"] as const
export const BIAS_LABEL: Record<string, string> = { aligned: "Dans le sens du biais", counter: "Contre le biais", neutral: "Biais neutre" }
export const ORDERFLOW_LABEL: Record<string, string> = { confirmed: "Order flow confirmé", none: "Sans confirmation", against: "Order flow contre" }
export const GRADES = ["A+", "A", "B", "C"] as const
export const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]

const ms = (d: string | Date | null | undefined) => (d == null ? NaN : d instanceof Date ? d.getTime() : Date.parse(d))
const round2 = (x: number) => Math.round(x * 100) / 100

/** Session de marché d'après l'heure de New York (heure d'été gérée) : Asie 19h–02h, Londres 02h–07h, New York 07h–16h. */
export function sessionOf(t: string | Date): Session {
  const h = localParts(t, "America/New_York").hour
  if (h >= 19 || h < 2) return "Asie"
  if (h < 7) return "Londres"
  if (h < 16) return "New York"
  return "Hors session"
}

/** Killzone ICT d'après l'heure de New York, ou null hors killzone. */
export function killzoneOf(t: string | Date): string | null {
  const h = localParts(t, "America/New_York").hour
  if (h >= 20) return KILLZONES[0]
  if (h >= 2 && h < 5) return KILLZONES[1]
  if (h >= 7 && h < 10) return KILLZONES[2]
  if (h >= 10 && h < 12) return KILLZONES[3]
  if (h >= 13 && h < 16) return KILLZONES[4]
  return null
}

/** Lundi (date de Paris) de la semaine d'une date « aaaa-mm-jj ». */
export function mondayOf(date: string) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export type Row = {
  t: JTrade
  net: number
  r: number | null
  win: boolean
  /** Date de clôture à Paris : c'est elle qui range le trade dans un jour, une semaine, un mois. */
  date: string
  week: string
  month: string
  year: string
  hour: number
  weekday: number
  session: Session
  killzone: string | null
  durationMin: number | null
  rank: number
  afterLoss: boolean | null
}

/** Trades fermés, enrichis et triés par clôture. Le rang du jour et « après une perte » suivent l'ordre d'ouverture. */
export function enrich(trades: JTrade[], tz = "Europe/Paris"): Row[] {
  const closed = trades.filter((t) => t.closeTime && Number.isFinite(ms(t.closeTime)))
  const byOpen = [...closed].sort((a, b) => ms(a.openTime) - ms(b.openTime))
  const rank = new Map<JTrade, number>(), after = new Map<JTrade, boolean | null>()
  const perDay = new Map<string, number>()
  let prev: JTrade | null = null
  for (const t of byOpen) {
    const d = localParts(t.openTime, tz).date
    const n = (perDay.get(d) ?? 0) + 1
    perDay.set(d, n)
    rank.set(t, n)
    after.set(t, prev ? netOf(prev) < 0 : null)
    prev = t
  }
  return closed
    .sort((a, b) => ms(a.closeTime) - ms(b.closeTime))
    .map((t) => {
      const close = localParts(t.closeTime!, tz), open = localParts(t.openTime, tz)
      const net = round2(netOf(t))
      const r = rMultiple(t)
      const dur = (ms(t.closeTime) - ms(t.openTime)) / 60000
      return {
        t, net, r: r != null && Number.isFinite(r) ? r : null, win: net > 0,
        date: close.date, week: mondayOf(close.date), month: close.date.slice(0, 7), year: close.date.slice(0, 4),
        hour: open.hour, weekday: open.weekday, session: sessionOf(t.openTime), killzone: killzoneOf(t.openTime),
        durationMin: Number.isFinite(dur) && dur >= 0 ? dur : null, rank: rank.get(t) ?? 1, afterLoss: after.get(t) ?? null,
      }
    })
}

export type Summary = {
  n: number; wins: number; losses: number; winRate: number
  net: number; grossWin: number; grossLoss: number; profitFactor: number; expectancy: number
  avgWin: number; avgLoss: number; payoff: number | null; best: number; worst: number
  nR: number; totalR: number | null; avgR: number | null; profitFactorR: number | null
  maxDD: number; maxDDR: number | null; bestStreak: number; worstStreak: number
  /** true quand au moins 60 % des trades ont un R : on juge alors en R plutôt qu'en $. */
  useR: boolean
}

/** Statistiques d'une liste de résultats ($ et R), dans l'ordre chronologique. */
export function summarize(rows: { net: number; r: number | null }[]): Summary {
  const n = rows.length
  const nets = rows.map((x) => x.net)
  const wins = nets.filter((x) => x > 0), losses = nets.filter((x) => x < 0)
  const grossWin = wins.reduce((a, b) => a + b, 0), grossLoss = -losses.reduce((a, b) => a + b, 0)
  const rs = rows.map((x) => x.r).filter((x): x is number => x != null)
  const rWin = rs.filter((x) => x > 0).reduce((a, b) => a + b, 0), rLoss = -rs.filter((x) => x < 0).reduce((a, b) => a + b, 0)
  let eq = 0, peak = 0, dd = 0, eqR = 0, peakR = 0, ddR = 0, cur = 0, best = 0, worst = 0
  for (const x of rows) {
    eq += x.net; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq)
    if (x.r != null) { eqR += x.r; peakR = Math.max(peakR, eqR); ddR = Math.max(ddR, peakR - eqR) }
    cur = x.net > 0 ? (cur > 0 ? cur + 1 : 1) : x.net < 0 ? (cur < 0 ? cur - 1 : -1) : 0
    best = Math.max(best, cur); worst = Math.min(worst, cur)
  }
  const total = nets.reduce((a, b) => a + b, 0)
  return {
    n, wins: wins.length, losses: losses.length, winRate: n ? (wins.length / n) * 100 : 0,
    net: round2(total), grossWin: round2(grossWin), grossLoss: round2(grossLoss),
    profitFactor: grossLoss ? grossWin / grossLoss : wins.length ? Infinity : 0,
    expectancy: n ? total / n : 0,
    avgWin: wins.length ? grossWin / wins.length : 0, avgLoss: losses.length ? -grossLoss / losses.length : 0,
    payoff: wins.length && losses.length ? grossWin / wins.length / (grossLoss / losses.length) : null,
    best: n ? Math.max(...nets) : 0, worst: n ? Math.min(...nets) : 0,
    nR: rs.length, totalR: rs.length ? rs.reduce((a, b) => a + b, 0) : null, avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
    profitFactorR: rs.length ? (rLoss ? rWin / rLoss : rWin > 0 ? Infinity : 0) : null,
    maxDD: round2(dd), maxDDR: rs.length ? ddR : null, bestStreak: best, worstStreak: -worst,
    useR: n > 0 && rs.length / n >= 0.6,
  }
}

export type Group = Summary & { key: string }

/** Regroupe des lignes (une ligne peut aller dans plusieurs groupes : erreurs multiples) ; ordre imposé ou par résultat. */
export function groupBy<T extends { net: number; r: number | null }>(rows: T[], keyOf: (x: T) => string | string[] | null | undefined, order?: readonly string[]): Group[] {
  const m = new Map<string, T[]>()
  for (const x of rows) {
    const k = keyOf(x)
    for (const key of Array.isArray(k) ? k : k ? [k] : []) m.set(key, [...(m.get(key) ?? []), x])
  }
  const keys = order ? order.filter((k) => m.has(k)).concat([...m.keys()].filter((k) => !order.includes(k))) : [...m.keys()]
  const out = keys.map((key) => ({ key, ...summarize(m.get(key)!) }))
  return order ? out : out.sort((a, b) => score(b) - score(a))
}

/** Valeur qui sert à comparer deux groupes : R total si on juge en R, sinon résultat net. */
export const score = (s: Summary) => (s.useR && s.totalR != null ? s.totalR : s.net)

export type Unit = "day" | "week" | "month" | "year"
export const periodKey = (row: Row, unit: Unit) => (unit === "day" ? row.date : unit === "week" ? row.week : unit === "month" ? row.month : row.year)

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
export const shortDate = (date: string) => `${+date.slice(8, 10)} ${MONTHS_SHORT[+date.slice(5, 7) - 1]}`

export function periodLabel(key: string, unit: Unit) {
  if (unit === "year") return key
  if (unit === "month") return `${MONTHS[+key.slice(5, 7) - 1]} ${key.slice(0, 4)}`
  if (unit === "week") return `Semaine du ${shortDate(key)} ${key.slice(0, 4)}`
  const wd = (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7
  return `${WEEKDAYS[wd].slice(0, 3)}. ${shortDate(key)} ${key.slice(0, 4)}`
}

/** Périodes (jour, semaine, mois, année) avec leurs statistiques, de la plus récente à la plus ancienne. */
export function periods(rows: Row[], unit: Unit) {
  const groups = groupBy(rows, (x) => periodKey(x, unit))
  return groups.sort((a, b) => b.key.localeCompare(a.key)).map((g) => ({ ...g, label: periodLabel(g.key, unit) }))
}

/** Bilan des périodes : part de périodes gagnantes, moyenne, meilleure et pire. */
export function periodStats(list: (Group & { label: string })[]) {
  if (!list.length) return null
  const val = (g: Group) => score(g)
  const sorted = [...list].sort((a, b) => val(b) - val(a))
  return {
    count: list.length, positive: list.filter((g) => val(g) > 0).length,
    avgNet: list.reduce((a, g) => a + g.net, 0) / list.length,
    avgR: list.some((g) => g.totalR != null) ? list.reduce((a, g) => a + (g.totalR ?? 0), 0) / list.length : null,
    best: sorted[0], worst: sorted[sorted.length - 1],
  }
}

export type CalendarCell = { date: string | null; day: number | null; net: number; r: number | null; n: number; wins: number }
export type CalendarWeek = { days: CalendarCell[]; net: number; r: number | null; n: number }

/** Mois en grille lundi → dimanche, avec le total de chaque semaine. `month` de 1 à 12. */
export function calendarMonth(rows: Row[], year: number, month: number): { weeks: CalendarWeek[]; total: Summary } {
  const key = `${year}-${String(month).padStart(2, "0")}`
  const inMonth = rows.filter((x) => x.month === key)
  const byDay = new Map<string, Row[]>()
  for (const x of inMonth) byDay.set(x.date, [...(byDay.get(x.date) ?? []), x])
  const first = new Date(Date.UTC(year, month - 1, 1))
  const offset = (first.getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const weeks: CalendarWeek[] = []
  for (let w = 0; w * 7 < offset + days; w++) {
    const cells: CalendarCell[] = []
    for (let d = 0; d < 7; d++) {
      const day = w * 7 + d - offset + 1
      if (day < 1 || day > days) { cells.push({ date: null, day: null, net: 0, r: null, n: 0, wins: 0 }); continue }
      const date = `${key}-${String(day).padStart(2, "0")}`
      const list = byDay.get(date) ?? []
      const rs = list.map((x) => x.r).filter((x): x is number => x != null)
      cells.push({ date, day, net: round2(list.reduce((a, x) => a + x.net, 0)), r: rs.length ? rs.reduce((a, b) => a + b, 0) : null, n: list.length, wins: list.filter((x) => x.win).length })
    }
    const rs = cells.filter((c) => c.r != null)
    weeks.push({ days: cells, net: round2(cells.reduce((a, c) => a + c.net, 0)), r: rs.length ? rs.reduce((a, c) => a + (c.r ?? 0), 0) : null, n: cells.reduce((a, c) => a + c.n, 0) })
  }
  return { weeks, total: summarize(inMonth) }
}

/** Courbe cumulée et drawdown (écart au plus haut), en $ et en R. */
export function equity(rows: { net: number; r: number | null; date?: string }[], start = 0) {
  let eq = start, peak = start, eqR = 0, peakR = 0
  return rows.map((x) => {
    eq += x.net; peak = Math.max(peak, eq)
    if (x.r != null) eqR += x.r
    peakR = Math.max(peakR, eqR)
    return { date: x.date ?? "", equity: round2(eq), dd: round2(eq - peak), equityR: eqR, ddR: eqR - peakR }
  })
}

/** Histogramme des R par tranches de 0,5 R, bornées à −3 et +5. */
export function rHistogram(rs: number[]) {
  const bins = new Map<number, number>()
  for (const r of rs) { const k = Math.max(-3, Math.min(5, Math.floor(r * 2) / 2)); bins.set(k, (bins.get(k) ?? 0) + 1) }
  const out: { from: number; n: number }[] = []
  for (let k = -3; k <= 5; k += 0.5) out.push({ from: k, n: bins.get(k) ?? 0 })
  return out
}

/** Tranches de durée des trades. */
export function durationBucket(min: number | null) {
  if (min == null) return null
  return min < 15 ? "Moins de 15 min" : min < 60 ? "15 min à 1 h" : min < 240 ? "1 h à 4 h" : min < 1440 ? "4 h à 1 jour" : "Plus d'un jour"
}
export const DURATIONS = ["Moins de 15 min", "15 min à 1 h", "1 h à 4 h", "4 h à 1 jour", "Plus d'un jour"]

/** Tous les découpages de l'écran Analyse, prêts à afficher. */
export function breakdowns(rows: Row[], accountLabel: (id: string) => string = (x) => x) {
  return {
    session: groupBy(rows, (x) => x.session, SESSIONS),
    killzone: groupBy(rows, (x) => x.killzone ?? "Hors killzone", [...KILLZONES, "Hors killzone"]),
    setup: groupBy(rows, (x) => x.t.setup || "Sans setup"),
    symbol: groupBy(rows, (x) => x.t.symbol),
    account: groupBy(rows, (x) => accountLabel(x.t.accountId)),
    side: groupBy(rows, (x) => (x.t.side === "long" ? "Achats" : "Ventes"), ["Achats", "Ventes"]),
    bias: groupBy(rows, (x) => (x.t.htfBias ? BIAS_LABEL[x.t.htfBias] ?? x.t.htfBias : null), Object.values(BIAS_LABEL)),
    orderFlow: groupBy(rows, (x) => (x.t.orderFlow ? ORDERFLOW_LABEL[x.t.orderFlow] ?? x.t.orderFlow : null), Object.values(ORDERFLOW_LABEL)),
    grade: groupBy(rows, (x) => x.t.grade || null, GRADES),
    weekday: groupBy(rows, (x) => WEEKDAYS[x.weekday], WEEKDAYS),
    hour: groupBy(rows, (x) => `${String(x.hour).padStart(2, "0")} h`, Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")} h`)),
    duration: groupBy(rows, (x) => durationBucket(x.durationMin), DURATIONS),
    rank: groupBy(rows, (x) => (x.rank >= 3 ? "3e trade et plus" : x.rank === 2 ? "2e trade du jour" : "1er trade du jour"), ["1er trade du jour", "2e trade du jour", "3e trade et plus"]),
    after: groupBy(rows, (x) => (x.afterLoss == null ? null : x.afterLoss ? "Après une perte" : "Après un gain"), ["Après un gain", "Après une perte"]),
    emotion: groupBy(rows, (x) => x.t.emotionBefore || null),
    mistake: groupBy(rows, (x) => (x.t.mistakes?.length ? x.t.mistakes.map((m) => MISTAKES[m] ?? m) : null)).sort((a, b) => a.net - b.net),
    plan: groupBy(rows, (x) => (x.t.planFollowed == null ? null : x.t.planFollowed ? "Plan respecté" : "Plan non respecté"), ["Plan respecté", "Plan non respecté"]),
    style: groupBy(rows, (x) => (x.t.style === "swing" ? "Swing" : x.t.style === "day" ? "Day trading" : null), ["Day trading", "Swing"]),
  }
}

// ─── Setups ──────────────────────────────────────────────────────────────────
export type SetupDef = { name: string; checklist: string[]; color?: string | null; code?: string | null; description?: string | null }

/** Fiche de chaque setup : statistiques, meilleurs actifs et sessions, effet de la checklist complète. */
export function setupReport(rows: Row[], setups: SetupDef[]) {
  const names = [...new Set([...setups.map((s) => s.name), ...rows.map((x) => x.t.setup).filter((x): x is string => !!x)])]
  return names.map((name) => {
    const def = setups.find((s) => s.name === name)
    const list = rows.filter((x) => x.t.setup === name)
    const full = def?.checklist.length ? list.filter((x) => def.checklist.every((c) => x.t.checklist?.includes(c))) : []
    const partial = def?.checklist.length ? list.filter((x) => !def.checklist.every((c) => x.t.checklist?.includes(c))) : []
    return {
      name, def: def ?? null, stats: summarize(list),
      bySymbol: groupBy(list, (x) => x.t.symbol), bySession: groupBy(list, (x) => x.session, SESSIONS),
      bySide: groupBy(list, (x) => (x.t.side === "long" ? "Achats" : "Ventes"), ["Achats", "Ventes"]),
      byGrade: groupBy(list, (x) => x.t.grade || null, GRADES),
      checklist: def?.checklist.length ? { full: summarize(full), partial: summarize(partial) } : null,
      curve: equity(list.map((x) => ({ net: x.net, r: x.r, date: x.date }))),
      last: list.slice(-8).reverse(),
    }
  }).filter((s) => s.stats.n > 0 || s.def).sort((a, b) => score(b.stats) - score(a.stats))
}

// ─── Constats écrits ─────────────────────────────────────────────────────────
export type Insight = { tone: "up" | "down" | "warn" | "info"; title: string; text: string; weak?: boolean }

const nf = (v: number, d = 2) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v)
const sgn = (v: number, d = 2) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(Math.abs(v), d)}`
/** Résultat d'un groupe, en R si possible, sinon en $. */
export function fmtResult(s: Summary, perTrade = false) {
  if (s.useR && s.totalR != null) return perTrade ? `${sgn(s.avgR ?? 0)} R par trade` : `${sgn(s.totalR, 1)} R`
  return perTrade ? `${sgn(s.expectancy)} $ par trade` : `${sgn(s.net, 0)} $`
}

/**
 * Constats classés par importance : ce qui rapporte, ce qui coûte, avec garde-fou sur la taille d'échantillon
 * (`min` trades par groupe ; en dessous, le constat est marqué « échantillon faible »).
 */
export function insights(rows: Row[], min = 8): Insight[] {
  const out: Insight[] = []
  if (rows.length < 3) return out
  const all = summarize(rows)
  const b = breakdowns(rows)
  const per = (s: Summary) => (s.useR && s.avgR != null ? s.avgR : s.expectancy)
  const pair = (list: Group[], a: string, c: string) => [list.find((g) => g.key === a), list.find((g) => g.key === c)] as const
  const best = (list: Group[]) => list.filter((g) => g.n >= 2).sort((x, y) => score(y) - score(x))[0]
  const worst = (list: Group[]) => list.filter((g) => g.n >= 2).sort((x, y) => score(x) - score(y))[0]

  const mis = b.mistake[0]
  if (mis && mis.net < 0) {
    const cost = rows.filter((x) => x.t.mistakes?.length && x.net < 0).reduce((a, x) => a + x.net, 0)
    out.push({ tone: "down", title: "Erreur la plus coûteuse", text: `« ${mis.key} » : ${fmtResult(mis)} sur ${mis.n} trade${mis.n > 1 ? "s" : ""}. Sans les pertes liées à tes erreurs, ton résultat serait de ${sgn(all.net - cost, 0)} $ au lieu de ${sgn(all.net, 0)} $.`, weak: mis.n < 3 })
  }
  const s1 = best(b.session), s2 = worst(b.session)
  if (s1 && score(s1) > 0) out.push({ tone: "up", title: "Ta meilleure session", text: `${s1.key} : ${fmtResult(s1)}, ${nf(s1.winRate, 0)} % de réussite, ${fmtResult(s1, true)} sur ${s1.n} trades.`, weak: s1.n < min })
  if (s2 && s2 !== s1 && score(s2) < 0) out.push({ tone: "down", title: "Session à éviter", text: `${s2.key} : ${fmtResult(s2)} sur ${s2.n} trades (${nf(s2.winRate, 0)} % de réussite).`, weak: s2.n < min })
  const k1 = best(b.killzone.filter((g) => g.key !== "Hors killzone"))
  if (k1 && score(k1) > 0) out.push({ tone: "up", title: "Meilleure killzone", text: `${k1.key} : ${fmtResult(k1)}, ${fmtResult(k1, true)}.`, weak: k1.n < min })
  const st1 = best(b.setup.filter((g) => g.key !== "Sans setup")), st2 = worst(b.setup.filter((g) => g.key !== "Sans setup"))
  if (st1 && score(st1) > 0) out.push({ tone: "up", title: "Ton setup le plus rentable", text: `${st1.key} : ${fmtResult(st1)}, facteur de profit ${Number.isFinite(st1.profitFactor) ? nf(st1.profitFactor) : "∞"}, ${nf(st1.winRate, 0)} % de réussite.`, weak: st1.n < min })
  if (st2 && st2 !== st1 && score(st2) < 0) out.push({ tone: "down", title: "Setup qui te coûte", text: `${st2.key} : ${fmtResult(st2)} sur ${st2.n} trades. À revoir ou à arrêter.`, weak: st2.n < min })
  const sy = worst(b.symbol)
  if (sy && score(sy) < 0) out.push({ tone: "down", title: "Actif à surveiller", text: `${sy.key} : ${fmtResult(sy)} sur ${sy.n} trades (${nf(sy.winRate, 0)} % de réussite).`, weak: sy.n < min })
  const [al, co] = pair(b.bias, BIAS_LABEL.aligned, BIAS_LABEL.counter)
  if (al && co) out.push({ tone: per(co) < per(al) ? "warn" : "info", title: "Biais de fond (HTF)", text: `Dans le sens du biais : ${fmtResult(al, true)} (${al.n} trades). Contre le biais : ${fmtResult(co, true)} (${co.n} trades).`, weak: Math.min(al.n, co.n) < min })
  const [oc, on] = pair(b.orderFlow, ORDERFLOW_LABEL.confirmed, ORDERFLOW_LABEL.none)
  if (oc && on) out.push({ tone: per(on) < per(oc) ? "warn" : "info", title: "Order flow", text: `Avec confirmation : ${fmtResult(oc, true)}. Sans confirmation : ${fmtResult(on, true)}.`, weak: Math.min(oc.n, on.n) < min })
  const [aw, alx] = pair(b.after, "Après un gain", "Après une perte")
  if (aw && alx && per(alx) < per(aw) && per(alx) < 0) out.push({ tone: "warn", title: "Après une perte", text: `Le trade qui suit une perte fait ${fmtResult(alx, true)}, contre ${fmtResult(aw, true)} après un gain : risque de trade de revanche.`, weak: alx.n < min })
  const r1 = b.rank.find((g) => g.key === "1er trade du jour"), r3 = b.rank.find((g) => g.key === "3e trade et plus")
  if (r1 && r3 && per(r3) < per(r1) && per(r3) < 0) out.push({ tone: "warn", title: "Surtrading", text: `À partir du 3e trade de la journée : ${fmtResult(r3, true)} (${r3.n} trades), contre ${fmtResult(r1, true)} pour le premier. Pense à t'arrêter plus tôt.`, weak: r3.n < min })
  const d1 = best(b.weekday), d2 = worst(b.weekday)
  if (d1 && d2 && d1 !== d2 && score(d2) < 0) out.push({ tone: "info", title: "Jours de la semaine", text: `Meilleur jour : ${d1.key.toLowerCase()} (${fmtResult(d1)}). Pire jour : ${d2.key.toLowerCase()} (${fmtResult(d2)}).`, weak: d2.n < min })
  const gA = b.grade.filter((g) => g.key === "A+" || g.key === "A"), gB = b.grade.filter((g) => g.key === "B" || g.key === "C")
  if (gA.length && gB.length) {
    const sa = summarize(rows.filter((x) => x.t.grade === "A+" || x.t.grade === "A")), sb = summarize(rows.filter((x) => x.t.grade === "B" || x.t.grade === "C"))
    out.push({ tone: per(sb) < per(sa) ? "warn" : "info", title: "Qualité des setups", text: `Setups A+ et A : ${fmtResult(sa, true)} (${sa.n} trades). Setups B et C : ${fmtResult(sb, true)} (${sb.n} trades).`, weak: Math.min(sa.n, sb.n) < min })
  }
  const pf = b.plan.find((g) => g.key === "Plan respecté"), pn = b.plan.find((g) => g.key === "Plan non respecté")
  if (pf && pn) out.push({ tone: per(pn) < per(pf) ? "warn" : "info", title: "Respect du plan", text: `Plan respecté : ${fmtResult(pf, true)}. Plan non respecté : ${fmtResult(pn, true)} sur ${pn.n} trades.`, weak: pn.n < min })
  const wd = rows.filter((x) => x.win && x.durationMin != null), ld = rows.filter((x) => x.net < 0 && x.durationMin != null)
  if (wd.length >= 3 && ld.length >= 3) {
    const aw2 = wd.reduce((a, x) => a + x.durationMin!, 0) / wd.length, al2 = ld.reduce((a, x) => a + x.durationMin!, 0) / ld.length
    if (al2 > aw2 * 1.3) out.push({ tone: "warn", title: "Gestion des perdants", text: `Tu gardes tes trades perdants ${nf(al2 / aw2, 1)} fois plus longtemps que tes gagnants (${nf(al2, 0)} min contre ${nf(aw2, 0)} min).` })
    else if (aw2 > al2 * 1.3) out.push({ tone: "up", title: "Gestion des trades", text: `Tu coupes vite tes pertes : tes gagnants durent ${nf(aw2 / al2, 1)} fois plus longtemps que tes perdants.` })
  }
  return out
}

// ─── Backtests ───────────────────────────────────────────────────────────────
export type BtTrade = { symbol: string; side: string; openTime: string | Date; closeTime?: string | Date | null; profit: number; r: number | null }

/** Lignes d'un backtest au format des trades réels (date, session, R) pour réutiliser les mêmes analyses. */
export function btRows(trades: BtTrade[], tz = "Europe/Paris") {
  return [...trades].sort((a, b) => ms(a.openTime) - ms(b.openTime)).map((t) => {
    const at = t.closeTime ?? t.openTime
    const p = localParts(at, tz), o = localParts(t.openTime, tz)
    const dur = t.closeTime ? (ms(t.closeTime) - ms(t.openTime)) / 60000 : NaN
    return {
      net: round2(t.profit), r: t.r, win: t.profit > 0 || (t.r ?? 0) > 0, date: p.date, week: mondayOf(p.date), month: p.date.slice(0, 7), year: p.date.slice(0, 4),
      weekday: o.weekday, hour: o.hour, session: sessionOf(t.openTime), killzone: killzoneOf(t.openTime), symbol: t.symbol, side: t.side,
      durationMin: Number.isFinite(dur) && dur >= 0 ? dur : null,
    }
  })
}

/** Statistiques d'un backtest, avec ses découpages (année, mois, session, killzone, jour, sens, actif). */
export function backtestReport(trades: BtTrade[]) {
  const rows = btRows(trades)
  return {
    stats: summarize(rows),
    curve: equity(rows),
    byYear: groupBy(rows, (x) => x.year).sort((a, b) => a.key.localeCompare(b.key)),
    byMonth: groupBy(rows, (x) => x.month).sort((a, b) => a.key.localeCompare(b.key)),
    bySession: groupBy(rows, (x) => x.session, SESSIONS),
    byKillzone: groupBy(rows, (x) => x.killzone ?? "Hors killzone", [...KILLZONES, "Hors killzone"]),
    byWeekday: groupBy(rows, (x) => WEEKDAYS[x.weekday], WEEKDAYS),
    bySide: groupBy(rows, (x) => (/short|sell|vente/i.test(x.side) ? "Ventes" : "Achats"), ["Achats", "Ventes"]),
    bySymbol: groupBy(rows, (x) => x.symbol),
    byHour: groupBy(rows, (x) => hourLabel(x.hour), HOURS),
    byMarket: groupBy(rows, (x) => marketOf(x.symbol), MARKETS),
    byDuration: groupBy(rows, (x) => durationBucket(x.durationMin), DURATIONS),
    slots: bestSlots(rows),
    histogram: rHistogram(rows.map((x) => x.r).filter((x): x is number => x != null)),
  }
}


const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")} h`)
const hourLabel = (h: number) => `${String(h).padStart(2, "0")} h`
export const MARKETS = ["Forex", "Or et métaux", "Indices", "Crypto", "Autre"]

/** Type de marché d'un symbole (Forex, métaux, indices, crypto). */
export function marketOf(symbol: string) {
  const s = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "")
  if (/^(XAU|XAG|XPT|XPD|GOLD|SILVER)/.test(s)) return "Or et métaux"
  if (/^(BTC|ETH|SOL|XRP|LTC|ADA|DOGE)/.test(s)) return "Crypto"
  if (/(NAS|NDX|US100|USTEC|US30|DJ|DOW|US500|SPX|SP500|GER|DE40|DE30|DAX|UK100|FTSE|JP225|NIK|FRA40|CAC|HK50|AUS200|ES|NQ|YM|RTY)/.test(s) && !/^[A-Z]{6}$/.test(s)) return "Indices"
  if (/^[A-Z]{6}$/.test(s)) return "Forex"
  return "Autre"
}

type SlotRow = { net: number; r: number | null; win: boolean; hour: number; weekday: number; session: string; killzone: string | null; symbol: string; side: string; durationMin: number | null }
const sideLabel = (side: string) => (/short|sell|vente/i.test(side) ? "Ventes" : "Achats")

/** Les dimensions testées pour trouver les meilleurs créneaux, avec la valeur de chaque trade. */
export const SLOT_DIMS: { dim: string; of: (x: SlotRow) => string | null }[] = [
  { dim: "Heure d'ouverture (Paris)", of: (x) => hourLabel(x.hour) },
  { dim: "Session", of: (x) => x.session },
  { dim: "Killzone", of: (x) => x.killzone },
  { dim: "Jour", of: (x) => WEEKDAYS[x.weekday] },
  { dim: "Actif", of: (x) => x.symbol },
  { dim: "Type de marché", of: (x) => marketOf(x.symbol) },
  { dim: "Sens", of: (x) => sideLabel(x.side) },
  { dim: "Durée du trade", of: (x) => durationBucket(x.durationMin) },
  { dim: "Session et actif", of: (x) => `${x.session} · ${x.symbol}` },
  { dim: "Jour et session", of: (x) => `${WEEKDAYS[x.weekday]} · ${x.session}` },
]

export type Slot = Summary & { dim: string; key: string; value: number }

/** Classe tous les créneaux (heure, session, jour, actif, croisements…) par R moyen par trade, en ignorant ceux qui ont trop peu de trades. */
export function bestSlots(rows: SlotRow[], minN = 30) {
  const all: Slot[] = []
  for (const d of SLOT_DIMS) {
    for (const g of groupBy(rows, d.of)) {
      if (g.n < minN) continue
      const value = g.useR && g.avgR != null ? g.avgR : g.expectancy
      all.push({ ...g, dim: d.dim, value })
    }
  }
  const sorted = [...all].sort((a, b) => b.value - a.value)
  return { minN, best: sorted.filter((x) => x.value > 0).slice(0, 8), worst: sorted.filter((x) => x.value < 0).reverse().slice(0, 5), tested: all.length }
}

/** Les mêmes créneaux, mesurés sur tes trades réels (pour voir si tu trades là où le backtest est fort). */
export function slotStats(rows: SlotRow[], slot: { dim: string; key: string }) {
  const d = SLOT_DIMS.find((x) => x.dim === slot.dim)
  return d ? summarize(rows.filter((x) => d.of(x) === slot.key)) : null
}

// ─── Couverture d'un jeu de backtests ───────────────────────────────────────
export const COVERAGE_TARGETS = { perMarket: 100, yearsPerMarket: 3, perWeekday: 20, perSession: 30, minSideShare: 0.3 }

export type CoverageCheck = { label: string; have: string; need: string; done: boolean; detail?: string }

/**
 * Ce que couvrent les backtests : jours, mois, années, marchés, sessions, jours de semaine, sens, et ce qu'il manque pour un jeu « complet ».
 * `wanted` : les marchés qu'on veut avoir testés. Les critères sont des repères, pas une garantie statistique.
 */
export function coverage(trades: BtTrade[], wanted: string[] = []) {
  const rows = btRows(trades)
  const nowYear = new Date().getFullYear()
  const markets = new Map<string, typeof rows>()
  for (const x of rows) markets.set(x.symbol, [...(markets.get(x.symbol) ?? []), x])
  const list = [...markets.entries()].map(([symbol, rs]) => {
    const dates = rs.map((x) => x.date).sort()
    return {
      symbol, n: rs.length, days: new Set(dates).size, first: dates[0], last: dates[dates.length - 1],
      years: [...new Set(rs.map((x) => x.year))].sort(), months: new Set(rs.map((x) => x.month)).size,
      sessions: new Set(rs.map((x) => x.session)).size, stats: summarize(rs),
    }
  }).sort((a, b) => b.n - a.n)
  const cells = new Map<string, number>()
  for (const x of rows) { const k = `${x.symbol}|${x.month}`; cells.set(k, (cells.get(k) ?? 0) + 1) }
  const monthCount = (symbol: string | null, month: string) => (symbol ? cells.get(`${symbol}|${month}`) ?? 0 : [...markets.keys()].reduce((a, m) => a + (cells.get(`${m}|${month}`) ?? 0), 0))
  const years = rows.map((x) => +x.year)
  const y0 = years.length ? Math.min(...years) : nowYear, y1 = Math.max(nowYear, ...(years.length ? years : [nowYear]))
  const yearList = Array.from({ length: y1 - y0 + 1 }, (_, i) => String(y0 + i))
  const T = COVERAGE_TARGETS
  const monthOfYear = Array.from({ length: 12 }, (_, m) => rows.filter((x) => +x.month.slice(5, 7) === m + 1).length)
  const weekdays = WEEKDAYS.slice(0, 5).map((k, i) => ({ key: k, n: rows.filter((x) => x.weekday === i).length }))
  const sessions = (["Asie", "Londres", "New York"] as const).map((k) => ({ key: k, n: rows.filter((x) => x.session === k).length }))
  const buys = rows.filter((x) => !/short|sell|vente/i.test(x.side)).length
  const checks: CoverageCheck[] = []
  for (const w of wanted) {
    const m = list.find((x) => x.symbol === w)
    checks.push({ label: `${w} testé`, have: `${m?.n ?? 0} trades`, need: `${T.perMarket} trades`, done: (m?.n ?? 0) >= T.perMarket })
  }
  for (const m of list) {
    if (wanted.includes(m.symbol)) continue
    checks.push({ label: `${m.symbol} testé`, have: `${m.n} trades`, need: `${T.perMarket} trades`, done: m.n >= T.perMarket })
  }
  for (const m of list) checks.push({ label: `${m.symbol} sur plusieurs années`, have: `${m.years.length} année${m.years.length > 1 ? "s" : ""} (${m.years.join(", ")})`, need: `${T.yearsPerMarket} années différentes (régimes de marché variés)`, done: m.years.length >= T.yearsPerMarket })
  const missingMonths = monthOfYear.map((n, i) => (n ? null : MONTHS[i])).filter(Boolean) as string[]
  checks.push({ label: "Les 12 mois de l'année", have: `${12 - missingMonths.length} sur 12`, need: "12 sur 12 (saisonnalité)", done: !missingMonths.length, detail: missingMonths.length ? `Jamais testés : ${missingMonths.join(", ")}` : undefined })
  const thinDays = weekdays.filter((d) => d.n < T.perWeekday)
  checks.push({ label: "Les 5 jours de la semaine", have: weekdays.map((d) => `${d.key.slice(0, 3)}. ${d.n}`).join(" · "), need: `${T.perWeekday} trades par jour`, done: !thinDays.length, detail: thinDays.length ? `Trop peu : ${thinDays.map((d) => d.key.toLowerCase()).join(", ")}` : undefined })
  const thinSessions = sessions.filter((d) => d.n < T.perSession)
  checks.push({ label: "Les 3 sessions", have: sessions.map((d) => `${d.key} ${d.n}`).join(" · "), need: `${T.perSession} trades par session`, done: !thinSessions.length, detail: thinSessions.length ? `Trop peu : ${thinSessions.map((d) => d.key).join(", ")}` : undefined })
  const share = rows.length ? Math.min(buys, rows.length - buys) / rows.length : 0
  checks.push({ label: "Achats et ventes équilibrés", have: `${buys} achats · ${rows.length - buys} ventes`, need: `au moins ${T.minSideShare * 100} % de chaque`, done: share >= T.minSideShare })
  return {
    n: rows.length, days: new Set(rows.map((x) => x.date)).size, first: rows.map((x) => x.date).sort()[0] ?? null, last: rows.map((x) => x.date).sort().slice(-1)[0] ?? null,
    markets: list, years: yearList, monthCount, monthOfYear, checks, score: checks.length ? checks.filter((c) => c.done).length / checks.length : 0,
  }
}

export type Verdict = "conforme" | "en retrait" | "décroche" | "au-dessus" | "échantillon faible"

/**
 * Compare le réel au backtest, en R par trade : écart, intervalle de confiance à 95 % de la moyenne réelle
 * (écart type du réel, ou du backtest si le réel a moins de 2 trades), et verdict.
 */
export function compareToBacktest(btR: number[], realR: number[]) {
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const sd = (xs: number[]) => { const m = mean(xs); return xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1)) : 0 }
  const bt = mean(btR), real = mean(realR)
  const s = realR.length > 1 ? sd(realR) : sd(btR)
  const se = realR.length ? s / Math.sqrt(realR.length) : Infinity
  const lo = real - 1.96 * se, hi = real + 1.96 * se
  const diff = real - bt
  const verdict: Verdict = realR.length < 20 ? "échantillon faible" : bt < lo ? "au-dessus" : bt > hi ? "décroche" : diff < -0.05 ? "en retrait" : "conforme"
  const btWin = btR.length ? btR.filter((x) => x > 0).length / btR.length * 100 : 0, realWin = realR.length ? realR.filter((x) => x > 0).length / realR.length * 100 : 0
  return { btMean: bt, realMean: real, diff, lo, hi, nBt: btR.length, nReal: realR.length, btWin, realWin, verdict, needed: s > 0 && Math.abs(diff) > 0 ? Math.ceil((1.96 * s / Math.abs(diff)) ** 2) : null }
}

/** Courbe « attendue » : chaque trade réel rapporte l'espérance du backtest de son setup ; à comparer au R réel cumulé. */
export function expectedVsReal(rows: Row[], expBySetup: Record<string, number>) {
  let real = 0, exp = 0
  return rows.filter((x) => x.r != null && x.t.setup && expBySetup[x.t.setup] != null).map((x) => {
    real += x.r!; exp += expBySetup[x.t.setup!]
    return { date: x.date, real, expected: exp }
  })
}
