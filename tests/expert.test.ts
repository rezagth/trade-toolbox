import { describe, expect, it, vi } from "vitest"
vi.hoisted(() => { const m = new Map<string, string>(); (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; (globalThis as Record<string, unknown>).window = globalThis })
import { rng } from "@/lib/quant/calc"
import { chanceTouche, choc, epreuveZones, justeValeur, pasRond, precedents, regresse, reperes, resous, semaines, synthese, zones, type Moteur } from "@/lib/terminal/expert-calc"
import type { Bar } from "@/lib/terminal/indicators"
import { FN, functionsFor, FUNCTIONS, parseCommand, SECTORS } from "@/lib/terminal/functions"
import { DEFAULT_FAVORITES, DEFAULT_WORKSPACES, useTerminal } from "@/lib/terminal/store"
import { CODES_QUANT, lireAdresse, suggereQuant, versQuant, VUES } from "@/lib/quant/vues"
import { OS_APPS, readOsMessage } from "@/lib/os/bridge"

const g = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(6.2832 * r())
const dates = (n: number) => { const o: string[] = []; for (let t = Date.UTC(2019, 0, 1); o.length < n; t += 864e5) if (new Date(t).getUTCDay() % 6) o.push(new Date(t).toISOString().slice(0, 10)); return o }

describe("juste valeur", () => {
  it("retrouve les coefficients", () => { expect(resous([[2, 1], [1, 3]], [3, 5]).map((x) => +x.toFixed(6))).toEqual([0.8, 1.4]); const r = rng(1), a = Array.from({ length: 400 }, () => g(r)), b = Array.from({ length: 400 }, () => g(r)), f = regresse([a, b], a.map((x, i) => 2 * x - 3 * b[i] + 1), 0); expect(f.beta[0]).toBeCloseTo(2, 5); expect(f.beta[1]).toBeCloseTo(-3, 5); expect(f.r2).toBeCloseTo(1, 6) })
  const D = dates(1000), r = rng(4); let t = 2, e = 0; const taux: number[] = [], prix: number[] = []
  for (let i = 0; i < 1000; i++) { t += 0.04 * g(r); e = 0.93 * e + 0.006 * g(r); taux.push(t); prix.push(Math.exp(7 - 0.1 * t + e)) }
  const M: Moteur = { nom: "Taux", unite: "%", s: D.map((date, i) => ({ date, value: taux[i] })) }, y = D.map((date, i) => ({ date, value: prix[i] }))
  it("explique le prix, détecte l'écart et mesure le retour", () => { const j = justeValeur(y, [M])!; expect(j.maintenant.r2).toBeGreaterThan(0.6); expect(j.moteurs[0].stable).toBeGreaterThan(0.9); expect(j.epreuve.n).toBeGreaterThan(4); expect(j.epreuve.retour!).toBeGreaterThan(0.6); expect(j.juste).toHaveLength(j.dates.length) })
  it("aucun regard sur le futur : couper la fin ne change pas le passé", () => { const a = justeValeur(y, [M])!, b = justeValeur(y.slice(0, 950), [M])!; const d = b.dates.at(-1)!, i = a.dates.indexOf(d); expect(a.z[i]).toBeCloseTo(b.z.at(-1)!, 8) })
  it("des moteurs sans rapport ne passent presque jamais pour fiables", () => {
    let bonnes = 0
    for (let k = 1; k <= 24; k++) { const q = rng(k * 7), F = [0, 1, 2].map(() => { let w = 0; return D.map(() => (w += 0.05 * g(q))) }); let p = 100; const y2 = D.map((date) => ({ date, value: (p *= Math.exp(0.01 * g(q))) })); if (justeValeur(y2, F.map((v, i) => ({ nom: `${i}`, unite: "", s: D.map((date, x) => ({ date, value: v[x] })) })))!.fiabilite === "bonne") bonnes++ }
    expect(bonnes).toBeLessThanOrEqual(1)
  }, 30000)
  it("un taux publié en retard n'est pas utilisé le jour même", () => { const a = justeValeur(y, [{ ...M, retard: true }])!, b = justeValeur(y, [M])!; expect(a.maintenant.juste).not.toBe(b.maintenant.juste) })
})

describe("scénarios", () => {
  const r = rng(6), D = dates(260), t = D.map(() => 10 * g(r)), v = D.map(() => 2 * g(r)), S = { dates: D, facteurs: [{ id: "taux", nom: "T", unite: "pb", v: t }, { id: "vix", nom: "V", unite: "pts", v }], actifs: [{ sym: "XAUUSD", nom: "Or", v: t.map((x) => -0.08 * x + 0.3 * g(r)) }, { sym: "Z", nom: "Z", v: t.map(() => g(r)) }] }
  it("effet, sens et bruit", () => { const e = choc(S, { taux: 25 }), or = e.find((x) => x.sym === "XAUUSD")!, z = e.find((x) => x.sym === "Z")!; expect(or.effet).toBeCloseTo(-2, 0); expect(or.sens).toBe(true); expect(or.bas).toBeLessThan(or.effet); expect(z.r2).toBeLessThan(0.05); expect(choc(S, {})).toEqual([]) })
  it("précédents du bon sens", () => { const p = precedents(S, { taux: 12, vix: -2 }); expect(p.length).toBeGreaterThan(2); for (const x of p) { expect(t[x.i]).toBeGreaterThan(0); expect(v[x.i]).toBeLessThan(0) } })
  it("variations de fin de semaine", () => { const m = semaines([{ date: "2026-01-08", value: 100 }, { date: "2026-01-09", value: 110 }, { date: "2026-01-16", value: 121 }]); expect([...m.values()][0]).toBeCloseTo(10); expect([...m.keys()]).toEqual(["2026-01-12"]) })
})

describe("niveaux", () => {
  const r = rng(3), B: Bar[] = []; let c = 2000; dates(700).forEach((d) => { const o = c; c = o * (1 + 0.009 * g(r)); B.push({ t: Date.parse(d) / 1000, o, h: Math.max(o, c) * 1.003, l: Math.min(o, c) * 0.997, c, v: 0 }) })
  it("nombres ronds à la bonne échelle", () => { expect(pasRond(1.17)).toBeCloseTo(0.01); expect(pasRond(4300)).toBeCloseTo(25); expect(pasRond(25000)).toBeCloseTo(250); expect(pasRond(155)).toBeCloseTo(1) })
  it("zones ordonnées, sans chevauchement, force de 1 à 5", () => { const Z = zones(reperes(B), 20); expect(Z.length).toBeGreaterThan(10); Z.forEach((z, i) => { expect(z.force).toBeGreaterThanOrEqual(1); expect(z.force).toBeLessThanOrEqual(5); expect(z.centre).toBeGreaterThanOrEqual(z.bas - 1e-6); expect(z.centre).toBeLessThanOrEqual(z.haut + 1e-6); if (i) expect(z.bas).toBeGreaterThan(Z[i - 1].haut) }); expect(Z.flatMap((z) => z.reperes)).toHaveLength(reperes(B).length) })
  it("plus c'est loin, moins c'est touché ; plus on attend, plus ça l'est", () => { const a = chanceTouche(B, 0.5, 1, 1)!, b = chanceTouche(B, 1.5, 1, 1)!, d = chanceTouche(B, 1.5, 1, 5)!; expect(a).toBeGreaterThan(b); expect(d).toBeGreaterThan(b) })
  it("sur du hasard pur, les zones ne battent pas nettement le témoin", () => { const e = epreuveZones(B); expect(e.nTemoin).toBeGreaterThan(20); if (e.n > 20) expect(Math.abs(e.tient! - e.temoin!)).toBeLessThan(0.25) })
})

describe("dossier", () => {
  const biais = { score: 0.4, label: "Haussier", conflict: false, groups: [{ group: "macro", score: 0.6, n: 2 }, { group: "positionnement", score: -0.6, n: 1 }, { group: "technique", score: 0.5, n: 1 }], factors: [{ group: "macro", label: "Taux réel", vote: 0.8 }, { group: "macro", label: "Dollar", vote: 0.4 }, { group: "positionnement", label: "COT", vote: -0.6 }, { group: "technique", label: "Tendance", vote: 0.5 }] }
  it("confronte les piliers et trouve ce qui ferait basculer", () => {
    const d = synthese({ biais, jv: { maintenant: { ecartPct: 6, z: 2 }, fiabilite: "bonne" }, mtf: { agreement: { up: 5, down: 1, of: 6 } }, saison: { label: "Décembre", avg: 1, up: 70 } })
    expect(d.sens).toBe(1); expect(d.accord.contre).toBe(2); expect(d.tensions.length).toBe(2); expect(d.bascules[0].nom).toBe("Tendance"); expect(d.bascules[0].a).toBeCloseTo(0, 6)
  })
  it("une juste valeur peu fiable ne compte pas, et sans donnée rien ne plante", () => { expect(synthese({ jv: { maintenant: { ecartPct: 9, z: 3 }, fiabilite: "faible" } }).piliers.find((p) => p.id === "valeur")!.note).toBe(0); expect(synthese({}).titre).toMatch(/attente/) })
})

describe("terminal recentré", () => {
  it("chaque code est unique et rangé dans un menu", () => { const c = FUNCTIONS.map((f) => f.code); expect(new Set(c).size).toBe(c.length); const s = new Set([...SECTORS.map((x) => x.group), "Outils"]); for (const f of FUNCTIONS) expect(s.has(f.group), f.code).toBe(true); expect(SECTORS.some((x) => /quant/i.test(x.group))).toBe(false) })
  it("l'emploi américain a retrouvé son écran, les nouveaux écrans se tapent", () => { expect(parseCommand("NFP")?.fn).toBe("EMPL"); expect(parseCommand("XAUUSD DOSS")).toMatchObject({ fn: "DOSS", symbol: "XAUUSD" }); expect(parseCommand("NIVEAUX")?.fn).toBe("NIV"); expect(functionsFor("matiere").map((f) => f.code)).toEqual(expect.arrayContaining(["DOSS", "JV", "NIV"])) })
  it("les commandes quant ouvrent l'app Quant", () => {
    expect(versQuant("BOT")).toBe("/quant?go=BOT"); expect(versQuant("xauusd qnt")).toBe("/quant?go=QNT&s=XAUUSD"); expect(versQuant("XAUUSD GP 1H")).toBeNull(); expect(versQuant("NFP")).toBeNull()
    for (const [c, v] of Object.entries(CODES_QUANT)) { expect(VUES[v], c).toBeTruthy(); expect(FN[c as "GP"], `${c} existe encore au terminal`).toBeUndefined() }
    expect(lireAdresse("?go=QNT&s=EURUSD")).toEqual({ vue: "stats.profil", sym: "EURUSD" }); expect(lireAdresse("?go=robot.sante")?.vue).toBe("robot.sante"); expect(lireAdresse("?go=GP")).toBeNull(); expect(lireAdresse("?go=QNT&s=<x>")?.sym).toBeNull(); expect(suggereQuant("LAB")[0].value).toBe("LAB")
  })
  it("le bureau accepte l'app Quant et son adresse", () => { expect(OS_APPS).toContain("quant"); expect(readOsMessage({ origin: "o", data: { type: "tradeos:open", app: "quant", qs: "?go=QNT&s=XAUUSD" } } as MessageEvent, "o")).toEqual({ app: "quant", qs: "?go=QNT&s=XAUUSD" }) })
  it("la migration remplace les écrans partis sans toucher au reste", () => {
    const m = (useTerminal as unknown as { persist: { getOptions: () => { migrate: (o: unknown, v: number) => ReturnType<typeof useTerminal.getState>; version: number } } }).persist?.getOptions(); expect(m.version).toBe(12)
    const p = (fn: string, symbol = "") => ({ fn, symbol, tf: "1d", link: "none", back: [{ fn: "BOT", symbol: "", tf: "1d" }, { fn: "CAL", symbol: "", tf: "1d" }] })
    const o = m.migrate({ panels: [p("QNT", "EURUSD"), p("BOT"), p("GP", "NAS100"), p("LAB")], favorites: ["MKT", "QNT", "BOT"], workspaces: [{ name: "Quant", layout: 4, panels: [p("QNT")] }, { name: "Perso", layout: 1, panels: [p("HRA")] }], workspace: "Quant" }, 7)
    expect(o.panels.map((x) => x.fn)).toEqual(["DOSS", "SCEN", "GP", "SCEN"]); expect(o.panels[0].symbol).toBe("EURUSD"); expect(o.panels[0].back!.map((b) => b.fn)).toEqual(["CAL"]); expect(o.favorites).toEqual(["MKT", "DOSS", "JV", "SCEN", "NIV", "VIGI", "VUE"]); expect(o.workspaces.map((w) => w.name)).toEqual(["Perso", "Dossier", "Technique", "Veille", "Bourses", "Fondamental", "Risque", "Vue complète"]); expect(o.workspace).toBeNull()
    for (const f of [...DEFAULT_FAVORITES, ...DEFAULT_WORKSPACES.flatMap((w) => w.panels.map((x) => x.fn))]) expect(FN[f], f).toBeTruthy()
  })
})
