import "server-only"
import { getBars, mapLimit, memo, yahooLast } from "./market"
import { fredSeries } from "./macro"
import { ffCalendar, getSurprise, getWorld, oecd, oecdPath } from "./world"
import { fomcDates } from "./synth"
import { kvGet, kvList, kvPut } from "./kv"
import { changeSince } from "./fxfund-calc"
import { fedPath, macroRegime, resolvePending, surpriseIndex, zqTicker, type Archived, type Pending } from "./macro-adv-calc"
import { changeCorrelation, changeOver } from "./world-calc"
import type { Obs } from "./macro-calc"

const DAY = 86_400_000

// ─── Chemin de la Fed d'après les contrats à terme ──────────────────────────
export async function getFedPath() {
  return memo("fedpath", (v: { steps: unknown[] }) => (v.steps.length ? 30 * 60_000 : 2 * 60_000), async () => {
    const months = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + i); return d.toISOString().slice(0, 7) })
    const [prices, dff, meetings] = await Promise.all([
      mapLimit(months, 3, async (ym) => [ym, await yahooLast(zqTicker(ym))] as const),
      fredSeries("DFF", "2025-06-01"),
      fomcDates().catch(() => [] as string[]),
    ])
    const avg: Record<string, number> = {}
    for (const [ym, p] of prices) if (p) avg[ym] = 100 - p.price
    const today = new Date().toISOString().slice(0, 10)
    const future = meetings.filter((m) => m > today).slice(0, 8)
    // Taux effectif du jour : FRED (DFF), sinon le contrat du mois en cours.
    const start = (dff as Obs[]).at(-1)?.value ?? avg[months[0]] ?? null
    const steps = start != null ? fedPath(future, avg, start) : []
    return {
      start, startDate: (dff as Obs[]).at(-1)?.date ?? null, steps,
      contracts: prices.filter(([, p]) => p).map(([ym, p]) => ({ month: ym, ticker: zqTicker(ym), price: p!.price, implied: 100 - p!.price })),
      note: "Méthode du CME (FedWatch) appliquée aux contrats à terme fed funds 30 jours cotés à Chicago (cours Yahoo, différés).",
    }
  })
}

// ─── Archive du calendrier et indice de surprises par devise ────────────────
const archKey = (ym: string) => `calarch:v1:${ym}`
const PENDING = "calpend:v1"

/**
 * Ajoute à l'archive mensuelle les annonces soldées (réel contre prévision). Idempotent.
 * Le réel vient du « précédent » affiché par l'annonce suivante du même indicateur (voir resolvePending).
 */
export async function archiveCalendar() {
  const cal = await ffCalendar()
  const pend = (await kvGet<Pending[]>(PENDING)) ?? []
  const { pending, resolved } = resolvePending(pend, cal)
  const byMonth = new Map<string, Archived[]>()
  for (const r of resolved) { const ym = new Date(r.at).toISOString().slice(0, 7); byMonth.set(ym, [...(byMonth.get(ym) ?? []), r]) }
  let added = 0
  for (const [ym, arr] of byMonth) {
    const prev = (await kvGet<Archived[]>(archKey(ym))) ?? []
    const seen = new Set(prev.map((x) => `${x.currency}|${x.event}|${x.at}`))
    const fresh = arr.filter((x) => !seen.has(`${x.currency}|${x.event}|${x.at}`))
    if (fresh.length) { await kvPut(archKey(ym), [...prev, ...fresh]); added += fresh.length }
  }
  await kvPut(PENDING, pending)
  return { added, pending: pending.length }
}

/** Toutes les annonces archivées (réel et prévision chiffrés). */
export async function archivedRows() {
  await archiveCalendar().catch(() => null)
  return (await kvList<Archived[]>("calarch:v1:")).flatMap((m) => m.data)
}

export async function getSurpriseIndex() {
  const [arch, trend] = await Promise.all([archiveCalendar().catch(() => null), getSurprise().catch(() => null)])
  const months = await kvList<Archived[]>("calarch:v1:")
  const rows = months.flatMap((m) => m.data)
  const idx = surpriseIndex(rows)
  const ccys = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"]
  // Écart à la tendance (statistiques officielles, sans consensus) : disponible tout de suite, en attendant l'archive.
  const trendOf = (c: string) => {
    if (c === "USD") return trend?.us ?? null
    const k = trend?.countries.find((x) => x.ccy === c)
    const v = [k?.inflation, k?.unemployment].filter((x): x is number => x != null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  return {
    pending: arch?.pending ?? null,
    rows: ccys.map((c) => ({ ccy: c, ...(idx[c] ?? { index: null, n: 0, recent: [] }), trend: trendOf(c) })),
    total: rows.length, since: rows.length ? new Date(Math.min(...rows.map((r) => r.at))).toISOString().slice(0, 10) : null,
    note: "Réel contre prévision (consensus ForexFactory) pour chaque annonce archivée par le terminal ; l'historique s'allonge chaque jour.",
  }
}

// ─── Liquidité mondiale : Fed, BCE, BoJ en dollars ──────────────────────────
export async function getGlobalLiquidity() {
  const [fed, ecb, boj, eur, jpy, spx, btc] = await Promise.all([
    fredSeries("WALCL", "2019-01-01"), fredSeries("ECBASSETSW", "2019-01-01"), fredSeries("JPNASSETS", "2019-01-01"),
    fredSeries("DEXUSEU", "2019-01-01"), fredSeries("DEXJPUS", "2019-01-01"),
    getBars("SPX", "1wk").catch(() => null), getBars("BTCUSD", "1wk").catch(() => null),
  ]) as [Obs[], Obs[], Obs[], Obs[], Obs[], Awaited<ReturnType<typeof getBars>> | null, Awaited<ReturnType<typeof getBars>> | null]
  const asOf = (o: Obs[], d: string) => { let lo = 0, hi = o.length - 1, r: Obs | null = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (o[m].date <= d) { r = o[m]; lo = m + 1 } else hi = m - 1 } return r?.value ?? null }
  // Grille hebdomadaire de la Fed ; BCE (millions d'euros) et BoJ (centaines de millions de yens, mensuel) convertis en dollars.
  const series = fed.map((f) => {
    const e = asOf(ecb, f.date), j = asOf(boj, f.date), fx = asOf(eur, f.date), fy = asOf(jpy, f.date)
    const fedT = f.value / 1e6
    const ecbT = e != null && fx != null ? (e * fx) / 1e6 : null
    const bojT = j != null && fy ? (j * 1e8) / fy / 1e12 : null
    return { date: f.date, fed: fedT, ecb: ecbT, boj: bojT, total: ecbT != null && bojT != null ? fedT + ecbT + bojT : null }
  }).filter((x) => x.total != null) as { date: string; fed: number; ecb: number; boj: number; total: number }[]
  const tot: Obs[] = series.map((x) => ({ date: x.date, value: x.total }))
  const toObs = (b: Awaited<ReturnType<typeof getBars>> | null): Obs[] => (b?.bars ?? []).map((x) => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), value: x.c }))
  const l = series.at(-1)
  return {
    last: l ?? null,
    ch13w: changeSince(tot, 91), ch52w: changeSince(tot, 364),
    parts: l ? { fed13w: changeSince(series.map((x) => ({ date: x.date, value: x.fed })), 91), ecb13w: changeSince(series.map((x) => ({ date: x.date, value: x.ecb })), 91), boj13w: changeSince(series.map((x) => ({ date: x.date, value: x.boj })), 91) } : null,
    corrSpx: changeCorrelation(tot.slice(-156), toObs(spx)), corrBtc: changeCorrelation(tot.slice(-156), toObs(btc)),
    chart: series.filter((_, i) => i % 2 === 0 || i === series.length - 1).slice(-160),
    note: "Bilans de la Fed (hebdomadaire), de la BCE (hebdomadaire) et de la BoJ (mensuel) convertis en dollars, en milliers de milliards (FRED). La Banque populaire de Chine n'est pas publiée gratuitement à jour.",
  }
}

// ─── Régimes macro par pays ─────────────────────────────────────────────────
export async function getMacroRegimes() {
  const [w, g4e, cpiQ, gdp] = await Promise.all([
    getWorld(),
    oecdPath("cli-g4e", "OECD.SDD.STES,DSD_STES@DF_CLI,4.1/G4E.M.LI...AA...H?lastNObservations=36"),
    oecdPath("cpi-q-nzl", "OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/NZL.Q.N.CPI.PA._T.N.GY?lastNObservations=12"),
    oecd("gdp"),
  ])
  const fresh = (o: Obs[] | undefined) => (o?.length && Date.now() - Date.parse(o.at(-1)!.date) < 400 * DAY ? o : [])
  const rows = w.rows.map((r) => {
    let growth = r.cliChg3m, growthSrc = "indicateur avancé OCDE"
    let infl = r.cpiChg3m, inflSrc = "inflation sur 3 mois"
    // Zone euro : indicateur avancé des quatre grandes économies (Allemagne, France, Italie, Espagne).
    if (growth == null && r.ccy === "EUR") { growth = changeOver(fresh(g4e.G4E), 92); growthSrc = "indicateur avancé des 4 grandes économies de la zone" }
    // Sans indicateur avancé : sens de la croissance du PIB (glissement annuel) sur 6 mois.
    if (growth == null) { const g = fresh(gdp[r.oecd]); const ch = changeOver(g, 182); if (ch != null) { growth = ch; growthSrc = "croissance du PIB sur 6 mois" } }
    // Nouvelle-Zélande : inflation publiée chaque trimestre.
    if (infl == null && r.ccy === "NZD") { const q = fresh(cpiQ.NZL); const ch = changeOver(q, 92); if (ch != null) { infl = ch; inflSrc = "inflation trimestrielle" } }
    const regime = macroRegime(growth, infl)
    const partial = !regime && (growth != null || infl != null)
      ? `Partiel : croissance ${growth == null ? "inconnue" : growth >= 0 ? "en hausse" : "en baisse"}, inflation ${infl == null ? "non publiée à jour gratuitement" : infl >= 0 ? "en hausse" : "en baisse"}`
      : null
    return { ccy: r.ccy, name: r.name, flag: r.flag, cli: r.cli, cliChg3m: growth, cpi: r.cpi, cpiChg3m: infl, rate: r.rate, realRate: r.realRate, regime, partial, growthSrc: growth != null ? growthSrc : null, inflSrc: infl != null ? inflSrc : null }
  })
  return {
    rows,
    note: "Croissance : sens de l'indicateur avancé de l'OCDE sur 3 mois (zone euro : ses 4 grandes économies ; sinon croissance du PIB sur 6 mois). Inflation : sens sur 3 mois (Nouvelle-Zélande : trimestrielle). Le Japon n'a plus de série d'inflation gratuite à jour. Les conséquences par actif sont des tendances historiques, pas des certitudes.",
    asOf: new Date().toISOString(),
  }
}
