import { describe, expect, it } from "vitest"
import { definitionFor } from "@/components/terminal/glossary"
import { adfStat, align, factorScores, pairAnalysis, priceFactors, relativeStrength, swingStructure, timeframeState, toMonthly } from "@/lib/terminal/pro-calc"
import { analyzeChain, bsGamma, gammaExposure, ivRank, maxPain, parseCboe, parseOcc, realizedVol } from "@/lib/terminal/options-calc"
import { countryStats, excelMonth, newsHeat, parseCountryGpr } from "@/lib/terminal/geo2-calc"
import { resolvePending } from "@/lib/terminal/macro-adv-calc"
import type { Bar } from "@/lib/terminal/indicators"

const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

describe("glossaire", () => {
  it("trouve les définitions, mot entier pour les mots courts", () => {
    expect(definitionFor("Exposant de Hurst")).toMatch(/marche au hasard/)
    expect(definitionFor("Rang 1 an")).toMatch(/historique/)
    expect(definitionFor("Orange")).toBeNull()
    expect(definitionFor("RSI 14")).toMatch(/70/)
    expect(definitionFor("Skew 25 delta (≈ 30 j)")).toMatch(/puts/)
  })
})

describe("options", () => {
  it("lit un code OCC", () => {
    expect(parseOcc("SPY261218C00500000")).toEqual({ root: "SPY", exp: "2026-12-18", type: "C", strike: 500 })
    expect(parseOcc("SPXW270115P05000000")?.strike).toBe(5000)
    expect(parseOcc("_SPX270115P05000000")?.type).toBe("P")
  })
  const now = Date.parse("2026-12-20T15:00:00Z")
  const chainJson = () => {
    const opts: Record<string, unknown>[] = []
    for (const exp of ["270115", "270219", "270319"]) for (let k = 80; k <= 120; k += 5) for (const t of ["C", "P"]) {
      const m = k / 100, iv = 0.2 + (t === "P" ? (1 - m) * 0.3 : 0) + (exp === "270115" ? 0.02 : 0)
      const delta = t === "C" ? Math.max(0.02, Math.min(0.98, 1.5 - m * 1.25)) : -Math.max(0.02, Math.min(0.98, m * 1.25 - 0.5))
      opts.push({ option: `XYZ${exp}${t}${String(k * 1000).padStart(8, "0")}`, iv: iv * 100, open_interest: 1000, volume: t === "P" ? 300 : 200, delta, gamma: 0.02, bid: 2, ask: 2.2 })
    }
    return { timestamp: "2026-12-20 15:00:00", data: { current_price: 100, iv30: 21, options: opts } }
  }
  it("lit une chaîne CBOE et ramène les volatilités en décimal", () => {
    const ch = parseCboe(chainJson(), "XYZ")!
    expect(ch.spot).toBe(100)
    expect(ch.iv30).toBeCloseTo(0.21)
    expect(ch.options[0].iv).toBeLessThan(1)
  })
  it("analyse : structure par terme, skew positif, put/call, max pain", () => {
    const a = analyzeChain(parseCboe(chainJson(), "XYZ")!, now)
    expect(a.term.length).toBe(3)
    expect(a.ref!.skew25!).toBeGreaterThan(0)
    expect(a.putCallVol).toBeCloseTo(1.5)
    expect(a.maxPain?.strike).toBe(100)
    expect(a.next!.movePct).toBeCloseTo(0.042, 2)
  })
  it("gamma : positif à la monnaie, nul loin", () => {
    expect(bsGamma(100, 100, 0.2, 0.1)).toBeGreaterThan(bsGamma(100, 150, 0.2, 0.1))
    const g = gammaExposure([{ exp: "2027-01-15", type: "C", strike: 100, iv: 0.2, oi: 100, vol: 0, delta: 0.5, gamma: null, bid: 1, ask: 1 }], 100, now)
    expect(g.total).toBeGreaterThan(0)
    expect(maxPain([], "2027-01-15")).toBeNull()
  })
  it("rang de volatilité et volatilité réalisée", () => {
    expect(ivRank([0.1, 0.2, 0.3, 0.4, 0.5, 0.1, 0.2, 0.3, 0.4, 0.5], 0.5).rank).toBe(100)
    const r = rnd(3), c = [100]; for (let i = 0; i < 300; i++) c.push(c.at(-1)! * Math.exp((r() - 0.5) * 0.02))
    expect(realizedVol(c, 20)).toBeGreaterThan(0.05)
  })
})

describe("quant : paires et facteurs", () => {
  const series = (n: number, seed: number) => { const r = rnd(seed), out = [100]; for (let i = 1; i < n; i++) out.push(out[i - 1] * Math.exp((r() - 0.5) * 0.02)); return out }
  it("une paire cointégrée est détectée, deux marches indépendantes non", () => {
    const b = series(600, 5), r = rnd(9)
    let e = 0
    const a = b.map((x) => { e = 0.8 * e + (r() - 0.5) * 0.02; return x * 1.5 * Math.exp(e) })
    const rows = a.map((x, i) => ({ d: `d${i}`, a: x, b: b[i] }))
    const p = pairAnalysis(rows)!
    expect(p.cointegrated).toBe(true)
    expect(p.halfLife!).toBeLessThan(10)
    const q = pairAnalysis(series(600, 11).map((x, i) => ({ d: `d${i}`, a: x, b: series(600, 77)[i] })))!
    expect(q.adf!).toBeGreaterThan(-3.9)
    expect(adfStat([1, 2])).toBeNull()
  })
  it("aligne sur les dates communes", () => {
    expect(align([{ d: "a", c: 1 }, { d: "b", c: 2 }], [{ d: "b", c: 3 }])).toEqual([{ d: "b", a: 2, b: 3 }])
  })
  it("facteurs : momentum et score composite classé", () => {
    const up = Array.from({ length: 300 }, (_, i) => 100 * 1.002 ** i), dn = Array.from({ length: 300 }, (_, i) => 100 * 0.998 ** i)
    expect(priceFactors(up).mom12!).toBeGreaterThan(0)
    expect(priceFactors(dn).trend!).toBeLessThan(0)
    const s = factorScores([{ symbol: "UP", cls: "x", ...priceFactors(up), carry: null, value: null }, { symbol: "DN", cls: "x", ...priceFactors(dn), carry: null, value: null }])
    expect(s[0].symbol).toBe("UP")
  })
  it("force relative", () => {
    const rows = Array.from({ length: 300 }, (_, i) => ({ d: `2025-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, a: 100 * 1.002 ** i, b: 100 }))
    const rs = relativeStrength(rows)!
    expect(rs.ch3m!).toBeGreaterThan(0)
    expect(rs.pct1y).toBe(100)
  })
})

describe("technique multi-unités de temps", () => {
  const bars = (n: number, step: number): Bar[] => Array.from({ length: n }, (_, i) => { const c = 100 + i * step + Math.sin(i / 3) * 2; return { t: 1_700_000_000 + i * 86400, o: c - 0.5, h: c + 1, l: c - 1, c, v: 1 } })
  it("tendance haussière et structure montante", () => {
    const s = timeframeState(bars(250, 0.5))!
    expect(s.trend).toBe("haussière")
    expect(swingStructure(bars(120, 0.5)).dir).toBe(1)
    expect(timeframeState(bars(10, 1))).toBeNull()
  })
  it("regroupe en mois", () => {
    expect(toMonthly(bars(60, 0.1)).length).toBeGreaterThanOrEqual(2)
  })
})

describe("géopolitique", () => {
  it("lit les colonnes pays et les dates Excel", () => {
    expect(excelMonth(45658)).toBe("2025-01")
    expect(excelMonth("2024-03-01")).toBe("2024-03")
    const s = parseCountryGpr([{ month: 45658, GPRC_USA: 1.2, GPRC_FRA: "0.4", GPR: 100 }, { month: 45689, GPRC_USA: 1.5 }])
    expect(Object.keys(s).sort()).toEqual(["FRA", "USA"])
    expect(s.USA.map((x) => x.value)).toEqual([1.2, 1.5])
  })
  it("écart à la normale et rang", () => {
    const s = Array.from({ length: 48 }, (_, i) => ({ month: `20${20 + Math.floor(i / 12)}-${String(1 + (i % 12)).padStart(2, "0")}`, value: i === 47 ? 5 : 1 + (i % 3) * 0.1 }))
    const st = countryStats(s)!
    expect(st.z!).toBeGreaterThan(3)
    expect(st.pct).toBe(100)
  })
  it("intensité de l'actualité", () => {
    const now = Date.parse("2026-12-20T12:00:00Z")
    const d = (h: number) => new Date(now - h * 3_600_000).toISOString()
    const hot = newsHeat([d(1), d(2), d(3), d(4), d(30), d(60), d(100)], now)
    expect(hot.n1).toBe(4)
    expect(hot.level).toBe("En forte hausse")
    expect(newsHeat([], now).level).toBe("Calme")
    // Flux plein sur 2 jours, rythme régulier : couverture abondante mais intensité normale
    const full = Array.from({ length: 100 }, (_, i) => d(i * 0.48))
    const f = newsHeat(full, now)
    expect(f.saturated).toBe(true)
    expect(f.level).toBe("Normale")
  })
})

describe("surprises économiques : réel tiré de l'annonce suivante", () => {
  it("solde la prévision avec le « précédent » de l'annonce suivante", () => {
    const now = Date.parse("2026-12-20T12:00:00Z")
    const day = 86_400_000
    const first = { at: now - 30 * day, currency: "USD", event: "CPI m/m", impact: "high", forecast: "0.3%", previous: "0.2%", actual: null }
    const r1 = resolvePending([], [first], now)
    expect(r1.resolved).toEqual([])
    expect(r1.pending.length).toBe(1)
    const next = { at: now + 2 * day, currency: "USD", event: "CPI m/m", impact: "high", forecast: "0.2%", previous: "0.4%", actual: null }
    const r2 = resolvePending(r1.pending, [next], now)
    expect(r2.resolved).toHaveLength(1)
    expect(r2.resolved[0]).toMatchObject({ actual: 0.4, forecast: 0.3, currency: "USD" })
    expect(r2.pending.map((p) => p.at)).toEqual([next.at])
  })
})

describe("options Yahoo", () => {
  it("volatilité implicite retrouvée à partir du prix (Black-Scholes)", async () => {
    const { bsPrice, impliedVol, bsDelta } = await import("@/lib/terminal/options-calc")
    const p = bsPrice("C", 100, 105, 0.25, 0.22)
    expect(impliedVol("C", p, 100, 105, 0.25)!).toBeCloseTo(0.22, 3)
    expect(impliedVol("P", 0, 100, 95, 0.25)).toBeNull()
    expect(bsDelta("P", 100, 100, 0.25, 0.2)).toBeLessThan(0)
  })
  it("hors séance (bid et ask à 0) : volatilité recalculée depuis le dernier prix, échéances choisies", async () => {
    const { bsPrice, parseYahooOptions, pickExpiries, analyzeChain } = await import("@/lib/terminal/options-calc")
    const now = Date.parse("2026-12-20T15:00:00Z")
    const exps = [7, 35, 95].map((d) => Math.floor((now + d * 86_400_000) / 1000))
    const results = exps.map((e) => {
      const T = (e * 1000 - now) / 86_400_000 / 365
      const mk = (type: "C" | "P") => Array.from({ length: 21 }, (_, i) => 80 + i * 2).map((K) => ({ strike: K, lastPrice: bsPrice(type, 100, K, T, 0.2 + (type === "P" ? (100 - K) * 0.004 : 0)), bid: 0, ask: 0, volume: 10, openInterest: 100, impliedVolatility: 0.00001, lastTradeDate: now / 1000 - 3600 }))
      return { quote: { regularMarketPrice: 100 }, options: [{ expirationDate: e, calls: mk("C"), puts: mk("P") }] }
    })
    const ch = parseYahooOptions(results, "SPY", now)!
    const atm = ch.options.find((o) => o.type === "C" && o.strike === 100 && o.exp === new Date(exps[1] * 1000).toISOString().slice(0, 10))!
    expect(atm.iv!).toBeCloseTo(0.2, 2)
    const a = analyzeChain(ch, now)
    expect(a.term.length).toBe(3)
    expect(a.ref!.skew25!).toBeGreaterThan(0)
    expect(a.next!.move).not.toBeNull()
    const picks = pickExpiries(Array.from({ length: 60 }, (_, i) => Math.floor((now + (i + 1) * 7 * 86_400_000) / 1000)), now)
    expect(picks.length).toBeGreaterThanOrEqual(6)
  })
})
