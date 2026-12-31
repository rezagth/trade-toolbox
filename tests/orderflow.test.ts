import { describe, expect, it, vi } from "vitest"
import { ajoute, Carnet, debutSeance, desequilibres, empiles, fusionne, grossit, nouvelleBarre, profilBougies, regroupe, vwap, wilson, zoneDeValeur, type Bougie, type Cellule } from "@/lib/orderflow/calculs"
import { CarnetSuivi, choisitActifs } from "@/lib/orderflow/flux"
import { gammaSurPrix, regime, type OptionsApi } from "@/lib/orderflow/gamma"
import { lit, preuves, rayonX } from "@/lib/orderflow/lecture"
import { MARCHE } from "@/lib/orderflow/marches"
import { Moteur, NH, type Signal } from "@/lib/orderflow/moteur"
import { pointsDeLiquidite, suit, type Point } from "@/lib/orderflow/niveaux"

const T0 = Date.parse("2026-12-15T15:00:00Z") // mardi, 10 h à New York
const cel = (o: Record<number, Cellule>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v] as [number, Cellule]))

describe("barres et footprint", () => {
  it("range chaque transaction du bon côté et suit le delta", () => {
    const b = nouvelleBarre(T0, 100)
    ajoute(b, { p: 100, q: 10, s: 1 }, 1); ajoute(b, { p: 101, q: 4, s: -1 }, 1); ajoute(b, { p: 101, q: 6, s: 1 }, 1); ajoute(b, { p: 99, q: 30, s: -1 }, 1)
    expect([b.o, b.h, b.l, b.c]).toEqual([100, 101, 99, 99]); expect(b.v).toBe(50); expect(b.d).toBe(-18); expect(b.dMax).toBe(12); expect(b.dMin).toBe(-18)
    expect(b.cel.get(101)).toEqual([4, 6]); expect(b.cel.get(99)).toEqual([30, 0])
  })
  it("regroupe sans perdre ni volume ni delta, et sans toucher aux barres d'origine", () => {
    const l = [0, 15, 30, 45, 60].map((s, k) => { const b = nouvelleBarre(T0 + s * 1000, 100 + k); ajoute(b, { p: 100 + k, q: 5, s: k % 2 ? -1 : 1 }, 1); return b })
    const r = regroupe(l, 60); expect(r.length).toBe(2); expect(r[0].v).toBe(20); expect(r[0].d).toBe(0); expect([r[0].o, r[0].h, r[0].c]).toEqual([100, 103, 103])
    fusionne(r[0], l[4]); expect(l[0].v).toBe(5); expect(l[0].cel.get(100)).toEqual([0, 5])
  })
  it("réunit des lignes voisines", () => expect(grossit(cel({ 10: [1, 2], 11: [3, 4], 12: [5, 6] }), 2)).toEqual(new Map([[5, [4, 6]], [6, [5, 6]]])))
  it("repère les déséquilibres en diagonale et leurs empilements", () => {
    const c = cel({ 10: [5, 5], 11: [5, 40], 12: [6, 50], 13: [4, 60], 14: [50, 1] }), d = desequilibres(c, 3, 2)
    expect(d.filter((x) => x.s === 1).map((x) => x.i)).toEqual([11, 12, 13]); expect(empiles(d)).toEqual([{ bas: 11, haut: 13, s: 1 }])
  })
})

describe("profils et statistiques", () => {
  it("zone de valeur : 70 % du volume autour du prix le plus traité", () => {
    const z = zoneDeValeur(new Map([[1, 5], [2, 10], [3, 50], [4, 25], [5, 10]]))!
    expect(z).toEqual({ poc: 3, bas: 3, haut: 4, total: 100 })
    expect(zoneDeValeur(new Map())).toBeNull()
    expect(zoneDeValeur(new Map([[1, 50], [900, 50]]))!.total).toBe(100) // prix espacés : pas de boucle sans fin
  })
  it("répartit le volume d'une bougie sur ses prix", () => { const p = profilBougies([{ h: 12, l: 10, v: 30 }], 1); expect([...p.values()]).toEqual([10, 10, 10]) })
  it("prix moyen pondéré", () => expect(vwap([{ h: 10, l: 10, c: 10, v: 1 }, { h: 20, l: 20, c: 20, v: 3 }])!.v).toBe(17.5))
  it("ne conclut rien d'un petit échantillon", () => { const [a, b] = wilson(7, 10); expect(a).toBeLessThan(0.5); expect(b).toBeGreaterThan(0.85) })
  it("la séance commence à 17 h à New York, été comme hiver", () => {
    expect(new Date(debutSeance(T0)).toISOString()).toBe("2026-12-14T22:00:00.000Z")
    expect(new Date(debutSeance(Date.parse("2026-07-15T21:30:00Z"))).toISOString()).toBe("2026-07-15T21:00:00.000Z")
  })
})

describe("choix des contrats", () => {
  const a = (coin: string, prix: number, vol: number) => ({ coin, prix, vol })
  it("prend le contrat au bon prix et au plus gros volume, pas un homonyme", () => {
    const l = [a("SPX", 0.4, 9e9), a("km:US500", 6880, 5e6), a("xyz:SP500", 6890, 8e7), a("abc:US500", 689, 1e9)]
    expect(choisitActifs(MARCHE.US500, l, 6890).map((x) => x.coin)).toEqual(["xyz:SP500", "km:US500"])
    expect(choisitActifs(MARCHE.US500, l).map((x) => x.coin)).toEqual(["xyz:SP500", "km:US500"])
    expect(choisitActifs(MARCHE.XAUUSD, [a("xyz:GOLD", 4300, 1), a("GOLD", 4300, 5)], 4310).map((x) => x.coin)).toEqual(["xyz:GOLD"])
  })
})

describe("carnet Binance", () => {
  const src = () => { const m = new Moteur(MARCHE.XAUUSD); return m.source("Binance", "XAUUSDT") }
  it("applique les modifications dans l'ordre et repart d'une photo si un numéro manque", async () => {
    const s = src(); let photos = 0
    const c = new CarnetSuivi(async () => { photos++; return { lastUpdateId: 100, bids: [["10", "1"]], asks: [["11", "2"]] } }, s, () => {})
    const e = (U: number, u: number, pu: number, b: string[][] = [], a: string[][] = []) => c.recoit({ U, u, pu, b, a, E: T0 })
    const p = e(95, 101, 94, [["9", "3"]]); void e(102, 103, 101, [["10", "0"]]); await p
    expect(photos).toBe(1); expect([...s.carnet.achats]).toEqual([[9, 27]]); expect([...s.carnet.ventes]).toEqual([[11, 22]])
    await e(104, 105, 103, [], [["11", "1"]]); expect(s.carnet.ventes.get(11)).toBe(11)
    await e(200, 201, 199); expect(c.pret).toBe(false)
  })
  it("meilleur achat et meilleure vente", () => { const c = new Carnet(); c.remplace([[9, 1], [10, 1]], [[12, 1], [11, 1]], 0); expect(c.meilleur()).toEqual([10, 11]); c.change([[10, 0]], [], 1); expect(c.meilleur()).toEqual([9, 11]) })
})

describe("gamma ramené au prix suivi", () => {
  const gex = { total: 5, callWall: 110, putWall: 90, flip: 98, strikes: [{ k: 90, call: 0, put: -3, net: -3 }, { k: 110, call: 5, put: 0, net: 5 }] }
  it("met les prix d'exercice à l'échelle", () => { const g = gammaSurPrix({ spot: 100, asOf: "2026-12-15T15:00:00Z", gex } as OptionsApi, 4000)!; expect([g.murHaut, g.murBas, g.bascule]).toEqual([4400, 3600, 3920]); expect(regime(g, 4000)).toBe("freine"); expect(regime(g, 3900)).toBe("accelere"); expect(regime({ ...g, total: -5 }, 4000)).toBe("accelere"); expect(regime({ ...g, total: -5 }, 3900)).toBe("freine"); expect(regime({ ...g, total: -5, bascule: null }, 1)).toBe("accelere") })
  it("échange les côtés pour un ETF de sens inverse", () => { const g = gammaSurPrix({ spot: 100, asOf: "2026-12-15T15:00:00Z", gex, proxy: { cboe: "FXY", label: "", inverse: true } } as OptionsApi, 150)!; expect(g.murHaut).toBeCloseTo(166.67, 1); expect(g.murBas).toBeCloseTo(136.36, 1); expect(g.lignes[0].p).toBeLessThan(g.lignes[1].p) })
})

const bougie = (t: number, o: number, h: number, l: number, c: number): Bougie => ({ t, o, h, l, c, v: 1000, d: null })
describe("points de liquidité", () => {
  it("un niveau traversé puis refusé est pris ; s'il tient au-delà, il est accepté", () => {
    const n = (): Point => ({ id: "x", nom: "Haut", p: 100, type: "haut", force: 3, t: 0, etat: "intact" })
    const a = n(); expect(suit(a, { t: 60_000, h: 99, l: 98, c: 99 })).toBeNull(); expect(suit(a, { t: 120_000, h: 101, l: 98, c: 99 })).toBe("prise"); expect(a.etat).toBe("pris"); expect(a.ext).toBe(101)
    const b = n(); for (let k = 0; k < 20; k++) suit(b, { t: k * 60_000, h: 103, l: 101, c: 102 }); expect(b.etat).toBe("accepte")
  })
  it("trouve la veille, l'Asie et la bougie H4 précédente", () => {
    const l: Bougie[] = []; for (let t = T0 - 40 * 3_600_000; t < T0; t += 60_000) { const x = 100 + Math.sin(t / 7e6) * 3 + (Math.floor(t / 60_000) % 7) * 0.01; l.push(bougie(t, x, x + 0.1, x - 0.1, x)) }
    const p = pointsDeLiquidite(l, T0), noms = p.map((x) => x.nom).join("|"); expect(noms).toMatch(/veille/); expect(noms).not.toMatch(/H1/); expect(p.every((x) => Number.isFinite(x.p) && x.etat !== "accepte")).toBe(true)
  })
})

/** Marché simulé : une place, un carnet, des transactions régulières, et ce qu'on veut y glisser. */
function marche(id: "XAUUSD" | "NAS100" = "XAUUSD") {
  const m = new Moteur(MARCHE[id]), s = m.source("Test", "A", { vol24: 1e8 }), sig: Signal[] = []; m.onSignal = (x) => { if (!sig.includes(x)) sig.push(x) }
  let g = 7; const r = () => (g = (g * 16807) % 2147483647) / 2147483647
  const carnet = (t: number, p: number, plus: [number, number][] = [], pas = 0.1) => { s.carnet.remplace([...Array.from({ length: 30 }, (_, k) => [p - pas * (k + 0.5), 20_000 + r() * 8000] as [number, number]), ...plus], Array.from({ length: 30 }, (_, k) => [p + pas * (k + 0.5), 20_000 + r() * 8000] as [number, number]), t); m.onCarnet(s, t) }
  return { m, s, sig, r, carnet, trade: (t: number, p: number, q: number, c: 1 | -1, qui?: [string, string]) => m.onTrade(s, { t, p, q, s: c, ach: qui?.[0], ven: qui?.[1] }) }
}
const calme = (x: ReturnType<typeof marche>, t0: number, sec: number, P = 4300) => { let p = P; for (let k = 0; k < sec; k++) { const t = t0 + k * 1000; p = P + Math.sin(k / 40) * 0.9; x.carnet(t, p); for (let j = 0; j < 2; j++) x.trade(t + j * 200, p + (x.r() - 0.5) * 0.2, 1000 + x.r() * 4000, x.r() > 0.5 ? 1 : -1); x.m.tic(t + 900) } return p }

describe("moteur", () => {
  it("aligne une deuxième place sur la première, même cotée à une autre échelle", () => {
    const x = marche(), e = x.m.source("ETF", "B", { vol24: 9e9, echelle: true }); x.carnet(T0, 4300)
    e.carnet.remplace([[429.99, 1000]], [[430.01, 1000]], T0); x.m.onCarnet(e, T0); expect(x.m.ref).toBe(x.s); expect(e.k).toBeCloseTo(10, 3)
    x.m.onTrade(e, { t: T0 + 10, p: 430.02, q: 5000, s: 1 }); expect(x.m.barres[0].cel.has(43002)).toBe(true); expect(x.m.barres[0].v).toBe(5000)
  })
  it("séries tenues à jour : le total reste celui des barres de base", () => {
    const x = marche(); x.m.serie(60); calme(x, T0, 200); const som = (l: { v: number; d: number }[]) => [l.reduce((a, b) => a + b.v, 0), l.reduce((a, b) => a + b.d, 0)].map(Math.round)
    expect(som(x.m.serie(60))).toEqual(som(x.m.barres)); expect(som(x.m.serie(60))).toEqual(som(regroupe(x.m.barres, 60))); expect(x.m.heat.length).toBeGreaterThan(150); expect(x.m.heat[0].v.length).toBe(NH)
  })
  it("marché calme : presque aucun signal de réaction", () => { const x = marche(); calme(x, T0, 1500); expect(x.sig.filter((s) => s.type === "absorption" || s.type === "iceberg" || s.type === "prise").length).toBeLessThanOrEqual(2) })
  it("voit une absorption : grosses ventes encaissées sans baisse", () => {
    const x = marche(); calme(x, T0, 400); const t1 = T0 + 400_000, P = 4299.4
    for (let k = 0; k < 40; k++) { x.carnet(t1 + k * 1000, P + 0.05); for (let j = 0; j < 4; j++) x.trade(t1 + k * 1000 + j * 150, P, 9000, -1); x.trade(t1 + k * 1000 + 700, P + 0.1, 3000, 1); x.m.tic(t1 + k * 1000 + 900) }
    const a = x.sig.find((s) => s.type === "absorption"); expect(a?.cote).toBe(1); expect(a?.p).toBeCloseTo(P, 1)
  })
  it("ne parle pas d'absorption quand le prix s'effondre", () => {
    const x = marche(); calme(x, T0, 400); const t1 = T0 + 400_000
    for (let k = 0; k < 40; k++) { const P = 4299 - k * 0.25; x.carnet(t1 + k * 1000, P); for (let j = 0; j < 5; j++) x.trade(t1 + k * 1000 + j * 150, P, 9000, -1); x.m.tic(t1 + k * 1000 + 900) }
    expect(x.sig.filter((s) => s.type === "absorption" && s.t > t1)).toEqual([])
  })
  it("voit un balayage du carnet et un mur retiré", () => {
    const x = marche(); calme(x, T0, 300); const t1 = T0 + 300_000; for (let j = 0; j < 8; j++) x.trade(t1 + j * 3, 4300 + j * 0.1, 9000, 1); x.trade(t1 + 500, 4300, 500, -1); x.m.tic(t1 + 900)
    expect(x.sig.find((s) => s.type === "balayage")?.cote).toBe(1)
    for (let k = 1; k < 25; k++) { x.carnet(t1 + k * 1000, 4300, [[4298, 900_000]]); x.m.tic(t1 + k * 1000 + 900) } x.carnet(t1 + 25_000, 4300); x.m.tic(t1 + 25_900)
    expect(x.sig.find((s) => s.type === "mur")).toMatchObject({ cote: -1, p: 4298 })
  })
  it("mesure ce que les signaux ont donné", () => {
    const x = marche(); x.carnet(T0, 4300); x.m.signaux.push({ id: "a", m: "XAUUSD", t: T0, type: "gros", cote: 1, p: 4300, force: 1, txt: "", u: 2 })
    x.carnet(T0 + 5 * 60_000 + 500, 4306); x.m.tic(T0 + 5 * 60_000 + 900); expect(x.m.signaux[0].r5).toBe(3)
    x.carnet(T0 + 40 * 60_000, 4310); x.m.tic(T0 + 40 * 60_000 + 10); expect(x.m.signaux[0].r15).toBeUndefined() // terminal fermé entre-temps : pas de résultat inventé
  })
  it("sépare les acteurs agressifs des passifs", () => { const x = marche(); x.carnet(T0, 4300); x.trade(T0, 4300, 100, 1, ["0xA", "0xB"]); x.trade(T0 + 1, 4300, 40, -1, ["0xA", "0xB"]); expect(x.m.acteurs.get("0xA")).toMatchObject({ achA: 100, achP: 40, venA: 0 }); expect(x.m.acteurs.get("0xB")).toMatchObject({ venP: 100, venA: 40 }) })
})

describe("lecture, rayon X et preuves", () => {
  it("attend entre deux niveaux et range une réaction du bon côté", () => {
    const x = marche(); calme(x, T0, 400); x.m.points = []; const f = (p: number) => p.toFixed(1), t = T0 + 401_000
    expect(lit(x.m, null, null, t, f)!.etat).toBe("attendre")
    const P = x.m.prix!; x.m.points = [{ id: "V", nom: "Bas de la veille", p: P - 0.1, type: "bas", force: 3, t: 0, etat: "intact" }]; expect(lit(x.m, null, null, t, f)!.etat).toBe("surveiller")
    x.m.signaux.push({ id: "z", m: "XAUUSD", t: t - 1000, type: "absorption", cote: 1, p: P - 0.1, ext: P - 0.2, force: 2, txt: "Ventes encaissées", u: 1 })
    const l = lit(x.m, null, null, t, f)!; expect(["reaction", "confirmation"]).toContain(l.etat); expect(l.cote).toBe(1); expect(l.invalidation!.p).toBeCloseTo(P - 0.2, 5)
    x.m.signaux.push({ id: "y", m: "XAUUSD", t: t - 500, type: "divergence", cote: -1, p: P + 0.1, ext: P + 0.3, force: 1, txt: "x", u: 1 }); const c = lit(x.m, null, null, t, f)!; expect(c.cote).toBe(0); expect(c.phrase).toMatch(/contredisent/)
  })
  it("rayon X : acheteurs piégés en haut d'une bougie qui retombe", () => {
    const x = marche(); x.carnet(T0, 4300); x.trade(T0, 4300, 1000, 1); for (let k = 0; k < 10; k++) x.trade(T0 + 100 + k, 4303, 9000, 1); for (let k = 0; k < 5; k++) x.trade(T0 + 9000 + k, 4299.5, 4000, -1)
    const r = rayonX(x.m, x.m.bougies(60)[0], T0 + 60_000)!; expect(r.piegesA).toBe(90_000); expect(r.d).toBe(71_000); expect(r.verdict.join(" ")).toMatch(/absorber/); expect(r.verdict.join(" ")).toMatch(/piégés/)
  })
  it("preuves : « trop court » sous 30 cas, puis hasard ou utile", () => {
    const l = (n: number, ok: number): Signal[] => Array.from({ length: n }, (_, i) => ({ id: String(i), m: "X", t: i, type: "prise", cote: 1, p: 1, force: 1, txt: "", u: 1, r15: i < ok ? 1 : -1 }))
    const a = (n: number, ok: number) => preuves(l(n, ok), "r15").find((p) => p.type === "prise")!.avis
    expect(a(12, 12)).toBe("court"); expect(a(100, 52)).toBe("hasard"); expect(a(100, 65)).toBe("utile"); expect(a(100, 35)).toBe("inverse")
  })
})

const srv = vi.hoisted(() => ({ user: null as string | null }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ getSessionUserId: async () => srv.user }))
vi.mock("@/lib/terminal/market", () => ({ getBars: async (s: string) => (s === "YM" || s === "US30" ? { source: null, bars: [], error: "Yahoo : aucune donnée" } : { source: "yahoo", bars: [{ t: 60, o: 0.0064, h: 0.0065, l: 0.0063, c: 0.0064, v: 12 }] }) }))
describe("route du volume CME", () => {
  it("exige une session, inverse le yen et signale une panne sans planter", async () => {
    const { GET } = await import("@/app/api/orderflow/route"), va = (q = "") => GET(new Request("http://x/api/orderflow" + q))
    expect((await va()).status).toBe(401); srv.user = "u1"
    const y = (await (await va("?s=USDJPY")).json()).bougies[0]; expect(y[2]).toBeCloseTo(1 / 0.0063, 6); expect(y[3]).toBeCloseTo(1 / 0.0065, 6); expect(y[5]).toBe(12)
    expect(await (await va("?s=US30")).json()).toMatchObject({ bougies: [], erreur: "Yahoo : aucune donnée" }); expect((await va("?s=ZZZ")).status).toBe(400)
    const p = (await (await va()).json()).prix; expect(p.US30).toBeUndefined(); expect(p.USDJPY).toBeCloseTo(156.25, 2)
  })
})
describe("place de référence", () => it("une place en USDT cède la référence dès qu'une place en dollars répond", () => {
  const m = new Moteur(MARCHE.EURUSD), a = m.source("Binance comptant", "EURUSDT", { vol24: 9e9, secours: true }), t = T0; a.carnet.remplace([[1.1749, 1]], [[1.1751, 1]], t); m.onCarnet(a, t); expect(m.ref).toBe(a)
  const k = m.source("Kraken", "EUR/USD", { vol24: 1e6 }); k.carnet.remplace([[1.1739, 1]], [[1.1741, 1]], t); m.onCarnet(k, t); m.tic(t + 100); expect(m.ref).toBe(k); m.onCarnet(a, t + 200); expect(a.k).toBeCloseTo(1.174 / 1.175, 6)
}))
