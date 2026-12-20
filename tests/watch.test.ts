import { describe, expect, it } from "vitest"
import { watchAlerts, weeklyText, type WatchInput } from "@/lib/terminal/watch-calc"

const now = Date.parse("2026-12-22T22:05:00Z") // mardi, 17 h 05 à New York
const ok: WatchInput = {
  now, configured: true, paused: false, heartbeat: { state: "ok", asOf: "2026-12-21" }, brokerError: null, issues: [],
  live: { compared: 5, gap: 0.2 }, log: [], stocks: { nyDate: "2026-12-22", nyMinutes: 17 * 60 + 5, weekday: true, ran: true },
}

describe("surveillance : quand alerter", () => {
  it("rien à signaler quand tout va bien (un écart sur moins de 20 trades ne compte pas)", () => {
    expect(watchAlerts(ok)).toEqual([])
    expect(watchAlerts({ ...ok, configured: false, brokerError: "x" })).toEqual([])
  })
  it("passage du soir manqué, connexion impossible, positions incohérentes : urgent", () => {
    const a = watchAlerts({ ...ok, heartbeat: { state: "manqué", asOf: "2026-12-21" }, brokerError: "401", issues: [{ level: "error", epic: "US100", text: "position inconnue" }, { level: "warn", epic: "GOLD", text: "x" }] })
    expect(a.map((x) => x.id)).toEqual(["broker:2026-12-22", "missed:2026-12-21", "issues:2026-12-22"])
    expect(a.every((x) => x.level === "urgent")).toBe(true)
  })
  it("écart réel − modèle d'au moins 0,1 R sur 20 trades, une alerte par tranche de 10 trades", () => {
    expect(watchAlerts({ ...ok, live: { compared: 24, gap: -0.12 } }).map((x) => x.id)).toEqual(["gap:2"])
    expect(watchAlerts({ ...ok, live: { compared: 24, gap: -0.05 } })).toEqual([])
  })
  it("3 erreurs d'ordre en 72 h", () => {
    const e = (h: number) => ({ at: new Date(now - h * 3_600_000).toISOString(), kind: "error", market: "US500", text: "refus" })
    expect(watchAlerts({ ...ok, log: [e(1), e(30), e(60)] }).map((x) => x.id)).toEqual(["errors:2026-12-22"])
    expect(watchAlerts({ ...ok, log: [e(1), e(30), e(80)] })).toEqual([])
  })
  it("passage actions manqué un jour de semaine après 16 h 10 à New York, pas en arrêt d'urgence ni le week-end", () => {
    const miss = { ...ok, stocks: { ...ok.stocks, ran: false } }
    expect(watchAlerts(miss).map((x) => x.id)).toEqual(["stkmissed:2026-12-22"])
    expect(watchAlerts({ ...miss, paused: true })).toEqual([])
    expect(watchAlerts({ ...miss, stocks: { ...miss.stocks, weekday: false } })).toEqual([])
    expect(watchAlerts({ ...miss, stocks: { ...miss.stocks, nyMinutes: 15 * 60 + 50 } })).toEqual([])
  })
})

describe("point hebdomadaire", () => {
  it("résume le compte, les trades, les ordres non ouverts et le plan", () => {
    const t = weeklyText({ from: "2026-12-21", to: "2026-12-28", equityStart: 1000, equityEnd: 1012.5, currency: "EUR", robot: [{ liveR: 0.5 }, { liveR: -1 }], stocks: [{ liveR: 0.2 }],
      events: [{ kind: "open", text: "achat" }, { kind: "skip", text: "règle forex : suivie sans argent" }, { kind: "skip", text: "non ouverte : plafond actions américaines atteint" }, { kind: "skip", text: "marché fermé" }, { kind: "error", text: "x" }],
      openPositions: 3, openRiskPct: 2.4, verdict: "Étape 1 en cours", redLights: [] })
    expect(t).toContain("+1,25 % (+12,50 EUR)")
    expect(t).toContain("robot 2 (-0,50 R), actions 1 (+0,20 R)")
    expect(t).toContain("1 forex (suivi sans argent), 1 pour plafond de risque, 1 autres ; 1 erreurs")
    expect(t).toContain("3 position(s), 2,4 % du solde à risque")
    expect(t).toContain("Aucun feu rouge.")
  })
})
