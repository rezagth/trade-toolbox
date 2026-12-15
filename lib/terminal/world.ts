import "server-only"
import { parseEurostat } from "./eurouk-calc"
import { getScreener } from "./boards"
import { perf, sma } from "./indicators"
import { fredSeries } from "./macro"
import { summarize, transform, type IndicatorDef, type Obs } from "./macro-calc"
import { closesOf, getBars, mapLimit } from "./market"
import { cached, fetchJson, fetchText } from "./sources"
import {
  at, changeCorrelation, changeOver, compositeScore, COUNTRIES, daysAgo, hawkDove, impliedPath, last, netLiquidity, parseCsv, parseFf, parseRss,
  percentile, periodEnd, recessionProbability, sample, sdmxByArea, sentimentLabel, surpriseVsTrend, wordDiff, type CalItem, type FeedItem, type FfEvent, type Signal,
} from "./world-calc"

const H = 3_600_000
const areas = (k: "bis" | "oecd" | "wb") => COUNTRIES.map((c) => c[k]).join("+")

// ─── Sources mondiales ──────────────────────────────────────────────────────
/** Taux directeurs quotidiens (BRI), 400 dernières observations par pays ; pour la Fed, complétés par la fourchette cible publiée chaque jour sur FRED (la BRI a quelques jours de retard). */
export async function bisRates(): Promise<Record<string, Obs[]>> {
  const [bis, up, lo] = await Promise.all([
    cached("bis", "cbpol", 12 * H, async () => sdmxByArea(await fetchText(`https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.${areas("bis")}?lastNObservations=400&format=csv`, 40000)), { valid: (v) => Object.keys(v).length > 3 }).catch(() => ({} as Record<string, Obs[]>)),
    fredSeries("DFEDTARU", "2025-01-01"), fredSeries("DFEDTARL", "2025-01-01"),
  ])
  const us = [...(bis.US ?? [])]
  const lastDate = us.at(-1)?.date ?? ""
  for (const u of up) {
    if (u.date <= lastDate) continue
    const l = at(lo, u.date)
    if (l && l.date === u.date) us.push({ date: u.date, value: (u.value + l.value) / 2 })
  }
  return { ...bis, US: us }
}

const OECD = {
  cpi: (a: string) => `OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/${a}.M.N.CPI.PA._T.N.GY?lastNObservations=36`,
  une: (a: string) => `OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/${a}.UNE_LF_M...Y._T.Y_GE15..M?lastNObservations=36`,
  gdp: (a: string) => `OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q..${a}.S1..B1GQ......GY.?lastNObservations=12`,
  cli: (a: string) => `OECD.SDD.STES,DSD_STES@DF_CLI,4.1/${a}.M.LI...AA...H?lastNObservations=36`,
  st3m: (a: string) => `OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/${a}.M.IR3TIB.PA.....?lastNObservations=30`,
  lt10y: (a: string) => `OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/${a}.M.IRLT.PA.....?lastNObservations=30`,
}
/** L'OCDE répond en erreur 500 aux requêtes simultanées : les appels passent un par un, avec une nouvelle tentative. */
let oecdQueue: Promise<unknown> = Promise.resolve()
function oecdFetch(url: string): Promise<string> {
  const run = oecdQueue.then(async () => {
    try { return await fetchText(url, 45000) } catch {
      await new Promise((r) => setTimeout(r, 3000))
      return fetchText(url, 45000)
    }
  })
  oecdQueue = run.catch(() => {})
  return run
}
/** Requête OCDE libre (zone et fréquence au choix), gardée 24 h : sert aux séries absentes du panel principal. */
export async function oecdPath(name: string, path: string): Promise<Record<string, Obs[]>> {
  return cached("oecd", name, 24 * H, async () => sdmxByArea(await oecdFetch(`https://sdmx.oecd.org/public/rest/data/${path}&dimensionAtObservation=AllDimensions&format=csvfilewithlabels`)), { valid: (v) => Object.keys(v).length > 0 }).catch(() => ({}))
}
/**
 * Copie des séries OCDE chez DBnomics (service public de la Banque de France et du Cepremap), utilisée quand le site
 * de l'OCDE ne répond pas : il refuse souvent les serveurs d'hébergement. Les données y arrivent avec quelques mois de
 * retard, et leur date est affichée.
 */
const DBNOMICS: Partial<Record<keyof typeof OECD, (a: string) => string>> = {
  cpi: (a) => `OECD/DSD_PRICES@DF_PRICES_ALL/${a}.M.N.CPI.PA._T.N.GY`,
  cli: (a) => `OECD/DSD_STES@DF_CLI/${a}.M.LI.IX._Z.AA.IX._Z.H`,
}
async function dbnomics(kind: keyof typeof OECD, list: string[]): Promise<Record<string, Obs[]>> {
  const id = DBNOMICS[kind]
  if (!id) throw new Error("pas de copie DBnomics")
  const j = await fetchJson<{ series?: { docs?: { series_code: string; period: string[]; value: (number | string)[] }[] } }>(`https://api.db.nomics.world/v22/series?series_ids=${list.map(id).join(",")}&observations=1&limit=50`, 40000)
  const out: Record<string, Obs[]> = {}
  for (const d of j.series?.docs ?? []) {
    const area = d.series_code.split(".")[0]
    out[area] = d.period.map((p, i) => ({ date: periodEnd(p), value: Number(d.value[i]) })).filter((o) => Number.isFinite(o.value)).slice(-36)
  }
  return out
}
/** L'OCDE ne calcule pas d'indicateur avancé pour la zone euro : celui des quatre grands pays (G4E) en tient lieu. */
const oecdAreas = (kind: keyof typeof OECD) => COUNTRIES.map((c) => c.oecd).concat(kind === "cli" ? ["G4E"] : [])
export async function oecd(kind: keyof typeof OECD): Promise<Record<string, Obs[]>> {
  const list = oecdAreas(kind)
  return cached("oecd", kind, 24 * H, async () => {
    let out: Record<string, Obs[]>
    try {
      out = sdmxByArea(await oecdFetch(`https://sdmx.oecd.org/public/rest/data/${OECD[kind](list.join("+"))}&dimensionAtObservation=AllDimensions&format=csvfilewithlabels`))
      if (Object.keys(out).length <= 2) throw new Error("réponse OCDE incomplète")
    } catch (e) {
      if (!DBNOMICS[kind]) throw e
      out = await dbnomics(kind, list)
    }
    if (out.G4E && !out.EA20?.length) out.EA20 = out.G4E
    return out
  }, { valid: (v) => Object.keys(v).length > 2 }).catch(() => ({}))
}

/** PPA de la zone euro : la Banque mondiale ne la publie pas ; moyenne des cinq plus grandes économies, pondérée par leur PIB. */
const EURO_PPP_WEIGHTS: Record<string, number> = { DEU: 0.3, FRA: 0.21, ITA: 0.15, ESP: 0.11, NLD: 0.08 }
export async function euroAreaPpp(): Promise<Obs[]> {
  return cached("worldbank", "ppp-euro5", 7 * 24 * H, async () => {
    const j = await fetchJson<[unknown, { countryiso3code: string; date: string; value: number | null }[] | null]>(`https://api.worldbank.org/v2/country/DEU;FRA;ITA;ESP;NLD/indicator/PA.NUS.PPP?format=json&mrv=6&per_page=100`, 60000)
    const byYear = new Map<string, { sum: number; w: number }>()
    for (const r of j[1] ?? []) {
      const w = EURO_PPP_WEIGHTS[r.countryiso3code]
      if (r.value == null || !w) continue
      const b = byYear.get(r.date) ?? { sum: 0, w: 0 }
      b.sum += r.value * w; b.w += w
      byYear.set(r.date, b)
    }
    return [...byYear.entries()].filter(([, b]) => b.w > 0.8).map(([y, b]) => ({ date: `${y}-12-31`, value: b.sum / b.w })).sort((a, b) => a.date.localeCompare(b.date))
  }, { valid: (v) => v.length > 0 }).catch(() => [])
}

/** Attend une source lente au plus `ms` : au-delà, la réponse part sans elle et la source finit de se charger en cache. */
function quick<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))])
}

/** Séries de la BCE (zone euro), plus fraîches que l'OCDE pour l'inflation et le chômage. */
async function ecb(flowKey: string): Promise<Obs[]> {
  return cached("ecb", flowKey, 24 * H, async () => {
    const rows = parseCsv(await fetchText(`https://data-api.ecb.europa.eu/service/data/${flowKey}?lastNObservations=36&format=csvdata`, 30000))
    return rows.map((r) => ({ date: r.TIME_PERIOD.length === 7 ? `${r.TIME_PERIOD}-15` : r.TIME_PERIOD, value: parseFloat(r.OBS_VALUE) })).filter((o) => Number.isFinite(o.value)).sort((a, b) => a.date.localeCompare(b.date))
  }, { valid: (v) => v.length > 0 }).catch(() => [])
}

/**
 * Inflation de la zone euro : la série ICP de la BCE s'est arrêtée en décembre 2025 (changement de méthode d'Eurostat).
 * Nouvelle série Eurostat (ECOICOP v2), complétée par l'ancienne pour l'historique.
 */
async function eurostatHicp(): Promise<Obs[]> {
  const [fresh, old] = await Promise.all([
    cached("eurostat", "hicp-v2-EA", 12 * H, async () => {
      const j = await fetchJson<{ value?: Record<string, number>; dimension?: { time?: { category?: { index?: Record<string, number> } } } }>(
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=TOTAL&sinceTimePeriod=2023-01", 30000, { "User-Agent": "TradeToolbox" })
      return parseEurostat(j).map((o) => ({ date: `${o.date}-15`, value: o.value }))
    }, { valid: (v) => v.length > 0 }).catch(() => [] as Obs[]),
    ecb("ICP/M.U2.N.000000.4.ANR"),
  ])
  const seen = new Set(fresh.map((o) => o.date))
  return [...old.filter((o) => !seen.has(o.date)), ...fresh].sort((a, b) => a.date.localeCompare(b.date))
}

/** Indicateurs annuels de la Banque mondiale pour les 9 économies (dernières valeurs disponibles). */
export async function worldBank(indicator: string): Promise<Record<string, Obs[]>> {
  return cached("worldbank", indicator, 7 * 24 * H, async () => {
    const j = await fetchJson<[unknown, { country: { id: string }; countryiso3code: string; date: string; value: number | null }[] | null]>(`https://api.worldbank.org/v2/country/${COUNTRIES.map((c) => c.wb).join(";")}/indicator/${indicator}?format=json&mrv=6&per_page=500`, 120000)
    const out: Record<string, Obs[]> = {}
    for (const r of j[1] ?? []) {
      if (r.value == null) continue
      const c = COUNTRIES.find((x) => x.wb === r.country.id || x.wb === r.countryiso3code)
      if (c) (out[c.wb] ??= []).push({ date: `${r.date}-12-31`, value: r.value })
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => a.date.localeCompare(b.date))
    return out
  }, { valid: (v) => Object.keys(v).length > 2 }).catch(() => ({}))
}

/** Calendrier économique de la semaine et de la suivante (ForexFactory). */
export async function ffCalendar(): Promise<CalItem[]> {
  // La semaine suivante n'est publiée qu'en cours de semaine : une absence (404) n'est pas une panne.
  const week = (w: string) => cached("ffcal", w, 2 * H, async () => {
    try { return parseFf(await fetchJson<FfEvent[]>(`https://nfs.faireconomy.media/ff_calendar_${w}.json`, 20000)) } catch (e) {
      if (w === "nextweek" && /HTTP 404/.test((e as Error).message)) return []
      throw e
    }
  }, { valid: (v) => w === "nextweek" || v.length > 0 }).catch(() => [] as CalItem[])
  const [a, b] = await Promise.all([week("thisweek"), week("nextweek")])
  const seen = new Set<string>()
  return [...a, ...b].filter((e) => { const k = `${e.currency}${e.at}${e.event}`; if (seen.has(k)) return false; seen.add(k); return true }).sort((x, y) => x.at - y.at)
}

// ─── ECOW : tableau de bord monde ───────────────────────────────────────────
export async function getWorld() {
  const [rates, cpi, une, gdp, cli, debt, eaHicp, eaUne] = await Promise.all([
    bisRates(), oecd("cpi"), oecd("une"), oecd("gdp"), oecd("cli"), quick(worldBank("GC.DOD.TOTL.GD.ZS"), 12000, {} as Record<string, Obs[]>),
    eurostatHicp(), ecb("LFSI/M.I9.S.UNEHRT.TOTAL0.15_74.T"),
  ])
  const pick = (m: Record<string, Obs[]>, k: string, override?: Obs[]) => (override?.length && (!m[k]?.length || override.at(-1)!.date >= m[k].at(-1)!.date) ? override : m[k] ?? [])
  // Une série arrêtée depuis plus de 13 mois (Japon dans l'OCDE, par exemple) est écartée plutôt que de fausser le taux réel.
  const fresh = (o: Obs[]) => (o.length && Date.now() - Date.parse(o.at(-1)!.date) < 400 * 86_400_000 ? o : [])
  const rows = COUNTRIES.map((c) => {
    const r = rates[c.bis] ?? [], i = fresh(pick(cpi, c.oecd, c.ccy === "EUR" ? eaHicp : undefined)), u = fresh(pick(une, c.oecd, c.ccy === "EUR" ? eaUne : undefined)), g = fresh(gdp[c.oecd] ?? []), l = fresh(cli[c.oecd] ?? [])
    const rate = last(r)?.value ?? null, infl = last(i)?.value ?? null
    return {
      ...c,
      rate, rateDate: last(r)?.date ?? null, rate6m: changeOver(r, 182),
      cpi: infl, cpiDate: last(i)?.date?.slice(0, 7) ?? null, cpiChg3m: changeOver(i, 92), cpiSpark: i.slice(-24).map((o) => o.value),
      unemployment: last(u)?.value ?? null, uneDate: last(u)?.date?.slice(0, 7) ?? null, uneChg6m: changeOver(u, 182),
      gdp: last(g)?.value ?? null, gdpDate: last(g)?.date?.slice(0, 7) ?? null,
      cli: last(l)?.value ?? null, cliChg3m: changeOver(l, 92), cliSpark: l.slice(-24).map((o) => o.value),
      realRate: rate != null && infl != null ? rate - infl : null,
      debt: last(debt[c.wb] ?? [])?.value ?? null, debtYear: last(debt[c.wb] ?? [])?.date.slice(0, 4) ?? null,
    }
  })
  return { rows, asOf: new Date().toISOString() }
}

// ─── CB : banques centrales ─────────────────────────────────────────────────
/** Décisions de taux dans le calendrier ForexFactory. */
export const RATE_EVENT = /(rate decision|rate statement|cash rate|policy rate|bank rate|interest rate decision|monetary policy statement|federal funds rate|main refinancing rate|overnight rate|official cash rate)/i
// La RBA refuse les accès automatisés (403) : elle n'est pas suivie. Les flux mêlant recherche et politique monétaire sont filtrés.
const MONETARY = /monetary|policy|rate|statement|outlook|minutes|summary of opinions|governor|speech|inflation|ocr|economic/i
const FEEDS: { cb: string; url: string; kind: "Communiqué" | "Discours"; only?: RegExp }[] = [
  { cb: "Fed", url: "https://www.federalreserve.gov/feeds/press_monetary.xml", kind: "Communiqué" },
  { cb: "Fed", url: "https://www.federalreserve.gov/feeds/speeches.xml", kind: "Discours" },
  { cb: "BCE", url: "https://www.ecb.europa.eu/rss/press.html", kind: "Communiqué" },
  { cb: "BoE", url: "https://www.bankofengland.co.uk/rss/news", kind: "Communiqué" },
  { cb: "BoJ", url: "https://www.boj.or.jp/en/rss/whatsnew.xml", kind: "Communiqué", only: MONETARY },
  { cb: "BoC", url: "https://www.bankofcanada.ca/content_type/press-releases/feed/", kind: "Communiqué" },
  { cb: "BNS", url: "https://www.snb.ch/public/rss/en/pressrel", kind: "Communiqué" },
  { cb: "RBNZ", url: "https://www.rbnz.govt.nz/feeds/news", kind: "Communiqué", only: MONETARY },
]
export async function centralBankFeeds(): Promise<(FeedItem & { cb: string; kind: string })[]> {
  const lists = await mapLimit(FEEDS, 4, (f) => cached("feeds", f.url, 1 * H, async () => parseRss(await fetchText(f.url, 20000), f.cb), { valid: (v) => v.length > 0 }).then((items) => items.filter((i) => !f.only || f.only.test(i.title)).map((i) => ({ ...i, cb: f.cb, kind: f.kind }))).catch(() => []))
  return lists.flat().sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
}

/** Texte des deux derniers communiqués du FOMC, pour la comparaison mot à mot. */
async function fomcStatements() {
  const items = (await centralBankFeeds()).filter((i) => i.cb === "Fed" && /FOMC statement|issues FOMC statement/i.test(i.title)).slice(0, 2)
  return mapLimit(items, 2, (i) => cached("feeds", `stmt:${i.link}`, 30 * 24 * H, async () => {
    const html = await fetchText(i.link, 20000)
    const body = /<div[^>]+id="article"[^>]*>([\s\S]*?)(?:<div[^>]+id="lastUpdate"|<\/main>)/i.exec(html)?.[1] ?? html
    let text = body.replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "'").replace(/[ \t]+/g, " ").trim()
    const cut = text.search(/For media inquiries|Implementation Note issued/i)
    if (cut > 0) text = text.slice(0, cut)
    return { title: i.title, date: i.date, link: i.link, text: text.replace(/\s*\n\s*/g, "\n").trim() }
  }, { valid: (v) => v.text.length > 200 }).catch(() => null))
}

export async function getCentralBanks() {
  const [rates, cal, feeds, dff, b3, b6, b12, s2, stmts] = await Promise.all([
    bisRates(), ffCalendar(), centralBankFeeds(), fredSeries("DFF", "2024-01-01"), fredSeries("DTB3", "2024-01-01"), fredSeries("DTB6", "2024-01-01"), fredSeries("DTB1YR", "2024-01-01"), fredSeries("DGS2", "2024-01-01"), fomcStatements(),
  ])
  const banks = COUNTRIES.map((c) => {
    const r = rates[c.bis] ?? []
    let lastChange: { date: string; from: number; to: number } | null = null
    for (let k = r.length - 1; k > 0; k--) if (r[k].value !== r[k - 1].value) { lastChange = { date: r[k].date, from: r[k - 1].value, to: r[k].value }; break }
    const next = cal.find((e) => e.currency === c.ccy && RATE_EVENT.test(e.event) && e.at > Date.now() - 3 * H) ?? null
    const recent = feeds.filter((f) => f.cb === c.cb && f.date && Date.parse(f.date) > Date.now() - 45 * 86_400_000)
    const tone = recent.length ? hawkDove(recent.map((f) => `${f.title}. ${f.description}`).join(" ")) : null
    return { ...c, rate: last(r)?.value ?? null, date: last(r)?.date ?? null, lastChange, next, tone, items: recent.length }
  })
  const path = impliedPath(last(dff)?.value ?? null, [
    { label: "3 mois", months: 3, value: last(b3)?.value ?? null }, { label: "6 mois", months: 6, value: last(b6)?.value ?? null },
    { label: "1 an", months: 12, value: last(b12)?.value ?? null }, { label: "2 ans", months: 24, value: last(s2)?.value ?? null },
  ])
  const [cur, prev] = stmts
  // Restes de la page (boutons de partage) retirés avant la comparaison
  const clean = (t: string) => t.replace(/\bShare\b\s*/g, "").replace(/(-->\s*)+/g, "").replace(/\s+/g, " ").trim()
  const diff = cur && prev ? { current: { title: cur.title, date: cur.date, link: cur.link }, previous: { title: prev.title, date: prev.date, link: prev.link }, segments: wordDiff(clean(prev.text), clean(cur.text)), toneNow: hawkDove(cur.text), tonePrev: hawkDove(prev.text) } : null
  return {
    banks,
    fedPath: { policy: last(dff)?.value ?? null, points: path },
    feed: feeds.slice(0, 40).map((f) => ({ ...f, tone: hawkDove(`${f.title}. ${f.description}`) })),
    diff,
  }
}

// ─── INFL / LAB / GROW / HOUSE / CREDIT : séries détaillées ─────────────────
const D = (id: string, label: string, unit: string, tf: IndicatorDef["tf"], good: IndicatorDef["good"], decimals = 2): IndicatorDef => ({ id, label, group: "", unit, tf, good, decimals })
export const TOPICS: Record<string, { title: string; series: IndicatorDef[]; chart: string[] }> = {
  inflation: {
    title: "Inflation US en détail",
    chart: ["CPIAUCSL", "CPILFESL", "PCEPILFE"],
    series: [
      D("CPIAUCSL", "CPI global", "% a/a", "yoy", -1), D("CPILFESL", "CPI sous-jacent", "% a/a", "yoy", -1), D("PCEPI", "PCE global", "% a/a", "yoy", -1), D("PCEPILFE", "PCE sous-jacent (cible Fed 2 %)", "% a/a", "yoy", -1),
      D("CUSR0000SAH1", "Logement (shelter)", "% a/a", "yoy", -1), D("CUSR0000SASLE", "Services hors énergie", "% a/a", "yoy", -1), D("CUSR0000SACL1E", "Biens hors alimentation et énergie", "% a/a", "yoy", -1),
      D("CPIENGSL", "Énergie", "% a/a", "yoy", -1), D("CPIUFDSL", "Alimentation", "% a/a", "yoy", -1), D("CORESTICKM159SFRBATL", "Inflation « collante » (Fed d'Atlanta)", "% a/a", "level", -1),
      D("PPIFIS", "Prix à la production (demande finale)", "% a/a", "yoy", -1), D("IR", "Prix à l'importation", "% a/a", "yoy", -1),
      D("T5YIE", "Inflation anticipée 5 ans", "%", "level", -1), D("T10YIE", "Inflation anticipée 10 ans", "%", "level", -1), D("T5YIFR", "Inflation anticipée 5 ans dans 5 ans", "%", "level", -1),
      D("MICH", "Inflation attendue par les ménages (1 an)", "%", "level", -1, 1), D("ECIWAG", "Coût salarial (ECI salaires)", "% a/a", "yoy", -1),
    ],
  },
  labor: {
    title: "Marché du travail US",
    chart: ["UNRATE", "SAHMREALTIME"],
    series: [
      D("UNRATE", "Taux de chômage", "%", "level", -1, 1), D("U6RATE", "Chômage élargi (U-6)", "%", "level", -1, 1), D("SAHMREALTIME", "Règle de Sahm (≥ 0,5 = récession)", "pt", "level", -1),
      D("PAYEMS", "Créations d'emplois (NFP)", "k", "diff", 1, 0), D("USPRIV", "Emplois privés", "k", "diff", 1, 0), D("ICSA", "Inscriptions hebdomadaires", "k", "level", -1, 0), D("CCSA", "Chômeurs indemnisés", "k", "level", -1, 0),
      D("JTSJOL", "Offres d'emploi (JOLTS)", "k", "level", 1, 0), D("JTSQUR", "Taux de démission", "%", "level", 1, 1), D("CIVPART", "Taux de participation", "%", "level", 1, 1), D("EMRATIO", "Taux d'emploi", "%", "level", 1, 1),
      D("CES0500000003", "Salaire horaire moyen", "% a/a", "yoy", 0), D("AWHAETP", "Heures hebdomadaires", "h", "level", 1, 1),
    ],
  },
  growth: {
    title: "Croissance et activité US",
    chart: ["INDPRO", "RSAFS"],
    series: [
      D("GDPC1", "PIB réel (trimestre annualisé)", "%", "qoqAnn", 1, 1), D("GDPNOW", "GDPNow (Fed d'Atlanta, en cours)", "%", "level", 1, 1), D("INDPRO", "Production industrielle", "% a/a", "yoy", 1, 1),
      D("RSAFS", "Ventes au détail", "% a/a", "yoy", 1, 1), D("RRSFS", "Ventes au détail réelles", "% a/a", "yoy", 1, 1), D("PCEC96", "Consommation réelle", "% a/a", "yoy", 1, 1),
      D("DGORDER", "Commandes de biens durables", "% a/a", "yoy", 1, 1), D("NEWORDER", "Commandes de biens d'équipement", "% a/a", "yoy", 1, 1), D("TCU", "Taux d'utilisation des capacités", "%", "level", 1, 1),
      D("UMCSENT", "Confiance des ménages (Michigan)", "pts", "level", 1, 1), D("BSCICP03USM665S", "Confiance des industriels (OCDE)", "pts", "level", 1, 1), D("USSLIND", "Indicateur avancé US (Fed de Philadelphie)", "%", "level", 1, 2),
    ],
  },
  housing: {
    title: "Immobilier US",
    chart: ["HOUST", "PERMIT"],
    series: [
      D("HOUST", "Mises en chantier", "k", "level", 1, 0), D("PERMIT", "Permis de construire", "k", "level", 1, 0), D("HSN1F", "Ventes de logements neufs", "k", "level", 1, 0), D("EXHOSLUSM495S", "Ventes de logements anciens", "M", "level", 1, 2),
      D("CSUSHPINSA", "Prix des logements (Case-Shiller)", "% a/a", "yoy", 0, 1), D("MORTGAGE30US", "Taux immobilier 30 ans", "%", "level", -1), D("MSACSR", "Stock de logements neufs (mois)", "mois", "level", -1, 1),
    ],
  },
  credit: {
    title: "Crédit et conditions financières",
    chart: ["BAMLH0A0HYM2", "BAMLC0A0CM"],
    series: [
      D("BAMLH0A0HYM2", "Écart high yield", "%", "level", -1), D("BAMLC0A0CM", "Écart investment grade", "%", "level", -1), D("BAMLH0A3HYC", "Écart CCC (le plus risqué)", "%", "level", -1),
      D("NFCI", "Conditions financières (Chicago Fed)", "", "level", -1, 3), D("STLFSI4", "Stress financier (Saint-Louis)", "", "level", -1, 2), D("DRTSCILM", "Banques qui durcissent le crédit (entreprises)", "%", "level", -1, 1),
      D("TOTALSL", "Crédit à la consommation", "% a/a", "yoy", 1, 1), D("DRCCLACBS", "Défauts sur cartes de crédit", "%", "level", -1), D("M2SL", "Masse monétaire M2", "% a/a", "yoy", 1, 1),
    ],
  },
}

export async function getTopic(topic: string) {
  const t = TOPICS[topic] ?? TOPICS.inflation
  const raw = await mapLimit(t.series, 6, async (d) => ({ d, obs: await fredSeries(d.id, "2016-01-01") }))
  const rows = raw.map(({ d, obs }) => summarize(d, obs))
  const chart = t.chart.map((id) => {
    const r = raw.find((x) => x.d.id === id)
    return r ? { id, label: r.d.label, unit: r.d.unit, points: sample(transform(r.obs, r.d.tf), 365 * 5, 30) } : null
  }).filter(Boolean)
  return { topic, title: t.title, topics: Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, v.title])), rows, chart }
}

// ─── LIQ : liquidité ────────────────────────────────────────────────────────
export async function getLiquidity() {
  const [walcl, tga, rrp, reserves, m2, spx, nas] = await Promise.all([
    fredSeries("WALCL", "2019-01-01"), fredSeries("WTREGEN", "2019-01-01"), fredSeries("RRPONTSYD", "2019-01-01"), fredSeries("WRESBAL", "2019-01-01"), fredSeries("M2SL", "2019-01-01"),
    getBars("SPX", "1wk").catch(() => null), getBars("NAS100", "1wk").catch(() => null),
  ])
  const net = netLiquidity(walcl, tga, rrp)
  const toObs = (b: Awaited<ReturnType<typeof getBars>> | null): Obs[] => (b?.bars ?? []).map((x) => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), value: x.c }))
  const spxObs = toObs(spx), nasObs = toObs(nas)
  const l = last(net)
  const ch = (d: number) => changeOver(net, d)
  return {
    net: l?.value ?? null, date: l?.date ?? null, ch4w: ch(28), ch13w: ch(91), ch52w: ch(364),
    components: {
      balance: last(walcl) ? last(walcl)!.value / 1000 : null, balance13w: changeOver(walcl, 91) != null ? changeOver(walcl, 91)! / 1000 : null,
      tga: last(tga) ? last(tga)!.value / 1000 : null, tga13w: changeOver(tga, 91) != null ? changeOver(tga, 91)! / 1000 : null,
      rrp: last(rrp)?.value ?? null, rrp13w: changeOver(rrp, 91), reserves: last(reserves) ? last(reserves)!.value / 1000 : null,
      m2yoy: last(transform(m2, "yoy"))?.value ?? null,
    },
    corrSpx: changeCorrelation(net.slice(-104), spxObs), corrNas: changeCorrelation(net.slice(-104), nasObs),
    chart: { net: sample(net, 365 * 3, 7), spx: sample(spxObs, 365 * 3, 7) },
    priceSource: spx?.source ?? null,
  }
}

// ─── REC : risque de récession ──────────────────────────────────────────────
export async function getRecession() {
  const ids = ["T10Y3M", "T10Y2Y", "SAHMREALTIME", "ICSA", "BAMLH0A0HYM2", "NFCI", "UMCSENT", "PERMIT", "INDPRO", "USSLIND", "RRSFS"]
  const s = Object.fromEntries(await mapLimit(ids, 6, async (id) => [id, await fredSeries(id, "2015-01-01")] as const))
  const cli = (await oecd("cli")).USA ?? []
  const v = (id: string) => last(s[id] ?? [])?.value ?? null
  const spread = v("T10Y3M")
  const prob = spread != null ? recessionProbability(spread) : null
  const claims = s.ICSA ?? []
  const claims4 = claims.slice(-4).reduce((a, o) => a + o.value, 0) / Math.max(1, Math.min(4, claims.length))
  const claimsLow = Math.min(...claims.slice(-52).map((o) => o.value))
  const yoy = (id: string) => last(transform(s[id] ?? [], "yoy"))?.value ?? null
  const hy = v("BAMLH0A0HYM2"), hy6m = changeOver(s.BAMLH0A0HYM2 ?? [], 182)
  const signals: Signal[] = [
    { label: "Pente 10 ans − 3 mois", value: spread != null ? `${spread.toFixed(2)} pt` : "n/d", status: spread == null ? "ok" : spread < 0 ? "alert" : spread < 0.5 ? "warn" : "ok", detail: "Une courbe inversée a précédé chaque récession US depuis 1970, avec 6 à 18 mois d'avance." },
    { label: "Probabilité de récession à 12 mois (modèle Fed de New York)", value: prob != null ? `${(prob * 100).toFixed(0)} %` : "n/d", status: prob == null ? "ok" : prob > 0.4 ? "alert" : prob > 0.25 ? "warn" : "ok", detail: "Calculée à partir de la pente 10 ans − 3 mois (modèle d'Estrella et Mishkin)." },
    { label: "Règle de Sahm", value: v("SAHMREALTIME") != null ? `${v("SAHMREALTIME")!.toFixed(2)} pt` : "n/d", status: (v("SAHMREALTIME") ?? 0) >= 0.5 ? "alert" : (v("SAHMREALTIME") ?? 0) >= 0.3 ? "warn" : "ok", detail: "Hausse du chômage moyen sur 3 mois face à son plus bas sur 12 mois ; 0,5 pt ou plus signale une récession en cours." },
    { label: "Inscriptions au chômage (moyenne 4 semaines)", value: Number.isFinite(claims4) ? `${(claims4 / 1000).toFixed(0)} k` : "n/d", status: claims4 > claimsLow * 1.25 ? "alert" : claims4 > claimsLow * 1.12 ? "warn" : "ok", detail: `Plus bas sur 1 an : ${(claimsLow / 1000).toFixed(0)} k. Une hausse de plus de 20 % précède souvent les récessions.` },
    { label: "Écart de crédit high yield", value: hy != null ? `${hy.toFixed(2)} %` : "n/d", status: hy == null ? "ok" : hy > 6 || (hy6m ?? 0) > 1.5 ? "alert" : hy > 4.5 || (hy6m ?? 0) > 0.75 ? "warn" : "ok", detail: `Évolution sur 6 mois : ${hy6m != null ? `${hy6m >= 0 ? "+" : ""}${hy6m.toFixed(2)} pt` : "n/d"}. Le crédit s'écarte avant les actions.` },
    { label: "Conditions financières (NFCI)", value: v("NFCI")?.toFixed(2) ?? "n/d", status: (v("NFCI") ?? -1) > 0 ? "alert" : (v("NFCI") ?? -1) > -0.3 ? "warn" : "ok", detail: "Au-dessus de 0 : conditions plus serrées que la moyenne." },
    { label: "Indicateur avancé OCDE (États-Unis)", value: last(cli)?.value?.toFixed(2) ?? "n/d", status: (last(cli)?.value ?? 100) < 99 && (changeOver(cli, 92) ?? 0) < 0 ? "alert" : (changeOver(cli, 92) ?? 0) < 0 ? "warn" : "ok", detail: "Sous 100 et en baisse : ralentissement attendu à 6-9 mois." },
    { label: "Permis de construire", value: yoy("PERMIT") != null ? `${yoy("PERMIT")!.toFixed(1)} % a/a` : "n/d", status: (yoy("PERMIT") ?? 0) < -15 ? "alert" : (yoy("PERMIT") ?? 0) < -5 ? "warn" : "ok", detail: "L'immobilier est l'un des premiers secteurs à ralentir." },
    { label: "Production industrielle", value: yoy("INDPRO") != null ? `${yoy("INDPRO")!.toFixed(1)} % a/a` : "n/d", status: (yoy("INDPRO") ?? 0) < -2 ? "alert" : (yoy("INDPRO") ?? 0) < 0 ? "warn" : "ok", detail: "Activité industrielle sur un an." },
    { label: "Ventes au détail réelles", value: yoy("RRSFS") != null ? `${yoy("RRSFS")!.toFixed(1)} % a/a` : "n/d", status: (yoy("RRSFS") ?? 0) < -1 ? "alert" : (yoy("RRSFS") ?? 0) < 0.5 ? "warn" : "ok", detail: "Consommation des ménages corrigée de l'inflation." },
    { label: "Confiance des ménages", value: v("UMCSENT")?.toFixed(1) ?? "n/d", status: (v("UMCSENT") ?? 100) < 60 ? "warn" : "ok", detail: "Moral des consommateurs (Michigan)." },
  ]
  const score = compositeScore(signals)
  return {
    score, label: score >= 55 ? "Risque élevé" : score >= 30 ? "Risque modéré" : "Risque faible", probability: prob, signals,
    chart: { spread: sample(s.T10Y3M ?? [], 365 * 8, 30), sahm: sample(s.SAHMREALTIME ?? [], 365 * 8, 30) },
  }
}

// ─── SURP : surprises économiques ───────────────────────────────────────────
const SURPRISE_SERIES: { id: string; label: string; tf: IndicatorDef["tf"]; good: 1 | -1 }[] = [
  { id: "PAYEMS", label: "Créations d'emplois", tf: "level", good: 1 }, { id: "UNRATE", label: "Chômage", tf: "level", good: -1 }, { id: "ICSA", label: "Inscriptions au chômage", tf: "level", good: -1 },
  { id: "CPILFESL", label: "Inflation sous-jacente (m/m)", tf: "level", good: -1 }, { id: "RSAFS", label: "Ventes au détail", tf: "level", good: 1 }, { id: "INDPRO", label: "Production industrielle", tf: "level", good: 1 },
  { id: "HOUST", label: "Mises en chantier", tf: "level", good: 1 }, { id: "DGORDER", label: "Biens durables", tf: "level", good: 1 }, { id: "UMCSENT", label: "Confiance des ménages", tf: "level", good: 1 },
  { id: "JTSJOL", label: "Offres d'emploi", tf: "level", good: 1 }, { id: "PCEC96", label: "Consommation réelle", tf: "level", good: 1 }, { id: "TCU", label: "Utilisation des capacités", tf: "level", good: 1 },
]
export async function getSurprise() {
  const [rows, cpi, une] = await Promise.all([
    mapLimit(SURPRISE_SERIES, 6, async (d) => {
      const obs = await fredSeries(d.id, "2018-01-01")
      const z = surpriseVsTrend(obs)
      return { ...d, date: last(obs)?.date ?? null, z, signed: z != null ? z * d.good : null }
    }),
    oecd("cpi"), oecd("une"),
  ])
  const valid = rows.filter((r) => r.signed != null)
  const us = valid.length ? valid.reduce((a, r) => a + Math.max(-3, Math.min(3, r.signed!)), 0) / valid.length : null
  const countries = COUNTRIES.map((c) => {
    const zi = surpriseVsTrend(cpi[c.oecd] ?? [], 18), zu = surpriseVsTrend(une[c.oecd] ?? [], 18)
    return { ccy: c.ccy, name: c.name, flag: c.flag, inflation: zi, unemployment: zu != null ? -zu : null }
  })
  return { us, rows, countries, note: "Écart du dernier chiffre à sa tendance récente, en écarts-types (sans consensus d'analystes, non disponible gratuitement)." }
}

// ─── VOL : volatilité ───────────────────────────────────────────────────────
export async function getVol() {
  const ids: [string, string][] = [["VIXCLS", "VIX (S&P 500, 30 jours)"], ["VXVCLS", "VIX 3 mois"], ["VXNCLS", "Volatilité du Nasdaq 100"], ["RVXCLS", "Volatilité du Russell 2000"], ["OVXCLS", "Volatilité du pétrole"], ["GVZCLS", "Volatilité de l'or"], ["VXEEMCLS", "Volatilité des émergents"]]
  const series = await mapLimit(ids, 6, async ([id, label]) => ({ id, label, obs: await fredSeries(id, "2018-01-01") }))
  const rows = series.map(({ id, label, obs }) => {
    const vals = obs.slice(-252).map((o) => o.value), l = last(obs)
    return { id, label, value: l?.value ?? null, date: l?.date ?? null, ch5d: changeOver(obs, 7), pct1y: l ? percentile(vals, l.value) : null, spark: obs.slice(-120).map((o) => o.value) }
  })
  const vix = series[0].obs, vix3m = series[1].obs
  const ratio = last(vix) && last(vix3m) ? last(vix)!.value / last(vix3m)!.value : null
  const spx = await getBars("SPX", "1d").catch(() => null)
  const c = spx ? closesOf(spx) : []
  const realized = (n: number) => {
    if (c.length < n + 1) return null
    const r = c.slice(-n - 1).map((v, i, a) => (i ? Math.log(v / a[i - 1]) : 0)).slice(1)
    const m = r.reduce((a, b) => a + b, 0) / r.length
    return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252) * 100
  }
  return {
    rows,
    termStructure: { ratio, state: ratio == null ? null : ratio > 1 ? "Inversée : stress immédiat (le marché craint les prochains jours)" : ratio > 0.92 ? "Plate : nervosité" : "Normale : marché calme" },
    realized: { rv20: realized(20), rv60: realized(60), vix: last(vix)?.value ?? null, premium: realized(20) != null && last(vix) ? last(vix)!.value - realized(20)! : null, source: spx?.source ?? null },
    chart: { vix: sample(vix, 365 * 2, 3), vix3m: sample(vix3m, 365 * 2, 3) },
  }
}

// ─── BRDTH : largeur de marché ──────────────────────────────────────────────
export async function getBreadth() {
  const s = await getScreener("all")
  const rows = s.rows
  const n = rows.length || 1
  const pct = (f: (r: (typeof rows)[number]) => boolean) => (rows.filter(f).length / n) * 100
  const bySector = Object.entries(rows.reduce<Record<string, typeof rows>>((m, r) => { (m[r.sector ?? "Autre"] ??= []).push(r); return m }, {})).map(([sector, rs]) => ({
    sector, n: rs.length, above50: (rs.filter((r) => r.aboveSma50).length / rs.length) * 100, above200: (rs.filter((r) => r.aboveSma200).length / rs.length) * 100,
    avg1m: rs.reduce((a, r) => a + (r.m1 ?? 0), 0) / rs.length,
  })).sort((a, b) => b.above50 - a.above50)
  return {
    total: rows.length, demo: rows.some((r) => r.source === "demo"),
    above50: pct((r) => r.aboveSma50), above200: pct((r) => r.aboveSma200),
    advancers: rows.filter((r) => (r.changePct ?? 0) > 0).length, decliners: rows.filter((r) => (r.changePct ?? 0) < 0).length,
    nearHigh: pct((r) => (r.fromHigh ?? -99) > -3), uptrend: pct((r) => r.trend === "Haussière"), downtrend: pct((r) => r.trend === "Baissière"),
    oversold: pct((r) => (r.rsi ?? 50) < 30), overbought: pct((r) => (r.rsi ?? 50) > 70),
    bySector,
  }
}

// ─── SENT : peur et avidité ─────────────────────────────────────────────────
export async function getSentiment() {
  const [vix, vix3m, hy, epu, spx, gold, breadth] = await Promise.all([
    fredSeries("VIXCLS", "2021-01-01"), fredSeries("VXVCLS", "2021-01-01"), fredSeries("BAMLH0A0HYM2", "2021-01-01"), fredSeries("USEPUINDXD", "2023-01-01"),
    getBars("SPX", "1d").catch(() => null), getBars("XAUUSD", "1d").catch(() => null), getBreadth().catch(() => null),
  ])
  const comps: { label: string; score: number; detail: string }[] = []
  const year = (o: Obs[]) => o.slice(-252).map((x) => x.value)
  const c = spx ? closesOf(spx) : []
  if (c.length > 130) {
    const s125 = sma(c, 125)
    const devs = c.slice(-252).map((v, i, a) => { const m = s125[c.length - a.length + i]; return m ? v / m - 1 : 0 })
    const dev = c.at(-1)! / (s125.at(-1) ?? c.at(-1)!) - 1
    comps.push({ label: "Momentum du S&P 500 (écart à la moyenne 125 jours)", score: percentile(devs, dev), detail: `${(dev * 100).toFixed(1)} %` })
  }
  if (last(vix)) comps.push({ label: "VIX (inversé)", score: 100 - percentile(year(vix), last(vix)!.value), detail: last(vix)!.value.toFixed(1) })
  if (last(vix) && last(vix3m)) {
    const ratios = vix.slice(-252).map((o) => { const b = at(vix3m, o.date); return b ? o.value / b.value : 1 })
    comps.push({ label: "Structure du VIX (inversée)", score: 100 - percentile(ratios, last(vix)!.value / last(vix3m)!.value), detail: (last(vix)!.value / last(vix3m)!.value).toFixed(2) })
  }
  if (last(hy)) comps.push({ label: "Écart de crédit high yield (inversé)", score: 100 - percentile(year(hy), last(hy)!.value), detail: `${last(hy)!.value.toFixed(2)} %` })
  const g = gold ? closesOf(gold) : []
  if (c.length > 21 && g.length > 21) {
    const diff = (perf(c, 20) ?? 0) - (perf(g, 20) ?? 0)
    const hist = c.slice(-252).map((_, i, a) => { const k = c.length - a.length + i; const gk = g.length - a.length + i; return k > 20 && gk > 20 ? (c[k] / c[k - 20] - g[gk] / g[gk - 20]) * 100 : 0 })
    comps.push({ label: "Demande de valeur refuge (actions contre or, 20 jours)", score: percentile(hist, diff), detail: `${diff >= 0 ? "+" : ""}${diff.toFixed(1)} pt` })
  }
  if (breadth && breadth.total > 10) comps.push({ label: "Largeur du marché (% au-dessus de la MM50)", score: breadth.above50, detail: `${breadth.above50.toFixed(0)} %` })
  if (epu.length > 30) {
    const avg7 = epu.slice(-7).reduce((a, o) => a + o.value, 0) / 7
    comps.push({ label: "Incertitude politique et économique (inversée)", score: 100 - percentile(year(epu), avg7), detail: avg7.toFixed(0) })
  }
  const score = comps.length ? Math.round(comps.reduce((a, x) => a + x.score, 0) / comps.length) : null
  return { score, label: score != null ? sentimentLabel(score) : "n/d", components: comps, demo: spx?.source === "demo" }
}

// ─── Petit état macro pour l'écran d'accueil et le copilote ─────────────────
export async function macroPulse() {
  const [rec, liq, sent] = await Promise.all([getRecession().catch(() => null), getLiquidity().catch(() => null), getSentiment().catch(() => null)])
  return {
    recession: rec ? { score: rec.score, label: rec.label, probability: rec.probability } : null,
    liquidity: liq ? { net: liq.net, ch4w: liq.ch4w, ch13w: liq.ch13w } : null,
    sentiment: sent ? { score: sent.score, label: sent.label } : null,
  }
}

export { daysAgo }
