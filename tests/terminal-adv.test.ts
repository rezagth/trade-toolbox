import { describe, expect, it } from "vitest"
import { combine, cotVote, evaluateThesis, forwardMove, thesisStats, trackStats, type Factor, type Thesis } from "@/lib/terminal/bias-calc"
import { findFvgs, ictLevels, structureBreaks } from "@/lib/terminal/ict"
import { scanBars } from "@/lib/terminal/scan-calc"
import { fedPath, ffNumber, macroRegime, surpriseIndex, zqTicker } from "@/lib/terminal/macro-adv-calc"
import { gprSpikes, parseGprRows, reactionAfter } from "@/lib/terminal/gpr-calc"
import type { Bar } from "@/lib/terminal/indicators"

const DAY = 86_400
const bar = (t: number, o: number, h: number, l: number, c: number): Bar => ({ t, o, h, l, c, v: 0 })

describe("biais multi-facteurs", () => {
  it("pondère les groupes et signale le désaccord macro / technique", () => {
    const f: Factor[] = [
      { group: "macro", label: "a", value: "", vote: 0.8, detail: "" },
      { group: "technique", label: "b", value: "", vote: -0.6, detail: "" },
    ]
    const r = combine(f)
    expect(r.conflict).toBe(true)
    expect(r.score).toBeCloseTo((0.45 * 0.8 + 0.4 * -0.6) / 0.85, 5)
  })
  it("COT : position extrême = vote contrarien", () => {
    expect(cotVote(90).vote).toBeLessThan(0)
    expect(cotVote(10).vote).toBeGreaterThan(0)
  })
})

describe("suivi des thèses", () => {
  const created = "2026-11-02T08:00:00Z"
  const t0 = Date.parse(created) / 1000
  const base: Thesis = { id: "1", symbol: "XAUUSD", side: "long", horizonDays: 5, createdAt: created, entry: 100, invalidation: 95, target: 110, reasons: "", bias: { score: 0.4, label: "Haussier" } }
  it("ignore les bougies antérieures à la création", () => {
    const bars = [{ t: t0 - DAY, h: 120, l: 90, c: 100 }, { t: t0 + DAY, h: 104, l: 99, c: 103 }]
    expect(evaluateThesis(base, bars, Date.parse(created) + 2 * DAY * 1000).status).toBe("ouverte")
  })
  it("invalidation avant objectif le même jour", () => {
    const bars = [{ t: t0 + DAY, h: 111, l: 94, c: 100 }]
    expect(evaluateThesis(base, bars).status).toBe("invalidée")
  })
  it("verdict à l'horizon et statistiques avec le terminal", () => {
    const bars = [{ t: t0 + DAY, h: 104, l: 99, c: 103 }, { t: t0 + 5 * DAY, h: 106, l: 101, c: 105 }]
    const o = evaluateThesis(base, bars, Date.parse(created) + 10 * DAY * 1000)
    expect(o.status).toBe("juste")
    const s = thesisStats([{ t: base, o }])
    expect(s.withTerminal.hit).toBe(1)
    expect(s.againstTerminal.n).toBe(0)
  })
})

describe("niveaux ICT et structure", () => {
  it("plus haut / bas de la veille et range d'Asie (heure de New York)", () => {
    // 3 novembre 2026, 00 h UTC = 19 h à New York le 2 ; bougies horaires du 2 au 4.
    const start = Date.UTC(2026, 10, 2, 5) / 1000
    const bars = Array.from({ length: 60 }, (_, i) => { const p = 100 + Math.sin(i / 3) * 2; return bar(start + i * 3600, p, p + 1, p - 1, p) })
    const lv = ictLevels(bars)
    const keys = lv.map((l) => l.key)
    expect(keys).toEqual(expect.arrayContaining(["PDH", "PDL", "AH", "AL", "MO"]))
    const pdh = lv.find((l) => l.key === "PDH")!.price, pdl = lv.find((l) => l.key === "PDL")!.price
    expect(pdh).toBeGreaterThan(pdl)
  })
  it("FVG haussier non comblé", () => {
    const bars = [bar(1, 10, 11, 9, 10.5), bar(2, 10.5, 13, 10.4, 12.8), bar(3, 12.8, 14, 12, 13.5), bar(4, 13.5, 14.2, 12.5, 14)]
    const g = findFvgs(bars)
    expect(g).toHaveLength(1)
    expect(g[0]).toMatchObject({ side: "haussier", bottom: 11, top: 12 })
  })
  it("cassure de structure en tendance haussière", () => {
    const px = [10, 11, 12, 11, 10.5, 11.5, 13, 14, 13, 12.5, 13.5, 15, 16, 15, 14.5, 15.5, 17, 18]
    const bars = px.map((p, i) => bar(i * 3600, p, p + 0.2, p - 0.2, p))
    const r = structureBreaks(bars, 2)
    expect(r.breaks.some((b) => b.kind === "BOS" && b.dir === "haussier")).toBe(true)
    expect(r.trend).toBe("haussier")
  })
})

describe("scanner technique", () => {
  it("détecte une cassure des plus hauts et un régime de tendance", () => {
    const bars = Array.from({ length: 300 }, (_, i) => { const p = 100 + i * 0.5; return bar(i * DAY, p - 0.2, p + 0.6, p - 0.6, p) })
    bars.push(bar(300 * DAY, 250, 260, 249, 259))
    const r = scanBars(bars)
    expect(r.signals.map((s) => s.key)).toEqual(expect.arrayContaining(["brk20up", "hi52"]))
    expect(r.regime).toBe("Tendance")
  })
})

describe("chemin de la Fed (contrats à terme)", () => {
  it("ticker du contrat", () => expect(zqTicker("2027-01")).toBe("ZQF27.CBT"))
  it("déduit le taux après chaque réunion avec la méthode du CME", () => {
    // Réunion le 17 mars : 4,00 % puis 4,25 % ; moyenne du mois = 4 × 17/31 + 4,25 × 14/31.
    const avg = { "2027-03": (4 * 17 + 4.25 * 14) / 31, "2027-04": 4.25 }
    const s = fedPath(["2027-03-17"], avg, 4)
    expect(s[0].after).toBeCloseTo(4.25, 6)
    expect(s[0].changeBp).toBe(25)
    expect(s[0].probMove).toBeCloseTo(1, 6)
    expect(s[0].dir).toBe("hausse")
  })
  it("réunion en fin de mois : utilise le contrat du mois suivant", () => {
    const s = fedPath(["2027-01-27"], { "2027-01": 4.0, "2027-02": 3.875 }, 4)
    expect(s[0].changeBp).toBe(-12)
    expect(s[0].probMove).toBeCloseTo(0.5, 6)
  })
})

describe("surprises économiques", () => {
  it("lit les chiffres ForexFactory", () => {
    expect(ffNumber("2.5%")).toBe(2.5)
    expect(ffNumber("225K")).toBe(225000)
    expect(ffNumber("-1.2B")).toBe(-1.2e9)
    expect(ffNumber("")).toBeNull()
  })
  it("signe inversé pour le chômage, demi-vie", () => {
    const now = Date.UTC(2026, 11, 10)
    const r = surpriseIndex([
      { id: "1", at: now - DAY * 1000, currency: "USD", event: "Unemployment Rate", impact: "high", actual: 4.4, forecast: 4.2 },
      { id: "2", at: now - DAY * 1000, currency: "EUR", event: "CPI y/y", impact: "high", actual: 2.4, forecast: 2.2 },
    ], now)
    expect(r.USD.index!).toBeLessThan(0)
    expect(r.EUR.index!).toBeGreaterThan(0)
  })
  it("quadrant croissance / inflation", () => {
    expect(macroRegime(0.1, -0.1)?.key).toBe("goldilocks")
    expect(macroRegime(-0.1, 0.2)?.key).toBe("stagflation")
    expect(macroRegime(null, 1)).toBeNull()
  })
})

describe("indice de risque géopolitique", () => {
  it("lit le fichier quotidien, repère les pics et la réaction", () => {
    const raw = Array.from({ length: 800 }, (_, i) => {
      const d = new Date(Date.UTC(2024, 0, 1) + i * DAY * 1000).toISOString().slice(0, 10).replace(/-/g, "")
      return { DAY: d, GPRD: i >= 700 && i < 703 ? 400 : 100 + (i % 7), GPRD_ACT: 90, GPRD_THREAT: 110 }
    })
    const rows = parseGprRows([{ DAY: "x", GPRD: 1 }, ...raw])
    expect(rows).toHaveLength(800)
    const spikes = gprSpikes(rows)
    expect(spikes).toHaveLength(1)
    const t0 = Date.parse(`${spikes[0]}T00:00:00Z`) / 1000
    const bars = Array.from({ length: 10 }, (_, i) => bar(t0 + i * DAY, 100 + i, 101 + i, 99 + i, 100 + i))
    const r = reactionAfter(bars, spikes)
    expect(r.n).toBe(1)
    expect(r.d5).toBeCloseTo(5, 6)
  })
})

describe("taux de réussite du biais", () => {
  it("variation à 5 séances depuis la clôture du jour du relevé", () => {
    const t0 = Date.UTC(2026, 10, 2) / 1000
    const bars = Array.from({ length: 8 }, (_, i) => ({ t: t0 + i * DAY, h: 0, l: 0, c: 100 + i }))
    expect(forwardMove(bars, "2026-11-02")).toBeCloseTo(5, 6)
    expect(forwardMove(bars, "2026-11-06")).toBeNull()
  })
  it("écarte les neutres et sépare biais forts et modérés", () => {
    const s = trackStats([
      { symbol: "A", cls: "Forex", score: 0.6, move: 1, date: "d" },
      { symbol: "A", cls: "Forex", score: -0.3, move: 1, date: "d" },
      { symbol: "B", cls: "Indices", score: 0.1, move: -2, date: "d" },
    ])
    expect(s.all.n).toBe(2)
    expect(s.strong.hit).toBe(1)
    expect(s.moderate.hit).toBe(0)
    expect(s.neutral).toBe(1)
  })
})
