import { describe, expect, it } from "vitest"
import { autocorr, drawdown, halfLife, histogram, hurst, logReturns, moments, ols, percentileRank, regression, sessionStats, tailRisk, varianceRatio, weekdayStats, zScore } from "@/lib/terminal/quant-stats-calc"
import { changeBp, spreadBp, tenorOf, valueAt, weekly } from "@/lib/terminal/bonds-calc"

/** Générateur reproductible et loi normale (Box-Muller). */
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } }
function normals(n: number, seed = 1) { const u = rng(seed); return Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u())) }

describe("statistiques quant", () => {
  it("annualise volatilité et rendement", () => {
    const r = normals(5000, 3).map((x) => 0.0004 + 0.01 * x)
    const m = moments(r, 252)
    expect(m.annVol).toBeGreaterThan(0.15); expect(m.annVol).toBeLessThan(0.17)
    expect(Math.abs(m.skew)).toBeLessThan(0.15)
    expect(Math.abs(m.kurt)).toBeLessThan(0.3)
  })
  it("VaR historique et CVaR", () => {
    const r = Array.from({ length: 100 }, (_, i) => (i - 50) / 1000)
    const t = tailRisk(r)
    expect(t.var95).toBeCloseTo(-0.04505, 4)
    expect(t.cvar95).toBeLessThanOrEqual(t.var95)
  })
  it("perte maximale", () => {
    const d = drawdown([100, 120, 90, 110, 130, 104])
    expect(d.maxDd).toBeCloseTo(-0.25, 6)
    expect(d.current).toBeCloseTo(104 / 130 - 1, 6)
  })
  it("autocorrélation nulle sur un bruit blanc, forte sur une série AR(1)", () => {
    const e = normals(3000, 7)
    expect(Math.abs(autocorr(e, 3).lags[0].rho)).toBeLessThan(autocorr(e, 3).band * 1.5)
    const ar: number[] = [0]
    for (let i = 1; i < 3000; i++) ar.push(0.6 * ar[i - 1] + e[i])
    expect(autocorr(ar, 1).lags[0].rho).toBeGreaterThan(0.5)
  })
  it("ratio de variance proche de 1 sur une marche aléatoire, < 1 sur une série qui se corrige", () => {
    const e = normals(4000, 11)
    expect(varianceRatio(e, 5)!.vr).toBeGreaterThan(0.85); expect(varianceRatio(e, 5)!.vr).toBeLessThan(1.15)
    const mr = e.map((x, i) => x - (i ? 0.5 * e[i - 1] : 0))
    expect(varianceRatio(mr, 5)!.vr).toBeLessThan(0.8)
  })
  it("Hurst proche de 0,5 sur un bruit blanc", () => {
    const h = hurst(normals(4000, 5))!
    expect(h).toBeGreaterThan(0.4); expect(h).toBeLessThan(0.65)
  })
  it("demi-vie d'un processus d'Ornstein-Uhlenbeck", () => {
    const e = normals(3000, 9)
    const x: number[] = [0]
    for (let i = 1; i < 3000; i++) x.push(x[i - 1] * (1 - 0.1) + 0.01 * e[i])
    const hl = halfLife(x.map((v) => 100 * Math.exp(v)))!
    expect(hl.halfLife).toBeGreaterThan(5); expect(hl.halfLife).toBeLessThan(9) // ln2 / 0,1 ≈ 6,9
  })
  it("moindres carrés exacts", () => {
    const x = [1, 2, 3, 4, 5], y = x.map((v) => 2 + 3 * v)
    const f = ols(x, y)
    expect(f.beta).toBeCloseTo(3, 10); expect(f.alpha).toBeCloseTo(2, 10); expect(f.r2).toBeCloseTo(1, 10)
  })
  it("régression : retrouve le bêta d'un actif construit sur un facteur", () => {
    const f = normals(1500, 21).map((v) => v * 0.01), e = normals(1500, 22).map((v) => v * 0.005)
    const a = f.map((v, i) => 1.5 * v + e[i])
    const dates = f.map((_, i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10))
    const r = regression(a, f, dates, 60)
    expect(r.full.beta).toBeGreaterThan(1.4); expect(r.full.beta).toBeLessThan(1.6)
    expect(r.rolling.length).toBe(1500 - 60 + 1)
  })
  it("rang centile, z-score, histogramme, jours et sessions", () => {
    expect(percentileRank(Array.from({ length: 100 }, (_, i) => i), 49)).toBe(50)
    expect(zScore([1, 1, 1, 1, 5], 5)).toBeGreaterThan(1.7)
    const h = histogram(normals(2000, 2).map((v) => v * 0.01))
    expect(h.reduce((s, b) => s + b.count, 0)).toBe(2000)
    const bars = Array.from({ length: 400 }, (_, i) => ({ t: Date.UTC(2024, 0, 1 + i) / 1000, o: 1, h: 1, l: 1, c: 100 + Math.sin(i) }))
    expect(weekdayStats(bars).length).toBe(7)
    const hourly = Array.from({ length: 1000 }, (_, i) => ({ t: Date.UTC(2024, 0, 1) / 1000 + i * 3600, o: 1, h: 1, l: 1, c: 100 + Math.sin(i / 3) }))
    const ss = sessionStats(hourly)
    expect(ss.reduce((s, x) => s + x.varShare, 0)).toBeCloseTo(1, 6)
    expect(logReturns([100, 110]).length).toBe(1)
  })
})

describe("obligations", () => {
  const obs = Array.from({ length: 800 }, (_, i) => ({ date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), value: 4 + i * 0.001 }))
  it("valeur à une date et variation en points de base", () => {
    expect(valueAt(obs, "2024-01-01")).toBe(4)
    expect(valueAt(obs, "2023-12-31")).toBeNull()
    expect(changeBp(obs, 30)).toBe(3)
    expect(changeBp(obs.slice(0, 10), 30)).toBeNull()
  })
  it("échéance, écart et série hebdomadaire", () => {
    const t = tenorOf(obs, "quotidien", "test")!
    expect(t.y1).toBe(37)
    const u = tenorOf(obs.map((o) => ({ ...o, value: o.value - 1 })), "quotidien", "test")!
    expect(spreadBp(t, u)).toBe(100)
    expect(spreadBp(t, { ...u, date: "2020-01-01" })).toBeNull()
    const w = weekly(obs, 1)
    expect(w.length).toBeGreaterThan(50); expect(w.length).toBeLessThan(55)
  })
})
