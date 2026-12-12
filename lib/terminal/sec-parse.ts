/**
 * Lecture des données publiques de la SEC (EDGAR) : comptes XBRL (companyfacts), dépôts récents (submissions)
 * et déclarations d'initiés (formulaire 4). Fonctions pures, testées sur des extraits réels.
 */

type Fact = { start?: string; end: string; val: number; fy?: number | null; fp?: string | null; form?: string; filed?: string; frame?: string }
type FactsJson = { cik?: number; entityName?: string; facts?: Record<string, Record<string, { units?: Record<string, Fact[]> }>> }

export type Period = {
  end: string
  label: string
  revenue: number | null
  grossProfit: number | null
  operatingIncome: number | null
  netIncome: number | null
  eps: number | null
  ocf: number | null
  capex: number | null
  fcf: number | null
}

export type Fundamentals = {
  cik: number
  name: string
  annual: Period[]
  quarterly: Period[]
  ttm: Period | null
  ttmPrev: Period | null
  balance: { end: string | null; cash: number | null; assets: number | null; liabilities: number | null; equity: number | null; longDebt: number | null }
  shares: number | null
}

const CONCEPTS = {
  revenue: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax"],
  grossProfit: ["GrossProfit"],
  operatingIncome: ["OperatingIncomeLoss"],
  netIncome: ["NetIncomeLoss", "ProfitLoss"],
  eps: ["EarningsPerShareDiluted", "EarningsPerShareBasic"],
  ocf: ["NetCashProvidedByUsedInOperatingActivities"],
  capex: ["PaymentsToAcquirePropertyPlantAndEquipment"],
  cash: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
  assets: ["Assets"],
  liabilities: ["Liabilities"],
  equity: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"],
  longDebt: ["LongTermDebtNoncurrent", "LongTermDebt"],
} as const

type FlowKey = "revenue" | "grossProfit" | "operatingIncome" | "netIncome" | "eps" | "ocf" | "capex"
const FLOW: FlowKey[] = ["revenue", "grossProfit", "operatingIncome", "netIncome", "eps", "ocf", "capex"]

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000

/** Série d'un concept : celle des variantes dont la dernière date est la plus récente. */
function pick(json: FactsJson, names: readonly string[]): Fact[] {
  const g = json.facts?.["us-gaap"] ?? {}
  let best: Fact[] = []
  for (const n of names) {
    const units = g[n]?.units
    if (!units) continue
    const rows = Object.values(units)[0] ?? []
    const lastEnd = (r: Fact[]) => r.reduce((m, x) => (x.end > m ? x.end : m), "")
    if (!best.length || lastEnd(rows) > lastEnd(best)) best = rows
  }
  return best
}

/** Une valeur par date de fin (la plus récemment déposée), pour les périodes d'une durée donnée. */
function byEnd(rows: Fact[], minDays: number, maxDays: number) {
  const m = new Map<string, Fact>()
  for (const r of rows) {
    if (!r.start) continue
    const d = days(r.start, r.end)
    if (d < minDays || d > maxDays) continue
    const prev = m.get(r.end)
    if (!prev || (r.filed ?? "") >= (prev.filed ?? "")) m.set(r.end, r)
  }
  return m
}

function instants(rows: Fact[]) {
  const m = new Map<string, number>()
  for (const r of rows) if (!r.start) m.set(r.end, r.val)
  return m
}

export function parseCompanyFacts(json: FactsJson): Fundamentals {
  const annualMaps = {} as Record<FlowKey, Map<string, Fact>>
  const quarterMaps = {} as Record<FlowKey, Map<string, Fact>>
  for (const k of FLOW) {
    const rows = pick(json, CONCEPTS[k])
    annualMaps[k] = byEnd(rows, 340, 390)
    quarterMaps[k] = byEnd(rows, 80, 100)
  }

  // Le 4e trimestre n'est publié que dans le rapport annuel : on le déduit (année − trois trimestres).
  for (const k of FLOW) {
    if (k === "eps") continue
    for (const [end, fy] of annualMaps[k]) {
      if (quarterMaps[k].has(end) || !fy.start) continue
      const qs = [...quarterMaps[k].values()].filter((q) => q.start! >= fy.start! && q.end < end)
      if (qs.length === 3) quarterMaps[k].set(end, { start: qs.sort((a, b) => a.end.localeCompare(b.end))[2].end, end, val: fy.val - qs.reduce((s, q) => s + q.val, 0), fp: "Q4", filed: fy.filed })
    }
  }
  // BPA du 4e trimestre : résultat net du trimestre déduit ÷ actions implicites des trimestres précédents (approximation).
  for (const [end, fy] of annualMaps.eps) {
    if (quarterMaps.eps.has(end)) continue
    const ni = quarterMaps.netIncome.get(end)?.val, niFy = annualMaps.netIncome.get(end)?.val
    if (ni != null && niFy && fy.val) quarterMaps.eps.set(end, { end, start: end, val: +(fy.val * (ni / niFy)).toFixed(2), fp: "Q4" })
  }

  const build = (maps: Record<FlowKey, Map<string, Fact>>, n: number, annual: boolean): Period[] => {
    const ends = [...maps.revenue.keys(), ...maps.netIncome.keys()].filter((v, i, a) => a.indexOf(v) === i).sort().slice(-n)
    return ends.map((end) => {
      const g = (k: FlowKey) => maps[k].get(end)?.val ?? null
      const ocf = g("ocf"), capex = g("capex")
      const fy = maps.revenue.get(end)?.fy ?? maps.netIncome.get(end)?.fy
      return {
        end,
        label: annual ? `FY${fy ?? end.slice(0, 4)}` : `${end.slice(0, 7)}`,
        revenue: g("revenue"), grossProfit: g("grossProfit"), operatingIncome: g("operatingIncome"), netIncome: g("netIncome"),
        eps: g("eps"), ocf, capex, fcf: ocf != null ? ocf - (capex ?? 0) : null,
      }
    })
  }

  const annual = build(annualMaps, 6, true)
  const quarterly = build(quarterMaps, 12, false)

  const sumQ = (qs: Period[], label: string): Period | null => {
    if (qs.length < 4) return null
    const s = (k: keyof Omit<Period, "end" | "label">) => (qs.every((q) => q[k] != null) ? qs.reduce((a, q) => a + (q[k] as number), 0) : null)
    return { end: qs[3].end, label, revenue: s("revenue"), grossProfit: s("grossProfit"), operatingIncome: s("operatingIncome"), netIncome: s("netIncome"), eps: s("eps"), ocf: s("ocf"), capex: s("capex"), fcf: s("fcf") }
  }
  // Les cumuls ne sont faits que sur 4 trimestres consécutifs (≈ 1 an d'écart).
  const consecutive = (qs: Period[]) => qs.length === 4 && days(qs[0].end, qs[3].end) < 300
  const last4 = quarterly.slice(-4), prev4 = quarterly.slice(-8, -4)
  const ttm = consecutive(last4) ? sumQ(last4, "TTM") : annual.at(-1) ?? null
  const ttmPrev = consecutive(prev4) ? sumQ(prev4, "TTM −1 an") : annual.at(-2) ?? null

  const bal = (k: "cash" | "assets" | "liabilities" | "equity" | "longDebt") => instants(pick(json, CONCEPTS[k]))
  const maps = { cash: bal("cash"), assets: bal("assets"), liabilities: bal("liabilities"), equity: bal("equity"), longDebt: bal("longDebt") }
  const balEnd = [...maps.assets.keys(), ...maps.equity.keys()].sort().at(-1) ?? null
  const at = (m: Map<string, number>) => (balEnd ? m.get(balEnd) ?? null : null)

  const dei = json.facts?.dei?.EntityCommonStockSharesOutstanding?.units
  const shareRows = (dei && Object.values(dei)[0]) || []
  const shares = shareRows.length ? shareRows.reduce((a, b) => (b.end >= a.end ? b : a)).val : null

  return {
    cik: json.cik ?? 0,
    name: json.entityName ?? "",
    annual,
    quarterly: quarterly.slice(-8),
    ttm,
    ttmPrev,
    balance: { end: balEnd, cash: at(maps.cash), assets: at(maps.assets), liabilities: at(maps.liabilities), equity: at(maps.equity), longDebt: at(maps.longDebt) },
    shares,
  }
}

export type Ratios = {
  marketCap: number | null
  pe: number | null
  ps: number | null
  pb: number | null
  fcfYield: number | null
  grossMargin: number | null
  opMargin: number | null
  netMargin: number | null
  revGrowth: number | null
  epsGrowth: number | null
  roe: number | null
  debtToEquity: number | null
  netCash: number | null
  quality: { score: number; checks: { label: string; ok: boolean }[] }
}

const div = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? a / b : null)

export function computeRatios(f: Fundamentals, price: number | null): Ratios {
  const t = f.ttm, p = f.ttmPrev, b = f.balance
  const marketCap = price != null && f.shares ? price * f.shares : null
  const pe = t?.eps && t.eps > 0 && price != null ? price / t.eps : null
  const ratios = {
    marketCap,
    pe,
    ps: div(marketCap, t?.revenue),
    pb: b.equity && b.equity > 0 ? div(marketCap, b.equity) : null,
    fcfYield: div(t?.fcf, marketCap),
    grossMargin: div(t?.grossProfit, t?.revenue),
    opMargin: div(t?.operatingIncome, t?.revenue),
    netMargin: div(t?.netIncome, t?.revenue),
    revGrowth: t?.revenue != null && p?.revenue ? t.revenue / p.revenue - 1 : null,
    epsGrowth: t?.eps != null && p?.eps && p.eps > 0 ? t.eps / p.eps - 1 : null,
    roe: b.equity && b.equity > 0 ? div(t?.netIncome, b.equity) : null,
    debtToEquity: b.equity && b.equity > 0 && b.longDebt != null ? b.longDebt / b.equity : null,
    netCash: b.cash != null ? b.cash - (b.longDebt ?? 0) : null,
  }
  const prevMargin = div(p?.operatingIncome, p?.revenue)
  const checks = [
    { label: "Bénéficiaire sur 12 mois", ok: (t?.netIncome ?? 0) > 0 },
    { label: "Chiffre d'affaires en croissance", ok: (ratios.revGrowth ?? 0) > 0 },
    { label: "Flux de trésorerie libre positif", ok: (t?.fcf ?? 0) > 0 },
    { label: "Rentabilité des capitaux propres > 15 %", ok: (ratios.roe ?? 0) > 0.15 },
    { label: "Dette à long terme < capitaux propres", ok: ratios.debtToEquity != null && ratios.debtToEquity < 1 },
    { label: "Marge opérationnelle en hausse sur un an", ok: ratios.opMargin != null && prevMargin != null && ratios.opMargin > prevMargin },
  ]
  return { ...ratios, quality: { score: checks.filter((c) => c.ok).length, checks } }
}

// ─── Dépôts récents ──────────────────────────────────────────────────────────
type SubmissionsJson = {
  cik?: string | number
  name?: string
  sic?: string
  sicDescription?: string
  tickers?: string[]
  exchanges?: string[]
  fiscalYearEnd?: string
  category?: string
  filings?: { recent?: Record<string, string[]> }
}

const ITEMS_8K: Record<string, string> = {
  "1.01": "accord important", "1.02": "fin d'un accord important", "1.03": "faillite", "2.01": "acquisition ou cession", "2.02": "résultats",
  "2.03": "nouvelle dette", "2.05": "restructuration", "2.06": "dépréciation", "3.01": "radiation de la cote", "3.02": "émission d'actions",
  "4.01": "changement d'auditeur", "4.02": "comptes non fiables", "5.01": "changement de contrôle", "5.02": "dirigeants ou administrateurs",
  "5.03": "statuts", "5.07": "vote des actionnaires", "7.01": "communication (Reg FD)", "8.01": "autre événement", "9.01": "états financiers et pièces",
}

const FORMS: Record<string, string> = {
  "10-K": "Rapport annuel", "10-Q": "Rapport trimestriel", "8-K": "Événement important", "4": "Transaction d'initié", "144": "Projet de vente d'initié",
  "DEF 14A": "Convocation à l'assemblée", "S-1": "Introduction en bourse", "S-3": "Émission de titres", "SC 13G": "Participation > 5 %",
  "SC 13D": "Participation > 5 % (activiste)", "SC 13G/A": "Participation > 5 % (mise à jour)", "6-K": "Rapport d'émetteur étranger", "20-F": "Rapport annuel (étranger)",
}

export type Filing = { form: string; label: string; date: string; reportDate: string | null; detail: string; url: string; accession: string; doc: string }
export type Company = { cik: number; name: string; sic: string | null; industry: string | null; exchange: string | null; tickers: string[]; fiscalYearEnd: string | null; category: string | null }

export function parseSubmissions(json: SubmissionsJson) {
  const cik = Number(json.cik ?? 0)
  const r = json.filings?.recent ?? {}
  const n = r.form?.length ?? 0
  const filings: Filing[] = []
  for (let i = 0; i < n; i++) {
    const form = r.form[i], acc = r.accessionNumber?.[i] ?? "", doc = r.primaryDocument?.[i] ?? ""
    const items = (r.items?.[i] ?? "").split(",").map((s) => s.trim()).filter(Boolean)
    const detail = form === "8-K" && items.length ? items.map((it) => ITEMS_8K[it] ?? it).filter((x) => x !== "états financiers et pièces").join(", ") : r.primaryDocDescription?.[i] ?? ""
    filings.push({
      form,
      label: FORMS[form] ?? form,
      date: r.filingDate?.[i] ?? "",
      reportDate: r.reportDate?.[i] || null,
      detail,
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${acc.replace(/-/g, "")}/${doc}`,
      accession: acc,
      doc,
    })
  }
  const company: Company = {
    cik, name: json.name ?? "", sic: json.sic ?? null, industry: json.sicDescription ?? null, exchange: json.exchanges?.[0] ?? null,
    tickers: json.tickers ?? [], fiscalYearEnd: json.fiscalYearEnd ?? null, category: json.category ?? null,
  }
  // Prochains résultats : environ un trimestre après le dernier 8-K « résultats » (estimation signalée comme telle).
  const lastEarnings = filings.find((f) => f.form === "8-K" && f.detail.includes("résultats"))
  const nextEarningsEstimate = lastEarnings ? new Date(Date.parse(lastEarnings.date) + 91 * 86_400_000).toISOString().slice(0, 10) : null
  return { company, filings, lastEarnings: lastEarnings?.date ?? null, nextEarningsEstimate }
}

// ─── Formulaire 4 ────────────────────────────────────────────────────────────
export type InsiderTx = { date: string; owner: string; role: string; code: string; action: string; shares: number; price: number | null; value: number | null; after: number | null }

const TX_CODES: Record<string, string> = { P: "Achat", S: "Vente", A: "Attribution", M: "Exercice d'options", F: "Retenue fiscale", G: "Donation", D: "Cession à l'émetteur", C: "Conversion", X: "Exercice" }

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>\\s*(?:<value>)?\\s*([^<]*?)\\s*(?:</value>)?\\s*</${name}>`))?.[1]?.trim() ?? ""

export function parseForm4(xml: string): InsiderTx[] {
  const owner = tag(xml, "rptOwnerName")
  const roles: string[] = []
  if (/<isDirector>\s*(1|true)/.test(xml)) roles.push("Administrateur")
  if (/<isOfficer>\s*(1|true)/.test(xml)) roles.push(tag(xml, "officerTitle") || "Dirigeant")
  if (/<isTenPercentOwner>\s*(1|true)/.test(xml)) roles.push("Actionnaire > 10 %")
  const out: InsiderTx[] = []
  for (const m of xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/g)) {
    const t = m[1]
    const code = tag(t, "transactionCode")
    const shares = parseFloat(tag(t, "transactionShares")) || 0
    const priceRaw = parseFloat(tag(t, "transactionPricePerShare"))
    const price = Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : null
    const after = parseFloat(tag(t, "sharesOwnedFollowingTransaction"))
    out.push({
      date: tag(t, "transactionDate").slice(0, 10),
      owner,
      role: roles.join(", ") || "Initié",
      code,
      action: TX_CODES[code] ?? code,
      shares: tag(t, "transactionAcquiredDisposedCode") === "D" ? -shares : shares,
      price,
      value: price != null ? price * shares : null,
      after: Number.isFinite(after) ? after : null,
    })
  }
  return out
}
