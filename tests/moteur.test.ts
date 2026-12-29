import { describe, expect, it } from "vitest"
import { lisse, chocCourbe, couru, defautImplicite, forward, prix, rendement, rendementPire, sensibilites, zeroCoupon } from "@/lib/moteur/taux-calc"
import { echeances, PRODUITS, raffinage, structure } from "@/lib/moteur/futures-calc"
import { acp, betaInc, choisitLambda, contagion, marcheAvant, mco, modeleVar, penalisee, pFisher, propres, pStudent, stressInverse, cov } from "@/lib/moteur/econo-calc"
import { hypotheses, lbo, monteCarlo, projette, sensibilite, sommeParties, valorise, wacc, type Base } from "@/lib/moteur/modele-calc"
import { cherche, compare, controle, revisions, type Doc } from "@/lib/moteur/donnees-calc"
import { rng } from "@/lib/terminal/quant-calc"

describe("obligations", () => {
  it("prix et rendement se répondent ; au pair, coupon = rendement", () => { expect(prix(5, 10, 5)).toBeCloseTo(100, 8); expect(prix(6, 10, 8)).toBeCloseTo(86.4097, 3); expect(rendement(6, 10, 86.4097)).toBeCloseTo(8, 3); expect(couru(6, 9.75)).toBeCloseTo(1.5) })
  it("sensibilités : zéro-coupon, et vérification par petites variations", () => {
    expect(sensibilites(0, 10, 4).macaulay).toBeCloseTo(10); const s = sensibilites(4, 10, 4.2), u = prix(4, 10, 4.21), d = prix(4, 10, 4.19)
    expect(s.dv01).toBeCloseTo((d - u) / 2, 5); expect(s.convexite).toBeCloseTo((u + d - 2 * s.prix) / (s.prix * 0.0001 ** 2), 0); expect(sensibilites(6, 2, 6).macaulay).toBeCloseTo(1.9143, 3)
  })
  it("courbe plate : zéros et forwards égaux ; la courbe zéro redonne le pair", () => {
    const z = zeroCoupon([{ t: 0.5, y: 4 }, { t: 30, y: 4 }]); expect(z[59].z).toBeCloseTo(4); expect(forward(z, 5, 10)).toBeCloseTo(4)
    const p = [{ t: 0.5, y: 3 }, { t: 10, y: 5 }, { t: 30, y: 5.5 }], c = zeroCoupon(p), v = Array.from({ length: 20 }, (_, i) => (i === 19 ? 102.5 : 2.5) * c[i].df).reduce((a, b) => a + b, 0); expect(v).toBeCloseTo(100, 8); expect(forward(c, 2, 3)!).toBeGreaterThan(c[3].z); expect(forward(c, 3, 3)).toBeNull()
  })
  it("lissage : passe par les nœuds, pas de faux pic de forward", () => { const p = [{ t: 0.5, y: 3.9 }, { t: 2, y: 3.62 }, { t: 5, y: 3.8 }, { t: 10, y: 4.2 }, { t: 20, y: 4.75 }, { t: 30, y: 4.82 }], f = lisse(p); for (const x of p) expect(f(x.t)).toBeCloseTo(x.y, 10); const z = zeroCoupon(p), fw = Array.from({ length: 28 }, (_, i) => forward(z, i + 1, i + 2)!); expect(Math.max(...fw.slice(1).map((v, i) => Math.abs(v - fw[i])))).toBeLessThan(0.6) })
  it("rappel, choc de courbe, défaut", () => { expect(rendementPire(8, 10, 108, [{ t: 3, prix: 102 }])).toBeCloseTo(rendement(8, 3, 108, 2, 102)); const k = chocCourbe(4, 10, [{ t: 0.5, y: 4 }, { t: 30, y: 4 }], () => 100); expect(k.avant).toBeCloseTo(100); expect(k.apres).toBeCloseTo(prix(4, 10, 5), 6); expect(defautImplicite(300, 5)).toBeCloseTo(1 - Math.exp(-0.25)) })
})
describe("contrats à terme", () => {
  const now = new Date("2026-12-29T00:00:00Z")
  it("codes d'échéance", () => { expect(echeances(PRODUITS[0], 3, now).map((x) => x.ticker)).toEqual(["CLG27.NYM", "CLH27.NYM", "CLJ27.NYM"]); expect(echeances(PRODUITS.find((p) => p.id === "GC")!, 2, now).map((x) => x.ticker)).toEqual(["GCG27.CMX", "GCJ27.CMX"]) })
  it("déport et portage", () => { const s = structure([{ ym: "2027-02", prix: 80 }, { ym: "2027-03", prix: 79 }, { ym: "2028-02", prix: 70 }])!; expect(s.forme).toBe("déport"); expect(s.pente).toBeCloseTo(-12.5); expect(s.portage).toBeCloseTo((80 / 79 - 1) * 1200); expect(structure([])).toBeNull() })
  it("marge 3-2-1", () => { const m = raffinage(79, 2.45, 3.14)!; expect(m.essence).toBeCloseTo(23.9); expect(m.m321).toBeCloseTo((2 * 102.9 + 131.88) / 3 - 79); expect(raffinage(null, 1, 1)).toBeNull() })
})
describe("économétrie", () => {
  const g = rng(1), N = () => Math.sqrt(-2 * Math.log(1 - g())) * Math.cos(2 * Math.PI * g()), n = 400, X = [0, 1, 2, 3].map(() => Array.from({ length: n }, N)), y = X[0].map((v, t) => 1 + 2 * v - X[1][t] + 0.5 * N())
  it("lois connues", () => { expect(pStudent(2.086, 20)).toBeCloseTo(0.05, 3); expect(pFisher(4.35, 1, 20)).toBeCloseTo(0.05, 3); expect(betaInc(0.5, 2, 2)).toBeCloseTo(0.5) })
  it("MCO retrouve les coefficients ; Lasso annule l'inutile", () => {
    const m = mco(X, y); expect(m.b[0]).toBeCloseTo(1, 1); expect(m.b[1]).toBeCloseTo(2, 1); expect(m.b[2]).toBeCloseTo(-1, 1); expect(m.p[1]).toBeLessThan(1e-6); expect(m.r2).toBeGreaterThan(0.9)
    const l = penalisee(X, y, 0.1, "lasso").poids; expect(l[2]).toBe(0); expect(l[3]).toBe(0); expect(l[0]).toBeGreaterThan(0.7); const r = penalisee(X, y, 0, "ridge"); expect(r.prevoit([1, 1, 0, 0])).toBeCloseTo(m.b[0] + m.b[1] + m.b[2], 1)
  })
  it("hors échantillon : fort si le lien existe, nul ou négatif sinon", () => { const f = (a: number[][], b: number[]) => { const m = mco(a, b); return (x: number[]) => m.b[0] + x.reduce((s, v, j) => s + v * m.b[j + 1], 0) }; expect(marcheAvant(X, y, f)!).toBeGreaterThan(0.9); expect(marcheAvant(X.slice(2), y, f)!).toBeLessThan(0.05); expect(choisitLambda(X, y, "lasso")).toBeLessThanOrEqual(0.05) })
  it("VAR : Granger dans le bon sens, réponse au choc", () => { const a = [0], b = [0]; for (let t = 1; t < 600; t++) { a.push(0.5 * a[t - 1] + N()); b.push(0.8 * a[t - 1] + 0.2 * b[t - 1] + N()) } const v = modeleVar([a, b], 1, 4); expect(v.granger[1][0]!.p).toBeLessThan(0.001); expect(v.granger[0][1]!.p).toBeGreaterThan(0.01); expect(v.irf[1][1][0]).toBeCloseTo(0.8, 0); expect(v.irf[0][0][1]).toBe(0) })
  it("ACP : un facteur commun, parts qui somment à 1", () => { const c = X[0], p = acp([0, 1, 2].map((k) => c.map((v, t) => v + 0.2 * X[k + 1 > 3 ? 3 : k + 1][t]))); expect(p[0].part).toBeGreaterThan(0.9); expect(p.reduce((s, x) => s + x.part, 0)).toBeCloseTo(1); expect(propres([[2, 1], [1, 2]]).map((x) => +x.val.toFixed(6))).toEqual([3, 1]) })
  it("stress inversé : le choc fait bien perdre la somme demandée, au plus court", () => { const b = [0.6, 0.4], s = stressInverse(X.slice(0, 2), b, 10)!; expect(s.choc[0] * b[0] + s.choc[1] * b[1]).toBeCloseTo(-10); expect(s.distance).toBeCloseTo(10 / Math.sqrt(0.36 * cov(X[0], X[0]) + 0.16 * cov(X[1], X[1]) + 0.48 * cov(X[0], X[1]))); expect(contagion(X[0], [{ sym: "A", r: X[0] }])[0].crise).toBeCloseTo(1) })
})
describe("modèle d'entreprise", () => {
  const b: Base = { revenue: 1000, opMargin: 0.2, tax: 0.21, da: 50, capex: 60, sbc: 10, cash: 100, debt: 200, equity: 500, ppe: 300, nwc: 80, shares: 100, price: 20, ebitda: 250 }, H = hypotheses(b, { cagr: 0.06, rf: 0.04, beta: 1.1, dividende: 0.3, rachats: 0.2 }), h = H.central
  it("le bilan reste équilibré chaque année, dans les trois scénarios", () => { for (const x of Object.values(H)) for (const a of projette(b, { ...x, emprunt: 0.05 })) expect(Math.abs(a.equilibre)).toBeLessThan(1e-6) })
  it("revenu résiduel et dividendes : même valeur (identité comptable)", () => { const A = projette(b, h), ke = 0.09; let cp = b.equity, ri = b.equity, dv = 0; for (const a of A) { ri += (a.net - ke * cp) / 1.09 ** a.an; dv += (a.net - (a.cp - cp)) / 1.09 ** a.an; cp = a.cp } expect(dv + cp / 1.09 ** A.length).toBeCloseTo(ri, 6) })
  it("cas à la main : rente perpétuelle", () => { const s: Base = { ...b, da: 0, capex: 0, sbc: 0, debt: 0, cash: 0, nwc: 0 }, x = { ...h, g1: 0, g2: 0, gT: 0, marge: 0.2, impot: 0.21, da: 0, capex: 0, bfr: 0, sbc: 0 }; expect(valorise(s, x, 0.1).fcff!).toBeCloseTo((1000 * 0.2 * 0.79) / 0.1 / 100, 6) })
  it("coût du capital, sens des sensibilités, scénarios ordonnés", () => {
    const w = wacc(b, h); expect(w.ke).toBeCloseTo(0.04 + 1.1 * 0.045); expect(w.wacc).toBeLessThan(w.ke); const s = sensibilite(b, h, "taux").v; expect(s[0][2]!).toBeGreaterThan(s[4][2]!); expect(s[2][4]!).toBeGreaterThan(s[2][0]!); expect(s[2][2]!).toBeCloseTo(valorise(b, h).fcff!)
    expect(valorise(b, H.prudent).fcff!).toBeLessThan(valorise(b, h).fcff!); expect(valorise(b, H.optimiste).fcff!).toBeGreaterThan(valorise(b, h).fcff!)
  })
  it("Monte Carlo centré sur le cas central, LBO et somme des parties", () => { const m = monteCarlo(b, h, { croissance: 0.02, marge: 0.02, wacc: 0.007 }), v = valorise(b, h).fcff!; expect(Math.abs(m.p50! / v - 1)).toBeLessThan(0.05); expect(m.p10!).toBeLessThan(m.p90!); expect(monteCarlo(b, h, { croissance: 0, marge: 0, wacc: 0 }, 5).p50).toBeCloseTo(v); const l = lbo(b, h, { prime: 0.2, levier: 4, taux: 0.08, ans: 5 })!; expect(l.dette).toBe(1000); expect(l.mult).toBeCloseTo((1 + l.tri!) ** 5); expect(sommeParties([{ nom: "A", base: 100, multiple: 10 }], b)).toBe(9) })
})
describe("données", () => {
  const s = Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), value: 100 + Math.sin(i) }))
  it("contrôle : trou, valeur aberrante, retard", () => { const ok = controle(s, Date.parse("2026-03-02"))!; expect(ok.note).toBe(100); expect(ok.frequence).toBe("quotidienne"); const k = controle([...s.slice(0, 20), ...s.slice(40).map((p, i) => (i === 5 ? { ...p, value: 500 } : p))], Date.parse("2026-06-01"))!; expect(k.nTrous).toBe(1); expect(k.nAberrantes).toBe(2); expect(k.retard).toBe(true); expect(k.note).toBeLessThan(70) })
  it("révisions et fournisseurs", () => { const r = revisions([{ date: "a", value: 100 }, { date: "b", value: 50 }], [{ date: "a", value: 102 }, { date: "b", value: 50 }]); expect(r.revises).toBe(1); expect(r.moyen).toBeCloseTo(1); expect(compare(s, s.map((p) => ({ ...p, value: p.value / 1.01 })))!.median).toBeCloseTo(1) })
  it("recherche en français dans des textes anglais, source officielle d'abord", () => { const d: Doc[] = [{ id: "1", type: "Actualité", titre: "Gold hits record", texte: "", source: "Blog" }, { id: "2", type: "Étude", titre: "Gold and real rates", texte: "", source: "Fed (notes)" }, { id: "3", type: "Pays", titre: "France", texte: "dette", source: "FMI" }]; expect(cherche(d, "pourquoi l'or monte ?").map((x) => x.id)).toEqual(["2", "1"]); expect(cherche(d, "dette de la France")[0].id).toBe("3"); expect(cherche(d, "le la")).toEqual([]) })
})
