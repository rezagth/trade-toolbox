import { describe, expect, it } from "vitest"
import { compareEconomies, exposures, kindByCountry, newsKind, type EcoRow } from "@/lib/terminal/context-calc"
import { GPR_COUNTRIES } from "@/lib/terminal/geo2-calc"
import { classifyResearch, mergeResearch, RESEARCH_FEEDS } from "@/lib/terminal/research-calc"
import { FN, parseCommand } from "@/lib/terminal/functions"

const eco = (ccy: string, x: Partial<EcoRow> = {}): EcoRow => ({ ccy, name: ccy, flag: "", rate: null, realRate: null, cpi: null, unemployment: null, uneChg6m: null, gdp: null, cliChg3m: null, debt: null, ...x })
describe("contexte d'un actif", () => {
  it("compare deux économies, sans avantage quand l'écart est faible", () => {
    const r = compareEconomies(eco("EUR", { rate: 2.9, gdp: 1, uneChg6m: 0, cpi: 3 }), eco("USD", { rate: 4, gdp: 1.1, uneChg6m: 0.5, cpi: 2 }))
    expect(r.lines.map((l) => [l.label, l.adv])).toEqual([["Taux directeur", "USD"], ["Inflation sur un an", null], ["Croissance sur un an", null], ["Chômage sur 6 mois", "EUR"]]); expect(r.reading).toBe("Avantages partagés entre EUR et USD (1 chacun)")
    expect(compareEconomies(eco("EUR", { rate: 1 }), eco("USD", { rate: 4 })).reading).toBe("Avantage à USD : 1 mesure contre 0"); expect(compareEconomies(eco("USD", { rate: 4 }), null)).toMatchObject({ reading: null }); expect(compareEconomies(null, null).lines).toEqual([])
  })
  it("expositions par actif", () => {
    expect(exposures("EURUSD", ["EUR", "USD"]).iso).toEqual(["DEU", "FRA", "ITA", "ESP", "USA"].concat(["PRT"])); expect(exposures("XAUUSD", ["USD"]).themes.map((t) => t.id)).toContain("war")
    expect(exposures("US500", ["USD"]).themes.find((t) => t.id === "tariffs")?.dir).toBe("down"); expect(exposures("UKOIL", ["USD"]).chokes.map((c) => c.id)).toContain("hormuz"); expect(exposures("AAPL", ["USD"]).chokes).toEqual([])
    const known = new Set(GPR_COUNTRIES.map((c) => c.iso)); for (const s of ["XAUUSD", "USOIL", "NAS100", "GBPUSD"]) for (const i of exposures(s, ["USD", "GBP"]).iso) expect(known.has(i), i).toBe(true)
  })
  it("nature des nouvelles", () => {
    expect([["Ukraine drone attack hits refinery", "militaire"], ["Trump raises tariffs on Canada", "commerce"], ["OPEC+ agrees output cut", "énergie"], ["Ransomware hits hospital", "cyber"], ["French parliament rejects budget", "politique"], ["Inflation cools in Spain", "économie"], ["Best films of the year", "autre"]].filter(([t, k]) => newsKind(t) !== k)).toEqual([])
    expect(kindByCountry([{ countries: ["FRA"], kind: "politique" }, { countries: ["FRA", "USA"], kind: "économie" }, { countries: ["FRA"], kind: "politique" }, { countries: ["ITA"], kind: "autre" }])).toEqual({ FRA: "politique", USA: "économie" })
  })
})
describe("recherche", () => {
  const f = (s: string) => RESEARCH_FEEDS.find((x) => x.source.startsWith(s))!, it0 = (title: string, description = "") => ({ title, link: "https://www.ecb.europa.eu//press/a.html", date: "2026-12-01T00:00:00Z", description, source: "" })
  it("devise de la source, puis du texte ; adresse nettoyée", () => {
    const a = classifyResearch(it0("FEDS Note: Exchange rates and Japanese yen carry"), f("Fed (notes)")); expect(a.title).toBe("Exchange rates and Japanese yen carry"); expect(a.currencies).toEqual(["USD", "JPY"]); expect(a.themes).toContain("Devises et flux"); expect(a.url).toBe("https://www.ecb.europa.eu/press/a.html"); expect(a.tone).toBeNull()
    expect(classifyResearch(it0("Monetary policy", "Speech by the Governor of the Bank of England"), f("Banquiers")).currencies).toEqual(["GBP"])
    expect(classifyResearch(it0("What prices tell us"), f("BRI")).currencies).toEqual([]); expect(classifyResearch(it0("U.S. inflation"), f("BRI")).currencies).toEqual(["USD"])
    const o = classifyResearch(it0("A museum opens"), f("BRI")); expect(o.market).toBe(false); expect(o.currencies).toEqual([])
  })
  it("doublons retirés, plus récent d'abord", () => { const a = classifyResearch(it0("Inflation today"), f("BCE (études)")), b = { ...a, date: "2026-12-09" }, c = { ...a, title: "Other", date: "2026-12-05" }; expect(mergeResearch([a, c, b]).map((x) => x.title)).toEqual(["Other", "Inflation today"]) })
  it("commande", () => { expect(parseCommand("RECHERCHE")).toEqual({ fn: "RSCH" }); expect(parseCommand("XAUUSD RAPPORT")).toEqual({ fn: "DOSS", symbol: "XAUUSD" }); expect(FN.RSCH).toBeTruthy() })
})
