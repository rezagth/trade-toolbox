import { describe, expect, it } from "vitest"
import { caseDe, Decoupe, ema, heikin, regroupeSeance, tailleAuto } from "@/lib/orderflow/barres"
import { nouvelleBarre, ajoute, type Bougie } from "@/lib/orderflow/calculs"
import { crt, fvgs, orderBlocks, smt, structure } from "@/lib/orderflow/structure"
import { bilan, etudie, issue, rejoue, type Ctx } from "@/lib/orderflow/strategie"

import { Moteur, inacheve, pieges } from "@/lib/orderflow/moteur"
import { MARCHE } from "@/lib/orderflow/marches"
import { Rejeu } from "@/lib/orderflow/rejeu"
import { analyzeChain, bsDelta, bsVannaCharm, type Opt } from "@/lib/terminal/options-calc"
import { gammaSurPrix, type OptionsApi } from "@/lib/orderflow/gamma"

const T0 = Date.parse("2026-12-15T15:00:00Z"), M = 60_000
const B = (t: number, o: number, h: number, l: number, c: number, v = 100): Bougie => ({ t, o, h, l, c, v, d: null })
const serie = (c: number[], t0 = T0, pas = 5 * M, m = 0.3) => c.map((x, i) => { const o = i ? c[i - 1] : x; return B(t0 + i * pas, o, Math.max(o, x) + m, Math.min(o, x) - m, x) })
const alea = (n: number, g = 5, d = 0) => { const r = () => (g = (g * 16807) % 2147483647) / 2147483647; let p = 100; return Array.from({ length: n }, () => (p += (r() - 0.5) * 1.2 + d)) }

describe("découpes", () => {
  const joue = (d: Decoupe, l: [number, number][]) => { l.forEach(([p, q], i) => d.trade({ t: T0 + i, p, q, s: i % 2 ? 1 : -1 })); return d.l }
  it("ticks et volume : la barre se ferme quand elle est pleine, rien n'est perdu", () => {
    const x: [number, number][] = Array.from({ length: 25 }, (_, i) => [100 + (i % 3), 10]); const a = joue(new Decoupe("ticks", 10, 1), x); expect(a.map((b) => b.n)).toEqual([10, 10, 5]); const v = joue(new Decoupe("volume", 100, 1), x); expect(v.map((b) => b.v)).toEqual([100, 100, 50]); expect(new Set(a.map((b) => b.t)).size).toBe(3)
  })
  it("range : aucune barre ne dépasse la distance", () => { const l = joue(new Decoupe("range", 5, 1), alea(400).map((p) => [Math.round((p - 100) * 5), 1])); expect(l.length).toBeGreaterThan(5); expect(Math.max(...l.map((b) => b.h - b.l))).toBeLessThanOrEqual(5); expect(l.reduce((s, b) => s + b.v, 0)).toBe(400) })
  it("renko : briques égales, deux tailles pour se retourner", () => { const l = joue(new Decoupe("renko", 10, 1), [[100, 1], [111, 1], [121, 1], [112, 1], [100, 1]]); const f = l.slice(0, -1); expect(f.map((b) => [b.o, b.c])).toEqual([[100, 110], [110, 120], [110, 100]]); expect(l.reduce((s, b) => s + b.v, 0)).toBe(5) })
  it("range depuis de petites barres : volume et delta gardés", () => { const d = new Decoupe("range", 3, 1); for (let k = 0; k < 6; k++) { const b = nouvelleBarre(T0 + k * 15000, 100 + k); ajoute(b, { p: 100 + k, q: 10, s: 1 }, 1); ajoute(b, { p: 102 + k, q: 4, s: -1 }, 1); d.barre(b) } expect(Math.round(d.l.reduce((s, b) => s + b.v, 0))).toBe(84); expect(Math.round(d.l.reduce((s, b) => s + b.d, 0))).toBe(36) })
  it("Heikin Ashi, moyenne mobile, taille de départ", () => { const h = heikin([B(0, 10, 14, 8, 12), B(1, 12, 16, 11, 15)]); expect(h[0]).toMatchObject({ o: 11, c: 11 }); expect(h[1]).toMatchObject({ o: 11, c: 13.5 }); expect(ema([1, 1, 1], 5)).toEqual([1, 1, 1]); expect(tailleAuto("ticks", 1, 0.1, [{ v: 1, n: 100 }])).toBe(200); expect(tailleAuto("range", 2, 0.1, [])).toBeCloseTo(2) })
  it("H4 calée sur 17 h à New York, été comme hiver", () => { expect(new Date(caseDe(T0, 4 * 3_600_000)).toISOString()).toBe("2026-12-15T14:00:00.000Z"); expect(new Date(caseDe(Date.parse("2026-07-15T15:00:00Z"), 4 * 3_600_000)).toISOString()).toBe("2026-07-15T13:00:00.000Z"); expect(regroupeSeance(serie(alea(96)), 14400).reduce((s, b) => s + b.v, 0)).toBe(9600) })
})

describe("structure", () => {
  it("première cassure contraire : MSS, puis BOS ; aucune cassure ne regarde le futur", () => {
    const p = [10, 9, 8, 9, 10, 9, 8, 7, 8, 9, 8, 7, 6, 7, 8, 9, 10, 11, 10, 9, 10, 11, 12, 13], b = serie(p, T0, 5 * M, 0.1), s = structure(b, 2), m = s.ev.filter((e) => e.type === "MSS"); expect(s.tendance).toBe(1); expect(m.length).toBe(1); expect(m[0].s).toBe(1); expect(s.ev.at(-1)).toMatchObject({ type: "BOS", s: 1 })
    for (let k = 8; k < b.length; k++) expect(structure(b.slice(0, k), 2).ev).toEqual(s.ev.filter((e) => e.i < k))
  })
  it("FVG : ouverte, touchée, morte", () => { const l = [B(0, 10, 11, 9, 11), B(1, 11, 15, 11, 15), B(2, 15, 16, 13, 16)]; expect(fvgs(l)[0]).toMatchObject({ bas: 11, haut: 13, s: 1, etat: "intacte" }); expect(fvgs([...l, B(3, 14, 14, 12, 13)])[0].etat).toBe("touchee"); expect(fvgs([...l, B(3, 14, 14, 10, 13)])[0].etat).toBe("morte") })
  it("order block : dernière bougie contraire, puis breaker une fois traversé", () => { const b = serie([10, 11, 12, 11, 10, 9, 10, 11, 12, 13, 14, 12, 9, 7, 6], T0, 5 * M, 0.1), z = orderBlocks(b, structure(b, 2).ev), ob = z.find((x) => x.genre === "OB" && x.s === 1)!; expect(ob.bas).toBeLessThan(9.1); expect(ob.etat).toBe("morte"); expect(z.some((x) => x.genre === "Breaker" && x.s === -1)).toBe(true) })
  const h1 = Date.parse("2026-12-15T14:00:00Z")
  it("CRT H1 : sweep du bas puis retour ; les deux bords pris : rien", () => {
    const ref = Array.from({ length: 12 }, (_, i) => B(h1 + i * 5 * M, 100, 102, 98, 100)), c = [B(h1 + 60 * M, 100, 100, 97, 97.5), B(h1 + 65 * M, 97.5, 99.5, 97.4, 99)]
    expect(crt([...ref, c[0]], 1, h1 + 65 * M)).toMatchObject({ cote: 1, ext: 97, reintegre: false }); expect(crt([...ref, ...c], 1, h1 + 70 * M)).toMatchObject({ cote: 1, reintegre: true, close: false, objectif: 102 }); expect(crt([...ref, ...c, B(h1 + 70 * M, 99, 103, 99, 101)], 1, h1 + 75 * M)).toBeNull()
    const suite = [...ref, ...c, ...Array.from({ length: 10 }, (_, i) => B(h1 + (70 + i * 5) * M, 99, 100, 98.5, 99.5)), B(h1 + 120 * M, 99.5, 100, 99, 100)]; expect(crt(suite, 1, h1 + 125 * M)).toMatchObject({ close: true, cote: 1, ext: 97 })
  })
  it("SMT : l'un casse, l'autre non ; marchés inverses pris en compte", () => {
    const a = serie([...Array.from({ length: 48 }, (_, i) => 100 + Math.sin(i / 4)), ...Array.from({ length: 12 }, (_, i) => 100 - i * 0.3)]), b = serie([...Array.from({ length: 48 }, (_, i) => 50 + Math.sin(i / 4)), ...Array.from({ length: 12 }, () => 50)])
    expect(smt(a, b, "GBP")).toMatchObject({ cote: 1, meneur: "ce marché" }); expect(smt(a, a, "x")).toBeNull(); expect(smt(a, a.map((x) => B(x.t, 200 - x.o, 200 - x.l, 200 - x.h, 200 - x.c)), "inv", true)).toBeNull()
  })
})

describe("setups", () => {
  const b5 = serie(alea(2600, 11)), ctx = (k: number, flux: Ctx["flux"] = null): Ctx => { const l = b5.slice(Math.max(0, k - 899), k + 1), t = b5[k].t + 5 * M, f = (T: number) => regroupeSeance(b5.slice(0, k + 1), T).filter((x) => x.t + T * 1000 <= t); return { t, b5: l, h1: f(3600), h4: f(14400), d1: f(86400), autre: null, flux } }
  it("sans flux, aucun setup n'est « complet »", () => { let n = 0; for (let k = 950; k < 2500; k += 3) for (const s of etudie(ctx(k))!.setups) { n++; expect(s.etat).not.toBe("complet"); if (s.stop != null && s.etat !== "rate") expect((b5[k].c - s.stop) * s.cote).toBeGreaterThan(0) } expect(n).toBeGreaterThan(100) })
  it("avec le flux, le setup sans flux devient complet, et seulement si le signal est du bon côté", () => {
    const sig = (cote: 1 | -1, t: number) => ["absorption", "divergence"].map((type) => ({ id: type, m: "X", t, type: type as "absorption", cote, p: 1, force: 1, txt: "Vu", u: 1 })), min = (d: number) => [{ ...nouvelleBarre(0, 1), v: 100, d }]; let vu = 0
    for (let k = 950; k < 2500; k++) { const s = etudie(ctx(k))!.setups.find((x) => x.etat === "sans flux"); if (!s) continue; vu++; const y = (c: 1 | -1) => etudie(ctx(k, { signaux: sig(c, b5[k].t), minutes: min(50 * c), pression: 0 }))!.setups.find((x) => x.cle === s.cle)!; expect(y(s.cote).etat).toBe("complet"); expect(y(-s.cote as 1).etat).not.toBe("complet"); if (vu > 5) break } expect(vu).toBeGreaterThan(2)
  })
  it("résultat : stop d'abord en cas de doute, expiration à 24 heures", () => { const e = { t: T0, cote: 1 as const, prix: 100, stop: 99, rr: 2 }; expect(issue(e, [B(T0, 100, 103, 98, 100)])!.r).toBe(-1); expect(issue(e, [B(T0, 100, 101, 99.5, 100), B(T0 + 5 * M, 100, 102, 99.5, 101)])!.r).toBe(2); expect(issue(e, [B(T0, 100, 101, 99.5, 100)])).toBeNull(); expect(issue(e, [B(T0 + 25 * 3_600_000, 100.5, 101, 99.5, 100)])!.r).toBeCloseTo(0.5) })
  it("sur un marché tiré au hasard, le test ne trouve pas d'avantage", async () => { const l = await rejoue(serie(alea(9000, 23)), null, { rr: 2, cout: 0.05 }), b = bilan("tous", l.map((x) => x.r!)); expect(b.n).toBeGreaterThan(40); expect(b.avis).not.toBe("utile"); expect(l.every((x) => x.tFin! >= x.t)).toBe(true) }, 60_000)
  it("bilan : prudence sous 30 cas", () => { expect(bilan("crt", Array(20).fill(2)).avis).toBe("court"); expect(bilan("crt", Array.from({ length: 60 }, (_, i) => (i % 2 ? 2 : -1))).avis).toBe("utile"); expect(bilan("crt", [2, -1, -1]).creux).toBe(2) })
})

describe("carnet suivi seconde par seconde", () => {
  const joue = (n: number, f: (k: number) => { b: [number, number][]; a: [number, number][]; tr?: [number, number, 1 | -1] }) => { const m = new Moteur(MARCHE.XAUUSD), s = m.source("T", "A", { vol24: 1 }); for (let k = 0; k < n; k++) { const x = f(k), t = T0 + k * 1000; s.carnet.remplace(x.b, x.a, t); m.onCarnet(s, t); if (x.tr) m.onTrade(s, { t: t + 5, p: x.tr[0], q: x.tr[1], s: x.tr[2] }); m.tic(t + 10) } return m }
  const N = (p: number, s: 1 | -1, q = 1000) => Array.from({ length: 20 }, (_, i) => [+(p + s * (0.1 * i + 0.1)).toFixed(1), q] as [number, number])
  it("un ordre retiré est un retrait, un ordre traité n'en est pas un", () => {
    const b = (q: number) => N(4300, -1).map(([p, v]) => [p, p === 4299.5 ? q : v] as [number, number]); const r = joue(2, (k) => ({ b: b(k ? 1000 : 9000), a: N(4300, 1) })); expect(r.liquidite[1].ret).toBe(8000)
    const e = joue(2, (k) => ({ b: b(k ? 1000 : 9000), a: N(4300, 1), ...(k ? { tr: [4299.5, 8000, -1] as [number, number, -1] } : {}) })); expect(e.liquidite[1]).toMatchObject({ ret: 0, ex: 8000 })
  })
  it("le prix qui bouge ne fait pas croire à des retraits hors de la profondeur publiée", () => { const m = joue(2, (k) => ({ b: N(4300 + k * 0.5, -1), a: N(4300 + k * 0.5, 1) })), l = m.liquidite[1]; expect(l.ret).toBeLessThan(2000) })
  it("signale un carnet qui se vide d'un côté", () => { const m = joue(130, (k) => ({ b: N(4300, -1, k < 125 ? 5000 : 500), a: N(4300, 1, 5000) })); expect(m.signaux.find((s) => s.type === "carnet")?.cote).toBe(-1) })
  it("enchère inachevée et traders piégés", () => { const b = nouvelleBarre(T0, 100); for (const [p, q, s] of [[100, 5, 1], [103, 50, 1], [103, 20, -1], [100, 9, -1]] as const) ajoute(b, { p, q, s }, 1); expect(inacheve(b, 1)).toEqual({ haut: true, bas: true }); expect(pieges(b, 1)).toEqual({ a: 50, v: 0 }) })
})
describe("replay", () => it("avance, recule, et ne montre jamais la suite", () => {
  const h = serie(alea(2000), T0, M), bs = Array.from({ length: 4000 }, (_, i) => { const b = nouvelleBarre(T0 + 60_000 * 900 + i * 15000, 100); ajoute(b, { p: 100 + (i % 5), q: 10, s: i % 2 ? 1 : -1 }, 1); return b }), src = new Moteur(MARCHE.US500), j = new Rejeu(src, bs, h, [{ id: "a", m: "US500", t: T0 + 1500 * M, type: "gros", cote: 1, p: 1, force: 1, txt: "", u: 1, r5: 2 }])
  j.va(T0 + 1400 * M); expect(j.m.barres.at(-1)!.t).toBeLessThan(T0 + 1400 * M); expect(j.m.hist.at(-1)!.t).toBeLessThan(T0 + 1400 * M); expect(j.m.signaux.length).toBe(0); const v = j.m.serie(300).reduce((s, b) => s + b.v, 0); expect(v).toBe(j.m.barres.length * 10)
  j.va(T0 + 1600 * M); expect(j.m.signaux[0].r5).toBeUndefined(); expect(j.m.serie(300).reduce((s, b) => s + b.v, 0)).toBe(j.m.barres.length * 10); const n = j.m.barres.length; j.va(T0 + 1300 * M); expect(j.m.barres.length).toBeLessThan(n)
}))
describe("vanna, charm et échéances", () => {
  it("identiques aux différences finies du delta", () => { const S = 100, K = 105, v = 0.2, T = 0.1, d = (iv: number, t: number) => bsDelta("C", S, K, t, iv, 0), g = bsVannaCharm(S, K, v, T); expect(g.vanna).toBeCloseTo((d(v + 1e-4, T) - d(v - 1e-4, T)) / 2e-4, 4); expect(g.charm).toBeCloseTo(-(d(v, T + 1e-5) - d(v, T - 1e-5)) / 2e-5, 3) })
  it("chaque échéance à part, et leur somme fait le total", () => {
    const now = Date.parse("2026-12-15T15:00:00Z"), o: Opt[] = ["2026-12-18", "2026-12-24"].flatMap((exp) => [90, 95, 100, 105, 110].flatMap((strike) => (["C", "P"] as const).map((type) => ({ exp, type, strike, iv: 0.2, oi: (100 + strike) * (type === "C" ? 2 : 1), vol: 5, delta: null, gamma: null, bid: 1, ask: 1.2 }))))
    const a = analyzeChain({ symbol: "X", spot: 100, iv30: 0.2, asOf: new Date(now).toISOString(), options: o }, now), g = gammaSurPrix(a as unknown as OptionsApi, 1000)!; expect(a.parEcheance.reduce((s, e) => s + e.total, 0)).toBeCloseTo(a.gex.total, 6); expect(g.echeances.length).toBe(2); expect(g.lignes[0]).toMatchObject({ p: 900, oiC: 760, volP: 10 }); expect(g.echeances.reduce((s, e) => s + e.part, 0)).toBeCloseTo(1)
  })
})
