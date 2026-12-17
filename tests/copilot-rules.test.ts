import { describe, expect, it } from "vitest"
import { briefMarkdown, checkMarkdown, checkTrade, currenciesOf, reviewMarkdown, upcomingNews, usdPerPointPerLot, type CalEvent, type JournalInput, type TechInput } from "@/lib/terminal/copilot-rules"

const NOW = Date.parse("2026-12-10T13:00:00Z") // 14:00 à Paris

const tech = (over: Partial<NonNullable<TechInput["summary"]>> = {}): TechInput => ({
  symbol: "EURUSD",
  decimals: 5,
  demo: false,
  weekly: { rating: "Haussier", trend: "Haussière" },
  pivot: { P: 1.05, R1: 1.055, S1: 1.045, R2: 1.06, S2: 1.04 },
  summary: {
    price: 1.05, changePct: 0.1, score: 0.5, rating: "Haussier", trend: "Haussière", signals: [], setups: [{ name: "Pullback sur MM20 en tendance", detail: "", side: "long" }],
    levels: { atr: 0.008, atrPct: 0.76, high52: 1.12, low52: 1.0, fromHigh52Pct: -6, sma20: 1.048, sma50: 1.04, sma200: 1.03, swingHigh: 1.062, swingLow: 1.04, stopLong: 1.038, stopShort: 1.064 },
    rsi: 55, adx: 28, volRatio: null, rs3m: null, perf: { d5: 1, m1: 2, m3: 3, m6: 4, y1: 5 },
    ...over,
  } as TechInput["summary"],
})

const journal = (over: Partial<JournalInput> = {}): JournalInput => ({
  hasAccount: true, accountLabel: "Bootcamp", stageSize: 5000, riskMaxPct: 2, maxTradesPerDay: 5, slRequired: true, trades: [], flags: [],
  ready: { score: 100, level: "green", verdict: "Feu vert : applique ton plan", reasons: [] },
  prog: { balance: 5000, target: 5300, remaining: 300, floor: 4750, marginToFloor: 250, todayPnl: 0, todayTrades: 0, dailyRoom: null },
  playbooks: [], ...over,
})

const ev = (time: string, currency = "USD"): CalEvent => ({ date: "2026-12-10", time, event: "CPI", currency, impact: "high", forecast: null, previous: null })

describe("copilote sans IA", () => {
  it("donne le feu vert à un trade propre dans la tendance", () => {
    const r = checkTrade({ symbol: "EURUSD", side: "long", entry: 1.05, stop: 1.046, target: 1.058, reason: "Pullback MM20" }, tech(), journal(), [], NOW)
    expect(r.rr).toBeCloseTo(2, 5)
    expect(r.verdict).toBe("Feu vert")
    // 100 $ de risque (2 % de 5 000) sur 40 pips à 10 $ le pip par lot = 0,25 lot
    expect(r.checks.find((c) => c.title.startsWith("Risque maximum"))?.text).toContain("0,25 lot")
  })

  it("bloque sans stop sur un compte qui l'impose, et un ratio sous 1", () => {
    expect(checkTrade({ symbol: "EURUSD", side: "long", entry: 1.05, target: 1.06, reason: "x" }, tech(), journal(), [], NOW).verdict).toBe("Feu rouge")
    const r = checkTrade({ symbol: "EURUSD", side: "long", entry: 1.05, stop: 1.04, target: 1.055, reason: "x" }, tech(), journal(), [], NOW)
    expect(r.checks.some((c) => c.level === "block" && c.title.includes("Gain / risque"))).toBe(true)
  })

  it("bloque à l'approche d'une annonce majeure sur la devise", () => {
    const r = checkTrade({ symbol: "EURUSD", side: "long", entry: 1.05, stop: 1.046, target: 1.058, reason: "x" }, tech(), journal(), [ev("13:20")], NOW)
    expect(r.verdict).toBe("Feu rouge")
    expect(checkMarkdown({ symbol: "EURUSD", side: "long", entry: 1.05 }, r)).toContain("Annonce majeure imminente")
    expect(upcomingNews([ev("13:20", "JPY")], currenciesOf("EURUSD"), NOW)).toHaveLength(0)
  })

  it("passe à l'orange à contre-tendance et réduit le risque si l'état du jour est moyen", () => {
    const r = checkTrade({ symbol: "EURUSD", side: "short", entry: 1.05, stop: 1.054, target: 1.042, reason: "x" }, tech(), journal({ ready: { score: 55, level: "yellow", verdict: "Prudence", reasons: [] } }), [], NOW)
    expect(r.verdict).toBe("Feu orange")
    expect(r.checks.find((c) => c.title.startsWith("Risque maximum"))?.title).toContain("50,00 $")
  })

  it("calcule la valeur du point par lot", () => {
    expect(usdPerPointPerLot("EURUSD", 1.05)).toBe(100000)
    expect(usdPerPointPerLot("XAUUSD", 2650)).toBe(100)
    expect(usdPerPointPerLot("USDJPY", 150)).toBeCloseTo(666.67, 1)
    expect(usdPerPointPerLot("NAS100", 21000)).toBeNull()
  })

  it("rédige un briefing et un bilan", () => {
    const b = briefMarkdown({ riskRegime: "Risk-on", riskScore: 0.5, macroRegime: null }, [tech()], journal(), [ev("15:30")], NOW)
    expect(b).toContain("Biais **acheteur**")
    expect(b).toContain("**16:30** USD CPI")
    const trades = [
      { symbol: "XAUUSD", side: "short" as const, volume: 0.5, openPrice: 2650, closePrice: 2655, stopLoss: null, takeProfit: null, openTime: "2026-12-09T14:00:00Z", closeTime: "2026-12-09T14:30:00Z", profit: -250, commission: -2.5, swap: 0, mistakes: [] },
    ]
    const r = reviewMarkdown(journal({ trades, flags: [{ kind: "no_sl", label: "Sans stop", detail: "", severity: 2, date: "2026-12-09" }] }), NOW)
    expect(r).toContain("Dernière séance (2026-12-09)")
    expect(r).toContain("Stop posé dans la plateforme")
  })
})
