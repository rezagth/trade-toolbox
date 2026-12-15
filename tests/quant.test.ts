import { describe, expect, it } from "vitest"
import { combinedRisk, corrMatrix, edgeStats, passProbability, pearson, tCrit, volRegime } from "@/lib/terminal/quant-calc"

describe("corrélations et risque combiné", () => {
  it("deux séries identiques : corrélation 1, opposées : −1", () => {
    const a = Array.from({ length: 50 }, (_, i) => Math.sin(i) + i * 0.01)
    expect(pearson(a, a)).toBeCloseTo(1)
    expect(pearson(a, a.map((x) => -x))).toBeCloseTo(-1)
  })
  it("matrice sur des heures communes", () => {
    const mk = (f: number) => Array.from({ length: 300 }, (_, i) => ({ t: i * 3600, o: 1, h: 1, l: 1, c: 100 + Math.sin(i * f) + i * 0.001 }))
    const m = corrMatrix({ A: mk(0.3), B: mk(0.3) })
    expect(m.A.B).toBeCloseTo(1, 5)
  })
  it("trois positions liées dans le même sens ≈ trois fois le risque, sens opposés se compensent", () => {
    const corr = { X: { X: 1, Y: 0.95, Z: 0.95 }, Y: { X: 0.95, Y: 1, Z: 0.95 }, Z: { X: 0.95, Y: 0.95, Z: 1 } }
    const same = combinedRisk([{ market: "X", dir: -1, riskUsd: 50 }, { market: "Y", dir: -1, riskUsd: 50 }, { market: "Z", dir: -1, riskUsd: 50 }], corr)
    expect(same.combined).toBeGreaterThan(145)
    expect(same.linked).toHaveLength(3)
    const hedge = combinedRisk([{ market: "X", dir: 1, riskUsd: 50 }, { market: "Y", dir: -1, riskUsd: 50 }], corr)
    expect(hedge.combined).toBeLessThan(20)
    expect(hedge.linked).toHaveLength(0)
  })
})

describe("chance ou avantage", () => {
  it("petit échantillon : pas encore prouvé ; gros échantillon positif : avantage probable", () => {
    const few = [1, -1, 2, -1, -1, 1.5]
    expect(edgeStats(few)!.verdict).toBe("pas encore prouvé")
    const many = Array.from({ length: 400 }, (_, i) => (i % 2 ? 1.5 : -1))
    const s = edgeStats(many)!
    expect(s.verdict).toBe("avantage probable")
    expect(s.pPositive).toBeGreaterThan(0.99)
    expect(s.needed).toBeGreaterThan(0)
  })
  it("table de Student", () => { expect(tCrit(1)).toBeCloseTo(12.71); expect(tCrit(500)).toBe(1.96) })
})

describe("probabilité de passer l'étape", () => {
  const base = { balance: 5000, size: 5000, target: 5400, floor: 4750, dailyLimitPct: null, maxTradesPerDay: 5, tradesPerDay: 2 }
  it("une stratégie gagnante passe plus souvent qu'elle ne casse, plus de risque = plus de casse", () => {
    const rs = Array.from({ length: 40 }, (_, i) => (i % 5 < 2 ? 2 : -1))
    const r = passProbability({ ...base, rs })
    expect(r.mode).toBe("R")
    expect(r.rows).toHaveLength(6)
    const at05 = r.rows.find((x) => x.riskPct === 0.5)!, at2 = r.rows.find((x) => x.riskPct === 2)!
    expect(at05.pass).toBeGreaterThan(at05.bust)
    expect(at2.bust).toBeGreaterThan(at05.bust)
  })
  it("sans stops : rééchantillonne les résultats en $", () => {
    const r = passProbability({ ...base, pnls: [30, -25, 40, -20, 15, -30, 50] })
    expect(r.mode).toBe("$")
    expect(r.rows[0].pass + r.rows[0].bust + r.rows[0].open).toBeCloseTo(1)
  })
})

describe("régime de volatilité", () => {
  it("amplitude moyenne et marge restante", () => {
    const start = Date.UTC(2026, 9, 1, 22) / 1000
    const bars = Array.from({ length: 24 * 40 }, (_, i) => { const day = Math.floor(i / 24); const amp = day > 34 ? 20 : 10; const c = 100 + (i % 24 === 0 ? -amp / 2 : i % 24 === 12 ? amp / 2 : 0); return { t: start + i * 3600, o: c, h: c + 0.1, l: c - 0.1, c } })
    const v = volRegime(bars, 100)!
    expect(v).not.toBeNull()
    expect(v.adr).toBeGreaterThan(9)
    expect(v.regime).toBe("agité")
  })
})
