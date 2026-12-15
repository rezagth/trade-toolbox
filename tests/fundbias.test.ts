import { describe, expect, it } from "vitest"
import { againstFund, fundOf } from "@/lib/terminal/fundbias-calc"

describe("biais fondamental résumé", () => {
  it("ignore la technique, pondère par le nombre de facteurs, repère le conflit", () => {
    const f = fundOf(
      [{ group: "macro", n: 6, score: -0.43 }, { group: "positionnement", n: 1, score: 0.19 }, { group: "technique", n: 2, score: 0.9 }],
      [{ group: "macro", label: "Risk", value: "off", vote: -1 }, { group: "technique", label: "Tendance", value: "up", vote: 1 }],
    )!
    expect(f.score).toBeCloseTo((-0.43 * 6 + 0.19) / 7)
    expect(f.dir).toBe(-1)
    expect(f.top.map((x) => x.label)).toEqual(["Risk"])
    expect(againstFund(f, 1)).toBe(true)
    expect(againstFund(f, -1)).toBe(false)
    expect(fundOf([{ group: "technique", n: 2, score: 1 }], [])).toBeNull()
  })
})
