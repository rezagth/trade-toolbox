import "server-only"
import { prisma } from "@/lib/prisma"
import { usDst } from "./atlas"
import { getCot } from "./macro"
import { getBars, hourlyHistory, mapLimit } from "./market"
import { cached, fetchJson, prepared, refreshPrepared } from "./sources"
import { resolveSymbol } from "./symbols"
import { fomcDates } from "./synth"
import { cotByCcy, getFxFundamentals, getStrength } from "./fxgeo"
import { marketRates, pairSpread, pricingOf, type CcyRates } from "./fxrates"
import { ffCalendar, getCentralBanks, getWorld, RATE_EVENT, worldBank } from "./world"
import { byCcy, COUNTRIES } from "./world-calc"
import { archivedRows } from "./macro-adv"
import { getOfficialDetail } from "./eurouk"
import { changeSince, euToUtc, nyToUtc, OTHER_RELEASES, releaseReaction, spreadVsPrice, surpriseEffect, tradesVsSpread, US_RELEASES, type Dated } from "./fxfund-calc"

const H = 3_600_000
const DAY = 86_400_000
export const FX_CCYS = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"]
const last = <T,>(a: T[] | undefined) => a?.[a.length - 1]
const trim = (o: Dated[] | undefined, days: number) => (o ?? []).filter((x) => Date.parse(x.date) > Date.now() - days * DAY)

// ─── WIRP : anticipations de taux ───────────────────────────────────────────
function bankRow(ccy: string, r: CcyRates | undefined, cal: Awaited<ReturnType<typeof ffCalendar>>) {
  const c = byCcy(ccy)!
  const p = pricingOf(r)
  const next = cal.find((e) => e.currency === ccy && RATE_EVENT.test(e.event) && e.at > Date.now() - 3 * H) ?? null
  return {
    ccy, flag: c.flag, cb: c.cb, cbName: c.cbName, ...p,
    m3Freq: r?.m3?.freq ?? null, m3Date: last(r?.m3?.obs)?.date ?? null, y2Source: r?.y2?.source ?? null,
    y2Chg1m: r?.y2 ? changeSince(r.y2.obs, 30) : null,
    y2Spark: (r?.y2?.obs ?? []).slice(-90).map((o) => o.value),
    next: next ? { at: next.at, event: next.event, forecast: next.forecast, previous: next.previous } : null,
  }
}

export async function getRatePricing() {
  const [mkt, cal] = await Promise.all([marketRates(), ffCalendar()])
  const banks = FX_CCYS.map((ccy) => bankRow(ccy, mkt[ccy], cal))
  return { banks, asOf: new Date().toISOString() }
}

// ─── CCY : fiche devise ─────────────────────────────────────────────────────
type Point = { text: string; tone: 1 | 0 | -1 }

export async function getCurrencyProfile(ccy: string) {
  const c = byCcy(ccy)
  if (!c || !FX_CCYS.includes(ccy)) throw new Error(`Devises couvertes : ${FX_CCYS.join(", ")}`)
  const [world, mkt, cb, cal, cot, strength, ca, official] = await Promise.all([
    getWorld(), marketRates(), getCentralBanks().catch(() => null), ffCalendar(), getCot().catch(() => []), getStrength().catch(() => null), worldBank("BN.CAB.XOKA.GD.ZS"),
    getOfficialDetail(ccy).catch(() => null),
  ])
  const row = world.rows.find((r) => r.ccy === ccy) ?? null
  const r = mkt[ccy]
  const bank = bankRow(ccy, r, cal)
  const cbRow = cb?.banks.find((b) => b.ccy === ccy) ?? null
  const feed = (cb?.feed ?? []).filter((f) => f.cb === c.cb).slice(0, 8)
  const cotIdx = cotByCcy(cot as { symbol?: string; index?: number }[])[ccy] ?? null
  const ranks = strength ? Object.entries(strength.periods).map(([period, list]) => {
    const i = list.findIndex((x) => x.ccy === ccy)
    return { period, rank: i >= 0 ? i + 1 : null, of: list.length, score: i >= 0 ? list[i].score : null }
  }) : []
  const caObs = ca[c.wb] ?? []
  const events = cal.filter((e) => e.currency === ccy && e.impact !== "low" && e.at > Date.now() - 6 * H).slice(0, 14)

  // Points clés, du point de vue de la devise (+1 = favorable à la devise)
  const pts: Point[] = []
  const f1 = (v: number) => v.toFixed(1).replace(".", ",")
  const f2 = (v: number) => v.toFixed(2).replace(".", ",")
  if (row?.realRate != null) pts.push(row.realRate > 1 ? { text: `Taux réel de ${f2(row.realRate)} % : politique monétaire restrictive, qui soutient la devise`, tone: 1 } : row.realRate < 0 ? { text: `Taux réel négatif (${f2(row.realRate)} %) : politique accommodante, peu de soutien pour la devise`, tone: -1 } : { text: `Taux réel faiblement positif (${f2(row.realRate)} %)`, tone: 0 })
  if (row?.cpi != null) pts.push(row.cpi > 3 ? { text: `Inflation à ${f1(row.cpi)} %, nettement au-dessus de la cible de 2 % : la banque centrale a peu de marge pour baisser ses taux`, tone: 1 } : row.cpi < 1.5 ? { text: `Inflation à ${f1(row.cpi)} %, sous la cible : la banque centrale peut assouplir`, tone: -1 } : { text: `Inflation à ${f1(row.cpi)} %, proche de la cible`, tone: 0 })
  if (bank.bias) pts.push({ text: `Marché des taux : ${bank.label.charAt(0).toLowerCase()}${bank.label.slice(1)}${bank.far != null ? ` (${bank.far > 0 ? "+" : ""}${bank.far} pb sur 2 ans)` : bank.near != null ? ` (${bank.near > 0 ? "+" : ""}${bank.near} pb sur 3 mois)` : ""}`, tone: bank.bias === "hausse" ? 1 : bank.bias === "baisse" ? -1 : 0 })
  if (bank.y2Chg1m != null && Math.abs(bank.y2Chg1m) >= 0.1) pts.push({ text: `Le taux à 2 ans ${bank.y2Chg1m > 0 ? "monte" : "baisse"} de ${f2(Math.abs(bank.y2Chg1m))} pt sur un mois : le marché ${bank.y2Chg1m > 0 ? "durcit" : "assouplit"} ses anticipations`, tone: bank.y2Chg1m > 0 ? 1 : -1 })
  if (row?.cliChg3m != null && Math.abs(row.cliChg3m) >= 0.15) pts.push({ text: `Indicateur avancé de l'OCDE en ${row.cliChg3m > 0 ? "hausse" : "baisse"} sur 3 mois : ${row.cliChg3m > 0 ? "l'économie accélère" : "l'économie ralentit"}`, tone: row.cliChg3m > 0 ? 1 : -1 })
  if (row?.uneChg6m != null && Math.abs(row.uneChg6m) >= 0.3) pts.push({ text: `Chômage ${row.uneChg6m > 0 ? "en hausse" : "en baisse"} de ${f1(Math.abs(row.uneChg6m))} pt sur 6 mois`, tone: row.uneChg6m > 0 ? -1 : 1 })
  if (cbRow?.tone && cbRow.items > 0) pts.push({ text: `Ton récent de la ${c.cb} : ${cbRow.tone.label.toLowerCase()} (${cbRow.items} communiqué${cbRow.items > 1 ? "s" : ""} sur 45 jours)`, tone: cbRow.tone.score > 0.15 ? 1 : cbRow.tone.score < -0.15 ? -1 : 0 })
  if (cotIdx != null) pts.push(cotIdx >= 85 ? { text: `Spéculateurs très acheteurs (COT ${cotIdx.toFixed(0)}/100) : position chargée, risque de retournement`, tone: -1 } : cotIdx <= 15 ? { text: `Spéculateurs très vendeurs (COT ${cotIdx.toFixed(0)}/100) : rebond possible si les nouvelles s'améliorent`, tone: 1 } : { text: `Positionnement COT neutre (${cotIdx.toFixed(0)}/100)`, tone: 0 })
  const m1 = ranks.find((x) => x.period === "1 mois")
  if (m1?.rank) pts.push({ text: `Force relative sur 1 mois : ${m1.rank}e sur ${m1.of}`, tone: m1.rank <= 2 ? 1 : m1.rank >= m1.of - 1 ? -1 : 0 })
  const caLast = last(caObs)
  if (caLast) pts.push({ text: `Balance courante ${caLast.value >= 0 ? "excédentaire" : "déficitaire"} (${f1(caLast.value)} % du PIB, ${caLast.date.slice(0, 4)}) : ${caLast.value >= 0 ? "la devise est structurellement demandée" : "le pays dépend des capitaux étrangers"}`, tone: caLast.value >= 1 ? 1 : caLast.value <= -2 ? -1 : 0 })
  // Détail officiel (zone euro, Royaume-Uni) : plus récent et plus fin que les séries OCDE
  if (official) {
    const ix = pts.findIndex((p) => /^Inflation à /.test(p.text))
    if (ix >= 0 && official.points.some((p) => /sous-jacente/.test(p.text))) pts.splice(ix, 1)
    pts.unshift(...official.points)
  }
  const score = pts.length ? pts.reduce((s, p) => s + p.tone, 0) / pts.length : 0

  return {
    ccy, name: c.name, flag: c.flag, cb: c.cb, cbName: c.cbName,
    verdict: { score, label: score > 0.2 ? "Fondamentaux favorables" : score < -0.2 ? "Fondamentaux défavorables" : "Fondamentaux mitigés" },
    points: pts,
    official,
    macro: row, bank, lastChange: cbRow?.lastChange ?? null, tone: cbRow?.tone ?? null, feed,
    curves: {
      policy: trim(r?.policy, 400), y2: r?.y2 ? { ...r.y2, obs: trim(r.y2.obs, 400) } : null,
      m3: r?.m3 ? { ...r.m3, obs: trim(r.m3.obs, 400) } : null, y10: r?.y10 ? { ...r.y10, obs: trim(r.y10.obs, 400) } : null,
    },
    currentAccount: caObs.slice(-6), cot: cotIdx, strength: ranks, events, asOf: new Date().toISOString(),
  }
}

// ─── SPRD : écart de taux contre prix ───────────────────────────────────────
function pairOf(s: string) {
  const info = resolveSymbol(s)
  const m = /^([A-Z]{3})([A-Z]{3})$/.exec(info?.symbol ?? "")
  if (!info || !m || !FX_CCYS.includes(m[1]) || !FX_CCYS.includes(m[2])) throw new Error(`Choisis une paire entre ${FX_CCYS.join(", ")} (ex. EURUSD)`)
  return { symbol: info.symbol, base: m[1], quote: m[2] }
}

export async function getRateSpread(s: string) {
  const { symbol, base, quote } = pairOf(s)
  const [mkt, bars] = await Promise.all([marketRates(), getBars(symbol, "1d")])
  const sp = pairSpread(mkt, base, quote)
  if (!sp) throw new Error(`Pas de taux de marché comparables pour ${base} et ${quote}`)
  const price: Dated[] = bars.bars.map((b) => ({ date: new Date(b.t * 1000).toISOString().slice(0, 10), value: b.c }))
  const daily = sp.freq === "quotidien"
  const stats = spreadVsPrice(sp.series, price, daily ? 250 : 500, daily ? 10 : 45)
  const chg = (o: Dated[], d: number) => changeSince(o, d)
  const pct = (d: number) => { const l = last(price); const p = l ? price.filter((x) => Date.parse(x.date) <= Date.parse(l.date) - d * DAY).at(-1) : null; return l && p ? (l.value / p.value - 1) * 100 : null }
  const reading: string[] = []
  const fr = (v: number, d = 2) => v.toFixed(d).replace(".", ",")
  if (stats) {
    if (stats.corrChanges != null) reading.push(stats.corrChanges > 0.4 ? `La paire suit bien l'écart de taux (corrélation des variations ${fr(stats.corrChanges)}) : c'est un moteur actif en ce moment.` : stats.corrChanges < 0.1 ? `La paire suit peu l'écart de taux en ce moment (corrélation ${fr(stats.corrChanges)}) : d'autres facteurs dominent (risque, matières premières, flux).` : `Lien modéré entre la paire et l'écart de taux (corrélation ${fr(stats.corrChanges)}).`)
    if (stats.z != null) reading.push(stats.z > 1.5 ? `La paire est nettement au-dessus de ce que l'écart de taux justifie (${fr(stats.z, 1)} écart-type) : risque de rattrapage à la baisse si le lien se maintient.` : stats.z < -1.5 ? `La paire est nettement en dessous de ce que l'écart de taux justifie (${fr(stats.z, 1)} écart-type) : potentiel de rattrapage à la hausse.` : `Le prix est cohérent avec l'écart de taux actuel (${fr(stats.z, 1)} écart-type).`)
  }
  const s3 = chg(sp.series, 91)
  if (s3 != null) reading.push(`Sur 3 mois, l'écart de taux a bougé de ${s3 > 0 ? "+" : "−"}${fr(Math.abs(s3))} pt, en faveur de ${s3 > 0 ? base : quote}.`)
  return {
    symbol, base, quote, tenor: sp.tenor, freq: sp.freq, source: sp.source,
    spread: { last: last(sp.series)?.value ?? null, date: last(sp.series)?.date ?? null, chg1m: chg(sp.series, 30), chg3m: s3, chg6m: chg(sp.series, 182) },
    price: { last: last(price)?.value ?? null, chg1m: pct(30), chg3m: pct(91), chg6m: pct(182) },
    stats, reading,
    chart: { spread: trim(sp.series, 400), price: trim(price, 400) },
    bases: { base: pricingOf(mkt[base]), quote: pricingOf(mkt[quote]) },
    priceSource: bars.source,
  }
}

// ─── BIAS : biais fondamental de toutes les paires ──────────────────────────
export const BIAS_PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "EURJPY", "GBPJPY", "EURCHF", "AUDJPY", "CADJPY", "EURAUD", "GBPAUD", "AUDNZD"]

/** Ramène un symbole de courtier (« EURUSD.r », « eurusdm ») à la paire. */
const fxSymbol = (s: string) => { const m = /([A-Z]{6})/.exec(s.toUpperCase()); return m && FX_CCYS.includes(m[1].slice(0, 3)) && FX_CCYS.includes(m[1].slice(3)) ? m[1] : null }

/** Score des paires, commun à tous les utilisateurs : 16 analyses FXF, gardées 30 min (20 s à froid). */
function computeBiasRows() {
  return mapLimit(BIAS_PAIRS, 4, async (pair) => {
    const d = await getFxFundamentals(pair).catch(() => null)
    if (!d) return null
    const top = [...d.score.factors].sort((a, b) => Math.abs(b.vote) - Math.abs(a.vote)).slice(0, 3)
    return {
      pair, score: d.score.score, label: d.score.label, reasons: top.map((f) => ({ label: f.label, value: f.value, vote: f.vote })),
      carry: d.carryAnnual, pricingGap: d.pricing.gap, spreadChg3m: d.spread?.chg3m ?? null, spreadTenor: d.spread?.tenor ?? null,
      cot: d.cotIndex, momentum3m: d.momentum3m, factors: d.score.factors.length, source: d.priceSource,
    }
  }).then((r) => r.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.score - a.score))
}
type BiasRow = Awaited<ReturnType<typeof computeBiasRows>>[number]
/** Tableau des 16 paires, gardé tout calculé en base : la tâche planifiée le recalcule, l'ouverture le sert aussitôt. */
export const biasRows = () => prepared("fxbias", 20 * 60_000, async () => ({ rows: await computeBiasRows() }), { valid: (v) => v.rows.length >= 12 }).then((x) => x.rows)
export const warmBiasRows = () => refreshPrepared("fxbias", async () => ({ rows: await computeBiasRows() }), (v) => v.rows.length >= 12).then(() => true, () => false)

export async function getBiasBoard(userId: string | null) {
  const rows = await biasRows()

  // Tes trades face à l'écart de taux
  let journal: ReturnType<typeof tradesVsSpread> & { pairs: number; trades: number } | null = null
  if (userId) {
    const trades = await prisma.trade.findMany({ where: { userId }, select: { symbol: true, side: true, openTime: true, profit: true }, orderBy: { openTime: "desc" }, take: 2000 })
    const fx = trades.map((t) => ({ ...t, symbol: fxSymbol(t.symbol) })).filter((t): t is typeof t & { symbol: string } => !!t.symbol)
    if (fx.length) {
      const mkt = await marketRates()
      const spreads: Record<string, Dated[]> = {}
      for (const sym of new Set(fx.map((t) => t.symbol))) { const sp = pairSpread(mkt, sym.slice(0, 3), sym.slice(3)); if (sp) spreads[sym] = sp.series }
      journal = { ...tradesVsSpread(fx.map((t) => ({ symbol: t.symbol, side: t.side, openTime: t.openTime.toISOString(), profit: t.profit })), spreads), pairs: Object.keys(spreads).length, trades: fx.length }
    }
  }
  return { rows, journal, asOf: new Date().toISOString() }
}

// ─── Réaction moyenne aux annonces américaines ──────────────────────────────
/** Les marchés tradés. */
const REACT_ASSETS = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"]

function fredReleaseDates(id: number): Promise<string[]> {
  const key = process.env.FRED_API_KEY
  if (!key) return Promise.resolve([])
  return cached("fred", `release${id}-dates`, 7 * 24 * H, async () => {
    const j = await fetchJson<{ release_dates?: { date: string }[] }>(`https://api.stlouisfed.org/fred/release/dates?release_id=${id}&realtime_start=2018-01-01&include_release_dates_with_no_data=true&limit=10000&file_type=json&api_key=${key}`, 30000)
    return (j.release_dates ?? []).map((d) => d.date)
  }, { valid: (v) => v.length > 5 }).catch(() => [])
}

export async function getEventReactions() {
  const today = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 740 * DAY).toISOString().slice(0, 10)
  const [hist, fomc, arch, ...dates] = await Promise.all([
    mapLimit(REACT_ASSETS, 1, async (s) => ({ s, h: await hourlyHistory(s) })),
    fomcDates().catch(() => [] as string[]),
    archivedRows().catch(() => []),
    ...US_RELEASES.map((r) => (r.fred ? fredReleaseDates(r.fred) : Promise.resolve([] as string[]))),
  ])
  const archOf = (cur: string, match: RegExp) => arch.filter((a) => a.currency === cur && match.test(a.event))
  const build = (key: string, label: string, time: string, times: number[], archived: { at: number; actual: number; forecast: number }[]) => {
    const uniq = [...new Set(times.map((t) => Math.floor(t / 60_000) * 60_000))].sort((a, b) => a - b)
    const byAsset = Object.fromEntries(hist.map(({ s, h }) => {
      const r = releaseReaction(h.bars, uniq)
      const price = h.bars.at(-1)?.c ?? null
      if (!r) return [s, null]
      const { moves, ...rest } = r
      return [s, { ...rest, price, surprise: surpriseEffect(moves, archived) }]
    }))
    return { key, label, time, count: uniq.length, byAsset }
  }
  const us = US_RELEASES.map((r, i) => {
    const ds = (r.fomc ? fomc : dates[i]).filter((d) => d >= from && d <= today)
    const a = archOf("USD", r.match)
    // Dates FRED (si la clé existe) complétées par les dates archivées
    const times = [...ds.map((d) => nyToUtc(d, r.hh, r.mm, usDst)), ...a.map((x) => x.at)].filter((t) => t < Date.now())
    return build(r.key, r.label, `${String(r.hh).padStart(2, "0")}:${String(r.mm).padStart(2, "0")} à New York`, times, a)
  })
  const other = OTHER_RELEASES.map((r) => {
    const a = archOf(r.currency, r.match)
    const k = r.known
    const official = k ? k.dates.filter((d) => d >= from).map((d) => euToUtc(d, k.hh, k.mm, k.winterOffset)) : []
    const time = k ? `${k.hh}:${String(k.mm).padStart(2, "0")} heure de ${k.winterOffset ? "Francfort" : "Londres"}` : r.currency === "EUR" ? "heure de l'annonce (zone euro)" : "heure de l'annonce (Londres)"
    return build(r.key, r.label, time, [...official, ...a.map((x) => x.at)].filter((t) => t < Date.now()), a)
  })
  const releases = [...us, ...other]
  return {
    assets: REACT_ASSETS, releases,
    sources: Object.fromEntries(hist.map(({ s, h }) => [s, h.source])),
    missingKey: !process.env.FRED_API_KEY,
    note: "Mouvement de l'ouverture de la bougie horaire de l'annonce à la clôture de la suivante (environ 1 h 30), et sur 4 heures, sur les 2 dernières années.",
    archiveSince: arch.length ? new Date(Math.min(...arch.map((a) => a.at))).toISOString().slice(0, 10) : null,
  }
}

export const FX_COUNTRIES = COUNTRIES.filter((c) => FX_CCYS.includes(c.ccy)).map((c) => ({ ccy: c.ccy, name: c.name, flag: c.flag }))
