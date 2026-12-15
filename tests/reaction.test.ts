import { describe, expect, it } from "vitest"
import { euToUtc, releaseKey, releaseReaction, surpriseEffect } from "@/lib/terminal/fxfund-calc"

const bars = Array.from({ length: 80 }, (_, i) => ({ t: 1_000_000 + i * 3600, o: 100 + i * 0.01, h: 100.5 + i * 0.01, l: 99.5 + i * 0.01, c: 100 + i * 0.01 }))
describe("réaction aux annonces", () => {
  it("mesure 1 h 30 et 4 h", () => {
    const b = bars.map((x) => ({ ...x }))
    b[60] = { ...b[60], o: 100 }; b[61] = { ...b[61], c: 101 }; b[63] = { ...b[63], c: 102 }
    const r = releaseReaction(b, [(b[60].t + 60) * 1000])!
    expect(r.n).toBe(1)
    expect(r.medAbsPct).toBeCloseTo(1, 5)
    expect(r.medAbs4Pct).toBeCloseTo(2, 5)
  })
  it("effet de la surprise", () => {
    const moves = [{ at: 60_000, movePct: 0.5 }, { at: 120_000, movePct: 0.3 }, { at: 180_000, movePct: -0.2 }]
    const s = surpriseEffect(moves, [{ at: 60_000, actual: 3, forecast: 2 }, { at: 120_000, actual: 3, forecast: 2 }, { at: 180_000, actual: 1, forecast: 2 }])
    expect(s).toEqual({ nBeat: 2, upIfBeat: 1, nMiss: 1, upIfMiss: 0 })
  })
  it("reconnaît les annonces euro et livre", () => {
    expect(releaseKey("Main Refinancing Rate", "EUR")).toBe("ecb")
    expect(releaseKey("CPI y/y", "GBP")).toBe("ukcpi")
    expect(releaseKey("CPI m/m", "USD")).toBe("cpi")
    expect(releaseKey("Flash Manufacturing PMI", "JPY")).toBeNull()
  })
  it("heure UTC des banques centrales européennes", () => {
    expect(new Date(euToUtc("2026-12-17", 14, 15, 1)).toISOString()).toBe("2026-12-17T13:15:00.000Z")
    expect(new Date(euToUtc("2026-07-23", 14, 15, 1)).toISOString()).toBe("2026-07-23T12:15:00.000Z")
    expect(new Date(euToUtc("2026-03-19", 12, 0, 0)).toISOString()).toBe("2026-03-19T12:00:00.000Z")
    expect(new Date(euToUtc("2026-04-30", 12, 0, 0)).toISOString()).toBe("2026-04-30T11:00:00.000Z")
    expect(new Date(euToUtc("2026-10-29", 14, 15, 1)).toISOString()).toBe("2026-10-29T13:15:00.000Z")
  })
})
