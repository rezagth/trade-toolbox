import { describe, expect, it, vi } from "vitest"
vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
import { touched } from "@/lib/terminal/alerts-check"

describe("alerte de prix touchée entre deux contrôles", () => {
  const bars = [{ t: 1000, h: 10, l: 9 }, { t: 1300, h: 12, l: 9.5 }, { t: 1600, h: 11, l: 8 }]
  it("niveau haut touché par une mèche puis reperdu", () => { expect(touched("above", 11.5, bars, 1000)).toBe(true) })
  it("niveau bas touché", () => { expect(touched("below", 8.2, bars, 1000)).toBe(true) })
  it("ignore les bougies d'avant la création", () => { expect(touched("above", 11.5, bars, 1700)).toBe(false) })
})
