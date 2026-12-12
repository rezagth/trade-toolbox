import "server-only"
import { getRisk } from "./boards"
import { getEconomy } from "./macro"
import { getBars, getQuotes, mapLimit } from "./market"
import { resolveSymbol, TICKER_STRIP } from "./symbols"
import { bigMoves, eventStudy, firstFridays, FOMC_DATES, seasonality } from "./synth-calc"
import { getGeo, getStrength } from "./fxgeo"
import { ffCalendar, getCentralBanks, getLiquidity, getRecession, getSentiment, getVol } from "./world"

const settle = <T,>(p: Promise<T>) => p.then((v) => v, () => null)

// ─── MKT : tableau de bord du matin ─────────────────────────────────────────
export async function getMarketBrief() {
  const [quotes, risk, eco, cal, rec, liq, sent, vol, strength, geo, cb] = await Promise.all([
    settle(getQuotes(TICKER_STRIP)), settle(getRisk()), settle(getEconomy()), settle(ffCalendar()), settle(getRecession()), settle(getLiquidity()),
    settle(getSentiment()), settle(getVol()), settle(getStrength()), settle(getGeo()), settle(getCentralBanks()),
  ])
  const now = Date.now()
  const today = (cal ?? []).filter((e) => e.impact === "high" && e.at > now - 2 * 3_600_000 && e.at < now + 36 * 3_600_000)
  const nextMeetings = (cb?.banks ?? []).filter((b) => b.next).map((b) => ({ cb: b.cb, ccy: b.ccy, flag: b.flag, at: b.next!.at, event: b.next!.event, rate: b.rate })).sort((a, b) => a.at - b.at)
  const hot = (geo?.themes ?? []).filter((t) => !t.loading && (t.heat.ratio ?? 0) >= 1.2).slice(0, 3)
  // Points clés : phrases générées à partir des données disponibles
  const points: { tone: "pos" | "neg" | "neu"; text: string }[] = []
  if (risk) points.push({ tone: risk.score > 0.25 ? "pos" : risk.score < -0.25 ? "neg" : "neu", text: `Sentiment de marché : ${risk.regime} (score ${risk.score.toFixed(2)}).` })
  if (sent?.score != null) points.push({ tone: sent.score >= 60 ? "pos" : sent.score <= 40 ? "neg" : "neu", text: `Indice peur et avidité maison : ${sent.score}/100, ${sent.label.toLowerCase()}${sent.score >= 80 || sent.score <= 20 ? " : zone extrême, souvent contrariante" : ""}.` })
  if (vol?.termStructure.ratio != null) points.push({ tone: vol.termStructure.ratio > 1 ? "neg" : "neu", text: `Volatilité : VIX ${vol.realized.vix?.toFixed(1) ?? "n/d"}, structure ${vol.termStructure.state?.split(" :")[0].toLowerCase()}.` })
  if (liq?.ch4w != null) points.push({ tone: liq.ch4w > 0 ? "pos" : "neg", text: `Liquidité de la Fed : ${liq.ch4w >= 0 ? "+" : ""}${liq.ch4w.toFixed(0)} Md$ sur 4 semaines (${liq.ch4w >= 0 ? "soutien" : "vent contraire"} pour les actifs risqués).` })
  if (rec) points.push({ tone: rec.score >= 55 ? "neg" : rec.score >= 30 ? "neu" : "pos", text: `Risque de récession US : ${rec.label.toLowerCase()} (${rec.score}/100${rec.probability != null ? `, modèle de la Fed de New York ${(rec.probability * 100).toFixed(0)} %` : ""}).` })
  if (eco?.regime) points.push({ tone: "neu", text: `Régime macro : ${eco.regime.name}. Favorise ${eco.regime.favors.slice(0, 3).join(", ")}.` })
  const m1 = strength?.periods["1 semaine"]
  if (m1?.length) points.push({ tone: "neu", text: `Devises sur 1 semaine : la plus forte ${m1[0].ccy}, la plus faible ${m1.at(-1)!.ccy}.` })
  for (const t of hot) if (!t.loading) points.push({ tone: "neg", text: `Géopolitique : « ${t.label} » ${t.heat.level.toLowerCase()} (×${(t.heat.ratio ?? 1).toFixed(1)} sur 7 jours). À surveiller : ${t.assets.map((a) => a.symbol).join(", ")}.` })
  if (today.length) points.push({ tone: "neu", text: `${today.length} annonce${today.length > 1 ? "s" : ""} à fort impact dans les 36 heures : ${today.slice(0, 4).map((e) => `${e.currency} ${e.event}`).join(", ")}.` })
  return {
    quotes: quotes ?? [], points, events: today, meetings: nextMeetings.slice(0, 6),
    gauges: {
      risk: risk ? { score: risk.score, label: risk.regime } : null,
      sentiment: sent?.score != null ? { score: sent.score, label: sent.label } : null,
      recession: rec ? { score: rec.score, label: rec.label } : null,
      geo: geo?.index != null ? { score: geo.index, label: geo.indexLabel } : null,
      vix: vol?.realized.vix ?? null,
    },
    strength: m1 ?? [], regime: eco?.regime ?? null, asOf: new Date().toISOString(),
  }
}

// ─── EVTS : réaction aux grands rendez-vous ─────────────────────────────────
export async function getEventStudy(s: string, kind = "fomc") {
  const info = resolveSymbol(s)
  if (!info) throw new Error("Symbole invalide")
  const daily = await getBars(info.symbol, "1d")
  const from = daily.bars.length ? new Date(daily.bars[0].t * 1000).getUTCFullYear() : 2024
  const dates = kind === "nfp" ? firstFridays(from) : kind === "fomc" ? FOMC_DATES : []
  const study = eventStudy(daily.bars, dates.filter((d) => d <= new Date().toISOString().slice(0, 10)))
  return {
    symbol: info.symbol, kind, label: kind === "nfp" ? "Emploi américain (premier vendredi du mois, date approximative)" : "Décisions du FOMC (Fed)",
    ...study, big: bigMoves(daily.bars, 8), source: daily.source,
  }
}

// ─── SEAS : saisonnalité ────────────────────────────────────────────────────
export async function getSeasonality(s: string) {
  const info = resolveSymbol(s)
  if (!info) throw new Error("Symbole invalide")
  const [w, d, h] = await Promise.all([getBars(info.symbol, "1wk"), getBars(info.symbol, "1d"), getBars(info.symbol, "1h").catch(() => null)])
  return { symbol: info.symbol, source: w.source, ...seasonality(w.bars, d.bars, h?.bars ?? []) }
}

// ─── IMAP : carte des performances ──────────────────────────────────────────
const IMAP_GROUPS: { group: string; symbols: string[] }[] = [
  { group: "Indices", symbols: ["SPX", "NAS100", "US30", "RUT", "GER40", "FRA40", "UK100", "JP225"] },
  { group: "Forex", symbols: ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "DXY"] },
  { group: "Matières premières", symbols: ["XAUUSD", "XAGUSD", "USOIL", "UKOIL", "NATGAS", "COPPER"] },
  { group: "Taux", symbols: ["US3M", "US5Y", "US10Y", "US30Y"] },
  { group: "Crypto", symbols: ["BTCUSD", "ETHUSD", "SOLUSD"] },
  { group: "Secteurs US", symbols: ["XLK", "XLF", "XLE", "XLV", "XLI", "XLY", "XLP", "XLU", "XLB", "XLRE", "XLC"] },
]
export async function getHeatmap() {
  const groups = await mapLimit(IMAP_GROUPS, 2, async (g) => ({
    group: g.group,
    items: await mapLimit(g.symbols, 4, async (s) => {
      const r = await getBars(s, "1d").catch(() => null)
      const c = r?.bars.map((b) => b.c) ?? []
      const p = (n: number) => (c.length > n ? (c.at(-1)! / c.at(-1 - n)! - 1) * 100 : null)
      return { symbol: r?.symbol ?? s, name: r?.name ?? s, d1: p(1), w1: p(5), m1: p(21), m3: p(63), ytd: ytd(r?.bars ?? []), demo: r?.source === "demo" }
    }),
  }))
  return { groups }
}
function ytd(bars: { t: number; c: number }[]) {
  const y = new Date().getUTCFullYear()
  const start = bars.filter((b) => new Date(b.t * 1000).getUTCFullYear() < y).at(-1)
  return start && bars.length ? (bars.at(-1)!.c / start.c - 1) * 100 : null
}
