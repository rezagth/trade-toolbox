import { describe, expect, it } from "vitest"
import {
  align, asOf, changeSince, mergeObs, moneyPremium, nyToUtc, pairCotIndex, parseBoeCsv, parseMofCsv, parseValet, ratePricing, releaseKey, releaseReaction,
  spreadSeries, spreadVsPrice, tradesVsSpread, type HourBar,
} from "@/lib/terminal/fxfund-calc"
import { usDst } from "@/lib/terminal/atlas"

describe("lecture des sources de taux", () => {
  it("lit le CSV de la Banque d'Angleterre", () => {
    const o = parseBoeCsv("DATE,IUDSNZC\n02 Nov 2026,4.8059\n03 Nov 2026,4.8493\nbad,line\n")
    expect(o).toEqual([{ date: "2026-11-02", value: 4.8059 }, { date: "2026-11-03", value: 4.8493 }])
  })
  it("lit le CSV du Trésor japonais et la bonne échéance", () => {
    const csv = "Interest Rate,,\nDate,1Y,2Y,3Y\n2026/12/1,1.678,1.81,1.871\n2026/12/2,1.701,-,1.917\n"
    expect(parseMofCsv(csv)).toEqual([{ date: "2026-12-01", value: 1.81 }])
    expect(parseMofCsv(csv, "3Y").map((o) => o.value)).toEqual([1.871, 1.917])
  })
  it("lit l'API Valet de la Banque du Canada", () => {
    const j = { observations: [{ d: "2026-12-04", "BD.CDN.2YR.DQ.YLD": { v: "2.61" } }, { d: "2026-12-03", "BD.CDN.2YR.DQ.YLD": { v: "2.65" } }] }
    expect(parseValet(j, "BD.CDN.2YR.DQ.YLD")).toEqual([{ date: "2026-12-03", value: 2.65 }, { date: "2026-12-04", value: 2.61 }])
  })
  it("fusionne historique et mois en cours sans doublon", () => {
    const m = mergeObs([{ date: "2026-11-30", value: 1 }, { date: "2026-12-01", value: 2 }], [{ date: "2026-12-01", value: 3 }, { date: "2026-12-02", value: 4 }])
    expect(m.map((o) => o.value)).toEqual([1, 3, 4])
  })
  it("retrouve la dernière valeur connue à une date", () => {
    const o = [{ date: "2026-01-01", value: 1 }, { date: "2026-02-01", value: 2 }]
    expect(asOf(o, "2026-01-15")?.value).toBe(1)
    expect(asOf(o, "2025-12-31")).toBeNull()
  })
})

describe("anticipations de taux", () => {
  it("traduit l'écart au taux directeur en mouvements de 25 pb", () => {
    const p = ratePricing(4, 3.8, 3.5)
    expect(p.near).toBe(-20)
    expect(p.far).toBe(-50)
    expect(p.moves).toBe(-2)
    expect(p.bias).toBe("baisse")
    expect(p.prob).toBeCloseTo(0.8)
    expect(p.label).toContain("2,0 baisses")
  })
  it("ignore le bruit sous 8 pb", () => {
    expect(ratePricing(2, 2.05, 2.04).bias).toBe("statu quo")
  })
  it("retire la prime habituelle du taux à 3 mois", () => {
    expect(ratePricing(1.25, 1.85, null, 0.27).near).toBe(33)
  })
  it("mesure la prime sur les mois sans mouvement ensuite", () => {
    const policy = [{ date: "2025-01-01", value: 1 }, { date: "2026-06-01", value: 1.25 }, { date: "2026-12-01", value: 1.25 }]
    const m3 = ["2025-02", "2025-03", "2025-04", "2025-05", "2025-06", "2025-07"].map((m) => ({ date: `${m}-15`, value: 1.3 }))
    expect(moneyPremium(m3, policy)).toBeCloseTo(0.3)
    expect(moneyPremium(m3.slice(0, 2), policy)).toBe(0)
  })
})

describe("écart de taux contre prix", () => {
  const days = Array.from({ length: 300 }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10))
  it("calcule l'écart base − cotation sur la série la plus dense", () => {
    const base = [{ date: "2026-01-01", value: 3 }, { date: "2026-01-02", value: 3.1 }]
    const quote = [{ date: "2025-12-15", value: 2 }]
    expect(spreadSeries(base, quote).map((o) => +o.value.toFixed(2))).toEqual([1, 1.1])
    expect(spreadSeries(quote, base)).toHaveLength(2)
  })
  it("aligne en écartant une valeur trop ancienne", () => {
    expect(align([{ date: "2026-03-01", value: 1 }], [{ date: "2026-01-01", value: 2 }], 30)).toHaveLength(0)
  })
  it("retrouve un prix qui suit l'écart, puis un décrochage", () => {
    const spread = days.map((d, i) => ({ date: d, value: Math.sin(i / 15) }))
    const price = days.map((d, i) => ({ date: d, value: 1.1 + 0.05 * Math.sin(i / 15) + (i === days.length - 1 ? 0.06 : 0) }))
    const r = spreadVsPrice(spread, price)!
    expect(r.beta).toBeGreaterThan(0.03)
    expect(r.corrLevels!).toBeGreaterThan(0.8)
    expect(r.z!).toBeGreaterThan(1.5)
  })
  it("mesure une variation sur une période", () => {
    expect(changeSince([{ date: "2026-01-01", value: 1 }, { date: "2026-04-15", value: 1.4 }], 91)).toBeCloseTo(0.4)
  })
})

describe("réaction aux annonces", () => {
  it("convertit 8 h 30 à New York en UTC selon l'heure d'été", () => {
    expect(new Date(nyToUtc("2026-07-02", 8, 30, usDst)).toISOString()).toBe("2026-07-02T12:30:00.000Z")
    expect(new Date(nyToUtc("2026-01-09", 8, 30, usDst)).toISOString()).toBe("2026-01-09T13:30:00.000Z")
  })
  it("mesure le mouvement autour des publications face à une heure normale", () => {
    const t0 = Date.UTC(2026, 0, 5) / 1000
    const bars: HourBar[] = Array.from({ length: 200 }, (_, i) => ({ t: t0 + i * 3600, o: 1, h: 1.0005, l: 0.9995, c: 1.0001 }))
    bars[100] = { t: t0 + 100 * 3600, o: 1, h: 1.004, l: 0.999, c: 1.003 }
    bars[101] = { t: t0 + 101 * 3600, o: 1.003, h: 1.006, l: 1.002, c: 1.005 }
    const r = releaseReaction(bars, [(t0 + 100 * 3600 + 1800) * 1000])!
    expect(r.n).toBe(1)
    expect(r.medAbsPct).toBeCloseTo(0.5, 1)
    expect(r.ratio!).toBeGreaterThan(10)
    expect(r.upShare).toBe(1)
  })
  it("relie les annonces du calendrier aux publications suivies", () => {
    expect(releaseKey("Core CPI m/m", "USD")).toBe("cpi")
    expect(releaseKey("Non-Farm Employment Change", "USD")).toBe("nfp")
    expect(releaseKey("Unemployment Claims", "USD")).toBe("claims")
    expect(releaseKey("Federal Funds Rate", "USD")).toBe("fomc")
    expect(releaseKey("CPI y/y", "EUR")).toBe("eucpi")
    expect(releaseKey("CPI y/y", "JPY")).toBeNull()
  })
})

describe("journal et positionnement", () => {
  it("classe les trades selon l'évolution de l'écart de taux", () => {
    const spreads = { EURUSD: [{ date: "2026-01-01", value: -2 }, { date: "2026-04-01", value: -1.5 }] }
    const r = tradesVsSpread([
      { symbol: "EURUSD", side: "buy", openTime: "2026-04-02T10:00:00Z", profit: 50 },
      { symbol: "EURUSD", side: "sell", openTime: "2026-04-02T10:00:00Z", profit: -20 },
      { symbol: "GBPUSD", side: "buy", openTime: "2026-04-02T10:00:00Z", profit: 10 },
    ], spreads)
    expect(r.aligned).toMatchObject({ n: 1, winRate: 1, total: 50 })
    expect(r.against).toMatchObject({ n: 1, winRate: 0, total: -20 })
  })
  it("calcule l'indice COT d'une paire à partir des devises", () => {
    expect(pairCotIndex({ EUR: 80, USD: 40 }, "EUR", "USD")).toBe(70)
    expect(pairCotIndex({ JPY: 90 }, "USD", "JPY")).toBe(10)
    expect(pairCotIndex({}, "EUR", "USD")).toBeNull()
  })
})
