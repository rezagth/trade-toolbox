import { describe, expect, it } from "vitest"
import { upcomingHolidays } from "@/lib/terminal/holidays"

describe("jours fériés", () => {
  it("fin décembre 2026 : séance raccourcie du 24, Noël fermé, 28 Londres, 31 faible liquidité", () => {
    const h = upcomingHolidays("2026-12-15", 20)
    const by = Object.fromEntries(h.map((x) => [x.date, x]))
    expect(by["2026-12-24"].severity).toBe("raccourci")
    expect(by["2026-12-24"].text).toContain("13:00")
    expect(by["2026-12-25"].severity).toBe("fermé")
    expect(by["2026-12-25"].markets).toContain("EURUSD")
    expect(by["2026-12-28"].markets).toEqual(["XAUUSD", "GBPUSD"])
    expect(by["2026-12-31"].severity).toBe("faible")
    expect(by["2027-01-01"].severity).toBe("fermé")
  })
  it("rien sur une semaine ordinaire", () => { expect(upcomingHolidays("2026-10-05", 4)).toEqual([]) })
})
