import { describe, expect, it } from "vitest"
import { breakdowns, calendarMonth, compareToBacktest, enrich, equity, expectedVsReal, groupBy, insights, killzoneOf, mondayOf, periods, periodStats, rHistogram, sessionOf, setupReport, summarize, backtestReport, type JTrade } from "@/lib/journal/analytics"
import { parseBacktest } from "@/lib/journal/backtest-import"

/** Trade de 1 R de risque (100 $) : `r` > 0 gagnant, < 0 perdant. Heures en UTC. */
function trade(id: string, open: string, closeMin: number, r: number, extra: Partial<JTrade> = {}): JTrade {
  const openTime = new Date(open)
  return {
    id, accountId: "a1", symbol: "XAUUSD", side: "long", volume: 1, openPrice: 100, stopLoss: 99, closePrice: 100 + r,
    openTime: openTime.toISOString(), closeTime: new Date(openTime.getTime() + closeMin * 60000).toISOString(),
    commission: 0, swap: 0, profit: r * 100, mistakes: [], ...extra,
  }
}

describe("sessions et killzones (heure de New York)", () => {
  it("classe Londres, New York et Asie, heure d'été comprise", () => {
    expect(sessionOf("2026-12-15T08:00:00Z")).toBe("Londres") // 03h NY
    expect(sessionOf("2026-12-15T15:00:00Z")).toBe("New York") // 10h NY
    expect(sessionOf("2026-12-15T02:00:00Z")).toBe("Asie") // 21h NY la veille
    expect(sessionOf("2026-07-15T07:00:00Z")).toBe("Londres") // 03h NY en été (UTC−4)
    expect(killzoneOf("2026-12-15T13:00:00Z")).toBe("New York AM (07h–10h NY)")
    expect(killzoneOf("2026-12-15T17:30:00Z")).toBeNull() // 12h30 NY : entre deux killzones
  })
})

describe("statistiques", () => {
  const trades = [
    trade("1", "2026-12-14T08:00:00Z", 30, 2, { setup: "CRT", htfBias: "aligned", orderFlow: "confirmed", grade: "A+" }),
    trade("2", "2026-12-14T09:00:00Z", 90, -1, { setup: "CRT", htfBias: "counter", mistakes: ["fomo"], grade: "B" }),
    trade("3", "2026-12-15T14:30:00Z", 20, 1.5, { setup: "FVG", htfBias: "aligned", orderFlow: "none", grade: "A" }),
    trade("4", "2026-12-15T15:00:00Z", 120, -1, { setup: "FVG", htfBias: "counter", mistakes: ["revenge", "fomo"], grade: "C" }),
    trade("5", "2026-12-15T16:00:00Z", 15, -1, { setup: "FVG", orderFlow: "none" }),
    trade("6", "2026-12-22T09:00:00Z", 45, 3, { setup: "CRT", htfBias: "aligned", orderFlow: "confirmed", grade: "A+" }),
  ]
  const rows = enrich(trades)

  it("enrichit : date de Paris, semaine, rang du jour, après une perte", () => {
    expect(rows.map((x) => x.date)).toEqual(["2026-12-14", "2026-12-14", "2026-12-15", "2026-12-15", "2026-12-15", "2026-12-22"])
    expect(rows[0].week).toBe("2026-12-14")
    // triées par clôture : le trade 5 (ouvert à 17 h, fermé à 17 h 15) se ferme avant le trade 4
    expect(rows[3].t.id).toBe("5")
    expect(rows[3].rank).toBe(3)
    expect(rows[3].afterLoss).toBe(true)
    expect(rows[4].afterLoss).toBe(false)
    expect(rows[0].r).toBeCloseTo(2)
  })

  it("résume en $ et en R", () => {
    const s = summarize(rows)
    expect(s.n).toBe(6)
    expect(s.net).toBe(350)
    expect(s.totalR).toBeCloseTo(3.5)
    expect(s.winRate).toBeCloseTo(50)
    expect(s.profitFactor).toBeCloseTo(650 / 300)
    expect(s.maxDDR).toBeCloseTo(2)
    expect(s.useR).toBe(true)
    expect(s.worstStreak).toBe(2)
  })

  it("regroupe, y compris les erreurs multiples", () => {
    const b = breakdowns(rows)
    expect(b.setup.map((g) => g.key)).toEqual(["CRT", "FVG"])
    expect(b.mistake.find((g) => g.key === "Entrée par FOMO")?.n).toBe(2)
    expect(b.bias.map((g) => g.key)).toEqual(["Dans le sens du biais", "Contre le biais"])
    expect(groupBy(rows, (x) => x.t.symbol)[0].n).toBe(6)
  })

  it("périodes, calendrier et courbe", () => {
    const w = periods(rows, "week")
    expect(w.map((g) => g.key)).toEqual(["2026-12-21", "2026-12-14"])
    expect(periodStats(w)?.positive).toBe(2)
    const cal = calendarMonth(rows, 2026, 12)
    expect(cal.weeks[0].days[0].date).toBe(null) // 1er décembre 2026 = mardi
    expect(cal.weeks[0].days[1].date).toBe("2026-12-01")
    const wk = cal.weeks.find((x) => x.days.some((d) => d.date === "2026-12-15"))!
    expect(wk.n).toBe(5)
    expect(wk.r).toBeCloseTo(0.5)
    expect(equity(rows).at(-1)?.equityR).toBeCloseTo(3.5)
    expect(mondayOf("2026-12-20")).toBe("2026-12-14")
    expect(rHistogram([-1, 2, 2.2]).find((b) => b.from === 2)?.n).toBe(2)
  })

  it("fiche setup avec effet de la checklist", () => {
    const withChecklist = enrich(trades.map((t) => (t.id === "1" || t.id === "6" ? { ...t, checklist: ["Sweep", "CISD"] } : t)))
    const rep = setupReport(withChecklist, [{ name: "CRT", checklist: ["Sweep", "CISD"] }])
    const crt = rep.find((s) => s.name === "CRT")!
    expect(crt.stats.n).toBe(3)
    expect(crt.checklist?.full.n).toBe(2)
    expect(crt.checklist?.partial.totalR).toBeCloseTo(-1)
  })

  it("écrit des constats", () => {
    const list = insights(rows, 2)
    const titles = list.map((i) => i.title)
    expect(titles).toContain("Erreur la plus coûteuse")
    expect(titles).toContain("Biais de fond (HTF)")
    expect(list.find((i) => i.title === "Erreur la plus coûteuse")?.text).toContain("FOMO")
  })

  it("compare au backtest", () => {
    const bt = Array.from({ length: 100 }, (_, i) => (i % 2 ? 1.5 : -1)) // +0,25 R
    const c = compareToBacktest(bt, [1, -1, 2])
    expect(c.btMean).toBeCloseTo(0.25)
    expect(c.verdict).toBe("échantillon faible")
    const bad = compareToBacktest(bt, Array.from({ length: 60 }, (_, i) => (i % 3 ? -1 : 0.5)))
    expect(bad.verdict).toBe("décroche")
    const curve = expectedVsReal(rows, { CRT: 0.3 })
    expect(curve.at(-1)?.expected).toBeCloseTo(0.9)
    expect(curve.at(-1)?.real).toBeCloseTo(4)
  })
})

describe("import de backtest", () => {
  it("lit l'export TradingView (deux lignes par trade) et convertit en R avec le risque donné", () => {
    const csv = [
      "Trade #,Type,Signal,Date/Time,Price USD,Contracts,Profit USD,Profit %,Cum. Profit USD,Cum. Profit %,Run-up USD,Run-up %,Drawdown USD,Drawdown %",
      "1,Exit Long,TP,2024-01-02 11:00,2070.5,1,200,0.5,200,0.5,250,0.6,-40,-0.1",
      "1,Entry Long,CRT,2024-01-02 09:30,2068.5,1,200,0.5,200,0.5,250,0.6,-40,-0.1",
      "2,Exit Short,SL,2024-01-03 15:10,2061,1,-100,-0.2,100,0.3,10,0.0,-100,-0.2",
      "2,Entry Short,CRT,2024-01-03 14:45,2060,1,-100,-0.2,100,0.3,10,0.0,-100,-0.2",
    ].join("\n")
    const p = parseBacktest(csv, { symbol: "xauusd", riskAmount: 100 })
    expect(p.format).toBe("tradingview")
    expect(p.currency).toBe("USD")
    expect(p.trades).toHaveLength(2)
    expect(p.trades[0]).toMatchObject({ symbol: "XAUUSD", side: "long", profit: 200, r: 2, openPrice: 2068.5, closePrice: 2070.5, runUp: 250 })
    expect(p.trades[1]).toMatchObject({ side: "short", r: -1 })
    expect(p.rMode).toBe("risk")
  })

  it("lit un CSV maison avec colonne R, et estime les R sans risque donné", () => {
    const withR = parseBacktest("date;symbol;side;r\n2025-03-04 10:00;US100;short;-1\n05/03/2025 15:30;US100;long;2,5", {})
    expect(withR.rMode).toBe("file")
    expect(withR.trades.map((t) => t.r)).toEqual([-1, 2.5])
    expect(withR.trades[1].openTime.toISOString()).toBe("2025-03-05T14:30:00.000Z")
    const est = parseBacktest("date,profit\n2025-03-04,-50\n2025-03-05,150\n2025-03-06,-150", {})
    expect(est.rMode).toBe("avgloss")
    expect(est.trades[1].r).toBeCloseTo(1.5)
    expect(est.warnings[0]).toContain("perte moyenne")
  })

  it("rapport de backtest", () => {
    const rep = backtestReport([
      { symbol: "XAUUSD", side: "long", openTime: "2024-01-02T09:30:00Z", profit: 200, r: 2 },
      { symbol: "XAUUSD", side: "short", openTime: "2025-01-03T14:45:00Z", profit: -100, r: -1 },
    ])
    expect(rep.stats.totalR).toBeCloseTo(1)
    expect(rep.byYear.map((g) => g.key)).toEqual(["2024", "2025"])
    expect(rep.bySide.map((g) => g.key)).toEqual(["Achats", "Ventes"])
  })
})

describe("backtest : meilleurs créneaux", () => {
  const mk = (n: number, symbol: string, hourUtc: number, r: number) =>
    Array.from({ length: n }, (_, i) => ({ symbol, side: "Long", openTime: `2024-03-${String(1 + (i % 20)).padStart(2, "0")}T${String(hourUtc).padStart(2, "0")}:00:00Z`, closeTime: `2024-03-${String(1 + (i % 20)).padStart(2, "0")}T${String(hourUtc).padStart(2, "0")}:30:00Z`, profit: r * 100, r }))
  it("classe les créneaux, ignore les échantillons faibles et type les marchés", async () => {
    const { backtestReport, marketOf } = await import("@/lib/journal/analytics")
    const rep = backtestReport([...mk(40, "XAUUSD", 8, 1), ...mk(40, "NAS100", 14, -0.5), ...mk(5, "EURUSD", 9, 3)])
    expect(rep.slots.best[0].value).toBeGreaterThan(0)
    expect(rep.slots.best.every((x) => x.n >= 30)).toBe(true)
    expect(rep.slots.worst.some((x) => x.key === "NAS100")).toBe(true)
    expect(rep.byMarket.map((g) => g.key)).toEqual(expect.arrayContaining(["Or et métaux", "Indices", "Forex"]))
    expect(rep.byDuration[0].key).toBe("15 min à 1 h")
    expect(marketOf("US30")).toBe("Indices"); expect(marketOf("GBPJPY")).toBe("Forex"); expect(marketOf("BTCUSD")).toBe("Crypto")
  })
})

describe("couverture des backtests", () => {
  it("compte marchés, années, mois et liste ce qui manque", async () => {
    const { coverage } = await import("@/lib/journal/analytics")
    const t = (symbol: string, date: string, side = "Long") => ({ symbol, side, openTime: `${date}T10:00:00Z`, closeTime: `${date}T11:00:00Z`, profit: 10, r: 1 })
    const c = coverage([t("XAUUSD", "2026-11-04"), t("XAUUSD", "2026-11-05", "Short"), t("XAUUSD", "2021-09-01"), t("EURUSD", "2026-01-02")], ["XAUUSD", "US500"])
    expect(c.n).toBe(4); expect(c.days).toBe(4)
    expect(c.markets.find((m) => m.symbol === "XAUUSD")!.years).toEqual(["2021", "2026"])
    expect(c.checks.find((x) => x.label === "US500 testé")!.done).toBe(false)
    expect(c.checks.find((x) => x.label === "XAUUSD sur plusieurs années")!.done).toBe(false)
    expect(c.checks.find((x) => x.label === "Les 12 mois de l'année")!.detail).toContain("mars")
    expect(c.monthCount("XAUUSD", "2026-11")).toBe(2); expect(c.monthCount(null, "2026-01")).toBe(1)
    expect(c.score).toBeLessThan(1)
  })
})
