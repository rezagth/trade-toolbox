import { isComplete, normMarket, type Prep, type PrepTrade } from "./prep-calc"

export type ReviewSignal = { market: string; dir: 1 | -1; t: number; price: number; r: number | null }
export type ReviewItem =
  | { kind: "pris"; at: number; market: string; dir: 1 | -1; setupR: number | null; tradeR: number | null; checklist: boolean; open: boolean }
  | { kind: "rate"; at: number; market: string; dir: 1 | -1; setupR: number | null }
  | { kind: "hors"; at: number; market: string; dir: 1 | -1; tradeR: number | null; checklist: boolean; open: boolean }

const sideDir = (s: string) => (/^b|^l|achat/i.test(s) ? 1 : -1) as 1 | -1

/**
 * Revue : chaque setup détecté (entrée CISD) est relié au trade du même marché et du même sens ouvert
 * entre 5 min avant et 60 min après l'entrée. Restent les setups ratés et les trades pris hors setup.
 * Pour chaque trade on indique s'il avait une checklist complète.
 */
export function buildReview(signals: ReviewSignal[], trades: (PrepTrade & { closed?: boolean })[], preps: Prep[], since: number): { items: ReviewItem[]; taken: number; missed: number; outside: number; withChecklist: number } {
  const ts = trades.filter((t) => new Date(t.openTime).getTime() >= since && normMarket(t.symbol))
  const sig = signals.filter((s) => s.t * 1000 >= since).sort((a, b) => a.t - b.t)
  const used = new Set<string>()
  const prepFor = (t: PrepTrade) => {
    const at = new Date(t.openTime).getTime(), m = normMarket(t.symbol), d = sideDir(t.side)
    return preps.some((p) => p.market === m && p.dir === d && at - p.at >= -5 * 60_000 && at - p.at <= 45 * 60_000 && isComplete(p))
  }
  const items: ReviewItem[] = []
  for (const s of sig) {
    const t = ts
      .filter((x) => !used.has(x.id) && normMarket(x.symbol) === s.market && sideDir(x.side) === s.dir)
      .map((x) => ({ x, d: new Date(x.openTime).getTime() - s.t * 1000 }))
      .filter((c) => c.d >= -5 * 60_000 && c.d <= 60 * 60_000)
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0]?.x
    if (t) {
      used.add(t.id)
      items.push({ kind: "pris", at: s.t * 1000, market: s.market, dir: s.dir, setupR: s.r, tradeR: t.r, checklist: prepFor(t), open: t.closed === false })
    } else items.push({ kind: "rate", at: s.t * 1000, market: s.market, dir: s.dir, setupR: s.r })
  }
  for (const t of ts) {
    if (used.has(t.id)) continue
    items.push({ kind: "hors", at: new Date(t.openTime).getTime(), market: normMarket(t.symbol)!, dir: sideDir(t.side), tradeR: t.r, checklist: prepFor(t), open: t.closed === false })
  }
  items.sort((a, b) => b.at - a.at)
  const tradesIn = items.filter((i) => i.kind !== "rate") as Extract<ReviewItem, { checklist: boolean }>[]
  return {
    items,
    taken: items.filter((i) => i.kind === "pris").length,
    missed: items.filter((i) => i.kind === "rate").length,
    outside: items.filter((i) => i.kind === "hors").length,
    withChecklist: tradesIn.filter((i) => i.checklist).length,
  }
}
