/**
 * Options et volatilité implicite à partir des chaînes différées du CBOE (gratuites, sans clé).
 * Fonctions pures : lecture de la chaîne, structure par terme, skew, sourire, positionnement gamma, max pain.
 */

export type Opt = { exp: string; type: "C" | "P"; strike: number; iv: number | null; oi: number; vol: number; delta: number | null; gamma: number | null; bid: number | null; ask: number | null; price?: number | null }
export type Chain = { symbol: string; spot: number; iv30: number | null; asOf: string; options: Opt[] }

const num = (v: unknown): number | null => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; return Number.isFinite(n) ? n : null }

/** Code OCC : racine, AAMMJJ, C ou P, prix d'exercice × 1000 sur 8 chiffres. */
export function parseOcc(code: string): { root: string; exp: string; type: "C" | "P"; strike: number } | null {
  const m = /^([A-Z0-9]{1,6}?)(\d{6})([CP])(\d{8})$/.exec(code.replace(/^_/, "").trim())
  if (!m) return null
  return { root: m[1], exp: `20${m[2].slice(0, 2)}-${m[2].slice(2, 4)}-${m[2].slice(4, 6)}`, type: m[3] as "C" | "P", strike: Number(m[4]) / 1000 }
}

/** Réponse JSON du CBOE (delayed_quotes/options/<symbole>.json). */
export function parseCboe(json: unknown, symbol: string): Chain | null {
  const d = (json as { data?: Record<string, unknown>; timestamp?: string })?.data
  if (!d) return null
  const spot = num(d.current_price) ?? num(d.close) ?? num(d.prev_day_close)
  const raw = Array.isArray(d.options) ? (d.options as Record<string, unknown>[]) : []
  if (spot == null || !raw.length) return null
  const ivs: number[] = []
  const options: Opt[] = []
  for (const o of raw) {
    const p = parseOcc(String(o.option ?? ""))
    if (!p) continue
    const iv = num(o.iv)
    if (iv != null && iv > 0) ivs.push(iv)
    options.push({ exp: p.exp, type: p.type, strike: p.strike, iv: iv != null && iv > 0 ? iv : null, oi: num(o.open_interest) ?? 0, vol: num(o.volume) ?? 0, delta: num(o.delta), gamma: num(o.gamma), bid: num(o.bid), ask: num(o.ask) })
  }
  // Volatilités en pourcentage (20) ou en décimal (0,20) selon les versions : on ramène tout en décimal.
  ivs.sort((a, b) => a - b)
  const scale = ivs.length && ivs[Math.floor(ivs.length / 2)] > 3 ? 0.01 : 1
  if (scale !== 1) for (const o of options) if (o.iv != null) o.iv *= scale
  let iv30 = num(d.iv30)
  if (iv30 != null && iv30 > 3) iv30 /= 100
  const asOf = String((json as { timestamp?: string }).timestamp ?? d.last_trade_time ?? new Date().toISOString())
  return { symbol, spot, iv30, asOf, options }
}

/** Jours calendaires jusqu'à l'échéance (clôture de New York ≈ 21 h UTC). */
export const daysTo = (exp: string, now: number) => (Date.parse(`${exp}T21:00:00Z`) - now) / 86_400_000

const mid = (o: Opt | undefined) => (!o ? null : o.bid != null && o.ask != null && o.bid > 0 && o.ask > 0 ? (o.bid + o.ask) / 2 : o.price ?? null)

function nearest<T>(arr: T[], f: (x: T) => number): T | undefined {
  let best: T | undefined, bd = Infinity
  for (const x of arr) { const v = Math.abs(f(x)); if (v < bd) { bd = v; best = x } }
  return best
}

/** Une échéance : volatilité à la monnaie, skew 25 delta, mouvement attendu (straddle), sourire. */
export function expiryStats(opts: Opt[], spot: number, exp: string, now: number) {
  const calls = opts.filter((o) => o.type === "C" && o.iv != null), puts = opts.filter((o) => o.type === "P" && o.iv != null)
  if (!calls.length || !puts.length) return null
  const atmK = nearest([...new Set(opts.map((o) => o.strike))], (k) => k - spot)!
  const c = calls.find((o) => o.strike === atmK) ?? nearest(calls, (o) => o.strike - spot)!
  const p = puts.find((o) => o.strike === atmK) ?? nearest(puts, (o) => o.strike - spot)!
  const atmIv = ((c.iv ?? 0) + (p.iv ?? 0)) / 2
  const c25 = nearest(calls.filter((o) => o.delta != null), (o) => o.delta! - 0.25)
  const p25 = nearest(puts.filter((o) => o.delta != null), (o) => o.delta! + 0.25)
  const straddle = mid(c) != null && mid(p) != null ? mid(c)! + mid(p)! : null
  const days = daysTo(exp, now)
  const smile = [...puts.filter((o) => o.strike <= spot), ...calls.filter((o) => o.strike > spot)]
    .filter((o) => o.strike > spot * 0.7 && o.strike < spot * 1.3)
    .sort((a, b) => a.strike - b.strike)
    .map((o) => ({ k: o.strike, m: o.strike / spot, iv: o.iv! }))
  return {
    exp, days, atmIv,
    put25: p25?.iv ?? null, call25: c25?.iv ?? null,
    skew25: p25?.iv != null && c25?.iv != null ? p25.iv - c25.iv : null,
    move: straddle, movePct: straddle != null ? straddle / spot : null,
    smile,
  }
}

/** Loi normale : densité. */
const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI)
/** Gamma de Black-Scholes (sans taux ni dividende). */
export function bsGamma(S: number, K: number, iv: number, T: number) {
  if (S <= 0 || K <= 0 || iv <= 0 || T <= 0) return 0
  const d1 = (Math.log(S / K) + 0.5 * iv * iv * T) / (iv * Math.sqrt(T))
  return phi(d1) / (S * iv * Math.sqrt(T))
}

/** Vanna (variation du delta quand la volatilité monte de 1) et charm (variation du delta par année qui passe), sans taux ni dividende. */
export function bsVannaCharm(S: number, K: number, iv: number, T: number) {
  if (S <= 0 || K <= 0 || iv <= 0 || T <= 0) return { vanna: 0, charm: 0 }
  const q = iv * Math.sqrt(T), d1 = Math.log(S / K) / q + q / 2, d2 = d1 - q
  return { vanna: (-phi(d1) * d2) / iv, charm: (phi(d1) * d2) / (2 * T) }
}

/**
 * Positionnement gamma des teneurs de marché (hypothèse usuelle : ils sont acheteurs des calls et vendeurs des puts
 * des clients, donc gamma positif sur les calls, négatif sur les puts). Exprimé en dollars par mouvement de 1 %.
 */
export function gammaExposure(opts: Opt[], spot: number, now: number, maxDays = 60, mult = 100) {
  const live = opts.filter((o) => o.oi > 0 && o.iv != null && daysTo(o.exp, now) > 0 && daysTo(o.exp, now) <= maxDays)
  const byStrike = new Map<number, { call: number; put: number; vanna: number; charm: number; oiC: number; oiP: number; volC: number; volP: number; iv: number; nIv: number }>()
  const gexAt = (S: number) => {
    let total = 0
    for (const o of live) {
      const g = bsGamma(S, o.strike, o.iv!, Math.max(daysTo(o.exp, now), 0.5) / 365)
      total += (o.type === "C" ? 1 : -1) * g * o.oi * mult * S * S * 0.01
    }
    return total
  }
  for (const o of live) {
    const g = o.gamma ?? bsGamma(spot, o.strike, o.iv!, Math.max(daysTo(o.exp, now), 0.5) / 365)
    const v = g * o.oi * mult * spot * spot * 0.01
    const e = byStrike.get(o.strike) ?? { call: 0, put: 0, vanna: 0, charm: 0, oiC: 0, oiP: 0, volC: 0, volP: 0, iv: 0, nIv: 0 }
    if (o.type === "C") { e.call += v; e.oiC += o.oi; e.volC += o.vol } else { e.put -= v; e.oiP += o.oi; e.volP += o.vol }
    // Même hypothèse de signe que le gamma ; delta en dollars pour un point de volatilité, et par jour qui passe
    const h = bsVannaCharm(spot, o.strike, o.iv!, Math.max(daysTo(o.exp, now), 0.5) / 365), sg = o.type === "C" ? 1 : -1
    e.vanna += sg * h.vanna * o.oi * mult * spot * 0.01; e.charm += (sg * h.charm * o.oi * mult * spot) / 365; e.iv += o.iv!; e.nIv++
    byStrike.set(o.strike, e)
  }
  const strikes = [...byStrike.entries()].map(([k, v]) => ({ k, call: v.call, put: v.put, net: v.call + v.put, vanna: v.vanna, charm: v.charm, oiC: v.oiC, oiP: v.oiP, volC: v.volC, volP: v.volP, iv: v.nIv ? v.iv / v.nIv : null })).sort((a, b) => a.k - b.k)
  const near = strikes.filter((s) => s.k > spot * 0.85 && s.k < spot * 1.15)
  const total = strikes.reduce((a, s) => a + s.net, 0)
  const callWall = near.length ? near.reduce((a, s) => (s.call > a.call ? s : a)).k : null
  const putWall = near.length ? near.reduce((a, s) => (s.put < a.put ? s : a)).k : null
  // Niveau où le gamma total change de signe, en déplaçant le sous-jacent de -10 % à +10 %.
  let flip: number | null = null
  const grid = Array.from({ length: 41 }, (_, i) => spot * (0.9 + i * 0.005))
  const prof = grid.map((S) => ({ S, g: gexAt(S) }))
  for (let i = 1; i < prof.length; i++) {
    if (Math.sign(prof[i - 1].g) !== Math.sign(prof[i].g)) {
      const a = prof[i - 1], b = prof[i]
      const x = a.S + (b.S - a.S) * (Math.abs(a.g) / (Math.abs(a.g) + Math.abs(b.g)))
      if (flip == null || Math.abs(x - spot) < Math.abs(flip - spot)) flip = x
    }
  }
  return { total, vanna: strikes.reduce((a, s) => a + s.vanna, 0), charm: strikes.reduce((a, s) => a + s.charm, 0), callWall, putWall, flip, strikes: near, profile: prof }
}

/** Prix d'exercice qui minimise ce que les vendeurs d'options paient à l'échéance. */
export function maxPain(opts: Opt[], exp: string) {
  const o = opts.filter((x) => x.exp === exp && x.oi > 0)
  const ks = [...new Set(o.map((x) => x.strike))].sort((a, b) => a - b)
  if (!ks.length) return null
  let best = ks[0], bv = Infinity
  for (const K of ks) {
    let pay = 0
    for (const x of o) pay += x.oi * (x.type === "C" ? Math.max(0, K - x.strike) : Math.max(0, x.strike - K))
    if (pay < bv) { bv = pay; best = K }
  }
  return best
}

/** Rang et percentile d'une volatilité dans son historique (en décimal). */
export function ivRank(hist: number[], v: number) {
  if (hist.length < 10) return { rank: null, pct: null }
  const lo = Math.min(...hist), hi = Math.max(...hist)
  return { rank: hi > lo ? ((v - lo) / (hi - lo)) * 100 : null, pct: (hist.filter((x) => x <= v).length / hist.length) * 100 }
}

/** Volatilité réalisée annualisée sur n séances (clôtures). */
export function realizedVol(closes: number[], n = 20) {
  const c = closes.slice(-(n + 1))
  if (c.length < n + 1) return null
  const r = c.slice(1).map((x, i) => Math.log(x / c[i]))
  const m = r.reduce((a, b) => a + b, 0) / r.length
  return Math.sqrt((r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * 252)
}

/** Analyse complète d'une chaîne. */
export function analyzeChain(ch: Chain, now = Date.now()) {
  const exps = [...new Set(ch.options.map((o) => o.exp))].filter((e) => daysTo(e, now) > 0).sort()
  const term = exps.filter((e) => daysTo(e, now) <= 400)
    .map((e) => expiryStats(ch.options.filter((o) => o.exp === e), ch.spot, e, now))
    .filter((x): x is NonNullable<typeof x> => !!x && x.atmIv > 0)
  // Échéance de référence : la plus proche de 30 jours.
  const ref = nearest(term, (t) => t.days - 30) ?? null
  const next = term[0] ?? null
  const sum = (f: (o: Opt) => boolean, k: "vol" | "oi") => ch.options.filter(f).reduce((a, o) => a + o[k], 0)
  const pv = sum((o) => o.type === "P", "vol"), cv = sum((o) => o.type === "C", "vol")
  const po = sum((o) => o.type === "P", "oi"), co = sum((o) => o.type === "C", "oi")
  const gex = gammaExposure(ch.options, ch.spot, now)
  // Échéances du jour et du lendemain : le gamma qui pèse sur la séance (app Order flow).
  const gexCourt = gammaExposure(ch.options, ch.spot, now, 2)
  // Chaque échéance à part : gamma, murs, contrats ouverts, volume, et détail par prix pour les plus proches
  const parEcheance = exps.filter((e) => daysTo(e, now) <= 60).slice(0, 12).map((e, i) => {
    const o = ch.options.filter((x) => x.exp === e), g = gammaExposure(o, ch.spot, now), S = (k: "oi" | "vol") => o.reduce((a, x) => a + x[k], 0)
    return { exp: e, days: daysTo(e, now), total: g.total, callWall: g.callWall, putWall: g.putWall, flip: g.flip, oi: S("oi"), vol: S("vol"), movePct: term.find((t) => t.exp === e)?.movePct ?? null, strikes: i < 8 ? g.strikes.filter((s) => Math.abs(s.k / ch.spot - 1) < 0.07) : [] }
  })
  // Échéance mensuelle la plus proche (3e vendredi) pour le max pain, sinon la première.
  const monthly = exps.find((e) => { const d = new Date(`${e}T12:00:00Z`); return d.getUTCDay() === 5 && d.getUTCDate() >= 15 && d.getUTCDate() <= 21 }) ?? exps[0]
  return {
    spot: ch.spot, asOf: ch.asOf, iv30: ch.iv30 ?? ref?.atmIv ?? null,
    term: term.map(({ smile: _s, ...t }) => t),
    ref, next,
    smile: ref?.smile ?? [],
    slope: term.length >= 2 && ref ? (nearest(term, (t) => t.days - 90)?.atmIv ?? ref.atmIv) - (term[0].atmIv) : null,
    putCallVol: cv ? pv / cv : null, putCallOi: co ? po / co : null,
    gex, gexCourt, parEcheance, maxPain: monthly ? { exp: monthly, strike: maxPain(ch.options, monthly) } : null,
    count: ch.options.length,
  }
}

/** Sous-jacent coté au CBOE pour un symbole du terminal (indice ou ETF représentatif). */
export const OPTION_PROXY: Record<string, { cboe: string; label: string; inverse?: boolean }> = {
  SPX: { cboe: "_SPX", label: "options sur l'indice S&P 500" },
  US500: { cboe: "_SPX", label: "options sur l'indice S&P 500" },
  NAS100: { cboe: "_NDX", label: "options sur l'indice Nasdaq 100" },
  RUT: { cboe: "_RUT", label: "options sur l'indice Russell 2000" },
  US30: { cboe: "DIA", label: "options sur l'ETF DIA (Dow Jones)" },
  VIX: { cboe: "_VIX", label: "options sur le VIX" },
  XAUUSD: { cboe: "GLD", label: "options sur l'ETF GLD (or)" },
  XAGUSD: { cboe: "SLV", label: "options sur l'ETF SLV (argent)" },
  USOIL: { cboe: "USO", label: "options sur l'ETF USO (pétrole)" },
  UKOIL: { cboe: "USO", label: "options sur l'ETF USO (pétrole)" },
  NATGAS: { cboe: "UNG", label: "options sur l'ETF UNG (gaz)" },
  COPPER: { cboe: "CPER", label: "options sur l'ETF CPER (cuivre)" },
  EURUSD: { cboe: "FXE", label: "options sur l'ETF FXE (euro)" },
  GBPUSD: { cboe: "FXB", label: "options sur l'ETF FXB (livre)" },
  USDJPY: { cboe: "FXY", label: "options sur l'ETF FXY (yen, sens inverse de USDJPY)", inverse: true },
  AUDUSD: { cboe: "FXA", label: "options sur l'ETF FXA (dollar australien)" },
  USDCAD: { cboe: "FXC", label: "options sur l'ETF FXC (dollar canadien, sens inverse)", inverse: true },
  US10Y: { cboe: "TLT", label: "options sur l'ETF TLT (obligations longues, sens inverse des taux)", inverse: true },
  ZN: { cboe: "TLT", label: "options sur l'ETF TLT (obligations longues)" },
  BTCUSD: { cboe: "IBIT", label: "options sur l'ETF IBIT (bitcoin)" },
  ETHUSD: { cboe: "ETHA", label: "options sur l'ETF ETHA (ether)" },
  GER40: { cboe: "EWG", label: "options sur l'ETF EWG (Allemagne)" },
  JP225: { cboe: "EWJ", label: "options sur l'ETF EWJ (Japon)" },
  DXY: { cboe: "UUP", label: "options sur l'ETF UUP (dollar)" },
}

/** Panier de la volatilité implicite cross-asset. */
export const VOL_BOARD: { cboe: string; label: string; symbol: string }[] = [
  { cboe: "SPY", label: "Actions US (S&P 500)", symbol: "SPX" },
  { cboe: "QQQ", label: "Nasdaq 100", symbol: "NAS100" },
  { cboe: "IWM", label: "Petites capitalisations", symbol: "RUT" },
  { cboe: "EEM", label: "Émergents", symbol: "EEM" },
  { cboe: "TLT", label: "Obligations US longues", symbol: "TLT" },
  { cboe: "HYG", label: "Haut rendement", symbol: "HYG" },
  { cboe: "GLD", label: "Or", symbol: "XAUUSD" },
  { cboe: "USO", label: "Pétrole", symbol: "USOIL" },
  { cboe: "FXE", label: "Euro", symbol: "EURUSD" },
  { cboe: "FXY", label: "Yen", symbol: "USDJPY" },
  { cboe: "IBIT", label: "Bitcoin", symbol: "BTCUSD" },
]

// ─── Black-Scholes (sans dividende) : prix, delta, volatilité implicite ─────
const ncdf = (x: number) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp((-x * x) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p }
export const RATE = 0.04
export function bsPrice(type: "C" | "P", S: number, K: number, T: number, iv: number, r = RATE) {
  const sq = iv * Math.sqrt(T), d1 = (Math.log(S / K) + (r + 0.5 * iv * iv) * T) / sq, d2 = d1 - sq
  return type === "C" ? S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2) : K * Math.exp(-r * T) * ncdf(-d2) - S * ncdf(-d1)
}
export function bsDelta(type: "C" | "P", S: number, K: number, T: number, iv: number, r = RATE) {
  const d1 = (Math.log(S / K) + (r + 0.5 * iv * iv) * T) / (iv * Math.sqrt(T))
  return type === "C" ? ncdf(d1) : ncdf(d1) - 1
}
/** Volatilité implicite par dichotomie ; null si le prix sort des bornes (sous la valeur intrinsèque, etc.). */
export function impliedVol(type: "C" | "P", price: number, S: number, K: number, T: number, r = RATE): number | null {
  if (!(price > 0) || !(T > 0)) return null
  let lo = 0.005, hi = 4
  if (price < bsPrice(type, S, K, T, lo, r) - 1e-9 || price > bsPrice(type, S, K, T, hi, r)) return null
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (bsPrice(type, S, K, T, m, r) > price) hi = m; else lo = m }
  return (lo + hi) / 2
}

type YContract = { strike?: number; lastPrice?: number; bid?: number; ask?: number; volume?: number; openInterest?: number; impliedVolatility?: number; lastTradeDate?: number }
type YResult = { quote?: { regularMarketPrice?: number }; options?: { expirationDate?: number; calls?: YContract[]; puts?: YContract[] }[] }

/**
 * Chaînes Yahoo (une réponse par échéance) → chaîne commune. La volatilité implicite de Yahoo n'est fiable qu'avec des
 * fourchettes actives : hors séance (bid et ask à 0), elle est recalculée à partir du dernier prix (Black-Scholes).
 */
export function parseYahooOptions(results: YResult[], symbol: string, now = Date.now()): Chain | null {
  const spot = results.map((r) => r.quote?.regularMarketPrice).find((v): v is number => typeof v === "number" && v > 0)
  if (!spot) return null
  const options: Opt[] = []
  for (const r of results) for (const o of r.options ?? []) {
    if (!o.expirationDate) continue
    const exp = new Date(o.expirationDate * 1000).toISOString().slice(0, 10)
    const T = Math.max(daysTo(exp, now), 0.25) / 365
    for (const [type, list] of [["C", o.calls ?? []], ["P", o.puts ?? []]] as const) for (const c of list) {
      const K = c.strike
      if (!K || K < spot * 0.5 || K > spot * 1.6) continue
      const live = (c.bid ?? 0) > 0 && (c.ask ?? 0) > 0
      const fresh = c.lastTradeDate != null && now / 1000 - c.lastTradeDate < 7 * 86400
      const price = live ? ((c.bid ?? 0) + (c.ask ?? 0)) / 2 : fresh ? c.lastPrice ?? null : null
      const yiv = c.impliedVolatility
      let iv = live && yiv != null && yiv > 0.01 && yiv < 4 ? yiv : null
      // Hors de la monnaie seulement pour le calcul maison : plus liquide et plus stable.
      const otm = type === "C" ? K >= spot * 0.97 : K <= spot * 1.03
      if (iv == null && price != null && otm) iv = impliedVol(type, price, spot, K, T)
      options.push({ exp, type, strike: K, iv, oi: c.openInterest ?? 0, vol: c.volume ?? 0, delta: iv ? bsDelta(type, spot, K, T, iv) : null, gamma: null, bid: c.bid ?? null, ask: c.ask ?? null, price })
    }
  }
  if (!options.length) return null
  // Une échéance où un côté manque de volatilité à la monnaie : on recopie celle de l'autre côté au même prix d'exercice.
  const key = (o: Opt) => `${o.exp}|${o.strike}`
  const byKey = new Map<string, Opt[]>()
  for (const o of options) byKey.set(key(o), [...(byKey.get(key(o)) ?? []), o])
  for (const pair of byKey.values()) { const w = pair.find((o) => o.iv != null); if (w) for (const o of pair) if (o.iv == null) { o.iv = w.iv; o.delta = bsDelta(o.type, spot, o.strike, Math.max(daysTo(o.exp, now), 0.25) / 365, w.iv!) } }
  return { symbol, spot, iv30: null, asOf: new Date(now).toISOString(), options }
}

/** Échéances à télécharger : les `near` premières, puis les plus proches de 30, 60, 90, 180 et 365 jours. */
export function pickExpiries(dates: number[], now = Date.now(), near = 3, targets = [30, 60, 90, 180, 365]) {
  const fut = dates.filter((d) => d * 1000 > now - 86_400_000).sort((a, b) => a - b)
  const out = new Set(fut.slice(0, near))
  for (const t of targets) {
    let best: number | null = null
    for (const d of fut) if (best == null || Math.abs((d * 1000 - now) / 86_400_000 - t) < Math.abs((best * 1000 - now) / 86_400_000 - t)) best = d
    if (best != null && Math.abs((best * 1000 - now) / 86_400_000 - t) < t * 0.5) out.add(best)
  }
  return [...out].sort((a, b) => a - b)
}
