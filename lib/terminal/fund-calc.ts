/**
 * Analyse fondamentale approfondie à partir des comptes XBRL de la SEC (fonctions pures) :
 * états annuels étendus, valorisation (DCF, DCF inversé, Graham, multiples), scores de qualité
 * (Piotroski, Altman, Beneish), dividendes et rachats, résultats trimestriels.
 */

type Fact = { start?: string; end: string; val: number; fy?: number | null; fp?: string | null; form?: string; filed?: string }
export type FactsJson = { cik?: number; entityName?: string; facts?: Record<string, Record<string, { units?: Record<string, Fact[]> }>> }

const C = {
  revenue: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax"],
  cogs: ["CostOfGoodsAndServicesSold", "CostOfRevenue", "CostOfGoodsSold", "CostOfServices"],
  grossProfit: ["GrossProfit"],
  sga: ["SellingGeneralAndAdministrativeExpense"],
  rnd: ["ResearchAndDevelopmentExpense"],
  opIncome: ["OperatingIncomeLoss"],
  interest: ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"],
  pretax: ["IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"],
  tax: ["IncomeTaxExpenseBenefit"],
  netIncome: ["NetIncomeLoss", "ProfitLoss"],
  eps: ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
  dps: ["CommonStockDividendsPerShareDeclared", "CommonStockDividendsPerShareCashPaid"],
  ocf: ["NetCashProvidedByUsedInOperatingActivities"],
  capex: ["PaymentsToAcquirePropertyPlantAndEquipment"],
  depreciation: ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "Depreciation"],
  buyback: ["PaymentsForRepurchaseOfCommonStock"],
  dividendsPaid: ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"],
  sbc: ["ShareBasedCompensation", "AllocatedShareBasedCompensationExpense"],
  // Bilan (valeurs à une date)
  assets: ["Assets"],
  currentAssets: ["AssetsCurrent"],
  currentLiabilities: ["LiabilitiesCurrent"],
  liabilities: ["Liabilities"],
  equity: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
  retained: ["RetainedEarningsAccumulatedDeficit"],
  receivables: ["AccountsReceivableNetCurrent", "ReceivablesNetCurrent"],
  inventory: ["InventoryNet"],
  ppe: ["PropertyPlantAndEquipmentNet"],
  cash: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
  securities: ["MarketableSecuritiesCurrent", "ShortTermInvestments", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"],
  longDebt: ["LongTermDebtNoncurrent", "LongTermDebt"],
  shortDebt: ["LongTermDebtCurrent", "DebtCurrent", "ShortTermBorrowings", "CommercialPaper"],
  shares: ["WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"],
} as const
type Key = keyof typeof C
const FLOWS: Key[] = ["revenue", "cogs", "grossProfit", "sga", "rnd", "opIncome", "interest", "pretax", "tax", "netIncome", "eps", "dps", "ocf", "capex", "depreciation", "buyback", "dividendsPaid", "sbc", "shares"]
const STOCKS: Key[] = ["assets", "currentAssets", "currentLiabilities", "liabilities", "equity", "retained", "receivables", "inventory", "ppe", "cash", "securities", "longDebt", "shortDebt"]

export type Annual = { end: string; fy: string } & Record<Key, number | null>
export type Quarter = { end: string; revenue: number | null; netIncome: number | null; eps: number | null; grossProfit: number | null; opIncome: number | null }

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000

function series(json: FactsJson, names: readonly string[]): Fact[] {
  const g = json.facts?.["us-gaap"] ?? {}
  let best: Fact[] = []
  const lastEnd = (r: Fact[]) => r.reduce((m, x) => (x.end > m ? x.end : m), "")
  for (const n of names) {
    const units = g[n]?.units
    if (!units) continue
    const rows = Object.values(units)[0] ?? []
    if (!best.length || lastEnd(rows) > lastEnd(best)) best = rows
  }
  return best
}
function durations(rows: Fact[], min: number, max: number) {
  const m = new Map<string, Fact>()
  for (const r of rows) {
    if (!r.start) continue
    const d = days(r.start, r.end)
    if (d < min || d > max) continue
    const p = m.get(r.end)
    if (!p || (r.filed ?? "") >= (p.filed ?? "")) m.set(r.end, r)
  }
  return m
}
function instants(rows: Fact[]) {
  const m = new Map<string, Fact>()
  for (const r of rows) if (!r.start) { const p = m.get(r.end); if (!p || (r.filed ?? "") >= (p.filed ?? "")) m.set(r.end, r) }
  return m
}

/** États annuels étendus (10 derniers exercices) et trimestres (16 derniers, 4e trimestre déduit). */
export function extendedFacts(json: FactsJson): { annual: Annual[]; quarterly: Quarter[] } {
  const annualMaps = {} as Record<Key, Map<string, Fact>>
  const qMaps = {} as Record<Key, Map<string, Fact>>
  for (const k of FLOWS) { const rows = series(json, C[k]); annualMaps[k] = durations(rows, 340, 390); qMaps[k] = durations(rows, 80, 100) }
  for (const k of STOCKS) annualMaps[k] = instants(series(json, C[k]))
  const ends = [...annualMaps.revenue.keys(), ...annualMaps.netIncome.keys()].filter((v, i, a) => a.indexOf(v) === i).sort().slice(-10)
  const near = (m: Map<string, Fact>, end: string) => {
    const exact = m.get(end)
    if (exact) return exact.val
    for (const [e, f] of m) if (Math.abs(days(e, end)) <= 10) return f.val
    return null
  }
  const annual = ends.map((end) => {
    const row = { end, fy: `FY${annualMaps.revenue.get(end)?.fy ?? annualMaps.netIncome.get(end)?.fy ?? end.slice(0, 4)}` } as Annual
    for (const k of [...FLOWS, ...STOCKS]) row[k] = near(annualMaps[k], end)
    if (row.grossProfit == null && row.revenue != null && row.cogs != null) row.grossProfit = row.revenue - row.cogs
    return row
  })
  for (const k of ["revenue", "netIncome", "grossProfit", "opIncome"] as Key[]) {
    for (const [end, fy] of annualMaps[k]) {
      if (qMaps[k].has(end) || !fy.start) continue
      const qs = [...qMaps[k].values()].filter((q) => q.start! >= fy.start! && q.end < end)
      if (qs.length === 3) qMaps[k].set(end, { start: end, end, val: fy.val - qs.reduce((s, q) => s + q.val, 0) })
    }
  }
  const qEnds = [...qMaps.revenue.keys(), ...qMaps.netIncome.keys()].filter((v, i, a) => a.indexOf(v) === i).sort().slice(-16)
  const quarterly = qEnds.map((end) => ({ end, revenue: qMaps.revenue.get(end)?.val ?? null, netIncome: qMaps.netIncome.get(end)?.val ?? null, eps: qMaps.eps.get(end)?.val ?? null, grossProfit: qMaps.grossProfit.get(end)?.val ?? null, opIncome: qMaps.opIncome.get(end)?.val ?? null }))
  return { annual, quarterly }
}

const ratio = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? a / b : null)
export const fcfOf = (a: Annual) => (a.ocf != null ? a.ocf - (a.capex ?? 0) : null)
export function cagr(first: number | null | undefined, lastV: number | null | undefined, years: number) {
  if (first == null || lastV == null || first <= 0 || lastV <= 0 || years <= 0) return null
  return (lastV / first) ** (1 / years) - 1
}

// ─── Valorisation ────────────────────────────────────────────────────────────
export type DcfInput = { fcf: number; growth: number; terminal: number; discount: number; netCash: number; shares: number }
/** DCF en deux temps : croissance `growth` 5 ans, puis convergence linéaire vers `terminal` sur 5 ans, valeur terminale de Gordon. */
export function dcf(i: DcfInput) {
  let f = i.fcf, pv = 0
  const flows: number[] = []
  for (let y = 1; y <= 10; y++) {
    const g = y <= 5 ? i.growth : i.growth + ((i.terminal - i.growth) * (y - 5)) / 5
    f *= 1 + g
    flows.push(f)
    pv += f / (1 + i.discount) ** y
  }
  const tv = i.discount > i.terminal ? (f * (1 + i.terminal)) / (i.discount - i.terminal) : 0
  const pvTv = tv / (1 + i.discount) ** 10
  const equity = pv + pvTv + i.netCash
  return { perShare: i.shares ? equity / i.shares : null, equity, pvFlows: pv, pvTerminal: pvTv, terminalShare: equity ? pvTv / (pv + pvTv) : null, flows }
}
/** DCF inversé : croissance annuelle sur 5 ans que le prix actuel suppose. */
export function reverseDcf(price: number, i: Omit<DcfInput, "growth">) {
  if (!(i.fcf > 0) || !i.shares) return null
  let lo = -0.5, hi = 1.5
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2
    const v = dcf({ ...i, growth: mid }).perShare ?? 0
    if (v > price) hi = mid
    else lo = mid
  }
  return (lo + hi) / 2
}
export const grahamNumber = (eps: number | null, bvps: number | null) => (eps != null && bvps != null && eps > 0 && bvps > 0 ? Math.sqrt(22.5 * eps * bvps) : null)

// ─── Qualité ─────────────────────────────────────────────────────────────────
export type Test = { label: string; ok: boolean | null; detail: string }
/** Score de Piotroski (0 à 9) : rentabilité, levier et liquidité, efficacité. */
export function piotroski(cur: Annual, prev: Annual) {
  const roa = ratio(cur.netIncome, prev.assets), roaPrev = ratio(prev.netIncome, prev.assets)
  const lev = ratio(cur.longDebt, cur.assets), levPrev = ratio(prev.longDebt, prev.assets)
  const cr = ratio(cur.currentAssets, cur.currentLiabilities), crPrev = ratio(prev.currentAssets, prev.currentLiabilities)
  const gm = ratio(cur.grossProfit, cur.revenue), gmPrev = ratio(prev.grossProfit, prev.revenue)
  const at = ratio(cur.revenue, prev.assets), atPrev = ratio(prev.revenue, prev.assets)
  const t = (label: string, ok: boolean | null, detail: string): Test => ({ label, ok, detail })
  const cmp = (a: number | null, b: number | null, f: (x: number, y: number) => boolean) => (a != null && b != null ? f(a, b) : null)
  const tests = [
    t("Résultat net positif", cur.netIncome != null ? cur.netIncome > 0 : null, "rentabilité"),
    t("Flux de trésorerie d'exploitation positif", cur.ocf != null ? cur.ocf > 0 : null, "rentabilité"),
    t("Rentabilité des actifs en hausse", cmp(roa, roaPrev, (a, b) => a > b), "rentabilité"),
    t("Trésorerie générée supérieure au résultat (bénéfices de qualité)", cmp(cur.ocf, cur.netIncome, (a, b) => a > b), "rentabilité"),
    t("Endettement à long terme en baisse", lev == null && levPrev == null ? true : cmp(lev ?? 0, levPrev ?? 0, (a, b) => a <= b), "solidité"),
    t("Liquidité courante en hausse", cmp(cr, crPrev, (a, b) => a > b), "solidité"),
    t("Pas de dilution des actionnaires", cmp(cur.shares, prev.shares, (a, b) => a <= b * 1.005), "solidité"),
    t("Marge brute en hausse", cmp(gm, gmPrev, (a, b) => a > b), "efficacité"),
    t("Rotation des actifs en hausse", cmp(at, atPrev, (a, b) => a > b), "efficacité"),
  ]
  const score = tests.filter((x) => x.ok).length
  return { score, known: tests.filter((x) => x.ok != null).length, tests, label: score >= 7 ? "Solide" : score >= 4 ? "Moyen" : "Fragile" }
}
/** Z-score d'Altman (risque de faillite à 2 ans) ; zones : < 1,81 détresse, > 2,99 sûre. */
export function altmanZ(a: Annual, marketCap: number | null) {
  if (!a.assets || !a.liabilities) return null
  const wc = a.currentAssets != null && a.currentLiabilities != null ? a.currentAssets - a.currentLiabilities : null
  if (wc == null || a.retained == null || a.opIncome == null || marketCap == null || a.revenue == null) return null
  const z = 1.2 * (wc / a.assets) + 1.4 * (a.retained / a.assets) + 3.3 * (a.opIncome / a.assets) + 0.6 * (marketCap / a.liabilities) + 1.0 * (a.revenue / a.assets)
  return { z, zone: z > 2.99 ? "Zone sûre" : z > 1.81 ? "Zone grise" : "Zone de détresse" }
}
/** M-score de Beneish (probabilité de manipulation comptable) ; au-dessus de −1,78 : signal d'alerte. */
export function beneish(cur: Annual, prev: Annual) {
  const need = [cur.receivables, prev.receivables, cur.revenue, prev.revenue, cur.grossProfit, prev.grossProfit, cur.currentAssets, prev.currentAssets, cur.ppe, prev.ppe, cur.assets, prev.assets, cur.depreciation, prev.depreciation, cur.sga, prev.sga, cur.netIncome, cur.ocf, cur.liabilities, prev.liabilities]
  if (need.some((v) => v == null)) return null
  const n = (v: number | null) => v as number
  const dsri = (n(cur.receivables) / n(cur.revenue)) / (n(prev.receivables) / n(prev.revenue))
  const gmi = (n(prev.grossProfit) / n(prev.revenue)) / (n(cur.grossProfit) / n(cur.revenue))
  const aqi = (1 - (n(cur.currentAssets) + n(cur.ppe)) / n(cur.assets)) / (1 - (n(prev.currentAssets) + n(prev.ppe)) / n(prev.assets))
  const sgi = n(cur.revenue) / n(prev.revenue)
  const depi = (n(prev.depreciation) / (n(prev.depreciation) + n(prev.ppe))) / (n(cur.depreciation) / (n(cur.depreciation) + n(cur.ppe)))
  const sgai = (n(cur.sga) / n(cur.revenue)) / (n(prev.sga) / n(prev.revenue))
  const lvgi = (n(cur.liabilities) / n(cur.assets)) / (n(prev.liabilities) / n(prev.assets))
  const tata = (n(cur.netIncome) - n(cur.ocf)) / n(cur.assets)
  const m = -4.84 + 0.92 * dsri + 0.528 * gmi + 0.404 * aqi + 0.892 * sgi + 0.115 * depi - 0.172 * sgai + 4.679 * tata - 0.327 * lvgi
  return { m, flag: m > -1.78, label: m > -1.78 ? "Signal d'alerte : comptes à examiner" : "Pas de signal de manipulation", parts: { dsri, gmi, aqi, sgi, depi, sgai, lvgi, tata } }
}
/** Rentabilité du capital investi (après impôt) et indicateurs de qualité des bénéfices. */
export function returns(a: Annual) {
  const taxRate = a.tax != null && a.pretax ? Math.min(0.35, Math.max(0, a.tax / a.pretax)) : 0.21
  const nopat = a.opIncome != null ? a.opIncome * (1 - taxRate) : null
  const invested = (a.equity ?? 0) + (a.longDebt ?? 0) + (a.shortDebt ?? 0) - (a.cash ?? 0) - (a.securities ?? 0)
  return {
    roic: nopat != null && invested > 0 ? nopat / invested : null,
    roe: ratio(a.netIncome, a.equity && a.equity > 0 ? a.equity : null),
    roa: ratio(a.netIncome, a.assets),
    accruals: a.netIncome != null && a.ocf != null && a.assets ? (a.netIncome - a.ocf) / a.assets : null,
    fcfConversion: ratio(fcfOf(a), a.netIncome && a.netIncome > 0 ? a.netIncome : null),
    sbcShare: ratio(a.sbc, a.ocf && a.ocf > 0 ? a.ocf : null),
    interestCover: a.opIncome != null && a.interest ? a.opIncome / a.interest : null,
    taxRate,
  }
}

// ─── Dividendes ──────────────────────────────────────────────────────────────
export function dividends(annual: Annual[], price: number | null, marketCap: number | null) {
  const rows = annual.map((a) => ({ fy: a.fy, end: a.end, dps: a.dps, eps: a.eps, payout: a.dps != null && a.eps && a.eps > 0 ? a.dps / a.eps : null, paid: a.dividendsPaid, buyback: a.buyback, fcf: fcfOf(a), fcfPayout: a.dividendsPaid != null && fcfOf(a) ? a.dividendsPaid / fcfOf(a)! : null }))
  const l = rows.at(-1)
  const withDps = rows.filter((r) => r.dps != null && r.dps > 0)
  const growth5 = withDps.length >= 6 ? cagr(withDps.at(-6)!.dps, withDps.at(-1)!.dps, 5) : withDps.length >= 2 ? cagr(withDps[0].dps, withDps.at(-1)!.dps, withDps.length - 1) : null
  let streak = 0
  for (let i = withDps.length - 1; i > 0; i--) { if ((withDps[i].dps ?? 0) >= (withDps[i - 1].dps ?? 0)) streak++; else break }
  return {
    rows,
    yield: l?.dps != null && price ? l.dps / price : null,
    buybackYield: l?.buyback != null && marketCap ? l.buyback / marketCap : null,
    shareholderYield: marketCap ? ((l?.paid ?? 0) + (l?.buyback ?? 0)) / marketCap : null,
    growth5, streak, payout: l?.payout ?? null, fcfPayout: l?.fcfPayout ?? null,
  }
}
