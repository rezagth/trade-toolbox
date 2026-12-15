import { describe, expect, it } from "vitest"
import { alertsText, buildAlerts, type AlertMarket } from "@/lib/terminal/setup-alerts-calc"
import type { Signal } from "@/lib/terminal/setup-calc"

const sig = (state: Signal["state"]): Signal => ({
  dir: -1, c1: { t: 1000, h: 110, l: 100 }, c2: { t: 15_400, h: 112, l: 101, c: 105 }, c3: { t: 29_800, tEnd: 44_200 },
  fvg: { bot: 109, top: 111, t: 0 }, extreme: 112, state, cisdLevel: 106,
  entry: state === "entree" ? { t: 30_700, price: 104 } : null, stop: 112, targets: { mid: 105, opposite: 100, rr2: state === "entree" ? 88 : null }, riskPts: state === "entree" ? 8 : null,
})
const m = (state: Signal["state"] | null): AlertMarket => ({ symbol: "US500", label: "US500", decimals: 2, price: 104, setup: state ? sig(state) : null })

describe("alertes du setup", () => {
  it("CRT en attente : « surveille le M15 »", () => {
    const a = buildAlerts([m("attente")], [], 0)
    expect(a).toHaveLength(1)
    expect(a[0].kind).toBe("watch")
    expect(a[0].title).toContain("CRT H4 dans un FVG")
    expect(a[0].key).toBe("watch:US500:15400")
  })
  it("CISD clôturé : prix d'entrée, stop en points, R vers l'opposé", () => {
    const [a] = buildAlerts([m("entree")], [], 0)
    expect(a.kind).toBe("cisd")
    expect(a.title).toContain("CISD M15 clôturé à 104.00")
    expect(a.body).toContain("8.00 pts")
    expect(a.body).toContain("0.5 R")
    expect(alertsText([a])).toContain("✅")
  })
  it("setup annulé ou expiré : rien", () => {
    expect(buildAlerts([m("annule"), m("expire"), m(null)], [], 0)).toHaveLength(0)
  })
  it("annonce forte : seulement dans les 10 minutes qui précèdent", () => {
    const now = 1_000_000_000
    const ev = (min: number) => ({ at: now + min * 60_000, currency: "USD", event: "CPI m/m" })
    expect(buildAlerts([], [ev(5)], now)).toHaveLength(1)
    expect(buildAlerts([], [ev(25), ev(-1)], now)).toHaveLength(0)
  })
})
