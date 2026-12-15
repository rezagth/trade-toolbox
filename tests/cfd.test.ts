import { describe, expect, it } from "vitest"
import { activeOffset, cfdOffset, CFD_VALID_MS } from "@/lib/terminal/cfd-calc"

describe("écart CFD", () => {
  it("calcule l'écart et refuse une faute de frappe", () => {
    expect(cfdOffset(7012.5, 7037)).toBeCloseTo(-24.5)
    expect(cfdOffset(701.25, 7037)).toBeNull()
  })
  it("expire après 20 h", () => {
    expect(activeOffset({ off: -24.5, at: 0 }, CFD_VALID_MS - 1)).toBe(-24.5)
    expect(activeOffset({ off: -24.5, at: 0 }, CFD_VALID_MS + 1)).toBeNull()
  })
})
