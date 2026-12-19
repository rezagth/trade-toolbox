import { describe, expect, it } from "vitest"
import { bestPlan, cheapestFor, fits, PLAN, planRow, rPerMonth, R_UNIT } from "@/lib/terminal/risk-plan"
import { STOCK_EXEC_RISK_PCT } from "@/lib/terminal/exec-stocks-calc"

describe("plan de risque", () => {
  it("la grille couvre robot 0,05–0,60 % puis 0,7 à 1 % × 11 niveaux d'actions, et le robot seul retrouve le backtest (≈ 2,75 R/mois)", () => {
    expect(PLAN.rows).toHaveLength(16 * 11)
    const old = planRow(0.25, 0)!
    expect(old.pctMonth / 0.25).toBeCloseTo(2.75, 1)
    expect(old.maxDD).toBeCloseTo(6.32, 1)
    const cur = planRow(R_UNIT, 0)!
    expect(rPerMonth(cur)).toBeCloseTo(2.75, 1)          // même nombre de R, à 1 % du compte
    expect(cur.maxDD).toBeCloseTo(6.32 * R_UNIT / 0.25, 0)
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
    expect(bestPlan({ daily: 0.1, total: 0.1, margin: 0.5 })).toBeNull()
  })
  it("à 1 % par trade, 5 R par mois (5 % du compte) n'est atteint par aucun réglage ; 2 R demandent plus de 10 % de pire baisse", () => {
    expect(cheapestFor(5)).toBeNull()
    const two = cheapestFor(2)!
    expect(rPerMonth(two)).toBeGreaterThanOrEqual(2)
    expect(two.maxDD).toBeGreaterThan(10)
  })
  it("robot à 1 % + actions à 0,05 % : réglage présent dans la grille, pire baisse au-delà de 20 %", () => {
    const r = planRow(R_UNIT, STOCK_EXEC_RISK_PCT)!
    expect(r).not.toBeNull()
    expect(r.maxDD).toBeGreaterThan(20)
  })
})
