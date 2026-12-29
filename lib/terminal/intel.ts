import "server-only"
import { getNews } from "./fxgeo"
import { getChokepoints, getCountryRisk, googleNews } from "./geo2"
import { CHOKEPOINTS, GPR_COUNTRIES } from "./geo2-calc"
import {
  CHOKE_GEO, countriesIn, countryScore, crossAlert, dailySigma, distanceKm, EN_NAME, marketStress, newsByCountry, parseGdacs, parseImf, parsePlanes, parsePredictions,
  parseQuakes, parseTraffic, parseWbLatest, planesByZone, predMovers, RISK_WEIGHTS, type GeoEvent, type PredEvent, type PredTheme, type Traffic,
} from "./intel-calc"
import { kindByCountry, newsKind } from "./context-calc"
import { kvGet, kvPut } from "./kv"
import { closesOf, getBars, mapLimit } from "./market"
import { cached, fetchJson } from "./sources"
import { resolveSymbol } from "./symbols"

const MIN = 60_000, H = 60 * MIN

// ─── Sources ────────────────────────────────────────────────────────────────
const quakes = () => cached("usgs", "4.5_week", 15 * MIN, async () => parseQuakes(await fetchJson("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson")), { swr: true })
const disasters = () => cached("gdacs", "current", 30 * MIN, async () => parseGdacs(await fetchJson("https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP", 30000)), { swr: true })

/** Avions militaires en vol, gardés 4 minutes. */
export async function getPlanes() {
  const planes = await cached("adsb", "mil", 4 * MIN, async () => parsePlanes(await fetchJson("https://api.adsb.lol/v2/mil", 20000)), { valid: (v) => v.length > 0 })
  return { planes, zones: planesByZone(planes), note: "Avions signalés comme militaires par le réseau de récepteurs amateurs adsb.lol. La couverture est bonne en Europe et aux États-Unis, faible en mer et dans les zones de conflit, et un avion peut couper son transpondeur : zéro avion ne veut pas dire zéro activité." }
}

/**
 * Navires par jour dans les détroits (PortWatch, FMI) : une seule requête pour tous, gardée 12 h.
 * Le quota de ce service public est partagé par tous ses utilisateurs : en cas de refus, on garde la dernière valeur et on ne réessaie qu'au prochain passage.
 */
let trafficPause = 0
export async function getTraffic(): Promise<Record<string, Traffic>> {
  return cached("portwatch", "chokepoints", 12 * H, async () => {
    if (Date.now() < trafficPause) throw new Error("PortWatch : limite de requêtes (HTTP 429)")
    const from = new Date(Date.now() - 125 * 86_400_000).toISOString().slice(0, 10)
    const names = ["Hormuz", "Mandeb", "Suez", "Malacca", "Taiwan", "Bosp", "Panama", "resund", "Good Hope"].map((n) => `portname LIKE '%${n}%'`).join(" OR ")
    const url = (offset: number) => `https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query?${new URLSearchParams({ where: `date >= DATE '${from}' AND (${names})`, outFields: "date,portname,n_total,n_tanker", orderByFields: "date DESC", returnGeometry: "false", resultOffset: String(offset), resultRecordCount: "1000", f: "json" })}`
    try {
      const a = await fetchJson<{ features?: unknown[]; exceededTransferLimit?: boolean }>(url(0), 40000)
      parseTraffic(a)
      const b = a.exceededTransferLimit ? await fetchJson<{ features?: unknown[] }>(url(1000), 40000) : null
      return parseTraffic({ features: [...(a.features ?? []), ...(b?.features ?? [])] })
    } catch (e) { trafficPause = Date.now() + 10 * MIN; throw e }
  }, { swr: true, valid: (v) => Object.keys(v).length > 3 })
}

const PRED_TAGS: [PredTheme, string, number][] = [["fed", "fed-rates", 14], ["eco", "economy", 30], ["geo", "geopolitics", 40], ["elections", "world-elections", 20]]
/** Marchés de prédiction (données publiques de Polymarket, lecture seule). */
export async function getPredictions() {
  const lists = await mapLimit(PRED_TAGS, 2, async ([theme, tag, n]) => cached("polymarket", tag, 20 * MIN, async () => parsePredictions(await fetchJson(`https://gamma-api.polymarket.com/events?closed=false&tag_slug=${tag}&order=volume24hr&ascending=false&limit=${n}`, 25000), theme), { swr: true, valid: (v) => v.length > 0 }).catch(() => [] as PredEvent[]))
  const seen = new Set<string>()
  const events = lists.flat().filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)))
  if (!events.length) throw new Error("Marchés de prédiction : la source ne répond pas")
  return { events, movers: predMovers(events), note: "Une probabilité est le prix auquel des gens misent de l'argent sur l'événement (Polymarket, lecture seule). C'est une opinion chiffrée, pas une prévision sûre : les événements peu probables y sont souvent surestimés, et un marché peu liquide bouge avec une seule mise. Pour les taux, WIRP utilise les contrats à terme, plus fiables." }
}

// ─── Risque par pays ────────────────────────────────────────────────────────
type Macro = { inflation: number | null; growth: number | null; debt: number | null; budget: number | null; current: number | null }
const IMF = { inflation: "PCPIPCH", growth: "NGDP_RPCH", debt: "GGXWDG_NGDP", budget: "GGXCNL_NGDP", current: "BCA_NGDPD" } as const
const WB = { inflation: "FP.CPI.TOTL.ZG", growth: "NY.GDP.MKTP.KD.ZG", debt: "GC.DOD.TOTL.GD.ZS", budget: "GC.NLD.TOTL.GD.ZS", current: "BN.CAB.XOKA.GD.ZS" } as const
const ISOS = GPR_COUNTRIES.map((c) => c.iso)
const wbUrl = (id: string, extra = "") => `https://api.worldbank.org/v2/country/${ISOS.filter((i) => i !== "TWN").join(";")}/indicator/${id}?format=json&mrnev=1&per_page=300${extra}`

/** Estimations du FMI pour l'année en cours (tous pays) ; Banque mondiale en repli, avec un an ou deux de retard. */
async function macro(year: number) {
  const keys = Object.keys(IMF) as (keyof typeof IMF)[]
  const got = await mapLimit(keys, 2, async (k) => {
    const imf = await cached("imf", `${IMF[k]}:${year}`, 7 * 24 * H, async () => parseImf(await fetchJson(`https://www.imf.org/external/datamapper/api/v1/${IMF[k]}?periods=${year}`, 40000), IMF[k], year), { valid: (v) => Object.keys(v).length > 40 }).catch(() => null)
    if (imf) return { k, v: imf, src: "FMI" as const }
    const wb = await cached("worldbank", `last:${WB[k]}`, 7 * 24 * H, async () => parseWbLatest(await fetchJson(wbUrl(WB[k]), 60000)), { valid: (v) => Object.keys(v).length > 5 }).catch(() => ({} as ReturnType<typeof parseWbLatest>))
    return { k, v: Object.fromEntries(Object.entries(wb).map(([i, x]) => [i, x.value])), src: "Banque mondiale" as const }
  })
  const by = Object.fromEntries(got.map((g) => [g.k, g])) as Record<keyof typeof IMF, (typeof got)[number]>
  return { of: (iso: string): Macro => Object.fromEntries(keys.map((k) => [k, by[k].v[iso] ?? null])) as Macro, sources: [...new Set(got.map((g) => g.src))] }
}
const stability = () => cached("worldbank", "wgi:pv", 30 * 24 * H, async () => parseWbLatest(await fetchJson(wbUrl("GOV_WGI_PV.EST", "&source=3"), 60000)), { valid: (v) => Object.keys(v).length > 20 }).catch(() => ({} as ReturnType<typeof parseWbLatest>))

/** Actif qui mesure la santé du marché d'un pays : indice ou ETF pays, jamais une matière première ni une devise. */
export const countryAsset = (iso: string) => GPR_COUNTRIES.find((c) => c.iso === iso)?.assets.find((a) => /ETF pays|indice/.test(a.why) && !["matiere", "forex"].includes(resolveSymbol(a.symbol)?.cls ?? ""))?.symbol ?? null

const HIST = "intel:risk:history"
export async function getCountryScores() {
  const year = new Date().getUTCFullYear()
  const [gpr, m, st, hist] = await Promise.all([getCountryRisk().catch(() => null), macro(year), stability(), kvGet<Record<string, Record<string, number>>>(HIST).catch(() => null)])
  const byIso = new Map((gpr?.rows ?? []).map((r) => [r.iso, r]))
  const rows = await mapLimit(GPR_COUNTRIES, 4, async (c) => {
    const g = byIso.get(c.iso)?.stats ?? null, asset = countryAsset(c.iso)
    const bars = asset ? await getBars(asset, "1d").catch(() => null) : null
    const mk = bars && bars.source !== "demo" ? marketStress(closesOf(bars)) : null
    const input = { geo: g ? { z: g.z ?? null, pct: g.pct ?? null } : null, stability: st[c.iso]?.value ?? null, macro: m.of(c.iso), market: mk }
    return { iso: c.iso, name: c.name, flag: c.flag, region: c.region, assets: c.assets, asset, gpr: g, ...input, stabilityYear: st[c.iso]?.year ?? null, ...countryScore(input) }
  })
  if (!rows.some((r) => r.score != null)) throw new Error("Risque par pays : les sources ne répondent pas")
  // Historique quotidien des notes : sert à montrer l'évolution, 120 jours au plus
  const today = new Date().toISOString().slice(0, 10), h = { ...(hist ?? {}), [today]: Object.fromEntries(rows.flatMap((r) => (r.score == null ? [] : [[r.iso, Math.round(r.score * 10) / 10]]))) }
  const days = Object.keys(h).sort().slice(-120)
  await kvPut(HIST, Object.fromEntries(days.map((d) => [d, h[d]]))).catch(() => {})
  const old = days.filter((d) => d <= new Date(Date.now() - 28 * 86_400_000).toISOString().slice(0, 10)).at(-1)
  return {
    year, month: gpr?.month ?? null, macroSources: m.sources, weights: RISK_WEIGHTS,
    rows: rows.map((r) => ({ ...r, chg: old && r.score != null && h[old][r.iso] != null ? r.score - h[old][r.iso] : null })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
    since: old ?? null,
    note: `Note de 0 à 100 calculée par le terminal : géopolitique ${RISK_WEIGHTS.geo} % (indice GPR de la Fed), stabilité politique ${RISK_WEIGHTS.politique} % (Banque mondiale), économie ${RISK_WEIGHTS.economie} % (${m.sources.join(" et ")}), marché ${RISK_WEIGHTS.marche} % (baisse depuis le plus haut d'un an et volatilité). Les poids sont un choix, pas un résultat testé : la note sert à comparer des pays et à repérer un changement, pas à prévoir une crise. Le volet économie de ${year} contient des estimations.`,
  }
}

/** Fiche d'un pays : note détaillée, titres récents et marchés de prédiction qui le concernent. */
export async function getCountrySheet(iso: string) {
  const c = GPR_COUNTRIES.find((x) => x.iso === iso)
  if (!c) throw new Error("Pays non couvert")
  const [news, pred] = await Promise.all([
    googleNews(`${EN_NAME[iso]} (economy OR government OR sanctions OR military OR "central bank" OR election)`, 3).catch(() => []),
    getPredictions().catch(() => null),
  ])
  return {
    iso, name: c.name, flag: c.flag,
    headlines: news.slice().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, 12).map((n) => ({ title: n.title, url: n.link, date: n.date })),
    predictions: (pred?.events ?? []).filter((e) => e.countries.includes(iso)).slice(0, 5),
  }
}

// ─── Salle de veille ────────────────────────────────────────────────────────
export async function getWatchRoom() {
  const missing: string[] = []
  const safe = async <T,>(label: string, p: Promise<T>, empty: T) => { try { return await p } catch { missing.push(label); return empty } }
  const [chok, traffic, risk, q, dis, news, pred] = await Promise.all([
    safe("points de passage", getChokepoints(), null), safe("trafic maritime", getTraffic(), {} as Record<string, Traffic>), safe("risque par pays", getCountryScores(), null),
    safe("séismes", quakes(), [] as GeoEvent[]), safe("catastrophes", disasters(), [] as GeoEvent[]), safe("actualités", getNews(), null), safe("marchés de prédiction", getPredictions(), null),
  ])
  const symbols = [...new Set(CHOKEPOINTS.flatMap((c) => c.assets.map((a) => a.symbol)))]
  const sig = new Map(await mapLimit(symbols, 4, async (s) => { const b = await getBars(s, "1d").catch(() => null); return [s, b && b.source !== "demo" ? dailySigma(closesOf(b)) : null] as const }))
  const hot = new Map((risk?.rows ?? []).filter((r) => (r.gpr?.z ?? 0) >= 1.5).map((r) => [r.iso, { name: r.name, z: r.gpr!.z! }]))
  const points = (chok?.rows ?? []).map((c) => {
    const g = CHOKE_GEO[c.id], assets = c.assets.map((a) => ({ symbol: a.symbol, why: a.why, changePct: a.changePct, sigmaPct: sig.get(a.symbol) ?? null }))
    return { ...crossAlert({ id: c.id, name: c.name, news: c.heat, traffic: traffic[c.id] ?? null, assets, hot: g.iso.flatMap((i) => (hot.has(i) ? [hot.get(i)!] : [])), disasters: dis.filter((d) => distanceKm([d.lon, d.lat], g.at) < 500) }), at: g.at, news: c.heat, traffic: traffic[c.id] ?? null, assets, headlines: c.headlines.slice(0, 2) }
  }).sort((a, b) => b.signals.length - a.signals.length)
  const items = (news?.items ?? []).map((i) => ({ title: i.title, url: i.url, date: i.date, source: i.source, impact: i.impact, symbols: i.symbols, countries: countriesIn(i.title), kind: newsKind(i.title) }))
  return {
    at: Date.now(), missing, points,
    countries: (risk?.rows ?? []).map((r) => ({ iso: r.iso, name: r.name, flag: r.flag, score: r.score, level: r.level, z: r.gpr?.z ?? null, chg: r.chg })),
    news: newsByCountry(items), newsKind: kindByCountry(items), feed: items.filter((i) => i.countries.length || i.impact === "high").slice(0, 40),
    quakes: q.slice(0, 40), disasters: dis.slice(0, 40), movers: pred?.movers ?? [],
  }
}
