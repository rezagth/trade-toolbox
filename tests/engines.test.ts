import { describe, expect, it } from "vitest"
import facts from "./fixtures/sec-companyfacts-aapl.json"
import subs from "./fixtures/sec-submissions-aapl.json"
import { computeRatios, parseCompanyFacts, parseForm4, parseSubmissions } from "@/lib/terminal/sec-parse"
import { cotSummary, macroRegime, parseFredCsv, summarize, transform, INDICATORS } from "@/lib/terminal/macro-calc"
import { computeStats, detectFlags, localParts, parseCsv, parseDate, parsePaste, propProgress, readiness, rMultiple, PROGRAMS, type AccountLike, type TradeLike } from "@/lib/terminal/journal-calc"

describe("SEC : comptes Apple (extrait réel)", () => {
  const f = parseCompanyFacts(facts as never)
  it("déduit le 4e trimestre et retrouve l'exercice en cumul 12 mois", () => {
    const q4 = f.quarterly.find((q) => q.end === "2026-09-26")!
    expect(q4.revenue).toBe(478834000000 - 143756000000 - 111184000000 - 109417000000)
    expect(f.ttm!.revenue).toBe(478834000000)
    expect(f.annual.at(-1)!.label).toBe("FY2026")
  })
  it("calcule les ratios avec le cours", () => {
    const r = computeRatios(f, 250)
    expect(r.marketCap).toBeCloseTo(250 * f.shares!, 0)
    expect(r.pe!).toBeGreaterThan(10)
    expect(r.netMargin!).toBeGreaterThan(0.2)
    expect(r.quality.score).toBeGreaterThanOrEqual(3)
  })
  it("lit les dépôts récents et les liens EDGAR", () => {
    const s = parseSubmissions(subs as never)
    expect(s.company.name).toBe("Apple Inc.")
    expect(s.filings[0].label).toBe("Transaction d'initié")
    expect(s.filings[0].url).toMatch(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/320193\//)
  })
  it("lit un formulaire 4", () => {
    const xml = `<ownershipDocument><reportingOwner><reportingOwnerId><rptOwnerName>COOK TIMOTHY D</rptOwnerName></reportingOwnerId>
      <reportingOwnerRelationship><isDirector>1</isDirector><isOfficer>1</isOfficer><officerTitle>Chief Executive Officer</officerTitle></reportingOwnerRelationship></reportingOwner>
      <nonDerivativeTable><nonDerivativeTransaction><transactionDate><value>2026-12-01</value></transactionDate>
      <transactionCoding><transactionCode>S</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>1000</value></transactionShares>
      <transactionPricePerShare><value>250.5</value></transactionPricePerShare><transactionAcquiredDisposedCode><value>D</value></transactionAcquiredDisposedCode></transactionAmounts>
      <postTransactionAmounts><sharesOwnedFollowingTransaction><value>3000000</value></sharesOwnedFollowingTransaction></postTransactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`
    const [tx] = parseForm4(xml)
    expect(tx).toMatchObject({ owner: "COOK TIMOTHY D", action: "Vente", shares: -1000, price: 250.5, value: 250500, after: 3000000 })
    expect(tx.role).toContain("Chief Executive Officer")
  })
})

describe("macro", () => {
  const monthly = Array.from({ length: 30 }, (_, i) => ({ date: new Date(Date.UTC(2024, i, 1)).toISOString().slice(0, 10), value: 100 * 1.003 ** i }))
  it("lit le CSV FRED en ignorant les valeurs manquantes", () => {
    expect(parseFredCsv("observation_date,DGS10\n2026-12-09,4.92\n2026-12-10,.\n2026-12-11,4.93")).toEqual([{ date: "2026-12-09", value: 4.92 }, { date: "2026-12-11", value: 4.93 }])
  })
  it("glissement annuel et synthèse", () => {
    const yoy = transform(monthly, "yoy")
    expect(yoy.at(-1)!.value).toBeCloseTo((1.003 ** 12 - 1) * 100, 6)
    const s = summarize(INDICATORS.find((d) => d.id === "CPIAUCSL")!, monthly)
    expect(s.value).toBeCloseTo(3.66, 1)
    expect(s.spark.length).toBeGreaterThan(5)
  })
  it("régime macro par quadrant", () => {
    const up = (k: number) => Array.from({ length: 12 }, (_, i) => ({ date: new Date(Date.UTC(2026, i, 1)).toISOString().slice(0, 10), value: 2 + k * i }))
    expect(macroRegime(up(0.1), up(-0.1))!.name).toBe("Goldilocks")
    expect(macroRegime(up(-0.1), up(0.1))!.name).toBe("Stagflation")
  })
  it("indice COT sur 3 ans", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ date: `2026-0${(i % 9) + 1}-0${(i % 7) + 1}`.slice(0, 10), long: 100 + i * 10, short: 100, oi: 1000, commLong: 0, commShort: 0 }))
    const s = cotSummary(rows.map((r, i) => ({ ...r, date: new Date(Date.UTC(2026, 0, 1 + i * 7)).toISOString().slice(0, 10) })))!
    expect(s.index).toBe(100)
    expect(s.extreme).toContain("acheteurs")
  })
})

const PASTE = [
  "586031580070733\tEURUSD\tBuy\t24.11.26 14:05\t24.11.26 15:10\t1.05123\t1.05300\t0.5\t-2.50\t0.00\t86.00",
  "586031580070734\tXAUUSD\tSell\t24.11.26 15:20\t24.11.26 15:40\t2650.10\t2655.10\t0.2\t-1.00\t0.00\t-101.00",
  "586031580070735\tXAUUSD\tSell\t24.11.26 15:45\t24.11.26 16:30\t2655.00\t2660.00\t0.5\t-2.50\t0.00\t-252.50",
  "Trades:4",
].join("\n")

const ACC: AccountLike = { size: 5000, maxLossPct: 5, dailyLossPct: null, riskMaxPct: 2, maxTradesPerDay: 2, slRequired: true, stageIndex: 0, stages: PROGRAMS.BOOTCAMP.stages.map(([name, size, target]) => ({ name, size, target })), stageFrom: null }

describe("journal", () => {
  const { trades, expected } = parsePaste(PASTE)
  it("lit le collage The5ers (profit brut = net − frais), à l'heure de Paris", () => {
    expect(expected).toBe(4)
    expect(trades).toHaveLength(3)
    expect(trades[0]).toMatchObject({ ticket: "586031580070733", side: "long", volume: 0.5, commission: -2.5, profit: 88.5 })
    expect(trades[0].openTime.toISOString()).toBe("2026-11-24T13:05:00.000Z")
    expect(localParts(trades[0].openTime).hour).toBe(14)
  })
  it("gère l'heure d'été de Paris", () => {
    expect(parseDate("2026.07.01 10:00:00")!.toISOString()).toBe("2026-07-01T08:00:00.000Z")
  })
  it("lit un CSV MT5", () => {
    const csv = "Position;Symbol;Type;Volume;Open Time;Open Price;S / L;T / P;Close Time;Close Price;Commission;Swap;Profit\n" +
      "123456;GBPUSD;sell;1;2026.12.01 09:00:00;1.27000;1.27200;1.26500;2026.12.01 11:00:00;1.26800;-7;0;200"
    const r = parseCsv(csv)
    expect(r.trades[0]).toMatchObject({ symbol: "GBPUSD", side: "short", stopLoss: 1.272, profit: 200 })
    expect(rMultiple(r.trades[0] as TradeLike)).toBeCloseTo((200 - 7) / 200, 6)
  })
  it("statistiques", () => {
    const s = computeStats(trades as TradeLike[], 5000)
    expect(s.count).toBe(3)
    expect(s.net).toBeCloseTo(86 - 101 - 252.5, 6)
    expect(s.winRate).toBeCloseTo(100 / 3, 6)
    expect(s.worstStreak).toBe(2)
    expect(s.maxDD).toBeCloseTo(353.5, 6)
  })
  it("progression Bootcamp", () => {
    const p = propProgress(ACC, trades as TradeLike[], Date.parse("2026-11-24T18:00:00Z"))
    expect(p.target).toBe(5300)
    expect(p.floor).toBe(4750)
    expect(p.balance).toBeCloseTo(5000 - 267.5, 6)
    expect(p.todayTrades).toBe(3)
  })
  it("détecte revanche, surtrading et absence de stop loss, puis coupe le trading", () => {
    const flags = detectFlags(ACC, trades as TradeLike[])
    const kinds = flags.map((f) => f.kind)
    expect(kinds).toContain("revenge")
    expect(kinds).toContain("overtrading")
    expect(kinds).toContain("no_sl")
    const r = readiness(ACC, trades as TradeLike[], { sleep: 2 }, Date.parse("2026-11-24T18:00:00Z"))
    expect(r.level).toBe("red")
  })
})
