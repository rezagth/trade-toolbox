import { describe, expect, it } from "vitest"
import { capBars, compareEntries, mergeDays } from "@/lib/terminal/shadow-calc"
import { monthlyReport, type ClosedDeal } from "@/lib/terminal/exec-guard"

describe("contrôle de la source de prix", () => {
  it("convertit les bougies Capital.com au prix milieu", () => {
    const b = capBars([{ snapshotTimeUTC: "2026-12-14T10:00:00", openPrice: { bid: 1, ask: 3 }, highPrice: { bid: 4, ask: 6 }, lowPrice: { bid: 0, ask: 2 }, closePrice: { bid: 2, ask: 4 } }, { snapshotTimeUTC: "x" }])
    expect(b).toEqual([{ t: Date.parse("2026-12-14T10:00:00Z") / 1000, o: 2, h: 5, l: 1, c: 3, v: 0 }])
  })
  it("remplace les jours recalculés", () => {
    const d = (date: string, c: number) => ({ date, o: c, h: c, l: c, c })
    expect(mergeDays([d("a", 1), d("b", 1), d("c", 1)], [d("b", 2), d("d", 2)]).map((x) => x.c)).toEqual([1, 2, 2])
  })
  it("mesure l'accord des entrées", () => {
    const t = (market: string, entryDate: string, dir: 1 | -1 = 1) => ({ market, label: "R", entryDate, dir })
    const c = compareEntries([t("A", "2026-10-01"), t("B", "2026-10-02"), t("C", "2026-01-01")], [t("A", "2026-10-01"), t("D", "2026-10-03")], "2026-09-01")
    expect(c).toMatchObject({ yahoo: 2, capital: 2, common: 1 })
    expect(c.agreement).toBeCloseTo(1 / 3)
  })
  it("ne compte pas un achat et une vente comme le même signal", () => {
    const t = (dir: 1 | -1) => ({ market: "A", label: "R", entryDate: "2026-10-01", dir })
    const c = compareEntries([t(1)], [t(-1)], "2026-09-01")
    expect(c).toMatchObject({ yahoo: 1, capital: 1, common: 0, agreement: 0 })
  })
  it("mesure les écarts médians d'entrée et de stop sur les signaux communs", () => {
    const a = [{ market: "A", label: "R", entryDate: "2026-10-01", dir: 1 as const, entry: 100, stop: 90 }]
    const b = [{ market: "A", label: "R", entryDate: "2026-10-01", dir: 1 as const, entry: 101, stop: 89 }]
    const c = compareEntries(a, b, "2026-09-01")
    expect(c.medianEntryGapPct).toBeCloseTo(1)
    expect(c.medianStopGapPct).toBeCloseTo(1)
  })
})

describe("rapport mensuel", () => {
  it("regroupe par mois, cumule et mesure la pire baisse", () => {
    const live: ClosedDeal[] = [{ key: "k", epic: "E", dir: 1, size: 1, fill: 1, exit: 1, stopDist: 1, openedAt: "", closedAt: "2027-01-10T00:00:00Z", reason: "", estimated: false, liveR: 0.4, modelR: 0.5 }]
    const rows = monthlyReport([{ exitDate: "2026-12-20", r: 1 }, { exitDate: "2027-01-05", r: -2 }, { exitDate: "2027-01-06", r: 0.5 }], live, [{ at: "2026-12-16T00:00:00Z", slipR: 0.02 }],
      [{ dateUtc: "2027-01-02", size: -1 }], (t) => ({ gsl: t.length ? -1 : 0, swap: 0 }))
    expect(rows.map((r) => r.month)).toEqual(["2026-12", "2027-01"])
    expect(rows[0]).toMatchObject({ cumR: 1, ddR: 0, slipR: 0.02, model: { n: 1, total: 1 } })
    expect(rows[1]).toMatchObject({ cumR: -0.5, ddR: 2, fees: { total: -1 }, live: { n: 1 } })
    expect(rows[1].live.gap).toBeCloseTo(-0.1)
  })
})
