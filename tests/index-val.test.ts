import { describe, expect, it } from "vitest"
import { erpView, parseErpRows, rankOf } from "@/lib/terminal/index-val-calc"

const head = ["Start of month", "S&P 500", "T.Bond Rate", "$ Riskfree Rate", "Ten-year average CF", "CF (Trailing 12 month)", "Normalized CF", "Expected growth rate", "x", "ERP (T12m)"]
const row = (d: string, spx: number, erp: number) => [new Date(d + "T00:00:00Z"), spx, 0.045, null, null, 200, null, 0.15, null, erp]
describe("valorisation du S&P 500", () => {
  it("lit le classeur et ignore les lignes incomplètes", () => {
    const r = parseErpRows([head, row("2016-12-01", 2200, 0.055), ["note"], row("2026-12-01", 7345, 0.0397)])
    expect(r).toHaveLength(2)
    expect(r[1]).toMatchObject({ date: "2026-12-01", spx: 7345, growth: 15, cf12: 200 })
    expect(r[1].erp).toBeCloseTo(3.97)
  })
  it("rang et lecture", () => {
    expect(rankOf([1, 2, 3, 4], 3)).toBe(50)
    const rows = parseErpRows([head, ...[5.5, 5, 4.8, 4.6, 4.4, 4.2].map((e, i) => row(`${2017 + i}-01-01`, 3000 + i * 500, e / 100)), row("2026-12-01", 7345, 0.0397)])
    const v = erpView(rows, 7500)!
    expect(v.rank10).toBe(0)
    expect(v.read).toContain("plus basses")
    expect(v.erpNow!).toBeLessThan(v.erp)
  })
})
