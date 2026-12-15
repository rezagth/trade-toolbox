import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"
import { buildPlan, groupBy, mondayOf, weekResult } from "@/lib/terminal/weekly-plan-calc"
import type { Bar } from "@/lib/terminal/indicators"

describe("plan de la semaine", () => {
  it("lundi de la semaine", () => {
    expect(mondayOf("2026-12-15")).toBe("2026-12-14")
    expect(mondayOf("2026-12-20")).toBe("2026-12-14")
    expect(mondayOf("2026-12-21")).toBe("2026-12-21")
  })
  it("plan sur des bougies réelles : structure, niveaux, deux scénarios avec invalidation", () => {
    // Daily reconstruit à partir des M15 du test de parité (NAS100)
    const fx = JSON.parse(readFileSync(path.join(__dirname, "fixtures/setup-parity.json"), "utf8")).NAS100.bars as Bar[]
    const daily = groupBy(fx.map((b) => ({ ...b, v: 0 })), (b) => new Date(b.t * 1000).toISOString().slice(0, 10))
    // 60 jours minimum : on duplique l'historique vers le passé pour le test
    const span = daily.length * 86_400
    const longer = [...daily.map((b) => ({ ...b, t: b.t - span })), ...daily.map((b) => ({ ...b, t: b.t - 0 }))].concat(daily.map((b) => ({ ...b, t: b.t - 2 * span }))).sort((a, b) => a.t - b.t)
    const lastDay = new Date(longer.at(-1)!.t * 1000).toISOString().slice(0, 10)
    const wk = mondayOf(lastDay)
    const plan = buildPlan(longer, wk, 2)!
    expect(plan).not.toBeNull()
    expect(plan.levels.map((l) => l.label)).toContain("Plus haut semaine préc.")
    expect(plan.bull?.invalidation).toBeLessThan(plan.price * 1.01)
    expect(plan.bear?.invalidation).toBeGreaterThan(plan.price * 0.99)
    expect(plan.bull?.text).toContain("Invalidé")
  })
  it("résultat : objectif atteint avant l'invalidation", () => {
    const plan = { price: 100, trends: { M: 1, W: 1, D: 1 }, main: "haussier" as const, levels: [], fvgW: [], fvgD: [],
      bull: { zone: { label: "FVG", top: 99, bottom: 98 }, target: { label: "PWH", price: 104, kind: "niveau" as const }, invalidation: 98, text: "" },
      bear: { zone: { label: "PWH", top: 105, bottom: 104 }, target: null, invalidation: 105, text: "" } }
    const bar = (o: number, h: number, l: number, c: number, i: number): Bar => ({ t: i * 86400, o, h, l, c, v: 0 })
    const r = weekResult(plan, [bar(100, 101, 98.5, 99.5, 1), bar(99.5, 104.2, 99, 104, 2)])!
    expect(r.bull).toBe("objectif atteint")
    expect(r.bear).toBe("zone touchée, en cours")
    expect(r.changePct).toBeCloseTo(4)
  })
})
