import { describe, expect, it } from "vitest"
import { baisseMax, contributions, correlation, covariance, croyance, eventail, garch, kelly, marcheAvant, parMois, Phi, PhiInv, poids, regimes, resume, rng, rupture, sequentiel, sharpeDegonfle, sharpeDuHasard, simule, surapprentissage, tradesNecessaires, vol, type TradeR } from "@/lib/quant/calc"

const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r())
const jour = (i: number) => new Date(Date.UTC(2018, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
const tr = (r: number, i: number): TradeR => ({ r, entree: jour(i), sortie: jour(i + 2) })

describe("résultats en R", () => {
  it("compte les mois vides et la baisse maximale", () => {
    const t = [tr(2, 0), tr(-1, 40), tr(-1, 100)]
    expect(parMois(t, "2018-01-01", "2018-06-30").map((x) => x.r)).toEqual([2, -1, 0, -1, 0, 0])
    expect(baisseMax([2, -1, -1, 3]).max).toBe(2)
    const q = resume(t, "2018-01-01", "2018-06-30")
    expect(q.n).toBe(3); expect(q.total).toBe(0); expect(q.fp).toBe(1); expect(q.serie).toBe(2)
  })
  it("la loi normale et son inverse se répondent", () => { for (const p of [0.01, 0.2, 0.5, 0.9, 0.99]) expect(Phi(PhiInv(p))).toBeCloseTo(p, 4) })
})

describe("validation", () => {
  it("plus on essaie, plus le hasard fait bien", () => { expect(sharpeDuHasard(100, 0.01)).toBeGreaterThan(sharpeDuHasard(10, 0.01)); expect(sharpeDuHasard(100, 1)).toBeCloseTo(2.53, 1) })
  it("le hasard pur est repéré, un vrai avantage passe", () => {
    const r = rng(3), bruit = Array.from({ length: 40 }, () => Array.from({ length: 80 }, () => gauss(r)))
    const sr = bruit.map((x) => { const m = x.reduce((a, b) => a + b, 0) / 80; return m }), best = sr.indexOf(Math.max(...sr))
    expect(sharpeDegonfle(bruit[best], sr)!.dsr).toBeLessThan(0.9)
    expect(surapprentissage(bruit)!.pbo).toBeGreaterThan(0.25)
    const vrai = bruit.map((x, i) => (i === 7 ? x.map((v) => v + 0.9) : x))
    expect(surapprentissage(vrai)!.pbo).toBeLessThan(0.02)
    expect(surapprentissage(vrai)!.combinaisons).toBe(252)
    expect(sharpeDegonfle(vrai[7], vrai.map((x) => x.reduce((a, b) => a + b, 0) / 80))!.dsr).toBeGreaterThan(0.95)
  })
  it("la marche avant ne regarde jamais le futur", () => {
    // Réglage A excellent au début puis perdant, B l'inverse : la marche avant doit payer ce retournement
    const A = Array.from({ length: 700 }, (_, i) => tr(i < 350 ? 1 : -1, i * 3)), B = Array.from({ length: 700 }, (_, i) => tr(i < 350 ? -1 : 1, i * 3)), bruite = (l: TradeR[]) => l.map((t, i) => ({ ...t, r: t.r + (i % 3 - 1) * 0.4 }))
    const w = marcheAvant([bruite(A), bruite(B)], jour(0), jour(2100))
    expect(w.plis).toHaveLength(5); expect(w.plis[0].choix).toBe(0); expect(w.plis[2].choix).toBe(0); expect(w.plis[2].suite.esp!).toBeLessThan(0)
    for (const p of w.plis) expect(w.trades.filter((t) => t.entree >= p.de && t.entree < p.a).length).toBe(p.suite.n)
  })
})

describe("suivi en direct", () => {
  it("nombre de trades et test séquentiel", () => {
    expect(tradesNecessaires(0.1, 1)).toBe(619); expect(tradesNecessaires(-0.1, 1)).toBeNull()
    const r = rng(9), bon = Array.from({ length: 900 }, () => 0.25 + gauss(r)), nul = Array.from({ length: 900 }, () => gauss(r))
    expect(sequentiel(bon, 0.25, 1).verdict).toBe("avantage"); expect(sequentiel(nul, 0.25, 1).verdict).toBe("rien"); expect(sequentiel([0.1], 0.25, 1).verdict).toBe("continuer")
  })
  it("sans trade, la croyance reste celle du backtest réduite de moitié", () => { expect(croyance([], 0.2, 1).m).toBeCloseTo(0.1); expect(croyance(Array(500).fill(-0.2), 0.2, 1).pPos).toBeLessThan(0.05); expect(eventail(4, 0.1, 1)[4].m).toBeCloseTo(0.4) })
  it("la rupture se déclenche quand le robot décroche", () => { const r = rng(2), a = Array.from({ length: 150 }, () => 0.2 + gauss(r)); expect(rupture(a, 0.2, 1).alerte).toBe(false); expect(rupture([...a, ...Array(40).fill(-0.9)], 0.2, 1).alerte).toBe(true) })
})

describe("Monte-Carlo", () => {
  const rs = [...Array(40).fill(2), ...Array(60).fill(-1)]
  it("les probabilités somment à 1 et le risque pèse", () => {
    const c = { trades: 300, parJour: 2, objectif: 10, perteTotale: 10, perteJour: 5, suiveuse: false }
    const a = simule(rs, { ...c, risque: 0.5 }, 1200), b = simule(rs, { ...c, risque: 3 }, 1200)
    expect(a.reussi + a.perdu + a.encours).toBeCloseTo(1); expect(b.perdu).toBeGreaterThan(a.perdu); expect(a.bandes).toHaveLength(41); expect(a.bandes.every((x) => x.length === 5 && x[0] <= x[2] && x[2] <= x[4])).toBe(true)
    expect(a.jalons[0]).toBe(0); expect(a.jalons.at(-1)).toBe(300)
  })
  it("sans avantage, pas de Kelly ; sinon la valeur connue", () => { expect(kelly([1, -1.1])).toBe(0); expect(kelly(rs)).toBeCloseTo(0.1, 2) })
})

describe("portefeuille", () => {
  const C = [[0.04, 0.03, 0], [0.03, 0.09, 0], [0, 0, 0.01]]
  it("toutes les méthodes donnent des poids positifs de somme 1", () => { for (const m of ["egal", "inverse", "parite", "minimum", "diversifie"] as const) { const w = poids(C, m); expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5); expect(w.every((x) => x >= 0)).toBe(true) } })
  it("parité : contributions égales ; minimum : la plus basse volatilité", () => {
    const rc = contributions(C, poids(C, "parite")); for (const x of rc) expect(x).toBeCloseTo(1 / 3, 3)
    const v = vol(C, poids(C, "minimum")); for (const m of ["egal", "inverse", "parite", "diversifie"] as const) expect(v).toBeLessThanOrEqual(vol(C, poids(C, m)) + 1e-9)
  })
  it("corrélation de la covariance", () => { const a = [1, 2, 3, 4], k = correlation(covariance([a, a.map((x) => -2 * x)])); expect(k[0][1]).toBeCloseTo(-1) })
})

describe("volatilité et régimes", () => {
  const r = rng(12), x: number[] = [], vrai: boolean[] = []; let h = false
  for (let i = 0; i < 2000; i++) { if (r() < (h ? 0.04 : 0.01)) h = !h; vrai.push(h); x.push(gauss(r) * (h ? 0.025 : 0.007)) }
  it("deux régimes retrouvés", () => { const g = regimes(x)!; expect(g.calme.sd).toBeCloseTo(0.007, 3); expect(g.nerveux.sd).toBeGreaterThan(0.02); expect(vrai.filter((v, i) => v === g.agite[i] > 0.5).length / 2000).toBeGreaterThan(0.9) })
  it("GARCH stable et prévision qui revient vers la moyenne", () => { const g = garch(x)!; expect(g.alpha + g.beta).toBeLessThan(1); expect(Math.abs(g.prevision[19] - g.longue)).toBeLessThanOrEqual(Math.abs(g.demain - g.longue) + 1e-12) })
})
