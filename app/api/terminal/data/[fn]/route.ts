import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { getBars, getQuotes, TIMEFRAMES, type Timeframe } from "@/lib/terminal/market"
import { getCorrelation, getIntraday, getRisk, getScreener, getSectors, getTech } from "@/lib/terminal/boards"
import { getCot, getCurve, getEconomy } from "@/lib/terminal/macro"
import { getCompany, getInsiders, SecConfigError } from "@/lib/terminal/sec"
import { computeRatios } from "@/lib/terminal/sec-parse"
import { isEquity, resolveSymbol, sectorOf, UNIVERSE } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"

/**
 * Données de marché du terminal, lecture seule : /api/terminal/data/<fonction>?s=SYMBOLE
 * quotes, bars, tech, intraday, company, insiders, economy, curve, cot, risk, sectors, screener, corr.
 */
const HANDLERS: Record<string, (q: URLSearchParams) => Promise<unknown>> = {
  quotes: async (q) => getQuotes((q.get("s") ?? "").split(",")),
  bars: async (q) => {
    const tf = (TIMEFRAMES.includes(q.get("tf") as Timeframe) ? q.get("tf") : "1d") as Timeframe
    return getBars(sym(q), tf)
  },
  tech: async (q) => getTech(sym(q)),
  intraday: async (q) => getIntraday(sym(q), (["5m", "15m"].includes(q.get("tf") ?? "") ? q.get("tf") : "5m") as Timeframe),
  company: async (q) => {
    const s = sym(q)
    if (!isEquity(resolveSymbol(s))) throw new Error("Fondamentaux disponibles pour les actions US uniquement")
    const [c, bars] = await Promise.all([getCompany(s), getBars(s, "1d")])
    const price = bars.bars.at(-1)?.c ?? null
    const sector = sectorOf(resolveSymbol(s)!.symbol)
    return { ...c, price, priceSource: bars.source, ratios: computeRatios(c.facts, price), sector, peers: sector ? UNIVERSE[sector].filter((x) => x !== resolveSymbol(s)!.symbol) : [] }
  },
  peers: async (q) => {
    const list = (q.get("s") ?? "").split(",").filter((x) => isEquity(resolveSymbol(x))).slice(0, 8)
    const out = []
    for (const s of list) {
      try {
        const [c, bars] = await Promise.all([getCompany(s), getBars(s, "1d")])
        const price = bars.bars.at(-1)?.c ?? null
        out.push({ symbol: resolveSymbol(s)!.symbol, name: c.company.name, price, ratios: computeRatios(c.facts, price) })
      } catch (e) {
        out.push({ symbol: s, error: (e as Error).message })
      }
    }
    return out
  },
  insiders: async (q) => getInsiders(sym(q)),
  economy: async () => getEconomy(),
  curve: async () => getCurve(),
  cot: async () => getCot(),
  risk: async () => getRisk(),
  sectors: async () => getSectors(),
  screener: async (q) => getScreener(q.get("preset") ?? "all"),
  corr: async (q) => getCorrelation((q.get("s") ?? "").split(",").filter(Boolean), q.get("w") === "120" ? 120 : 60),
}

function sym(q: URLSearchParams) {
  const s = q.get("s") ?? ""
  if (!resolveSymbol(s)) throw new Error("Symbole invalide")
  return s
}

export async function GET(req: Request, ctx: { params: Promise<{ fn: string }> }) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const { fn } = await ctx.params
  const h = HANDLERS[fn]
  if (!h) return NextResponse.json({ error: "Fonction inconnue" }, { status: 404 })
  try {
    return NextResponse.json(await h(new URL(req.url).searchParams))
  } catch (e) {
    const status = e instanceof SecConfigError ? 503 : 400
    return NextResponse.json({ error: (e as Error).message }, { status })
  }
}
