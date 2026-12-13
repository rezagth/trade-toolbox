/**
 * Passerelles vers le journal du terminal (fonctions pures, testées) :
 * - export du journal Atlas (artifact) : comptes, trades, annotations, setups, revues ;
 * - rapport MT5 (« Historique » enregistré en HTML depuis MetaTrader 5) ;
 * - classement automatique d'un trade par le code de setup écrit dans son commentaire.
 */

// ─── Heure serveur → UTC ─────────────────────────────────────────────────────
/** Fuseau d'un relevé : "paris" (heure de Paris), "ny" (heure serveur MT5 = New York + 7 h) ou un décalage fixe en heures. */
export type ServerTz = "paris" | "ny" | number

const nthSunday = (y: number, m: number, n: number) => { const d = new Date(Date.UTC(y, m - 1, 1)); return 1 + ((7 - d.getUTCDay()) % 7) + (n - 1) * 7 }
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m, 0)); return d.getUTCDate() - d.getUTCDay() }
export const usDst = (y: number, m: number, d: number) => (m < 3 || m > 11 ? false : m > 3 && m < 11 ? true : m === 3 ? d >= nthSunday(y, 3, 2) : d < nthSunday(y, 11, 1))
export const euDst = (y: number, m: number, d: number) => (m < 3 || m > 10 ? false : m > 3 && m < 10 ? true : m === 3 ? d >= lastSunday(y, 3) : d < lastSunday(y, 10))

/** « 2026.11.11 15:13:00 » (ou 2026-11-11, 11.11.2026) lu dans le fuseau donné, renvoyé en UTC. */
export function serverToUtc(s: string, tz: ServerTz = "ny"): Date | null {
  const t = s.trim()
  let m = t.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!m) { const e = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (e) m = [e[0], e[3], e[2], e[1], e[4], e[5], e[6]] as RegExpMatchArray }
  if (!m) return null
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? "0"].map(Number)
  const off = tz === "paris" ? (euDst(y, mo, d) ? 2 : 1) : tz === "ny" ? (usDst(y, mo, d) ? 3 : 2) : Number(tz) || 0
  return new Date(Date.UTC(y, mo - 1, d, h, mi, se) - off * 3_600_000)
}
const tzOf = (x: unknown): ServerTz => (x === "paris" || x === "ny" ? x : x == null || x === "" ? "ny" : Number(x))

// ─── Setups ──────────────────────────────────────────────────────────────────
export type SetupLike = { name: string; code: string | null }
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** Setup dont le code apparaît comme mot entier dans le commentaire du trade (ex. « CASS » dans « CASS london »). */
export function matchSetup<T extends SetupLike>(comment: string | null | undefined, setups: T[]): T | null {
  if (!comment) return null
  return setups.find((s) => s.code && new RegExp(`(^|[^a-z0-9])${reEsc(s.code)}($|[^a-z0-9])`, "i").test(comment)) ?? null
}

// ─── Format commun des trades importés ───────────────────────────────────────
export type ImportedTrade = {
  ticket: string; symbol: string; side: "long" | "short"; volume: number
  openPrice: number; closePrice: number | null; openTime: Date; closeTime: Date
  stopLoss: number | null; takeProfit: number | null; commission: number; swap: number; profit: number; comment: string | null
}

// ─── Export Atlas ────────────────────────────────────────────────────────────
type AtlasTrade = { id: string; sym: string; dir: number; vol: number; op: number; cp: number; ot: string; ct: string; sl?: number; tp?: number; com?: number; sw?: number; pr: number; cm?: string }
type AtlasAccount = { label?: string; firm?: string; program?: string; size?: number; stage?: number; stages?: { n: string; size: number; target: number }[]; max?: number; daily?: number; dailyOn?: boolean; riskMax?: number; slReq?: boolean; tz?: unknown }
type AtlasSetup = { id: string; name: string; code?: string; color?: string; desc?: string; checklist?: string[] }
type AtlasNote = { sl?: number; tp?: number; setup?: string | null; emo?: string; note?: string; chk?: string[]; plan?: string; recap?: string; good?: string; fix?: string }
type AtlasDump = { format?: string; cfg?: { accounts?: Record<string, AtlasAccount>; setups?: AtlasSetup[]; settings?: { maxTrades?: number; riskLimit?: number } }; months?: Record<string, { login?: string; trades?: Record<string, AtlasTrade> }>; notes?: Record<string, AtlasNote> }

/** Champs qu'un nouvel import peut compléter sur un trade déjà enregistré : seulement s'ils sont vides (rien n'est écrasé). */
export function missingFields(cur: { stopLoss: number | null; takeProfit: number | null; closePrice: number | null; comment: string | null }, t: Pick<ImportedTrade, "stopLoss" | "takeProfit" | "closePrice" | "comment">) {
  const patch: { stopLoss?: number; takeProfit?: number; closePrice?: number; comment?: string } = {}
  if (!cur.stopLoss && t.stopLoss && t.stopLoss > 0) patch.stopLoss = t.stopLoss
  if (!cur.takeProfit && t.takeProfit && t.takeProfit > 0) patch.takeProfit = t.takeProfit
  if (cur.closePrice == null && t.closePrice != null && Number.isFinite(t.closePrice)) patch.closePrice = t.closePrice
  if (!cur.comment && t.comment) patch.comment = t.comment
  return patch
}

export type AtlasImport = {
  accounts: {
    login: string; label: string; firm: string | null; program: string | null; size: number; stageIndex: number
    stages: { name: string; size: number; target: number }[]; maxLossPct: number; dailyLossPct: number | null; riskMaxPct: number; maxTradesPerDay: number; slRequired: boolean
    trades: (ImportedTrade & { setup: string | null; emotionBefore: string | null; notes: string | null; checklist: string[] })[]
  }[]
  setups: { name: string; code: string | null; color: string | null; description: string | null; checklist: string[] }[]
  reviews: { kind: "day" | "week"; date: string; plan: string | null; recap: string | null; good: string | null; fix: string | null }[]
}

const FIRM: Record<string, string> = { "5ERS": "The5ers", FTMO: "FTMO" }
const txt = (s: unknown, max = 10000) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null)
const fin = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x : d)

/** Lit le texte copié par le bouton « Envoyer au terminal » d'Atlas (ou les données brutes de sa base). */
export function parseAtlasExport(text: string): AtlasImport {
  let d: AtlasDump
  try { d = JSON.parse(text.trim()) } catch { throw new Error("Ce texte n'est pas un export Atlas : copie-le avec le bouton « Envoyer au terminal » d'Atlas.") }
  if (!d || typeof d !== "object" || !d.cfg || !d.months) throw new Error("Export Atlas incomplet : il manque les comptes ou les trades.")
  const notes = d.notes ?? {}
  const setupsRaw = Array.isArray(d.cfg.setups) ? d.cfg.setups : []
  const setupName = new Map(setupsRaw.map((s) => [s.id, s.name]))
  const setups = setupsRaw.filter((s) => s?.name).map((s) => ({ name: String(s.name).slice(0, 60), code: txt(s.code, 12), color: txt(s.color, 9), description: txt(s.desc, 600), checklist: (s.checklist ?? []).map(String).filter(Boolean).slice(0, 20) }))
  const settings = d.cfg.settings ?? {}
  const accounts: AtlasImport["accounts"] = []
  for (const [login, a] of Object.entries(d.cfg.accounts ?? {})) {
    const tz = tzOf(a.tz)
    const stages = (a.stages ?? []).map((s) => ({ name: String(s.n || "Étape").slice(0, 60), size: fin(s.size), target: fin(s.target) }))
    const trades: AtlasImport["accounts"][number]["trades"] = []
    for (const m of Object.values(d.months)) {
      if (String(m.login) !== login) continue
      for (const t of Object.values(m.trades ?? {})) {
        const openTime = serverToUtc(t.ot, tz), closeTime = serverToUtc(t.ct, tz)
        if (!openTime || !closeTime || !t.sym) continue
        const n = notes[`${login}_${t.id}`] ?? {}
        const sl = t.sl || (fin(n.sl) > 0 ? fin(n.sl) : 0), tp = t.tp || (fin(n.tp) > 0 ? fin(n.tp) : 0)
        const comment = txt(t.cm, 200)
        const setup = n.setup ? setupName.get(n.setup) ?? null : n.setup === undefined || n.setup === null ? matchSetup(comment, setups)?.name ?? null : null
        trades.push({
          ticket: String(t.id), symbol: String(t.sym).toUpperCase(), side: t.dir > 0 ? "long" : "short", volume: fin(t.vol),
          openPrice: fin(t.op), closePrice: fin(t.cp), openTime, closeTime, stopLoss: sl || null, takeProfit: tp || null,
          commission: fin(t.com), swap: fin(t.sw), profit: fin(t.pr), comment,
          setup, emotionBefore: txt(n.emo, 40), notes: txt(n.note), checklist: Array.isArray(n.chk) ? n.chk.map(String).slice(0, 20) : [],
        })
      }
    }
    accounts.push({
      login, label: txt(a.label, 80) ?? `Compte ${login}`, firm: FIRM[a.firm ?? ""] ?? txt(a.firm, 40), program: txt(a.program, 40),
      size: stages[fin(a.stage)]?.size || fin(a.size, 10000), stageIndex: Math.max(0, Math.min(fin(a.stage), Math.max(0, stages.length - 1))), stages,
      maxLossPct: fin(a.max, 5), dailyLossPct: a.dailyOn ? fin(a.daily, 5) : null, riskMaxPct: fin(a.riskMax, fin(settings.riskLimit, 1)),
      maxTradesPerDay: Math.max(1, Math.round(fin(settings.maxTrades, 5))), slRequired: !!a.slReq,
      trades: trades.sort((x, y) => x.openTime.getTime() - y.openTime.getTime()),
    })
  }
  const reviews: AtlasImport["reviews"] = []
  for (const [k, n] of Object.entries(notes)) {
    const m = k.match(/^(day|week)_(\d{4}-\d{2}-\d{2})$/)
    if (!m) continue
    const r = { kind: m[1] as "day" | "week", date: m[2], plan: txt(n.plan), recap: txt(n.recap), good: txt(n.good), fix: txt(n.fix) }
    if (r.plan || r.recap || r.good || r.fix) reviews.push(r)
  }
  return { accounts, setups, reviews }
}

// ─── Rapport MT5 (HTML) ──────────────────────────────────────────────────────
const decodeEntities = (s: string) => s.replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
const clean = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim()

/** Lignes du tableau d'un rapport HTML : cellules visibles de chaque <tr>. */
export function htmlRows(html: string): string[][] {
  const rows: string[][] = []
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) ?? []) {
    const cells: string[] = []
    for (const m of tr.matchAll(/<t([dh])([^>]*)>([\s\S]*?)<\/t\1>/gi)) {
      if (/class\s*=\s*["'][^"']*\bhidden\b|display\s*:\s*none/i.test(m[2])) continue
      const span = Number(m[2].match(/colspan\s*=\s*["']?(\d+)/i)?.[1] ?? 1)
      cells.push(clean(m[3]))
      for (let i = 1; i < span; i++) cells.push("")
    }
    rows.push(cells)
  }
  return rows
}

const DATE = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$|^(\d{1,2})[./](\d{1,2})[./](\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/
const isDate = (s: string) => DATE.test(s)
const num = (raw: string) => {
  let s = (raw ?? "").replace(/\s/g, "")
  if (!s) return NaN
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "")
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".")
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN
}
const isNum = (s: string) => !Number.isNaN(num(s))
const TYPE: Record<string, 1 | -1> = { buy: 1, sell: -1, achat: 1, vente: -1, kauf: 1, verkauf: -1, compra: 1, venta: -1 }
const ENTRY = /^(in|entrée|entree|entrada|eingang)$/i, DIRS = /^(in|out|in\/out|out by|entrée|entree|sortie|entrada|salida|eingang|ausgang)$/i

/** Positions fermées d'un rapport « Historique » MT5, avec le commentaire de l'ordre d'entrée et le numéro de compte. */
export function parseMt5Report(rows: string[][], tz: ServerTz = "ny"): { login: string | null; trades: ImportedTrade[] } {
  const trades: ImportedTrade[] = []
  const comments: Record<string, string> = {}
  let login: string | null = null
  for (const raw of rows) {
    const c = raw.map((x) => x.trim())
    if (!login) {
      const i = c.findIndex((x) => /^(account|compte|konto|cuenta)\s*:?$/i.test(x) || /^(account|compte)\s*:/i.test(x))
      if (i >= 0) login = ((c[i].includes(":") && c[i].split(":")[1].trim() ? c[i] : c.slice(i + 1).find(Boolean) ?? "").match(/\d{4,}/) ?? [null])[0]
    }
    if (!c.length || !isDate(c[0])) continue
    const t = (c[3] ?? "").toLowerCase()
    if (!(t in TYPE)) continue
    let ci = -1
    for (let i = c.length - 1; i > 0; i--) if (isDate(c[i])) { ci = i; break }
    if (ci > 4) {
      const after = c.slice(ci + 1).filter((x) => x !== "")
      const mid = c.slice(4, ci), ne = mid.filter((x) => x !== "")
      if (after.length >= 4 && after.slice(0, 4).every(isNum) && ne.length >= 2 && isNum(ne[0]) && isNum(ne[1])) {
        const sl = mid.length >= 4 ? num(mid[mid.length - 2]) || 0 : 0, tp = mid.length >= 4 ? num(mid[mid.length - 1]) || 0 : 0
        const openTime = serverToUtc(c[0], tz), closeTime = serverToUtc(c[ci], tz)
        if (openTime && closeTime) trades.push({
          ticket: c[1], symbol: c[2].toUpperCase(), side: TYPE[t] > 0 ? "long" : "short", volume: num(ne[0]), openPrice: num(ne[1]),
          closePrice: num(after[0]), openTime, closeTime, stopLoss: sl || null, takeProfit: tp || null,
          commission: num(after[1]) || 0, swap: num(after[2]) || 0, profit: num(after[3]), comment: null,
        })
        continue
      }
    }
    // Section « Transactions » : le commentaire de l'ordre d'entrée sert au classement par setup
    if (DIRS.test(c[4] ?? "") && ENTRY.test(c[4])) {
      const order = c[7], last = c[c.length - 1]
      if (order && last && !isNum(last) && !isDate(last)) comments[order] = last
    }
  }
  for (const t of trades) t.comment = comments[t.ticket] ?? null
  return { login, trades }
}
