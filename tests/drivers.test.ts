import { describe, expect, it } from "vitest"
import { alignedChanges, earningsDayMoves, pearson, readCorr, rollingCorr } from "@/lib/terminal/drivers-calc"

const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10))

describe("moteurs des marchés", () => {
  it("corrélation de Pearson", () => {
    expect(pearson([1, 2, 3, 4, 5, 6, 7, 8], [2, 4, 6, 8, 10, 12, 14, 16])).toBeCloseTo(1)
    expect(pearson([1, 2, 3, 4, 5, 6, 7, 8], [8, 7, 6, 5, 4, 3, 2, 1])).toBeCloseTo(-1)
  })
  it("un marché qui baisse quand l'écart de taux monte : corrélation glissante négative", () => {
    const d = days(60)
    let p = 100, s = 1
    const mk: { date: string; value: number }[] = [], sp: { date: string; value: number }[] = []
    d.forEach((date, i) => { const x = Math.sin(i * 1.7) * 0.05; s += x; p *= 1 - x / 10; mk.push({ date, value: p }); sp.push({ date, value: s }) })
    const r = rollingCorr(alignedChanges(mk, sp, true))
    expect(r.at(-1)!.value).toBeLessThan(-0.9)
    expect(readCorr(r.at(-1)!.value, -1)?.text).toContain("dominant")
    expect(readCorr(0.1, -1)?.strength).toBe("faible")
  })
  it("moteur sans valeur ce jour-là : dernière valeur connue", () => {
    const ch = alignedChanges([{ date: "2026-01-02", value: 100 }, { date: "2026-01-03", value: 101 }, { date: "2026-01-05", value: 102 }], [{ date: "2026-01-02", value: 4 }, { date: "2026-01-03", value: 4.1 }], true)
    expect(ch).toHaveLength(2)
    expect(ch[1].d).toBe(0)
  })
  it("mouvement de l'indice le lendemain des résultats", () => {
    const idx = days(10).map((date, i) => ({ t: Date.parse(`${date}T21:00:00Z`) / 1000, o: 100, c: i === 5 ? 103 : 100 }))
    const r = earningsDayMoves(idx, ["2026-01-05"])
    expect(r.n).toBe(1)
    expect(r.avgMove).toBeCloseTo(3)
  })
})

describe("publication avant l'ouverture", () => {
  it("réaction lue la séance du jour", () => {
    const d = Array.from({ length: 10 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10))
    const idx = d.map((date, i) => ({ t: Date.parse(`${date}T05:00:00Z`) / 1000, o: 100, c: i === 4 ? 102 : 100 }))
    expect(earningsDayMoves(idx, ["2026-01-05"], true).avgMove).toBeCloseTo(2)
  })
})
