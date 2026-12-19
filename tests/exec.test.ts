import { describe, expect, it } from "vitest"
import { cfdStopDistance, clampStopLevel, feeBreakdown, inWindow, minStopDistance, planExecution, positionSize, retryCandidates, ruleDistance, slippageR, tradeKey, type Deal, type RobotPos } from "@/lib/terminal/exec-calc"
import { sessionEnd } from "@/lib/terminal/bot-calc"

const pos = (market: string, entryDate: string, kind = "rsi2", dir: 1 | -1 = 1): RobotPos => ({ key: tradeKey({ market, label: "R", entryDate }), market, label: "R", kind, dir, entryDate, entry: 100, stop: 98 })
const deal = (r: RobotPos, dealId: string): Deal => ({ key: r.key, dealId, epic: "X", dir: r.dir, size: 1, fill: 100, stopDist: 2, entryModel: 100, openedAt: "", kind: r.kind })

describe("plan d'exécution", () => {
  it("ouvre seulement les entrées du soir traité, une seule fois", () => {
    const today = pos("EURUSD", "2026-12-14"), old = pos("GBPUSD", "2026-12-10")
    const p = planExecution("2026-12-14", [today, old], [], [], new Set())
    expect(p.open.map((x) => x.market)).toEqual(["EURUSD"])
    expect(p.missed.map((x) => x.market)).toEqual(["GBPUSD"]) // pas d'entrée en retard
    const again = planExecution("2026-12-14", [today], [deal(today, "D1")], [{ dealId: "D1", epic: "X", dir: 1, size: 1, level: 100 }], new Set([today.key]))
    expect(again.open).toHaveLength(0)
  })
  it("ferme ce que le robot quitte, constate les stops touchés chez le courtier, ne touche pas aux positions manuelles", () => {
    const a = pos("EURUSD", "2026-12-10"), b = pos("XAUUSD", "2026-12-11")
    const deals = [deal(a, "DA"), deal(b, "DB")]
    const held = [{ dealId: "DA", epic: "X", dir: 1 as const, size: 1, level: 100 }, { dealId: "MANUEL", epic: "Y", dir: 1 as const, size: 1, level: 5 }]
    const p = planExecution("2026-12-14", [b], deals, held, new Set([a.key, b.key]))
    expect(p.close.map((c) => c.deal.dealId)).toEqual(["DA"])
    expect(p.gone).toEqual([{ deal: deals[1], robotStillOpen: true }])
    expect(JSON.stringify(p)).not.toContain("MANUEL")
  })
  it("ajuste le stop suiveur des positions de tendance tenues", () => {
    const t = pos("NSXUSD", "2026-12-01", "trend")
    const p = planExecution("2026-12-14", [t], [deal(t, "DT")], [{ dealId: "DT", epic: "US100", dir: 1, size: 1, level: 20000 }], new Set([t.key]))
    expect(p.trail).toHaveLength(1)
  })
})

describe("taille et prix", () => {
  it("risque 0,25 % du solde au stop, arrondi au pas de la taille minimale", () => {
    // 10 000 € × 0,25 % = 25 € ; stop à 0,0050 sur EURUSD, 1 $ = 0,92 € : 25 / (0,005 × 0,92) = 5 434,78 → 5 434 unités (pas 1)
    const s = positionSize({ balance: 10000, riskPct: 0.25, stopDist: 0.005, fx: 0.92, minSize: 1 })!
    expect(s.size).toBe(5434)
    expect(s.riskAcct).toBeCloseTo(5434 * 0.005 * 0.92, 6)
    expect(positionSize({ balance: 10000, riskPct: 0.25, stopDist: 40, fx: 1, minSize: 0.1 })!.size).toBe(0.6)
    expect(positionSize({ balance: 1000, riskPct: 0.25, stopDist: 500, fx: 1, minSize: 1 })!.tooSmall).toBe(true)
    // forex chez Capital.com : paliers de 100 unités (GBPJPY demandé à 109 → 100, jamais arrondi vers le haut)
    expect(positionSize({ balance: 1000, riskPct: 0.25, stopDist: 3.94, fx: 0.0058, minSize: 100 })!.size).toBe(100)
    expect(positionSize({ balance: 1000, riskPct: 0.25, stopDist: 0.52, fx: 1, minSize: 0.01, step: 0.5 })!.size).toBe(4.5)
  })
  it("transpose le stop au prix du CFD et mesure l'écart en R", () => {
    expect(cfdStopDistance(21000, 20900, 21000, 21210)).toBeCloseTo(101, 6)
    expect(slippageR(1, 1.1002, 1.1, 0.002)).toBeCloseTo(0.1, 6)
    expect(slippageR(-1, 1.0998, 1.1, 0.002)).toBeCloseTo(0.1, 6)
  })
})

describe("fenêtre d'exécution", () => {
  it("après la clôture de New York, ou le dimanche soir pour un vendredi", () => {
    const mon = sessionEnd("2026-12-14") // lundi 17 h à New York
    expect(inWindow(mon, "2026-12-14", mon + 30 * 60_000).ok).toBe(false)
    expect(inWindow(mon, "2026-12-14", mon + 60 * 60_000).ok).toBe(true)
    expect(inWindow(mon, "2026-12-14", mon + 9 * 3_600_000).ok).toBe(false)
    const fri = sessionEnd("2026-12-11")
    expect(inWindow(fri, "2026-12-11", fri + 60 * 60_000).ok).toBe(false) // marchés fermés le week-end
    expect(inWindow(fri, "2026-12-11", fri + 50 * 3_600_000).ok).toBe(true) // dimanche 19 h à New York
  })
})

describe("stop garanti (obligatoire en France)", () => {
  it("lit la distance minimale en points ou en pourcentage du prix", () => {
    expect(ruleDistance({ value: 5, unit: "POINTS" }, 20000)).toBe(5)
    expect(ruleDistance({ value: 0.5, unit: "PERCENTAGE" }, 20000)).toBeCloseTo(100, 9)
    expect(ruleDistance(undefined, 20000)).toBe(0)
    const rules = { minStopOrProfitDistance: { value: 2, unit: "POINTS" }, minGuaranteedStopDistance: { value: 0.5, unit: "PERCENTAGE" } }
    expect(minStopDistance(rules, 20000, true)).toBeCloseTo(100, 9)
    expect(minStopDistance(rules, 20000, false)).toBe(2)
  })
  it("ramène le stop suiveur à la distance minimale du prix", () => {
    expect(clampStopLevel(1, 19990, 20000, 100)).toBe(19900)
    expect(clampStopLevel(1, 19800, 20000, 100)).toBe(19800)
    expect(clampStopLevel(-1, 20010, 20000, 100)).toBe(20100)
  })
  it("rattrape seulement les ouvertures refusées que le robot tient encore, sans doublon", () => {
    const a = pos("GBPJPY", "2026-12-14", "tuesday"), b = pos("JPXJPY", "2026-12-14", "tuesday"), c = pos("EURUSD", "2026-12-14")
    const failed = new Set([a.key, b.key, pos("XAUUSD", "2026-12-14").key])
    expect(retryCandidates([a, b, c], [], failed).map((r) => r.market)).toEqual(["GBPJPY", "JPXJPY"])
    expect(retryCandidates([a, b, c], [deal(a, "D1")], failed).map((r) => r.market)).toEqual(["JPXJPY"])
  })
})

describe("frais réels du compte", () => {
  it("sépare stop garanti, financement de nuit et résultats", () => {
    const f = feeBreakdown([
      { transactionType: "TRADE", size: "-2.30" }, { transactionType: "SWAP", size: "-0.04" },
      { transactionType: "GUARANTEED_STOP_LOSS_FEE", size: "-0.12" }, { transactionType: "DEPOSIT", size: "1000" },
    ])
    expect(f.gsl).toBeCloseTo(-0.12, 9)
    expect(f.swap).toBeCloseTo(-0.04, 9)
    expect(f.trades).toBeCloseTo(-2.3, 9)
    expect(f.other).toBe(1000)
  })
})

import { decisionFor, drawdownR, HALT_R } from "@/lib/terminal/exec-calc"

describe("arrêt automatique et seuils de décision", () => {
  it("mesure la baisse en R à partir du plus haut", () => {
    expect(drawdownR(10000, 10000, 0.25)).toBe(0)
    expect(drawdownR(10000, 9375, 0.25)).toBeCloseTo(25)
    expect(drawdownR(10000, 10500, 0.25)).toBe(0)
    expect(drawdownR(0, 100, 0.25)).toBe(0)
    expect(drawdownR(10000, 9375, 0.25) >= HALT_R).toBe(true)
  })
  it("donne le verdict selon le nombre de trades", () => {
    expect(decisionFor(40, 0.2).verdict).toBe("attendre")
    expect(decisionFor(100, -0.1).verdict).toBe("arrêter")
    expect(decisionFor(120, 0.05).verdict).toBe("continuer")
    expect(decisionFor(150, 0.2).verdict).toBe("réel possible")
    expect(decisionFor(310, 0.09)).toMatchObject({ n: 300, verdict: "réel possible" })
    expect(decisionFor(250, 0.09)).toMatchObject({ n: 200, verdict: "continuer" })
  })
})

describe("forex suivi sans argent (décision du 19/12/2026)", () => {
  it("les 7 marchés forex ne reçoivent plus d'ordre, les autres oui", async () => {
    const { isPaperOnly, PAPER_ONLY_MARKETS } = await import("@/lib/terminal/exec-calc")
    expect([...PAPER_ONLY_MARKETS].sort()).toEqual(["CHFJPY", "EURGBP", "EURJPY", "EURUSD", "GBPJPY", "GBPUSD", "USDJPY"])
    for (const m of ["NSXUSD", "SPXUSD", "XAUUSD", "XAGUSD", "BCOUSD", "UKXGBP", "JPXJPY"]) expect(isPaperOnly(m)).toBe(false)
    expect(isPaperOnly("GBPJPY")).toBe(true)
  })
  it("une position forex déjà ouverte reste gérée jusqu'à la sortie du modèle (pas de fermeture forcée)", async () => {
    const { planExecution } = await import("@/lib/terminal/exec-calc")
    const r = { key: "GBPJPY|IBS|2026-12-14", market: "GBPJPY", label: "IBS", kind: "ibs", dir: 1 as const, entryDate: "2026-12-14", entry: 200, stop: 198 }
    const d = { key: r.key, dealId: "D1", epic: "GBPJPY", dir: 1 as const, size: 100, fill: 200, stopDist: 2, entryModel: 200, openedAt: "2026-12-14T22:00:00Z", kind: "ibs" }
    const held = [{ dealId: "D1", epic: "GBPJPY", dir: 1 as const, size: 100, level: 200 }]
    expect(planExecution("2026-12-18", [r], [d], held, new Set([r.key])).close).toHaveLength(0)
    expect(planExecution("2026-12-18", [], [d], held, new Set([r.key])).close).toHaveLength(1)
  })
})
