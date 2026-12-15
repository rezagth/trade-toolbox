import { describe, expect, it } from "vitest"
import { newsTime, watchNews, type NewsItem } from "@/lib/terminal/news-watch-calc"

const now = Date.UTC(2026, 11, 15, 12)
const it_ = (title: string, symbols: string[], impact: NewsItem["impact"] = "medium", date = "20261215T100000Z"): NewsItem => ({ title, url: "u", date, source: "s", symbols, impact, official: false })
const M = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"]

describe("actualités filtrées", () => {
  it("lit la date GDELT", () => { expect(newsTime("20261215T100000Z")).toBe(Date.UTC(2026, 11, 15, 10)) })
  it("traduit SPX vers US500 et US30, garde les mots-clés, écarte le hors-sujet et l'ancien", () => {
    const r = watchNews([
      it_("Wall Street slides", ["SPX"]),
      it_("Powell says patience", [], "low"),
      it_("Yen weakens", ["USDJPY"]),
      it_("Old ECB news", ["EURUSD"], "medium", "20261213T100000Z"),
      it_("Tariffs surge on China", ["SPX"], "high"),
    ], M, ["Powell"], now)
    expect(r.map((x) => x.title)).toEqual(["Powell says patience", "Tariffs surge on China", "Wall Street slides"])
    expect(r[2].markets).toEqual(["US500", "US30"])
    expect(r[0].keywords).toEqual(["Powell"])
  })
})
