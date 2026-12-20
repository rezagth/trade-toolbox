import "server-only"
import { cached } from "./sources"
import { yahooAuthJson } from "./yahoo-auth"
import { getOptionSnap, wantSnapshot } from "./snapshots"
import { closesOf, getBars, mapLimit, yahooDailyRaw } from "./market"
import { kvGet, kvPut } from "./kv"
import { resolveSymbol } from "./symbols"
import { analyzeChain, ivRank, OPTION_PROXY, parseYahooOptions, pickExpiries, realizedVol, VOL_BOARD } from "./options-calc"

const M = 60_000

/** Indices de volatilité publiés par le CBOE pour certains sous-jacents (historique d'un an via Yahoo). */
const VOL_INDEX: Record<string, string> = {
  SPX: "^VIX", US500: "^VIX", NAS100: "^VXN", XAUUSD: "^GVZ", USOIL: "^OVX", UKOIL: "^OVX",
  AAPL: "^VXAPL", AMZN: "^VXAZN", GOOGL: "^VXGOG", GS: "^VXGS",
}

type YOpt = { optionChain?: { result?: (Parameters<typeof parseYahooOptions>[0][number] & { expirationDates?: number[] })[]; error?: unknown } }
/** Ticker Yahoo du sous-jacent d'options (« _SPX » → « ^SPX »). */
const yTicker = (t: string) => (t.startsWith("_") ? `^${t.slice(1)}` : t.replace(".", "-"))

type YRes = Parameters<typeof parseYahooOptions>[0]
const SNAP_MAX = 4 * 86_400_000

/** Accès direct à Yahoo (souvent refusé aux serveurs Vercel) : quelques échéances choisies. */
async function liveChain(t: string, light: boolean): Promise<YRes> {
  const yt = encodeURIComponent(yTicker(t))
  const first = await yahooAuthJson<YOpt>(`/v7/finance/options/${yt}`)
  const r0 = first.optionChain?.result?.[0]
  if (!r0?.expirationDates?.length) throw new Error(`Pas d'options cotées pour ${yTicker(t)}`)
  const picks = light ? pickExpiries(r0.expirationDates, Date.now(), 1, [30, 90]) : pickExpiries(r0.expirationDates)
  const first0 = r0.options?.[0]?.expirationDate
  const rest = await mapLimit(picks.filter((d) => d !== first0), 2, (d) => yahooAuthJson<YOpt>(`/v7/finance/options/${yt}?date=${d}`).then((j) => j.optionChain?.result?.[0] ?? null).catch(() => null))
  return [r0, ...rest.filter((x): x is NonNullable<typeof x> => !!x)]
}

/**
 * Chaîne d'options différée, analysée puis gardée. Source : relevé du job GitHub (yfinance) s'il a moins de 4 jours,
 * sinon accès direct à Yahoo, sinon le dernier relevé connu.
 */
async function chainAnalysis(t: string, light = false) {
  return cached("yoptions", `chain:${t}:${light ? 1 : 0}`, (light ? 60 : 20) * M, async () => {
    const yt = yTicker(t)
    void wantSnapshot("opt", yt)
    const snap = await getOptionSnap<YRes>(yt)
    let results: YRes | null = null, asOf = Date.now(), origin = "Yahoo (direct)"
    if (snap && Date.now() - snap.at < SNAP_MAX) { results = snap.data; asOf = snap.at; origin = "Yahoo (relevé GitHub)" }
    else {
      try { results = await liveChain(t, light) } catch (e) {
        if (!snap) throw new Error(`${(e as Error).message}. Le relevé GitHub (job market-snapshot) n'a pas encore couvert ${yt} : il le fera au prochain passage.`)
        results = snap.data; asOf = snap.at; origin = "Yahoo (relevé GitHub ancien)"
      }
    }
    const ch = parseYahooOptions(results, t)
    if (!ch) throw new Error(`Chaîne d'options vide pour ${yt}`)
    return { ...analyzeChain({ ...ch, asOf: new Date(asOf).toISOString() }), origin }
  }, { valid: (v) => v.term.length > 0 })
}

/** Historique maison de la volatilité implicite 30 jours (une valeur par jour), pour son rang sur un an. */
async function recordIv(key: string, iv: number | null) {
  const k = `ivh:v1:${key}`
  const hist = (await kvGet<Record<string, number>>(k).catch(() => null)) ?? {}
  if (iv != null && iv > 0) {
    const day = new Date().toISOString().slice(0, 10)
    if (hist[day] !== iv) {
      hist[day] = iv
      const keep = Object.keys(hist).sort().slice(-260)
      await kvPut(k, Object.fromEntries(keep.map((d) => [d, hist[d]]))).catch(() => {})
    }
  }
  return Object.entries(hist).sort().map(([, v]) => v)
}

export function optionTicker(symbol: string): { cboe: string; label: string; inverse?: boolean } | null {
  const r = resolveSymbol(symbol)
  if (!r) return null
  if (OPTION_PROXY[r.symbol]) return OPTION_PROXY[r.symbol]
  if (r.cls === "action" || r.cls === "etf") return { cboe: r.symbol, label: `options sur ${r.symbol}` }
  return null
}

export async function getOptions(symbol: string) {
  const r = resolveSymbol(symbol)
  const proxy = optionTicker(symbol)
  if (!r || !proxy) throw new Error(`Pas d'options cotées pour ${symbol} ni pour un ETF équivalent.`)
  const [a, bars, vix] = await Promise.all([
    chainAnalysis(proxy.cboe),
    getBars(proxy.cboe.startsWith("_") ? r.symbol : proxy.cboe, "1d").catch(() => null),
    VOL_INDEX[r.symbol] ? yahooDailyRaw(VOL_INDEX[r.symbol]).catch(() => null) : Promise.resolve(null),
  ])
  const closes = bars ? closesOf(bars) : []
  const rv20 = realizedVol(closes, 20), rv60 = realizedVol(closes, 60)
  // Rang : indice de volatilité officiel s'il existe (1 an d'historique), sinon notre propre relevé quotidien.
  const own = await recordIv(proxy.cboe, a.iv30)
  const hist = vix?.length ? vix.map((x) => x.c / 100) : own
  const rank = a.iv30 != null ? ivRank(hist, vix?.length ? vix.at(-1)!.c / 100 : a.iv30) : { rank: null, pct: null }
  return {
    symbol: r.symbol, proxy, ...a,
    rv20, rv60, ivRv: a.iv30 != null && rv20 != null ? a.iv30 - rv20 : null,
    rank, rankSource: vix?.length ? `${VOL_INDEX[r.symbol]} sur un an` : own.length >= 10 ? `relevé du terminal (${own.length} jours)` : null,
    note: "Chaînes d'options différées (Yahoo) ; hors séance, la volatilité implicite est recalculée à partir des derniers prix. Gamma des teneurs de marché : hypothèse usuelle (ils ont acheté les calls et vendu les puts des clients) ; un gamma positif freine les mouvements, un gamma négatif les amplifie.",
  }
}

/** Indices de volatilité : structure par terme du VIX, volatilité de la volatilité, skew, taux, matières premières. */
const VOL_TICKERS: [string, string][] = [
  ["^VIX9D", "VIX 9 jours"], ["^VIX", "VIX 30 jours"], ["^VIX3M", "VIX 3 mois"], ["^VIX6M", "VIX 6 mois"],
  ["^VVIX", "Volatilité du VIX (VVIX)"], ["^SKEW", "Indice SKEW (risque extrême)"], ["^MOVE", "MOVE (volatilité des taux US)"],
  ["^VXN", "Nasdaq 100 (VXN)"], ["^OVX", "Pétrole (OVX)"], ["^GVZ", "Or (GVZ)"],
]

export async function getVolBoard() {
  const [indices, board] = await Promise.all([
    mapLimit(VOL_TICKERS, 4, async ([t, label]) => {
      const s = await yahooDailyRaw(t).catch(() => [] as { t: number; c: number }[])
      const v = s.map((x) => x.c), last = v.at(-1) ?? null
      return {
        ticker: t, label, value: last,
        ch5d: v.length > 5 && last != null ? last - v.at(-6)! : null,
        pct1y: last != null && v.length > 50 ? (v.filter((x) => x <= last).length / v.length) * 100 : null,
        spark: v.slice(-120),
      }
    }),
    mapLimit(VOL_BOARD, 3, async (b) => {
      const a = await chainAnalysis(b.cboe, true).catch(() => null)
      const bars = await getBars(b.cboe, "1d").catch(() => null)
      const rv = bars ? realizedVol(closesOf(bars), 20) : null
      const own = await recordIv(b.cboe, a?.iv30 ?? null)
      return {
        ...b, iv30: a?.iv30 ?? null, rv20: rv, ivRv: a?.iv30 != null && rv != null ? a.iv30 - rv : null,
        skew: a?.ref?.skew25 ?? null, slope: a?.slope ?? null, putCall: a?.putCallVol ?? null,
        pct: a?.iv30 != null && own.length >= 10 ? ivRank(own, a.iv30).pct : null,
      }
    }),
  ])
  const by = Object.fromEntries(indices.map((x) => [x.ticker, x.value]))
  const curve = [["9 j", by["^VIX9D"]], ["1 mois", by["^VIX"]], ["3 mois", by["^VIX3M"]], ["6 mois", by["^VIX6M"]]].filter(([, v]) => v != null) as [string, number][]
  const ratio = by["^VIX"] && by["^VIX3M"] ? by["^VIX"]! / by["^VIX3M"]! : null
  return {
    indices, board, curve,
    vixRatio: ratio,
    regime: ratio == null ? null : ratio > 1 ? "Inversion (stress : la volatilité proche dépasse la lointaine)" : ratio > 0.9 ? "Courbe plate (vigilance)" : "Contango normal (marché calme)",
    note: "Indices du CBOE et de l'ICE via Yahoo ; volatilités implicites 30 jours tirées des chaînes d'options différées (Yahoo). Prime de volatilité = implicite moins réalisée sur 20 séances : positive, les options sont chères face aux mouvements récents.",
  }
}

/**
 * Relevé quotidien de la volatilité implicite des grands sous-jacents (une fois par jour au plus),
 * pour que leur rang sur un an se construise même quand l'écran n'est pas ouvert. Appelé par la tâche planifiée.
 */
export async function recordDailyIv() {
  const day = new Date().toISOString().slice(0, 10)
  const list = ["SPX", "NAS100", "RUT", "XAUUSD", "USOIL", "EURUSD", "USDJPY", "US10Y", "BTCUSD"]
  let done = 0, skipped = 0
  for (const s of list) {
    const p = optionTicker(s)
    if (!p) continue
    const hist = await kvGet<Record<string, number>>(`ivh:v1:${p.cboe}`).catch(() => null)
    if (hist?.[day] != null) { skipped++; continue }
    await getOptions(s).then(() => { done++ }, () => {})
  }
  return { done, skipped }
}
