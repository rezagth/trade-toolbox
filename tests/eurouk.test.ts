import { describe, expect, it } from "vitest"
import { ageMonths, officialPoints, parseEcbCsv, parseEurostat, parseOnsCsv, summarize } from "@/lib/terminal/eurouk-calc"

describe("chiffres officiels zone euro et Royaume-Uni", () => {
  it("lit Eurostat", () => {
    expect(parseEurostat({ value: { "0": 3.8, "2": 3.7 }, dimension: { time: { category: { index: { "2026-09": 0, "2026-10": 1, "2026-11": 2 } } } } }))
      .toEqual([{ date: "2026-09", value: 3.8 }, { date: "2026-11", value: 3.7 }])
  })
  it("lit la BCE, virgules entre guillemets comprises", () => {
    const csv = 'KEY,TIME_PERIOD,OBS_VALUE,OBS_COM\nA,2026-Q2,4.1,"note, avec virgule"\nA,2026-Q3,3.9,'
    expect(parseEcbCsv(csv)).toEqual([{ date: "2026-Q2", value: 4.1 }, { date: "2026-Q3", value: 3.9 }])
  })
  it("lit l'ONS en gardant le mensuel", () => {
    const csv = '"Title","CPI"\n"2025","3.0"\n"2026 Q3","3.4"\n"2026 SEP","3.5"\n"2026 OCT","3.6"'
    expect(parseOnsCsv(csv)).toEqual([{ date: "2026-09", value: 3.5 }, { date: "2026-10", value: 3.6 }])
  })
  it("écarte les chiffres trop anciens", () => {
    expect(ageMonths("2026-Q3", new Date("2026-12-15"))).toBe(3)
    expect(officialPoints([summarize("wages", "Salaires", [{ date: "2025-Q3", value: 1.9 }])], new Date("2026-12-15"))).toEqual([])
  })
  it("résume et tire les points clés", () => {
    const core = summarize("core", "Sous-jacente", [2.2, 2.4, 2.6, 3.1].map((v, i) => ({ date: `2026-0${i + 1}`, value: v })))
    expect(core.chg3).toBeCloseTo(0.9)
    const pts = officialPoints([core, summarize("pay", "Salaires", [{ date: "2026-10", value: 4.5 }])], new Date("2026-12-15"))
    expect(pts[0].tone).toBe(1)
    expect(pts[1].text).toContain("4,5 %")
  })
})
