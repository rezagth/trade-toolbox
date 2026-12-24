import { describe, expect, it } from "vitest"
import { rng } from "@/lib/quant/calc"
import { bornes, epreuves, essai, grille, joue, MARCHES_ATELIER, regleDe, REGLES, robotComplet } from "@/lib/quant/atelier"
import { paramsLabel } from "@/lib/terminal/lab/strategies"
import { BOT_RULES, MARKETS, runRule, type Day } from "@/lib/terminal/bot-calc"
import { resolveSymbol } from "@/lib/terminal/symbols"

function serie(graine: number, n = 2500, p0 = 2000): Day[] {
  const r = rng(graine); let c = p0; const out: Day[] = []
  for (let i = 0, t = Date.UTC(2016, 0, 4); out.length < n; i++, t += 86_400_000) { const d = new Date(t); if (d.getUTCDay() % 6 === 0) continue; const o = c, v = 0.01 * (0.5 + r()); c = o * (1 + (r() - 0.485) * 2 * v); out.push({ date: d.toISOString().slice(0, 10), o, h: Math.max(o, c) * (1 + r() * v * 0.5), l: Math.min(o, c) * (1 - r() * v * 0.5), c } as Day) }
  return out
}
describe("atelier", () => {
  const D = Object.fromEntries(MARKETS.map((m, i) => [m.key, serie(i + 1)]))
  it("chaque marché a un symbole connu du terminal", () => { for (const m of MARCHES_ATELIER) expect(resolveSymbol(m.sym)?.symbol, m.sym).toBeTruthy(); expect(MARKETS.every((m) => MARCHES_ATELIER.some((x) => x.id === m.key && x.sp === m.sp && x.fin === m.fin))).toBe(true) })
  it("même moteur que le robot", () => {
    const b = BOT_RULES[0], m = MARKETS.find((x) => x.key === b.market)!, a = joue(D[b.market], b.rule, { id: m.key, sp: m.sp, fin: m.fin }), z = runRule(D[b.market], b.rule, m.sp, m.fin, "", m.key).filter((t) => !t.open)
    expect(a.length).toBe(z.length); expect(a.map((t) => t.r)).toEqual(z.map((t) => t.r))
  })
  it("toutes les règles se construisent et tournent", () => { for (const g of REGLES) { const c = grille(g.params); expect(c.length, g.id).toBeGreaterThan(0); expect(regleDe(g.id, c[0]), g.id).toBeTruthy(); expect(Array.isArray(joue(D.XAUUSD, regleDe(g.id, c[0])!, MARCHES_ATELIER[0]))).toBe(true) } })
  it("des frais plus lourds ne rapportent jamais plus", () => { const a = robotComplet(D), b = robotComplet(D, 3); expect(a).toHaveLength(35); const s = (l: typeof a) => l.flatMap((x) => x.trades).reduce((q, t) => q + t.r, 0); expect(s(b)).toBeLessThan(s(a)) })
  it("les épreuves n'utilisent que la partie conception", () => {
    const g = REGLES.find((x) => x.id === "trend")!, b = bornes(D, ["XAUUSD", "SPXUSD"]), l = grille(g.params).map((p) => essai(p, paramsLabel("trend", p) || "x", ["XAUUSD", "SPXUSD"].flatMap((i) => joue(D[i], regleDe("trend", p)!, MARCHES_ATELIER.find((m) => m.id === i)!)), b))
    const e = epreuves(l, 0, b, null); expect(e.liste).toHaveLength(7); expect(e.wf.plis.at(-1)!.a).toBe(b.coupe); expect(e.wf.trades.every((t) => t.sortie < b.coupe)).toBe(true)
    const l2 = l.map((x) => essai(x.p, x.label, x.trades.map((t) => (t.sortie >= b.coupe ? { ...t, r: 99 } : t)), b)); expect(epreuves(l2, 0, b, null).liste).toEqual(e.liste)
  })
})
