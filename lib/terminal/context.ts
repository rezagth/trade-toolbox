import "server-only"
import { compareEconomies, exposures, newsKind, type EcoRow } from "./context-calc"
import { getGeo, getNews } from "./fxgeo"
import type { getChokepoints } from "./geo2"
import type { getCountryScores } from "./intel"
import { currenciesOf } from "./overview"
import { resolveSymbol } from "./symbols"
import { slowView } from "./views"
import type { getWorld } from "./world"

type R<T extends (...a: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>

/** Volets macro et géopolitique du dossier d'un actif. Chaque source qui manque est signalée sans bloquer les autres. */
export async function getAssetContext(input: string) {
  const info = resolveSymbol(input)
  if (!info) throw new Error("Symbole inconnu")
  const currencies = currenciesOf(info.symbol, info.cls), ex = exposures(info.symbol, currencies), missing: string[] = []
  const safe = async <T,>(l: string, p: Promise<T>) => { try { return await p } catch { missing.push(l); return null } }
  const [world, pays, geo, chok, news] = await Promise.all([
    safe("économies", slowView<R<typeof getWorld>>("world")), safe("risque par pays", slowView<R<typeof getCountryScores>>("pays")), safe("thèmes de presse", getGeo()),
    ex.chokes.length ? safe("points de passage", slowView<R<typeof getChokepoints>>("chok")) : null, safe("actualités", getNews(info.symbol)),
  ])
  const eco = (c: string | undefined) => (c ? ((world?.rows.find((r) => r.ccy === c) as EcoRow | undefined) ?? null) : null)
  const pick = (r: EcoRow | null) => r && { ccy: r.ccy, name: r.name, flag: r.flag }
  // Devises : les deux pays face à face. Autres actifs : la zone dont dépend l'actif, face aux États-Unis si ce n'est pas eux.
  const a = eco(currencies[0]), b = eco(currencies[1] ?? (currencies[0] !== "USD" ? "USD" : undefined))
  return {
    symbol: info.symbol, name: info.name, cls: info.cls, a: pick(a), b: pick(b), ...compareEconomies(a, b),
    countries: (pays?.rows ?? []).filter((r) => ex.iso.includes(r.iso)).map((r) => ({ iso: r.iso, name: r.name, flag: r.flag, score: r.score, level: r.level, chg: r.chg, z: r.gpr?.z ?? null, current: r.macro.current })),
    themes: ex.themes.map((t) => { const g = geo?.themes.find((x) => x.id === t.id); return { ...t, level: !g ? null : g.loading ? g.gheat?.level ?? null : g.heat.level ?? null, ratio: !g ? null : g.loading ? g.gheat?.ratio ?? null : g.heat.ratio ?? null } }).sort((x, y) => (y.ratio ?? 0) - (x.ratio ?? 0)),
    chokes: ex.chokes.map((c) => { const x = chok?.rows.find((r) => r.id === c.id); return { ...c, level: x?.heat.level ?? null } }),
    headlines: (news && !news.filteredEmpty ? news.items : []).slice(0, 8).map((i) => ({ title: i.title, url: i.url, date: i.date, source: i.source, kind: newsKind(i.title) })),
    missing,
  }
}
