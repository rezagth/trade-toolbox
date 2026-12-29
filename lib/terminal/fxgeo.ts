import "server-only"
import { fredSeries, getCot } from "./macro"
import type { Obs } from "./macro-calc"
import { closesOf, getBars, mapLimit } from "./market"
import { cached, fetchJson, fetchText } from "./sources"
import { resolveSymbol } from "./symbols"
import { googleNews } from "./geo2"
import { getEiaSnap } from "./snapshots"
import { newsHeat } from "./geo2-calc"
import { bisRates, centralBankFeeds, euroAreaPpp, ffCalendar, oecd, worldBank } from "./world"
import { marketRates, pairSpread, pricingOf } from "./fxrates"
import { changeSince, pairCotIndex } from "./fxfund-calc"
import {
  at, byCcy, changeOver, currencyStrength, daily, fxScore, gdeltArticles, gdeltTimeline, GEO_THEMES, heat, last, linreg, MAJORS, parseRss, sample, tagNews, type FeedItem, type GdeltArticle,
} from "./world-calc"

const H = 3_600_000

// ─── FXF : fondamentaux d'une paire ─────────────────────────────────────────
const COT_CCY: Record<string, string> = { EURUSD: "EUR", GBPUSD: "GBP", USDJPY: "JPY", USDCHF: "CHF", USDCAD: "CAD", AUDUSD: "AUD", NZDUSD: "NZD", DXY: "USD" }
/** Indice COT par devise : part acheteuse des spéculateurs sur la devise elle-même (0 à 100, sur 3 ans). */
export function cotByCcy(cot: { symbol?: string; index?: number }[]): Record<string, number | null> {
  const out: Record<string, number | null> = {}
  for (const r of cot) if (r.symbol && COT_CCY[r.symbol]) out[COT_CCY[r.symbol]] = r.index ?? null
  return out
}
export async function getFxFundamentals(pair: string) {
  const info = resolveSymbol(pair)
  const m = /^([A-Z]{3})([A-Z]{3})$/.exec(info?.symbol ?? "")
  if (!info || !m) throw new Error("Fondamentaux forex : choisis une paire de devises (ex. EURUSD)")
  const [base, quote] = [m[1], m[2]]
  const cb = byCcy(base), cq = byCcy(quote)
  if (!cb || !cq) throw new Error(`Devises couvertes : ${["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNY"].join(", ")}`)
  const [rates, cpiAll, cliAll, wbPpp, fxRate, cot, bars, wk, mkt, eurPpp] = await Promise.all([
    bisRates(), oecd("cpi"), oecd("cli"), worldBank("PA.NUS.PPP"), worldBank("PA.NUS.FCRF"), getCot().catch(() => []), getBars(info.symbol, "1d").catch(() => null), getBars(info.symbol, "1wk").catch(() => null), marketRates().catch(() => ({} as Awaited<ReturnType<typeof marketRates>>)), base === "EUR" || quote === "EUR" ? euroAreaPpp() : Promise.resolve([] as Obs[]),
  ])
  // Une série arrêtée depuis plus de 13 mois (Japon dans l'OCDE) est écartée plutôt que d'afficher une valeur périmée.
  const fresh = (m: Record<string, Obs[]>) => Object.fromEntries(Object.entries(m).filter(([, o]) => o.length && Date.now() - Date.parse(o.at(-1)!.date) < 400 * 86_400_000))
  const cpi = fresh(cpiAll), cli = fresh(cliAll)
  const ppp = eurPpp.length && !wbPpp.EMU?.length ? { ...wbPpp, EMU: eurPpp } : wbPpp
  const r = (c: typeof cb) => rates[c.bis] ?? []
  const lv = (o: Obs[]) => last(o)?.value ?? null
  const ago = (o: Obs[], d: number) => { const l = last(o); return l ? at(o, new Date(Date.parse(l.date) - d * 86_400_000).toISOString().slice(0, 10))?.value ?? null : null }
  // Parité de pouvoir d'achat : taux PPA = PPA(cotation) / PPA(base), en unités de devise de cotation par unité de base
  const pppOf = (c: typeof cb) => (c.ccy === "USD" ? 1 : lv(ppp[c.wb] ?? []))
  const fxOf = (c: typeof cb) => (c.ccy === "USD" ? 1 : lv(fxRate[c.wb] ?? []))
  const pb = pppOf(cb), pq = pppOf(cq)
  const fair = pb && pq ? pq / pb : null
  const c = bars ? closesOf(bars) : []
  const spot = c.at(-1) ?? null
  const pppDeviation = fair && spot ? (spot / fair - 1) * 100 : null
  // Les contrats COT portent sur la devise étrangère (achat d'euros, de yens…) ; le dollar passe par l'indice dollar.
  const cotIndex = pairCotIndex(cotByCcy(cot as { symbol?: string; index?: number }[]), base, quote)
  const pb2 = pricingOf(mkt[base]), pq2 = pricingOf(mkt[quote])
  const pricingGap = pb2.far != null && pq2.far != null ? pb2.far - pq2.far : pb2.near != null && pq2.near != null ? pb2.near - pq2.near : null
  const spread = pairSpread(mkt, base, quote)
  const spreadChg3m = spread ? changeSince(spread.series, 91) : null
  const momentum3m = c.length > 64 ? (c.at(-1)! / c.at(-64)! - 1) * 100 : null
  const score = fxScore({
    rateBase: lv(r(cb)), rateQuote: lv(r(cq)), rateBase6m: ago(r(cb), 182), rateQuote6m: ago(r(cq), 182),
    cpiBase: lv(cpi[cb.oecd] ?? []), cpiQuote: lv(cpi[cq.oecd] ?? []), cliBase: lv(cli[cb.oecd] ?? []), cliQuote: lv(cli[cq.oecd] ?? []),
    cotIndex, pppDeviation, momentum3m, pricingGap, spreadChg3m, spreadTenor: spread ? `${spread.tenor}` : undefined,
  })
  // Saisonnalité mensuelle sur l'historique hebdomadaire disponible
  const wbars = wk?.bars ?? []
  const byMonth = Array.from({ length: 12 }, () => [] as number[])
  for (let i = 1; i < wbars.length; i++) {
    const d0 = new Date(wbars[i - 1].t * 1000), d1 = new Date(wbars[i].t * 1000)
    if (d1.getUTCMonth() !== d0.getUTCMonth() || i === wbars.length - 1) continue
    byMonth[d1.getUTCMonth()].push(Math.log(wbars[i].c / wbars[i - 1].c) * 100)
  }
  const seasonality = byMonth.map((v, i) => ({ month: i, avg: v.length ? v.reduce((a, b) => a + b, 0) : null, n: v.length }))
  const thisMonth = new Date().getUTCMonth()
  const years = wbars.length ? Math.round((wbars.at(-1)!.t - wbars[0].t) / (365 * 86400)) : 0
  const side = (cc: typeof cb) => ({
    ccy: cc.ccy, name: cc.name, flag: cc.flag, cb: cc.cb,
    rate: lv(r(cc)), rate6m: ago(r(cc), 182), cpi: lv(cpi[cc.oecd] ?? []), cpiDate: last(cpi[cc.oecd] ?? [])?.date.slice(0, 7) ?? null,
    realRate: lv(r(cc)) != null && lv(cpi[cc.oecd] ?? []) != null ? lv(r(cc))! - lv(cpi[cc.oecd] ?? [])! : null,
    cli: lv(cli[cc.oecd] ?? []), cliChg3m: changeOver(cli[cc.oecd] ?? [], 92),
  })
  return {
    symbol: info.symbol, base: side(cb), quote: side(cq), spot, fair, pppDeviation, pppYear: last(ppp[cb.wb] ?? ppp[cq.wb] ?? [])?.date.slice(0, 4) ?? null,
    carryAnnual: lv(r(cb)) != null && lv(r(cq)) != null ? lv(r(cb))! - lv(r(cq))! : null, cotIndex, momentum3m, score,
    seasonality: { years, thisMonth: seasonality[thisMonth], months: seasonality.map((s) => ({ ...s, avg: s.avg != null && s.n ? s.avg / s.n : null })) },
    pricing: { base: pb2, quote: pq2, gap: pricingGap }, spread: spread ? { tenor: spread.tenor, freq: spread.freq, last: spread.series.at(-1)?.value ?? null, chg3m: spreadChg3m } : null,
    priceSource: bars?.source ?? null, fxCheck: fxOf(cq) && fxOf(cb) ? fxOf(cq)! / fxOf(cb)! : null,
  }
}

// ─── CSM : force des devises ────────────────────────────────────────────────
export async function getStrength() {
  const data = await mapLimit(MAJORS, 4, async (m) => ({ m, b: await getBars(m.pair, "1d").catch(() => null) }))
  const ch = (n: number) => Object.fromEntries(data.map(({ m, b }) => { const c = b ? closesOf(b) : []; return [m.pair, c.length > n ? (c.at(-1)! / c.at(-1 - n)! - 1) * 100 : null] }))
  const periods = { "1 jour": 1, "1 semaine": 5, "1 mois": 21, "3 mois": 63 }
  const out = Object.fromEntries(Object.entries(periods).map(([k, n]) => [k, currencyStrength(ch(n))]))
  const demo = data.some(({ b }) => b?.source === "demo")
  // Meilleures combinaisons sur 1 mois : devise la plus forte contre la plus faible
  const m1 = out["1 mois"]
  const ideas = m1.length >= 4 ? [{ long: m1[0].ccy, short: m1.at(-1)!.ccy }, { long: m1[1].ccy, short: m1.at(-2)!.ccy }] : []
  return { periods: out, ideas, demo }
}

// ─── CMDTY : matières premières ─────────────────────────────────────────────
export async function eia(series: string): Promise<Obs[]> {
  // Espaces, retours à la ligne ou guillemets copiés avec la clé dans Vercel : retirés.
  const key = process.env.EIA_API_KEY?.trim().replace(/^["']|["']$/g, "")
  // Relevé du job GitHub (l'EIA bloque les serveurs Vercel) : utilisé s'il a moins de 10 jours.
  const toObs = (d: { period: string; value: number }[]) => d.map((x) => ({ date: x.period.length === 10 ? x.period : `${x.period}-01`, value: +x.value })).filter((o) => Number.isFinite(o.value)).sort((a, b) => a.date.localeCompare(b.date))
  const snap = await getEiaSnap(series)
  if (snap && Date.now() - snap.at < 10 * 86_400_000 && snap.data.length) return toObs(snap.data)
  if (!key) return snap?.data.length ? toObs(snap.data) : []
  return cached("eia", series, 12 * H, async () => {
    const res = await fetch(`https://api.eia.gov/v2/seriesid/${series}?api_key=${encodeURIComponent(key)}&length=110`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TradeToolbox/1.0)", Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(20000) })
    const text = await res.text()
    // La raison exacte du refus (clé invalide, blocage du serveur…) remonte dans l'état des sources.
    if (!res.ok) throw new Error(`HTTP ${res.status} : ${text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160)} (clé de ${key.length} caractères)`)
    const j = JSON.parse(text) as { response?: { data?: { period: string; value: number | string }[] } }
    return (j.response?.data ?? []).map((d) => ({ date: d.period.length === 10 ? d.period : `${d.period}-01`, value: +d.value })).filter((o) => Number.isFinite(o.value)).sort((a, b) => a.date.localeCompare(b.date))
  }, { valid: (v) => v.length > 0 }).catch(() => (snap?.data.length ? toObs(snap.data) : []))
}

export async function getCommodities() {
  const [real, dollar, wti, brent, gas, gold, copper, silver, crude, natgas] = await Promise.all([
    fredSeries("DFII10", "2020-01-01"), fredSeries("DTWEXBGS", "2020-01-01"), fredSeries("DCOILWTICO", "2022-01-01"), fredSeries("DCOILBRENTEU", "2022-01-01"), fredSeries("DHHNGSP", "2022-01-01"),
    getBars("XAUUSD", "1wk").catch(() => null), getBars("COPPER", "1wk").catch(() => null), getBars("XAGUSD", "1wk").catch(() => null),
    eia("PET.WCESTUS1.W"), eia("NG.NW2_EPG0_SWO_R48_BCF.W"),
  ])
  const crudeObs = crude
  const wkObs = (b: Awaited<ReturnType<typeof getBars>> | null): Obs[] => (b?.bars ?? []).map((x) => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), value: x.c }))
  const g = wkObs(gold).filter((o) => o.date >= "2021-01-01"), cu = wkObs(copper), ag = wkObs(silver)
  // Or : juste valeur selon le taux réel 10 ans (régression sur 3 ans de données hebdomadaires)
  const pairs = g.slice(-156).map((o) => ({ x: at(real, o.date)?.value, y: o.value })).filter((p): p is { x: number; y: number } => p.x != null)
  const reg = linreg(pairs.map((p) => p.x), pairs.map((p) => p.y))
  const lastReal = last(real)?.value ?? null
  const goldFair = reg && lastReal != null ? reg.a + reg.b * lastReal : null
  const goldNow = last(g)?.value ?? null
  const ratio = (a: Obs[], b: Obs[], k = 1) => a.map((o) => { const y = at(b, o.date); return y && y.value ? { date: o.date, value: (o.value / y.value) * k } : null }).filter((x): x is Obs => !!x)
  const cuAu = ratio(cu, g, 1000)
  const auAg = ratio(g, ag)
  const lw = last(wti)?.value ?? null, lb = last(brent)?.value ?? null
  const inv = (o: Obs[]) => {
    const l = last(o)
    if (!l) return null
    const prev = o.at(-2)
    const sameWeek = o.filter((x) => x.date.slice(5, 7) === l.date.slice(5, 7) && x.date < l.date.slice(0, 4))
    const avg5 = sameWeek.slice(-5).reduce((a, x) => a + x.value, 0) / Math.max(1, sameWeek.slice(-5).length)
    return { value: l.value, date: l.date, change: prev ? l.value - prev.value : null, vs5y: sameWeek.length ? (l.value / avg5 - 1) * 100 : null }
  }
  return {
    gold: {
      price: goldNow, realRate: lastReal, fair: goldFair, gap: goldFair && goldNow ? (goldNow / goldFair - 1) * 100 : null, r2: reg?.r2 ?? null, slope: reg?.b ?? null,
      dollar: last(dollar)?.value ?? null, dollar3m: changeOver(dollar, 92), chart: { gold: sample(g, 365 * 3, 14), real: sample(real, 365 * 3, 14) },
    },
    oil: { wti: lw, brent: lb, spread: lw != null && lb != null ? lb - lw : null, wti1m: changeOver(wti, 30), wti3m: changeOver(wti, 92), gas: last(gas)?.value ?? null, gas1m: changeOver(gas, 30), chart: sample(wti, 365 * 2, 7) },
    ratios: {
      copperGold: last(cuAu)?.value ?? null, copperGold3m: changeOver(cuAu, 92), goldSilver: last(auAg)?.value ?? null, goldSilver3m: changeOver(auAg, 92),
      chart: sample(cuAu, 365 * 3, 14),
    },
    inventories: { crude: inv(crudeObs), natgas: inv(natgas), keyMissing: !process.env.EIA_API_KEY && !crude.length },
    priceSource: gold?.source ?? null,
  }
}

// ─── GEO : moniteur géopolitique ────────────────────────────────────────────
const GDELT = "https://api.gdeltproject.org/api/v2/doc/doc"
/**
 * GDELT limite à une requête toutes les 5 secondes par adresse IP : une seule file pour tout le serveur
 * (partagée entre les routes via globalThis), un écart de 6 secondes, et une pause de 2 minutes après un refus.
 */
const G = globalThis as unknown as { __gdeltQ?: Promise<unknown>; __gdeltPauseUntil?: number; __gdeltStrikes?: number }
const PAUSED = "GDELT : limite de requêtes atteinte, nouvel essai dans quelques minutes"
function gdelt<T>(params: string): Promise<T> {
  // Pendant une pause, rien n'est mis en file : aucun appel ne part vers GDELT.
  if ((G.__gdeltPauseUntil ?? 0) > Date.now()) return Promise.reject(new Error(PAUSED))
  const run = (G.__gdeltQ ?? Promise.resolve()).then(async () => {
    if ((G.__gdeltPauseUntil ?? 0) > Date.now()) throw new Error(PAUSED)
    try {
      const v = await fetchJson<T>(`${GDELT}?${params}&format=json`, 45000)
      G.__gdeltStrikes = 0
      return v
    } catch (e) {
      if (/HTTP 429/.test((e as Error).message)) {
        // Pause croissante : 2, 4, 8, 16 puis 30 minutes au plus
        G.__gdeltStrikes = (G.__gdeltStrikes ?? 0) + 1
        G.__gdeltPauseUntil = Date.now() + Math.min(30, 2 ** G.__gdeltStrikes) * 60_000
      }
      throw e
    } finally {
      await new Promise((r) => setTimeout(r, 6000))
    }
  })
  G.__gdeltQ = run.catch(() => {})
  return run as Promise<T>
}
/** N'attend pas une source lente au-delà de `ms` : elle finit de se charger en cache pour l'appel suivant. */
function quick<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))])
}

async function theme(t: (typeof GEO_THEMES)[number]) {
  return cached("gdelt", `theme:${t.id}`, 6 * H, async () => {
    const q = encodeURIComponent(`${t.query} sourcelang:english`)
    const vol = daily(gdeltTimeline(await gdelt(`query=${q}&mode=timelinevolraw&timespan=30d`)), "sum")
    // Ton et articles sont un plus : leur échec ne fait pas perdre le volume
    const tone = daily(gdeltTimeline(await gdelt(`query=${q}&mode=timelinetone&timespan=30d`).catch(() => null)), "avg")
    let arts = gdeltArticles(await gdelt(`query=${q}&mode=artlist&maxrecords=8&sort=hybridrel&timespan=3d`).catch(() => null))
    // Titres de repli (Google Actualités) quand GDELT ne rend pas d'articles
    if (!arts.length) arts = (await googleNews(t.query, 3).catch(() => [])).slice(0, 8).map((a) => ({ url: a.link, title: a.title, seendate: a.date ?? "", domain: "Google Actualités" }))
    return { vol, tone, articles: arts }
  }, { swr: true, valid: (v) => v.vol.length > 5 })
}

/** Thèmes déjà en cache tout de suite ; les autres se remplissent en arrière-plan (GDELT est lent). */
export async function getGeo() {
  const results = await Promise.all(GEO_THEMES.map(async (t) => {
    const p = theme(t).catch(() => null)
    const v = await Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 2500))])
    return { t, v }
  }))
  const [epu, gepu] = await Promise.all([fredSeries("USEPUINDXD", "2024-01-01"), fredSeries("GEPUCURRENT", "2015-01-01")])
  const paused = (G.__gdeltPauseUntil ?? 0) > Date.now()
  // Thèmes sans données GDELT : intensité et titres de Google Actualités, en attendant (et sans bloquer plus de 3 s).
  const fallback = new Map(await Promise.all(results.filter((x) => !x.v).map(async ({ t }) => [t.id, await quick(googleNews(t.query, 7), 3000, [] as FeedItem[])] as const)))
  const themes = results.map(({ t, v }) => {
    if (!v) {
      const g = fallback.get(t.id) ?? []
      return { id: t.id, label: t.label, assets: t.assets, loading: true as const, gheat: g.length ? newsHeat(g.map((x) => x.date)) : null, headlines: g.slice(0, 6).map((x) => ({ url: x.link, title: x.title, date: x.date })) }
    }
    const h = heat(v.vol)
    const toneNow = v.tone.slice(-7).reduce((a, o) => a + o.value, 0) / Math.max(1, v.tone.slice(-7).length)
    const toneBase = v.tone.slice(-30, -7).reduce((a, o) => a + o.value, 0) / Math.max(1, v.tone.slice(-30, -7).length)
    return { id: t.id, label: t.label, assets: t.assets, loading: false as const, heat: h, tone: toneNow, toneChange: toneNow - toneBase, volume: v.vol.map((o) => o.value), articles: v.articles.slice(0, 5) }
  })
  const ready = themes.filter((t) => !t.loading) as Extract<(typeof themes)[number], { loading: false }>[]
  // Indice maison : moyenne des intensités, pondérée par la dégradation du ton
  const index = ready.length ? Math.round(ready.reduce((a, t) => a + Math.min(3, t.heat.ratio ?? 1) * (t.tone < -3 ? 1.2 : 1), 0) / ready.length * 50) : null
  const epu7 = epu.slice(-7).reduce((a, o) => a + o.value, 0) / Math.max(1, Math.min(7, epu.length))
  return {
    index, indexLabel: index == null ? "collecte en cours" : index >= 80 ? "Tensions élevées" : index >= 60 ? "Tensions en hausse" : "Calme relatif",
    paused,
    themes: themes.sort((a, b) => ((b.loading ? 0 : b.heat.ratio ?? 0) - (a.loading ? 0 : a.heat.ratio ?? 0))), loading: themes.filter((t) => t.loading).length,
    epu: { value: epu.length ? epu7 : null, pct1y: epu.length ? (epu.slice(-365).filter((o) => o.value <= epu7).length / Math.min(365, epu.length)) * 100 : null, chart: sample(epu, 365, 7) },
    globalEpu: { value: last(gepu)?.value ?? null, date: last(gepu)?.date.slice(0, 7) ?? null, chart: sample(gepu, 365 * 8, 30) },
  }
}

// ─── NEWS : fil d'actualités ────────────────────────────────────────────────
const MARKET_QUERY = '(stocks OR markets OR "central bank" OR inflation OR "interest rates" OR oil OR gold OR dollar OR earnings OR tariffs) (domainis:reuters.com OR domainis:cnbc.com OR domainis:apnews.com OR domainis:bbc.co.uk OR domainis:ft.com OR domainis:wsj.com OR domainis:bloomberg.com OR domainis:marketwatch.com OR domainis:aljazeera.com OR domainis:theguardian.com) sourcelang:english'
/** Presse financière en RSS (gratuite, rapide) : ne dépend pas de GDELT, qui limite parfois les requêtes. */
const PRESS_FEEDS = [
  { name: "InvestingLive", url: "https://investinglive.com/feed/" },
  { name: "CNBC Économie", url: "https://www.cnbc.com/id/20910258/device/rss/rss.html" },
  { name: "CNBC Marchés", url: "https://www.cnbc.com/id/15839069/device/rss/rss.html" },
  { name: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
  { name: "BBC Économie", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { name: "BBC Monde", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
]
/** Un flux en panne n'en bloque aucun autre ; la source n'est signalée « en panne » que si tous échouent. */
async function pressFeeds() {
  const lists = await mapLimit(PRESS_FEEDS, 4, (f) => quick(cached("pressfeed", f.url, 10 * 60_000, async () => parseRss(await fetchText(f.url, 12000), f.name), { swr: true, valid: (v) => v.length > 0 }), 5000, [] as FeedItem[]).catch(() => [] as FeedItem[]))
  const all = lists.flat()
  // État global de la presse (page des sources) : un succès dès qu'au moins un flux répond.
  void cached("press", "any", 10 * 60_000, async () => { if (!all.length) throw new Error("aucun flux de presse ne répond"); return all.length }).catch(() => {})
  return all
}

export async function getNews(symbol?: string) {
  const info = symbol ? resolveSymbol(symbol) : null
  const [feeds, markets, press] = await Promise.all([
    centralBankFeeds(),
    quick(cached("gdelt", "news:markets", 1 * H, async () => gdeltArticles(await gdelt(`query=${encodeURIComponent(MARKET_QUERY)}&mode=artlist&maxrecords=60&sort=datedesc&timespan=2d`)), { swr: true, valid: (v) => v.length > 0 }), 4000, [] as GdeltArticle[]),
    pressFeeds(),
  ])
  let focused: GdeltArticle[] = []
  if (info && info.cls === "action") {
    const name = info.name.replace(/,? (Inc|Corp|Corporation|Ltd|plc|Co)\.?$/i, "")
    focused = await quick(cached("gdelt", `news:${info.symbol}`, 2 * H, async () => gdeltArticles(await gdelt(`query=${encodeURIComponent(`"${name}" sourcelang:english`)}&mode=artlist&maxrecords=25&sort=datedesc&timespan=7d`)), { swr: true, valid: (v) => v.length > 0 }), 4000, [] as GdeltArticle[])
  }
  const items = [
    ...feeds.slice(0, 40).map((f) => ({ title: f.title, url: f.link, date: f.date, source: `${f.cb} · ${f.kind}`, ...tagNews(f.title), official: true })),
    ...press.map((a) => ({ title: a.title, url: a.link, date: a.date, source: a.source, ...tagNews(a.title), official: false })),
    ...markets.map((a) => ({ title: a.title, url: a.url, date: a.seendate || null, source: a.domain, ...tagNews(a.title), official: false })),
    ...focused.map((a) => ({ title: a.title, url: a.url, date: a.seendate || null, source: a.domain, symbols: [info!.symbol], impact: tagNews(a.title).impact, official: false })),
  ]
  const seen = new Set<string>()
  const list = items.filter((i) => { const k = i.title.toLowerCase().slice(0, 80); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
  const filtered = info ? list.filter((i) => i.symbols.includes(info.symbol) || (info.cls === "forex" && i.symbols.some((s) => s.includes(info.symbol.slice(0, 3)) || s.includes(info.symbol.slice(3))))) : list
  return { symbol: info?.symbol ?? null, items: (info && filtered.length ? filtered : list).slice(0, 120), filteredEmpty: !!info && !filtered.length, pressPending: !markets.length && !press.length }
}

// ─── ELEC : décisions de taux et actualité politique ────────────────────────
/** Uniquement des données publiées : décisions et votes du calendrier ForexFactory, titres de la presse mondiale (GDELT). */
export async function getElections() {
  const elections = GEO_THEMES.find((t) => t.id === "elections")!
  const [cal, news] = await Promise.all([
    ffCalendar(),
    Promise.race([theme(elections).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]),
  ])
  const meetings = cal.filter((e) => /(rate decision|monetary policy|cash rate|bank rate|policy rate|fomc|overnight rate)/i.test(e.event) && e.at > Date.now() - 6 * H)
  const votes = cal.filter((e) => /(election|vote|referendum|budget)/i.test(e.event) && e.at > Date.now() - 6 * H)
  return { meetings, votes, articles: news?.articles ?? [], pressPending: !news, paused: (G.__gdeltPauseUntil ?? 0) > Date.now() }
}

export async function getCalendar() {
  const items = await ffCalendar()
  return { items, now: Date.now() }
}
