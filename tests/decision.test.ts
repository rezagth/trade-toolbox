import { describe, expect, it } from "vitest"
import { contextes, frein, gestion, lis, mesure, passeOutre, rapproche, ratio, REGLAGES, symbole, tri, uniteDe, verifie, type Contexte, type Decision } from "@/lib/decision/calc"
import { etatOf } from "@/components/decision/trade"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { rng } from "@/lib/quant/calc"

const T0 = Date.parse("2026-12-22T14:02:30Z")
const ctx = (p: Partial<Contexte> = {}): Contexte => ({ session: "New York", killzone: null, biais: { score: 0.4, label: "Haussier" }, mtf: { up: 4, down: 1, of: 6 }, jv: null, atr: 40, zones: [], annonces: [], of: { etat: "absent", phrase: null }, ...p })
let k = 0
const D = (p: Partial<Decision> = {}): Decision => ({ id: `${k++}`, at: T0, sym: "XAUUSD", sens: "long", choix: "pris", prix: 4300, stop: 4290, cible: 4320, raison: null, setup: null, note: null, outre: false, ctx: ctx(), issue: null, reel: null, tradeId: null, ...p })
const iss = (r: number, at = T0 + 3.6e6): Decision["issue"] => ({ statut: r > 0 ? "gagnant" : "perdant", r, at, mfe: 1, mae: 1, tf: "5m" })
/** Bougies de 5 minutes à partir de 14 h, prix décalé de +12 (contrat à terme). */
const B = (l: [number, number, number, number][]) => l.map(([o, h, b, c], i) => ({ t: Date.parse("2026-12-22T14:00:00Z") / 1000 + i * 300, o: o + 12, h: h + 12, l: b + 12, c: c + 12 }))

describe("mesure mécanique", () => {
  it("compare des distances : l'écart avec le courtier ne compte pas", () => { const i = mesure(D(), B([[4300, 4301, 4299, 4300], [4300, 4305, 4298, 4304], [4304, 4321, 4303, 4318]]), 300, "5m", T0 + 1e7)!; expect(i.statut).toBe("gagnant"); expect(i.r).toBeCloseTo(2); expect(i.at).toBe(Date.parse("2026-12-22T14:15:00Z")) })
  it("stop et cible dans la même bougie : perdu ; ouverture au-delà du stop : perte plus grande", () => { expect(mesure(D(), B([[4300, 4300, 4300, 4300], [4300, 4325, 4285, 4310]]), 300, "5m", T0 + 1e7)!.r).toBe(-1); expect(mesure(D(), B([[4300, 4300, 4300, 4300], [4285, 4286, 4280, 4283]]), 300, "5m", T0 + 1e7)!.r).toBeCloseTo(-1.5) })
  it("une vente se lit à l'envers", () => { expect(mesure(D({ sens: "short", stop: 4310, cible: 4285 }), B([[4300, 4300, 4300, 4300], [4300, 4304, 4284, 4286]]), 300, "5m", T0 + 1e7)!.r).toBeCloseTo(1.5) })
  it("ce qui précède le clic ne compte pas, et sans réponse on attend", () => { const b = B([[4300, 4330, 4280, 4300], [4300, 4303, 4297, 4300]]); expect(mesure(D(), b, 300, "5m", T0 + 1e7)).toBeNull(); expect(mesure(D({ at: T0 - 86_400_000 }), b, 300, "5m", T0)).toBeNull() })
  it("au bout de cinq jours, le résultat du moment", () => { const b = [...B([[4300, 4301, 4299, 4300]]), { t: T0 / 1000 + 6 * 86400, o: 4317, h: 4318, l: 4316, c: 4317 }]; const i = mesure(D(), b, 300, "5m", T0 + 7 * 864e5)!; expect(i.statut).toBe("expire"); expect(i.r).toBeCloseTo(0.5) })
  it("unité la plus fine encore disponible", () => { expect(uniteDe(864e5)?.tf).toBe("5m"); expect(uniteDe(10 * 864e5)?.tf).toBe("15m"); expect(uniteDe(50 * 864e5)?.tf).toBe("1h"); expect(uniteDe(200 * 864e5)).toBeNull() })
})
describe("saisie", () => {
  it("stop et cible du bon côté", () => { expect(verifie(D())).toBeNull(); expect(verifie(D({ stop: 4310 }))).toMatch(/sous l'entrée/); expect(verifie(D({ sens: "short", stop: 4310 }))).toMatch(/cible/); expect(verifie(D({ prix: NaN }))).toMatch(/manque/); expect(ratio(D())).toBe(2) })
  it("noms des courtiers", () => { for (const [a, b] of [["US100.cash", "NAS100"], ["XAUUSDm", "XAUUSD"], ["GOLD", "XAUUSD"], ["SPX500", "US500"], ["EURUSD", "EURUSD"], ["EURUSD.pro", "EURUSD"], ["US30", "US30"]]) { expect(symbole(a), a).toBe(b); expect(resolveSymbol(b)).toBeTruthy() } })
})
describe("contexte", () => {
  it("se lit pour le sens choisi", () => {
    const c = ctx({ zones: [{ bas: 4292, haut: 4295, force: 4, nom: "Creux" }, { bas: 4308, haut: 4310, force: 3, nom: "Pivot" }], annonces: [{ at: T0 + 20 * 60_000, ccy: "USD", nom: "CPI" }], jv: { z: 1.8, ecartPct: 6, fiabilite: "bonne" } }), L = (s: "long" | "short") => Object.fromEntries(lis(c, { at: T0, sens: s, prix: 4300, stop: s === "long" ? 4290 : 4312, cible: s === "long" ? 4320 : 4280 }).map((x) => [x.cle, x.ton]))
    expect(L("long")).toMatchObject({ biais: 1, tendance: 1, abri: 1, obstacle: -1, valeur: -1, annonce: -1, orderflow: 0 }); expect(L("short")).toMatchObject({ biais: -1, tendance: -1, abri: 1, obstacle: -1, valeur: 1 })
  })
  it("une juste valeur peu fiable n'apparaît pas", () => { expect(lis(ctx({ jv: { z: 3, ecartPct: 9, fiabilite: "faible" } }), { at: T0, sens: "long", prix: 1, stop: null, cible: null }).some((x) => x.cle === "valeur")).toBe(false) })
  it("l'order flow périmé ou d'un autre marché ne compte pas", () => { const l = { m: "XAUUSD", t: T0, etat: "confirmation", cote: 1 as const, phrase: "x" }; expect(etatOf(l, "XAUUSD", "long", T0 + 1000).etat).toBe("confirme"); expect(etatOf(l, "XAUUSD", "short", T0 + 1000).etat).toBe("contre"); expect(etatOf(l, "NAS100", "long", T0).etat).toBe("absent"); expect(etatOf(l, "XAUUSD", "long", T0 + 200_000).etat).toBe("absent"); expect(etatOf({ ...l, etat: "surveiller" }, "XAUUSD", "long", T0).etat).toBe("neutre") })
})
describe("lien avec le journal", () => {
  const t = (id: string, mn: number, p = {}) => ({ id, symbol: "XAUUSD.r", side: "long", openTime: new Date(T0 + mn * 60_000).toISOString(), closeTime: null, r: null, profit: 0, ...p })
  it("au plus proche, un pour un, même sens et même marché", () => { const a = D(), b = D({ at: T0 + 10 * 60_000 }), m = rapproche([a, b, D({ choix: "refuse" })], [t("x", 1), t("y", 9), t("z", 0, { side: "short" }), t("w", 90)]); expect([...m]).toEqual(expect.arrayContaining([[a.id, "x"], [b.id, "y"]])); expect(m.size).toBe(2) })
  it("un trade déjà relié n'est pas repris", () => { expect(rapproche([D({ tradeId: "x" }), D()], [t("x", 0)]).size).toBe(0) })
})
describe("frein", () => {
  const n = T0 + 4 * 3.6e6
  it("deux pertes d'affilée arrêtent, un gain remet à zéro, une sortie à zéro ne change rien", () => {
    const p = (r: number, h: number) => D({ at: T0 + h * 3.6e6, issue: iss(r, T0 + h * 3.6e6 + 6e5) })
    expect(frein([p(-1, 0), p(-1, 1)], [], REGLAGES, n).arret).toBe(true); expect(frein([p(-1, 0), p(2, 1), p(-1, 2)], [], REGLAGES, n)).toMatchObject({ arret: false, suite: 1, pris: 3 }); expect(frein([p(-1, 0), p(0, 1), p(-1, 2)], [], REGLAGES, n).suite).toBe(2)
    expect(frein([p(-1, 0), p(-1, 1)], [], { ...REGLAGES, actif: false }, n).arret).toBe(false); expect(frein([p(-1, -24), p(-1, -23)], [], REGLAGES, n).suite).toBe(0)
  })
  it("la vraie sortie passe avant la mesure, les refus ne comptent pas", () => { expect(frein([D({ issue: iss(-1), reel: { r: 1, at: T0 + 1e6, source: "saisi" } }), D({ choix: "refuse", issue: iss(-1) })], [], REGLAGES, n)).toMatchObject({ suite: 0, pris: 1, r: 1 }) })
  it("les trades du journal comptent une seule fois", () => { const j = { id: "t", symbol: "XAUUSD", side: "long", openTime: new Date(T0), closeTime: new Date(T0 + 1e6), r: -1, profit: -50 }; expect(frein([D({ tradeId: "t", reel: { r: -1, at: T0 + 1e6, source: "journal" } })], [j], REGLAGES, n)).toMatchObject({ pris: 1, suite: 1 }); expect(frein([], [j, { ...j, id: "u", r: null }], REGLAGES, n)).toMatchObject({ pris: 2, suite: 2, arret: true }) })
})
describe("analyse", () => {
  const r = rng(5), f = (n: number, p: number, q: Partial<Decision>) => Array.from({ length: n }, () => D({ ...q, issue: iss(r() < p ? 2 : -1) }))
  it("reconnaît un bon tri, et reste à 50 % sans différence", () => { const a = tri([...f(120, 0.55, {}), ...f(120, 0.28, { choix: "refuse" })]); expect(a.proba!).toBeGreaterThan(0.95); expect(a.assez).toBe(true); const x = [D({ issue: iss(2) }), D({ issue: iss(-1) })], même = [...Array(40)].flatMap(() => [...x, ...x.map((d) => ({ ...d, choix: "refuse" as const }))]); expect(tri(même).proba!).toBeGreaterThan(0.4); expect(tri(même).proba!).toBeLessThan(0.6); expect(tri(f(10, 0.5, {})).proba).toBeNull() })
  it("trouve le contexte qui paie et ramène les petits nombres vers la moyenne", () => { const l = [...f(60, 0.6, {}), ...f(60, 0.2, { ctx: ctx({ biais: { score: -0.5, label: "Baissier" } }) })], c = contextes(l), b = c.cases.find((x) => x.val === "Contre le biais")!; expect(b.m).toBeLessThan(c.base!); expect(b.prudent).toBeGreaterThan(b.m); expect(b.net).toBe(true); expect(c.cases[0].val).toBe("Dans le sens du biais"); expect(contextes([]).base).toBeNull() })
  it("sur du hasard, presque rien n'est déclaré net", () => { let n = 0, t = 0; for (let i = 0; i < 40; i++) { const c = contextes(Array.from({ length: 100 }, () => D({ sym: r() < 0.5 ? "XAUUSD" : "NAS100", sens: r() < 0.5 ? "long" : "short", stop: 4290, ctx: ctx({ session: r() < 0.5 ? "Londres" : "New York" }), issue: iss(r() < 0.36 ? 2 : -1) }))).cases; n += c.filter((x) => x.net).length; t += c.length } expect(n / t).toBeLessThan(0.06) })
  it("gestion et trades malgré le frein", () => { expect(gestion([D({ issue: iss(2), reel: { r: 0.8, at: T0, source: "saisi" } }), D({ issue: iss(-1) })])).toMatchObject({ n: 1, ecart: -1.2 }); expect(passeOutre([D({ outre: true, issue: iss(-1) }), D({ issue: iss(2) })])).toMatchObject({ n: 1, total: -1 }) })
})
