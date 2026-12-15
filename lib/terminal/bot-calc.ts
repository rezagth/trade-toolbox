/**
 * Robot de swing « retour à la moyenne » : 35 règles sur 14 marchés, reprises à l'identique du backtest Python
 * (~/Downloads/backtest-smc : research_v5, v6, v8, v9 et la décision de chaque version). Calculs purs.
 *
 * Jour Daily = de 17 h à 17 h heure de New York (16 h 45 dans le backtest), étiqueté par sa date de fin.
 * Signal calculé à la clôture du jour, entrée à cette clôture ; stop k × ATR(10) touché en journée
 * (prix du stop, ou l'ouverture en cas de gap) ; spread payé à l'achat (ou à la sortie d'une vente) ;
 * financement de nuit compté en R comme dans le backtest.
 */
import type { Bar } from "./indicators"

export type Day = { date: string; o: number; h: number; l: number; c: number }

// ─── Bougies journalières depuis des bougies horaires ───────────────────────
const nyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })

/** Date (AAAA-MM-JJ) du jour Daily d'une bougie horaire : heure de New York + 7 h, arrondie au jour. */
export function dailyLabel(t: number): string {
  const p = Object.fromEntries(nyFmt.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]))
  const base = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour)) + 7 * 3_600_000
  return new Date(base).toISOString().slice(0, 10)
}

/** Fin du jour Daily `date` : 17 h à New York ce jour-là (en millisecondes UTC). */
export function sessionEnd(date: string): number {
  for (const off of [4, 5]) {
    const t = Date.parse(`${date}T${String(17 + off).padStart(2, "0")}:00:00Z`)
    const p = Object.fromEntries(nyFmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]))
    if (Number(p.hour) === 17) return t
  }
  return Date.parse(`${date}T22:00:00Z`)
}

/** Regroupe les bougies horaires en jours Daily ; le jour en cours (non clôturé à `now`) est écarté. */
export function toDaily(bars: Bar[], now = Date.now(), minBars = 5): Day[] {
  const m = new Map<string, Day & { n: number }>()
  for (const b of [...bars].sort((a, z) => a.t - z.t)) {
    const d = dailyLabel(b.t)
    const x = m.get(d)
    if (!x) m.set(d, { date: d, o: b.o, h: b.h, l: b.l, c: b.c, n: 1 })
    else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); x.c = b.c; x.n++ }
  }
  return [...m.values()].filter((x) => x.n >= minBars && sessionEnd(x.date) <= now).map(({ n: _n, ...d }) => d)
}

// ─── Indicateurs (mêmes formules que le Python) ─────────────────────────────
export function rsiEwm(c: number[], n: number): number[] {
  let up = 0, dn = 0
  return c.map((v, i) => {
    const d = i === 0 ? 0 : v - c[i - 1]
    const a = 1 / n
    if (i === 0) { up = Math.max(d, 0); dn = Math.max(-d, 0) } else { up = a * Math.max(d, 0) + (1 - a) * up; dn = a * Math.max(-d, 0) + (1 - a) * dn }
    return dn === 0 ? 50 : 100 - 100 / (1 + up / dn)
  })
}
export function rolling(x: number[], n: number, f: (w: number[]) => number): number[] {
  return x.map((_, i) => (i + 1 < n ? NaN : f(x.slice(i + 1 - n, i + 1))))
}
const mean = (w: number[]) => w.reduce((s, v) => s + v, 0) / w.length
export const smaN = (x: number[], n: number) => rolling(x, n, mean)
export function atrN(D: Day[], n: number): number[] {
  const tr = D.map((d, i) => { const pc = i ? D[i - 1].c : D[0].c; return Math.max(d.h - d.l, Math.abs(d.h - pc), Math.abs(d.l - pc)) })
  return smaN(tr, n)
}

// ─── Exécution d'une règle (run_daily) ──────────────────────────────────────
export type Trade = { rule: string; market: string; dir: 1 | -1; entryDate: string; entry: number; stop: number; exitDate: string | null; exit: number | null; r: number; open: boolean; nights: number }
type ExitFn = (i: number, j: number, d: 1 | -1) => boolean

export function runDaily(D: Day[], sp: number, fin: number, sig: number[], exitRule: ExitFn, k: number, maxDays: number, rule: string, market: string): Trade[] {
  const atr = atrN(D, 10)
  const out: Trade[] = []
  let i = 0
  while (i < D.length) {
    const d = sig[i] as 0 | 1 | -1
    if (!d || !Number.isFinite(atr[i])) { i++; continue }
    const entry = D[i].c + (d === 1 ? sp : 0)
    const stop = entry - d * k * atr[i]
    const risk = Math.abs(entry - stop)
    const night = (fin / 360) * entry / risk
    let j = i + 1, px: number | null = null, prev = entry
    while (j < D.length) {
      const x = D[j]
      if (d === 1 && x.l <= stop) px = Math.min(x.o, stop)
      else if (d === -1 && x.h + sp >= stop) px = Math.max(x.o + sp, stop)
      if (px == null && (exitRule(i, j, d) || j - i >= maxDays)) px = x.c + (d === -1 ? sp : 0)
      if (px != null) break
      prev = x.c + (d === -1 ? sp : 0)
      j++
    }
    if (px == null) {
      // Position encore ouverte : résultat latent à la dernière clôture.
      const last = D.length - 1
      out.push({ rule, market, dir: d, entryDate: D[i].date, entry, stop, exitDate: null, exit: null, r: (d * (prev - entry)) / risk - night * (last - i), open: true, nights: last - i })
      break
    }
    out.push({ rule, market, dir: d, entryDate: D[i].date, entry, stop, exitDate: D[j].date, exit: px, r: (d * (px - entry)) / risk - night * (j - i), open: false, nights: j - i })
    i = j > i ? j + 1 : i + 1
  }
  return out
}

/** Suivi de tendance (strat_trend) : cassure du plus haut de N jours au-dessus de la MM200, stop suiveur k × ATR(20). */
export function runTrend(D: Day[], sp: number, fin: number, N: number, k: number, rule: string, market: string): Trade[] {
  const c = D.map((d) => d.c), h = D.map((d) => d.h)
  const atr = atrN(D, 20), s200 = smaN(c, 200)
  const hiN = h.map((_, i) => (i < N ? NaN : Math.max(...h.slice(i - N, i))))
  const out: Trade[] = []
  let i = 200
  while (i < D.length) {
    if (!(c[i] > hiN[i] && c[i] > s200[i])) { i++; continue }
    const entry = c[i] + sp
    let stop = entry - k * atr[i]
    const risk = entry - stop
    const night = (fin / 360) * entry / risk
    let ext = entry, j = i + 1, px: number | null = null, prev = entry
    while (j < D.length) {
      if (D[j].l <= stop) { px = Math.min(D[j].o, stop); break }
      prev = c[j]
      ext = Math.max(ext, h[j])
      stop = Math.max(stop, ext - k * atr[j])
      j++
    }
    if (px == null) {
      const last = D.length - 1
      out.push({ rule, market, dir: 1, entryDate: D[i].date, entry, stop, exitDate: null, exit: null, r: (prev - entry) / risk - night * (last - i), open: true, nights: last - i })
      break
    }
    out.push({ rule, market, dir: 1, entryDate: D[i].date, entry, stop, exitDate: D[j].date, exit: px, r: (px - entry) / risk - night * (j - i), open: false, nights: j - i })
    i = j + 1
  }
  return out
}

// ─── Les règles ─────────────────────────────────────────────────────────────
export type Rule =
  | { kind: "rsi2"; th: number; sides: "long" | "both"; k: number }
  | { kind: "ibs"; th: number; trend: boolean; k: number }
  | { kind: "tom"; before: number; after: number; k: number }
  | { kind: "trend"; N: number; k: number }
  | { kind: "double7"; n: number; k: number }
  | { kind: "down"; n: number; k: number }
  | { kind: "cumrsi"; th: number; k: number }
  | { kind: "tuesday"; k: number }
  | { kind: "nr7"; k: number; rr: number; filt: boolean }

export const RULE_NAMES: Record<Rule["kind"], string> = {
  rsi2: "RSI2", ibs: "IBS", tom: "Fin de mois", trend: "Tendance", double7: "Double 7", down: "Baisses d'affilée", cumrsi: "RSI2 cumulé", tuesday: "Mardi de rebond", nr7: "NR7",
}

/** Jours de cotation restants dans le mois après chaque jour (0 = dernier jour) et rang depuis le début du mois.
 * Pour le mois en cours, les jours à venir sont comptés au calendrier (jours de semaine), sans regarder le futur. */
export function monthPositions(D: Day[], todayIso = new Date().toISOString().slice(0, 10)) {
  const ym = (d: string) => d.slice(0, 7)
  const posStart: number[] = [], posEnd: number[] = []
  for (let i = 0; i < D.length; i++) {
    let s = 0
    for (let j = i - 1; j >= 0 && ym(D[j].date) === ym(D[i].date); j--) s++
    posStart.push(s)
    let e = 0
    for (let j = i + 1; j < D.length && ym(D[j].date) === ym(D[i].date); j++) e++
    const lastOfData = i + e === D.length - 1
    if (lastOfData && ym(D[i].date) >= ym(todayIso)) {
      // jours de semaine restants du mois après le dernier jour connu
      const last = D[D.length - 1].date
      const dt = new Date(`${last}T12:00:00Z`)
      for (dt.setUTCDate(dt.getUTCDate() + 1); dt.toISOString().slice(0, 7) === ym(last); dt.setUTCDate(dt.getUTCDate() + 1)) {
        const wd = dt.getUTCDay()
        if (wd !== 0 && wd !== 6) e++
      }
    }
    posEnd.push(e)
  }
  return { posStart, posEnd }
}

export function runRule(D: Day[], rule: Rule, sp: number, fin: number, label: string, market: string, todayIso?: string): Trade[] {
  const c = D.map((d) => d.c), h = D.map((d) => d.h), l = D.map((d) => d.l)
  const s200 = smaN(c, 200)
  switch (rule.kind) {
    case "rsi2": {
      const r2 = rsiEwm(c, 2), s5 = smaN(c, 5)
      const sig = c.map((v, i) => (rule.sides === "both" && r2[i] > 100 - rule.th && v < s200[i] ? -1 : r2[i] < rule.th && v > s200[i] ? 1 : 0))
      return runDaily(D, sp, fin, sig, (_i, j, d) => (d === 1 ? c[j] > s5[j] : c[j] < s5[j]), rule.k, 10, label, market)
    }
    case "ibs": {
      const sig = c.map((v, i) => { const rg = h[i] - l[i]; const ibs = rg > 0 ? (v - l[i]) / rg : NaN; return ibs < rule.th && (!rule.trend || v > s200[i]) ? 1 : 0 })
      return runDaily(D, sp, fin, sig, (_i, j) => c[j] > h[j - 1], rule.k, 10, label, market)
    }
    case "tom": {
      const { posStart, posEnd } = monthPositions(D, todayIso)
      const sig = posEnd.map((p) => (p === rule.before ? 1 : 0))
      return runDaily(D, sp, fin, sig, (i, j) => posStart[j] === rule.after - 1 && j > i, rule.k, 15, label, market)
    }
    case "trend":
      return runTrend(D, sp, fin, rule.N, rule.k, label, market)
    case "double7": {
      const lo = rolling(c, rule.n, (w) => Math.min(...w)), hi = rolling(c, rule.n, (w) => Math.max(...w))
      const sig = c.map((v, i) => (v <= lo[i] && v > s200[i] ? 1 : 0))
      return runDaily(D, sp, fin, sig, (_i, j) => c[j] >= hi[j], rule.k, 15, label, market)
    }
    case "down": {
      const dn = c.map((v, i) => (i > 0 && v < c[i - 1] ? 1 : 0))
      const cnt = rolling(dn, rule.n, (w) => w.reduce((s, x) => s + x, 0))
      const sig = c.map((v, i) => (cnt[i] === rule.n && v > s200[i] ? 1 : 0))
      return runDaily(D, sp, fin, sig, (_i, j) => c[j] > h[j - 1], rule.k, 10, label, market)
    }
    case "cumrsi": {
      const r2 = rsiEwm(c, 2)
      const sig = c.map((v, i) => (r2[i] + (i ? r2[i - 1] : 50) < rule.th && v > s200[i] ? 1 : 0))
      return runDaily(D, sp, fin, sig, (_i, j) => r2[j] > 65, rule.k, 10, label, market)
    }
    case "tuesday": {
      // weekday du jour Daily (date de fin) : lundi
      const sig = D.map((d, i) => (new Date(`${d.date}T12:00:00Z`).getUTCDay() === 1 && i > 0 && d.c < D[i - 1].c ? 1 : 0))
      return runDaily(D, sp, fin, sig, (i, j) => c[j] > c[i] || j - i >= 4, rule.k, 4, label, market)
    }
    case "nr7": {
      const rg = D.map((d) => d.h - d.l)
      const mn = rolling(rg, 7, (w) => Math.min(...w))
      const atr = atrN(D, 10)
      const sig = D.map((d, i) => {
        if (i === 0 || rg[i - 1] !== mn[i - 1]) return 0
        if (d.c > h[i - 1] && (!rule.filt || d.c > s200[i])) return 1
        if (d.c < l[i - 1] && (!rule.filt || d.c < s200[i])) return -1
        return 0
      })
      return runDaily(D, sp, fin, sig, (i, j, d) => d * (c[j] - c[i]) >= rule.rr * rule.k * atr[i], rule.k, 20, label, market)
    }
  }
}

// ─── Les 35 règles retenues (decision.json des versions v5, v6, v8, v9) ────
export type Market = { key: string; name: string; yahoo: string; sp: number; fin: number; approx?: string }
export const MARKETS: Market[] = [
  { key: "XAUUSD", name: "Or", yahoo: "GC=F", sp: 0.30, fin: 0.05, approx: "contrat à terme (le backtest utilisait le comptant)" },
  { key: "NSXUSD", name: "Nasdaq 100", yahoo: "NQ=F", sp: 1.5, fin: 0.05 },
  { key: "SPXUSD", name: "S&P 500", yahoo: "ES=F", sp: 0.5, fin: 0.05 },
  { key: "GBPUSD", name: "GBPUSD", yahoo: "GBPUSD=X", sp: 0.00015, fin: 0.02 },
  { key: "EURUSD", name: "EURUSD", yahoo: "EURUSD=X", sp: 0.0001, fin: 0.02 },
  { key: "UKXGBP", name: "FTSE 100", yahoo: "^FTSE", sp: 1.0, fin: 0.05, approx: "séance au comptant de Londres (le backtest utilisait un CFD 24 h)" },
  { key: "JPXJPY", name: "Nikkei 225", yahoo: "NIY=F", sp: 8.0, fin: 0.05 },
  { key: "XAGUSD", name: "Argent", yahoo: "SI=F", sp: 0.025, fin: 0.05, approx: "contrat à terme" },
  { key: "BCOUSD", name: "Brent", yahoo: "BZ=F", sp: 0.03, fin: 0.05 },
  { key: "USDJPY", name: "USDJPY", yahoo: "USDJPY=X", sp: 0.012, fin: 0.02 },
  { key: "EURJPY", name: "EURJPY", yahoo: "EURJPY=X", sp: 0.018, fin: 0.02 },
  { key: "GBPJPY", name: "GBPJPY", yahoo: "GBPJPY=X", sp: 0.025, fin: 0.02 },
  { key: "CHFJPY", name: "CHFJPY", yahoo: "CHFJPY=X", sp: 0.025, fin: 0.02 },
  { key: "EURGBP", name: "EURGBP", yahoo: "EURGBP=X", sp: 0.00012, fin: 0.02 },
]

/**
 * `exp` et `trades` : repères du backtest février 2019 → novembre 2026 (R moyen par trade, nombre de trades), RECALCULÉS le
 * 15/12/2026 avec des journées coupées à 17 h à New York toute l'année, comme le robot en direct. Les anciens repères
 * coupaient l'été à 15 h 45 (heure des fichiers HistData mal lue) : 3 087 trades à +0,094 R, contre 3 058 à +0,085 R ici.
 * Les règles elles-mêmes ne changent pas. Détail : backtest-smc/results/VERIF_HEURE_ROBOT.md.
 */
export const BOT_RULES: { market: string; rule: Rule; exp: number; trades: number }[] = [
  { market: "XAUUSD", rule: { kind: "rsi2", th: 20, sides: "long", k: 2 }, exp: 0.069, trades: 117 },
  { market: "XAUUSD", rule: { kind: "tom", before: 3, after: 3, k: 2 }, exp: 0.088, trades: 94 },
  { market: "XAUUSD", rule: { kind: "nr7", k: 2, rr: 5, filt: true }, exp: 0.159, trades: 67 },
  { market: "NSXUSD", rule: { kind: "rsi2", th: 20, sides: "long", k: 3 }, exp: 0.091, trades: 133 },
  { market: "NSXUSD", rule: { kind: "ibs", th: 0.1, trend: false, k: 2 }, exp: 0.133, trades: 145 },
  { market: "NSXUSD", rule: { kind: "tom", before: 3, after: 5, k: 2 }, exp: 0.056, trades: 94 },
  { market: "NSXUSD", rule: { kind: "trend", N: 20, k: 3 }, exp: 0.293, trades: 37 },
  { market: "NSXUSD", rule: { kind: "double7", n: 7, k: 2 }, exp: 0.093, trades: 104 },
  { market: "NSXUSD", rule: { kind: "cumrsi", th: 20, k: 2 }, exp: 0.007, trades: 45 },
  { market: "NSXUSD", rule: { kind: "tuesday", k: 2 }, exp: 0.075, trades: 146 },
  { market: "SPXUSD", rule: { kind: "rsi2", th: 5, sides: "long", k: 2 }, exp: 0.229, trades: 36 },
  { market: "SPXUSD", rule: { kind: "ibs", th: 0.2, trend: false, k: 2 }, exp: 0.071, trades: 234 },
  { market: "SPXUSD", rule: { kind: "double7", n: 10, k: 3 }, exp: 0.113, trades: 66 },
  { market: "SPXUSD", rule: { kind: "down", n: 3, k: 2 }, exp: 0.034, trades: 74 },
  { market: "SPXUSD", rule: { kind: "cumrsi", th: 20, k: 2 }, exp: 0.191, trades: 38 },
  { market: "GBPUSD", rule: { kind: "rsi2", th: 5, sides: "both", k: 2 }, exp: 0.058, trades: 48 },
  { market: "EURUSD", rule: { kind: "down", n: 3, k: 3 }, exp: 0.043, trades: 43 },
  { market: "UKXGBP", rule: { kind: "rsi2", th: 5, sides: "both", k: 3 }, exp: -0.026, trades: 42 },
  { market: "JPXJPY", rule: { kind: "down", n: 4, k: 2 }, exp: 0.178, trades: 32 },
  { market: "JPXJPY", rule: { kind: "cumrsi", th: 20, k: 2 }, exp: 0.121, trades: 42 },
  { market: "JPXJPY", rule: { kind: "tuesday", k: 2 }, exp: 0.043, trades: 165 },
  { market: "XAGUSD", rule: { kind: "ibs", th: 0.3, trend: true, k: 2 }, exp: 0.065, trades: 183 },
  { market: "BCOUSD", rule: { kind: "rsi2", th: 5, sides: "both", k: 2 }, exp: 0.208, trades: 47 },
  { market: "BCOUSD", rule: { kind: "ibs", th: 0.1, trend: false, k: 2 }, exp: 0.058, trades: 155 },
  { market: "USDJPY", rule: { kind: "down", n: 2, k: 3 }, exp: 0.003, trades: 110 },
  { market: "USDJPY", rule: { kind: "tuesday", k: 2 }, exp: 0.031, trades: 155 },
  { market: "EURJPY", rule: { kind: "rsi2", th: 10, sides: "long", k: 3 }, exp: 0.106, trades: 55 },
  { market: "EURJPY", rule: { kind: "cumrsi", th: 35, k: 2 }, exp: 0.176, trades: 60 },
  { market: "GBPJPY", rule: { kind: "tuesday", k: 3 }, exp: 0.044, trades: 167 },
  { market: "CHFJPY", rule: { kind: "rsi2", th: 10, sides: "long", k: 2 }, exp: 0.138, trades: 70 },
  { market: "CHFJPY", rule: { kind: "trend", N: 20, k: 3 }, exp: 0.142, trades: 33 },
  { market: "CHFJPY", rule: { kind: "double7", n: 10, k: 2 }, exp: 0.174, trades: 64 },
  { market: "CHFJPY", rule: { kind: "down", n: 3, k: 2 }, exp: 0.108, trades: 81 },
  { market: "CHFJPY", rule: { kind: "cumrsi", th: 20, k: 2 }, exp: 0.07, trades: 41 },
  { market: "EURGBP", rule: { kind: "down", n: 3, k: 2 }, exp: 0.109, trades: 35 },
]

export function ruleLabel(r: Rule): string {
  switch (r.kind) {
    case "rsi2": return `RSI2 < ${r.th}${r.sides === "both" ? " (achat et vente)" : ""}, stop ${r.k} ATR`
    case "ibs": return `IBS < ${r.th}${r.trend ? " au-dessus de la MM200" : ""}, stop ${r.k} ATR`
    case "tom": return `Fin de mois J-${r.before + 1} → J+${r.after}, stop ${r.k} ATR`
    case "trend": return `Tendance, cassure ${r.N} jours, stop suiveur ${r.k} ATR`
    case "double7": return `Double 7, plus bas ${r.n} jours, stop ${r.k} ATR`
    case "down": return `${r.n} baisses d'affilée, stop ${r.k} ATR`
    case "cumrsi": return `RSI2 cumulé < ${r.th}, stop ${r.k} ATR`
    case "tuesday": return `Mardi de rebond, stop ${r.k} ATR`
    case "nr7": return `NR7, objectif ${r.rr} R${r.filt ? ", MM200" : ""}, stop ${r.k} ATR`
  }
}

// ─── Portefeuille : pause du mois à −3 % ────────────────────────────────────
/** Applique la règle du backtest : plus de nouvelle entrée dans un mois où les trades clôturés font −3 R (à 1 % par trade : −3 %). */
export function applyMonthStop<X extends Trade>(trades: X[], lim = 3): (X & { skipped: boolean })[] {
  const sorted = [...trades].sort((a, b) => a.entryDate.localeCompare(b.entryDate))
  const taken: X[] = []
  return sorted.map((t) => {
    const m = t.entryDate.slice(0, 7)
    const real = taken.filter((x) => !x.open && x.exitDate! <= t.entryDate && x.exitDate!.slice(0, 7) === m).reduce((s, x) => s + x.r, 0)
    const skipped = real <= -lim
    if (!skipped) taken.push(t)
    return { ...t, skipped }
  })
}

/**
 * Les 13 règles forex et les 22 autres (indices, or, argent, Brent), suivies à part : recalculées sur 2010-2018, années
 * jamais vues par leur sélection, les règles forex perdaient (−0,04 R/trade) et les autres gagnaient (+0,05 R/trade)
 * (recherche v12, backtest-smc/results/v12/conclusions.txt). Le test dira si le forex mérite sa place.
 */
export const FX_MARKETS = new Set(["GBPUSD", "EURUSD", "USDJPY", "EURJPY", "GBPJPY", "CHFJPY", "EURGBP"])
export const GROUP_REF = {
  forex: { label: "Forex (13 règles)", unseen: -0.036, recent: 0.077 },
  autres: { label: "Indices, or, argent, Brent (22 règles)", unseen: 0.053, recent: 0.088 },
} as const

export function byGroup(trades: Trade[]) {
  return {
    forex: summary(trades.filter((t) => FX_MARKETS.has(t.market))),
    autres: summary(trades.filter((t) => !FX_MARKETS.has(t.market))),
  }
}

export function summary(trades: Trade[]) {
  const done = trades.filter((t) => !t.open)
  const months = new Map<string, number>()
  for (const t of done) months.set(t.exitDate!.slice(0, 7), (months.get(t.exitDate!.slice(0, 7)) ?? 0) + t.r)
  const m = [...months.values()]
  return {
    trades: done.length,
    hit: done.length ? done.filter((t) => t.r > 0).length / done.length : null,
    exp: done.length ? done.reduce((s, t) => s + t.r, 0) / done.length : null,
    total: done.reduce((s, t) => s + t.r, 0),
    months: m.length,
    perMonth: m.length ? m.reduce((s, v) => s + v, 0) / m.length : null,
    positiveMonths: m.length ? m.filter((v) => v > 0).length / m.length : null,
  }
}
