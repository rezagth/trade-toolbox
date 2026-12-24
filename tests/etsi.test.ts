import { describe, expect, it } from "vitest"
import { bilan, candidats, cherche, effet, phrases, prepare, rejoue, valeurs, type Regles, type Source } from "@/lib/journal/etsi"
import { rng } from "@/lib/quant/calc"

let k = 0
/** Trade ouvert à `h` heures (UTC, hiver : Paris = +1) le jour `j`, durée en minutes. */
const T = (j: number, h: number, r: number | null, p: Partial<Source> & { duree?: number } = {}): Source => { const o = Date.UTC(2026, 0, 5 + j) + h * 3.6e6; const { duree = 30, ...q } = p; return { id: `${k++}`, symbol: "XAUUSD", side: "long", openTime: new Date(o).toISOString(), closeTime: new Date(o + duree * 6e4).toISOString(), net: (r ?? 0) * 100, r, compte: "a", ...q } }
const F = (s: Source[], R: Regles) => [...rejoue(prepare(s), R).f]
const fini = <T,>(g: Generator<number, T>) => { let x = g.next(); while (!x.done) x = g.next(); return x.value }

describe("rejouer une règle", () => {
  it("stop après 2 pertes : seulement le jour même, un gain remet à zéro, une sortie à zéro ne change rien", () => {
    expect(F([T(0, 8, -1), T(0, 9, -1), T(0, 10, 3), T(1, 8, 2)], { pertes: 2 })).toEqual([1, 1, 0, 1])
    expect(F([T(0, 8, -1), T(0, 9, 1), T(0, 10, -1), T(0, 11, 1)], { pertes: 2 })).toEqual([1, 1, 1, 1])
    expect(F([T(0, 8, -1), T(0, 9, 0.02), T(0, 10, -1), T(0, 11, 1)], { pertes: 2 })).toEqual([1, 1, 1, 0])
  })
  it("ne connaît pas l'avenir : une perte encore ouverte ne compte pas", () => { expect(F([T(0, 8, -1, { duree: 300 }), T(0, 9, -1, { duree: 300 }), T(0, 10, 1)], { pertes: 2 })).toEqual([1, 1, 1]) })
  it("un trade évité ne compte pas pour la suite", () => { expect(F([T(0, 8, -1), T(0, 9, -1), T(0, 10, 2)], { pertes: 2, exclus: { sens: ["Ventes"] } })).toEqual([1, 1, 0]); expect(F([T(0, 8, -1), T(0, 9, -1, { side: "short" }), T(0, 10, 2)], { pertes: 2, exclus: { sens: ["Ventes"] } })).toEqual([1, 0, 1]) })
  it("limites du jour, pause, un seul à la fois, heures", () => {
    const s = [T(0, 8, -1), T(0, 9, -1.2), T(0, 10, 1), T(0, 11, 2)]
    expect(F(s, { maxJour: 3 })).toEqual([1, 1, 1, 0]); expect(F(s, { perteJour: 2 })).toEqual([1, 1, 0, 0]); expect(F([T(0, 8, 2), T(0, 9, -1)], { gainJour: 2 })).toEqual([1, 0])
    expect(F(s, { pause: 60 })).toEqual([1, 0, 1, 1]); expect(F([T(0, 8, 1, { duree: 90 }), T(0, 9, 1), T(0, 10, 1)], { unSeul: true })).toEqual([1, 0, 1])
    expect(F(s, { heures: { de: 10 * 60, a: 12 * 60 } })).toEqual([0, 1, 1, 0]); expect(F([T(0, 22, 1), T(0, 12, 1), T(0, 1, 1)], { heures: { de: 22 * 60, a: 3 * 60 } })).toEqual([1, 0, 1])
  })
  it("risque divisé par deux après deux pertes, même le lendemain", () => { expect(F([T(0, 8, -1), T(0, 9, -1), T(1, 8, 2), T(1, 9, 1)], { moitie: true })).toEqual([1, 1, 0.5, 1]) })
  it("une case vide n'est jamais enlevée", () => { expect(F([T(0, 8, 1), T(0, 9, 1, { biais: "counter" })], { exclus: { biais: ["Contre le biais"] } })).toEqual([1, 0]) })
  it("sans heure de clôture, le trade est fermé avant le suivant", () => { expect(F([T(0, 8, -1, { closeTime: null }), T(0, 9, -1, { closeTime: null }), T(0, 10, 1)], { pertes: 2 })).toEqual([1, 1, 0]) })
})
describe("bilan", () => {
  it("total, creux, pire journée, dollars", () => { const P = prepare([T(0, 8, 2), T(0, 9, -1), T(1, 8, -1), T(1, 9, -1), T(2, 8, 1)]), b = bilan(P); expect(b).toMatchObject({ n: 5, total: 0, creux: 3, pireJour: -2, net: 0 }); expect(b.courbe).toEqual([0, 2, 1, 0, -1, 0]); expect(bilan(P, rejoue(P, { pertes: 1 }).f)).toMatchObject({ n: 4, total: 1, net: 100 }) })
  it("plafond de perte : seulement les grosses pertes", () => { const P = prepare([T(0, 8, -2.5), T(0, 9, -1.05), T(0, 10, 1)]), e = effet(P, { coupe: true }); expect(e.gain).toBeCloseTo(1.5); expect(e.apres.net).toBeCloseTo(-105); expect(e.hasard).toBeNull(); expect(e.plafond).toBeCloseTo(1.5); expect(effet(P, { maxJour: 2 }).plafond).toBeCloseTo(0); expect(effet(prepare([T(0, 8, null, { net: -300 }), T(0, 9, null, { net: -100 })]), { coupe: true }).gain).toBe(0) })
  it("sans stop, 1 R = la perte moyenne du compte", () => { const P = prepare([T(0, 8, null, { net: -50 }), T(0, 9, null, { net: 150 }), T(0, 10, null, { net: -500, compte: "b" }), T(0, 11, null, { net: 10, compte: "c" })]); expect(P.l.map((x) => x.v)).toEqual([-1, 3, -1, null]); expect(P).toMatchObject({ estimes: 3, sansValeur: 1 }) })
  it("repère les trades copiés sur plusieurs comptes", () => { expect(prepare([T(0, 8, 1), T(0, 8.01, 1, { compte: "b" }), T(0, 8.01, 1, { compte: "b", symbol: "EURUSD" })]).doublons).toBe(1) })
})
describe("hasard", () => {
  const serie = (n: number, f: (i: number, h: number) => number) => Array.from({ length: n }, (_, i) => { const h = 8 + (i % 4); return T(Math.floor(i / 4), h, f(i, h), { symbol: i % 2 ? "NAS100" : "XAUUSD" }) }), al = (g: number) => { const r = rng(g); return serie(200, () => (r() < 0.36 ? 2 : -1)) }
  it("reconnaît une vraie faiblesse, sur les deux moitiés", () => { const r = rng(3), P = prepare(serie(240, (_, h) => (r() < (h === 11 ? 0.08 : 0.42) ? 2 : -1))), e = effet(P, { maxJour: 3 }); expect(e.verdict).toBe("net"); expect(e.evites.n).toBe(60); expect(e.gain).toBeCloseTo(-e.evites.total); expect(e.moities[0] + e.moities[1]).toBeCloseTo(e.gain); const c = fini(cherche(P)); expect(c.lignes[0].regle).toEqual({ maxJour: 3 }); expect(c.lignes[0].verdict).toBe("net") })
  it("reconnaît une règle qui coûte, et les cas trop petits", () => { const P = prepare(serie(80, (_, h) => (h === 11 ? 2 : -0.5))); expect(effet(P, { maxJour: 3 }).verdict).toBe("coute"); expect(effet(P, {}).verdict).toBe("vide"); expect(effet(prepare([T(0, 8, -1), T(0, 9, -1), T(0, 10, -1)]), { pertes: 2 }).verdict).toBe("peu"); expect(fini(cherche(prepare([T(0, 8, 1)]))).lignes).toEqual([]) })
  it("sur du hasard, la recherche ne crie presque jamais victoire", () => { let faux = 0, seul = 0; for (let g = 1; g <= 40; g++) { const P = prepare(al(g)); if (fini(cherche(P, 100)).lignes.some((x) => x.verdict === "net")) faux++; if (effet(P, { pertes: 2 }, 100).verdict === "net") seul++ } expect(faux).toBeLessThanOrEqual(6); expect(seul).toBeLessThanOrEqual(4) }, 60_000)
  it("rapide sur un gros backtest", () => { const r = rng(9), P = prepare(serie(3000, () => (r() < 0.36 ? 2 : -1))), a = performance.now(); effet(P, { pertes: 2 }); const b = performance.now(); fini(cherche(P)); const c = performance.now(); expect(b - a).toBeLessThan(1500); expect(c - b).toBeLessThan(15_000) }, 60_000)
})
it("phrases et dimensions", () => { expect(phrases({ pertes: 2, heures: { de: 570, a: 1080 }, exclus: { jour: ["Vendredi"] } })).toEqual(["Stop après 2 pertes d'affilée", "Entrées de 9 h 30 à 18 h", "Sans « Vendredi » (jours)"]); const P = prepare([T(0, 8, 1), T(4, 8, 1)]); expect(valeurs(P).map((x) => x.dim)).toEqual(["jour"]); expect(candidats(P).length).toBe(22) })
