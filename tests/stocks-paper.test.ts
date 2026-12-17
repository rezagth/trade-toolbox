import { describe, expect, it } from "vitest"
import { concurrency, dailyR, report, STOCKS, stockSpread, toDays } from "@/lib/terminal/stocks-paper-calc"
import type { Trade } from "@/lib/terminal/bot-calc"

const T = (entryDate: string, exitDate: string | null, r: number): Trade => ({ rule: "x", market: "AAPL", dir: 1, entryDate, entry: 100, stop: 98, exitDate, exit: exitDate ? 101 : null, r, open: exitDate == null, nights: 1 })

describe("test sans argent n° 2 : IBS sur actions US", () => {
  it("99 actions, écrites comme le terminal les reconnaît", () => {
    expect(STOCKS).toHaveLength(99)
    expect(STOCKS).toContain("BRK.B")
    expect(new Set(STOCKS).size).toBe(99)
  })
  it("la séance du jour n'est prise qu'après 16 h 20 à New York", () => {
    const t = (iso: string) => Date.parse(iso) / 1000
    const bars = [{ t: t("2026-12-15T14:30:00Z"), o: 1, h: 2, l: 0.5, c: 1.5 }, { t: t("2026-12-16T14:30:00Z"), o: 1, h: 2, l: 0.5, c: 1.5 }]
    expect(toDays(bars, Date.parse("2026-12-16T18:00:00Z")).map((d) => d.date)).toEqual(["2026-12-15"])     // 13 h à New York
    expect(toDays(bars, Date.parse("2026-12-16T21:30:00Z")).map((d) => d.date)).toEqual(["2026-12-15", "2026-12-16"]) // 16 h 30
  })
  it("écart de 0,10 % de la clôture médiane", () => {
    expect(stockSpread([{ date: "a", o: 1, h: 1, l: 1, c: 200 }, { date: "b", o: 1, h: 1, l: 1, c: 100 }, { date: "c", o: 1, h: 1, l: 1, c: 300 }])).toBeCloseTo(0.2, 9)
  })
  it("positions simultanées, pire journée, pire baisse et conversion en %", () => {
    const tr = [T("2026-01-02", "2026-01-05", -1), T("2026-01-02", "2026-01-05", -1), T("2026-01-05", "2026-01-07", 2), T("2026-01-06", null, 0.3)]
    const c = concurrency(tr, ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"])
    expect(c.max).toBe(2)
    const d = dailyR(tr)
    expect(d.worstDayR).toBe(-2); expect(d.maxDrawdownR).toBe(2)
    const rep = report(tr, ["2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"], 0.15)
    expect(rep.trades).toBe(3)
    expect(rep.worstDayPct).toBeCloseTo(-0.3, 9)
    expect(rep.peakRiskPct).toBeCloseTo(0.3, 9)
  })
})
