import { describe, expect, it } from "vitest"
import { BOT_RULES, MARKETS, applyMonthStop, dailyLabel, monthPositions, rsiEwm, runDaily, runRule, sessionEnd, summary, toDaily, type Day, type Trade } from "@/lib/terminal/bot-calc"

const day = (date: string, c: number, h = c + 1, l = c - 1, o = c): Day => ({ date, o, h, l, c })

describe("robot de swing", () => {
  it("contient les 35 règles sur 14 marchés", () => {
    expect(BOT_RULES).toHaveLength(35)
    expect(new Set(BOT_RULES.map((r) => r.market)).size).toBe(14)
    expect(BOT_RULES.every((r) => MARKETS.some((m) => m.key === r.market))).toBe(true)
  })

  it("étiquette le jour Daily de 17 h à 17 h heure de New York", () => {
    // 16 h NY (21 h UTC en hiver) appartient au jour même ; 17 h NY appartient au lendemain
    expect(dailyLabel(Date.parse("2026-12-10T21:00:00Z") / 1000)).toBe("2026-12-10")
    expect(dailyLabel(Date.parse("2026-12-10T22:00:00Z") / 1000)).toBe("2026-12-11")
    expect(new Date(sessionEnd("2026-12-10")).toISOString()).toBe("2026-12-10T22:00:00.000Z")
    expect(new Date(sessionEnd("2026-07-10")).toISOString()).toBe("2026-07-10T21:00:00.000Z")
  })

  it("écarte le jour en cours et les jours trop courts", () => {
    const bars = Array.from({ length: 30 }, (_, i) => ({ t: Date.parse("2026-12-09T22:00:00Z") / 1000 + i * 3600, o: 1, h: 2, l: 0.5, c: 1 + i, v: 0 }))
    const days = toDaily(bars, Date.parse("2026-12-11T12:00:00Z"))
    expect(days.map((d) => d.date)).toEqual(["2026-12-10"])
    expect(days[0].c).toBe(24)
  })

  it("calcule le RSI2 comme pandas (ewm alpha 1/n)", () => {
    const r = rsiEwm([10, 11, 12, 11, 10], 2)
    expect(r[0]).toBe(50)
    expect(r[2]).toBe(50) // aucune baisse encore : division par zéro remplacée par 50, comme dans le Python
    expect(r[4]).toBeLessThan(30)
  })

  it("sort au stop touché en journée, ou à l'ouverture si gap", () => {
    const D: Day[] = Array.from({ length: 12 }, (_, i) => day(`2026-01-${String(i + 1).padStart(2, "0")}`, 100))
    D[11] = { date: "2026-01-12", o: 90, h: 91, l: 89, c: 90 } // gap sous le stop
    const sig = D.map((_, i) => (i === 10 ? 1 : 0))
    const [t] = runDaily(D, 0, 0, sig, () => false, 2, 10, "x", "M")
    // ATR(10) = 2, stop = 100 − 4 = 96 ; ouverture 90 sous le stop -> sortie à 90, soit −2,5 R
    expect(t.stop).toBe(96)
    expect(t.exit).toBe(90)
    expect(t.r).toBeCloseTo(-2.5)
  })

  it("laisse ouverte une position sans sortie et compte le résultat latent", () => {
    const D: Day[] = Array.from({ length: 13 }, (_, i) => day(`2026-01-${String(i + 1).padStart(2, "0")}`, i < 11 ? 100 : 101))
    const sig = D.map((_, i) => (i === 10 ? 1 : 0))
    const [t] = runDaily(D, 0, 0, sig, () => false, 2, 10, "x", "M")
    expect(t.open).toBe(true)
    expect(t.r).toBeCloseTo(0.25)
  })

  it("compte les jours restants du mois en cours au calendrier", () => {
    const D = ["2026-12-24", "2026-12-28"].map((d) => day(d, 1))
    const { posEnd } = monthPositions(D, "2026-12-28")
    // après le lundi 28 : mardi 29, mercredi 30, jeudi 31
    expect(posEnd).toEqual([4, 3])
  })

  it("met en pause les entrées d'un mois à −3 R réalisés", () => {
    const mk = (entryDate: string, exitDate: string, r: number): Trade => ({ rule: "x", market: "M", dir: 1, entryDate, entry: 1, stop: 0, exitDate, exit: 1, r, open: false, nights: 1 })
    const out = applyMonthStop([mk("2026-03-02", "2026-03-03", -1.5), mk("2026-03-04", "2026-03-05", -1.6), mk("2026-03-10", "2026-03-11", 1), mk("2026-04-01", "2026-04-02", 1)])
    expect(out.map((t) => t.skipped)).toEqual([false, false, true, false])
    expect(summary(out.filter((t) => !t.skipped)).total).toBeCloseTo(-2.1)
  })

  it("Mardi de rebond : achète la clôture d'un lundi en baisse", () => {
    const D: Day[] = Array.from({ length: 15 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
      return day(d, 100)
    })
    const mon = D.findIndex((d, i) => i > 10 && new Date(`${d.date}T12:00:00Z`).getUTCDay() === 1)
    D[mon] = day(D[mon].date, 99)
    D[mon + 1] = day(D[mon + 1].date, 100)
    const ts = runRule(D, { kind: "tuesday", k: 2 }, 0, 0, "x", "M")
    expect(ts[0].entryDate).toBe(D[mon].date)
    expect(ts[0].exitDate).toBe(D[mon + 1].date)
    expect(ts[0].r).toBeGreaterThan(0)
  })
})
