import "server-only"
import { getBars, hourlyHistory, mapLimit, memo } from "./market"
import { techSummary } from "./indicators"
import { resolveSymbol } from "./symbols"
import { hourStats, scanBars } from "./scan-calc"
import { ictLevels, structureBreaks } from "./ict"

export const SCAN_UNIVERSE: Record<string, string[]> = {
  Forex: ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "EURJPY", "GBPJPY", "EURCHF", "AUDJPY", "CADJPY", "EURAUD", "GBPAUD", "AUDNZD"],
  Indices: ["US500", "NAS100", "US30", "RUT", "GER40", "FRA40", "UK100", "JP225"],
  "Matières premières": ["XAUUSD", "XAGUSD", "USOIL", "UKOIL", "NATGAS", "COPPER"],
  Crypto: ["BTCUSD", "ETHUSD"],
  Actions: ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM", "AVGO", "LLY", "XOM", "UNH"],
}

/** Scanner technique journalier sur tout l'univers : tendance, régime, cassures, divergences, compressions. */
export async function getScan(group = "Tous") {
  const list = group === "Tous" ? Object.values(SCAN_UNIVERSE).flat() : SCAN_UNIVERSE[group] ?? []
  const rows = await memo(`scan:${group}`, 15 * 60_000, () => mapLimit(list, 3, async (s) => {
    const r = await getBars(s, "1d").catch(() => null)
    if (!r?.bars.length || r.source === "demo") return null
    const t = techSummary(r.bars)
    const sc = scanBars(r.bars)
    const st = structureBreaks(r.bars.slice(-120), 2)
    const info = resolveSymbol(s)
    const lastBreak = st.breaks.at(-1)
    return {
      symbol: s, name: info?.name ?? s, cls: info?.cls ?? "", price: r.bars.at(-1)!.c, decimals: info?.decimals ?? 2,
      changePct: t?.changePct ?? null, rating: t?.rating ?? null, score: t?.score ?? 0, trend: t?.trend ?? null,
      adx: sc.adx, regime: sc.regime, rsi: sc.rsi, atrPct: sc.atrPct, signals: sc.signals,
      structure: st.trend, lastBreak: lastBreak ? { kind: lastBreak.kind, dir: lastBreak.dir, date: new Date(lastBreak.t * 1000).toISOString().slice(0, 10) } : null,
      perf: t?.perf ?? null, source: r.source,
    }
  }).then((x) => x.filter((v): v is NonNullable<typeof v> => !!v)))
  return { group, groups: ["Tous", ...Object.keys(SCAN_UNIVERSE)], rows, asOf: new Date().toISOString() }
}

/** Statistiques horaires d'un actif sur 2 ans (heure de Paris) et niveaux ICT du jour. */
export async function getHourStats(s: string) {
  const info = resolveSymbol(s)
  if (!info) throw new Error("Symbole inconnu")
  const [h, m5] = await Promise.all([hourlyHistory(info.symbol), getBars(info.symbol, "5m").catch(() => null)])
  if (!h.bars.length) throw new Error(h.error ?? "Pas d'historique horaire")
  return { symbol: info.symbol, name: info.name, ...hourStats(h.bars), levels: m5?.bars.length ? ictLevels(m5.bars) : [], decimals: info.decimals ?? 2, source: h.source }
}
