/**
 * Actualités filtrées pour les marchés tradés, et alertes par mots-clés (fonction pure).
 * Les étiquettes de l'actualité (tagNews) sont traduites vers les 6 marchés : SPX → US500 et US30,
 * Fed, dollar et taux US → tous les marchés cotés en dollar.
 */
export type NewsItem = { title: string; url: string; date: string | null; source: string; symbols: string[]; impact: "high" | "medium" | "low"; official: boolean }
export type WatchedNews = NewsItem & { markets: string[]; keywords: string[]; at: number | null }

const MAP: Record<string, string[]> = {
  SPX: ["US500", "US30"], NAS100: ["NAS100"], DXY: ["EURUSD", "GBPUSD", "XAUUSD"], US10Y: ["US500", "NAS100", "XAUUSD"],
  EURUSD: ["EURUSD"], GER40: ["EURUSD"], GBPUSD: ["GBPUSD"], UK100: ["GBPUSD"], XAUUSD: ["XAUUSD"],
}
export const DEFAULT_KEYWORDS = ["Powell", "Lagarde", "Bailey", "tariff", "rate cut", "rate hike", "ceasefire"]

/** GDELT donne « 20261215T083000Z », les flux RSS une date lisible. */
export function newsTime(d: string | null): number | null {
  if (!d) return null
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(d)
  const t = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : Date.parse(d)
  return Number.isFinite(t) ? t : null
}

export function watchNews(items: NewsItem[], markets: string[], keywords: string[], now = Date.now(), maxAgeH = 24): WatchedNews[] {
  const kws = keywords.map((k) => k.trim()).filter(Boolean)
  return items.map((i) => {
    const ms = [...new Set(i.symbols.flatMap((s) => MAP[s] ?? (markets.includes(s) ? [s] : [])))].filter((m) => markets.includes(m))
    const hit = kws.filter((k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(i.title))
    return { ...i, markets: ms, keywords: hit, at: newsTime(i.date) }
  })
    .filter((i) => (i.markets.length || i.keywords.length) && (i.at == null || now - i.at <= maxAgeH * 3_600_000))
    .sort((a, b) => Number(b.keywords.length > 0 || b.impact === "high") - Number(a.keywords.length > 0 || a.impact === "high") || (b.at ?? 0) - (a.at ?? 0))
}
