import { describe, expect, it } from "vitest"
import { BOURSES, bourseStats, moveColor } from "@/lib/terminal/bourses-calc"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { COUNTRY_PATHS } from "@/lib/terminal/world-map"

describe("bourses mondiales", () => {
  it("chaque place a un symbole connu, une paire connue et un pays de la carte, une seule fois", () => {
    const map = new Set(COUNTRY_PATHS.map(([i]) => i)), isos = BOURSES.flatMap((b) => b.iso)
    for (const b of BOURSES) { expect(resolveSymbol(b.symbol)?.symbol, b.symbol).toBe(b.symbol); if (!b.etf) expect(resolveSymbol(b.symbol)!.cls, b.symbol).toBe("indice"); if (b.fx) expect(resolveSymbol(b.fx)?.cls, b.fx).toBe("forex"); expect(!!b.inv, b.symbol).toBe(!!b.fx?.startsWith("USD")) }
    expect(new Set(isos).size).toBe(isos.length); for (const i of isos.filter((x) => x !== "HKG")) expect(map.has(i), i).toBe(true)
  })
  it("variation, depuis janvier et conversion en dollars", () => {
    const s = [{ d: "2025-12-30", c: 100 }, { d: "2026-01-02", c: 105 }, { d: "2026-01-05", c: 110 }]
    const eur = bourseStats(s, [{ d: "2025-12-31", c: 1 }, { d: "2026-01-05", c: 1.1 }])!; expect(eur.ytd).toBeCloseTo(10); expect(eur.ytdUsd).toBeCloseTo(21); expect(eur.chgPct).toBeCloseTo((110 / 105 - 1) * 100); expect(eur.sigma).toBeNull()
    expect(bourseStats(s, [{ d: "2025-12-31", c: 100 }, { d: "2026-01-05", c: 110 }], true)!.ytdUsd).toBeCloseTo(0)
    expect(bourseStats(s.slice(1), null)!.ytd).toBeNull(); expect(bourseStats([], null)).toBeNull()
  })
  it("couleurs : bornées, gris à zéro", () => { expect(moveColor(9)).toBe(moveColor(2)); expect(moveColor(0)).toBe("#4a4f57"); expect(moveColor(null)).toBe("#1b1e22"); expect(moveColor(1)).not.toBe(moveColor(-1)) })
})
