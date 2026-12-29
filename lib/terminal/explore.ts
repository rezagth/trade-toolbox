import "server-only"
import { CATALOG, validId, type Pt } from "./explore-calc"
import { fredSeries } from "./macro"
import { getBars, mapLimit } from "./market"
import { resolveSymbol } from "./symbols"

/** Séries de l'explorateur : FRED ou cours d'un actif, six au plus. */
export async function getSeries(ids: string[], start: string) {
  const list = [...new Set(ids.map((i) => i.trim()).map((i) => `${i.slice(0, 2).toLowerCase()}${i.slice(2).toUpperCase()}`))].filter(validId).slice(0, 6)
  if (!list.length) throw new Error("Aucune série valide")
  const from = /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : "2015-01-01"
  const series = await mapLimit(list, 3, async (id) => {
    const cat = CATALOG.find((c) => c.id === id), code = id.slice(2)
    if (id.startsWith("f:")) {
      const points: Pt[] = await fredSeries(code, from)
      return { id, label: cat?.label ?? `FRED ${code}`, unit: cat?.unit ?? "", source: "FRED", points, error: points.length ? null : "série introuvable ou source indisponible" }
    }
    const info = resolveSymbol(code)
    if (!info) return { id, label: code, unit: "", source: "Cours", points: [] as Pt[], error: "symbole inconnu" }
    // Historique hebdomadaire au-delà de 2 ans : plus long, et suffisant pour comparer avec des séries mensuelles
    const long = Date.now() - Date.parse(from) > 2 * 365 * 86_400_000
    const b = await getBars(info.symbol, long ? "1wk" : "1d").catch(() => null)
    const demo = b?.source === "demo", points = (demo ? [] : b?.bars ?? []).map((x) => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), value: x.c })).filter((p) => p.date >= from)
    return { id, label: cat?.label ?? info.name, unit: cat?.unit ?? "", source: "Cours", points, error: points.length ? null : "cours indisponible" }
  })
  return { series, from }
}
