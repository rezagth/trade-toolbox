import "server-only"
import * as XLSX from "xlsx"
import { cached, fetchText } from "./sources"
import { getQuotes, mapLimit } from "./market"
import { parseRss, type FeedItem } from "./world-calc"
import { CHOKEPOINTS, countryStats, GPR_COUNTRIES, newsHeat, parseCountryGpr } from "./geo2-calc"

const H = 3_600_000
const UA = "Mozilla/5.0 (compatible; TradeToolbox/1.0; terminal personnel)"
const URL_MONTHLY = "https://www.matteoiacoviello.com/gpr_files/data_gpr_export.xls"

/** Recherche Google Actualités (RSS, sans clé) : titres datés, en anglais, sur 7 jours. */
export async function googleNews(query: string, days = 7): Promise<FeedItem[]> {
  return cached("gnews", `${query}|${days}`, 1 * H, async () => {
    const q = encodeURIComponent(`${query} when:${days}d`)
    const xml = await fetchText(`https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`, 15000)
    return parseRss(xml, "Google Actualités")
  }, { swr: true, valid: (v) => v.length > 0 })
}

/** Séries mensuelles du risque géopolitique par pays (44 pays, depuis 1985). */
async function countrySeries() {
  return cached("gpr", "country-monthly", 24 * H, async () => {
    const res = await fetch(URL_MONTHLY, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(45000) })
    if (!res.ok) throw new Error(`Indice GPR par pays : HTTP ${res.status}`)
    const wb = XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array" })
    const series = parseCountryGpr(XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { raw: true }))
    // On ne garde que depuis 2000 pour limiter le cache.
    return Object.fromEntries(Object.entries(series).map(([k, s]) => [k, s.filter((x) => x.month >= "2000-01")]))
  }, { valid: (v) => Object.keys(v).length > 20 })
}

export async function getCountryRisk() {
  const series = await countrySeries()
  const rows = GPR_COUNTRIES.map((c) => ({ ...c, stats: countryStats(series[c.iso] ?? []) }))
    .filter((r) => r.stats)
    .sort((a, b) => (b.stats!.z ?? -9) - (a.stats!.z ?? -9))
  const month = rows.map((r) => r.stats!.month).sort().at(-1) ?? null
  const hot = rows.filter((r) => (r.stats!.z ?? 0) >= 1.5)
  return {
    month, rows, hot: hot.map((r) => r.iso),
    note: "Indices de Caldara et Iacoviello (Fed) : part des articles de grands journaux qui associent le pays à des tensions géopolitiques (guerres, menaces, terrorisme). Publication mensuelle. L'écart à la normale est mesuré face aux 36 mois précédents, en écarts-types.",
  }
}

/** Points de passage stratégiques : flux, intensité de la presse et réaction des actifs exposés. */
export async function getChokepoints() {
  const symbols = [...new Set(CHOKEPOINTS.flatMap((c) => c.assets.map((a) => a.symbol)))]
  const [quotes, news] = await Promise.all([
    getQuotes(symbols).catch(() => []),
    mapLimit(CHOKEPOINTS, 3, async (c) => [c.id, await googleNews(c.query, 7).catch(() => [] as FeedItem[])] as const),
  ])
  const q = new Map(quotes.map((x) => [x.symbol, x]))
  const byId = new Map(news)
  const rows = CHOKEPOINTS.map((c) => {
    const items = byId.get(c.id) ?? []
    return {
      ...c,
      heat: newsHeat(items.map((i) => i.date)),
      headlines: items.slice().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 4).map((i) => ({ title: i.title, url: i.link, date: i.date })),
      assets: c.assets.map((a) => ({ ...a, price: q.get(a.symbol)?.price ?? null, changePct: q.get(a.symbol)?.changePct ?? null })),
    }
  })
  const order = { "En forte hausse": 4, "En hausse": 3, Normale: 2, Calme: 1 } as Record<string, number>
  rows.sort((a, b) => (order[b.heat.level] ?? 0) - (order[a.heat.level] ?? 0) || (b.heat.ratio ?? 0) - (a.heat.ratio ?? 0))
  return {
    rows,
    note: "Flux : ordres de grandeur publiés par l'EIA (World Oil Transit Chokepoints) et les autorités des canaux, 2023-2024. Intensité : articles Google Actualités des dernières 24 heures face au rythme habituel ; « couverture abondante » = sujet très présent dans la presse en continu.",
  }
}
