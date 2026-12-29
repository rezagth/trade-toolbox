import { getFairValue, getScenarios, getZones } from "@/lib/terminal/expert"
import { prisma } from "@/lib/prisma"
import { checkAlerts } from "@/lib/terminal/alerts-check"
import { DEFAULT_KEYWORDS, watchNews, type NewsItem } from "@/lib/terminal/news-watch-calc"
import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { getBars, getQuotes, TIMEFRAMES, type Timeframe } from "@/lib/terminal/market"
import { getCorrelation, getIntraday, getRisk, getScreener, getSectors, getTech } from "@/lib/terminal/boards"
import { getCot, getCurve, getEconomy } from "@/lib/terminal/macro"
import { getCompany, getInsiders, SecConfigError } from "@/lib/terminal/sec"
import { computeRatios } from "@/lib/terminal/sec-parse"
import { isEquity, resolveSymbol, sectorOf, UNIVERSE } from "@/lib/terminal/symbols"
import { getStatus } from "@/lib/terminal/sources"
import { getBreadth, getCentralBanks, getLiquidity, getRecession, getSentiment, getSurprise, getTopic, getVol, getWorld } from "@/lib/terminal/world"
import { getCalendar, getCommodities, getElections, getFxFundamentals, getGeo, getNews, getStrength } from "@/lib/terminal/fxgeo"
import { getDividends, getEarnings, getFundScreener, getHolders, getQuality, getShortVolume, getValuation } from "@/lib/terminal/fund"
import { getEventStudy, getHeatmap, getSeasonality } from "@/lib/terminal/synth"
import { getBot } from "@/lib/terminal/bot"
import { getCryptoPaper } from "@/lib/terminal/crypto-paper"
import { getInvestorSheet } from "@/lib/terminal/investor"
import { getMonthlyReport } from "@/lib/terminal/exec"
import { getShadow } from "@/lib/terminal/shadow"
import { getMultiBias, getBiasTrack, recordBias } from "@/lib/terminal/bias"
import { getHourStats, getScan } from "@/lib/terminal/scan"
import { getGpr } from "@/lib/terminal/gpr"
import { getFedPath, getGlobalLiquidity, getMacroRegimes, getSurpriseIndex } from "@/lib/terminal/macro-adv"
import { getIndexValuation } from "@/lib/terminal/index-val"
import { getBiasBoard, getCurrencyProfile, getEventReactions, getRateSpread, getRatePricing } from "@/lib/terminal/fxfund"

export const dynamic = "force-dynamic"
import { assetBiasView, marketBriefView, slowView } from "@/lib/terminal/views"
import { getOverview } from "@/lib/terminal/overview"
import { getQuantStats, getRegression } from "@/lib/terminal/quant-stats"
import { getWorldBonds } from "@/lib/terminal/bonds"
import { researchHistory } from "@/lib/terminal/lab/jobs"
import { getStocksPaper } from "@/lib/terminal/stocks-paper"
import { getWeeklyPlan } from "@/lib/terminal/weekly-plan"
import { driversView, heavyEarningsView } from "@/lib/terminal/drivers"
import { getCountrySheet, getPlanes, getTraffic } from "@/lib/terminal/intel"
import { getAssetContext } from "@/lib/terminal/context"
import { getFusion } from "@/lib/fusion/serveur"
import { getCrises, getCrypto, getCycle, getDevises, getEpoque, getFicheDonnee, getMatieres, getModele, getObligations, getPanier, getRecherche } from "@/lib/moteur/serveur"
import { prepared } from "@/lib/terminal/sources"
import { getSeries } from "@/lib/terminal/explore"
import { getOptions } from "@/lib/terminal/options"
import { getConsensus, getMtf, getNowcast, getPair, getRelStrength } from "@/lib/terminal/pro"

export const maxDuration = 300

const num = (q: URLSearchParams, k: string) => { const v = q.get(k); const n = v == null || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : undefined }

/**
 * Données de marché du terminal, lecture seule : /api/terminal/data/<fonction>?s=SYMBOLE
 * quotes, bars, tech, intraday, company, insiders, economy, curve, cot, risk, sectors, screener, corr.
 */
const HANDLERS: Record<string, (q: URLSearchParams, userId: string) => Promise<unknown>> = {
  quotes: async (q) => getQuotes((q.get("s") ?? "").split(",")),
  ov: async (q) => getOverview(sym(q)),
  qnt: async (q) => getQuantStats(sym(q)),
  hra: async (q) => getRegression(sym(q), q.get("f") ?? "DXY", num(q, "w") ?? 60),
  wb: async () => slowView("wb"),
  options: async (q) => getOptions(sym(q)),
  volboard: async () => slowView("volboard"),
  factors: async () => slowView("factors"),
  pair: async (q) => getPair(q.get("a") ?? "XAUUSD", q.get("b") ?? "XAGUSD"),
  pairscan: async () => slowView("pairscan"),
  mtf: async (q) => getMtf(sym(q)),
  jv: async (q) => getFairValue(sym(q)),
  jvboard: async () => slowView("jvboard"),
  scen: async () => getScenarios(),
  niv: async (q) => getZones(sym(q)),
  rs: async (q) => getRelStrength(sym(q), q.get("b") || undefined),
  nowcast: async () => getNowcast(),
  consensus: async (q) => getConsensus(sym(q)),
  geor: async () => slowView("geor"),
  chok: async () => slowView("chok"),
  // Salle de veille, risque pays, trafic maritime, prédictions, explorateur
  vigi: async () => slowView("vigi"),
  pays: async () => slowView("pays"),
  bourses: async () => slowView("bourses"),
  pred: async () => slowView("pred"),
  // Moteur fondamental : écrans lourds gardés tout prêts (3 h), le reste à la demande
  fusion: async (q) => getFusion(sym(q)),
  obli: async () => prepared("obli", 3 * 3_600_000, getObligations, { maxStaleMs: 48 * 3_600_000 }),
  devises: async () => prepared("devises", 24 * 3_600_000, getDevises, { maxStaleMs: 7 * 86_400_000 }),
  matieres: async () => prepared("matieres", 3_600_000, getMatieres, { maxStaleMs: 24 * 3_600_000 }),
  crypto: async () => prepared("crypto", 1_800_000, getCrypto, { maxStaleMs: 24 * 3_600_000 }),
  cycle: async () => prepared("cycle", 12 * 3_600_000, getCycle, { maxStaleMs: 7 * 86_400_000 }),
  panier: async (q) => getPanier((q.get("s") ?? "").split(",").filter(Boolean).slice(0, 6)),
  crises: async (q) => getCrises((q.get("s") ?? "").split(",")),
  modele: async (q) => getModele(sym(q)),
  epoque: async (q) => getEpoque((q.get("id") ?? "").toUpperCase(), q.get("date") ?? ""),
  fichedonnee: async (q) => getFicheDonnee(sym(q)),
  recherche: async (q) => getRecherche(q.get("q") ?? ""),
  etudes: async () => slowView("research"),
  contexte: async (q) => getAssetContext(sym(q)),
  planes: async () => getPlanes(),
  traffic: async () => getTraffic(),
  country: async (q) => getCountrySheet((q.get("c") ?? "").toUpperCase()),
  series: async (q) => getSeries((q.get("ids") ?? "").split(","), q.get("from") ?? ""),
  research: async () => researchHistory(),
  stockspaper: async () => getStocksPaper(),
  wplan: async (q) => getWeeklyPlan(q.get("w") ?? undefined),
  drivers: async () => driversView(),
  heavyern: async () => heavyEarningsView(),
  sigalerts: async (_q, userId) => {
    // Alertes de prix de l'utilisateur : contrôlées à chaque passage (toutes les minutes), sans Telegram (le navigateur notifie)
    await checkAlerts(userId, { telegram: false }).catch(() => [])
    const recent = await prisma.priceAlert.findMany({ where: { userId, triggeredAt: { gte: new Date(Date.now() - 30 * 60_000) } }, take: 20 })
    const price = recent.map((a) => ({ key: `price:${a.id}:${a.triggeredAt!.getTime()}`, kind: "price", at: a.triggeredAt!.getTime(), title: `🔔 ${a.symbol} : niveau ${a.value} ${a.kind === "above" ? "atteint par le haut" : a.kind === "below" ? "atteint par le bas" : "déclenché"}`, body: a.note ?? `Dernier ${a.lastValue ?? "—"}` }))
    return { now: Date.now(), alerts: price }
  },
  bars: async (q) => {
    const tf = (TIMEFRAMES.includes(q.get("tf") as Timeframe) ? q.get("tf") : "1d") as Timeframe
    return getBars(sym(q), tf)
  },
  tech: async (q) => getTech(sym(q)),
  intraday: async (q) => getIntraday(sym(q), (["5m", "15m"].includes(q.get("tf") ?? "") ? q.get("tf") : "5m") as Timeframe),
  company: async (q) => {
    const s = sym(q)
    if (!isEquity(resolveSymbol(s))) throw new Error("Fondamentaux disponibles pour les actions US uniquement")
    const [c, bars] = await Promise.all([getCompany(s), getBars(s, "1d")])
    const price = bars.bars.at(-1)?.c ?? null
    const sector = sectorOf(resolveSymbol(s)!.symbol)
    return { ...c, price, priceSource: bars.source, ratios: computeRatios(c.facts, price), sector, peers: sector ? UNIVERSE[sector].filter((x) => x !== resolveSymbol(s)!.symbol) : [] }
  },
  peers: async (q) => {
    const list = (q.get("s") ?? "").split(",").filter((x) => isEquity(resolveSymbol(x))).slice(0, 8)
    const out = []
    for (const s of list) {
      try {
        const [c, bars] = await Promise.all([getCompany(s), getBars(s, "1d")])
        const price = bars.bars.at(-1)?.c ?? null
        out.push({ symbol: resolveSymbol(s)!.symbol, name: c.company.name, price, ratios: computeRatios(c.facts, price) })
      } catch (e) {
        out.push({ symbol: s, error: (e as Error).message })
      }
    }
    return out
  },
  insiders: async (q) => getInsiders(sym(q)),
  economy: async () => getEconomy(),
  curve: async () => getCurve(),
  cot: async () => getCot(),
  risk: async () => getRisk(),
  sectors: async () => getSectors(),
  screener: async (q) => slowView("screener", q.get("preset") ?? "all"),
  corr: async (q) => getCorrelation((q.get("s") ?? "").split(",").filter(Boolean), q.get("w") === "120" ? 120 : 60),
  // Sources et macro mondiale
  status: async () => getStatus(),
  world: async () => slowView("world"),
  cb: async () => getCentralBanks(),
  topic: async (q) => getTopic(q.get("t") ?? "inflation"),
  liq: async () => getLiquidity(),
  rec: async () => getRecession(),
  surp: async () => getSurprise(),
  vol: async () => getVol(),
  sent: async () => getSentiment(),
  breadth: async () => getBreadth(),
  // Forex, matières premières, géopolitique
  fxf: async (q) => slowView("fxf", sym(q)),
  csm: async () => getStrength(),
  cmdty: async () => getCommodities(),
  geo: async () => getGeo(),
  news: async (q) => getNews(q.get("s") || undefined),
  newswatch: async (q) => {
    const markets = (q.get("m") || "US500,NAS100,US30,EURUSD,GBPUSD,XAUUSD").split(",").slice(0, 12)
    const kw = (q.get("k") ?? DEFAULT_KEYWORDS.join(",")).split(",").map((k) => k.slice(0, 40)).slice(0, 20)
    const n = await getNews()
    return { now: Date.now(), keywords: kw, pending: n.pressPending, items: watchNews(n.items as NewsItem[], markets, kw).slice(0, 40) }
  },
  elec: async () => getElections(),
  calendar: async () => getCalendar(),
  // Fondamental actions
  val: async (q) => getValuation(sym(q), { growth: pct(num(q, "g")), discount: pct(num(q, "r")), terminal: pct(num(q, "tg")) }),
  qual: async (q) => getQuality(sym(q)),
  ern: async (q) => getEarnings(sym(q)),
  hds: async (q) => getHolders(sym(q)),
  si: async (q) => getShortVolume(sym(q)),
  dvd: async (q) => getDividends(sym(q)),
  fscr: async (q) => slowView("fscr", q.get("preset") ?? "all"),
  // Synthèse
  mkt: async () => marketBriefView(),
  evts: async (q) => getEventStudy(sym(q), q.get("k") === "nfp" ? "nfp" : "fomc"),
  seas: async (q) => getSeasonality(sym(q)),
  imap: async () => getHeatmap(),
  // Analyse fondamentale forex
  ccy: async (q) => slowView("ccy", (q.get("c") ?? "USD").toUpperCase()),
  wirp: async () => getRatePricing(),
  sprd: async (q) => getRateSpread(sym(q)),
  bias: async (_q, userId) => {
    const b = await getBiasBoard(userId)
    await recordBias(b.rows.map((r) => ({ symbol: r.pair, cls: "Forex", score: r.score }))).catch(() => null)
    return b
  },
  calreact: async () => getEventReactions(),
  idxval: async () => getIndexValuation(),
  // Biais multi-actifs
  abias: async (q) => { const r = resolveSymbol(sym(q)); if (!r) throw new Error("Symbole inconnu"); return assetBiasView(r.symbol, q.get("deep") === "1") },
  mbias: async (q) => slowView("mbias", q.get("g") ?? "Indices"),
  scan: async (q) => getScan(q.get("g") ?? "Tous"),
  hour: async (q) => getHourStats(sym(q)),
  fedpath: async () => getFedPath(),
  esi: async () => getSurpriseIndex(),
  gliq: async () => getGlobalLiquidity(),
  regime: async () => slowView("regime"),
  gpr: async () => getGpr(),
  btrack: async () => getBiasTrack(),
  bot: async () => getBot(),
  cpaper: async () => getCryptoPaper(),
  investor: async () => getInvestorSheet(),
  shadow: async () => getShadow(),
  botreport: async () => getMonthlyReport(),
}

/** Pourcentage saisi par l'utilisateur (8 = 8 %) converti en fraction, borné. */
const pct = (v: number | undefined) => (v == null ? undefined : Math.max(-0.5, Math.min(0.5, v / 100)))

function sym(q: URLSearchParams) {
  const s = q.get("s") ?? ""
  if (!resolveSymbol(s)) throw new Error("Symbole invalide")
  return s
}

export async function GET(req: Request, ctx: { params: Promise<{ fn: string }> }) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const { fn } = await ctx.params
  const h = HANDLERS[fn]
  if (!h) return NextResponse.json({ error: "Fonction inconnue" }, { status: 404 })
  try {
    return NextResponse.json(await h(new URL(req.url).searchParams, userId))
  } catch (e) {
    const status = e instanceof SecConfigError ? 503 : 400
    return NextResponse.json({ error: (e as Error).message }, { status })
  }
}
