/**
 * Indicateurs techniques calculés localement à partir des bougies (aucun appel à un fournisseur).
 * Toutes les séries renvoyées sont alignées sur les bougies d'entrée : null tant que l'indicateur n'est pas défini.
 * Fichier partagé client et serveur, sans dépendance.
 */

export type Bar = { t: number; o: number; h: number; l: number; c: number; v: number }
export type Series = (number | null)[]

const last = <T>(a: T[]) => a[a.length - 1]
export const lastVal = (s: Series): number | null => {
  for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return s[i]
  return null
}

export function sma(values: number[], n: number): Series {
  const out: Series = new Array(values.length).fill(null)
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= n) sum -= values[i - n]
    if (i >= n - 1) out[i] = sum / n
  }
  return out
}

export function ema(values: number[], n: number): Series {
  const out: Series = new Array(values.length).fill(null)
  if (values.length < n) return out
  const k = 2 / (n + 1)
  let prev = values.slice(0, n).reduce((a, b) => a + b, 0) / n
  out[n - 1] = prev
  for (let i = n; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k)
    out[i] = prev
  }
  return out
}

/** Moyenne lissée de Wilder (RSI, ATR, ADX). */
function wilder(values: number[], n: number, start = 0): Series {
  const out: Series = new Array(values.length).fill(null)
  if (values.length - start < n) return out
  let prev = 0
  for (let i = start; i < start + n; i++) prev += values[i]
  prev /= n
  out[start + n - 1] = prev
  for (let i = start + n; i < values.length; i++) {
    prev = (prev * (n - 1) + values[i]) / n
    out[i] = prev
  }
  return out
}

export function rsi(closes: number[], n = 14): Series {
  const out: Series = new Array(closes.length).fill(null)
  if (closes.length <= n) return out
  const gains = [0], losses = [0]
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1]
    gains.push(Math.max(d, 0))
    losses.push(Math.max(-d, 0))
  }
  const ag = wilder(gains, n, 1), al = wilder(losses, n, 1)
  for (let i = 0; i < closes.length; i++) {
    const g = ag[i], l = al[i]
    if (g == null || l == null) continue
    out[i] = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l)
  }
  return out
}

export function macd(closes: number[], fast = 12, slow = 26, signal = 9) {
  const ef = ema(closes, fast), es = ema(closes, slow)
  const line: Series = closes.map((_, i) => (ef[i] != null && es[i] != null ? (ef[i] as number) - (es[i] as number) : null))
  const firstIdx = line.findIndex((x) => x != null)
  const sig: Series = new Array(closes.length).fill(null)
  if (firstIdx >= 0) {
    const sub = ema(line.slice(firstIdx) as number[], signal)
    sub.forEach((v, j) => (sig[firstIdx + j] = v))
  }
  const hist: Series = line.map((v, i) => (v != null && sig[i] != null ? v - (sig[i] as number) : null))
  return { line, signal: sig, hist }
}

export function trueRange(bars: Bar[]): number[] {
  return bars.map((b, i) => (i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c))))
}

export function atr(bars: Bar[], n = 14): Series {
  return wilder(trueRange(bars), n)
}

export function bollinger(closes: number[], n = 20, k = 2) {
  const mid = sma(closes, n)
  const upper: Series = [], lower: Series = [], width: Series = []
  for (let i = 0; i < closes.length; i++) {
    const m = mid[i]
    if (m == null) { upper.push(null); lower.push(null); width.push(null); continue }
    let v = 0
    for (let j = i - n + 1; j <= i; j++) v += (closes[j] - m) ** 2
    const sd = Math.sqrt(v / n)
    upper.push(m + k * sd)
    lower.push(m - k * sd)
    width.push(m ? (2 * k * sd) / m : null)
  }
  return { mid, upper, lower, width }
}

export function adx(bars: Bar[], n = 14) {
  const len = bars.length
  const pdm = [0], mdm = [0]
  for (let i = 1; i < len; i++) {
    const up = bars[i].h - bars[i - 1].h, dn = bars[i - 1].l - bars[i].l
    pdm.push(up > dn && up > 0 ? up : 0)
    mdm.push(dn > up && dn > 0 ? dn : 0)
  }
  const tr = wilder(trueRange(bars), n, 1), sp = wilder(pdm, n, 1), sm = wilder(mdm, n, 1)
  const pdi: Series = [], mdi: Series = [], dx: number[] = []
  const dxIdx: number[] = []
  for (let i = 0; i < len; i++) {
    if (tr[i] == null || !tr[i]) { pdi.push(null); mdi.push(null); continue }
    const p = (100 * (sp[i] as number)) / (tr[i] as number), m = (100 * (sm[i] as number)) / (tr[i] as number)
    pdi.push(p); mdi.push(m)
    dx.push(p + m ? (100 * Math.abs(p - m)) / (p + m) : 0); dxIdx.push(i)
  }
  const a: Series = new Array(len).fill(null)
  const sub = wilder(dx, n)
  sub.forEach((v, j) => { if (v != null) a[dxIdx[j]] = v })
  return { adx: a, pdi, mdi }
}

export function stochastic(bars: Bar[], n = 14, d = 3) {
  const k: Series = bars.map((b, i) => {
    if (i < n - 1) return null
    let hi = -Infinity, lo = Infinity
    for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, bars[j].h); lo = Math.min(lo, bars[j].l) }
    return hi === lo ? 50 : ((b.c - lo) / (hi - lo)) * 100
  })
  const first = k.findIndex((x) => x != null)
  const dl: Series = new Array(bars.length).fill(null)
  if (first >= 0) sma(k.slice(first) as number[], d).forEach((v, j) => (dl[first + j] = v))
  return { k, d: dl }
}

export function obv(bars: Bar[]): number[] {
  let acc = 0
  return bars.map((b, i) => {
    if (i > 0) acc += b.c > bars[i - 1].c ? b.v : b.c < bars[i - 1].c ? -b.v : 0
    return acc
  })
}

/** VWAP de séance : repart de zéro à chaque nouveau jour (UTC, ou décalage en minutes). */
export function vwap(bars: Bar[], tzOffsetMin = 0): Series {
  let pv = 0, vol = 0, day = ""
  return bars.map((b) => {
    const d = new Date((b.t + tzOffsetMin * 60) * 1000).toISOString().slice(0, 10)
    if (d !== day) { day = d; pv = 0; vol = 0 }
    const tp = (b.h + b.l + b.c) / 3
    pv += tp * (b.v || 1); vol += b.v || 1
    return pv / vol
  })
}

/** VWAP ancré sur une bougie (plus bas majeur, résultats, cassure…). */
export function anchoredVwap(bars: Bar[], from: number): Series {
  let pv = 0, vol = 0
  return bars.map((b, i) => {
    if (i < from) return null
    const tp = (b.h + b.l + b.c) / 3
    pv += tp * (b.v || 1); vol += b.v || 1
    return pv / vol
  })
}

/** Points pivots classiques et Camarilla calculés sur la bougie précédente (jour pour le day trading, semaine pour le swing). */
export function pivots(prev: Pick<Bar, "h" | "l" | "c">) {
  const { h, l, c } = prev
  const p = (h + l + c) / 3, r = h - l
  return {
    classic: { R3: h + 2 * (p - l), R2: p + r, R1: 2 * p - l, P: p, S1: 2 * p - h, S2: p - r, S3: l - 2 * (h - p) },
    camarilla: { H4: c + (r * 1.1) / 2, H3: c + (r * 1.1) / 4, L3: c - (r * 1.1) / 4, L4: c - (r * 1.1) / 2 },
  }
}

/** Profil de volume : volume échangé par tranche de prix, point de contrôle (POC) et zone de valeur à 70 %. */
export function volumeProfile(bars: Bar[], bins = 24) {
  if (!bars.length) return { rows: [], poc: null as number | null, vah: null as number | null, val: null as number | null }
  const hi = Math.max(...bars.map((b) => b.h)), lo = Math.min(...bars.map((b) => b.l))
  const step = (hi - lo) / bins || 1
  const rows = Array.from({ length: bins }, (_, i) => ({ price: lo + step * (i + 0.5), vol: 0 }))
  for (const b of bars) {
    const a = Math.max(0, Math.floor((b.l - lo) / step)), z = Math.min(bins - 1, Math.floor((b.h - lo) / step))
    const share = (b.v || 1) / (z - a + 1)
    for (let i = a; i <= z; i++) rows[i].vol += share
  }
  const total = rows.reduce((s, r) => s + r.vol, 0)
  let pocI = 0
  rows.forEach((r, i) => { if (r.vol > rows[pocI].vol) pocI = i })
  let lo2 = pocI, hi2 = pocI, acc = rows[pocI].vol
  while (acc < total * 0.7 && (lo2 > 0 || hi2 < bins - 1)) {
    const down = lo2 > 0 ? rows[lo2 - 1].vol : -1, up = hi2 < bins - 1 ? rows[hi2 + 1].vol : -1
    if (up >= down) acc += rows[++hi2].vol
    else acc += rows[--lo2].vol
  }
  return { rows, poc: rows[pocI].price, vah: rows[hi2].price + step / 2, val: rows[lo2].price - step / 2 }
}

/** Performance sur n bougies, en %. */
export function perf(closes: number[], n: number): number | null {
  if (closes.length <= n) return null
  const a = closes[closes.length - 1 - n]
  return a ? (last(closes) / a - 1) * 100 : null
}

/** Force relative : surperformance en points de % face à un indice de référence sur n bougies. */
export function relStrength(closes: number[], bench: number[], n: number): number | null {
  const a = perf(closes, n), b = perf(bench, n)
  return a == null || b == null ? null : a - b
}

/** Corrélation de Pearson des rendements quotidiens. */
export function correlation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length)
  if (n < 10) return null
  const ra: number[] = [], rb: number[] = []
  for (let i = 1; i < n; i++) {
    const x0 = a[a.length - n + i - 1], x1 = a[a.length - n + i], y0 = b[b.length - n + i - 1], y1 = b[b.length - n + i]
    if (!x0 || !y0) continue
    ra.push(x1 / x0 - 1); rb.push(y1 / y0 - 1)
  }
  const m = (s: number[]) => s.reduce((p, q) => p + q, 0) / s.length
  const ma = m(ra), mb = m(rb)
  let num = 0, da = 0, db = 0
  for (let i = 0; i < ra.length; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2 }
  return da && db ? num / Math.sqrt(da * db) : null
}

export type Signal = { label: string; value: string; vote: 1 | 0 | -1 }
export type Setup = { name: string; detail: string; side: "long" | "short" }

export type TechSummary = {
  price: number
  changePct: number | null
  score: number
  rating: "Haussier fort" | "Haussier" | "Neutre" | "Baissier" | "Baissier fort"
  trend: "Haussière" | "Baissière" | "Sans tendance"
  signals: Signal[]
  setups: Setup[]
  levels: {
    atr: number | null
    atrPct: number | null
    high52: number | null
    low52: number | null
    fromHigh52Pct: number | null
    sma20: number | null
    sma50: number | null
    sma200: number | null
    swingHigh: number | null
    swingLow: number | null
    stopLong: number | null
    stopShort: number | null
  }
  rsi: number | null
  adx: number | null
  volRatio: number | null
  rs3m: number | null
  perf: { d5: number | null; m1: number | null; m3: number | null; m6: number | null; y1: number | null }
}

const ratingOf = (s: number): TechSummary["rating"] => (s >= 0.5 ? "Haussier fort" : s >= 0.15 ? "Haussier" : s > -0.15 ? "Neutre" : s > -0.5 ? "Baissier" : "Baissier fort")
const f2 = (v: number | null, d = 2) => (v == null ? "—" : v.toFixed(d))

/**
 * Synthèse technique sur des bougies journalières : note globale, signaux votants et setups de swing détectés.
 * `bench` : clôtures de l'indice de référence (SPY) alignées en fin de série, pour la force relative.
 */
export function techSummary(bars: Bar[], bench?: number[]): TechSummary | null {
  if (bars.length < 30) return null
  const c = bars.map((b) => b.c), price = last(c)
  const s20 = sma(c, 20), s50 = sma(c, 50), s200 = sma(c, 200), e21 = ema(c, 21)
  const r = rsi(c), m = macd(c), a = atr(bars), bb = bollinger(c), dmi = adx(bars), st = stochastic(bars)
  const vols = bars.map((b) => b.v), v20 = sma(vols, 20)
  const v = {
    s20: lastVal(s20), s50: lastVal(s50), s200: lastVal(s200), e21: lastVal(e21), rsi: lastVal(r), macd: lastVal(m.line), sig: lastVal(m.signal),
    hist: lastVal(m.hist), atr: lastVal(a), adx: lastVal(dmi.adx), pdi: lastVal(dmi.pdi), mdi: lastVal(dmi.mdi), bbw: lastVal(bb.width),
    up: lastVal(bb.upper), lo: lastVal(bb.lower), k: lastVal(st.k), vol: last(vols), v20: lastVal(v20),
  }
  const win = bars.slice(-252)
  const high52 = Math.max(...win.map((b) => b.h)), low52 = Math.min(...win.map((b) => b.l))
  const swing = bars.slice(-20)
  const swingHigh = Math.max(...swing.map((b) => b.h)), swingLow = Math.min(...swing.map((b) => b.l))
  const rs3m = bench ? relStrength(c, bench, 63) : null
  const volRatio = v.v20 ? v.vol / v.v20 : null

  const sig: Signal[] = []
  const vote = (label: string, value: string, x: 1 | 0 | -1) => sig.push({ label, value, vote: x })
  if (v.s20 != null) vote("Cours / MM20", `${f2(((price / v.s20) - 1) * 100, 1)} %`, price > v.s20 ? 1 : -1)
  if (v.s50 != null) vote("Cours / MM50", `${f2(((price / v.s50) - 1) * 100, 1)} %`, price > v.s50 ? 1 : -1)
  if (v.s200 != null) vote("Cours / MM200", `${f2(((price / v.s200) - 1) * 100, 1)} %`, price > v.s200 ? 1 : -1)
  if (v.s50 != null && v.s200 != null) vote("MM50 / MM200", v.s50 > v.s200 ? "croisement haussier" : "croisement baissier", v.s50 > v.s200 ? 1 : -1)
  if (v.rsi != null) vote("RSI 14", f2(v.rsi, 1), v.rsi > 70 ? -1 : v.rsi < 30 ? 1 : v.rsi >= 50 ? 1 : -1)
  if (v.macd != null && v.sig != null) vote("MACD / signal", `${f2(v.macd, 3)} / ${f2(v.sig, 3)}`, v.macd > v.sig ? 1 : -1)
  if (v.adx != null && v.pdi != null && v.mdi != null) vote("ADX 14 (DI+ / DI−)", `${f2(v.adx, 1)} (${f2(v.pdi, 0)} / ${f2(v.mdi, 0)})`, v.adx < 20 ? 0 : v.pdi > v.mdi ? 1 : -1)
  if (v.k != null) vote("Stochastique %K", f2(v.k, 0), v.k > 80 ? -1 : v.k < 20 ? 1 : 0)
  if (v.up != null && v.lo != null) { const pb = (price - v.lo) / (v.up - v.lo || 1); vote("Bollinger %B", f2(pb, 2), pb > 1 ? -1 : pb < 0 ? 1 : 0) }
  if (rs3m != null) vote("Force relative 3 mois / SPY", `${rs3m >= 0 ? "+" : ""}${f2(rs3m, 1)} pts`, rs3m > 0 ? 1 : -1)
  const score = sig.length ? sig.reduce((s, x) => s + x.vote, 0) / sig.length : 0

  const up = v.s50 != null && v.s200 != null && price > v.s50 && v.s50 > v.s200
  const down = v.s50 != null && v.s200 != null && price < v.s50 && v.s50 < v.s200
  const trend: TechSummary["trend"] = up ? "Haussière" : down ? "Baissière" : "Sans tendance"

  const setups: Setup[] = []
  const prev = bars[bars.length - 2]
  if (up && v.s20 != null && v.atr != null && Math.abs(price - v.s20) < v.atr * 0.6 && v.rsi != null && v.rsi < 60)
    setups.push({ name: "Pullback sur MM20 en tendance", detail: "Tendance haussière (cours > MM50 > MM200), retour au contact de la MM20, RSI sous 60.", side: "long" })
  if (price >= high52 * 0.995 && volRatio != null && volRatio > 1.4)
    setups.push({ name: "Cassure du plus haut 52 semaines", detail: `Plus haut annuel atteint avec un volume ${f2(volRatio, 1)} fois la moyenne.`, side: "long" })
  const bbwHist = bb.width.filter((x): x is number => x != null).slice(-120)
  if (v.bbw != null && bbwHist.length > 60 && v.bbw <= Math.min(...bbwHist) * 1.05)
    setups.push({ name: "Compression de volatilité (squeeze)", detail: "Largeur des bandes de Bollinger au plus bas de 6 mois : un mouvement fort se prépare.", side: up ? "long" : down ? "short" : "long" })
  if (up && v.rsi != null && v.rsi < 35)
    setups.push({ name: "Survente en tendance haussière", detail: "RSI sous 35 alors que la tendance de fond reste haussière.", side: "long" })
  if (down && v.rsi != null && v.rsi > 65)
    setups.push({ name: "Surachat en tendance baissière", detail: "RSI au-dessus de 65 dans une tendance de fond baissière.", side: "short" })
  const hPrev = m.hist[m.hist.length - 2]
  if (v.hist != null && hPrev != null && hPrev < 0 && v.hist > 0) setups.push({ name: "Croisement haussier du MACD", detail: "La ligne MACD vient de repasser au-dessus de son signal.", side: "long" })
  if (v.hist != null && hPrev != null && hPrev > 0 && v.hist < 0) setups.push({ name: "Croisement baissier du MACD", detail: "La ligne MACD vient de repasser sous son signal.", side: "short" })
  if (prev && v.s50 != null && prev.c < (s50[s50.length - 2] ?? Infinity) && price > v.s50 && volRatio != null && volRatio > 1.2)
    setups.push({ name: "Reprise de la MM50 avec volume", detail: "Clôture au-dessus de la MM50 après une clôture en dessous, volume supérieur à la moyenne.", side: "long" })
  if (price <= low52 * 1.005) setups.push({ name: "Plus bas 52 semaines", detail: "Le cours touche son plus bas annuel : prudence à l'achat.", side: "short" })

  return {
    price,
    changePct: c.length > 1 ? (price / c[c.length - 2] - 1) * 100 : null,
    score,
    rating: ratingOf(score),
    trend,
    signals: sig,
    setups,
    levels: {
      atr: v.atr, atrPct: v.atr != null ? (v.atr / price) * 100 : null, high52, low52, fromHigh52Pct: (price / high52 - 1) * 100,
      sma20: v.s20, sma50: v.s50, sma200: v.s200, swingHigh, swingLow,
      stopLong: v.atr != null ? Math.min(swingLow, price - 1.5 * v.atr) : null,
      stopShort: v.atr != null ? Math.max(swingHigh, price + 1.5 * v.atr) : null,
    },
    rsi: v.rsi,
    adx: v.adx,
    volRatio,
    rs3m,
    perf: { d5: perf(c, 5), m1: perf(c, 21), m3: perf(c, 63), m6: perf(c, 126), y1: perf(c, 252) },
  }
}

/** Taille de position : unités à acheter pour risquer `riskAmount` entre l'entrée et le stop. */
export function positionSize(riskAmount: number, entry: number, stop: number, unitValue = 1): number {
  const perUnit = Math.abs(entry - stop) * unitValue
  return perUnit > 0 ? Math.floor(riskAmount / perUnit) : 0
}
