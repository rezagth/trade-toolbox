import "server-only"
import { kvGet, kvList, kvPut } from "./kv"
import { getBars, mapLimit } from "./market"
import { prepared } from "./sources"
import type { Day, Trade } from "./bot-calc"
import { STOCK_EXEC_RISK_PCT } from "./exec-stocks-calc"
import { report, stockTrades, STOCK_REF, STOCK_RULE, STOCKS, toDays } from "./stocks-paper-calc"

/**
 * Test sans argent n° 2 (décidé le 17/12/2026) : IBS < 0,1 sur 99 grosses actions US, en plus du robot de 35 règles.
 * Rien n'est exécuté : le terminal note ce que la règle aurait fait, à partir du soir où le test commence. Les signaux
 * de chaque soir sont figés (clé stocks:v1:snap:<date>) pour qu'un résultat ne puisse pas être réécrit après coup.
 */
const START = "stocks:v1:start", SNAP = "stocks:v1:snap:"
export const STOCK_RISK_PCT = STOCK_EXEC_RISK_PCT   // même risque que l'exécution sur le compte démo (0,05 %)

async function compute() {
  const loaded = await mapLimit(STOCKS, 4, async (s) => {
    try {
      const r = await getBars(s, "1d")
      return { symbol: s, days: toDays(r.bars), error: r.error ?? null }
    } catch (e) {
      return { symbol: s, days: [] as Day[], error: (e as Error).message }
    }
  })
  const ok = loaded.filter((x) => x.days.length >= 30)
  const trades: (Trade & { name: string })[] = ok.flatMap((x) => stockTrades(x.symbol, x.days).map((t) => ({ ...t, name: x.symbol })))
  const lastDate = ok.map((x) => x.days.at(-1)!.date).sort().pop() ?? null
  let start = await kvGet<{ date: string; at: string }>(START)
  if (!start && lastDate) {
    start = { date: lastDate, at: new Date().toISOString() }
    await kvPut(START, start).catch(() => {})
  }
  const dates = [...new Set(ok.flatMap((x) => x.days.map((d) => d.date)))].sort()
  const forward = start ? trades.filter((t) => t.entryDate >= start!.date) : []
  const fwdDates = start ? dates.filter((d) => d >= start!.date) : []
  const replayFrom = dates[Math.min(dates.length - 1, 30)] ?? null    // après les 30 premiers jours (ATR)
  const replay = replayFrom ? trades.filter((t) => t.entryDate >= replayFrom) : []
  return {
    asOf: lastDate, start, rule: STOCK_RULE, ref: STOCK_REF, riskPct: STOCK_RISK_PCT,
    universe: { total: STOCKS.length, ok: ok.length, errors: loaded.filter((x) => x.days.length < 30).map((x) => ({ symbol: x.symbol, error: x.error ?? "historique trop court" })) },
    signals: forward.filter((t) => t.open && t.entryDate === lastDate),
    open: forward.filter((t) => t.open).sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    closed: forward.filter((t) => !t.open).sort((a, b) => (b.exitDate ?? "").localeCompare(a.exitDate ?? "")).slice(0, 80),
    forward: report(forward, fwdDates, STOCK_RISK_PCT),
    replay: { from: replayFrom, ...report(replay, dates.filter((d) => d >= (replayFrom ?? "")), STOCK_RISK_PCT) },
    openRisk: { positions: forward.filter((t) => t.open).length, pct: forward.filter((t) => t.open).length * STOCK_RISK_PCT },
  }
}

export type StocksPaperState = Awaited<ReturnType<typeof compute>> & { preparedAt: number; snapshots: number }

/** Servi tout prêt (99 historiques à charger) : recalculé en arrière-plan toutes les 30 minutes au plus. */
export async function getStocksPaper(): Promise<StocksPaperState> {
  const s = await prepared("stocks-paper:v1", 30 * 60_000, compute, { maxStaleMs: 24 * 3_600_000 })
  const snaps = await kvList<unknown>(SNAP)
  return { ...s, snapshots: snaps.length }
}

/** Tâche planifiée : recalcule et fige les signaux du dernier soir clôturé (une fois par jour). */
export async function snapshotStocks(): Promise<{ recorded: boolean; date: string | null; signals: number }> {
  const s = await getStocksPaper()
  if (!s.asOf) return { recorded: false, date: null, signals: 0 }
  const key = `${SNAP}${s.asOf}`
  if (await kvGet(key)) return { recorded: false, date: s.asOf, signals: s.signals.length }
  await kvPut(key, { date: s.asOf, at: new Date().toISOString(), signals: s.signals.map((t) => ({ market: t.market, entryDate: t.entryDate, entry: t.entry, stop: t.stop })) })
  return { recorded: true, date: s.asOf, signals: s.signals.length }
}
