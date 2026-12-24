/**
 * Journal de trading : import (collage The5ers / MT5, CSV), statistiques de performance, progression prop firm,
 * et détection des comportements à risque (tilt). Fonctions pures, partagées client et serveur.
 */

export type Side = "long" | "short"

export type TradeLike = {
  id?: string
  ticket?: string | null
  symbol: string
  side: Side
  volume: number
  openPrice: number
  closePrice: number | null
  openTime: string | Date
  closeTime: string | Date | null
  stopLoss?: number | null
  takeProfit?: number | null
  commission: number
  swap: number
  profit: number
  setup?: string | null
  emotionBefore?: string | null
  planFollowed?: boolean | null
  mistakes?: string[] | null
  style?: string | null
}

export type AccountLike = {
  size: number
  maxLossPct: number
  dailyLossPct?: number | null
  riskMaxPct: number
  maxTradesPerDay: number
  slRequired: boolean
  stageIndex: number
  stages: { name: string; size: number; target: number }[]
  stageFrom?: string | null
}

export const EMOTIONS = ["Calme", "Confiant", "Concentré", "Impatient", "Anxieux", "FOMO", "Frustré", "Revanche", "Euphorique", "Fatigué"] as const
export const NEGATIVE_EMOTIONS = new Set(["Impatient", "Anxieux", "FOMO", "Frustré", "Revanche", "Euphorique", "Fatigué"])

export const MISTAKES: Record<string, string> = {
  no_sl: "Pas de stop loss",
  sl_moved: "Stop loss déplacé",
  oversize: "Taille trop grosse",
  fomo: "Entrée par FOMO",
  revenge: "Trade de revanche",
  early_exit: "Sortie trop tôt",
  late_entry: "Entrée en retard",
  off_plan: "Hors plan",
  news: "Trade pendant une news",
  overtrading: "Surtrading",
}

export const PROGRAMS: Record<string, { label: string; firm: string; stages: [string, number, number][]; maxLossPct: number; dailyLossPct: number | null; slRequired: boolean; riskMaxPct: number }> = {
  BOOTCAMP: { label: "The5ers Bootcamp", firm: "The5ers", stages: [["1re évaluation", 5000, 6], ["2e évaluation", 10000, 6], ["3e évaluation", 15000, 6], ["Compte financé", 20000, 0]], maxLossPct: 5, dailyLossPct: null, slRequired: true, riskMaxPct: 2 },
  HIGHSTAKES: { label: "The5ers High Stakes", firm: "The5ers", stages: [["Étape 1", 0, 8], ["Étape 2", 0, 5], ["Compte financé", 0, 0]], maxLossPct: 10, dailyLossPct: 5, slRequired: false, riskMaxPct: 1 },
  FTMO: { label: "Challenge FTMO", firm: "FTMO", stages: [["Challenge", 0, 10], ["Vérification", 0, 5], ["Compte FTMO", 0, 0]], maxLossPct: 10, dailyLossPct: 5, slRequired: false, riskMaxPct: 1 },
  AUTRE: { label: "Autre prop firm", firm: "", stages: [["Étape 1", 0, 8], ["Étape 2", 0, 5], ["Compte financé", 0, 0]], maxLossPct: 10, dailyLossPct: 5, slRequired: false, riskMaxPct: 1 },
  PERSONAL: { label: "Compte personnel", firm: "", stages: [["Compte", 0, 0]], maxLossPct: 20, dailyLossPct: null, slRequired: false, riskMaxPct: 1 },
}

const ms = (d: string | Date | null | undefined) => (d == null ? NaN : d instanceof Date ? d.getTime() : Date.parse(d))
export const netOf = (t: Pick<TradeLike, "profit" | "commission" | "swap">) => t.profit + t.commission + t.swap
const round2 = (x: number) => Math.round(x * 100) / 100

// ─── Fuseau horaire : conversion heure de Paris ↔ UTC (heure d'été gérée par Intl) ─
export function zoneOffsetMin(utcMs: number, tz = "Europe/Paris") {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(utcMs))
  const g = (k: string) => +(parts.find((p) => p.type === k)?.value ?? 0)
  return (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - utcMs) / 60000
}

/** « 2026-11-24 14:05:00 » à l'heure de `tz` → Date UTC. */
export function localToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz = "Europe/Paris") {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s)
  const off1 = zoneOffsetMin(guess, tz)
  const off2 = zoneOffsetMin(guess - off1 * 60000, tz)
  return new Date(guess - off2 * 60000)
}

/** Heure et jour locaux d'un instant (statistiques par heure de Paris). */
export function localParts(t: string | Date, tz = "Europe/Paris") {
  const u = ms(t)
  const local = new Date(u + zoneOffsetMin(u, tz) * 60000)
  return { date: local.toISOString().slice(0, 10), hour: local.getUTCHours(), weekday: (local.getUTCDay() + 6) % 7 }
}

// ─── Import ──────────────────────────────────────────────────────────────────
const clean = (s: string) => String(s ?? "").replace(/ /g, " ").trim()
export const money = (raw: string) => {
  let s = clean(raw).replace(/[−–—]/g, "-").replace(/[$€£\s]/g, "").replace(/^\+/, "")
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "")
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".")
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN
}
const PDATE = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/

/** Date « jj.mm.aa HH:MM », « aaaa.mm.jj HH:MM:SS » ou ISO, lue à l'heure de `tz`. */
export function parseDate(raw: string, tz = "Europe/Paris"): Date | null {
  const m = clean(raw).match(PDATE)
  if (!m) return null
  let [y, mo, d] = [m[3], m[2], m[1]]
  if (m[1].length === 4) [y, mo, d] = [m[1], m[2], m[3]]
  const year = y.length === 2 ? 2000 + +y : +y
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null
  return localToUtc(year, +mo, +d, +m[4], +m[5], +(m[6] ?? 0), tz)
}

const SIDE: Record<string, Side> = { buy: "long", sell: "short", achat: "long", vente: "short", long: "long", short: "short" }

export type ParsedTrade = Omit<TradeLike, "openTime" | "closeTime"> & { ticket: string; openTime: Date; closeTime: Date }

/**
 * Collage du tableau d'historique The5ers (ou MT5) : ticket, symbole, sens, ouverture, fermeture,
 * prix d'ouverture, prix de fermeture, volume, commission, swap, profit net. Le profit stocké est brut (net − frais).
 */
export function parsePaste(text: string, tz = "Europe/Paris"): { trades: ParsedTrade[]; expected: number | null } {
  const tok = String(text || "").split(/\r?\n/).flatMap((l) => l.split("\t")).map(clean).filter(Boolean)
  const trades: ParsedTrade[] = []
  const seen = new Set<string>()
  let expected: number | null = null
  for (const t of tok) { const m = t.match(/^trades\s*:\s*(\d+)$/i); if (m) expected = +m[1] }
  for (let i = 0; i + 10 < tok.length; i++) {
    if (!/^\d{5,}$/.test(tok[i]) || !SIDE[(tok[i + 2] || "").toLowerCase()]) continue
    const ot = parseDate(tok[i + 3], tz), ct = parseDate(tok[i + 4], tz)
    if (!ot || !ct) continue
    const v = tok.slice(i + 5, i + 11).map(money)
    if (v.some((x) => Number.isNaN(x))) continue
    const [op, cp, vol, com, sw, net] = v
    if (seen.has(tok[i])) continue
    seen.add(tok[i])
    trades.push({ ticket: tok[i], symbol: tok[i + 1].toUpperCase(), side: SIDE[tok[i + 2].toLowerCase()], volume: vol, openPrice: op, closePrice: cp, openTime: ot, closeTime: ct, commission: com, swap: sw, profit: round2(net - com - sw) })
    i += 10
  }
  return { trades, expected }
}

const HEADERS: Record<string, string[]> = {
  ticket: ["ticket", "position", "id", "order", "deal"],
  symbol: ["symbol", "symbole", "instrument", "item"],
  side: ["type", "side", "sens", "direction"],
  volume: ["volume", "lots", "size", "quantity", "qty", "taille"],
  openTime: ["open time", "opentime", "open date", "time", "entry time", "ouverture", "date d'ouverture"],
  openPrice: ["open price", "openprice", "entry price", "price", "prix d'ouverture", "entry"],
  closeTime: ["close time", "closetime", "close date", "exit time", "fermeture", "date de fermeture"],
  closePrice: ["close price", "closeprice", "exit price", "prix de fermeture", "exit"],
  stopLoss: ["s / l", "s/l", "sl", "stop loss", "stoploss"],
  takeProfit: ["t / p", "t/p", "tp", "take profit", "takeprofit"],
  commission: ["commission", "fees", "frais", "comm"],
  swap: ["swap", "rollover"],
  profit: ["profit", "p&l", "pnl", "gain", "résultat", "net profit"],
}

/** CSV d'historique (MT4/MT5, cTrader, export maison) : colonnes reconnues par leur intitulé. */
export function parseCsv(text: string, tz = "Europe/Paris"): { trades: ParsedTrade[]; skipped: number; columns: string[] } {
  const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return { trades: [], skipped: 0, columns: [] }
  const sep = [";", "\t", ","].map((s) => [s, lines[0].split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const split = (l: string) => l.split(sep).map((c) => clean(c.replace(/^"|"$/g, "")))
  const head = split(lines[0]).map((h) => h.toLowerCase())
  const col: Record<string, number> = {}
  for (const [k, names] of Object.entries(HEADERS)) {
    const i = head.findIndex((h) => names.includes(h))
    if (i >= 0) col[k] = i
  }
  const trades: ParsedTrade[] = []
  let skipped = 0
  lines.slice(1).forEach((l, n) => {
    const c = split(l)
    const get = (k: string) => (col[k] != null ? c[col[k]] ?? "" : "")
    const side = SIDE[get("side").toLowerCase().split(" ")[0]]
    const ot = parseDate(get("openTime"), tz), ct = parseDate(get("closeTime"), tz) ?? ot
    const num = (k: string) => { const v = money(get(k)); return Number.isNaN(v) ? 0 : v }
    if (!side || !ot || !get("symbol") || Number.isNaN(money(get("openPrice")))) { skipped++; return }
    const sl = money(get("stopLoss")), tp = money(get("takeProfit"))
    trades.push({
      ticket: get("ticket") || `csv-${ot.getTime()}-${n}`, symbol: get("symbol").toUpperCase(), side, volume: num("volume"),
      openPrice: num("openPrice"), closePrice: money(get("closePrice")) || null, openTime: ot, closeTime: ct!,
      stopLoss: sl > 0 ? sl : null, takeProfit: tp > 0 ? tp : null, commission: num("commission"), swap: num("swap"), profit: num("profit"),
    })
  })
  return { trades, skipped, columns: Object.keys(col) }
}

// ─── TradeLocker : historique des trades + historique des ordres ─────────────
const csvRows = (text: string) => {
  const out: string[][] = []
  for (const line of String(text || "").split(/\r?\n/)) {
    if (!line.trim()) continue
    const cells: string[] = []
    let cur = "", q = false
    for (const ch of line) {
      if (ch === '"') q = !q
      else if (ch === "," && !q) { cells.push(cur.trim()); cur = "" }
      else cur += ch
    }
    cells.push(cur.trim())
    out.push(cells)
  }
  return out
}
const tlDate = (s: string, tz: string) => {
  const m = clean(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  return m ? localToUtc(+m[3], +m[1], +m[2], +m[4], +m[5], +(m[6] ?? 0), tz) : null
}

/**
 * Exports CSV de TradeLocker (plateforme web de The5ers) : « Trades History » (une ligne par exécution, reliées par
 * Position ID) et, en option, « Orders History » qui porte les stops. Le stop retenu est celui posé avec l'ordre
 * d'entrée (stop d'origine, celui qui définit le risque) ; s'il manque, le dernier stop de la position.
 * Les fichiers peuvent être donnés dans n'importe quel ordre : chacun est reconnu par ses colonnes.
 */
export function parseTradeLocker(files: string[], tz = "Europe/Paris"): { trades: ParsedTrade[]; withStop: number; ordersFile: boolean } {
  let fills: Record<string, string>[] = [], orders: Record<string, string>[] = []
  for (const f of files) {
    const rows = csvRows(f)
    if (rows.length < 2) continue
    const head = rows[0].map((h) => h.toLowerCase())
    const recs = rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])))
    if (head.includes("position id") && head.includes("fill price")) fills = fills.concat(recs)
    else if (head.includes("parent order") || head.includes("parent position")) orders = orders.concat(recs)
  }
  if (!fills.length) throw new Error(orders.length ? "Il manque l'historique des trades (« Trades History ») : tu n'as donné que l'historique des ordres. Ajoute les deux fichiers." : "Fichier non reconnu : il faut l'export CSV « Trades History » de TradeLocker (colonnes Position ID, Fill Price).")
  const childSl = new Map<string, number>(), childTp = new Map<string, number>(), posSl = new Map<string, number>(), posTp = new Map<string, number>()
  for (const o of orders) {
    const type = o["type"].toLowerCase()
    const price = type === "stop loss" ? money(o["stop price"]) : type === "take profit" ? money(o["limit price"]) : NaN
    if (!(price > 0)) continue
    if (type === "stop loss") { if (o["parent order"]) childSl.set(o["parent order"], price); if (o["parent position"]) posSl.set(o["parent position"], price) }
    else { if (o["parent order"]) childTp.set(o["parent order"], price); if (o["parent position"]) posTp.set(o["parent position"], price) }
  }
  const byPos = new Map<string, { f: Record<string, string>; t: Date }[]>()
  for (const f of fills) {
    const t = tlDate(f["date/time"], tz)
    if (!t || !f["position id"]) continue
    byPos.set(f["position id"], [...(byPos.get(f["position id"]) ?? []), { f, t }])
  }
  const trades: ParsedTrade[] = []
  for (const [pid, list] of byPos) {
    list.sort((a, b) => a.t.getTime() - b.t.getTime())
    if (list.length < 2) continue // position encore ouverte
    const e = list[0], x = list[list.length - 1]
    const side = SIDE[e.f["side"].toLowerCase()]
    if (!side) continue
    const sum = (k: string) => round2(list.reduce((a, r) => a + (Number.isNaN(money(r.f[k])) ? 0 : money(r.f[k])), 0))
    const sl = childSl.get(e.f["order id"]) ?? posSl.get(pid) ?? null
    const tp = childTp.get(e.f["order id"]) ?? posTp.get(pid) ?? null
    trades.push({
      ticket: pid, symbol: e.f["symbol"].toUpperCase(), side, volume: money(e.f["qty"]), openPrice: money(e.f["fill price"]), closePrice: money(x.f["fill price"]),
      openTime: e.t, closeTime: x.t, stopLoss: sl, takeProfit: tp, commission: sum("commission"), swap: sum("swap"), profit: sum("profit"),
    })
  }
  trades.sort((a, b) => a.openTime.getTime() - b.openTime.getTime())
  return { trades, withStop: trades.filter((t) => t.stopLoss).length, ordersFile: orders.length > 0 }
}

/** Compte créé sans son numéro : il en reçoit un interne, remplacé au premier rapport MT5. */
export const SANS_NUMERO = "auto-"
export const numero = (login: string) => (login.startsWith(SANS_NUMERO) ? "" : login)

// ─── Risque et multiples de R ────────────────────────────────────────────────
/**
 * Montant risqué d'après le stop loss, sans connaître la taille de contrat : le P&L brut est proportionnel
 * au mouvement de prix, donc risque = |P&L brut| × |entrée − stop| / |sortie − entrée|.
 */
export function riskAmount(t: TradeLike): number | null {
  if (!t.stopLoss || t.closePrice == null) return null
  const move = Math.abs(t.closePrice - t.openPrice)
  if (!move || !t.profit) return null
  const r = Math.abs(t.profit) * (Math.abs(t.openPrice - t.stopLoss) / move)
  return r > 0 ? r : null
}

export function rMultiple(t: TradeLike): number | null {
  const r = riskAmount(t)
  return r ? netOf(t) / r : null
}

// ─── Statistiques ────────────────────────────────────────────────────────────
/** `r` : somme des résultats en R des trades qui ont un stop (`nR` trades) ; `avgR` : moyenne en R. */
type Bucket = { key: string; n: number; wins: number; net: number; winRate: number; avg: number; r: number; nR: number; avgR: number | null }

function buckets(trades: TradeLike[], keyOf: (t: TradeLike) => string | string[] | null): Bucket[] {
  const m = new Map<string, { n: number; wins: number; net: number; r: number; nR: number }>()
  for (const t of trades) {
    const k = keyOf(t)
    const rr = rMultiple(t)
    for (const key of Array.isArray(k) ? k : k ? [k] : []) {
      const b = m.get(key) ?? { n: 0, wins: 0, net: 0, r: 0, nR: 0 }
      b.n++; b.net += netOf(t); if (netOf(t) > 0) b.wins++
      if (rr != null && Number.isFinite(rr)) { b.r += rr; b.nR++ }
      m.set(key, b)
    }
  }
  return [...m.entries()].map(([key, b]) => ({ key, ...b, net: round2(b.net), r: round2(b.r), winRate: b.n ? (b.wins / b.n) * 100 : 0, avg: b.n ? round2(b.net / b.n) : 0, avgR: b.nR ? b.r / b.nR : null })).sort((a, b) => b.net - a.net)
}

/** Rang de chaque trade dans sa journée (heure de Paris) et trade qui suit une perte : clé = identité de l'objet. */
function sequenceKeys(trades: TradeLike[], tz: string) {
  const rank = new Map<TradeLike, string>(), after = new Map<TradeLike, string>()
  const byOpen = [...trades].sort((a, b) => ms(a.openTime) - ms(b.openTime))
  const perDay = new Map<string, number>()
  let prev: TradeLike | null = null
  for (const t of byOpen) {
    const d = localParts(t.openTime, tz).date
    const n = (perDay.get(d) ?? 0) + 1
    perDay.set(d, n)
    rank.set(t, n >= 3 ? "3e trade et plus" : n === 2 ? "2e trade du jour" : "1er trade du jour")
    if (prev) after.set(t, netOf(prev) < 0 ? "Après une perte" : "Après un gain")
    prev = t
  }
  return { rank, after }
}

export function computeStats(input: TradeLike[], startBalance = 0, tz = "Europe/Paris") {
  const trades = [...input].filter((t) => t.closeTime).sort((a, b) => ms(a.closeTime) - ms(b.closeTime))
  const nets = trades.map(netOf)
  const seq = sequenceKeys(trades, tz)
  const wins = nets.filter((x) => x > 0), losses = nets.filter((x) => x < 0)
  const grossWin = wins.reduce((a, b) => a + b, 0), grossLoss = -losses.reduce((a, b) => a + b, 0)
  const total = nets.reduce((a, b) => a + b, 0)
  let peak = startBalance, eq = startBalance, maxDD = 0, maxDDPct = 0
  const curve: { t: number; equity: number }[] = []
  for (let i = 0; i < trades.length; i++) {
    eq += nets[i]
    peak = Math.max(peak, eq)
    if (peak - eq > maxDD) { maxDD = peak - eq; maxDDPct = peak ? (maxDD / peak) * 100 : 0 }
    curve.push({ t: ms(trades[i].closeTime), equity: round2(eq) })
  }
  let bestStreak = 0, worstStreak = 0, cur = 0
  for (const x of nets) {
    cur = x > 0 ? (cur > 0 ? cur + 1 : 1) : x < 0 ? (cur < 0 ? cur - 1 : -1) : 0
    bestStreak = Math.max(bestStreak, cur); worstStreak = Math.min(worstStreak, cur)
  }
  const rs = trades.map(rMultiple).filter((x): x is number => x != null)
  const durations = trades.map((t) => ms(t.closeTime) - ms(t.openTime)).filter((x) => x >= 0)
  const days = buckets(trades, (t) => localParts(t.closeTime!, tz).date).sort((a, b) => a.key.localeCompare(b.key))
  const disciplined = trades.filter((t) => t.stopLoss && t.planFollowed !== false && !(t.mistakes?.length))
  const WD = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
  return {
    count: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    net: round2(total),
    fees: round2(trades.reduce((a, t) => a + t.commission + t.swap, 0)),
    profitFactor: grossLoss ? grossWin / grossLoss : wins.length ? Infinity : 0,
    expectancy: trades.length ? total / trades.length : 0,
    avgWin: wins.length ? grossWin / wins.length : 0,
    avgLoss: losses.length ? -grossLoss / losses.length : 0,
    payoff: losses.length && wins.length ? grossWin / wins.length / (grossLoss / losses.length) : null,
    best: nets.length ? Math.max(...nets) : 0,
    worst: nets.length ? Math.min(...nets) : 0,
    avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
    totalR: rs.length ? rs.reduce((a, b) => a + b, 0) : null,
    withSl: trades.filter((t) => t.stopLoss).length,
    discipline: trades.length ? (disciplined.length / trades.length) * 100 : 0,
    maxDD: round2(maxDD),
    maxDDPct,
    bestStreak,
    worstStreak: -worstStreak,
    currentStreak: cur,
    avgDurationMin: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length / 60000 : 0,
    curve,
    days,
    bestDay: days.length ? days.reduce((a, b) => (b.net > a.net ? b : a)) : null,
    worstDay: days.length ? days.reduce((a, b) => (b.net < a.net ? b : a)) : null,
    bySymbol: buckets(trades, (t) => t.symbol),
    bySide: buckets(trades, (t) => (t.side === "long" ? "Achats" : "Ventes")),
    bySetup: buckets(trades, (t) => t.setup || "Sans setup"),
    byEmotion: buckets(trades, (t) => t.emotionBefore || null),
    byMistake: buckets(trades, (t) => (t.mistakes?.length ? t.mistakes.map((m) => MISTAKES[m] ?? m) : null)).sort((a, b) => a.net - b.net),
    byHour: buckets(trades, (t) => String(localParts(t.openTime, tz).hour).padStart(2, "0") + " h").sort((a, b) => a.key.localeCompare(b.key)),
    byWeekday: buckets(trades, (t) => WD[localParts(t.openTime, tz).weekday]).sort((a, b) => WD.indexOf(a.key) - WD.indexOf(b.key)),
    byStyle: buckets(trades, (t) => (t.style === "swing" ? "Swing" : t.style === "day" ? "Day trading" : null)),
    byRank: buckets(trades, (t) => seq.rank.get(t) ?? null).sort((a, b) => a.key.localeCompare(b.key)),
    byAfter: buckets(trades, (t) => seq.after.get(t) ?? null),
    nR: rs.length,
  }
}

// ─── Prop firm ───────────────────────────────────────────────────────────────
export function propProgress(acc: AccountLike, trades: TradeLike[], now = Date.now(), tz = "Europe/Paris") {
  const stage = acc.stages[acc.stageIndex] ?? { name: "Compte", size: acc.size, target: 0 }
  const size = stage.size || acc.size
  const since = acc.stageFrom ? Date.parse(acc.stageFrom) : 0
  const closed = trades.filter((t) => t.closeTime && ms(t.closeTime) >= since)
  const pnl = closed.reduce((a, t) => a + netOf(t), 0)
  const balance = size + pnl
  const target = stage.target ? size * (1 + stage.target / 100) : null
  const floor = size * (1 - acc.maxLossPct / 100)
  const today = localParts(new Date(now), tz).date
  const todayTrades = closed.filter((t) => localParts(t.closeTime!, tz).date === today)
  const todayPnl = todayTrades.reduce((a, t) => a + netOf(t), 0)
  const dayStart = balance - todayPnl
  const dailyLimit = acc.dailyLossPct ? dayStart * (acc.dailyLossPct / 100) : null
  return {
    stage: { index: acc.stageIndex, name: stage.name, size, target: stage.target, count: acc.stages.length },
    balance: round2(balance),
    pnl: round2(pnl),
    target: target != null ? round2(target) : null,
    remaining: target != null ? round2(Math.max(0, target - balance)) : null,
    progressPct: target != null ? Math.max(0, Math.min(100, (pnl / (target - size)) * 100)) : null,
    floor: round2(floor),
    marginToFloor: round2(balance - floor),
    todayPnl: round2(todayPnl),
    todayTrades: todayTrades.length,
    dailyLimit: dailyLimit != null ? round2(dailyLimit) : null,
    dailyRoom: dailyLimit != null ? round2(dailyLimit + todayPnl) : null,
    passed: target != null && balance >= target,
    breached: balance <= floor || (dailyLimit != null && -todayPnl >= dailyLimit),
  }
}

// ─── Psychologie : détection du tilt ─────────────────────────────────────────
export type Flag = { kind: string; label: string; detail: string; severity: 1 | 2 | 3; tradeId?: string; date: string }

export function detectFlags(acc: AccountLike, input: TradeLike[], tz = "Europe/Paris"): Flag[] {
  const trades = [...input].sort((a, b) => ms(a.openTime) - ms(b.openTime))
  const flags: Flag[] = []
  const size = acc.stages[acc.stageIndex]?.size || acc.size
  const byDay = new Map<string, TradeLike[]>()
  for (const t of trades) {
    const d = localParts(t.openTime, tz).date
    byDay.set(d, [...(byDay.get(d) ?? []), t])
  }
  for (let i = 0; i < trades.length; i++) {
    const t = trades[i], date = localParts(t.openTime, tz).date
    // Revanche : entrée moins de 15 min après une perte, avec une taille au moins 1,5 fois plus grosse
    const prevLoss = trades.slice(0, i).reverse().find((p) => p.closeTime && ms(p.closeTime) <= ms(t.openTime))
    if (prevLoss && netOf(prevLoss) < 0 && ms(t.openTime) - ms(prevLoss.closeTime) < 15 * 60000 && t.volume >= prevLoss.volume * 1.5)
      flags.push({ kind: "revenge", label: "Trade de revanche probable", detail: `${t.symbol} ouvert ${Math.round((ms(t.openTime) - ms(prevLoss.closeTime)) / 60000)} min après une perte, taille ×${(t.volume / prevLoss.volume).toFixed(1)}`, severity: 3, tradeId: t.id, date })
    if (acc.slRequired && !t.stopLoss) flags.push({ kind: "no_sl", label: "Pas de stop loss", detail: `${t.symbol} sans stop loss alors que le programme l'exige`, severity: 2, tradeId: t.id, date })
    const risk = riskAmount(t)
    if (risk && acc.riskMaxPct && (risk / size) * 100 > acc.riskMaxPct)
      flags.push({ kind: "oversize", label: "Risque trop élevé", detail: `${t.symbol} : ${((risk / size) * 100).toFixed(2)} % du compte risqué (max ${acc.riskMaxPct} %)`, severity: 3, tradeId: t.id, date })
    if (t.emotionBefore && NEGATIVE_EMOTIONS.has(t.emotionBefore)) flags.push({ kind: "emotion", label: `Entrée en état « ${t.emotionBefore} »`, detail: `${t.symbol} pris dans un état émotionnel à risque`, severity: 1, tradeId: t.id, date })
  }
  for (const [date, list] of byDay) {
    if (list.length > acc.maxTradesPerDay) flags.push({ kind: "overtrading", label: "Surtrading", detail: `${list.length} trades pour un maximum de ${acc.maxTradesPerDay}`, severity: 2, date })
    let streak = 0, maxStreak = 0
    for (const t of list.filter((x) => x.closeTime).sort((a, b) => ms(a.closeTime) - ms(b.closeTime))) { streak = netOf(t) < 0 ? streak + 1 : 0; maxStreak = Math.max(maxStreak, streak) }
    if (maxStreak >= 3) flags.push({ kind: "loss_streak", label: "Série de pertes", detail: `${maxStreak} pertes d'affilée dans la journée : il fallait s'arrêter`, severity: 2, date })
    if (acc.dailyLossPct) {
      const limit = size * (acc.dailyLossPct / 100)
      let run = 0
      for (const t of list.sort((a, b) => ms(a.openTime) - ms(b.openTime))) {
        if (-run >= limit) { flags.push({ kind: "after_limit", label: "Trade après la perte journalière maximale", detail: `${t.symbol} ouvert alors que la limite du jour était atteinte`, severity: 3, tradeId: t.id, date }); break }
        run += netOf(t)
      }
    }
  }
  return flags.sort((a, b) => b.date.localeCompare(a.date) || b.severity - a.severity)
}

export type ReadinessInput = { sleep?: number | null; focus?: number | null; stress?: number | null; emotion?: string | null }

/**
 * État du jour (0 à 100, 100 = prêt) : comportement récent (alertes et résultat du jour) et état déclaré (sommeil,
 * concentration, stress, émotion). Donne une consigne claire : continuer, réduire la taille ou s'arrêter.
 */
export function readiness(acc: AccountLike, trades: TradeLike[], self: ReadinessInput = {}, now = Date.now(), tz = "Europe/Paris") {
  const today = localParts(new Date(now), tz).date
  const flagsToday = detectFlags(acc, trades, tz).filter((f) => f.date === today)
  const p = propProgress(acc, trades, now, tz)
  let score = 100
  const reasons: string[] = []
  for (const f of flagsToday) { score -= f.severity * 10; reasons.push(f.label) }
  const size = p.stage.size
  if (p.todayPnl < 0 && size) {
    const pct = (-p.todayPnl / size) * 100
    if (pct >= 1) { score -= Math.min(30, pct * 10); reasons.push(`Perte du jour : ${pct.toFixed(2)} % du compte`) }
  }
  const self5 = (v: number | null | undefined, label: string) => { if (v != null && v <= 2) { score -= (3 - v) * 10; reasons.push(label) } }
  self5(self.sleep, "Sommeil insuffisant")
  self5(self.focus, "Concentration faible")
  self5(self.stress, "Stress élevé")
  if (self.emotion && NEGATIVE_EMOTIONS.has(self.emotion)) { score -= 15; reasons.push(`État émotionnel : ${self.emotion}`) }
  if (p.breached) { score = 0; reasons.unshift("Limite de perte du compte atteinte") }
  score = Math.max(0, Math.min(100, Math.round(score)))
  const verdict = score >= 70 ? "Feu vert : applique ton plan" : score >= 40 ? "Prudence : réduis la taille de moitié et ne prends que les setups A+" : "Stop : plus de trade aujourd'hui"
  return { score, verdict, level: score >= 70 ? "green" : score >= 40 ? "yellow" : "red", reasons, flagsToday }
}
