import { describe, expect, it } from "vitest"
import { isComplete, lotSize, matchPreps, normMarket, prepStats, prepWarnings, type Prep } from "@/lib/terminal/prep-calc"

const all = { bias: true, fvg: true, crt: true, cisd: true, room: true }
const prep = (at: number, checks: Prep["checks"] = all, market: Prep["market"] = "NAS100", dir: 1 | -1 = -1): Prep => ({ id: String(at), at, market, dir, checks, stopDist: 40, riskUsd: 50, lots: 1.25, warnings: [] })

describe("préparation d'un trade", () => {
  it("noms des courtiers ramenés au marché", () => {
    expect(normMarket("US100")).toBe("NAS100")
    expect(normMarket("USTEC.r")).toBe("NAS100")
    expect(normMarket("SPX500")).toBe("US500")
    expect(normMarket("GOLD")).toBe("XAUUSD")
    expect(normMarket("EURUSD.x")).toBe("EURUSD")
    expect(normMarket("USDJPY")).toBeNull()
  })
  it("taille : 50 $ de risque, stop de 40 points à 1 $ le point → 1,25 lot ; forex 20 pips → 0,25 lot", () => {
    expect(lotSize(50, 40, 1)).toBe(1.25)
    expect(lotSize(50, 0.002, 100_000)).toBe(0.25)
    expect(lotSize(50, 0, 1)).toBeNull()
  })
  it("avertissements : critère manquant, annonce proche, perte du jour, 2 pertes", () => {
    const w = prepWarnings({ checks: { ...all, room: false }, minutesToEvent: 8, riskUsd: 120, dailyRoom: 100, marginToFloor: 500, lossesToday: 2, tradesToday: 1, maxTradesPerDay: 5, lots: 1 })
    expect(w.join(" | ")).toMatch(/Place pour 2R/)
    expect(w.join(" | ")).toMatch(/Annonce forte dans 8 min/)
    expect(w.join(" | ")).toMatch(/perte permise aujourd'hui/)
    expect(w.join(" | ")).toMatch(/2 pertes/)
    expect(prepWarnings({ checks: all, minutesToEvent: 40, riskUsd: 50, dailyRoom: null, marginToFloor: 500, lossesToday: 0, tradesToday: 0, maxTradesPerDay: 5, lots: 1 })).toEqual([])
  })
  it("checklist reliée au trade (même marché, même sens, dans les 45 min) et R par catégorie", () => {
    const t0 = Date.UTC(2026, 11, 15, 14, 0)
    const preps = [prep(t0), prep(t0 + 3_600_000, { ...all, cisd: false })]
    const trades = [
      { id: "a", symbol: "US100", side: "short", openTime: new Date(t0 + 4 * 60_000), r: 2 },
      { id: "b", symbol: "US100", side: "long", openTime: new Date(t0 + 3_600_000 + 60_000), r: 1 },
      { id: "c", symbol: "US100", side: "short", openTime: new Date(t0 + 3_600_000 + 10 * 60_000), r: -1 },
    ]
    const m = matchPreps(preps, trades)
    expect(m.map((x) => x.trade?.id)).toEqual(["a", "c"])
    expect(isComplete(preps[0])).toBe(true)
    const s = prepStats(m)
    expect(s.complete).toMatchObject({ n: 1, total: 2 })
    expect(s.incomplete).toMatchObject({ n: 1, total: -1 })
  })
})

describe("avertissement contre le fond", () => {
  it("ajoute un avertissement quand le trade va contre le fond", async () => {
    const { prepWarnings } = await import("@/lib/terminal/prep-calc")
    const base = { checks: { bias: true, fvg: true, crt: true, cisd: true, room: true }, minutesToEvent: null, riskUsd: 50, dailyRoom: null, marginToFloor: 500, lossesToday: 0, tradesToday: 0, maxTradesPerDay: 5, lots: 1 }
    expect(prepWarnings(base)).toEqual([])
    expect(prepWarnings({ ...base, againstFund: "baissier fort" })[0]).toContain("contre le fond (baissier fort)")
  })
})

describe("contexte au moment du trade", () => {
  it("séance à l'heure de New York et regroupement par contexte", async () => {
    const { sessionOf, ctxStats } = await import("@/lib/terminal/prep-calc")
    expect(sessionOf(Date.UTC(2026, 11, 15, 8, 30))).toBe("Londres") // 3 h 30 New York
    expect(sessionOf(Date.UTC(2026, 11, 15, 14, 30))).toBe("New York") // 9 h 30
    expect(sessionOf(Date.UTC(2026, 11, 15, 2, 0))).toBe("Asie") // 21 h
    const mk = (fund: "avec" | "contre", r: number) => ({ prep: { id: "x", at: 0, market: "NAS100" as const, dir: -1 as const, checks: {}, stopDist: 1, riskUsd: 50, lots: 1, warnings: [], ctx: { fund, vol: "normal" as const, linked: false, session: "New York" as const, eventSoon: false } }, trade: { id: "t", symbol: "US100", side: "sell", openTime: new Date(), r, net: r * 50 } })
    const s = ctxStats([mk("avec", 2), mk("avec", -1), mk("contre", -1)])
    const fond = s.find((d) => d.dim === "Fond")!
    expect(fond.rows[0]).toMatchObject({ key: "avec le fond", n: 2, avgR: 0.5, wins: 1 })
    expect(fond.rows[1]).toMatchObject({ key: "contre le fond", n: 1, avgR: -1 })
  })
})

describe("verdict du backtest dans la checklist", () => {
  it("avertit sur GBPUSD, pas sur NAS100", async () => {
    const { prepWarnings } = await import("@/lib/terminal/prep-calc")
    const base = { checks: { bias: true, fvg: true, crt: true, cisd: true, rr: true } as never, minutesToEvent: null, riskUsd: 50, dailyRoom: null, marginToFloor: null, lossesToday: 0, tradesToday: 0, maxTradesPerDay: 9, lots: 1 }
    expect(prepWarnings({ ...base, market: "GBPUSD" }).some((w) => w.startsWith("Backtest 2019-2026 perdant"))).toBe(true)
    expect(prepWarnings({ ...base, market: "NAS100" }).some((w) => w.startsWith("Backtest"))).toBe(false)
  })
})
