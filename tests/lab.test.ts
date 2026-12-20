import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { cartesian, configKey, MAX_GRID, paramsLabel, STRATEGIES, toBotRule, UNIVERSES, validateRequest } from "@/lib/terminal/lab/strategies"
import { ruleLabel } from "@/lib/terminal/bot-calc"
import research from "@/lib/terminal/lab/research.json"

describe("labo de backtest", () => {
  it("le catalogue TypeScript et le moteur Python proposent les mêmes stratégies et univers", () => {
    const py = readFileSync("lab/run.py", "utf8")
    const pyStrats = [...py.matchAll(/^\s{4}"([a-z0-9]+)": \("/gm)].map((m) => m[1]).filter((k) => STRATEGIES.some((s) => s.id === k) || !/^[A-Z]/.test(k))
    for (const s of STRATEGIES) expect(py).toContain(`"${s.id}": (`)
    expect(pyStrats.filter((k) => !["XAUUSD"].includes(k)).length).toBeGreaterThanOrEqual(STRATEGIES.length)
    const uni = /UNIVERSES = \{([^}]+)\}/.exec(py)![1]
    for (const u of UNIVERSES) expect(uni).toContain(`"${u.id}"`)
    for (const s of STRATEGIES) for (const d of s.params) expect(py).toContain(`p["${d.key}"]`)
  })
  it("grille : produit cartésien", () => {
    expect(cartesian({ a: [1, 2], b: ["x", "y", "z"] })).toHaveLength(6)
    expect(cartesian({ a: [1] })).toEqual([{ a: 1 }])
  })
  it("validation des demandes", () => {
    const ok = { strategy: "rsi2", universe: "robot", grid: [{ th: 5, sides: "long", k: 2 }], mode: "is" as const }
    expect(validateRequest(ok)).toBeNull()
    expect(validateRequest({ ...ok, strategy: "x" })).toMatch(/inconnue/)
    expect(validateRequest({ ...ok, grid: [{ th: 5, sides: "long", k: 2.3 }] })).toMatch(/pas de/)
    expect(validateRequest({ ...ok, grid: [{ th: 99, sides: "long", k: 2 }] })).toMatch(/invalide/)
    expect(validateRequest({ ...ok, grid: [{ th: 5, sides: "both", k: 2 }, { th: 10, sides: "both", k: 2 }], mode: "oos" })).toMatch(/figé/)
    expect(validateRequest({ ...ok, universe: "fx", markets: ["EURUSD"] })).toMatch(/robot/)
    expect(validateRequest({ ...ok, grid: Array.from({ length: MAX_GRID + 1 }, () => ok.grid[0]) })).toMatch(/au plus/)
    expect(validateRequest({ strategy: "ibs", universe: "sectors", grid: [{ th: 0.2, trend: true, k: 2 }], mode: "is" })).toBeNull()
  })
  it("verrou 2018-2026 : la clé ne dépend pas de l'ordre", () => {
    expect(configKey("rsi2", "robot", ["EURUSD", "XAUUSD"], { th: 5, k: 2, sides: "long" })).toBe(configKey("rsi2", "robot", ["XAUUSD", "EURUSD"], { sides: "long", k: 2, th: 5 }))
  })
  it("règles du robot équivalentes", () => {
    expect(toBotRule("rsi2", { th: 20, sides: "long", k: 2 })).toEqual({ kind: "rsi2", th: 20, sides: "long", k: 2 })
    expect(toBotRule("tom", { before: 2, after: 3 })).toEqual({ kind: "tom", before: 2, after: 3, k: 2 })
    expect(ruleLabel(toBotRule("tom", { before: 2, after: 3 })!)).toContain("J-3 → J+3")
    expect(toBotRule("donchian", { N: 20, k: 3 })).toBeNull()
    for (const s of STRATEGIES) if (s.bot) expect(toBotRule(s.id, Object.fromEntries(s.params.map((d) => [d.key, d.defaults[0]])))).not.toBeNull()
    expect(paramsLabel("rsi2", { th: 5, sides: "both", k: 2.5 })).toContain("achat et vente")
  })
  it("historique de recherche complet", () => {
    expect(research.variants).toHaveLength(715)
    expect(research.trials.prior).toBe(715)
    expect(research.candidates.length).toBeGreaterThan(40)
    expect(Object.keys(research.reports)).toEqual(["v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19"])
  })
})
