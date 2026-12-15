import { describe, expect, it } from "vitest"
import { buildReview } from "@/lib/terminal/review-calc"

const T = Date.UTC(2026, 11, 14, 14, 0) / 1000
describe("revue setups contre trades", () => {
  it("relie, repère les setups ratés et les trades hors setup", () => {
    const signals = [
      { market: "NAS100", dir: -1 as const, t: T, price: 1, r: 1.2 },
      { market: "EURUSD", dir: 1 as const, t: T + 3600, price: 1, r: -1 },
    ]
    const trades = [
      { id: "a", symbol: "US100.cash", side: "sell", openTime: new Date((T + 120) * 1000), r: 1.1 },
      { id: "b", symbol: "XAUUSD", side: "buy", openTime: new Date((T + 7200) * 1000), r: -1 },
    ]
    const preps = [{ id: "p", at: (T - 60) * 1000, market: "NAS100" as const, dir: -1 as const, checks: { bias: true, fvg: true, crt: true, cisd: true, room: true }, stopDist: 10, riskUsd: 50, lots: 1, warnings: [] }]
    const r = buildReview(signals, trades, preps, (T - 86400) * 1000)
    expect(r.taken).toBe(1)
    expect(r.missed).toBe(1)
    expect(r.outside).toBe(1)
    expect(r.withChecklist).toBe(1)
    expect(r.items[0].kind).toBe("hors")
  })
})
