import { describe, expect, it } from "vitest"
import { correlation, equityStats, monthsBetween, stageLights, tradeStats } from "@/lib/terminal/investor-calc"
import { riskCheck } from "@/lib/terminal/exec-calc"

const day = (i: number) => new Date(Date.UTC(2027, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)

describe("fiche investisseur : ratios du compte", () => {
  it("rendement, pire baisse, mois et Sharpe à partir des relevés quotidiens", () => {
    const eq = [1000, 1010, 1020, 990, 1000, 1050]
    const s = equityStats(eq.map((v, i) => ({ date: day(i), equity: v })))
    expect(s.total).toBeCloseTo(0.05, 9)
    expect(s.maxDD).toBeCloseTo(1 - 990 / 1020, 9)
    expect(s.months).toHaveLength(1); expect(s.months[0].month).toBe("2027-01"); expect(s.months[0].r).toBeCloseTo(0.05, 9)
    expect(s.sharpe).toBeNull()                       // moins de 20 jours
    expect(equityStats([{ date: day(0), equity: 1000 }]).total).toBeNull()
  })
  it("mois découpés sur la dernière valeur de chaque mois", () => {
    const pts = Array.from({ length: 70 }, (_, i) => ({ date: day(i), equity: 1000 + i }))
    const s = equityStats(pts)
    expect(s.months.map((m) => m.month)).toEqual(["2027-01", "2027-02", "2027-03"])
    expect(s.months[1].r).toBeCloseTo(1058 / 1030 - 1, 9)
    expect(s.monthsPositive).toBe(1)
    expect(s.sharpe).not.toBeNull()
  })
  it("statistiques des trades et corrélation", () => {
    const t = tradeStats([{ liveR: 1 }, { liveR: -0.5 }, { liveR: null }, { liveR: 0.5 }])
    expect(t.n).toBe(3); expect(t.hit).toBeCloseTo(2 / 3); expect(t.exp).toBeCloseTo(1 / 3); expect(t.profitFactor).toBeCloseTo(3)
    const a = Array.from({ length: 80 }, (_, i) => ({ date: day(i), r: Math.sin(i) }))
    expect(correlation(a, a).corr).toBeCloseTo(1)
    expect(correlation(a, a.map((x) => ({ ...x, r: -x.r }))).corr).toBeCloseTo(-1)
    expect(correlation(a.slice(0, 10), a).corr).toBeNull()
    expect(monthsBetween("2027-01-01", "2027-04-02")).toBeCloseTo(3, 0)
  })
})

describe("feux d'étape du plan", () => {
  const base = { monthsLive: 1, trades: 10, exp: 0.1, gap: 0, compared: 5, sharpe: null, maxDD: 0.02, calmar: null, monthsPositive: null, monthsCount: 1, cryptoCorr: null }
  it("en attente tant qu'il n'y a pas assez de données", () => {
    const l = stageLights(base)
    expect(l.stage1.find((x) => x.id === "esperance")!.state).toBe("attente")
    expect(l.verdict.state).toBe("attente")
  })
  it("tout au vert après 3 mois, 60 trades, espérance et écart dans les clous", () => {
    const l = stageLights({ ...base, monthsLive: 3.2, trades: 75, exp: 0.06, gap: -0.02, compared: 70, maxDD: 0.08 })
    expect(l.stage1.every((x) => x.state === "vert")).toBe(true)
    expect(l.verdict.state).toBe("vert")
  })
  it("rouge si l'espérance réelle est négative après 30 trades, ou si l'écart au modèle dépasse 0,1 R", () => {
    expect(stageLights({ ...base, trades: 40, exp: -0.02 }).verdict.state).toBe("rouge")
    expect(stageLights({ ...base, trades: 40, compared: 40, gap: -0.15 }).stage1.find((x) => x.id === "ecart")!.state).toBe("rouge")
  })
  it("étape 2 : seuils investisseur (Sharpe > 1, baisse < 15 %, Calmar > 0,7, mois positifs > 60 %, corrélation < 0,3)", () => {
    const l = stageLights({ ...base, sharpe: 1.2, maxDD: 0.1, calmar: 0.9, monthsPositive: 0.7, monthsCount: 8, cryptoCorr: 0.1 })
    expect(l.stage2.every((x) => x.state === "vert")).toBe(true)
  })
})

describe("plafonds de risque du portefeuille", () => {
  it("10 % au total, dont 7 % sur les actions américaines", () => {
    const open = Array.from({ length: 6 }, () => ({ riskPct: 1, us: true }))
    expect(riskCheck(open, { riskPct: 1, us: true }).ok).toBe(true)            // 7 % US
    const seven = [...open, { riskPct: 1, us: true }]
    expect(riskCheck(seven, { riskPct: 1, us: true }).ok).toBe(false)          // 8 % US refusé
    expect(riskCheck(seven, { riskPct: 1, us: false }).ok).toBe(true)          // or ou Brent accepté
    const ten = [...seven, { riskPct: 1, us: false }, { riskPct: 1, us: false }, { riskPct: 1, us: false }]
    const r = riskCheck(ten, { riskPct: 1, us: false })
    expect(r.ok).toBe(false); expect(r.reason).toContain("risque total")
    expect(riskCheck([...open, { riskPct: 0.9, us: true }], { riskPct: 0.1, us: true }).ok).toBe(true)  // 7,0 % pile
  })
})
