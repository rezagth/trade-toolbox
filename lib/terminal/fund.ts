import "server-only"
import { fredSeries } from "./macro"
import type { Bar } from "./indicators"
import { getBars, mapLimit } from "./market"
import { getCompany, getDeepFacts, SecConfigError } from "./sec"
import { computeRatios } from "./sec-parse"
import { cached, fetchText } from "./sources"
import { isEquity, resolveSymbol, sectorOf, UNIVERSE } from "./symbols"
import { altmanZ, beneish, cagr, dcf, dividends, fcfOf, grahamNumber, piotroski, returns, reverseDcf, type Annual } from "./fund-calc"
import { parseFinra } from "./world-calc"

const H = 3_600_000

function equity(s: string) {
  const info = resolveSymbol(s)
  if (!isEquity(info)) throw new Error("Fonction réservée aux actions US")
  return info!
}

/** Cours de clôture à une date (barres hebdomadaires ou journalières). */
function priceAt(bars: Bar[], date: string): number | null {
  const t = Date.parse(date) / 1000
  let best: Bar | null = null
  for (const b of bars) { if (b.t <= t + 3 * 86400) best = b; else break }
  return best && t - best.t < 20 * 86400 ? best.c : null
}

// ─── VAL : valorisation ──────────────────────────────────────────────────────
export async function getValuation(s: string, q: { growth?: number; discount?: number; terminal?: number } = {}) {
  const info = equity(s)
  const [{ annual }, co, daily, weekly, dgs10] = await Promise.all([getDeepFacts(info.symbol), getCompany(info.symbol), getBars(info.symbol, "1d"), getBars(info.symbol, "1wk"), fredSeries("DGS10", "2025-01-01")])
  const price = daily.bars.at(-1)?.c ?? null
  const ratios = computeRatios(co.facts, price)
  const a = annual.at(-1)
  if (!a) throw new Error("Pas de comptes annuels exploitables à la SEC pour cette société")
  const shares = a.shares ?? co.facts.shares ?? null
  const fcfs = annual.slice(-3).map(fcfOf).filter((v): v is number => v != null)
  const fcf = fcfs.length ? fcfs.reduce((x, y) => x + y, 0) / fcfs.length : null
  const first = annual.length >= 6 ? annual.at(-6)! : annual[0]
  const years = annual.length >= 6 ? 5 : annual.length - 1
  const revCagr = cagr(first.revenue, a.revenue, years)
  const epsCagr = cagr(first.eps, a.eps, years)
  const rf = dgs10.at(-1)?.value ?? 4.2
  const discount = q.discount ?? Math.round((rf + 5) * 10) / 1000
  const terminal = q.terminal ?? 0.025
  const growth = q.growth ?? Math.max(-0.05, Math.min(0.25, revCagr ?? 0.05))
  const netCash = (a.cash ?? 0) + (a.securities ?? 0) - (a.longDebt ?? 0) - (a.shortDebt ?? 0)
  const base = fcf != null && fcf > 0 && shares ? { fcf, terminal, discount, netCash, shares } : null
  const scenarios = base ? [
    { name: "Pessimiste", growth: growth * 0.5, discount: discount + 0.01 },
    { name: "Central", growth, discount },
    { name: "Optimiste", growth: growth * 1.4, discount: Math.max(terminal + 0.02, discount - 0.01) },
  ].map((x) => ({ ...x, ...dcf({ ...base, growth: x.growth, discount: x.discount }) })) : []
  const implied = base && price ? reverseDcf(price, base) : null
  const bvps = a.equity != null && shares ? a.equity / shares : null
  const graham = grahamNumber(a.eps, bvps)
  // Historique des multiples à chaque clôture d'exercice
  const history = annual.map((y) => {
    const p = priceAt(weekly.bars, y.end)
    const sh = y.shares ?? shares
    const cap = p != null && sh ? p * sh : null
    const ev = cap != null ? cap - ((y.cash ?? 0) + (y.securities ?? 0)) + (y.longDebt ?? 0) + (y.shortDebt ?? 0) : null
    const ebitda = y.opIncome != null ? y.opIncome + (y.depreciation ?? 0) : null
    return {
      fy: y.fy, end: y.end, price: p,
      pe: p != null && y.eps && y.eps > 0 ? p / y.eps : null,
      ps: cap != null && y.revenue ? cap / y.revenue : null,
      pfcf: cap != null && fcfOf(y) && fcfOf(y)! > 0 ? cap / fcfOf(y)! : null,
      evEbitda: ev != null && ebitda && ebitda > 0 ? ev / ebitda : null,
      fcfYield: cap && fcfOf(y) != null ? fcfOf(y)! / cap : null,
    }
  })
  const med = (k: "pe" | "ps" | "pfcf" | "evEbitda") => {
    const v = history.map((h) => h[k]).filter((x): x is number => x != null).sort((x, y) => x - y)
    return v.length ? v[Math.floor(v.length / 2)] : null
  }
  const ebitdaNow = a.opIncome != null ? a.opIncome + (a.depreciation ?? 0) : null
  const capNow = price != null && shares ? price * shares : null
  const evNow = capNow != null ? capNow - netCash : null
  const now = { pe: ratios.pe, ps: capNow && a.revenue ? capNow / a.revenue : null, pfcf: capNow && fcf && fcf > 0 ? capNow / fcf : null, evEbitda: evNow && ebitdaNow && ebitdaNow > 0 ? evNow / ebitdaNow : null }
  const peg = ratios.pe && epsCagr && epsCagr > 0 ? ratios.pe / (epsCagr * 100) : null
  const central = scenarios.find((x) => x.name === "Central")?.perShare ?? null
  return {
    symbol: info.symbol, name: co.company.name, price, priceSource: daily.source, fy: a.fy,
    inputs: { fcf, growth, discount, terminal, netCash, shares, revCagr, epsCagr, rf, years },
    scenarios: scenarios.map(({ flows: _f, ...x }) => x), impliedGrowth: implied,
    graham, bvps, peg, now, median: { pe: med("pe"), ps: med("ps"), pfcf: med("pfcf"), evEbitda: med("evEbitda") }, history,
    upside: central && price ? central / price - 1 : null,
    verdict: central && price ? (central > price * 1.2 ? "Décote nette selon le DCF central" : central < price * 0.8 ? "Cher selon le DCF central" : "Proche de sa valeur selon le DCF central") : "DCF non calculable (flux de trésorerie libre négatif ou manquant)",
  }
}

// ─── QUAL : qualité et santé ─────────────────────────────────────────────────
export async function getQuality(s: string) {
  const info = equity(s)
  const [{ annual }, co, daily] = await Promise.all([getDeepFacts(info.symbol), getCompany(info.symbol), getBars(info.symbol, "1d")])
  const price = daily.bars.at(-1)?.c ?? null
  const cur = annual.at(-1), prev = annual.at(-2)
  if (!cur || !prev) throw new Error("Il faut au moins deux exercices de comptes à la SEC")
  const cap = price != null && (cur.shares ?? co.facts.shares) ? price * (cur.shares ?? co.facts.shares!) : null
  const trend = annual.map((y) => ({ fy: y.fy, ...returns(y), grossMargin: y.grossProfit != null && y.revenue ? y.grossProfit / y.revenue : null, opMargin: y.opIncome != null && y.revenue ? y.opIncome / y.revenue : null, netMargin: y.netIncome != null && y.revenue ? y.netIncome / y.revenue : null, shares: y.shares }))
  const p = piotroski(cur, prev)
  const z = altmanZ(cur, cap)
  const m = beneish(cur, prev)
  const r = returns(cur)
  const sharesChg = cagr(annual.length >= 4 ? annual.at(-4)!.shares : prev.shares, cur.shares, annual.length >= 4 ? 3 : 1)
  const flags: string[] = []
  if (r.accruals != null && r.accruals > 0.1) flags.push("Résultat très supérieur à la trésorerie générée : bénéfices de faible qualité")
  if (r.sbcShare != null && r.sbcShare > 0.25) flags.push("Rémunérations en actions supérieures à 25 % du flux de trésorerie d'exploitation")
  if (sharesChg != null && sharesChg > 0.02) flags.push("Dilution : le nombre d'actions augmente de plus de 2 % par an")
  if (r.interestCover != null && r.interestCover < 3) flags.push("Couverture des intérêts faible (moins de 3 fois)")
  if (m?.flag) flags.push("Score de Beneish au-dessus du seuil d'alerte")
  if (z && z.z < 1.81) flags.push("Z-score d'Altman en zone de détresse")
  return { symbol: info.symbol, name: co.company.name, fy: cur.fy, piotroski: p, altman: z, beneish: m, returns: r, sharesCagr3y: sharesChg, trend, flags, industry: co.company.industry }
}

// ─── ERN : résultats ─────────────────────────────────────────────────────────
export async function getEarnings(s: string) {
  const info = equity(s)
  const [{ quarterly }, co, daily] = await Promise.all([getDeepFacts(info.symbol), getCompany(info.symbol), getBars(info.symbol, "1d")])
  const qs = quarterly.map((q, i) => {
    const ya = quarterly.find((x) => Math.abs(Date.parse(x.end) - (Date.parse(q.end) - 365 * 86_400_000)) < 20 * 86_400_000)
    const growth = (a: number | null, b: number | null | undefined) => (a != null && b ? (a - b) / Math.abs(b) : null)
    return { ...q, i, revYoY: growth(q.revenue, ya?.revenue), epsYoY: growth(q.eps, ya?.eps), grossMargin: q.grossProfit != null && q.revenue ? q.grossProfit / q.revenue : null, opMargin: q.opIncome != null && q.revenue ? q.opIncome / q.revenue : null }
  })
  const bars = daily.bars
  const reactions = co.filings.filter((f) => f.form === "8-K" && f.detail.includes("résultats")).slice(0, 12).map((f) => {
    const t = Date.parse(f.date) / 1000
    const idx = bars.findIndex((b) => b.t >= t - 3600)
    if (idx < 1) return { date: f.date, url: f.url, move: null, move5: null, gap: null }
    const before = bars[idx - 1].c
    // Publication souvent après la clôture : la réaction se lit sur la séance suivante
    const day = bars[Math.min(idx + 1, bars.length - 1)]
    return { date: f.date, url: f.url, move: (day.c / before - 1) * 100, gap: (day.o / before - 1) * 100, move5: bars[idx + 5] ? (bars[idx + 5].c / before - 1) * 100 : null }
  })
  const moves = reactions.map((r) => r.move).filter((v): v is number => v != null)
  const avgAbs = moves.length ? moves.reduce((a, b) => a + Math.abs(b), 0) / moves.length : null
  return { symbol: info.symbol, name: co.company.name, quarters: qs.slice(-12).reverse(), reactions, avgAbsMove: avgAbs, lastEarnings: co.lastEarnings, nextEarningsEstimate: co.nextEarningsEstimate, priceSource: daily.source }
}

// ─── HDS : actionnaires et initiés ───────────────────────────────────────────
export async function getHolders(s: string) {
  const info = equity(s)
  const co = await getCompany(info.symbol)
  const big = co.filings.filter((f) => /13[DG]/.test(f.form)).slice(0, 40).map((f) => ({ form: f.form, date: f.date, url: f.url, activist: /13D/.test(f.form), amendment: /\/A$/.test(f.form) }))
  const offerings = co.filings.filter((f) => /^(S-1|S-3|424B|S-8)/.test(f.form)).slice(0, 15).map((f) => ({ form: f.form, date: f.date, url: f.url, label: f.label }))
  const sales144 = co.filings.filter((f) => f.form === "144").slice(0, 20).map((f) => ({ date: f.date, url: f.url }))
  return { symbol: info.symbol, name: co.company.name, big, offerings, sales144, note: "Déclarations de franchissement de 5 % (13D : investisseur actif, 13G : passif), projets de ventes d'initiés (144) et émissions de titres. Les portefeuilles complets des fonds (13F) ne sont pas repris." }
}

// ─── SI : ventes à découvert (volume quotidien FINRA) ────────────────────────
function tradingDays(n: number): string[] {
  const out: string[] = []
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  while (out.length < n) {
    d.setUTCDate(d.getUTCDate() - 1)
    const w = d.getUTCDay()
    if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10).replace(/-/g, ""))
  }
  return out
}
async function finraDay(day: string) {
  return cached("finra", day, 30 * 24 * H, async () => {
    const all = parseFinra(await fetchText(`https://cdn.finra.org/equity/regsho/daily/CNMSshvol${day}.txt`, 20000))
    // On ne garde que les titres liquides pour limiter la taille en cache
    return Object.fromEntries(Object.entries(all).filter(([, [, tv]]) => tv >= 200_000))
  }, { valid: (v) => Object.keys(v).length > 100 }).catch(() => null)
}
export async function getShortVolume(s: string) {
  const info = equity(s)
  const days = tradingDays(20)
  const maps = await mapLimit(days, 4, async (d) => ({ d, m: await finraDay(d) }))
  const rows = maps.filter((x) => x.m).map(({ d, m }) => {
    const r = m![info.symbol] ?? m![info.symbol.replace(".", " ")]
    return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, short: r?.[0] ?? null, total: r?.[1] ?? null, ratio: r ? r[0] / r[1] : null }
  }).filter((r) => r.total != null).reverse()
  const ratios = rows.map((r) => r.ratio!)
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
  // Comparaison avec les autres valeurs du même secteur (dernier jour)
  const sector = sectorOf(info.symbol)
  const lastMap = maps.find((x) => x.m)?.m
  const peers = sector && lastMap ? UNIVERSE[sector].map((p) => ({ symbol: p, ratio: lastMap[p] ? lastMap[p][0] / lastMap[p][1] : null })).filter((p) => p.ratio != null) : []
  return {
    symbol: info.symbol, rows, avg5: avg(ratios.slice(-5)), avg20: avg(ratios), last: ratios.at(-1) ?? null, peers,
    note: "Part du volume échangé en vente à découvert sur les plateformes déclarant à la FINRA (hors bourses). Ce n'est pas le « short interest » (positions ouvertes), publié deux fois par mois. Autour de 40-50 % est habituel ; seule une hausse nette et durable est un signal.",
  }
}

// ─── DVD : dividendes et rachats ─────────────────────────────────────────────
export async function getDividends(s: string) {
  const info = equity(s)
  const [{ annual }, co, daily] = await Promise.all([getDeepFacts(info.symbol), getCompany(info.symbol), getBars(info.symbol, "1d")])
  const price = daily.bars.at(-1)?.c ?? null
  const shares = annual.at(-1)?.shares ?? co.facts.shares ?? null
  const d = dividends(annual, price, price != null && shares ? price * shares : null)
  return { symbol: info.symbol, name: co.company.name, price, ...d, sharesTrend: annual.map((a: Annual) => ({ fy: a.fy, shares: a.shares })) }
}

// ─── FSCR : screener fondamental ─────────────────────────────────────────────
export const FUND_PRESETS: Record<string, string> = {
  all: "Toutes les sociétés", value: "Décote (P/E bas, flux de trésorerie libre élevé)", quality: "Qualité (Piotroski ≥ 7, ROIC élevé)",
  growth: "Croissance raisonnable (PEG < 1,5)", dividend: "Rendement (dividende ≥ 2 %, distribution soutenable)", risk: "Signaux d'alerte",
}
export async function getFundScreener(preset = "all") {
  const symbols = Object.values(UNIVERSE).flat()
  let failed = 0
  const rows = (await mapLimit(symbols, 3, async (s) => {
    try {
      const [{ annual }, co, daily] = await Promise.all([getDeepFacts(s), getCompany(s), getBars(s, "1d")])
      const a = annual.at(-1), b = annual.at(-2)
      if (!a || !b) return null
      const price = daily.bars.at(-1)?.c ?? null
      const r = computeRatios(co.facts, price)
      const shares = a.shares ?? co.facts.shares
      const cap = price != null && shares ? price * shares : null
      const ret = returns(a)
      const pio = piotroski(a, b)
      const first = annual.length >= 4 ? annual.at(-4)! : annual[0]
      const epsG = cagr(first.eps, a.eps, Math.max(1, annual.length >= 4 ? 3 : annual.length - 1))
      const dps = a.dps
      return {
        symbol: s, name: co.company.name, sector: sectorOf(s), price, cap, pe: r.pe, peg: r.pe && epsG && epsG > 0 ? r.pe / (epsG * 100) : null,
        fcfYield: cap && fcfOf(a) != null ? fcfOf(a)! / cap : null, roic: ret.roic, piotroski: pio.score, epsGrowth: epsG,
        divYield: dps && price ? dps / price : null, payout: dps && a.eps && a.eps > 0 ? dps / a.eps : null, accruals: ret.accruals, altman: altmanZ(a, cap)?.z ?? null,
      }
    } catch (e) {
      // Sans SEC_USER_AGENT, toutes les sociétés échoueraient en silence : on remonte le message.
      if (e instanceof SecConfigError) throw e
      failed++
      return null
    }
  })).filter((x): x is NonNullable<typeof x> => !!x)
  if (!rows.length && failed) throw new Error("Comptes SEC indisponibles pour le moment : aucune société n'a pu être lue, réessaie dans quelques minutes.")
  const tests: Record<string, (r: (typeof rows)[number]) => boolean> = {
    all: () => true,
    value: (r) => (r.pe ?? 99) < 18 && (r.fcfYield ?? 0) > 0.05,
    quality: (r) => r.piotroski >= 7 && (r.roic ?? 0) > 0.15,
    growth: (r) => (r.peg ?? 9) < 1.5 && (r.epsGrowth ?? 0) > 0.08,
    dividend: (r) => (r.divYield ?? 0) >= 0.02 && (r.payout ?? 1) < 0.75,
    risk: (r) => r.piotroski <= 3 || (r.altman ?? 9) < 1.81 || (r.accruals ?? 0) > 0.1,
  }
  const t = tests[preset] ?? tests.all
  return { preset, presets: FUND_PRESETS, total: rows.length, rows: rows.filter(t).sort((a, b) => (b.roic ?? -9) - (a.roic ?? -9)) }
}
