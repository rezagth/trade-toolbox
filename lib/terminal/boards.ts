import "server-only"
import { atr, correlation, lastVal, perf, pivots, relStrength, sma, techSummary, volumeProfile, vwap, type Bar } from "./indicators"
import { closesOf, getBars, mapLimit, type Timeframe } from "./market"
import { SECTOR_ETFS, UNIVERSE, isEquity, resolveSymbol, sectorOf } from "./symbols"

const BENCH = "SPY"

/** Synthèse technique d'un symbole : note, signaux, setups de swing, niveaux, pivots et profil de volume. */
export async function getTech(symbol: string) {
  const info = resolveSymbol(symbol)
  const [daily, weekly, bench] = await Promise.all([getBars(symbol, "1d"), getBars(symbol, "1wk"), isEquity(info) ? getBars(BENCH, "1d") : Promise.resolve(null)])
  const summary = techSummary(daily.bars, bench ? closesOf(bench) : undefined)
  const weeklySummary = techSummary(weekly.bars)
  const d = daily.bars, w = weekly.bars
  const prevDay = d.at(-2), prevWeek = w.at(-2)
  const vp = volumeProfile(d.slice(-63), 30)
  return {
    symbol: daily.symbol, name: daily.name, cls: daily.cls, source: daily.source, error: daily.error, decimals: info?.decimals ?? 2,
    summary,
    weekly: weeklySummary ? { rating: weeklySummary.rating, trend: weeklySummary.trend, score: weeklySummary.score, rsi: weeklySummary.rsi } : null,
    pivots: { daily: prevDay ? pivots(prevDay) : null, weekly: prevWeek ? pivots(prevWeek) : null },
    profile: { poc: vp.poc, vah: vp.vah, val: vp.val, rows: vp.rows },
    sector: info && isEquity(info) ? sectorOf(info.symbol) : null,
  }
}

/** Tableau de bord intraday (day trading) : gap, plage du jour face à l'ADR, VWAP, range d'ouverture, niveaux de la veille. */
export async function getIntraday(symbol: string, tf: Timeframe = "5m") {
  const info = resolveSymbol(symbol)
  const [intra, daily] = await Promise.all([getBars(symbol, tf), getBars(symbol, "1d")])
  const bars = intra.bars, d = daily.bars
  if (!bars.length || d.length < 15) return { symbol: intra.symbol, source: intra.source, error: intra.error ?? daily.error ?? "Données insuffisantes", decimals: info?.decimals ?? 2 }
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const today = day(bars.at(-1)!.t)
  const session = bars.filter((b) => day(b.t) === today)
  const prev = d.filter((b) => day(b.t) < today).at(-1) ?? d.at(-2)!
  const hi = Math.max(...session.map((b) => b.h)), lo = Math.min(...session.map((b) => b.l))
  const last = session.at(-1)!.c, open = session[0].o
  const adrBars = d.filter((b) => day(b.t) < today).slice(-14)
  const adr = adrBars.reduce((s, b) => s + (b.h - b.l), 0) / (adrBars.length || 1)
  const stepMin = (bars[1]?.t - bars[0]?.t) / 60 || 5
  const orN = Math.max(1, Math.round(30 / stepMin))
  const or = session.slice(0, orN)
  const vw = vwap(session).at(-1) as number
  const sessionVol = session.reduce((s, b) => s + b.v, 0)
  const prevDays = [...new Set(bars.map((b) => day(b.t)))].filter((x) => x < today).slice(-10)
  const avgVolSameTime = prevDays.length
    ? prevDays.reduce((s, dd) => s + bars.filter((b) => day(b.t) === dd).slice(0, session.length).reduce((a, b) => a + b.v, 0), 0) / prevDays.length
    : null
  const a = lastVal(atr(d.filter((b) => day(b.t) < today)))
  return {
    symbol: intra.symbol, name: intra.name, source: intra.source, decimals: info?.decimals ?? 2, date: today, tf,
    last, open, high: hi, low: lo,
    gapPct: ((open / prev.c) - 1) * 100,
    changePct: ((last / prev.c) - 1) * 100,
    rangeUsedPct: adr ? ((hi - lo) / adr) * 100 : null,
    adr, atr: a,
    vwap: vw, vsVwapPct: ((last / vw) - 1) * 100,
    openingRange: or.length ? { minutes: Math.round(orN * stepMin), high: Math.max(...or.map((b) => b.h)), low: Math.min(...or.map((b) => b.l)) } : null,
    prevDay: { high: prev.h, low: prev.l, close: prev.c },
    pivots: pivots(prev),
    relVolume: avgVolSameTime ? sessionVol / avgVolSameTime : null,
    bias: last > vw && last > open ? "Acheteurs aux commandes (au-dessus du VWAP et de l'ouverture)" : last < vw && last < open ? "Vendeurs aux commandes (sous le VWAP et l'ouverture)" : "Séance indécise autour du VWAP",
  }
}

/** Tableau risk-on / risk-off : signaux de marché croisés. */
export async function getRisk() {
  const syms = ["SPX", "VIX", "DXY", "AUDJPY", "XAUUSD", "COPPER", "US10Y", "BTCUSD", "HYG", "TLT"]
  const data = Object.fromEntries((await mapLimit(syms, 5, async (s) => [s, await getBars(s, "1d")] as const)).map(([s, r]) => [s, r]))
  const c = (s: string) => closesOf(data[s])
  const sig: { label: string; detail: string; vote: 1 | 0 | -1 }[] = []
  const add = (label: string, ok: boolean | null, detail: string, invert = false) => {
    if (ok == null) return
    sig.push({ label, detail, vote: (ok !== invert ? 1 : -1) as 1 | -1 })
  }
  const spx = c("SPX"), sm = lastVal(sma(spx, 50)), sm200 = lastVal(sma(spx, 200))
  if (spx.length && sm) add("S&P 500 au-dessus de sa MM50", spx.at(-1)! > sm, `${fmt(((spx.at(-1)! / sm) - 1) * 100)} % de la MM50`)
  if (spx.length && sm200) add("S&P 500 au-dessus de sa MM200", spx.at(-1)! > sm200, `${fmt(((spx.at(-1)! / sm200) - 1) * 100)} % de la MM200`)
  const vix = c("VIX")
  if (vix.length > 5) add("VIX sous 20 et en baisse sur 5 jours", vix.at(-1)! < 20 && vix.at(-1)! <= vix.at(-6)!, `VIX ${vix.at(-1)!.toFixed(2)} (5 j : ${fmt(perf(vix, 5))} %)`)
  const one = (s: string) => perf(c(s), 21)
  const dxy = one("DXY"); if (dxy != null) add("Dollar en baisse sur 1 mois", dxy < 0, `DXY ${fmt(dxy)} % sur 1 mois`)
  const aj = one("AUDJPY"); if (aj != null) add("AUD/JPY en hausse sur 1 mois", aj > 0, `${fmt(aj)} % sur 1 mois (baromètre du carry)`)
  const cu = c("COPPER"), au = c("XAUUSD")
  if (cu.length > 22 && au.length > 22) {
    const r = (cu.at(-1)! / au.at(-1)!) / (cu.at(-22)! / au.at(-22)!) - 1
    add("Ratio cuivre / or en hausse", r > 0, `${fmt(r * 100)} % sur 1 mois (croissance contre refuge)`)
  }
  const hyg = one("HYG"), tlt = one("TLT")
  if (hyg != null && tlt != null) add("High yield meilleur que les Treasuries", hyg > tlt, `HYG ${fmt(hyg)} % contre TLT ${fmt(tlt)} % sur 1 mois`)
  const btc = one("BTCUSD"); if (btc != null) add("Bitcoin en hausse sur 1 mois", btc > 0, `${fmt(btc)} % sur 1 mois`)
  const score = sig.length ? sig.reduce((s, x) => s + x.vote, 0) / sig.length : 0
  return {
    score,
    regime: score > 0.25 ? "Risk-on" : score < -0.25 ? "Risk-off" : "Neutre",
    signals: sig,
    sources: Object.fromEntries(syms.map((s) => [s, data[s].source])),
  }
}

const fmt = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}`)

/** Rotation sectorielle : performances des ETF sectoriels et position façon RRG face au S&P 500. */
export async function getSectors() {
  const spy = await getBars(BENCH, "1d")
  const sb = closesOf(spy)
  const rows = await mapLimit(SECTOR_ETFS, 5, async (e) => {
    const r = await getBars(e.symbol, "1d")
    const cl = closesOf(r)
    const rs3 = relStrength(cl, sb, 63), rs1 = relStrength(cl, sb, 21)
    const mom = rs1 != null && rs3 != null ? rs1 - rs3 / 3 : null
    const quadrant = rs3 == null || mom == null ? null : rs3 >= 0 ? (mom >= 0 ? "En tête" : "S'essouffle") : mom >= 0 ? "Se redresse" : "À la traîne"
    return { ...e, source: r.source, price: cl.at(-1) ?? null, d1: perf(cl, 1), w1: perf(cl, 5), m1: perf(cl, 21), m3: perf(cl, 63), m6: perf(cl, 126), rs3, rs1, mom, quadrant }
  })
  return { bench: { symbol: BENCH, d1: perf(sb, 1), w1: perf(sb, 5), m1: perf(sb, 21), m3: perf(sb, 63), m6: perf(sb, 126) }, sectors: rows }
}

export type ScreenRow = {
  symbol: string; sector: string | null; price: number | null; changePct: number | null; rating: string; score: number; trend: string
  rsi: number | null; adx: number | null; atrPct: number | null; volRatio: number | null; rs3m: number | null; m1: number | null; m3: number | null
  fromHigh: number | null; aboveSma50: boolean; aboveSma200: boolean; setups: string[]; source: string | null
}

export const PRESETS: Record<string, { label: string; test: (r: ScreenRow) => boolean }> = {
  all: { label: "Tout l'univers", test: () => true },
  momentum: { label: "Momentum (tendance + force relative)", test: (r) => r.trend === "Haussière" && (r.rs3m ?? 0) > 0 && (r.fromHigh ?? -99) > -15 },
  pullback: { label: "Pullback en tendance", test: (r) => r.setups.some((s) => s.startsWith("Pullback")) || (r.trend === "Haussière" && (r.rsi ?? 100) < 50) },
  breakout: { label: "Cassure du plus haut 52 semaines", test: (r) => (r.fromHigh ?? -99) > -2 && (r.volRatio ?? 0) > 1.2 },
  squeeze: { label: "Compression de volatilité", test: (r) => r.setups.some((s) => s.startsWith("Compression")) },
  oversold: { label: "Survente (RSI < 35)", test: (r) => (r.rsi ?? 100) < 35 },
  weak: { label: "Faiblesse relative (pour vendre)", test: (r) => r.trend === "Baissière" && (r.rs3m ?? 0) < 0 },
}

/** Screener swing sur l'univers des grandes valeurs US. */
export async function getScreener(preset = "all") {
  const spy = await getBars(BENCH, "1d")
  const sb = closesOf(spy)
  const symbols = Object.values(UNIVERSE).flat()
  const rows = (await mapLimit(symbols, 6, async (s): Promise<ScreenRow | null> => {
    const r = await getBars(s, "1d")
    const t = techSummary(r.bars, sb)
    if (!t) return null
    return {
      symbol: r.symbol, sector: sectorOf(r.symbol), price: t.price, changePct: t.changePct, rating: t.rating, score: t.score, trend: t.trend,
      rsi: t.rsi, adx: t.adx, atrPct: t.levels.atrPct, volRatio: t.volRatio, rs3m: t.rs3m, m1: t.perf.m1, m3: t.perf.m3,
      fromHigh: t.levels.fromHigh52Pct, aboveSma50: t.levels.sma50 != null && t.price > t.levels.sma50, aboveSma200: t.levels.sma200 != null && t.price > t.levels.sma200,
      setups: t.setups.map((x) => x.name), source: r.source,
    }
  })).filter((x): x is ScreenRow => !!x)
  const p = PRESETS[preset] ?? PRESETS.all
  return { preset, label: p.label, presets: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label])), total: rows.length, rows: rows.filter(p.test).sort((a, b) => (b.rs3m ?? -99) - (a.rs3m ?? -99)) }
}

/** Matrice de corrélation des rendements journaliers (60 ou 120 séances). */
export async function getCorrelation(symbols: string[], window = 60) {
  const list = symbols.slice(0, 12)
  const data = await mapLimit(list, 5, async (s) => ({ s, c: closesOf(await getBars(s, "1d")).slice(-(window + 1)) }))
  const matrix = data.map((a) => data.map((b) => (a.s === b.s ? 1 : correlation(a.c, b.c))))
  return { symbols: data.map((d) => resolveSymbol(d.s)?.symbol ?? d.s), window, matrix }
}

export type { Bar }
