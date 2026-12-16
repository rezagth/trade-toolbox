import { describe, expect, it } from "vitest"
import { backfillInitialRisk, exposureByCurrency, initialRiskExposure, liveR, liveVsModel, priceCheck, reconcile, type ClosedDeal } from "@/lib/terminal/exec-guard"
import type { Deal, HeldPos } from "@/lib/terminal/exec-calc"

const deal = (o: Partial<Deal> = {}): Deal => ({ key: "GBPJPY|R|2026-12-14", dealId: "d1", epic: "GBPJPY", dir: 1, size: 100, fill: 200, stopDist: 4, entryModel: 200, openedAt: "", kind: "rsi2", ...o })
const held = (o: Partial<HeldPos> = {}): HeldPos => ({ dealId: "d1", epic: "GBPJPY", dir: 1, size: 100, level: 200, stopLevel: 196, ...o })
const keys = new Set(["GBPJPY|R|2026-12-14"]), epics = new Set(["GBPJPY", "J225"])

describe("rapprochement modèle / courtier", () => {
  it("ne signale rien quand tout correspond", () => {
    expect(reconcile([deal()], [held()], keys, epics)).toEqual([])
  })
  it("repère un stop manquant et propose de le reposer", () => {
    const [i] = reconcile([deal()], [held({ stopLevel: null })], keys, epics)
    expect(i).toMatchObject({ level: "error", fix: { dealId: "d1", stopLevel: 196 } })
  })
  it("repère taille, sens, position inconnue et position quittée par le modèle", () => {
    const out = reconcile([deal()], [held({ size: 200, dir: -1 }), held({ dealId: "x", epic: "J225" })], new Set(), epics)
    expect(out.map((i) => i.level).sort()).toEqual(["error", "warn", "warn", "warn"])
    expect(reconcile([], [held({ epic: "AAPL" })], keys, epics)).toEqual([])
  })
})

describe("budget de risque initial", () => {
  it("additionne le risque connu et signale les anciennes positions sans valeur", () => {
    expect(initialRiskExposure([{ riskAcct: 2.5 }, { riskAcct: 1.75 }, {}])).toEqual({ total: 4.25, positions: 3, known: 2, unknown: 1 })
  })
  it("récupère le risque d'une ancienne position dans le journal d'ouverture", () => {
    const d = deal({ openedAt: "2026-12-15T08:45:00.000Z" })
    const events = [{ kind: "open", at: "2026-12-15T08:45:00.200Z", market: "GBPJPY", label: "R", size: 100, riskAcct: 2.5 }]
    expect(backfillInitialRisk([d], events)[0].riskAcct).toBe(2.5)
  })
})

describe("contrôle des prix et résultats réels", () => {
  it("bloque un écart de prix de plus de 5 %", () => {
    expect(priceCheck(100, 103)).toBeNull()
    expect(priceCheck(100, 106)).toMatch(/6\.0 %/)
    expect(priceCheck(undefined, 100)).toMatch(/manquant/)
  })
  it("calcule le résultat réel en R et l'écart avec le modèle", () => {
    expect(liveR(1, 200, 204, 4)).toBe(1)
    expect(liveR(-1, 200, 204, 4)).toBe(-1)
    expect(liveR(1, null, 204, 4)).toBeNull()
    const c = (l: number, m: number): ClosedDeal => ({ key: "", epic: "", dir: 1, size: 1, fill: 1, exit: 1, stopDist: 1, openedAt: "", closedAt: "", reason: "", estimated: false, liveR: l, modelR: m })
    expect(liveVsModel([c(0.5, 0.6), c(-1, -0.9)])).toMatchObject({ n: 2, compared: 2, gap: expect.closeTo(-0.1) })
  })
  it("mesure l'exposition par devise", () => {
    const e = exposureByCurrency([{ market: "GBPJPY", dir: 1 }, { market: "JPXJPY", dir: 1 }, { market: "USDJPY", dir: 1 }])
    expect(e.find((x) => x.ccy === "JPY")).toEqual({ ccy: "JPY", net: -1, gross: 3 })
    expect(e.find((x) => x.ccy === "GBP")?.net).toBe(1)
  })
})
