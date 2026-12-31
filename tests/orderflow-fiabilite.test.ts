import { describe, expect, it } from "vitest"
import type { Bougie } from "@/lib/orderflow/calculs"
import { accordCme, fiabilite, ouvert } from "@/lib/orderflow/fiabilite"
import { gammaSurPrix, paquets, type OptionsApi } from "@/lib/orderflow/gamma"
import { MARCHE } from "@/lib/orderflow/marches"
import { Moteur } from "@/lib/orderflow/moteur"
import { zonesHautes } from "@/lib/orderflow/structure"

const T = (s: string) => Date.parse(s), H4 = 4 * 3_600_000, J = 86_400_000
const B = (t: number, l: number, h: number): Bougie => ({ t, o: l, h, l, c: h, v: 1, d: null })

describe("zones H4, D, W, M", () => {
  const t0 = T("2026-12-14T14:00:00Z"), h4 = [B(t0, 10, 11), B(t0 + H4, 11, 15), B(t0 + 2 * H4, 13, 16)], fin = t0 + 3 * H4
  it("un FVG n'existe qu'à la clôture de la troisième bougie", () => {
    expect(zonesHautes(h4, [], [], fin - 1)).toEqual([])
    expect(zonesHautes(h4, [], [], fin)[0]).toMatchObject({ tf: "H4", bas: 11, haut: 13, s: 1, etat: "intacte", des: fin })
  })
  it("le prix récent le touche, puis le comble et il disparaît", () => {
    expect(zonesHautes(h4, [], [B(fin, 12, 14)], fin + 60_000)[0].etat).toBe("touchee"); expect(zonesHautes(h4, [], [B(fin, 10.5, 14)], fin + 60_000)).toEqual([])
  })
  it("jour, semaine et mois viennent des bougies du jour, même datées de la veille au soir (été à Londres)", () => {
    const js: Bougie[] = []; let p = 100
    for (let t = T("2026-05-31T23:00:00Z"); t < T("2026-09-15T00:00:00Z"); t += J) { const d = new Date(t + J / 24).getUTCDay(); if (d === 6 || d === 0) continue; js.push(B(t, p, p + 1)); p += 3 }
    const z = zonesHautes([], js, [], T("2026-09-15T12:00:00Z")); expect([...new Set(z.map((x) => x.tf))].sort()).toEqual(["D", "M", "W"])
    const m = z.filter((x) => x.tf === "M"); expect(m.length).toBe(1); expect(new Date(m[0].t).toISOString().slice(0, 10)).toBe("2026-08-01"); expect(m[0].des).toBe(T("2026-09-01T00:00:00Z"))
    expect(z.filter((x) => x.tf === "W").every((x) => new Date(x.t).getUTCDay() === 1)).toBe(true)
  })
})

describe("fiabilité des données", () => {
  it("horaires du CME, pause du soir, week-end, 1er janvier", () => {
    const o = (s: string) => ouvert("XAUUSD", T(s))
    expect([o("2026-12-15T15:00:00Z"), o("2026-12-15T22:30:00Z"), o("2026-12-15T23:30:00Z"), o("2026-12-19T15:00:00Z"), o("2026-12-20T22:00:00Z"), o("2026-12-20T23:30:00Z")]).toEqual([true, false, true, false, false, true])
    expect([o("2026-12-31T20:00:00Z"), o("2026-12-31T23:30:00Z"), o("2027-01-01T15:00:00Z"), o("2027-01-04T15:00:00Z")]).toEqual([true, false, false, true]); expect(ouvert("BTCUSD", T("2027-01-02T15:00:00Z"))).toBe(true)
  })
  it("accord avec le CME : suivi, contraire, trop court", () => {
    const t0 = T("2026-12-15T15:00:00Z"), p = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 3) + Math.cos(i)), ici = p.map((c, i) => ({ ...B(t0 + i * 60_000, c, c), c })), cme = (f: (x: number) => number, n = 60) => p.slice(0, n).map((c, i) => [t0 / 1000 + i * 60, 0, 0, 0, f(c), 1])
    expect(accordCme(ici, cme((x) => x * 1.01))).toBeCloseTo(1, 3); expect(accordCme(ici, cme((x) => 200 - x))!).toBeLessThan(-0.9); expect(accordCme(ici, cme((x) => x, 15))).toBeNull()
  })
  it("bonne quand ça échange, faible quand c'est vide ou fermé", () => {
    const joue = (fin: number, parMinute: number) => { const m = new Moteur(MARCHE.XAUUSD), s = m.source("Test", "OR"); s.etat = "direct"; for (let t = fin - 10 * 60_000; t < fin; t += 60_000 / parMinute) { m.onTrade(s, { t, p: 2600 + Math.sin(t / 1e5), q: 1000, s: 1 }); s.dernier = t } s.etat = "direct"; return m }
    const t = T("2026-12-15T15:00:00Z"); expect(fiabilite(joue(t, 30), t, 0.95)!.nom).toBe("bonnes"); expect(fiabilite(joue(t, 30), t, 0.5)!.nom).toBe("moyennes"); expect(fiabilite(joue(t, 2), t, 0.95)!.nom).toBe("faibles")
    const w = T("2026-12-19T15:00:00Z"); expect(fiabilite(joue(w, 30), w, null)).toMatchObject({ nom: "faibles" }); expect(fiabilite(new Moteur(MARCHE.XAUUSD), t, null)!.nom).toBe("faibles")
  })
})

describe("calls et puts par prix", () => {
  const api = (oi: boolean, inverse = false): OptionsApi => ({ spot: 100, asOf: "2026-12-15T15:00:00Z", proxy: { cboe: "X", label: "x", inverse }, gex: { total: 1, callWall: 110, putWall: 90, flip: null, strikes: [90, 100, 101, 110].map((k) => ({ k, call: 0, put: 0, net: 0, oiC: oi ? k : 0, oiP: oi ? 5 : 0, volC: 7, volP: 3 })) } })
  it("regroupe les prix serrés sans perdre de contrats", () => { const g = gammaSurPrix(api(true), 1000)!, r = paquets(g, 0, 2000, 20); expect(r.quoi).toBe("contrats ouverts"); expect(r.l.map((x) => [Math.round(x.p), x.calls, x.puts])).toEqual([[900, 90, 5], [1005, 201, 10], [1100, 110, 5]]) })
  it("sans contrats ouverts : volume du jour ; actif inverse : calls et puts échangés", () => { expect(paquets(gammaSurPrix(api(false), 1000)!, 0, 2000, 1)).toMatchObject({ quoi: "volume du jour", l: [{ calls: 7, puts: 3 }, {}, {}, {}] }); expect(paquets(gammaSurPrix(api(true, true), 1000)!, 0, 2000, 1).l.every((x) => x.calls === 5)).toBe(true) })
})
