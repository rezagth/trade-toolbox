import { describe, expect, it } from "vitest"
import { bestPlan, cheapestFor, fits, PLAN, planRow, rPerMonth, R_UNIT } from "@/lib/terminal/risk-plan"
import { STOCK_EXEC_RISK_PCT } from "@/lib/terminal/exec-stocks-calc"

describe("plan de risque", () => {
  it("la grille couvre robot 0,05–0,60 % × 11 niveaux d'actions, et le robot seul retrouve le backtest (≈ 2,75 R/mois)", () => {
    expect(PLAN.rows).toHaveLength(12 * 11)
    const robot = planRow(R_UNIT, 0)!
    expect(rPerMonth(robot)).toBeCloseTo(2.75, 1)
    expect(robot.maxDD).toBeCloseTo(6.32, 1)
  })
  it("plus de risque = plus de gain mais aussi plus de pertes", () => {
    const a = planRow(0.25, 0.01)!, b = planRow(0.25, 0.15)!
    expect(b.pctMonth).toBeGreaterThan(a.pctMonth)
    expect(b.maxDD).toBeGreaterThan(30)
    expect(b.worstDay).toBeGreaterThan(8)
  })
  it("choisit le réglage le plus rentable qui tient dans les limites", () => {
    const l = { daily: 5, total: 10, margin: 1 }
    const best = bestPlan(l)!
    expect(fits(best, l)).toBe(true)
    expect(PLAN.rows.filter((r) => fits(r, l)).every((r) => r.pctMonth <= best.pctMonth)).toBe(true)
    expect(rPerMonth(best)).toBeLessThan(5)
    expect(bestPlan({ daily: 0.1, total: 0.1, margin: 0.5 })).toBeNull()
  })
  it("5 R par mois demande plus de 10 % de pire baisse sur 2019–2026", () => {
    const five = cheapestFor(5)!
    expect(rPerMonth(five)).toBeGreaterThanOrEqual(5)
    expect(five.maxDD).toBeGreaterThan(10)
  })
  it("le risque du test actions est dans la grille et donne une pire baisse connue (≈ 15 %) avec le robot", () => {
    const r = planRow(R_UNIT, STOCK_EXEC_RISK_PCT)!
    expect(r).not.toBeNull()
    expect(r.maxDD).toBeGreaterThan(10)
    expect(r.maxDD).toBeLessThan(20)
  })
})
