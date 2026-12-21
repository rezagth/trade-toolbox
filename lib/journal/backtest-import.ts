/**
 * Import de backtests : export « Liste des trades » du testeur de stratégie TradingView (CSV, ou XLSX converti
 * en CSV côté navigateur) et CSV maison (une ligne par trade, avec une colonne R ou un résultat en $).
 * Conversion en R : colonne R du fichier, sinon résultat ÷ risque par trade donné, sinon résultat ÷ perte moyenne.
 */
import { money, parseDate } from "@/lib/terminal/journal-calc"

export type BtImported = { symbol: string; side: "long" | "short"; openTime: Date; closeTime: Date | null; openPrice: number | null; closePrice: number | null; profit: number; r: number | null; runUp: number | null; drawdown: number | null }
export type RMode = "file" | "risk" | "avgloss" | "none"
export type BtParse = { format: "tradingview" | "generic"; trades: BtImported[]; skipped: number; rMode: RMode; currency: string | null; warnings: string[] }

const clean = (s: string) => String(s ?? "").replace(/\u00a0/g, " ").trim()

function rows(text: string): string[][] {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return []
  const sep = [";", "\t", ","].map((s) => [s, lines[0].split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  return lines.map((line) => {
    const cells: string[] = []
    let cur = "", q = false
    for (const ch of line) {
      if (ch === '"') q = !q
      else if (ch === sep && !q) { cells.push(clean(cur)); cur = "" }
      else cur += ch
    }
    cells.push(clean(cur))
    return cells
  })
}

const find = (head: string[], names: (string | RegExp)[]) => head.findIndex((h) => names.some((n) => (typeof n === "string" ? h === n : n.test(h))))
const num = (s: string | undefined) => { const v = money(s ?? ""); return Number.isNaN(v) ? null : v }
const sideOf = (s: string): "long" | "short" | null => (/short|court|vente|sell/i.test(s) ? "short" : /long|achat|buy/i.test(s) ? "long" : null)

/** Date ISO, « aaaa-mm-jj hh:mm », « jj/mm/aaaa hh:mm » ou date seule. */
function dateOf(raw: string, tz: string): Date | null {
  const s = clean(raw)
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}T/.test(s) && /(Z|[+-]\d{2}:?\d{2})$/.test(s)) { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d }
  const withTime = /\d{1,2}:\d{2}/.test(s) ? s.replace("T", " ") : `${s} 00:00`
  return parseDate(withTime.replace(/\//g, "-"), tz)
}

/** Résultats en R : depuis le fichier, depuis un risque fixe, ou en prenant la perte moyenne comme 1 R. */
export function applyR(trades: BtImported[], mode: RMode, riskAmount?: number | null): { trades: BtImported[]; rMode: RMode } {
  if (mode === "file" && trades.some((t) => t.r != null)) return { trades, rMode: "file" }
  if (riskAmount && riskAmount > 0) return { trades: trades.map((t) => ({ ...t, r: t.profit / riskAmount })), rMode: "risk" }
  const losses = trades.filter((t) => t.profit < 0)
  if (!losses.length) return { trades: trades.map((t) => ({ ...t, r: null })), rMode: "none" }
  const avg = -losses.reduce((a, t) => a + t.profit, 0) / losses.length
  return { trades: trades.map((t) => ({ ...t, r: t.profit / avg })), rMode: "avgloss" }
}

/** Export TradingView : deux lignes par trade (entrée puis sortie), reliées par le numéro du trade. */
function parseTradingView(r: string[][], tz: string, symbol: string): BtParse {
  const head = r[0].map((h) => h.toLowerCase())
  const c = {
    no: find(head, ["trade #", "n° de transaction", "transaction #", /^trade\s*#?$/, /^n°/]),
    type: find(head, ["type"]),
    date: find(head, ["date/time", "date and time", "date/heure", "date et heure", /^date/]),
    price: find(head, [/^price/, /^prix/]),
    profit: find(head, [/^net p&l(?! %)/, /^profit(?! %)/, /^p&l(?! %)/, /^profit net(?! %)/, /^p&l net(?! %)/, /^pnl(?! %)/]),
    runUp: find(head, [/^run-up(?! %)/, /^favorable excursion(?! %)/, /^gain potentiel(?! %)/]),
    dd: find(head, [/^drawdown(?! %)/, /^adverse excursion(?! %)/, /^perte potentielle(?! %)/]),
    signal: find(head, ["signal"]),
  }
  const currency = (r[0][c.profit] ?? "").match(/\b([A-Z]{3})\b/)?.[1] ?? null
  const byNo = new Map<string, { entry?: string[]; exit?: string[] }>()
  for (const row of r.slice(1)) {
    const no = row[c.no], type = (row[c.type] ?? "").toLowerCase()
    if (!no) continue
    const cur = byNo.get(no) ?? {}
    if (/entry|entrée|entree/.test(type)) cur.entry = row
    else if (/exit|sortie/.test(type)) cur.exit = row
    byNo.set(no, cur)
  }
  const trades: BtImported[] = []
  let skipped = 0
  for (const { entry, exit } of byNo.values()) {
    const ref = exit ?? entry
    if (!entry || !exit || !ref) { skipped++; continue }
    const side = sideOf(entry[c.type] ?? "")
    const openTime = dateOf(entry[c.date] ?? "", tz), closeTime = dateOf(exit[c.date] ?? "", tz)
    const profit = num(exit[c.profit]) ?? num(entry[c.profit])
    if (!side || !openTime || profit == null || /open/i.test(exit[c.signal] ?? "") && !closeTime) { skipped++; continue }
    trades.push({ symbol, side, openTime, closeTime, openPrice: num(entry[c.price]), closePrice: num(exit[c.price]), profit, r: null, runUp: c.runUp >= 0 ? num(exit[c.runUp]) : null, drawdown: c.dd >= 0 ? num(exit[c.dd]) : null })
  }
  trades.sort((a, b) => a.openTime.getTime() - b.openTime.getTime())
  return { format: "tradingview", trades, skipped, rMode: "none", currency, warnings: [] }
}

/** « EURUSD-oanda » ou « OANDA:EURUSD » deviennent « EURUSD ». */
const cleanSymbol = (raw: string) => { const s = clean(raw); return (s.includes(":") ? s.split(":").pop()! : s.split(/[-\s]/)[0]).toUpperCase() }

/** CSV maison : une ligne par trade. */
function parseGeneric(r: string[][], tz: string, symbol: string): BtParse {
  const head = r[0].map((h) => h.toLowerCase())
  const c = {
    open: find(head, ["open time", "entry time", "date", "datetime", "time", "ouverture", "date d'entrée", "entrée date", /^date/]),
    close: find(head, ["close time", "exit time", "fermeture", "date de sortie", "sortie date"]),
    symbol: find(head, ["symbol", "symbole", "instrument", "actif", "market", "marché", "pair", "paire"]),
    side: find(head, ["side", "direction", "sens", "type"]),
    entry: find(head, ["entry", "entry price", "open price", "prix d'entrée", "entrée"]),
    exit: find(head, ["exit", "exit price", "close price", "prix de sortie", "sortie"]),
    r: find(head, ["r", "r multiple", "result r", "résultat r", "rr", "r_multiple", "pnl_r", "r résultat", /^r[-_ ]?multiples?$/]),
    profit: find(head, ["profit", "pnl", "p&l", "net", "résultat", "gain", "net profit", "net p&l", "net pnl", "profit net", "résultat net"]),
  }
  const warnings: string[] = []
  if (c.open < 0) warnings.push("Colonne de date introuvable (date, open time, entry time).")
  if (c.r < 0 && c.profit < 0) warnings.push("Ni colonne R ni colonne de résultat (r, profit, pnl).")
  const trades: BtImported[] = []
  let skipped = 0
  for (const row of r.slice(1)) {
    const openTime = c.open >= 0 ? dateOf(row[c.open], tz) : null
    const rv = c.r >= 0 ? num(row[c.r]) : null
    const profit = c.profit >= 0 ? num(row[c.profit]) : null
    if (!openTime || (rv == null && profit == null)) { skipped++; continue }
    trades.push({
      symbol: cleanSymbol(c.symbol >= 0 && row[c.symbol] ? row[c.symbol] : symbol), side: sideOf(c.side >= 0 ? row[c.side] : "") ?? "long",
      openTime, closeTime: c.close >= 0 ? dateOf(row[c.close], tz) : null, openPrice: c.entry >= 0 ? num(row[c.entry]) : null, closePrice: c.exit >= 0 ? num(row[c.exit]) : null,
      profit: profit ?? rv ?? 0, r: rv, runUp: null, drawdown: null,
    })
  }
  trades.sort((a, b) => a.openTime.getTime() - b.openTime.getTime())
  return { format: "generic", trades, skipped, rMode: trades.some((t) => t.r != null) ? "file" : "none", currency: null, warnings }
}

/** Reconnaît le format, lit les trades et calcule les R. */
export function parseBacktest(text: string, opts: { tz?: string; symbol?: string; riskAmount?: number | null } = {}): BtParse {
  const r = rows(text)
  if (r.length < 2) return { format: "generic", trades: [], skipped: 0, rMode: "none", currency: null, warnings: ["Fichier vide."] }
  const tz = opts.tz ?? "Europe/Paris", symbol = (opts.symbol || "N/A").toUpperCase()
  const head = r[0].map((h) => h.toLowerCase())
  const isTv = head.some((h) => /^trade\s*#|^n° de transaction|^transaction #/.test(h)) && head.includes("type")
  const parsed = isTv ? parseTradingView(r, tz, symbol) : parseGeneric(r, tz, symbol)
  const withR = applyR(parsed.trades, parsed.rMode === "file" ? "file" : "risk", opts.riskAmount)
  if (withR.rMode === "avgloss") parsed.warnings.push("Pas de risque par trade donné : les R sont estimés avec la perte moyenne = 1 R. Indique le risque par trade pour des R exacts.")
  return { ...parsed, trades: withR.trades, rMode: withR.rMode }
}
