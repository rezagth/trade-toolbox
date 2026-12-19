import { describe, expect, it } from "vitest"
import type { Day } from "@/lib/terminal/bot-calc"
import { runRule } from "@/lib/terminal/bot-calc"
import { entrySignal, exitDue, inStockWindow, keyParts, liveDays, nyClock, STOCK_MAX_OVER, stockKey, stockSize } from "@/lib/terminal/exec-stocks-calc"
import { positionSize } from "@/lib/terminal/exec-calc"
import { STOCK_RULE } from "@/lib/terminal/stocks-paper-calc"

const mk = (n: number, f: (i: number) => Partial<Day> = () => ({})): Day[] => Array.from({ length: n }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
  return { date: d, o: 100, h: 101, l: 99, c: 100, ...f(i) }
})

describe("exécution actions : horloge de New York", () => {
  it("fenêtre 15 h 30 → 15 h 58 à New York, heure d'hiver et d'été, jours de semaine seulement", () => {
    expect(inStockWindow(Date.parse("2026-12-17T20:45:00Z")).ok).toBe(true)   // hiver : 15 h 45 NY
    expect(inStockWindow(Date.parse("2026-12-17T21:05:00Z")).ok).toBe(false)  // 16 h 05 NY
    expect(inStockWindow(Date.parse("2026-12-17T20:25:00Z")).ok).toBe(false)  // 15 h 25 NY
    expect(inStockWindow(Date.parse("2026-07-15T19:50:00Z")).ok).toBe(true)   // été : 15 h 50 NY
    expect(inStockWindow(Date.parse("2026-12-19T20:45:00Z")).ok).toBe(false)  // samedi
    expect(nyClock(Date.parse("2026-12-17T20:45:00Z")).date).toBe("2026-12-17")
  })
  it("garde la bougie du jour en cours (dernière reçue en cas de doublon)", () => {
    const t = Date.parse("2026-12-17T15:00:00Z") / 1000
    const d = liveDays([{ t: t - 86_400, o: 1, h: 2, l: 1, c: 1.5 }, { t, o: 1, h: 2, l: 1, c: 1.2 }, { t: t + 60, o: 1, h: 2, l: 1, c: 1.1 }])
    expect(d.map((x) => x.date)).toEqual(["2026-12-16", "2026-12-17"])
    expect(d[1].c).toBe(1.1)
  })
})

describe("exécution actions : même règle que le modèle", () => {
  it("entre quand le cours du jour est dans les 10 % bas de la bougie, stop 2 ATR", () => {
    const days = mk(40, (i) => (i === 39 ? { h: 101, l: 95, c: 95.3 } : {}))
    const today = days[39].date
    const g = entrySignal(days, today)!
    expect(g).not.toBeNull()
    expect(g.ibs).toBeCloseTo(0.05, 5)
    const model = runRule(days, STOCK_RULE, 0, 0, "x", "AAPL").at(-1)!
    expect(model.entryDate).toBe(today)
    expect(g.stopDist).toBeCloseTo(model.entry - model.stop, 9)
    expect(entrySignal(days, "2099-01-01")).toBeNull()                         // pas de bougie du jour
    expect(entrySignal(mk(40, (i) => (i === 39 ? { h: 101, l: 95, c: 100 } : {})), today)).toBeNull()
  })
  it("sort au-dessus du plus haut de la veille, ou au bout de 10 séances, comme le modèle", () => {
    const days = mk(45, (i) => (i === 30 ? { h: 101, l: 95, c: 95.3 } : i === 34 ? { c: 102, h: 103 } : {}))
    const entryDate = days[30].date
    const model = runRule(days.slice(0, 35), STOCK_RULE, 0, 0, "x", "AAPL").find((t) => t.entryDate === entryDate)!
    expect(model.exitDate).toBe(days[34].date)
    expect(exitDue(days.slice(0, 34), entryDate, days[33].date)).toBeNull()
    expect(exitDue(days.slice(0, 35), entryDate, days[34].date)).toBe("règle")
    const flat = mk(45, (i) => (i === 30 ? { h: 101, l: 95, c: 95.3 } : { c: 100, h: 100.5 }))
    expect(exitDue(flat.slice(0, 40), entryDate, flat[39].date)).toBeNull()
    expect(exitDue(flat.slice(0, 41), entryDate, flat[40].date)).toBe("10 jours")
    expect(runRule(flat.slice(0, 41), STOCK_RULE, 0, 0, "x", "AAPL").find((t) => t.entryDate === entryDate)!.exitDate).toBe(flat[40].date)
    expect(exitDue(days.slice(0, 31), entryDate, entryDate)).toBeNull()        // jamais le jour de l'entrée
  })
  it("clé de position lisible", () => {
    expect(keyParts(stockKey("BRK.B", "2026-12-17"))).toEqual({ symbol: "BRK.B", entryDate: "2026-12-17" })
  })
})

describe("exécution actions : taille minimale de Capital.com", () => {
  it("prend la taille visée quand elle est possible", () => {
    const raw = positionSize({ balance: 10_000, riskPct: 0.05, stopDist: 16, fx: 0.95, minSize: 0.1, step: 0.01 })
    expect(stockSize(raw, 0.1)).toEqual({ size: raw!.size, riskAcct: raw!.riskAcct, atMin: false })
  })
  it("accepte la taille minimale jusqu'à 3 fois le risque visé, pas au-delà", () => {
    // 1 000 € à 0,05 % = 0,50 € visés ; AAPL : 0,1 action × 16 $ × 0,95 ≈ 1,52 € → refusée ; 0,1 × 14 × 0,95 ≈ 1,33 € → acceptée
    expect(stockSize(positionSize({ balance: 1000, riskPct: 0.05, stopDist: 16, fx: 0.95, minSize: 0.1 }), 0.1)).toBeNull()
    const ok = stockSize(positionSize({ balance: 1000, riskPct: 0.05, stopDist: 14, fx: 0.95, minSize: 0.1 }), 0.1)!
    expect(ok.atMin).toBe(true)
    expect(ok.size).toBe(0.1)
    expect(ok.riskAcct).toBeCloseTo(1.33, 2)
    expect(ok.riskAcct).toBeLessThanOrEqual(0.5 * STOCK_MAX_OVER)
    expect(stockSize(null, 0.1)).toBeNull()
  })
})
