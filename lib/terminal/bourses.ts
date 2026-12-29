import "server-only"
import { BOURSES, bourseStats, type DayClose } from "./bourses-calc"
import { getBars, mapLimit, type BarsResult } from "./market"

const days = (r: BarsResult | null): DayClose[] => (r && r.source && r.source !== "demo" ? r.bars.map((b) => ({ d: new Date(b.t * 1000).toISOString().slice(0, 10), c: b.c })) : [])

/** Indices et ETF pays, avec performance depuis janvier en monnaie locale et en dollars. */
export async function getBourses() {
  const pairs = [...new Set(BOURSES.flatMap((b) => (b.fx ? [b.fx] : [])))]
  const fx = new Map(await mapLimit(pairs, 4, async (p) => [p, days(await getBars(p, "1d").catch(() => null))] as const))
  const rows = await mapLimit(BOURSES, 5, async (b) => {
    const s = days(await getBars(b.symbol, "1d").catch(() => null)), st = bourseStats(s, b.fx ? fx.get(b.fx)! : null, b.inv)
    // Indice ou ETF déjà coté en dollars : les deux performances sont la même
    return { ...b, stats: st ? { ...st, ytdUsd: b.fx ? st.ytdUsd : st.ytd } : null }
  })
  if (!rows.some((r) => r.stats)) throw new Error("Bourses mondiales : cours indisponibles")
  const known = rows.filter((r) => r.stats?.chgPct != null), up = known.filter((r) => r.stats!.chgPct! > 0).length
  return {
    rows, up, of: known.length,
    byIso: Object.fromEntries(known.flatMap((r) => r.iso.map((i) => [i, { label: r.label, pct: r.stats!.chgPct!, date: r.stats!.date, etf: !!r.etf }]))) as Record<string, { label: string; pct: number; date: string; etf: boolean }>,
    note: "Variation de la dernière séance connue de chaque place : l'Asie a déjà clôturé quand New York ouvre. « ETF » : fonds du pays coté à New York en dollars, utilisé quand l'indice local n'est pas disponible gratuitement ; il suit donc les heures américaines. Cadre autour du pourcentage : mouvement d'au moins deux fois l'amplitude habituelle sur 60 séances. Cours différés.",
  }
}
