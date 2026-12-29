import "server-only"
import { CATALOG } from "@/lib/terminal/explore-calc"
import { FUNCTIONS } from "@/lib/terminal/functions"
import { cagr } from "@/lib/terminal/fund-calc"
import { eia, getNews } from "@/lib/terminal/fxgeo"
import type { getCountryScores, getPredictions } from "@/lib/terminal/intel"
import { parseWbLatest } from "@/lib/terminal/intel-calc"
import { fredSeries } from "@/lib/terminal/macro"
import { CURVE, parseFredCsv } from "@/lib/terminal/macro-calc"
import { getBars, mapLimit, yahooLast } from "@/lib/terminal/market"
import type { getResearch } from "@/lib/terminal/research"
import { getCompany, getDeepFacts } from "@/lib/terminal/sec"
import { computeRatios } from "@/lib/terminal/sec-parse"
import { cached, fetchJson, fetchText } from "@/lib/terminal/sources"
import { isEquity, resolveSymbol, sectorOf, UNIVERSE } from "@/lib/terminal/symbols"
import { getConsensus } from "@/lib/terminal/pro"
import { slowView } from "@/lib/terminal/views"
import { cherche, compare, controle, revisions, type Doc, type Pt } from "./donnees-calc"
import { cov, ecart } from "./econo-calc"
import { echeances, PRODUITS, raffinage, structure } from "./futures-calc"
import { hypotheses, type Base } from "./modele-calc"
import { zeroCoupon } from "./taux-calc"

const H = 3_600_000
type R<T extends (...a: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>
const jour = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
const ilya = (j: number) => new Date(Date.now() - j * 86_400_000).toISOString().slice(0, 10)
const cours = async (s: string, tf: "1d" | "1wk" = "1d"): Promise<Pt[]> => { const b = await getBars(s, tf).catch(() => null); return !b || b.source === "demo" ? [] : b.bars.map((x) => ({ date: jour(x.t), value: x.c })) }
const avant = (s: Pt[], d: string) => { for (let i = s.length - 1; i >= 0; i--) if (s[i].date <= d) return s[i].value; return null }

// ─── Obligations ────────────────────────────────────────────────────────────
const NOTES: [string, string, string][] = [["AAA", "BAMLC0A1CAAA", "AAA"], ["AA", "BAMLC0A2CAA", "AA"], ["A", "BAMLC0A3CA", "A"], ["BBB", "BAMLC0A4CBBB", "BBB"], ["BB", "BAMLH0A1HYBB", "BB"], ["B", "BAMLH0A2HYB", "B"], ["CCC", "BAMLH0A3HYC", "CCC et moins"]]
const REELS: [string, string, string, number][] = [["DFII5", "DGS5", "5 ans", 5], ["DFII7", "DGS7", "7 ans", 7], ["DFII10", "DGS10", "10 ans", 10], ["DFII20", "DGS20", "20 ans", 20], ["DFII30", "DGS30", "30 ans", 30]]
export async function getObligations() {
  const s = new Map(await mapLimit([...CURVE.map((c) => c.id), ...NOTES.map((n) => n[1]), ...REELS.map((r) => r[0])], 5, async (id) => [id, await fredSeries(id, "2023-01-01")] as const)), v = (id: string, d = "9999") => avant(s.get(id) ?? [], d)
  const pair = CURVE.flatMap((c) => { const y = v(c.id); return y == null ? [] : [{ t: c.years, y }] })
  if (pair.length < 5) throw new Error("Courbe des taux américaine indisponible (FRED)")
  return {
    date: s.get("DGS10")?.at(-1)?.date ?? null, pair, mois: CURVE.flatMap((c) => { const y = v(c.id, ilya(30)); return y == null ? [] : [{ t: c.years, y }] }), zero: zeroCoupon(pair),
    credit: NOTES.flatMap(([note, id, nom]) => { const e = v(id), x = s.get(id) ?? []; return e == null ? [] : [{ note, nom, ecart: e * 100, mois: (e - (v(id, ilya(30)) ?? e)) * 100, rang: (x.filter((o) => o.value <= e).length / x.length) * 100 }] }),
    reels: REELS.flatMap(([r, n, nom, t]) => { const a = v(r), b = v(n); return a == null || b == null ? [] : [{ nom, t, reel: a, nominal: b, pointMort: b - a }] }),
    note: "Rendements au pair du Trésor américain et écarts de crédit ajustés des options (OAS, indices ICE BofA), publiés par FRED avec un jour de retard. La probabilité de défaut est celle que l'écart suppose : elle contient aussi une prime de liquidité et de risque, donc elle dépasse les défauts réellement observés. CDS et matrices de transition des agences : données payantes, absentes.",
  }
}

// ─── Valorisation des devises ───────────────────────────────────────────────
const ZONES: [string, string, string, string][] = [["USD", "🇺🇸", "RBUSBIS", "USA"], ["EUR", "🇪🇺", "RBXMBIS", "EMU"], ["GBP", "🇬🇧", "RBGBBIS", "GBR"], ["JPY", "🇯🇵", "RBJPBIS", "JPN"], ["CHF", "🇨🇭", "RBCHBIS", "CHE"], ["CAD", "🇨🇦", "RBCABIS", "CAN"], ["AUD", "🇦🇺", "RBAUBIS", "AUS"], ["NZD", "🇳🇿", "RBNZBIS", "NZL"]]
const WB = { termes: "TT.PRI.MRCH.XD.WD", reserves: "FI.RES.TOTL.CD", commerce: "NE.RSB.GNFS.ZS", courant: "BN.CAB.XOKA.GD.ZS", prive: "FS.AST.PRVT.GD.ZS", pib: "NY.GDP.MKTP.CD" } as const
export async function getDevises() {
  const wb = Object.fromEntries(await mapLimit(Object.entries(WB), 3, async ([k, id]) => [k, await cached("worldbank", `g8:${id}`, 7 * 24 * H, async () => parseWbLatest(await fetchJson(`https://api.worldbank.org/v2/country/${ZONES.map((z) => z[3]).join(";")}/indicator/${id}?format=json&mrnev=1`, 40000)), { valid: (v) => Object.keys(v).length > 3 }).catch(() => ({} as ReturnType<typeof parseWbLatest>))] as const)) as Record<keyof typeof WB, ReturnType<typeof parseWbLatest>>
  const rows = await mapLimit(ZONES, 4, async ([ccy, flag, id, iso]) => {
    const s = await fredSeries(id, "2000-01-01"), l = s.at(-1) ?? null, d10 = s.slice(-120).map((x) => x.value), m = d10.length ? d10.reduce((a, b) => a + b, 0) / d10.length : null, sd = ecart(d10), g = (k: keyof typeof WB) => { const x = wb[k][iso]; return x && Number(x.year) >= new Date().getUTCFullYear() - 4 ? x : null }
    return { ccy, flag, reer: l?.value ?? null, date: l?.date.slice(0, 7) ?? null, ecart: l && m ? (l.value / m - 1) * 100 : null, z: l && m && sd ? (l.value - m) / sd : null, an: l && s.length > 12 ? (l.value / s.at(-13)!.value - 1) * 100 : null, serie: s.slice(-240), termes: g("termes"), reserves: g("reserves"), reservesPib: g("reserves") && g("pib") ? (g("reserves")!.value / g("pib")!.value) * 100 : null, commerce: g("commerce"), courant: g("courant"), prive: g("prive") }
  })
  if (!rows.some((r) => r.reer != null)) throw new Error("Taux de change effectifs réels indisponibles (BRI, via FRED)")
  // Test honnête : un écart à la moyenne annonce-t-il un retour ? Mesuré 24 mois plus tard, sur tout l'historique, sans connaître la suite.
  let n = 0, ok = 0; for (const r of rows) { const v = (await fredSeries(ZONES.find((z) => z[0] === r.ccy)![2], "2000-01-01")).map((x) => x.value); for (let i = 120; i + 24 < v.length; i += 12) { const w = v.slice(i - 120, i), m = w.reduce((a, b) => a + b, 0) / 120, z = (v[i] - m) / (ecart(w) || 1); if (Math.abs(z) >= 1) { n++; if ((v[i + 24] - v[i]) * z < 0) ok++ } } }
  return { rows, test: { n, ok: n ? ok / n : null }, note: "Taux de change effectif réel large de la BRI : valeur d'une monnaie face à ses partenaires, corrigée de l'inflation. Une monnaie chère peut le rester des années. Termes de l'échange, réserves, commerce et crédit : Banque mondiale, une fois par an." }
}

// ─── Matières premières ─────────────────────────────────────────────────────
const BILANS: [string, string, string, string][] = [["STEO.PAPR_WORLD.M", "Production mondiale de pétrole", "M b/j", "monde"], ["STEO.PATC_WORLD.M", "Consommation mondiale de pétrole", "M b/j", "monde"], ["STEO.COPS_OPEC.M", "Capacité inutilisée de l'OPEP", "M b/j", "monde"], ["PET.WCESTUS1.W", "Stocks de brut US", "k barils", "us"], ["PET.WCSSTUS1.W", "Réserve stratégique US", "k barils", "us"], ["PET.W_EPC0_SAX_YCUOK_MBBL.W", "Stocks à Cushing", "k barils", "us"], ["PET.WGTSTUS1.W", "Stocks d'essence US", "k barils", "us"], ["PET.WDISTUS1.W", "Stocks de distillats US", "k barils", "us"], ["PET.WPULEUS3.W", "Taux d'utilisation des raffineries US", "%", "us"], ["PET.WCRFPUS2.W", "Production de brut US", "k b/j", "us"], ["NG.NW2_EPG0_SWO_R48_BCF.W", "Stocks de gaz US", "Md pi³", "us"]]
export async function getMatieres() {
  const produits = await mapLimit(PRODUITS, 2, async (p) => { const e = echeances(p, p.mois.length === 12 ? 13 : 7), q = await mapLimit(e, 3, async (x) => ({ ym: x.ym, prix: (await yahooLast(x.ticker))?.price ?? null })), c = q.filter((x): x is { ym: string; prix: number } => x.prix != null); return { id: p.id, nom: p.nom, unite: p.unite, decimals: p.decimals, sym: p.sym, courbe: c, structure: structure(c) } })
  const [cl, rb, ho] = await Promise.all(["CL=F", "RB=F", "HO=F"].map((t) => yahooLast(t))), auj = new Date().toISOString().slice(0, 10)
  const bilans = await mapLimit(BILANS, 3, async ([id, nom, unite, zone]) => { const s = await eia(id), passe = s.filter((x) => x.date <= auj), l = passe.at(-1), meme = l ? passe.filter((x) => x.date < l.date.slice(0, 4) && x.date.slice(5, 7) === l.date.slice(5, 7)) : [], moy = meme.length ? meme.reduce((a, x) => a + x.value, 0) / meme.length : null; return { id, nom, unite, zone, valeur: l?.value ?? null, date: l?.date ?? null, var: l && passe.length > 1 ? l.value - passe.at(-2)!.value : null, vsNormale: l && moy ? (l.value / moy - 1) * 100 : null, prevu: s.filter((x) => x.date > auj).at(-1) ?? null, serie: s.slice(-60) } })
  const g = (id: string) => bilans.find((b) => b.id === id)!.serie, prod = g("STEO.PAPR_WORLD.M"), conso = new Map(g("STEO.PATC_WORLD.M").map((x) => [x.date, x.value]))
  const ok = produits.filter((p) => p.courbe.length > 1)
  if (!ok.length) throw new Error("Contrats à terme indisponibles pour le moment")
  return { produits: ok, raffinage: raffinage(cl?.price ?? null, rb?.price ?? null, ho?.price ?? null), bilans: bilans.map(({ serie: _s, ...b }) => b).filter((b) => b.valeur != null), equilibre: prod.flatMap((p) => { const c = conso.get(p.date); return c == null ? [] : [{ date: p.date, value: p.value - c, prevision: p.date > auj }] }), cle: !!process.env.EIA_API_KEY, note: "Contrats à terme : cours différés de Yahoo. Bilan mondial et stocks : agence américaine de l'énergie (EIA), avec ses prévisions. Portage : gain annuel d'un acheteur qui renouvelle son contrat si la courbe ne bouge pas, ce n'est pas une prévision de prix. Le bilan physique de l'or, des métaux et des céréales vient d'organismes payants ou trimestriels : absent." }
}

// ─── Crypto ─────────────────────────────────────────────────────────────────
type Gecko = { id: string; symbol: string; name: string; current_price: number; market_cap: number; fully_diluted_valuation: number | null; total_volume: number; circulating_supply: number; total_supply: number | null; max_supply: number | null; ath_change_percentage: number; price_change_percentage_7d_in_currency?: number | null; price_change_percentage_30d_in_currency?: number | null; price_change_percentage_1y_in_currency?: number | null }
type LlamaP = { name: string; gecko_id: string | null; tvl: number | null; mcap: number | null; category: string; slug: string; parentProtocol?: string }
type LlamaF = { name: string; slug: string; category: string; total30d: number | null; total1y: number | null; parentProtocol?: string }
const LL = "https://api.llama.fi"
export async function getCrypto() {
  const [coins, chaines, protos, [fees, rev], stables] = await Promise.all([
    cached("coingecko", "markets50", 15 * 60_000, () => fetchJson<Gecko[]>("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&page=1&price_change_percentage=7d,30d,1y", 20000), { swr: true, valid: (v) => v.length > 10 }).catch(() => [] as Gecko[]),
    cached("llama", "chains", H, async () => (await fetchJson<{ name: string; tvl: number; gecko_id: string | null }[]>(`${LL}/v2/chains`, 30000)).sort((a, b) => b.tvl - a.tvl).slice(0, 15), { swr: true }).catch(() => []),
    cached("llama", "protocols", 3 * H, async () => (await fetchJson<LlamaP[]>(`${LL}/protocols`, 60000)).filter((p) => p.category !== "CEX" && (p.tvl ?? 0) > 5e7 || (p.mcap ?? 0) > 5e7).map(({ name, gecko_id, tvl, mcap, category, slug, parentProtocol }) => ({ name, gecko_id, tvl, mcap, category, slug, parentProtocol })), { swr: true }).catch(() => [] as LlamaP[]),
    Promise.all(["dailyFees", "dailyRevenue"].map((t) => cached("llama", t, 3 * H, async () => (await fetchJson<{ protocols: LlamaF[] }>(`${LL}/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=${t}`, 60000)).protocols.filter((p) => (p.total30d ?? 0) > 2e5).map(({ name, slug, category, total30d, total1y, parentProtocol }) => ({ name, slug, category, total30d, total1y, parentProtocol })), { swr: true }).catch(() => [] as LlamaF[]))),
    cached("llama", "stables", 6 * H, async () => (await fetchJson<{ peggedAssets: { name: string; symbol: string; circulating?: { peggedUSD?: number }; circulatingPrevMonth?: { peggedUSD?: number } }[] }>("https://stablecoins.llama.fi/stablecoins?includePrices=false", 40000)).peggedAssets.map((s) => ({ nom: s.symbol, v: s.circulating?.peggedUSD ?? 0, m: s.circulatingPrevMonth?.peggedUSD ?? 0 })).sort((a, b) => b.v - a.v).slice(0, 8), { swr: true }).catch(() => [] as { nom: string; v: number; m: number }[]),
  ])
  if (!coins.length && !protos.length) throw new Error("Données crypto indisponibles pour le moment")
  // Un protocole a souvent plusieurs versions : on les réunit sous leur nom commun
  const cle = (p: { parentProtocol?: string; slug: string }) => p.parentProtocol ?? p.slug, grp = new Map<string, { nom: string; cat: string; frais: number; revenus: number; tvl: number; mcap: number | null }>()
  for (const f of fees) { const k = cle(f), g = grp.get(k) ?? { nom: k.startsWith("parent#") ? k.slice(7).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : f.name, cat: f.category, frais: 0, revenus: 0, tvl: 0, mcap: null }; g.frais += (f.total30d ?? 0) * (365 / 30); grp.set(k, g) }
  for (const f of rev) { const g = grp.get(cle(f)); if (g) g.revenus += (f.total30d ?? 0) * (365 / 30) }
  for (const p of protos) { const g = grp.get(cle(p)); if (g) { g.tvl += p.tvl ?? 0; if (p.mcap) g.mcap = Math.max(g.mcap ?? 0, p.mcap) } }
  return {
    jetons: coins.map((c) => { const plafond = c.max_supply ?? c.total_supply; return { id: c.id, sym: c.symbol.toUpperCase(), nom: c.name, prix: c.current_price, mcap: c.market_cap, fdv: c.fully_diluted_valuation, volume: c.total_volume, circule: plafond ? Math.min(100, (c.circulating_supply / plafond) * 100) : null, plafonne: c.max_supply != null, dilution: c.fully_diluted_valuation && c.market_cap ? (c.fully_diluted_valuation / c.market_cap - 1) * 100 : null, ath: c.ath_change_percentage, d7: c.price_change_percentage_7d_in_currency ?? null, d30: c.price_change_percentage_30d_in_currency ?? null, a1: c.price_change_percentage_1y_in_currency ?? null } }),
    protocoles: [...grp.values()].sort((a, b) => b.frais - a.frais).slice(0, 30).map((g) => ({ ...g, pf: g.mcap && g.frais ? g.mcap / g.frais : null, pr: g.mcap && g.revenus ? g.mcap / g.revenus : null })), chaines, stables,
    btc: (() => { const s = coins.find((c) => c.id === "bitcoin")?.circulating_supply; return s ? { inflation: ((3.125 * 144 * 365) / s) * 100, restant: 21e6 - s } : null })(),
    note: "CoinGecko (prix, offre) et DefiLlama (dépôts, frais, revenus sur 30 jours, ramenés à l'année). Dilution : hausse de l'offre encore à venir jusqu'au plafond. Calendriers de déblocage, concentration des détenteurs et validateurs : données payantes ou propres à chaque chaîne, absentes.",
  }
}

// ─── Cycle économique ───────────────────────────────────────────────────────
export async function getCycle() {
  const ids = ["GDPC1", "GDPPOT", "OPHNFB", "ULCNFB", "WRESBAL", "QUSPAM770A", "GFDEGDQ188S", "HDTGPDUSQ163N", "NROU", "UNRATE", "LES1252881600Q"], s = new Map(await mapLimit(ids, 4, async (id) => [id, await fredSeries(id, "1995-01-01")] as const)), g = (id: string) => s.get(id) ?? []
  const pot = new Map(g("GDPPOT").map((x) => [x.date, x.value])), ecartProd = g("GDPC1").flatMap((x) => { const p = pot.get(x.date); return p ? [{ date: x.date, value: (x.value / p - 1) * 100 }] : [] }), an = (id: string, n: number) => g(id).slice(n).map((x, i) => ({ date: x.date, value: (x.value / g(id)[i].value - 1) * 100 }))
  const nat = g("NROU"), chom = g("UNRATE").flatMap((x) => { const n = avant(nat, x.date); return n == null ? [] : [{ date: x.date, value: x.value - n }] })
  const L = [{ id: "ecart", nom: "Écart de production", unite: "% du potentiel", s: ecartProd, lecture: "Positif : l'économie tourne au-dessus de ses capacités, ce qui pousse les prix" }, { id: "chomage", nom: "Chômage moins chômage d'équilibre", unite: "pt", s: chom, lecture: "Négatif : marché du travail tendu, salaires sous pression" }, { id: "prod", nom: "Productivité du travail", unite: "% sur un an", s: an("OPHNFB", 4), lecture: "Plus elle monte, moins les salaires créent d'inflation" }, { id: "cout", nom: "Coût salarial par unité produite", unite: "% sur un an", s: an("ULCNFB", 4), lecture: "Au-dessus de 3 % : pression sur l'inflation" }, { id: "salaire", nom: "Salaire réel médian", unite: "% sur un an", s: an("LES1252881600Q", 4), lecture: "Pouvoir d'achat des salariés à temps plein" }, { id: "reserves", nom: "Réserves des banques à la Fed", unite: "Md $", s: g("WRESBAL").map((x) => ({ ...x, value: x.value > 1e5 ? x.value / 1000 : x.value })), lecture: "Une chute rapide peut tendre le marché monétaire" }, { id: "prive", nom: "Dette privée non financière", unite: "% du PIB", s: g("QUSPAM770A"), lecture: "Monte vite avant beaucoup de crises financières" }, { id: "menages", nom: "Dette des ménages", unite: "% du PIB", s: g("HDTGPDUSQ163N"), lecture: "Charge qui pèse sur la consommation" }, { id: "public", nom: "Dette publique fédérale", unite: "% du PIB", s: g("GFDEGDQ188S"), lecture: "Pèse sur les taux longs quand elle s'emballe" }]
  const lignes = L.filter((l) => l.s.length > 8).map((l) => { const v = l.s.map((x) => x.value), d = l.s.at(-1)!; return { ...l, valeur: d.value, date: d.date, an: (() => { const a = avant(l.s, new Date(Date.parse(d.date) - 364 * 86_400_000).toISOString().slice(0, 10)); return a == null ? null : d.value - a })(), rang: (v.filter((x) => x <= d.value).length / v.length) * 100, s: l.s.length > 400 ? l.s.filter((_, i) => i % 4 === 0) : l.s } })
  if (!lignes.length) throw new Error("Séries du cycle indisponibles (FRED)")
  return { lignes, note: "Potentiel et chômage d'équilibre : estimations du Congrès américain (CBO), révisées après coup. Le rang est calculé depuis 1995." }
}

// ─── Actifs pour l'économétrie, l'ACP et le stress ──────────────────────────
export const PANIER = ["US500", "NAS100", "GER40", "JP225", "XAUUSD", "XAGUSD", "COPPER", "USOIL", "NATGAS", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCHF", "TLT", "HYG", "VIX", "BTCUSD"]
export async function getPanier(extra: string[] = []) {
  const L = [...new Set([...PANIER, ...extra.map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s)])].slice(0, 24), S = await mapLimit(L, 4, async (s) => ({ s, p: new Map((await cours(s)).map((x) => [x.date, x.value])) })), ok = S.filter((x) => x.p.size > 300)
  if (ok.length < 4) throw new Error("Historique des marchés indisponible")
  const ref = ok.find((x) => x.s === "US500") ?? ok[0], dates = [...ref.p.keys()].filter((d) => ok.every((x) => x.p.has(d))).sort().slice(-756)
  if (dates.length < 150) throw new Error("Pas assez de séances communes")
  return { dates: dates.slice(1), actifs: ok.map((x) => ({ sym: x.s, nom: resolveSymbol(x.s)?.name ?? x.s, r: dates.slice(1).map((d, i) => +((x.p.get(d)! / x.p.get(dates[i])! - 1) * 100).toFixed(4)) })), manque: S.filter((x) => x.p.size <= 300).map((x) => x.s) }
}
const CRISES: [string, string, string][] = [["Covid", "2020-02-14", "2020-03-20"], ["Hausse des taux de 2022", "2021-12-31", "2022-10-14"], ["Banques régionales", "2023-03-03", "2023-03-17"], ["Débouclage du yen", "2024-07-12", "2024-08-09"], ["Droits de douane", "2025-03-28", "2025-04-11"], ["Fin 2018", "2018-09-21", "2018-12-21"]]
export async function getCrises(syms: string[]) {
  const L = [...new Set(syms.map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s))].slice(0, 12), S = await mapLimit(L, 4, async (s) => ({ s, p: await cours(s, "1wk") }))
  const lit = (p: Pt[], d: string) => { const v = [...p].reverse().find((x) => x.date <= d); return v && Date.parse(d) - Date.parse(v.date) < 15 * 86_400_000 ? v.value : null }
  return { crises: CRISES.map(([nom, a, b]) => ({ nom, de: a, a: b, v: Object.fromEntries(S.map(({ s, p }) => { const x = lit(p, a), y = lit(p, b); return [s, x && y ? (y / x - 1) * 100 : null] })) as Record<string, number | null> })) }
}

// ─── Modèle d'entreprise ────────────────────────────────────────────────────
export async function getModele(input: string) {
  const info = resolveSymbol(input); if (!isEquity(info)) throw new Error("La modélisation est réservée aux actions américaines")
  const s = info!.symbol, [{ annual }, co, dix, hs, hm] = await Promise.all([getDeepFacts(s), getCompany(s), fredSeries("DGS10", "2025-01-01"), cours(s, "1wk"), cours("SPX", "1wk")]), a = annual.at(-1)
  if (!a?.revenue || a.opIncome == null) throw new Error("Comptes insuffisants à la SEC : chiffre d'affaires ou résultat opérationnel absent (banques et assurances ne se modélisent pas ainsi)")
  const px = (await cours(s)).at(-1)?.value ?? null, n = (v: number | null | undefined) => v ?? 0, cash = n(a.cash) + n(a.securities), cc = n(a.currentAssets) - cash - (n(a.currentLiabilities) - n(a.shortDebt)), M = new Map(hm.map((x) => [x.date, x.value])), com = hs.filter((x) => M.has(x.date)).slice(-157), rx = com.slice(1).map((x, i) => x.value / com[i].value - 1), rm = com.slice(1).map((x, i) => M.get(x.date)! / M.get(com[i].date)! - 1), beta = rx.length > 60 ? cov(rx, rm) / (ecart(rm) ** 2 || 1) : null
  const base: Base = { revenue: a.revenue, opMargin: a.opIncome / a.revenue, tax: a.pretax && a.tax != null && a.pretax > 0 ? a.tax / a.pretax : 0.21, da: n(a.depreciation), capex: n(a.capex), sbc: n(a.sbc), cash, debt: n(a.longDebt) + n(a.shortDebt), equity: n(a.equity), ppe: n(a.ppe), nwc: a.currentAssets != null && a.currentLiabilities != null ? cc : 0, shares: a.shares ?? co.facts.shares ?? 0, price: px, ebitda: a.opIncome + n(a.depreciation) }
  if (!base.shares) throw new Error("Nombre d'actions absent des comptes")
  const deb = annual.length >= 6 ? annual.at(-6)! : annual[0], ni = n(a.netIncome)
  const secteur = sectorOf(s)
  const comps = secteur ? (await mapLimit(UNIVERSE[secteur].filter((x) => x !== s).slice(0, 8), 2, async (x) => { try { const [c, b] = await Promise.all([getCompany(x), getBars(x, "1d")]), r = computeRatios(c.facts, b.bars.at(-1)?.c ?? null); return { sym: x, pe: r.pe, ps: r.ps } } catch { return null } })).filter((x): x is { sym: string; pe: number | null; ps: number | null } => !!x) : []
  const cons = await getConsensus(s).catch(() => null)
  return { symbol: s, nom: co.company.name, exercice: a.end, base, hyp: hypotheses(base, { cagr: cagr(deb.revenue, a.revenue, annual.length >= 6 ? 5 : annual.length - 1), rf: (dix.at(-1)?.value ?? 4.2) / 100, beta, dividende: ni > 0 ? n(a.dividendsPaid) / ni : 0, rachats: ni > 0 ? n(a.buyback) / ni : 0 }), beta, eps: a.eps, comps, consensus: cons?.target.mean ?? null, historique: annual.slice(-6).map((x) => ({ fin: x.end, ca: x.revenue, marge: x.revenue && x.opIncome != null ? x.opIncome / x.revenue : null })), manques: (["depreciation", "capex", "currentAssets", "longDebt", "sbc"] as const).filter((k) => a[k] == null) }
}

// ─── Données d'époque, contrôle, identifiants ───────────────────────────────
export async function getEpoque(id: string, date: string) {
  if (!/^[A-Z0-9_]{2,30}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > new Date().toISOString().slice(0, 10)) throw new Error("Série ou date invalide")
  const de = `${Number(date.slice(0, 4)) - 5}${date.slice(4)}`, key = process.env.FRED_API_KEY
  const epoque = await cached("fred", `vintage:${id}:${date}`, 90 * 24 * H, async () => {
    if (key) { const j = await fetchJson<{ observations?: { date: string; value: string }[] }>(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&realtime_start=${date}&realtime_end=${date}&observation_start=${de}&api_key=${key}&file_type=json`, 20000); return (j.observations ?? []).map((o) => ({ date: o.date, value: parseFloat(o.value) })).filter((o) => Number.isFinite(o.value)) }
    return parseFredCsv(await fetchText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&vintage_date=${date}&cosd=${de}`, 25000)).filter((o) => o.date <= date)
  }, { valid: (v) => v.length > 0 }).catch(() => { throw new Error("Aucune version de cette série à cette date (elle n'existait peut-être pas encore), ou source indisponible") })
  const auj = await fredSeries(id, de), r = revisions(epoque, auj)
  return { id, nom: CATALOG.find((c) => c.id === `f:${id}`)?.label ?? id, date, epoque, aujourdhui: auj.filter((x) => x.date <= date), ...r, lignes: r.lignes.slice(-14).reverse(), invisibles: auj.filter((x) => x.date <= date && !epoque.some((e) => e.date === x.date)).map((x) => x.date) }
}
const DOUBLES: Record<string, [string, number]> = { EURUSD: ["DEXUSEU", 1], GBPUSD: ["DEXUSUK", 1], USDJPY: ["DEXJPUS", 1], USDCAD: ["DEXCAUS", 1], USDCHF: ["DEXSZUS", 1], AUDUSD: ["DEXUSAL", 1], USOIL: ["DCOILWTICO", 1], UKOIL: ["DCOILBRENTEU", 1], NATGAS: ["DHHNGSP", 1], SPX: ["SP500", 1], US500: ["SP500", 1], NAS100: ["NASDAQ100", 1], US30: ["DJIA", 1], VIX: ["VIXCLS", 1], US10Y: ["DGS10", 1], US30Y: ["DGS30", 1], BTCUSD: ["CBBTCUSD", 1] }
export async function getFicheDonnee(input: string) {
  const info = resolveSymbol(input); if (!info) throw new Error("Symbole inconnu")
  const p = await cours(info.symbol), b = await getBars(info.symbol, "1d").catch(() => null), d = DOUBLES[info.symbol], autre = d ? await fredSeries(d[0], ilya(730)) : [], eq = isEquity(info)
  const nom = eq ? await getCompany(info.symbol).then((c) => ({ nom: c.company.name, cik: c.cik as number | null })).catch(() => null) : null
  const lei = nom ? await cached("gleif", nom.nom.toLowerCase(), 30 * 24 * H, async () => { const j = await fetchJson<{ data?: { id: string; attributes: { entity: { legalName: { name: string }; legalAddress?: { country?: string }; jurisdiction?: string; status?: string } } }[] }>(`https://api.gleif.org/api/v1/lei-records?${new URLSearchParams({ "filter[entity.legalName]": nom.nom, "page[size]": "20" })}`, 20000), z = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ""), x = (j.data ?? []).find((r) => z(r.attributes.entity.legalName.name) === z(nom.nom)); return { lei: x?.id ?? null, juridiction: x?.attributes.entity.jurisdiction ?? null } }).catch(() => null) : null
  const isins = lei?.lei ? await cached("gleif", `isins:${lei.lei}`, 30 * 24 * H, async () => (await fetchJson<{ meta?: { pagination?: { total?: number } } }>(`https://api.gleif.org/api/v1/lei-records/${lei.lei}/isins?page[size]=1`, 20000)).meta?.pagination?.total ?? 0).catch(() => null) : null
  const figi = eq ? await cached("openfigi", info.symbol, 30 * 24 * H, async () => { const r = await fetch("https://api.openfigi.com/v3/mapping", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify([{ idType: "TICKER", idValue: info.symbol.replace(".", "/"), exchCode: "US" }]), cache: "no-store", signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const x = ((await r.json()) as { data?: { figi: string; compositeFIGI?: string; shareClassFIGI?: string; securityType?: string }[] }[])[0]?.data?.[0]; return x ? { figi: x.figi, composite: x.compositeFIGI ?? null, classe: x.shareClassFIGI ?? null, type: x.securityType ?? null } : null }).catch(() => null) : null
  return { symbol: info.symbol, nom: nom?.nom ?? info.name, classe: info.cls, action: eq, codes: { Yahoo: info.yahoo, "Twelve Data": info.twelve ?? null, "Contrôle (FRED)": d?.[0] ?? null, "CIK (SEC)": nom?.cik ? String(nom.cik).padStart(10, "0") : null, LEI: lei?.lei ?? null, FIGI: figi?.figi ?? null, "FIGI composite": figi?.composite ?? null }, isins, source: b?.source ?? null, controle: controle(p), double: autre.length ? compare(p, autre) : null, contrat: ["USOIL", "UKOIL", "NATGAS", "US500", "NAS100", "US30"].includes(info.symbol) }
}

// ─── Recherche dans toutes les bases ────────────────────────────────────────
export async function getRecherche(q: string) {
  const t = q.trim().slice(0, 200); if (t.length < 2) throw new Error("Pose ta question en quelques mots")
  const manque: string[] = [], doux = async <T,>(n: string, p: Promise<T>) => { try { return await p } catch { manque.push(n); return null } }
  const [et, ac, pa, pr] = await Promise.all([doux("études", slowView<R<typeof getResearch>>("research")), doux("actualités", getNews()), doux("pays", slowView<R<typeof getCountryScores>>("pays")), doux("prédictions", slowView<R<typeof getPredictions>>("pred"))]), f = (v: number | null, u = " %") => (v == null ? "inconnu" : `${v.toFixed(1).replace(".", ",")}${u}`)
  const docs: Doc[] = [
    ...FUNCTIONS.filter((x) => !x.hidden).map((x) => ({ id: `e:${x.code}`, type: "Écran" as const, titre: x.title, texte: `${x.help} ${x.group}`, source: "Terminal", cmd: x.code })),
    ...CATALOG.map((c) => ({ id: c.id, type: "Série" as const, titre: c.label, texte: `${c.group} ${c.id.slice(2)}`, source: c.id.startsWith("f:") ? "FRED" : "Cours", cmd: "DATA" })),
    ...(et?.items ?? []).map((x) => ({ id: x.url, type: "Étude" as const, titre: x.title, texte: `${x.summary} ${x.themes.join(" ")} ${x.currencies.join(" ")}`, source: x.source, date: x.date, url: x.url })),
    ...(ac?.items ?? []).map((x) => ({ id: x.url, type: "Actualité" as const, titre: x.title, texte: x.symbols.join(" "), source: x.source, date: x.date, url: x.url })),
    ...(pa?.rows ?? []).map((x) => ({ id: `p:${x.iso}`, type: "Pays" as const, titre: x.name, texte: `Risque ${x.score == null ? "non noté" : `${Math.round(x.score)} sur 100, ${x.level}`}. Inflation ${f(x.macro.inflation)}, croissance ${f(x.macro.growth)}, dette publique ${f(x.macro.debt, " % du PIB")}, balance courante ${f(x.macro.current, " % du PIB")}.`, source: `FMI, Banque mondiale, Fed (${pa!.year})`, cmd: "PAYS" })),
    ...(pr?.events ?? []).map((x) => ({ id: `m:${x.id}`, type: "Prédiction" as const, titre: x.title, texte: `${x.original} ${x.outcomes.slice(0, 3).map((o) => `${o.label} : ${Math.round(o.prob)} %`).join(", ")}`, source: "Polymarket", cmd: "PRED" })),
  ]
  return { q: t, total: docs.length, manque, resultats: cherche(docs, t, 30).map((d) => ({ ...d, texte: d.texte.slice(0, 420) })) }
}
