import { describe, expect, it } from "vitest"
import { htmlRows, matchSetup, missingFields, parseAtlasExport, parseMt5Report, serverToUtc } from "@/lib/terminal/atlas"

const dump = {
  cfg: {
    accounts: { "27003": { label: "Bootcamp 20K (5K)", firm: "5ERS", program: "BOOTCAMP", size: 5000, stage: 0, max: 5, daily: 5, dailyOn: false, riskMax: 2, slReq: true, tz: "paris",
      stages: [{ n: "1re évaluation", size: 5000, target: 6 }, { n: "2e évaluation", size: 10000, target: 6 }] } },
    settings: { maxTrades: 5, riskLimit: 1 },
    setups: [{ id: "s1", name: "Cassure", code: "CASS", color: "#5b9cf0", desc: "Retest", checklist: ["Niveau tracé"] }],
  },
  months: {
    "27003_202611": { login: "27003", trades: {
      "565881899321950": { id: "565881899321950", sym: "NAS100", dir: -1, vol: 0.93, op: 28257.2, cp: 28293.64, ot: "2026.11.11 15:13:00", ct: "2026.11.11 15:32:00", sl: 0, tp: 0, com: 0, sw: 0, pr: -33.89 },
      "565881899773073": { id: "565881899773073", sym: "GBPUSD", dir: -1, vol: 0.31, op: 1.32722, cp: 1.32527, ot: "2026.11.12 12:11:00", ct: "2026.11.12 14:11:00", sl: 0, tp: 0, com: -1.24, sw: 0, pr: 60.45, cm: "CASS london" },
    } },
  },
  notes: {
    "27003_565881899321950": { sl: 28300, emo: "FOMO", note: "Entrée trop tôt", setup: "s1" },
    "day_2026-11-11": { plan: "Attendre Londres", recap: "Plan non respecté" },
    "week_2026-11-09": { good: "GBPUSD", fix: "Pas de NAS" },
  },
}

describe("Atlas → terminal", () => {
  it("convertit l'heure de Paris et l'heure serveur MT5 en UTC", () => {
    expect(serverToUtc("2026.11.11 15:13:00", "paris")?.toISOString()).toBe("2026-11-11T14:13:00.000Z")
    expect(serverToUtc("2026.07.01 10:00", "paris")?.toISOString()).toBe("2026-07-01T08:00:00.000Z")
    expect(serverToUtc("2026.11.11 15:13:00", "ny")?.toISOString()).toBe("2026-11-11T13:13:00.000Z")
    expect(serverToUtc("11.11.2026 15:13", 0)?.toISOString()).toBe("2026-11-11T15:13:00.000Z")
    expect(serverToUtc("pas une date")).toBeNull()
  })

  it("reprend le compte, les trades, les annotations, les setups et les revues", () => {
    const r = parseAtlasExport(JSON.stringify(dump))
    expect(r.accounts).toHaveLength(1)
    const a = r.accounts[0]
    expect(a).toMatchObject({ login: "27003", firm: "The5ers", size: 5000, riskMaxPct: 2, dailyLossPct: null, slRequired: true, maxTradesPerDay: 5 })
    expect(a.stages[1]).toEqual({ name: "2e évaluation", size: 10000, target: 6 })
    expect(a.trades).toHaveLength(2)
    const nas = a.trades[0]
    expect(nas).toMatchObject({ ticket: "565881899321950", side: "short", stopLoss: 28300, emotionBefore: "FOMO", notes: "Entrée trop tôt", setup: "Cassure" })
    expect(nas.openTime.toISOString()).toBe("2026-11-11T14:13:00.000Z")
    expect(a.trades[1].setup).toBe("Cassure") // classé par le code « CASS » du commentaire
    expect(r.setups[0]).toMatchObject({ name: "Cassure", code: "CASS", checklist: ["Niveau tracé"] })
    expect(r.reviews).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: "day", date: "2026-11-11", plan: "Attendre Londres" }),
      expect.objectContaining({ kind: "week", date: "2026-11-09", fix: "Pas de NAS" }),
    ]))
  })

  it("refuse un texte qui n'est pas un export Atlas", () => {
    expect(() => parseAtlasExport("bonjour")).toThrow(/export Atlas/)
    expect(() => parseAtlasExport("{}")).toThrow(/incomplet/)
  })

  it("classe par code entier, sans confondre les mots", () => {
    const s = [{ name: "Cassure", code: "CASS" }, { name: "Liquidité", code: "LIQ" }]
    expect(matchSetup("liq asia", s)?.name).toBe("Liquidité")
    expect(matchSetup("CASSURE", s)).toBeNull()
    expect(matchSetup(null, s)).toBeNull()
  })
})

describe("Rapport MT5 HTML", () => {
  const html = `<table>
    <tr><td>Account:</td><td colspan="3"><b>27003 (USD, FivePercentOnline-Real)</b></td></tr>
    <tr><th colspan="13">Positions</th></tr>
    <tr><td>2026.11.12 12:11:00</td><td>565881899773073</td><td>GBPUSD</td><td>sell</td><td class="hidden">x</td><td>0.31</td><td>1.32722</td><td>1.32900</td><td></td><td>2026.11.12 14:11:00</td><td>1.32527</td><td>-1.24</td><td>0.00</td><td>60.45</td></tr>
    <tr><th colspan="13">Deals</th></tr>
    <tr><td>2026.11.12 12:11:00</td><td>1</td><td>GBPUSD</td><td>sell</td><td>in</td><td>0.31</td><td>1.32722</td><td>565881899773073</td><td>-0.62</td><td>0</td><td>0</td><td>0</td><td>5000</td><td>CASS</td></tr>
  </table>`
  it("lit les positions, le stop, le compte et le commentaire d'entrée", () => {
    const r = parseMt5Report(htmlRows(html), "ny")
    expect(r.login).toBe("27003")
    expect(r.trades).toHaveLength(1)
    expect(r.trades[0]).toMatchObject({ ticket: "565881899773073", symbol: "GBPUSD", side: "short", volume: 0.31, openPrice: 1.32722, stopLoss: 1.329, takeProfit: null, closePrice: 1.32527, commission: -1.24, profit: 60.45, comment: "CASS" })
    expect(r.trades[0].openTime.toISOString()).toBe("2026-11-12T10:11:00.000Z")
  })
})

describe("réimport : compléter sans écraser", () => {
  it("remplit le stop manquant d'un trade déjà collé depuis The5ers", () => {
    const cur = { stopLoss: null, takeProfit: null, closePrice: 1.1, comment: null }
    expect(missingFields(cur, { stopLoss: 1.095, takeProfit: 1.11, closePrice: 1.1, comment: "CRT" })).toEqual({ stopLoss: 1.095, takeProfit: 1.11, comment: "CRT" })
  })
  it("n'écrase jamais une valeur déjà saisie", () => {
    const cur = { stopLoss: 1.09, takeProfit: 1.12, closePrice: 1.1, comment: "mon commentaire" }
    expect(missingFields(cur, { stopLoss: 1.095, takeProfit: 1.11, closePrice: 1.2, comment: "autre" })).toEqual({})
  })
})

describe("import TradeLocker", () => {
  const fills = `Symbol,Side,Qty,Fill Price,Profit,Swap,Date/Time,Order ID,Commission,Trade ID,Position ID
EURUSD,Buy,0.1,1.07922,34.7,0,"12/11/2026, 16:34:12",900002,0,2,700001
EURUSD,Sell,0.1,1.08269,0,0,"12/11/2026, 12:39:11",900001,-0.4,1,700001
GBPUSD,Buy,0.2,1.3,0,0,"12/11/2026, 13:00:00",900005,-0.5,3,700009`
  const orders = `Symbol,Side,Type,Qty,Limit Price,Stop Price,Fill Price,Date/Time,Status,Order ID,Parent Order,Parent Position
EURUSD,Buy,Stop Loss,0.1,,1.08508,1.08508,"12/11/2026, 12:39:11",Cancelled,900003,900001,
EURUSD,Buy,Take Profit,0.1,1.07728,,,"12/11/2026, 12:39:11",Cancelled,900004,900001,
EURUSD,Buy,Stop Loss,0.1,,1.0827,1.0827,"12/11/2026, 12:39:11",Cancelled,900006,,700001`
  it("regroupe les exécutions par position et garde le stop d'origine", async () => {
    const { parseTradeLocker } = await import("@/lib/terminal/journal-calc")
    const r = parseTradeLocker([orders, fills])
    expect(r.trades).toHaveLength(1) // la position GBPUSD encore ouverte est écartée
    const t = r.trades[0]
    expect(t).toMatchObject({ ticket: "700001", side: "short", openPrice: 1.08269, closePrice: 1.07922, stopLoss: 1.08508, takeProfit: 1.07728, profit: 34.7, commission: -0.4 })
    expect(t.openTime.toISOString()).toBe("2026-12-11T11:39:11.000Z") // heure de Paris
    expect(r.ordersFile).toBe(true)
  })
  it("fonctionne sans le fichier des ordres (sans stop)", async () => {
    const { parseTradeLocker } = await import("@/lib/terminal/journal-calc")
    const r = parseTradeLocker([fills])
    expect(r.trades[0].stopLoss).toBeNull()
    expect(r.ordersFile).toBe(false)
  })
})

describe("import TradeLocker : fichier manquant", () => {
  it("explique qu'il manque l'historique des trades", async () => {
    const { parseTradeLocker } = await import("@/lib/terminal/journal-calc")
    const orders = `Symbol,Side,Type,Qty,Limit Price,Stop Price,Fill Price,Date/Time,Status,Order ID,Parent Order,Parent Position
EURUSD,Buy,Stop Loss,0.1,,1.08508,1.08508,"12/11/2026, 12:39:11",Cancelled,900003,900001,`
    expect(() => parseTradeLocker([orders])).toThrow(/historique des trades/)
  })
})

describe("statistiques par rang du jour et après une perte", () => {
  it("classe les trades dans l'ordre d'ouverture de chaque journée", async () => {
    const { computeStats } = await import("@/lib/terminal/journal-calc")
    const mk = (open: string, profit: number) => ({ symbol: "EURUSD", side: "long" as const, volume: 1, openPrice: 1.1, closePrice: 1.1 + profit / 100000, stopLoss: 1.099, takeProfit: null, openTime: open, closeTime: open, commission: 0, swap: 0, profit })
    const s = computeStats([mk("2026-12-01T08:00:00Z", -100), mk("2026-12-01T09:00:00Z", 200), mk("2026-12-01T10:00:00Z", -100), mk("2026-12-02T08:00:00Z", 100)] as never)
    const rank = Object.fromEntries(s.byRank.map((b) => [b.key, b.n]))
    expect(rank).toEqual({ "1er trade du jour": 2, "2e trade du jour": 1, "3e trade et plus": 1 })
    const after = Object.fromEntries(s.byAfter.map((b) => [b.key, b.n]))
    expect(after).toEqual({ "Après une perte": 2, "Après un gain": 1 })
    expect(s.byRank.find((b) => b.key === "2e trade du jour")!.avgR).toBeCloseTo(2, 6)
  })
})
