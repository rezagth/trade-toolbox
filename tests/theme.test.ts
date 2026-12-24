import { readdirSync, readFileSync } from "fs"
import { describe, expect, it, vi } from "vitest"
vi.hoisted(() => { const m = new Map<string, string>(); (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; (globalThis as Record<string, unknown>).window = globalThis })
import { useTerminal } from "@/lib/terminal/store"
import { alpha, TOILE } from "@/components/terminal/theme"

const D = "components/terminal/", ecrans = [...readdirSync(D).filter((f) => f.endsWith(".tsx")).map((f) => D + f), "components/quant/kit.tsx"].map((f) => [f, readFileSync(f, "utf8")] as const), css = readFileSync("app/terminal/moderne.css", "utf8")

describe("thèmes du terminal", () => {
  it("chaque couleur des écrans garde sa valeur d'origine en secours et a son équivalent moderne", () => {
    let n = 0
    for (const [f, s] of ecrans) for (const m of s.matchAll(/var\(--x([0-9a-f]+)(?:,\s*#([0-9a-fA-F]+))?\)/g)) { n++; expect(m[2]?.toLowerCase(), `${f} : --x${m[1]}`).toBe(m[1]); expect(css, `${f} : --x${m[1]} absent de moderne.css`).toContain(`--x${m[1]}:`) }
    expect(n).toBeGreaterThan(80)
  })
  it("le thème moderne ne touche jamais le style Bloomberg", () => {
    const regles = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "").match(/[^{}]+(?=\{)/g)!.map((x) => x.trim()).filter((x) => !x.startsWith("@"))
    for (const r of regles) for (const s of r.replace(/\([^()]*\)/g, "").split(",")) expect(/\[data-theme="moderne"\]|\.m-|^::view-transition/.test(s.trim()), s).toBe(true)
  })
  it("Bloomberg par défaut, choix gardé après une remise à zéro de la disposition", () => {
    const s = useTerminal.getState; expect(s().theme).toBe("bloomberg"); s().setTheme("moderne"); s().reset(); expect(s().theme).toBe("moderne"); expect(JSON.parse(localStorage.getItem("ttb-terminal-v1")!).state.theme).toBe("moderne"); s().setTheme("bloomberg")
  })
  it("les deux palettes de graphiques couvrent les mêmes couches", () => { expect(Object.keys(TOILE.moderne.couches)).toEqual(Object.keys(TOILE.bloomberg.couches)); expect(alpha("rgb(91, 140, 255)", 0.2)).toBe("rgba(91,140,255,0.2)") })
})
