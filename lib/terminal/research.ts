import "server-only"
import { mapLimit } from "./market"
import { classifyResearch, mergeResearch, RESEARCH_FEEDS } from "./research-calc"
import { cached, fetchText } from "./sources"
import { parseRss, type FeedItem } from "./world-calc"

/** Études, billets et discours officiels : titre et résumé publiés dans les flux ; le texte complet se lit chez l'auteur. */
export async function getResearch() {
  const missing: string[] = []
  const lists = await mapLimit(RESEARCH_FEEDS, 4, async (f) => {
    const items = await cached("research", f.url, 3 * 3_600_000, async () => parseRss(await fetchText(f.url, 20000), f.source), { valid: (v) => v.length > 0 }).catch(() => { missing.push(f.source); return [] as FeedItem[] })
    return items.slice(0, 40).map((i) => classifyResearch(i, f))
  })
  const items = mergeResearch(lists.flat())
  if (!items.length) throw new Error("Recherche : aucune banque centrale ne répond")
  return { items, missing, note: "Publications gratuites de la Fed, de la BCE, de la Banque d'Angleterre et de la Banque des règlements internationaux (BRI). Les études des banques privées sont réservées à leurs clients. Devises et thèmes sont repérés automatiquement dans le titre et le résumé." }
}
