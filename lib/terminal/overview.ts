import "server-only"
import { getBars } from "./market"
import { resolveSymbol } from "./symbols"
import { logReturns, percentileRank, periodsPerYear, rollingVol } from "./quant-stats-calc"

/** Devises dont les annonces font bouger l'actif (pour filtrer le calendrier et les actualités). */
export function currenciesOf(symbol: string, cls: string): string[] {
  if (cls === "forex" && symbol.length === 6) return [symbol.slice(0, 3), symbol.slice(3)]
  const map: Record<string, string[]> = { GER40: ["EUR"], FRA40: ["EUR"], STOXX50: ["EUR"], UK100: ["GBP"], JP225: ["JPY"], HK50: ["CNY", "USD"], AUS200: ["AUD"], CH20: ["CHF"] }
  return map[symbol] ?? ["USD"]
}

/**
 * Fiche d'un instrument : cours, performances, plus haut et plus bas sur un an, volatilité réalisée et son rang,
 * ATR, position face aux moyennes 50 et 200 jours. Des faits ; la direction reste à l'utilisateur.
 */
export async function getOverview(input: string) {
  const info = resolveSymbol(input)
  if (!info) throw new Error("Symbole invalide")
  const d = await getBars(info.symbol, "1d")
  const b = d.bars
  if (b.length < 30) throw new Error(d.error ?? "Historique insuffisant")
  const last = b.at(-1)!, prev = b.at(-2)!
  const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
  const at = (days: number) => { const lim = last.t - days * 86400; for (let i = b.length - 1; i >= 0; i--) if (b[i].t <= lim) return b[i].c; return null }
  const ytdBase = b.filter((x) => day(x.t).slice(0, 4) < day(last.t).slice(0, 4)).at(-1)?.c ?? null
  const pct = (base: number | null) => (base ? (last.c / base - 1) * 100 : null)
  const year = b.filter((x) => x.t >= last.t - 365 * 86400)
  const hi = Math.max(...year.map((x) => x.h)), lo = Math.min(...year.map((x) => x.l))
  const ppy = periodsPerYear(info.cls)
  const r = logReturns(b.map((x) => x.c))
  const v20 = rollingVol(r, 20, ppy)
  const tr = b.slice(-15).map((x, i, a) => (i ? Math.max(x.h - x.l, Math.abs(x.h - a[i - 1].c), Math.abs(x.l - a[i - 1].c)) : x.h - x.l)).slice(1)
  const atr = tr.reduce((s, v) => s + v, 0) / (tr.length || 1)
  const sma = (n: number) => (b.length >= n ? b.slice(-n).reduce((s, x) => s + x.c, 0) / n : null)
  const m50 = sma(50), m200 = sma(200)
  return {
    symbol: info.symbol, name: info.name, cls: info.cls, decimals: info.decimals, source: d.source, currency: d.currency ?? null, exchange: d.exchange ?? null,
    last: last.c, change: last.c - prev.c, changePct: (last.c / prev.c - 1) * 100, time: last.t, dayHigh: last.h, dayLow: last.l,
    perf: [
      { label: "1 sem.", v: pct(at(7)) }, { label: "1 mois", v: pct(at(30)) }, { label: "3 mois", v: pct(at(91)) },
      { label: "6 mois", v: pct(at(182)) }, { label: "Depuis janv.", v: pct(ytdBase) }, { label: "1 an", v: pct(at(365)) },
    ],
    range52: { hi, lo, pos: hi > lo ? ((last.c - lo) / (hi - lo)) * 100 : null },
    vol: { v20: v20.at(-1) ?? null, rank: percentileRank(v20), atr, atrPct: (atr / last.c) * 100 },
    ma: { m50, m200, d50: m50 ? (last.c / m50 - 1) * 100 : null, d200: m200 ? (last.c / m200 - 1) * 100 : null },
    spark: b.slice(-120).map((x) => x.c),
    currencies: currenciesOf(info.symbol, info.cls),
  }
}
