import { describe, expect, it } from "vitest"
import { applyTransform, monthlyCorrelation, searchCatalog, toCsv, validId, valueAsOf } from "@/lib/terminal/explore-calc"
import { FN, parseCommand } from "@/lib/terminal/functions"
import { GPR_COUNTRIES } from "@/lib/terminal/geo2-calc"
import { CHOKE_GEO, countriesIn, countryScore, crossAlert, dailySigma, distanceKm, EN_NAME, frOutcome, frTitle, marketStress, newsByCountry, parseGdacs, parseImf, parsePlanes, parsePredictions, parseQuakes, parseTraffic, parseWbLatest, planesByZone, predMovers, project } from "@/lib/terminal/intel-calc"
import { CHOKE_XY } from "@/lib/terminal/world-map"

describe("salle de veille : lecture des sources", () => {
  it("la projection retombe sur les points de la carte", () => { for (const [id, g] of Object.entries(CHOKE_GEO)) { const [x, y] = project(...g.at); expect(Math.abs(x - CHOKE_XY[id][0]), id).toBeLessThan(5); expect(Math.abs(y - CHOKE_XY[id][1]), id).toBeLessThan(5) } })
  it("distance Paris-Londres", () => expect(distanceKm([2.35, 48.86], [-0.13, 51.51])).toBeCloseTo(344, -1))
  it("séismes : seuil de magnitude, tri et niveau", () => {
    const f = (id: string, mag: number, alert: string | null = null) => ({ id, properties: { mag, place: "Tonga", time: 1798550261976, alert, url: "u" }, geometry: { coordinates: [-174.4, -21.3, 10] } })
    const q = parseQuakes({ features: [f("a", 5.3), f("b", 6.1), f("c", 7.2), f("d", 5.6, "red"), { properties: {} }] })
    expect(q.map((x) => x.id)).toEqual(["c", "b", "d"]); expect(q.map((x) => x.level)).toEqual(["orange", "vert", "rouge"])
    expect(parseQuakes(null)).toEqual([])
  })
  it("GDACS : seulement orange et rouge en cours", () => {
    const f = (a: string, cur = "true") => ({ geometry: { coordinates: [10, 20] }, properties: { eventtype: "TC", eventid: a, eventname: "KATIA", alertlevel: a, iscurrent: cur, country: "Japan", fromdate: "2026-12-29T01:00:00", url: { report: "r" } } })
    expect(parseGdacs({ features: [f("Green"), f("Orange"), f("Red"), f("Red", "false")] }).map((x) => [x.level, x.title])).toEqual([["rouge", "Cyclone KATIA · Japan"], ["orange", "Cyclone KATIA · Japan"]])
  })
  it("avions : au sol écartés, rôles et zones", () => {
    const p = parsePlanes({ ac: [{ hex: "1", flight: "LAGR1 ", t: "K35R", lat: 33, lon: 45, alt_baro: 25000, track: 90 }, { hex: "2", t: "C17", lat: 47, lon: -122, alt_baro: "ground" }, { hex: "3", t: "R135", lat: 48, lon: 30, alt_baro: 30000 }, { hex: "4", t: "H60" }] })
    expect(p.map((x) => [x.id, x.role])).toEqual([["1", "ravitailleur"], ["3", "surveillance"]])
    expect(planesByZone(p).filter((z) => z.n).map((z) => [z.id, z.tankers, z.watch])).toEqual([["moyenorient", 1, 0], ["europeest", 0, 1]])
  })
  it("trafic : 7 jours face aux 90 précédents, dates en texte ou en nombre", () => {
    const rows = Array.from({ length: 97 }, (_, i) => ({ attributes: { date: i % 2 ? new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10) : Date.UTC(2026, 8, 1 + i), portname: "Strait of Hormuz", n_total: i < 90 ? 100 : 60, n_tanker: i < 90 ? 50 : 40 } }))
    const t = parseTraffic({ features: rows }).hormuz
    expect(t.avg90).toBe(100); expect(t.chgPct).toBeCloseTo(-40); expect(t.tankerChgPct).toBeCloseTo(-20); expect(t.date).toBe("2026-12-06")
    expect(parseTraffic({ features: rows.slice(0, 20) })).toEqual({})
    expect(() => parseTraffic({ error: { code: 429, message: "x" } })).toThrow(/429/)
  })
  it("alerte croisée : il faut deux sources", () => {
    const base = { id: "hormuz", name: "Ormuz", news: { level: "Normale", ratio: 1 }, traffic: null, assets: [{ symbol: "UKOIL", changePct: 1, sigmaPct: 2 }], hot: [], disasters: [] }
    expect(crossAlert(base).level).toBe("calme")
    expect(crossAlert({ ...base, news: { level: "En forte hausse", ratio: 3 } }).level).toBe("calme")
    const x = crossAlert({ ...base, news: { level: "En hausse", ratio: 2 }, assets: [{ symbol: "UKOIL", changePct: -4, sigmaPct: 2 }] })
    expect(x.level).toBe("surveiller"); expect(x.signals.map((s) => s.kind)).toEqual(["Presse", "Marché"])
    expect(crossAlert({ ...base, news: { level: "En hausse", ratio: 2 }, assets: [{ symbol: "UKOIL", changePct: 4, sigmaPct: 2 }], hot: [{ name: "Israël", z: 2 }] }).level).toBe("alerte")
  })
  it("pays cités dans un titre", () => {
    expect(countriesIn("Indian rupee falls as Iran talks stall")).toEqual(["IND", "IRN"]); expect(countriesIn("Indiana votes")).toEqual([]); expect(countriesIn("Officials tell us more")).toEqual([])
    const now = Date.parse("2026-12-29T12:00:00Z"); expect(newsByCountry([{ title: "China cuts", date: "2026-12-29T10:00:00Z" }, { title: "China old", date: "2026-12-20T10:00:00Z" }, { title: "China", date: null }], now)).toEqual({ CHN: 1 })
    for (const c of GPR_COUNTRIES) { expect(EN_NAME[c.iso], c.iso).toBeTruthy(); expect(countriesIn(EN_NAME[c.iso]), c.iso).toContain(c.iso) }
  })
})

describe("risque par pays", () => {
  const calm = { geo: { z: -1, pct: 0 }, stability: 1.3, macro: { inflation: 2, growth: 4, debt: 30, budget: 1, current: 3 }, market: { drawdown: 0, vol: 9 } }
  it("bornes 0 et 100", () => {
    expect(countryScore(calm).score).toBe(0); expect(countryScore(calm).level).toBe("faible")
    const b = countryScore({ geo: { z: 5, pct: 100 }, stability: -2.5, macro: { inflation: 60, growth: -8, debt: 200, budget: -12, current: -12 }, market: { drawdown: -60, vol: 80 } }); expect(b.score).toBe(100); expect(b.level).toBe("très élevé")
  })
  it("donnée absente : poids répartis ; moins de la moitié : pas de note", () => {
    expect(countryScore({ ...calm, market: null }).coverage).toBe(80); expect(countryScore({ ...calm, market: null }).score).toBe(0)
    const no = { inflation: null, growth: null, debt: null, budget: null, current: null }
    expect(countryScore({ geo: { z: 5, pct: 100 }, stability: null, macro: no, market: null })).toMatchObject({ score: null, level: "non noté" })
  })
  it("déflation comptée comme un risque", () => expect(countryScore({ ...calm, macro: { ...calm.macro, inflation: -3 } }).score!).toBeGreaterThan(0))
  it("marché : baisse et volatilité", () => { const c = Array.from({ length: 300 }, (_, i) => 100 + (i % 2)); c.push(50); const m = marketStress(c)!; expect(m.drawdown).toBeCloseTo((50 / 101 - 1) * 100); expect(m.vol!).toBeGreaterThan(10); expect(marketStress([1, 2])).toBeNull(); expect(dailySigma([1, 2, 3])).toBeNull() })
  it("Banque mondiale et FMI", () => {
    expect(parseWbLatest([{}, [{ countryiso3code: "FRA", date: "2024", value: 1 }, { countryiso3code: "FRA", date: "2025", value: 2 }, { countryiso3code: "TUR", date: "2025", value: null }]])).toEqual({ FRA: { value: 2, year: "2025" } })
    expect(parseWbLatest([{ message: [] }])).toEqual({}); expect(parseImf({ values: { X: { FRA: { "2025": 1.1, "2026": 1.4 }, TUR: { "2025": 30 } } } }, "X", 2026)).toEqual({ FRA: 1.4 })
  })
})

describe("marchés de prédiction", () => {
  const m = (label: string, p: string, d7: number | null, x = {}) => ({ groupItemTitle: label, outcomePrices: `["${p}", "0"]`, oneDayPriceChange: null, oneWeekPriceChange: d7, closed: false, ...x })
  const ev = (o = {}) => ({ id: "1", title: "Fed Decision in January?", endDate: "2027-01-28T04:59:00Z", liquidity: 1e6, volume24hr: 10, negRisk: true, markets: [m("25 bps decrease", "0.0035", -0.001), m("No change", "0.95", 0.04), m("50+ bps increase", "0.01", null), m("x", "1", 0, { closed: true })], ...o })
  it("traduit, trie les issues exclusives, écarte les closes", () => {
    const [e] = parsePredictions([ev()], "fed"); expect(e.title).toBe("Décision de la Fed en janvier"); expect(e.outcomes.map((o) => [o.label, +o.prob.toFixed(2)])).toEqual([["Pas de changement", 95], ["Hausse de 50 pb ou plus", 1], ["Baisse de 25 pb", 0.35]])
    expect(predMovers([e])).toEqual([{ id: "1", title: e.title, label: "Pas de changement", prob: 95, d7: 4 }])
  })
  it("écarte les marchés illiquides, clos ou sur la personne", () => { expect(parsePredictions([ev({ liquidity: 10 }), ev({ closed: true }), ev({ title: "How many affairs will be reported?" }), ev({ title: "Will X be arrested?" }), ev({ markets: [m("a", "oops", 0)] })], "geo")).toEqual([]) })
  it("intitulé inconnu gardé en anglais, échéances lisibles", () => { expect(frTitle("Will the U.S. invade Cuba in 2026?")).toBe("Will the U.S. invade Cuba in 2026?"); expect(frOutcome("June 30, 2027")).toBe("d'ici le 30 juin 2027"); expect(frOutcome("Yes")).toBe("Oui"); expect(frOutcome("2 (50 bps)")).toBe("2 baisses (50 pb)"); expect(frOutcome("JD Vance")).toBe("JD Vance") })
})

describe("explorateur de données", () => {
  const mo = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2020, i, 1)).toISOString().slice(0, 10), value: f(i) }))
  it("recherche sans accents, tous les mots", () => { expect(searchCatalog("chomage")[0].id).toBe("f:UNRATE"); expect(searchCatalog("taux reel")[0].id).toBe("f:DFII10"); expect(searchCatalog("zzz")).toEqual([]) })
  it("identifiants acceptés", () => { expect(validId("f:DGS10")).toBe(true); expect(validId("p:BRK.B")).toBe(true); expect(validId("f:DGS10&x=1")).toBe(false); expect(validId("x:AA")).toBe(false) })
  it("transformations", () => {
    const s = mo(25, (i) => 100 * 1.01 ** i); expect(applyTransform(s, "an").at(-1)!.value).toBeCloseTo((1.01 ** 12 - 1) * 100); expect(applyTransform(s, "an")).toHaveLength(13)
    expect(applyTransform(mo(13, (i) => 2 + i / 12), "an", false).at(-1)!.value).toBeCloseTo(1); expect(applyTransform(s, "base100")[0].value).toBe(100)
    const z = applyTransform(s, "z"); expect(z.reduce((a, p) => a + p.value, 0)).toBeCloseTo(0); expect(valueAsOf(s, "2019-01-01")).toBeNull(); expect(valueAsOf(s, "2030-01-01")).toBeNull()
  })
  it("corrélation sur les variations", () => { const a = mo(40, (i) => 100 + Math.sin(i) * 5 + i), b = a.map((p) => ({ ...p, value: p.value * 2 })); expect(monthlyCorrelation(a, b).r).toBeCloseTo(1); expect(monthlyCorrelation(a.slice(0, 10), b).r).toBeNull() })
  it("CSV pour Excel en français", () => expect(toCsv([{ label: 'A "x"', points: [{ date: "2026-01-01", value: 1.5 }] }, { label: "B", points: [{ date: "2026-02-01", value: 2 }] }])).toBe('\ufeffDate;"A ""x""";"B"\r\n2026-01-01;1,5;\r\n2026-02-01;;2'))
  it("commandes", () => { expect(parseCommand("VEILLE")).toEqual({ fn: "VIGI" }); expect(parseCommand("PAYS")).toEqual({ fn: "PAYS" }); expect(parseCommand("POLYMARKET")).toEqual({ fn: "PRED" }); expect(FN.DATA.title).toMatch(/Explorateur/) })
})
