import "server-only"
import { getCached, setCached } from "@/lib/fundamental-cache"
import type { Bar } from "./indicators"
import { resolveSymbol, type SymbolInfo } from "./symbols"
import { parseFredCsv } from "./macro-calc"

/**
 * Couche de données de marché unique : Yahoo Finance d'abord, Twelve Data ensuite (si TWELVEDATA_API_KEY),
 * données simulées seulement si MARKET_DATA_DEMO=1 (toujours signalées par source: "demo").
 * Cache en mémoire par processus, requêtes identiques regroupées, cache en base pour le journalier.
 */

export type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1wk"
export const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d", "1wk"]
export type Source = "yahoo" | "twelvedata" | "fred" | "demo"

export type BarsResult = {
  symbol: string
  name: string
  cls: SymbolInfo["cls"]
  tf: Timeframe
  source: Source | null
  currency?: string
  exchange?: string
  bars: Bar[]
  error?: string
}

export type Quote = {
  symbol: string
  name: string
  cls: SymbolInfo["cls"]
  price: number | null
  prev: number | null
  change: number | null
  changePct: number | null
  high?: number | null
  low?: number | null
  volume?: number | null
  spark: number[]
  source: Source | null
  decimals: number
  time?: number
}

const TF_CFG: Record<Timeframe, { yInt: string; yRange: string; tdInt: string; tdSize: number; ttl: number; secs: number; agg?: number }> = {
  "1m": { yInt: "1m", yRange: "5d", tdInt: "1min", tdSize: 800, ttl: 30_000, secs: 60 },
  "5m": { yInt: "5m", yRange: "5d", tdInt: "5min", tdSize: 600, ttl: 60_000, secs: 300 },
  "15m": { yInt: "15m", yRange: "1mo", tdInt: "15min", tdSize: 700, ttl: 120_000, secs: 900 },
  "1h": { yInt: "60m", yRange: "3mo", tdInt: "1h", tdSize: 700, ttl: 300_000, secs: 3600 },
  "4h": { yInt: "60m", yRange: "1y", tdInt: "4h", tdSize: 700, ttl: 600_000, secs: 14400, agg: 4 },
  "1d": { yInt: "1d", yRange: "2y", tdInt: "1day", tdSize: 520, ttl: 600_000, secs: 86400 },
  "1wk": { yInt: "1wk", yRange: "10y", tdInt: "1week", tdSize: 520, ttl: 3_600_000, secs: 604800 },
}

const UA = "Mozilla/5.0 (compatible; TradeToolbox/1.0; terminal personnel)"
const DEMO = () => process.env.MARKET_DATA_DEMO === "1"

// ─── cache en mémoire + regroupement des requêtes simultanées ────────────────
type Entry<T> = { at: number; ttl: number; value: T }
const mem = new Map<string, Entry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()

export async function memo<T>(key: string, ttl: number | ((v: T) => number), fn: () => Promise<T>): Promise<T> {
  const hit = mem.get(key) as Entry<T> | undefined
  if (hit && Date.now() - hit.at < hit.ttl) return hit.value
  const running = inflight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = fn()
    .then((value) => {
      mem.set(key, { at: Date.now(), ttl: typeof ttl === "function" ? ttl(value) : ttl, value })
      if (mem.size > 2000) mem.delete(mem.keys().next().value as string)
      return value
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** Exécute des tâches avec au plus `n` en parallèle. */
export async function mapLimit<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        out[k] = await fn(items[k])
      }
    }),
  )
  return out
}

// ─── Yahoo ───────────────────────────────────────────────────────────────────
let yahooCooldownUntil = 0

type YahooChart = {
  chart?: {
    result?: Array<{
      meta?: { regularMarketPrice?: number; currency?: string; exchangeName?: string; longName?: string; shortName?: string; regularMarketTime?: number }
      timestamp?: number[]
      indicators?: { quote?: Array<{ open?: (number | null)[]; high?: (number | null)[]; low?: (number | null)[]; close?: (number | null)[]; volume?: (number | null)[] }> }
    }>
    error?: { description?: string } | null
  }
}

// Yahoo refuse les rafales (429) : au plus 3 requêtes à la fois, espacées de 200 ms, pour tout le serveur.
// Une requête qui attend plus de 8 s dans la file abandonne Yahoo et passe à la source suivante.
const YG = globalThis as unknown as { __yahooActive?: number; __yahooLast?: number; __yahooWait?: (() => void)[] }
async function yahooSlot<T>(fn: () => Promise<T>): Promise<T> {
  YG.__yahooActive ??= 0; YG.__yahooWait ??= []
  const deadline = Date.now() + 8000
  while (YG.__yahooActive >= 3) {
    const left = deadline - Date.now()
    if (left <= 0) throw new Error("Yahoo : file d'attente pleine")
    await new Promise<void>((r) => {
      const t = setTimeout(() => { const i = YG.__yahooWait!.indexOf(wake); if (i >= 0) YG.__yahooWait!.splice(i, 1); r() }, left)
      const wake = () => { clearTimeout(t); r() }
      YG.__yahooWait!.push(wake)
    })
  }
  YG.__yahooActive++
  try {
    const gap = 200 - (Date.now() - (YG.__yahooLast ?? 0))
    YG.__yahooLast = Date.now() + Math.max(0, gap)
    if (gap > 0) await new Promise((r) => setTimeout(r, gap))
    return await fn()
  } finally {
    YG.__yahooActive--
    YG.__yahooWait.shift()?.()
  }
}

async function yahooBars(info: SymbolInfo, tf: Timeframe) {
  if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes, nouvel essai dans une minute")
  const c = TF_CFG[tf]
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(info.yahoo)}?interval=${c.yInt}&range=${c.yRange}&includePrePost=false`
  const res = await yahooSlot(() => {
    if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes, nouvel essai dans une minute")
    return fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) })
  })
  if (res.status === 429) {
    yahooCooldownUntil = Date.now() + 30_000
    throw new Error("Yahoo : limite de requêtes (429)")
  }
  if (!res.ok) throw new Error(`Yahoo : HTTP ${res.status}`)
  const json = (await res.json()) as YahooChart
  const r = json.chart?.result?.[0]
  if (!r?.timestamp?.length) throw new Error(`Yahoo : ${json.chart?.error?.description ?? "aucune donnée"}`)
  const q = r.indicators?.quote?.[0] ?? {}
  const bars: Bar[] = []
  r.timestamp.forEach((t, i) => {
    const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], cl = q.close?.[i]
    if (o == null || h == null || l == null || cl == null) return
    bars.push({ t, o, h, l, c: cl, v: q.volume?.[i] ?? 0 })
  })
  const meta = r.meta ?? {}
  if (meta.regularMarketPrice && bars.length && tf === "1d") bars[bars.length - 1].c = meta.regularMarketPrice
  return { bars, currency: meta.currency, exchange: meta.exchangeName, name: meta.longName || meta.shortName }
}

// ─── FRED (repli quotidien, sans clé) ────────────────────────────────────────
// Clôtures officielles publiées par la Fed de Saint-Louis (J-1 pour la plupart) : une seule valeur par jour,
// donc ouverture = plus haut = plus bas = clôture. Sert quand Yahoo et Twelve Data ne répondent pas.
const FRED_IDS: Record<string, string> = {
  SPX: "SP500", VIX: "VIXCLS", JP225: "NIKKEI225",
  US10Y: "DGS10", US5Y: "DGS5", US30Y: "DGS30", US3M: "DTB3",
  USOIL: "DCOILWTICO", UKOIL: "DCOILBRENTEU", NATGAS: "DHHNGSP",
}
async function fredBars(info: SymbolInfo, tf: Timeframe) {
  const id = FRED_IDS[info.symbol]
  if (!id) throw new Error("FRED : symbole non couvert")
  if (tf !== "1d") throw new Error("FRED : quotidien uniquement")
  const start = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)
  const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TradeToolbox/1.0; terminal personnel)" }, cache: "no-store", signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`FRED : HTTP ${res.status}`)
  const bars: Bar[] = parseFredCsv(await res.text()).map((o) => {
    const t = Math.floor(Date.parse(o.date + "T00:00:00Z") / 1000)
    return { t, o: o.value, h: o.value, l: o.value, c: o.value, v: 0 }
  })
  if (!bars.length) throw new Error("FRED : aucune donnée")
  return { bars, currency: info.cls === "taux" ? "%" : "USD", exchange: `FRED ${id} (clôture officielle)` }
}

// ─── Twelve Data ─────────────────────────────────────────────────────────────
// L'offre gratuite autorise 8 appels par minute : au-delà on passe à la source suivante au lieu d'échouer en boucle.
const twelveCalls: number[] = []
function twelveSlot() {
  const perMin = Number(process.env.TWELVEDATA_PER_MIN ?? 8)
  const now = Date.now()
  while (twelveCalls.length && now - twelveCalls[0] > 60_000) twelveCalls.shift()
  if (twelveCalls.length >= perMin) return false
  twelveCalls.push(now)
  return true
}

async function twelveBars(info: SymbolInfo, tf: Timeframe) {
  const key = process.env.TWELVEDATA_API_KEY
  if (!key) throw new Error("Twelve Data : TWELVEDATA_API_KEY absent")
  if (!info.twelve) throw new Error("Twelve Data : symbole non couvert")
  if (!twelveSlot()) throw new Error("Twelve Data : limite d'appels par minute atteinte")
  const c = TF_CFG[tf]
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(info.twelve)}&interval=${c.tdInt}&outputsize=${c.tdSize}&timezone=UTC&apikey=${key}`
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`Twelve Data : HTTP ${res.status}`)
  const json = (await res.json()) as { status?: string; message?: string; meta?: { currency?: string; exchange?: string }; values?: Array<Record<string, string>> }
  if (json.status === "error" || !json.values?.length) throw new Error(`Twelve Data : ${json.message ?? "aucune donnée"}`)
  const bars: Bar[] = json.values
    .map((v) => ({ t: Math.floor(Date.parse(v.datetime.replace(" ", "T") + (v.datetime.length > 10 ? "Z" : "T00:00:00Z")) / 1000), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: +(v.volume ?? 0) || 0 }))
    .filter((b) => Number.isFinite(b.c))
    .reverse()
  return { bars, currency: json.meta?.currency, exchange: json.meta?.exchange }
}

// ─── Données simulées (mode démonstration uniquement) ─────────────────────────
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function seedOf(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
const VOL: Record<SymbolInfo["cls"], number> = { action: 0.022, etf: 0.012, indice: 0.011, forex: 0.005, matiere: 0.016, crypto: 0.035, taux: 0.02 }

export function demoBars(info: SymbolInfo, tf: Timeframe, now = Date.now()): Bar[] {
  const c = TF_CFG[tf]
  const n = 400
  const step = c.secs
  const end = Math.floor(now / 1000 / step) * step
  const rand = rng(seedOf(info.symbol + tf))
  const dayVol = VOL[info.cls] * (info.symbol === "VIX" ? 3 : 1)
  const vol = dayVol * Math.sqrt(step / 86400)
  const drift = (seedOf(info.symbol) % 7 - 2) / 4000
  const path: number[] = [1]
  for (let i = 1; i < n; i++) {
    const z = (rand() + rand() + rand() - 1.5) * 2
    path.push(path[i - 1] * Math.exp(drift * (step / 86400) + vol * z))
  }
  const scale = info.base / path[n - 1]
  const live = Math.sin(now / 47_000 + seedOf(info.symbol)) * vol * 0.3
  const baseVol = info.cls === "action" || info.cls === "etf" ? 5e6 : info.cls === "crypto" ? 2e4 : 1e4
  return path.map((p, i) => {
    const cl = p * scale * (i === n - 1 ? 1 + live : 1)
    const op = i ? path[i - 1] * scale : cl
    const wig = Math.abs(cl - op) + cl * vol * 0.6 * rand()
    return { t: end - (n - 1 - i) * step, o: op, h: Math.max(op, cl) + wig * rand(), l: Math.min(op, cl) - wig * rand(), c: cl, v: Math.round(baseVol * (0.5 + rand() * (1 + (Math.abs(cl - op) / cl) * 40))) }
  })
}

function aggregate(bars: Bar[], k: number): Bar[] {
  const out: Bar[] = []
  for (let i = 0; i < bars.length; i += k) {
    const g = bars.slice(i, i + k)
    out.push({ t: g[0].t, o: g[0].o, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)), c: g[g.length - 1].c, v: g.reduce((s, b) => s + b.v, 0) })
  }
  return out
}

/** Bougies d'un symbole sur une unité de temps, avec la source utilisée ou l'erreur rencontrée. */
export async function getBars(input: string, tf: Timeframe = "1d"): Promise<BarsResult> {
  const info = resolveSymbol(input)
  if (!info) return { symbol: input, name: input, cls: "action", tf, source: null, bars: [], error: "Symbole invalide" }
  const c = TF_CFG[tf]
  // Un repli (FRED, démo ou erreur) n'est gardé qu'une à deux minutes : on retente vite la source principale.
  return memo(`bars:${info.symbol}:${tf}`, (r: BarsResult) => (r.source === "yahoo" || r.source === "twelvedata" ? c.ttl : r.source === "fred" ? 120_000 : 60_000), async () => {
    const base = { symbol: info.symbol, name: info.name, cls: info.cls, tf }
    const persistent = tf === "1d" || tf === "1wk"
    const dbKey = `term:bars:${info.symbol}:${tf}`
    const errors: string[] = []
    // Or et argent : Yahoo ne donne que le contrat à terme (écart de plusieurs dollars avec le comptant des courtiers).
    // En intraday, où le niveau exact compte, on prend d'abord le comptant de Twelve Data si la clé existe.
    const spotFirst = (info.symbol === "XAUUSD" || info.symbol === "XAGUSD") && !persistent && !!process.env.TWELVEDATA_API_KEY
    const order = spotFirst
      ? ([["twelvedata", twelveBars], ["yahoo", yahooBars], ["fred", fredBars]] as const)
      : ([["yahoo", yahooBars], ["twelvedata", twelveBars], ["fred", fredBars]] as const)
    for (const [source, fn] of order) {
      try {
        const r = await fn(info, tf)
        let bars = r.bars
        if (c.agg && source === "yahoo") bars = aggregate(bars, c.agg)
        if (bars.length) {
          const out: BarsResult = { ...base, name: (("name" in r && r.name) as string | undefined) || info.name, source, currency: r.currency, exchange: r.exchange, bars }
          if (persistent) setCached(dbKey, out, 15 * 60_000).catch(() => {})
          return out
        }
      } catch (e) {
        errors.push((e as Error).message)
      }
    }
    if (persistent) {
      const cached = await getCached<BarsResult>(dbKey)
      if (cached?.bars?.length) return cached
    }
    if (DEMO()) return { ...base, source: "demo" as const, currency: info.cls === "forex" ? info.symbol.slice(3) : "USD", bars: demoBars(info, tf) }
    return { ...base, source: null, bars: [], error: errors.join(" · ") || "Aucune source disponible" }
  })
}

/**
 * Historique horaire long (environ 2 ans) pour mesurer la réaction aux annonces : Yahoo (60 min sur 730 jours),
 * sinon Twelve Data (5 000 bougies horaires). Gardé 6 heures en mémoire et en base.
 */
export async function hourlyHistory(input: string): Promise<{ bars: Bar[]; source: Source | null; error?: string }> {
  const info = resolveSymbol(input)
  if (!info) return { bars: [], source: null, error: "Symbole invalide" }
  return memo(`h730:${info.symbol}`, (r: { source: Source | null }) => (r.source ? 6 * 3_600_000 : 60_000), async () => {
    const dbKey = `term:h730:${info.symbol}`
    const errors: string[] = []
    const round = (bars: Bar[]) => bars.map((b) => ({ t: b.t, o: +b.o.toPrecision(7), h: +b.h.toPrecision(7), l: +b.l.toPrecision(7), c: +b.c.toPrecision(7), v: 0 }))
    try {
      if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes")
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(info.yahoo)}?interval=60m&range=730d&includePrePost=false`
      const res = await yahooSlot(() => fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20000) }))
      if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; throw new Error("Yahoo : limite de requêtes (429)") }
      if (!res.ok) throw new Error(`Yahoo : HTTP ${res.status}`)
      const r = ((await res.json()) as YahooChart).chart?.result?.[0]
      const q = r?.indicators?.quote?.[0] ?? {}
      const bars: Bar[] = []
      r?.timestamp?.forEach((t, i) => {
        const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i]
        if (o != null && h != null && l != null && c != null) bars.push({ t, o, h, l, c, v: 0 })
      })
      if (bars.length > 500) {
        const out = { bars: round(bars), source: "yahoo" as Source }
        setCached(dbKey, out, 6 * 3_600_000).catch(() => {})
        return out
      }
      throw new Error("Yahoo : historique horaire incomplet")
    } catch (e) { errors.push((e as Error).message) }
    try {
      const key = process.env.TWELVEDATA_API_KEY
      if (!key || !info.twelve) throw new Error("Twelve Data : indisponible pour ce symbole")
      if (!twelveSlot()) throw new Error("Twelve Data : limite d'appels par minute atteinte")
      const res = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(info.twelve)}&interval=1h&outputsize=5000&timezone=UTC&apikey=${key}`, { cache: "no-store", signal: AbortSignal.timeout(20000) })
      const json = (await res.json()) as { status?: string; message?: string; values?: Array<Record<string, string>> }
      if (json.status === "error" || !json.values?.length) throw new Error(`Twelve Data : ${json.message ?? "aucune donnée"}`)
      const bars = json.values.map((v) => ({ t: Math.floor(Date.parse(v.datetime.replace(" ", "T") + "Z") / 1000), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: 0 })).filter((b) => Number.isFinite(b.c)).reverse()
      const out = { bars: round(bars), source: "twelvedata" as Source }
      setCached(dbKey, out, 6 * 3_600_000).catch(() => {})
      return out
    } catch (e) { errors.push((e as Error).message) }
    const cachedOut = await getCached<{ bars: Bar[]; source: Source }>(dbKey)
    if (cachedOut?.bars?.length) return cachedOut
    return { bars: [], source: null, error: errors.join(" · ") }
  })
}

/** Cotations (prix, variation du jour, mini-graphique 30 jours) pour une liste de symboles. */
export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const list = Array.from(new Set(symbols.map((s) => s.trim()).filter(Boolean))).slice(0, 60)
  return mapLimit(list, 6, async (s) => {
    const info = resolveSymbol(s)
    const r = await getBars(s, "1d")
    const b = r.bars
    const lastB = b[b.length - 1], prevB = b[b.length - 2]
    const price = lastB?.c ?? null, prev = prevB?.c ?? null
    return {
      symbol: r.symbol,
      name: r.name,
      cls: r.cls,
      price,
      prev,
      change: price != null && prev != null ? price - prev : null,
      changePct: price != null && prev ? (price / prev - 1) * 100 : null,
      high: lastB?.h ?? null,
      low: lastB?.l ?? null,
      volume: lastB?.v ?? null,
      spark: b.slice(-30).map((x) => x.c),
      source: r.source,
      decimals: info?.decimals ?? 2,
      time: lastB?.t,
    }
  })
}

export function closesOf(r: BarsResult) {
  return r.bars.map((b) => b.c)
}

/** Dernier cours Yahoo d'un ticker brut (contrats à terme datés, etc.), via la même file d'attente polie. */
export async function yahooLast(ticker: string): Promise<{ price: number; name: string | null } | null> {
  return memo(`ylast:${ticker}`, (v: unknown) => (v ? 15 * 60_000 : 60_000), async () => {
    if (Date.now() < yahooCooldownUntil) return null
    try {
      const res = await yahooSlot(() => fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) }))
      if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; return null }
      if (!res.ok) return null
      const meta = ((await res.json()) as YahooChart).chart?.result?.[0]?.meta as { regularMarketPrice?: number; shortName?: string } | undefined
      return meta?.regularMarketPrice ? { price: meta.regularMarketPrice, name: meta.shortName ?? null } : null
    } catch { return null }
  })
}

/** Clôtures journalières d'un ticker Yahoo brut sur un an (gardées 1 h), via la même file d'attente polie. */
export async function yahooDailyRaw(ticker: string): Promise<{ t: number; c: number }[]> {
  return memo(`yd1y:${ticker}`, (v: { t: number; c: number }[]) => (v.length > 100 ? 3_600_000 : 60_000), async () => {
    if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes")
    const res = await yahooSlot(() => fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1y`, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000) }))
    if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; throw new Error("Yahoo : limite de requêtes (429)") }
    if (!res.ok) throw new Error(`Yahoo ${ticker} : HTTP ${res.status}`)
    const r = ((await res.json()) as YahooChart).chart?.result?.[0]
    const q = r?.indicators?.quote?.[0] ?? {}
    const out: { t: number; c: number }[] = []
    r?.timestamp?.forEach((t, i) => { const c = q.close?.[i]; if (c != null) out.push({ t, c }) })
    if (out.length < 60) throw new Error(`Yahoo ${ticker} : historique trop court`)
    return out
  })
}

/** Bougies horaires d'un ticker Yahoo brut : 730 jours (gardés 6 h) complétés par les 5 derniers jours (gardés 10 min). */
export async function yahooHourlyRaw(ticker: string): Promise<Bar[]> {
  const get = (range: string) => async () => {
    if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes")
    const res = await yahooSlot(() => fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=60m&range=${range}&includePrePost=false`, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20000) }))
    if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; throw new Error("Yahoo : limite de requêtes (429)") }
    if (!res.ok) throw new Error(`Yahoo ${ticker} : HTTP ${res.status}`)
    const r = ((await res.json()) as YahooChart).chart?.result?.[0]
    const q = r?.indicators?.quote?.[0] ?? {}
    const bars: Bar[] = []
    r?.timestamp?.forEach((t, i) => {
      const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i]
      if (o != null && h != null && l != null && c != null) bars.push({ t, o, h, l, c, v: 0 })
    })
    if (!bars.length) throw new Error(`Yahoo ${ticker} : aucune donnée`)
    return bars
  }
  const [long, recent] = await Promise.all([
    memo(`yh730:${ticker}`, (v: Bar[]) => (v.length > 500 ? 6 * 3_600_000 : 60_000), get("730d")),
    memo(`yh5d:${ticker}`, 10 * 60_000, get("5d")).catch(() => [] as Bar[]),
  ])
  const m = new Map<number, Bar>()
  for (const b of long) m.set(b.t, b)
  for (const b of recent) m.set(b.t, b)
  return [...m.values()].sort((a, z) => a.t - z.t)
}

/** Bougies de 5 minutes sur 60 jours, le maximum gratuit : sert à rejouer les setups de l'app Order Flow. */
export async function yahooM5Long(input: string): Promise<Bar[]> {
  const info = resolveSymbol(input); if (!info) throw new Error("Symbole invalide")
  return memo(`y5m60:${info.yahoo}`, (v: Bar[]) => (v.length > 500 ? 3_600_000 : 60_000), async () => {
    if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes, nouvel essai dans une minute")
    const res = await yahooSlot(() => fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(info.yahoo)}?interval=5m&range=60d&includePrePost=false`, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(25000) }))
    if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; throw new Error("Yahoo : limite de requêtes (429)") }
    if (!res.ok) throw new Error(`Yahoo : HTTP ${res.status}`)
    const r = ((await res.json()) as YahooChart).chart?.result?.[0], q = r?.indicators?.quote?.[0] ?? {}, bars: Bar[] = []
    r?.timestamp?.forEach((t, i) => { const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i]; if (o != null && h != null && l != null && c != null) bars.push({ t, o, h, l, c, v: q.volume?.[i] ?? 0 }) })
    if (!bars.length) throw new Error("Yahoo : aucune donnée")
    return bars
  })
}

/**
 * Historique journalier long (10 ans) pour les statistiques quant : Yahoo (gardé 6 h en mémoire et en base),
 * sinon les 2 ans du graphique. Le dernier jour est remplacé par le dernier cours connu.
 */
export async function dailyHistory(input: string): Promise<{ bars: Bar[]; source: Source | null; error?: string }> {
  const info = resolveSymbol(input)
  if (!info) return { bars: [], source: null, error: "Symbole invalide" }
  return memo(`d10y:${info.symbol}`, (r: { source: Source | null }) => (r.source ? 6 * 3_600_000 : 60_000), async () => {
    const dbKey = `term:d10y:${info.symbol}`
    const errors: string[] = []
    try {
      if (Date.now() < yahooCooldownUntil) throw new Error("Yahoo : limite de requêtes")
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(info.yahoo)}?interval=1d&range=10y&includePrePost=false`
      const res = await yahooSlot(() => fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20000) }))
      if (res.status === 429) { yahooCooldownUntil = Date.now() + 30_000; throw new Error("Yahoo : limite de requêtes (429)") }
      if (!res.ok) throw new Error(`Yahoo : HTTP ${res.status}`)
      const r = ((await res.json()) as YahooChart).chart?.result?.[0]
      const q = r?.indicators?.quote?.[0] ?? {}
      const bars: Bar[] = []
      r?.timestamp?.forEach((t, i) => {
        const o = q.open?.[i], h = q.high?.[i], l = q.low?.[i], c = q.close?.[i]
        if (o != null && h != null && l != null && c != null && c > 0) bars.push({ t, o: +o.toPrecision(7), h: +h.toPrecision(7), l: +l.toPrecision(7), c: +c.toPrecision(7), v: 0 })
      })
      if (bars.length > 300) {
        const out = { bars, source: "yahoo" as Source }
        setCached(dbKey, out, 6 * 3_600_000).catch(() => {})
        return out
      }
      throw new Error("Yahoo : historique journalier incomplet")
    } catch (e) { errors.push((e as Error).message) }
    const cachedOut = await getCached<{ bars: Bar[]; source: Source }>(dbKey)
    if (cachedOut?.bars?.length) return cachedOut
    const short = await getBars(info.symbol, "1d")
    if (short.bars.length) return { bars: short.bars, source: short.source, error: `Historique long indisponible (${errors.join(" · ")}) : 2 ans seulement` }
    return { bars: [], source: null, error: errors.join(" · ") || short.error }
  })
}
