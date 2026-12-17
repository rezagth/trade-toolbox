import { describe, expect, it } from "vitest"
import { adx, atr, bollinger, correlation, ema, lastVal, macd, perf, pivots, positionSize, rsi, sma, techSummary, volumeProfile, vwap, type Bar } from "@/lib/terminal/indicators"
import { resolveSymbol } from "@/lib/terminal/symbols"

const bars = (closes: number[], spread = 1, vol = 1000): Bar[] =>
  closes.map((c, i) => ({ t: 1_700_000_000 + i * 86400, o: i ? closes[i - 1] : c, h: c + spread, l: c - spread, c, v: vol }))

describe("moyennes", () => {
  it("SMA et EMA", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4])
    const e = ema([1, 2, 3, 4, 5], 3)
    expect(e[2]).toBe(2)
    expect(e[3]).toBeCloseTo(3, 10)
    expect(e[4]).toBeCloseTo(4, 10)
  })
})

describe("RSI de Wilder", () => {
  // Exemple de référence de J. Welles Wilder (14 périodes) : RSI ≈ 70,46 sur la 15e clôture.
  const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28]
  it("retrouve la valeur publiée", () => {
    expect(rsi(closes, 14)[14]).toBeCloseTo(70.46, 1)
  })
  it("vaut 100 sur une hausse continue et reste nul avant 14 périodes", () => {
    const r = rsi(Array.from({ length: 20 }, (_, i) => 10 + i))
    expect(r[13]).toBeNull()
    expect(r[19]).toBe(100)
  })
})

describe("volatilité et tendance", () => {
  it("ATR d'une série à amplitude constante", () => {
    expect(lastVal(atr(bars(Array(30).fill(100), 2)))).toBeCloseTo(4, 10)
  })
  it("bandes de Bollinger symétriques", () => {
    const b = bollinger([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], 20)
    expect(b.mid[19]).toBe(10.5)
    expect((b.upper[19] as number) - 10.5).toBeCloseTo(10.5 - (b.lower[19] as number), 10)
  })
  it("ADX élevé et DI+ dominant sur une hausse régulière", () => {
    const d = adx(bars(Array.from({ length: 80 }, (_, i) => 100 + i)))
    expect(lastVal(d.adx)).toBeGreaterThan(50)
    expect(lastVal(d.pdi)!).toBeGreaterThan(lastVal(d.mdi)!)
  })
  it("MACD positif en tendance haussière", () => {
    const m = macd(Array.from({ length: 60 }, (_, i) => 100 + i * 0.5))
    expect(lastVal(m.line)!).toBeGreaterThan(0)
  })
})

describe("niveaux", () => {
  it("pivots classiques", () => {
    const p = pivots({ h: 110, l: 90, c: 100 })
    expect(p.classic.P).toBe(100)
    expect(p.classic.R1).toBe(110)
    expect(p.classic.S1).toBe(90)
  })
  it("profil de volume : zone de valeur autour du POC", () => {
    const vp = volumeProfile(bars([100, 100, 100, 101, 99, 110, 90], 0.5), 10)
    expect(vp.poc!).toBeGreaterThan(98)
    expect(vp.poc!).toBeLessThan(102)
    expect(vp.val!).toBeLessThanOrEqual(vp.poc!)
    expect(vp.vah!).toBeGreaterThanOrEqual(vp.poc!)
  })
  it("VWAP repart à chaque jour", () => {
    const b: Bar[] = [
      { t: Date.UTC(2026, 0, 5, 14) / 1000, o: 10, h: 10, l: 10, c: 10, v: 1 },
      { t: Date.UTC(2026, 0, 5, 15) / 1000, o: 20, h: 20, l: 20, c: 20, v: 1 },
      { t: Date.UTC(2026, 0, 6, 14) / 1000, o: 30, h: 30, l: 30, c: 30, v: 1 },
    ]
    expect(vwap(b)).toEqual([10, 15, 30])
  })
})

describe("synthèse et outils", () => {
  it("note une belle tendance haussière à l'achat", () => {
    const up = bars(Array.from({ length: 260 }, (_, i) => 50 + i * 0.4 + Math.sin(i / 3)))
    const s = techSummary(up, Array.from({ length: 260 }, (_, i) => 100 + i * 0.05))!
    expect(s.trend).toBe("Haussière")
    expect(s.score).toBeGreaterThan(0)
    expect(["Haussier", "Haussier fort"]).toContain(s.rating)
    expect(s.rs3m!).toBeGreaterThan(0)
  })
  it("note une tendance baissière à la vente", () => {
    const s = techSummary(bars(Array.from({ length: 260 }, (_, i) => 200 - i * 0.5)))!
    expect(s.trend).toBe("Baissière")
    expect(s.score).toBeLessThan(0)
  })
  it("corrélation, performance et taille de position", () => {
    const a = Array.from({ length: 50 }, (_, i) => 100 + Math.sin(i))
    expect(correlation(a, a)).toBeCloseTo(1, 10)
    expect(perf([100, 110], 1)).toBeCloseTo(10, 10)
    expect(positionSize(100, 50, 48)).toBe(50)
  })
})

describe("symboles", () => {
  it("reconnaît forex, indices, alias et actions", () => {
    expect(resolveSymbol("eur/usd")!.yahoo).toBe("EURUSD=X")
    expect(resolveSymbol("NAS100")!.yahoo).toBe("NQ=F")
    expect(resolveSymbol("gold")!.symbol).toBe("XAUUSD")
    expect(resolveSymbol("BRK.B")!.yahoo).toBe("BRK-B")
    expect(resolveSymbol("AAPL")!.cls).toBe("action")
    expect(resolveSymbol("<script>")).toBeNull()
  })
})
