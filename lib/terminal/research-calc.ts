/** Recherche des banques centrales et de la BRI : classement par devise et par thème (sans réseau). */
import { hawkDove, type FeedItem } from "./world-calc"

export type ResearchKind = "Étude" | "Billet" | "Discours"
export const RESEARCH_FEEDS: { source: string; url: string; kind: ResearchKind; ccy: string | null }[] = [
  { source: "Fed (notes)", url: "https://www.federalreserve.gov/feeds/feds_notes.xml", kind: "Billet", ccy: "USD" },
  { source: "Fed (études)", url: "https://www.federalreserve.gov/feeds/feds.xml", kind: "Étude", ccy: "USD" },
  { source: "Fed de New York", url: "https://libertystreeteconomics.newyorkfed.org/feed/", kind: "Billet", ccy: "USD" },
  { source: "BCE (blog)", url: "https://www.ecb.europa.eu/rss/blog.html", kind: "Billet", ccy: "EUR" },
  { source: "BCE (études)", url: "https://www.ecb.europa.eu/rss/wppub.html", kind: "Étude", ccy: "EUR" },
  { source: "Banque d'Angleterre", url: "https://bankunderground.co.uk/feed/", kind: "Billet", ccy: "GBP" },
  { source: "BRI (études)", url: "https://www.bis.org/doclist/wppubls.rss", kind: "Étude", ccy: null },
  { source: "Banquiers centraux (BRI)", url: "https://www.bis.org/doclist/cbspeeches.rss", kind: "Discours", ccy: null },
]

const CCY: [string, RegExp][] = [
  ["USD", /\b(federal reserve|fomc|united states|american|dollar|treasury)\b/i],
  ["EUR", /\b(ecb|european central bank|euro area|eurozone|eurosystem|bank of (france|italy|spain|greece|finland|portugal)|bundesbank|banque de france|german[y]?|euro)\b/i],
  ["GBP", /\b(bank of england|united kingdom|uk|british|sterling)\b/i],
  ["JPY", /\b(bank of japan|japan(ese)?|yen)\b/i],
  ["CHF", /\b(swiss|switzerland)\b/i],
  ["CAD", /\b(bank of canada|canad(a|ian))\b/i],
  ["AUD", /\b(reserve bank of australia|australian?)\b/i],
  ["NZD", /\b(new zealand)\b/i],
  ["CNY", /\b(people's bank of china|chin(a|ese)|renminbi|yuan)\b/i],
]
export const THEMES: [string, RegExp][] = [
  ["Inflation", /\b(inflation|prices?|deflation|cost of living|cpi|pce)\b/i],
  ["Taux et politique monétaire", /\b(monetary policy|interest rates?|policy rate|tightening|easing|quantitative|balance sheet|forward guidance|yields?|yield curve|neutral rate)\b/i],
  ["Devises et flux", /\b(exchange rates?|currenc(y|ies)|fx|foreign exchange|capital flows?|dollar funding|reserves)\b/i],
  ["Emploi et croissance", /\b(employment|unemployment|labou?r|wages?|jobs?|growth|gdp|productivity|recession|business cycle|consumption|spending)\b/i],
  ["Commerce", /\b(tariffs?|trade|imports?|exports?|supply chains?|globali[sz]ation)\b/i],
  ["Marchés et crédit", /\b(stocks?|equit(y|ies)|bonds?|treasury|credit|liquidity|volatility|hedge funds?|repo|banks?|financial stability|leverage|asset prices)\b/i],
  ["Énergie et climat", /\b(oil|gas|energy|climate|carbon|commodit(y|ies))\b/i],
  ["IA et technologie", /\b(ai|artificial intelligence|machine learning|digital|stablecoins?|crypto|tokeni[sz]ation)\b/i],
]
/** Sujets qui servent à lire un marché ; le reste (gouvernance, histoire, démographie…) passe derrière un filtre. */
const MARKET = new Set(["Inflation", "Taux et politique monétaire", "Devises et flux", "Emploi et croissance", "Commerce", "Marchés et crédit", "Énergie et climat"])

export type Research = { title: string; url: string; date: string | null; source: string; kind: ResearchKind; summary: string; currencies: string[]; themes: string[]; market: boolean; tone: { score: number; label: string } | null }
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, s.lastIndexOf(" ", n) > n * 0.6 ? s.lastIndexOf(" ", n) : n)}…`)

export function classifyResearch(i: FeedItem, f: (typeof RESEARCH_FEEDS)[number]): Research {
  const text = `${i.title}. ${i.description}`, found = CCY.filter(([c, re]) => re.test(text) || (c === "USD" && /\bU\.?S\.?(?=\W|$)/.test(text))).map(([c]) => c), themes = THEMES.filter(([, re]) => re.test(text)).map(([t]) => t)
  // La source fixe la devise de ses propres publications ; pour la BRI, elle vient du texte
  const currencies = f.ccy ? [f.ccy, ...found.filter((c) => c !== f.ccy)] : found
  // Le ton n'a de sens que pour un discours de politique monétaire, pas pour une étude universitaire
  const h = f.kind === "Discours" && themes.some((t) => t === "Inflation" || t === "Taux et politique monétaire") ? hawkDove(text) : null
  return { title: i.title.replace(/^FEDS (Note|Paper):\s*/i, ""), url: i.link.replace(/(?<!:)\/\//g, "/"), date: i.date, source: f.source, kind: f.kind, summary: cut(i.description, 900), currencies, themes, market: themes.some((t) => MARKET.has(t)), tone: h && h.score !== 0 ? { score: h.score, label: h.label } : null }
}

export function mergeResearch(l: Research[], max = 160) {
  const seen = new Set<string>()
  return l.filter((r) => { const k = r.title.toLowerCase().replace(/\W+/g, " ").trim().slice(0, 90); if (!k || seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")).slice(0, max)
}
