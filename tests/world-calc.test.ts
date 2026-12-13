import { describe, expect, it } from "vitest"
import {
  currencyStrength, daily, fxScore, gdeltTimeline, hawkDove, heat, impliedPath, linreg, netLiquidity, normCdf, parseCsv, parseFf, parseFigure, parseFinra,
  parseRss, percentile, recessionProbability, sdmxByArea, surpriseVsTrend, tagNews, wordDiff,
} from "@/lib/terminal/world-calc"
import { altmanZ, cagr, dcf, extendedFacts, piotroski, reverseDcf, type Annual } from "@/lib/terminal/fund-calc"
import { eventStudy, monthlyReturns, parseFomcCalendar, seasonality } from "@/lib/terminal/synth-calc"
import type { Bar } from "@/lib/terminal/indicators"

describe("lecture des formats", () => {
  it("lit un CSV avec des champs entre guillemets contenant des virgules", () => {
    const rows = parseCsv('A,B,C\r\n1,"x, y",3\n2,"he said ""ok""",4\n')
    expect(rows).toEqual([{ A: "1", B: "x, y", C: "3" }, { A: "2", B: 'he said "ok"', C: "4" }])
  })
  it("regroupe une réponse SDMX par zone et convertit les trimestres", () => {
    const csv = 'REF_AREA,Zone,TIME_PERIOD,OBS_VALUE\nUSA,"United States",2026-Q2,2.1\nUSA,"United States",2026-Q1,1.5\nGBR,"UK",2026-09,3.8\n'
    const m = sdmxByArea(csv)
    expect(m.USA.map((o) => o.date)).toEqual(["2026-03-28", "2026-06-28"])
    expect(m.GBR[0]).toEqual({ date: "2026-09-15", value: 3.8 })
  })
  it("lit un flux RSS avec CDATA", () => {
    const xml = `<rss><channel><item><title><![CDATA[Federal Reserve issues FOMC statement]]></title><link>https://x/a</link><pubDate>Wed, 10 Dec 2026 19:00:00 GMT</pubDate><description><![CDATA[<p>The Committee decided</p>]]></description></item></channel></rss>`
    const [i] = parseRss(xml, "Fed")
    expect(i.title).toBe("Federal Reserve issues FOMC statement")
    expect(i.link).toBe("https://x/a")
    expect(i.date).toBe("2026-12-10T19:00:00.000Z")
    expect(i.description).toBe("The Committee decided")
  })
  it("lit le calendrier ForexFactory et écarte les jours fériés", () => {
    const r = parseFf([
      { title: "CPI m/m", country: "USD", date: "2026-12-15T08:30:00-05:00", impact: "High", forecast: "0.3%", previous: "0.2%" },
      { title: "Bank Holiday", country: "JPY", date: "2026-12-14T00:00:00-05:00", impact: "Holiday" },
    ])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ date: "2026-12-15", time: "13:30", currency: "USD", impact: "high", forecast: "0.3%" })
  })
  it("lit les chiffres publiés", () => {
    expect(parseFigure("250K")).toBe(250000)
    expect(parseFigure("-0,3%")).toBe(-0.3)
    expect(parseFigure("")).toBeNull()
  })
  it("lit la chronologie GDELT et l'agrège par jour", () => {
    const tl = gdeltTimeline({ timeline: [{ data: [{ date: "20261201T000000Z", value: 2 }, { date: "20261201T120000Z", value: 3 }, { date: "20261202T000000Z", value: 4 }] }] })
    expect(daily(tl, "sum")).toEqual([{ date: "2026-12-01", value: 5 }, { date: "2026-12-02", value: 4 }])
    expect(daily(tl, "avg")[0].value).toBe(2.5)
  })
  it("lit un fichier FINRA", () => {
    const m = parseFinra("Date|Symbol|ShortVolume|ShortExemptVolume|TotalVolume|Market\n20261210|AAPL|400|1|1000|B,Q,N\n20261210|MSFT|10|0|20|Q\n")
    expect(m.AAPL).toEqual([400, 1000])
  })
})

describe("indicateurs macro", () => {
  it("loi normale et modèle de récession de la Fed de New York", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 4)
    expect(normCdf(1.96)).toBeCloseTo(0.975, 3)
    // Courbe plate : environ 30 % ; courbe très inversée : forte probabilité
    expect(recessionProbability(0)).toBeCloseTo(0.297, 2)
    expect(recessionProbability(-1)).toBeGreaterThan(0.5)
    expect(recessionProbability(2)).toBeLessThan(0.05)
  })
  it("trajectoire de la Fed déduite des bons du Trésor", () => {
    const [p] = impliedPath(4.0, [{ label: "1 an", months: 12, value: 3.75 }])
    expect(p.endRate).toBeCloseTo(3.5, 6)
    expect(p.changeBp).toBe(-50)
    expect(p.cuts25).toBe(2)
  })
  it("liquidité nette alignée par date", () => {
    const net = netLiquidity([{ date: "2026-01-07", value: 7_000_000 }], [{ date: "2026-01-06", value: 800_000 }], [{ date: "2026-01-07", value: 100 }])
    expect(net).toEqual([{ date: "2026-01-07", value: 7000 - 800 - 100 }])
  })
  it("rang centile et surprise contre la tendance", () => {
    expect(percentile([1, 2, 3, 4], 3)).toBe(75)
    const flat = Array.from({ length: 40 }, (_, i) => ({ date: `2024-${String((i % 12) + 1).padStart(2, "0")}-01`, value: i + (i % 2 ? 0.2 : -0.2) }))
    flat.push({ date: "2027-01-01", value: flat.at(-1)!.value + 5 })
    expect(surpriseVsTrend(flat)!).toBeGreaterThan(3)
  })
  it("ton faucon ou colombe d'un texte", () => {
    expect(hawkDove("Inflation remains elevated and further tightening may be appropriate; policy stays restrictive.").label).toBe("Faucon")
    expect(hawkDove("The Committee decided to cut rates as the labor market is cooling and easing is appropriate.").label).toBe("Colombe")
  })
  it("différence mot à mot", () => {
    const d = wordDiff("the rate is 4 percent", "the rate is 3.75 percent")
    expect(d).toEqual([{ type: "same", text: "the rate is" }, { type: "del", text: "4" }, { type: "add", text: "3.75" }, { type: "same", text: "percent" }])
  })
  it("intensité d'un thème", () => {
    const vol = Array.from({ length: 30 }, (_, i) => ({ date: `d${i}`, value: i >= 23 ? 20 : 10 }))
    const h = heat(vol)
    expect(h.ratio).toBe(2)
    expect(h.level).toBe("En forte hausse")
  })
  it("étiquetage des actualités", () => {
    const t = tagNews("Fed cuts rates as oil prices surge on Middle East attack")
    expect(t.impact).toBe("high")
    expect(t.symbols).toEqual(expect.arrayContaining(["DXY", "USOIL"]))
  })
})

describe("forex", () => {
  it("force des devises à partir des paires contre le dollar", () => {
    const s = currencyStrength({ EURUSD: 1, GBPUSD: 1, USDJPY: 2, USDCHF: 0, USDCAD: 0, AUDUSD: 0, NZDUSD: 0 })
    const by = Object.fromEntries(s.map((x) => [x.ccy, x]))
    expect(s[0].ccy === "EUR" || s[0].ccy === "GBP").toBe(true)
    expect(s.at(-1)!.ccy).toBe("JPY")
    expect(by.JPY.vsUsd).toBeLessThan(-1.9)
  })
  it("score fondamental d'une paire", () => {
    const up = fxScore({ rateBase: 4, rateQuote: 1, rateBase6m: 3.5, rateQuote6m: 1, cpiBase: 2, cpiQuote: 2, cliBase: 101, cliQuote: 99.5, cotIndex: 50, pppDeviation: -10, momentum3m: 3 })
    expect(up.label).toBe("Haussier")
    const down = fxScore({ rateBase: 0.5, rateQuote: 4, rateBase6m: 1, rateQuote6m: 4, cpiBase: 3, cpiQuote: 2, cliBase: 99, cliQuote: 101, cotIndex: 90, pppDeviation: 30, momentum3m: -4 })
    expect(down.label).toBe("Baissier")
  })
  it("régression linéaire", () => {
    const x = Array.from({ length: 20 }, (_, i) => i)
    const r = linreg(x, x.map((v) => 3 + 2 * v))!
    expect(r.a).toBeCloseTo(3, 6)
    expect(r.b).toBeCloseTo(2, 6)
    expect(r.r2).toBeCloseTo(1, 6)
  })
})

describe("fondamental", () => {
  const base = { fcf: 100, terminal: 0.025, discount: 0.09, netCash: 0, shares: 10 }
  it("DCF et DCF inversé cohérents", () => {
    const v = dcf({ ...base, growth: 0.1 })
    expect(v.perShare).toBeGreaterThan(0)
    const g = reverseDcf(v.perShare!, base)!
    expect(g).toBeCloseTo(0.1, 4)
  })
  it("croissance annuelle moyenne", () => {
    expect(cagr(100, 121, 2)).toBeCloseTo(0.1, 6)
    expect(cagr(-1, 5, 2)).toBeNull()
  })
  const year = (o: Partial<Annual>): Annual => ({ end: "2025-12-31", fy: "FY2025", revenue: null, cogs: null, grossProfit: null, sga: null, rnd: null, opIncome: null, interest: null, pretax: null, tax: null, netIncome: null, eps: null, dps: null, ocf: null, capex: null, depreciation: null, buyback: null, dividendsPaid: null, sbc: null, shares: null, assets: null, currentAssets: null, currentLiabilities: null, liabilities: null, equity: null, retained: null, receivables: null, inventory: null, ppe: null, cash: null, securities: null, longDebt: null, shortDebt: null, ...o })
  it("score de Piotroski", () => {
    const prev = year({ revenue: 100, grossProfit: 40, netIncome: 8, assets: 200, longDebt: 50, currentAssets: 60, currentLiabilities: 50, shares: 10, ocf: 9 })
    const cur = year({ revenue: 120, grossProfit: 50, netIncome: 12, assets: 210, longDebt: 40, currentAssets: 70, currentLiabilities: 50, shares: 9.8, ocf: 15 })
    const p = piotroski(cur, prev)
    expect(p.score).toBe(9)
    expect(p.label).toBe("Solide")
  })
  it("Z d'Altman", () => {
    const a = year({ assets: 100, liabilities: 40, currentAssets: 40, currentLiabilities: 20, retained: 30, opIncome: 15, revenue: 120 })
    const z = altmanZ(a, 200)!
    expect(z.z).toBeCloseTo(1.2 * 0.2 + 1.4 * 0.3 + 3.3 * 0.15 + 0.6 * 5 + 1.2, 6)
    expect(z.zone).toBe("Zone sûre")
  })
  it("états annuels étendus et quatrième trimestre déduit", () => {
    const f = (start: string, end: string, val: number, filed = "2026-02-01") => ({ start, end, val, filed })
    const json = { facts: { "us-gaap": {
      Revenues: { units: { USD: [f("2025-01-01", "2025-12-31", 400), f("2025-01-01", "2025-03-31", 90), f("2025-04-01", "2025-06-30", 100), f("2025-07-01", "2025-09-30", 100)] } },
      NetIncomeLoss: { units: { USD: [f("2025-01-01", "2025-12-31", 40)] } },
      Assets: { units: { USD: [{ end: "2025-12-31", val: 1000, filed: "2026-02-01" }] } },
    } } }
    const { annual, quarterly } = extendedFacts(json)
    expect(annual[0]).toMatchObject({ revenue: 400, netIncome: 40, assets: 1000 })
    expect(quarterly.find((q) => q.end === "2025-12-31")?.revenue).toBe(110)
  })
})

describe("synthèse", () => {
  const bar = (date: string, o: number, c: number, h = Math.max(o, c), l = Math.min(o, c)): Bar => ({ t: Date.parse(`${date}T00:00:00Z`) / 1000, o, h, l, c, v: 0 })
  it("rendements mensuels", () => {
    const r = monthlyReturns([bar("2025-01-03", 100, 100), bar("2025-01-31", 100, 110), bar("2025-02-07", 110, 99)])
    expect(r[0].ret).toBeCloseTo(10, 6)
    expect(r[1].ret).toBeCloseTo(-10, 6)
  })
  it("saisonnalité : grille et mois courant", () => {
    const s = seasonality([bar("2024-03-01", 100, 100), bar("2024-03-29", 100, 105)], [], [])
    expect(s.months[2].avg).toBeCloseTo(5, 6)
    expect(s.grid[0].year).toBe(2024)
  })
  it("calendrier officiel du FOMC", () => {
    const html = `<h4><a>2026 FOMC Meetings</a></h4><div class="fomc-meeting__month"><strong>January</strong></div><div class="fomc-meeting__date">27-28</div>
      <div class="fomc-meeting__month"><strong>December</strong></div><div class="fomc-meeting__date">8-9*</div>
      <h4><a>2021 FOMC Meetings</a></h4><div class="fomc-meeting__month"><strong>Apr/May</strong></div><div class="fomc-meeting__date">30-1</div>
      <div class="fomc-meeting__month"><strong>August</strong></div><div class="fomc-meeting__date">22 (notation vote)</div>`
    expect(parseFomcCalendar(html)).toEqual(["2021-05-01", "2026-01-28", "2026-12-09"])
  })
  it("étude d'événements", () => {
    const bars = [bar("2026-01-01", 100, 100), bar("2026-01-02", 100, 100), bar("2026-01-05", 100, 102, 103, 99), bar("2026-01-06", 102, 101)]
    const e = eventStudy(bars, ["2026-01-05"])
    expect(e.n).toBe(1)
    expect(e.rows[0].day).toBeCloseTo(2, 6)
    expect(e.rows[0].next).toBeCloseTo((101 / 102 - 1) * 100, 6)
  })
})
