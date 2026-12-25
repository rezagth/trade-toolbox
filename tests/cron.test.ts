import { describe, expect, it } from "vitest"
import { passageComplet } from "@/lib/terminal/cron-calc"

describe("tâche planifiée", () => {
  const H = 3_600_000, t = 1_800_000_000_000
  it("recalcul complet au premier passage, puis toutes les 8 heures", () => { expect(passageComplet(null, t)).toBe(true); expect(passageComplet(t, t + H / 2)).toBe(false); expect(passageComplet(t, t + 7 * H)).toBe(false); expect(passageComplet(t, t + 8 * H - 5 * 60_000)).toBe(true) })
  it("date illisible ou future : recalcul", () => { expect(passageComplet(undefined, t)).toBe(true); expect(passageComplet(NaN, t)).toBe(true); expect(passageComplet(t + H, t)).toBe(true) })
  it("trois recalculs par jour avec un passage toutes les 30 minutes", () => { let d: number | null = null, n = 0; for (let i = 0; i < 48; i++) { const x = t + i * H / 2; if (passageComplet(d, x)) { d = x; n++ } } expect(n).toBe(3) })
})
