import "server-only"
import { closesOf, getBars, mapLimit, type Timeframe } from "./market"
import { fredSeries } from "./macro"
import { getFxFundamentals } from "./fxgeo"
import { resolveSymbol } from "./symbols"
import { cached, fetchJson } from "./sources"
import { yahooAuthJson } from "./yahoo-auth"
import { getConsensusSnap, wantSnapshot } from "./snapshots"
import { align, factorScores, pairAnalysis, priceFactors, relativeStrength, timeframeState, toMonthly, type FactorRow } from "./pro-calc"
import type { Bar } from "./indicators"

const H = 3_600_000
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)

// ─── Facteurs cross-asset ───────────────────────────────────────────────────
export const FACTOR_UNIVERSE: Record<string, string[]> = {
  Forex: ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "NZDUSD", "USDCAD", "USDCHF"],
  Indices: ["SPX", "NAS100", "RUT", "GER40", "FRA40", "UK100", "JP225", "HK50", "AUS200"],
  "Matières premières": ["XAUUSD", "XAGUSD", "USOIL", "NATGAS", "COPPER", "WHEAT", "CORN", "SOYBEAN"],
  Obligations: ["TLT", "IEF", "HYG", "LQD", "EMB"],
  Crypto: ["BTCUSD", "ETHUSD", "SOLUSD"],
}

export async function getFactors() {
  const all = Object.entries(FACTOR_UNIVERSE).flatMap(([cls, ss]) => ss.map((s) => ({ s, cls })))
  const rows = (await mapLimit(all, 4, async ({ s, cls }): Promise<FactorRow | null> => {
    const b = await getBars(s, "1d").catch(() => null)
    if (!b || b.bars.length < 120) return null
    const f = priceFactors(closesOf(b))
    let carry: number | null = null, value: number | null = null
    if (cls === "Forex") {
      const x = await getFxFundamentals(s).catch(() => null)
      carry = x?.carryAnnual ?? null
      value = x?.pppDeviation != null ? -x.pppDeviation : null
    }
    return { symbol: s, cls, ...f, carry, value }
  })).filter((r): r is FactorRow => !!r)
  // Scores standardisés à l'intérieur de chaque classe d'actifs : on compare ce qui est comparable.
  const byClass = Object.keys(FACTOR_UNIVERSE).map((cls) => ({ cls, rows: factorScores(rows.filter((r) => r.cls === cls)) }))
  return {
    byClass,
    note: "Momentum 12 mois (hors dernier mois) et 3 mois, tendance (écart à la moyenne 200 jours), volatilité 60 jours (basse = bon score), portage (écart de taux directeurs) et valeur (écart à la parité de pouvoir d'achat) pour le forex. Scores standardisés dans chaque classe ; le composite est leur moyenne. Une photographie des primes de risque, pas une recommandation.",
  }
}

// ─── Paires ─────────────────────────────────────────────────────────────────
async function dated(sym: string) {
  const b = await getBars(sym, "1d")
  return b.bars.map((x) => ({ d: day(x.t), c: x.c }))
}

export async function getPair(a: string, b: string) {
  const ra = resolveSymbol(a), rb = resolveSymbol(b)
  if (!ra || !rb) throw new Error("Symbole inconnu")
  const [da, db] = await Promise.all([dated(ra.symbol), dated(rb.symbol)])
  const rows = align(da, db).slice(-756)
  const p = pairAnalysis(rows)
  if (!p) throw new Error("Historique commun trop court (au moins 120 séances).")
  return { a: ra.symbol, b: rb.symbol, ...p }
}

export const PAIR_PRESETS: [string, string][] = [
  ["XAUUSD", "XAGUSD"], ["SPX", "NAS100"], ["GER40", "FRA40"], ["USOIL", "UKOIL"], ["AUDUSD", "NZDUSD"], ["EURUSD", "GBPUSD"],
  ["EURUSD", "USDCHF"], ["CORN", "WHEAT"], ["KO", "PEP"], ["XOM", "CVX"], ["V", "MA"], ["HD", "LOW"], ["GOOGL", "META"], ["JPM", "BAC"], ["MSFT", "AAPL"], ["TLT", "IEF"],
]

export async function getPairScan() {
  const rows = await mapLimit(PAIR_PRESETS, 4, async ([a, b]) => {
    const p = await getPair(a, b).catch(() => null)
    if (!p) return null
    const { chart: _c, ...rest } = p
    return rest
  })
  return { rows: rows.filter((r): r is NonNullable<typeof r> => !!r).sort((x, y) => (x.adf ?? 0) - (y.adf ?? 0)) }
}

// ─── Confluence multi-unités de temps ───────────────────────────────────────
const MTF: { tf: Timeframe | "1mo"; label: string }[] = [
  { tf: "15m", label: "15 min" }, { tf: "1h", label: "1 h" }, { tf: "4h", label: "4 h" }, { tf: "1d", label: "Jour" }, { tf: "1wk", label: "Semaine" }, { tf: "1mo", label: "Mois" },
]

export async function getMtf(sym: string) {
  const r = resolveSymbol(sym)
  if (!r) throw new Error("Symbole inconnu")
  const rows = await mapLimit(MTF, 3, async ({ tf, label }) => {
    let bars: Bar[] = []
    if (tf === "1mo") bars = toMonthly((await getBars(r.symbol, "1wk").catch(() => null))?.bars ?? [])
    else bars = (await getBars(r.symbol, tf).catch(() => null))?.bars ?? []
    return { tf, label, state: timeframeState(bars) }
  })
  const valid = rows.filter((x) => x.state)
  const up = valid.filter((x) => x.state!.trend === "haussière").length, down = valid.filter((x) => x.state!.trend === "baissière").length
  return {
    symbol: r.symbol, name: r.name, decimals: r.decimals, rows,
    agreement: valid.length ? { up, down, neutral: valid.length - up - down, of: valid.length } : null,
    summary: !valid.length ? null : up === valid.length ? "Toutes les unités de temps sont haussières" : down === valid.length ? "Toutes les unités de temps sont baissières" : up >= valid.length - 1 ? "Quasi-alignement haussier" : down >= valid.length - 1 ? "Quasi-alignement baissier" : "Unités de temps en désaccord",
  }
}

// ─── Force relative ─────────────────────────────────────────────────────────
export async function getRelStrength(a: string, b?: string) {
  const ra = resolveSymbol(a)
  if (!ra) throw new Error("Symbole inconnu")
  const bench = b ? resolveSymbol(b)?.symbol : ra.cls === "forex" ? "DXY" : ra.cls === "crypto" ? "NAS100" : ra.cls === "matiere" ? "SPX" : ra.symbol === "SPX" ? "GER40" : "SPX"
  if (!bench) throw new Error("Référence inconnue")
  const [da, db] = await Promise.all([dated(ra.symbol), dated(bench)])
  const rs = relativeStrength(align(da, db).slice(-756))
  if (!rs) throw new Error("Historique commun trop court.")
  return { a: ra.symbol, b: bench, ...rs }
}

// ─── Estimation en temps réel de la croissance ──────────────────────────────
export async function getNowcast() {
  const [gdpnow, gdp, wei, cfnai, cfnaiMa, stlfsi] = await Promise.all([
    fredSeries("GDPNOW", "2014-01-01"), fredSeries("A191RL1Q225SBEA", "2014-01-01"), fredSeries("WEI", "2018-01-01"),
    fredSeries("CFNAI", "2015-01-01"), fredSeries("CFNAIMA3", "2015-01-01"), fredSeries("STLFSI4", "2018-01-01"),
  ])
  const last = <T,>(a: T[]) => a.at(-1) ?? null
  return {
    gdpnow: last(gdpnow), gdpnowPrev: gdpnow.at(-2) ?? null, gdp: last(gdp),
    wei: last(wei), wei4: wei.length >= 4 ? wei.slice(-4).reduce((s, o) => s + o.value, 0) / 4 : null,
    cfnai: last(cfnai), cfnaiMa: last(cfnaiMa), stlfsi: last(stlfsi),
    charts: {
      gdp: gdp.slice(-40), gdpnow: gdpnow.slice(-40), wei: wei.slice(-260), cfnaiMa: cfnaiMa.slice(-120),
    },
    note: "GDPNow (Fed d'Atlanta) : estimation de la croissance du trimestre en cours, annualisée, mise à jour après chaque statistique. Indice économique hebdomadaire (Fed de New York) : croissance sur un an du PIB estimée chaque semaine. CFNAI (Fed de Chicago) : 85 indicateurs d'activité, moyenne 3 mois sous −0,7 = signal historique de récession. Stress financier (Fed de Saint-Louis) : 0 = normal.",
  }
}

// ─── Consensus des analystes (Nasdaq, gratuit) ──────────────────────────────
const NASDAQ_HEADERS = { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", Accept: "application/json, text/plain, */*", Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" }
const toNum = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  if (typeof v !== "string") return null
  const s = v.replace(/[$,%\s]/g, "").replace(/^\((.*)\)$/, "-$1")
  if (!s || s === "N/A" || s === "--") return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
type Rows = Record<string, unknown>[]
const rowsOf = (x: unknown): Rows => (Array.isArray((x as { rows?: unknown })?.rows) ? ((x as { rows: Rows }).rows) : [])

async function nasdaq(path: string) {
  const j = await fetchJson<{ data?: unknown; status?: { rCode?: number } }>(`https://api.nasdaq.com/api/analyst/${path}`, 6000, NASDAQ_HEADERS)
  return j?.data ?? null
}

type YRaw = { raw?: number } | undefined
const rv = (x: YRaw) => (typeof x?.raw === "number" && Number.isFinite(x.raw) ? x.raw : null)
type YSummary = { quoteSummary?: { result?: {
  earningsTrend?: { trend?: { period?: string; endDate?: string; earningsEstimate?: { avg?: YRaw; low?: YRaw; high?: YRaw; numberOfAnalysts?: YRaw }; epsRevisions?: { upLast30days?: YRaw; downLast30days?: YRaw } }[] }
  earningsHistory?: { history?: { quarter?: { fmt?: string }; epsActual?: YRaw; epsEstimate?: YRaw; surprisePercent?: YRaw }[] }
  financialData?: { targetMeanPrice?: YRaw; targetHighPrice?: YRaw; targetLowPrice?: YRaw }
  recommendationTrend?: { trend?: { strongBuy?: number; buy?: number; hold?: number; sell?: number; strongSell?: number }[] }
}[] } }

/** Repli : modules du résumé Yahoo (tendance des estimations, historique des surprises, objectifs, recommandations). */
async function yahooConsensus(symbol: string) {
  const j = await yahooAuthJson<YSummary>(`/v10/finance/quoteSummary/${encodeURIComponent(symbol.replace(".", "-"))}?modules=earningsTrend,earningsHistory,financialData,recommendationTrend`)
  const r = j.quoteSummary?.result?.[0]
  if (!r) throw new Error("Yahoo : pas de consensus")
  const label: Record<string, string> = { "0q": "Trimestre en cours", "+1q": "Trimestre suivant", "0y": "Exercice en cours", "+1y": "Exercice suivant" }
  const map = (t: NonNullable<NonNullable<typeof r.earningsTrend>["trend"]>[number]) => ({
    period: `${label[t.period ?? ""] ?? t.period} (${t.endDate ?? "—"})`, eps: rv(t.earningsEstimate?.avg), high: rv(t.earningsEstimate?.high), low: rv(t.earningsEstimate?.low),
    n: rv(t.earningsEstimate?.numberOfAnalysts), up: rv(t.epsRevisions?.upLast30days), down: rv(t.epsRevisions?.downLast30days),
  })
  const tr = r.earningsTrend?.trend ?? []
  const rec = r.recommendationTrend?.trend?.[0]
  return {
    symbol, source: "Yahoo Finance (consensus Refinitiv/LSEG), révisions sur 30 jours",
    quarterly: tr.filter((t) => t.period?.endsWith("q")).map(map),
    yearly: tr.filter((t) => t.period?.endsWith("y")).map(map),
    surprises: (r.earningsHistory?.history ?? []).slice().reverse().map((h) => ({ period: h.quarter?.fmt ?? "", date: "", eps: rv(h.epsActual), consensus: rv(h.epsEstimate), surprisePct: rv(h.surprisePercent) != null ? rv(h.surprisePercent)! * 100 : null })),
    target: { mean: rv(r.financialData?.targetMeanPrice), high: rv(r.financialData?.targetHighPrice), low: rv(r.financialData?.targetLowPrice), buy: rec ? (rec.strongBuy ?? 0) + (rec.buy ?? 0) : null, hold: rec?.hold ?? null, sell: rec ? (rec.sell ?? 0) + (rec.strongSell ?? 0) : null },
  }
}

export async function getConsensus(sym: string) {
  const r = resolveSymbol(sym)
  if (!r || (r.cls !== "action" && r.cls !== "etf")) throw new Error("Consensus disponible pour les actions américaines.")
  return cached("nasdaq", `consensus:${r.symbol}`, 6 * H, async () => {
    // Relevé du job GitHub (yfinance) s'il a moins de 3 jours : Nasdaq et Yahoo refusent souvent les serveurs.
    const ys = r.symbol.replace(".", "-")
    void wantSnapshot("est", ys)
    const snap = await getConsensusSnap<Awaited<ReturnType<typeof yahooConsensus>>>(ys)
    if (snap && Date.now() - snap.at < 3 * 86_400_000) return { ...snap.data, symbol: r.symbol, source: `${snap.data.source ?? "Yahoo Finance"} · relevé du ${new Date(snap.at).toLocaleDateString("fr-FR")}` }
    const [fc, sur, tgt] = await Promise.all([
      nasdaq(`${r.symbol}/earnings-forecast`).catch(() => null),
      nasdaq(`${r.symbol}/earnings-surprise`).catch(() => null),
      nasdaq(`${r.symbol}/targetprice`).catch(() => null),
    ])
    const fcd = fc as { yearlyForecast?: unknown; quarterlyForecast?: unknown } | null
    const mapF = (x: Record<string, unknown>) => ({
      period: String(x.fiscalEnd ?? x.fiscalPeriod ?? ""), eps: toNum(x.consensusEPSForecast), high: toNum(x.highEPSForecast), low: toNum(x.lowEPSForecast),
      n: toNum(x.noOfEstimates), up: toNum(x.up), down: toNum(x.down),
    })
    const surRows = rowsOf((sur as { earningsSurpriseTable?: unknown } | null)?.earningsSurpriseTable).map((x) => ({
      period: String(x.fiscalQtrEnd ?? ""), date: String(x.dateReported ?? ""), eps: toNum(x.eps), consensus: toNum(x.consensusForecast), surprisePct: toNum(x.percentageSurprise),
    }))
    const co = ((tgt as { consensusOverview?: Record<string, unknown> } | null)?.consensusOverview) ?? {}
    const out = {
      symbol: r.symbol, source: "Nasdaq (consensus Zacks), révisions sur 4 semaines",
      yearly: rowsOf(fcd?.yearlyForecast).map(mapF),
      quarterly: rowsOf(fcd?.quarterlyForecast).map(mapF),
      surprises: surRows,
      target: { mean: toNum(co.priceTarget), high: toNum(co.highPriceTarget), low: toNum(co.lowPriceTarget), buy: toNum(co.buy), hold: toNum(co.hold), sell: toNum(co.sell) },
    }
    // Nasdaq bloque souvent les serveurs : repli sur Yahoo si rien n'est revenu.
    if (!out.yearly.length && !out.quarterly.length && !out.surprises.length && out.target.mean == null) {
      try { return await yahooConsensus(r.symbol) } catch (e) {
        if (snap) return { ...snap.data, symbol: r.symbol, source: `${snap.data.source ?? "Yahoo Finance"} · relevé ancien du ${new Date(snap.at).toLocaleDateString("fr-FR")}` }
        throw new Error(`Consensus indisponible pour ${r.symbol} : Nasdaq et Yahoo refusent le serveur. Le relevé GitHub (job market-snapshot) l'ajoutera au prochain passage.`)
      }
    }
    return out
  })
}
