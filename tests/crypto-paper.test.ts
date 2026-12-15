import { describe, expect, it } from "vitest"
import { basketPaper, CRYPTO_FEE, maSignal, paperReturns } from "@/lib/terminal/crypto-paper-calc"

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)

describe("tendance crypto sur papier", () => {
  it("détient quand la moyenne 10 j dépasse la 50 j", () => {
    const up = Array.from({ length: 60 }, (_, i) => 100 + i)
    const s = maSignal(up)
    expect(s[48]).toBe(0)
    expect(s[59]).toBe(1)
    expect(maSignal(up.map((v) => 300 - v))[59]).toBe(0)
  })
  it("compte le rendement le lendemain de la décision, avec frais d'entrée", () => {
    const closes = Array.from({ length: 60 }, (_, i) => ({ date: day(i), c: 100 + i }))
    const r = paperReturns(closes, day(58))
    expect(r).toHaveLength(1)
    expect(r[0].r).toBeCloseTo(159 / 158 - 1 - CRYPTO_FEE)
  })
  it("cumule le panier à parts égales", () => {
    const b = basketPaper([[{ date: "a", r: 0.1 }, { date: "b", r: -0.1 }], [{ date: "a", r: 0.1 }, { date: "b", r: -0.1 }]])
    expect(b.total).toBeCloseTo(1.1 * 0.9 - 1)
    expect(b.maxDD).toBeCloseTo(0.1)
  })
})
