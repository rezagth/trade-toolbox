import { describe, expect, it } from "vitest"
import { bilan, couches, croise, intention, liensDe, repond, type Donnees, type FluxPublie, type Pt } from "@/lib/fusion/calc"
import { rng } from "@/lib/terminal/quant-calc"

const J = 86_400_000, T = Date.parse("2026-12-29T15:00:00Z"), g = rng(3), N = () => Math.sqrt(-2 * Math.log(1 - g())) * Math.cos(2 * Math.PI * g())
const jours = Array.from({ length: 400 }, (_, i) => new Date(T - (399 - i) * J).toISOString().slice(0, 10))
/** Marché qui suit le dollar à l'envers, sauf le dernier jour où on lui impose son mouvement. */
function monde(dernier: { y: number; x: number }) { let y = 100, x = 100; const Y: Pt[] = [], X: Pt[] = []; jours.forEach((date, i) => { const dx = i === 399 ? dernier.x : N() * 0.5, dy = i === 399 ? dernier.y : -0.8 * dx + N() * 0.2; x *= 1 + dx / 100; y *= 1 + dy / 100; X.push({ date, value: x }); Y.push({ date, value: y }) }); return { Y, X } }
describe("liens entre marchés", () => {
  it("mesure l'effet attendu et l'écart, sans se servir du jour même pour le lien", () => {
    const { Y, X } = monde({ y: -0.5, x: -1 }), m = croise(Y, [{ d: { sym: "DXY", nom: "Dollar" }, s: X }])!; expect(m.jour).toBeCloseTo(-0.5, 6); expect(m.liens[0].corr!).toBeLessThan(-0.8); expect(m.attendu!).toBeCloseTo(0.8, 0); expect(m.ecart!).toBeLessThan(-1); expect(m.z!).toBeLessThan(-3); expect(m.liens[0].accord).toBe(false); expect(m.rattrape!.n).toBeGreaterThan(20)
    const ok = monde({ y: 0.8, x: -1 }), a = croise(ok.Y, [{ d: { sym: "DXY", nom: "Dollar" }, s: ok.X }])!; expect(a.liens[0].accord).toBe(true); expect(Math.abs(a.z!)).toBeLessThan(2)
  })
  it("marché lié sans cotation aujourd'hui : rien n'est inventé", () => { const { Y, X } = monde({ y: 1, x: 1 }), m = croise(Y, [{ d: { sym: "DXY", nom: "Dollar" }, s: X.slice(0, -1) }])!; expect(m.attendu).toBeNull(); expect(m.liens[0].jour).toBeNull(); expect(croise(Y.slice(0, 20), [])).toBeNull() })
  it("les taux se mesurent en points de base", () => { const { Y, X } = monde({ y: 0, x: 0 }), t = X.map((p) => ({ ...p, value: p.value / 25 })); t[399].value = t[398].value + 0.06; expect(croise(Y, [{ d: { sym: "US10Y", nom: "Taux", taux: true }, s: t }])!.liens[0].jour).toBeCloseTo(6) })
  it("un marché n'est jamais comparé à lui-même", () => { for (const s of ["NAS100", "EURUSD", "DXY", "AAPL"]) expect(liensDe(s).some((l) => l.sym === s)).toBe(false) })
})
const D: Donnees = {
  symbol: "NAS100", nom: "Nasdaq 100", decimals: 0, at: T, jv: { ecartPct: 3, z: 1.4, fiabilite: "bonne" }, themes: [], titres: [], manque: [],
  biais: { score: 0.4, label: "Haussier", macro: 0.5, technique: 0.4, position: 0, conflit: false, facteurs: [{ groupe: "macro", nom: "Fed", val: "baisses attendues", vote: 0.6, detail: "Des taux plus bas soutiennent les actions" }, { groupe: "macro", nom: "Taux réels", val: "2,1 %", vote: -0.5, detail: "Ils pèsent sur les valeurs de croissance" }] },
  marches: { date: "2026-12-29", jour: -0.2, n: 60, attendu: 0.3, ecart: -0.5, z: -1.1, r2: 0.5, rattrape: { n: 100, ok: 51 }, liens: [{ sym: "US10Y", nom: "Taux US 10 ans", taux: true, frere: false, corr: -0.5, corrAvant: -0.4, jour: 6, effet: -0.05, attendu: -0.3, accord: true, rompu: false }] },
  gex: { spot: 25000, asOf: T, label: "options Nasdaq 100", total: 2e9, murHaut: 25050, murBas: 24500, bascule: 24800, mouvement: 0.01, proxy: false },
  niveaux: { prix: 25000, atr: 300, zones: [{ bas: 25080, haut: 25120, force: 3, cote: 1, nom: "plus haut du mois" }] }, annonces: [{ at: T + 2 * 3_600_000, ccy: "USD", nom: "Confiance des ménages" }],
}
const F: FluxPublie = { m: "NAS100", t: T, prix: 25000, places: ["Hyperliquid"], etat: "reaction", cote: -1, phrase: "Les vendeurs réagissent", delta: 2e6, volume: 8e6, cvd: 3e6, pression: 0, reactions: [{ nom: "Absorption", cote: -1, t: T - 60_000, mesure: false, txt: "Les achats sont encaissés" }], setup: null, biais: null, smt: null }
describe("couches et bilan", () => {
  it("flux absent, trop vieux ou d'un autre marché : la réaction est manquante, jamais devinée", () => { for (const f of [null, { ...F, t: T - 5 * 60_000 }, { ...F, m: "XAUUSD" }]) { const r = couches(D, f, T).find((l) => l.id === "reaction")!; expect(r.cote).toBe(0); expect(r.faits).toEqual([]); expect(r.manque.length).toBe(1) } expect(bilan(couches(D, null, T)).phrase).toMatch(/pas mesuré/) })
  it("dit quand le flux va contre le fond", () => { const b = bilan(couches(D, F, T)); expect(b.cote).toBe(1); expect(b.phrase).toMatch(/contre lui/); expect(b.contre).toContain("Réaction") })
  it("tout est manquant : aucune conclusion", () => { const L = couches({ ...D, biais: null, marches: null, gex: null, niveaux: null, jv: null, annonces: [] }, null, T); expect(L.every((l) => l.cote === 0)).toBe(true); expect(bilan(L).cote).toBe(0) })
  it("chaque fait a une source", () => { for (const l of couches(D, F, T)) for (const f of l.faits) expect(f.source.length).toBeGreaterThan(2) })
})
describe("questions", () => {
  it("comprend le sens demandé", () => {
    expect(intention("Pourquoi le NAS100 ne monte-t-il pas alors que le contexte semble haussier ?")).toMatchObject({ type: "pourquoi", sens: 1, nie: true }); expect(intention("pk ça monte pas")).toMatchObject({ sens: 1, nie: true }); expect(intention("pourquoi l'or baisse")).toMatchObject({ sens: -1, nie: false }); expect(intention("Pourquoi il n'a pas chuté ?")).toMatchObject({ sens: -1 }); expect(intention("quels niveaux comptent").type).toBe("niveaux"); expect(intention("quels risques aujourd'hui").type).toBe("risques"); expect(intention("qu'est-ce qui manque avant d'agir").type).toBe("attendre"); expect(intention("fais le point").type).toBe("resume")
  })
  it("« ne monte pas » : observations, hypothèses classées, chacune réfutable", () => { const r = repond("Pourquoi NAS100 ne monte pas ?", D, F, T), h = r.hypotheses.map((x) => x.txt).join(" | "); expect(h).toMatch(/vendeur passif|absorb/i); expect(h).toMatch(/mur de calls/i); expect(h).toMatch(/annonce/i); expect(r.hypotheses.every((x) => x.appui && x.dement)).toBe(true); expect(r.observations.length).toBeGreaterThan(3); for (let i = 1; i < r.hypotheses.length; i++) expect(r.hypotheses[i].poids).toBeLessThanOrEqual(r.hypotheses[i - 1].poids) })
  it("corrige une question fausse", () => { const r = repond("Pourquoi NAS100 ne monte pas ?", { ...D, marches: { ...D.marches!, jour: 1.2 } }, null, T); expect(r.direct).toMatch(/En fait, il monte/); const b = repond("pourquoi il ne monte pas", { ...D, biais: { ...D.biais!, score: -0.5, label: "Baissier fort" } }, null, T); expect(b.direct).toMatch(/n'est pas haussier/) })
  it("sans données, le dit au lieu d'inventer", () => { const r = repond("pourquoi il baisse", { ...D, biais: null, marches: null, gex: null, niveaux: null, jv: null, annonces: [] }, null, T); expect(r.hypotheses).toEqual([]); expect(r.direct).toMatch(/ne trouve rien/); expect(r.manque.length).toBeGreaterThan(3) })
})
