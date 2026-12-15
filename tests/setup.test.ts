import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"
import { findSetups, groupCandles, marketState, nyShifted, structureTrend } from "@/lib/terminal/setup-calc"

type Fx = Record<string, { bars: { t: number; o: number; h: number; l: number; c: number }[]; expected: { dir: number; entry: number; price: number; stop: number }[] }>
const fx = JSON.parse(readFileSync(path.join(__dirname, "fixtures/setup-parity.json"), "utf8")) as Fx

describe("détecteur du setup : identique au moteur Python du backtest", () => {
  for (const [name, d] of Object.entries(fx)) {
    it(`${name} : mêmes entrées, même prix, même stop`, () => {
      const bars = d.bars.map((b) => ({ ...b, v: 0 }))
      const got = findSetups(bars, bars, bars.at(-1)!.t + 900, 900).filter((s) => s.state === "entree")
        .map((s) => ({ dir: s.dir, entry: s.entry!.t, price: +s.entry!.price.toFixed(6), stop: +s.stop.toFixed(6) }))
      expect(got).toEqual(d.expected)
      expect(got.length).toBeGreaterThan(0)
    })
  }
})

describe("bougies et structure", () => {
  it("le jour de trading commence à 17 h à New York, heure d'été comprise", () => {
    // 16 h 59 et 17 h 00 à New York, en hiver (UTC−5) puis en été (UTC−4)
    const w = Date.UTC(2026, 0, 14, 21, 59) / 1000, w2 = w + 60
    expect(Math.floor(nyShifted(w2) / 86400) - Math.floor(nyShifted(w) / 86400)).toBe(1)
    const s = Date.UTC(2026, 6, 14, 20, 59) / 1000, s2 = s + 60
    expect(Math.floor(nyShifted(s2) / 86400) - Math.floor(nyShifted(s) / 86400)).toBe(1)
  })
  it("une bougie H4 se termine à l'horloge, même si la dernière donnée manque", () => {
    const t0 = Date.UTC(2026, 0, 14, 22, 0) / 1000 // 17 h New York
    const H = groupCandles([{ t: t0, o: 1, h: 2, l: 0.5, c: 1.5, v: 0 }], 14_400, 900)
    expect(H[0].tEnd).toBe(t0 + 14_400)
  })
  it("tendance par structure : cassure du dernier pivot haut → haussier", () => {
    const up = [5, 4, 3, 6, 3, 2, 1, 2, 3, 7, 8].map((c) => ({ h: c + 0.5, l: c - 0.5, c }))
    expect(structureTrend(up, 2).at(-1)).toBe(1)
  })
  it("état du marché : biais, FVG et setup en cours sur des données réelles", () => {
    const bars = fx.NAS100.bars.map((b) => ({ ...b, v: 0 }))
    const st = marketState(bars, bars, bars.at(-1)!.t + 900, 900)
    expect([-1, 0, 1]).toContain(st.bias)
    expect(st.nextH4Close).toBeGreaterThan(bars.at(-1)!.t)
    expect(st.recent.length).toBeGreaterThan(0)
  })
})

describe("score du détecteur", () => {
  it("chaque entrée a un résultat cohérent avec le stop (−1 R) ou l'objectif", async () => {
    const { findSetups, scoreSignals, resolveSignal } = await import("@/lib/terminal/setup-calc")
    const bars = fx.NAS100.bars.map((b) => ({ ...b, v: 0 }))
    const now = bars.at(-1)!.t + 900
    const sigs = findSetups(bars, bars, now, 900)
    const sc = scoreSignals(sigs, bars, now)
    expect(sc.n).toBeGreaterThan(3)
    for (const s of sigs) {
      const r = resolveSignal(s, bars, now)
      if (!r) continue
      if (r.exit === "stop") expect(r.r).toBe(-1)
      if (r.exit === "objectif") expect(r.r).toBeGreaterThan(0)
    }
  })
})
