import "server-only"
import { getBars, mapLimit, memo, closesOf } from "./market"
import { getRisk, getTech } from "./boards"
import { fredSeries, getCot } from "./macro"
import { getLiquidity, ffCalendar, getWorld } from "./world"
import { getFxFundamentals } from "./fxgeo"
import { marketRates, pricingOf } from "./fxrates"
import { getQuality, getEarnings } from "./fund"
import { resolveSymbol } from "./symbols"
import { perf } from "./indicators"
import { changeSince } from "./fxfund-calc"
import { clamp, combine, cotVote, type Factor } from "./bias-calc"
import { kvGet, kvList, kvPut } from "./kv"
import { gprLevel } from "./gpr"
import { biasRows } from "./fxfund"
import { evaluateThesis, forwardMove, thesisStats, trackStats, type BiasSnap, type Thesis, type TrackItem } from "./bias-calc"
import type { Obs } from "./macro-calc"

const H = 3_600_000
const f1 = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toFixed(d).replace(".", ",")}`)

export const BIAS_GROUPS: Record<string, string[]> = {
  Indices: ["SPX", "NAS100", "US30", "RUT", "GER40", "FRA40", "UK100", "JP225"],
  "Matières premières": ["XAUUSD", "XAGUSD", "USOIL", "UKOIL", "NATGAS", "COPPER"],
  Crypto: ["BTCUSD", "ETHUSD"],
  Actions: ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "JPM"],
}

/** Devise dont les annonces font bouger l'actif. */
const EVENT_CCY: Record<string, string[]> = {
  SPX: ["USD"], NAS100: ["USD"], US30: ["USD"], RUT: ["USD"], GER40: ["EUR", "USD"], FRA40: ["EUR", "USD"], UK100: ["GBP", "USD"], JP225: ["JPY", "USD"],
  XAUUSD: ["USD"], XAGUSD: ["USD"], USOIL: ["USD"], UKOIL: ["USD"], NATGAS: ["USD"], COPPER: ["USD"], BTCUSD: ["USD"], ETHUSD: ["USD"],
}
/** Marchés suivis par la CFTC (index COT). */
const COT_SYMBOL: Record<string, string> = { SPX: "SPX", US500: "SPX", NAS100: "NAS100", US30: "US30", RUT: "RUT", XAUUSD: "XAUUSD", XAGUSD: "XAGUSD", USOIL: "USOIL", UKOIL: "USOIL", NATGAS: "NATGAS", COPPER: "COPPER", BTCUSD: "BTCUSD" }

/** Contexte macro commun à tous les actifs, recalculé toutes les 30 minutes. */
function context() {
  return memo("bias:ctx", 30 * 60_000, async () => {
    const [risk, liq, mkt, real, hy, dxy, cot, world, cal] = await Promise.all([
      getRisk().catch(() => null), getLiquidity().catch(() => null), marketRates().catch(() => ({} as Awaited<ReturnType<typeof marketRates>>)),
      fredSeries("DFII10", "2024-01-01"), fredSeries("BAMLH0A0HYM2", "2024-01-01"), getBars("DXY", "1d").catch(() => null), getCot().catch(() => []), getWorld().catch(() => null), ffCalendar().catch(() => []),
    ])
    const gpr = await gprLevel().catch(() => null)
    const cli = (ccy: string) => world?.rows.find((r) => r.ccy === ccy)?.cliChg3m ?? null
    return {
      risk, liq, usd: pricingOf(mkt.USD), eur: pricingOf(mkt.EUR), gbp: pricingOf(mkt.GBP), jpy: pricingOf(mkt.JPY),
      real: real as Obs[], hy: hy as Obs[], dxy3m: dxy ? perf(closesOf(dxy), 63) : null,
      cot: cot as { symbol?: string; index?: number; date?: string | null }[],
      cli: { USD: cli("USD"), EUR: cli("EUR"), GBP: cli("GBP"), JPY: cli("JPY"), CNY: cli("CNY") }, cal,
      gprTrend: gpr?.ma7 != null && gpr.ma30 ? gpr.ma7 / gpr.ma30 - 1 : null,
    }
  })
}
type Ctx = Awaited<ReturnType<typeof context>>

// ─── Facteurs macro par famille d'actifs ────────────────────────────────────
function macroFactors(sym: string, cls: string, c: Ctx): Factor[] {
  const out: Factor[] = []
  const add = (label: string, raw: number | null | undefined, vote: (v: number) => number, value: (v: number) => string, detail: string) => {
    if (raw == null || !Number.isFinite(raw)) return
    out.push({ group: "macro", label, value: value(raw), vote: clamp(vote(raw)), detail })
  }
  const real1m = changeSince(c.real, 30), real3m = changeSince(c.real, 91), hy1m = changeSince(c.hy, 30)
  const fedFar = c.usd.far, liq13 = c.liq?.ch13w ?? null
  const risk = c.risk?.score ?? null
  const usIdx = ["SPX", "US500", "NAS100", "US30", "RUT"].includes(sym)
  if (cls === "indice") {
    add("Régime risk-on / risk-off", risk, (v) => v, (v) => c.risk?.regime ?? f1(v, 2), "Votes du S&P, du VIX, du dollar, du carry, du cuivre/or, du crédit et du bitcoin (RISK)")
    add("Crédit à haut rendement (1 mois)", hy1m, (v) => -v / 0.5, (v) => `${f1(v, 2)} pt`, "Un écart de crédit qui se resserre accompagne la hausse des actions")
    if (usIdx || sym === "JP225") {
      add("Taux réel américain à 10 ans (1 mois)", real1m, (v) => (-v / 0.25) * (sym === "NAS100" ? 1 : 0.7), (v) => `${f1(v, 2)} pt`, "La baisse des taux réels soutient les valorisations, surtout la tech")
      add("Anticipations Fed (2 ans)", fedFar, (v) => -v / 75, (v) => `${f1(v, 0)} pb`, "Des baisses de taux anticipées soutiennent les actions, des hausses les freinent")
      add("Liquidité nette de la Fed (13 sem.)", liq13, (v) => v / 250, (v) => `${f1(v, 0)} Md$`, "Bilan de la Fed moins compte du Trésor et prises en pension (LIQ)")
      add("Indicateur avancé OCDE États-Unis", c.cli.USD, (v) => v / 0.4, (v) => f1(v, 2), "Variation sur 3 mois")
    } else {
      const ccy = sym === "UK100" ? "GBP" : "EUR"
      const p = ccy === "GBP" ? c.gbp : c.eur
      add(`Anticipations ${ccy === "GBP" ? "BoE" : "BCE"} (2 ans)`, p.far, (v) => -v / 75, (v) => `${f1(v, 0)} pb`, "Des baisses de taux anticipées soutiennent les actions")
      add(`Indicateur avancé OCDE (${ccy === "GBP" ? "Royaume-Uni" : "zone euro"})`, c.cli[ccy as "EUR" | "GBP"], (v) => v / 0.4, (v) => f1(v, 2), "Variation sur 3 mois")
      add("Indicateur avancé OCDE Chine", c.cli.CNY, (v) => v / 0.6, (v) => f1(v, 2), "Les exportateurs européens dépendent de la demande chinoise")
    }
  }
  if (sym === "XAUUSD" || sym === "XAGUSD") {
    add("Taux réel américain à 10 ans (3 mois)", real3m, (v) => -v / 0.3, (v) => `${f1(v, 2)} pt`, "L'or ne rapporte rien : il monte quand le rendement réel des obligations baisse")
    add("Dollar (DXY, 3 mois)", c.dxy3m, (v) => -v / 3, (v) => `${f1(v)} %`, "Un dollar faible renchérit l'or dans les autres devises et le soutient")
    add("Anticipations Fed (2 ans)", fedFar, (v) => -v / 75, (v) => `${f1(v, 0)} pb`, "Des baisses de taux attendues soutiennent les métaux précieux")
    add("Demande de refuge", risk, (v) => -v * 0.5, (v) => c.risk?.regime ?? f1(v, 2), "En risk-off, l'or sert de refuge")
    add("Risque géopolitique (GPR, 7 j contre 30 j)", c.gprTrend, (v) => (v / 0.3) * 0.6, (v) => `${f1(v * 100, 0)} %`, "La tension monte : soutien de court terme, mais l'or retombe souvent une fois le pic passé (voir GPR)")
    if (sym === "XAGUSD") add("Indicateur avancé OCDE Chine", c.cli.CNY, (v) => v / 0.6, (v) => f1(v, 2), "L'argent est aussi un métal industriel")
  }
  if (["USOIL", "UKOIL", "NATGAS", "COPPER"].includes(sym)) {
    const g = [c.cli.USD, c.cli.EUR, c.cli.CNY].filter((x): x is number => x != null)
    add("Cycle mondial (OCDE : États-Unis, zone euro, Chine)", g.length ? g.reduce((a, b) => a + b, 0) / g.length : null, (v) => v / 0.4, (v) => f1(v, 2), "Une économie mondiale qui accélère consomme plus d'énergie et de métaux")
    add("Dollar (DXY, 3 mois)", c.dxy3m, (v) => -v / 3, (v) => `${f1(v)} %`, "Les matières premières sont cotées en dollars")
    if (sym !== "COPPER") add("Risque géopolitique (GPR, 7 j contre 30 j)", c.gprTrend, (v) => (v / 0.3) * 0.7, (v) => `${f1(v * 100, 0)} %`, "Une tension qui monte fait craindre pour l'offre d'énergie")
    add("Régime risk-on / risk-off", risk, (v) => v * 0.6, (v) => c.risk?.regime ?? f1(v, 2), "Les matières cycliques suivent l'appétit pour le risque")
  }
  if (cls === "crypto") {
    add("Liquidité nette de la Fed (13 sem.)", liq13, (v) => v / 200, (v) => `${f1(v, 0)} Md$`, "Le bitcoin est très sensible à la liquidité en dollars")
    add("Taux réel américain à 10 ans (1 mois)", real1m, (v) => -v / 0.25, (v) => `${f1(v, 2)} pt`, "Comme les actifs de croissance, il profite de la baisse des taux réels")
    add("Régime risk-on / risk-off", risk, (v) => v, (v) => c.risk?.regime ?? f1(v, 2), "Les cryptos sont l'actif le plus risqué de la liste")
  }
  if (cls === "action" || cls === "etf") {
    add("Régime de marché", risk, (v) => v * 0.7, (v) => c.risk?.regime ?? f1(v, 2), "Environ 70 % des actions suivent le marché")
    add("Anticipations Fed (2 ans)", fedFar, (v) => -v / 100, (v) => `${f1(v, 0)} pb`, "Des baisses de taux soutiennent les valorisations")
  }
  return out
}

/** Biais d'un actif : facteurs macro, positionnement, technique, risques d'annonces, désaccords. */
export async function getAssetBias(input: string, opts: { deep?: boolean } = {}) {
  const info = resolveSymbol(input)
  if (!info) throw new Error("Symbole inconnu")
  const sym = info.symbol
  const [c, tech] = await Promise.all([context(), getTech(sym).catch(() => null)])
  const factors: Factor[] = []

  if (info.cls === "forex") {
    const fx = await getFxFundamentals(sym)
    for (const f of fx.score.factors) {
      const group = /COT/i.test(f.label) ? "positionnement" : /tendance/i.test(f.label) ? "technique" : "macro"
      if (group === "technique") continue // la tendance est reprise ci-dessous, en journalier et en hebdomadaire
      factors.push({ group, label: f.label, value: f.value, vote: f.vote, detail: f.detail })
    }
  } else {
    factors.push(...macroFactors(sym, info.cls, c))
    const cs = COT_SYMBOL[sym]
    const cot = cs ? c.cot.find((x) => x.symbol === cs) : null
    if (cot?.index != null) { const v = cotVote(cot.index); factors.push({ group: "positionnement", label: "Index COT (CFTC)", value: `${Math.round(cot.index)}/100`, vote: v.vote, detail: v.detail }) }
  }

  const s = tech?.summary
  if (s) {
    factors.push({ group: "technique", label: "Tendance journalière", value: s.rating, vote: s.score, detail: `${s.trend} ; RSI ${s.rsi?.toFixed(0) ?? "—"}, ADX ${s.adx?.toFixed(0) ?? "—"}` })
    if (tech.weekly) factors.push({ group: "technique", label: "Tendance hebdomadaire", value: tech.weekly.rating, vote: tech.weekly.score, detail: tech.weekly.trend })
    if ((info.cls === "action" || info.cls === "etf") && s.rs3m != null) factors.push({ group: "technique", label: "Force relative contre le S&P (3 mois)", value: `${f1(s.rs3m)} %`, vote: clamp(s.rs3m / 10), detail: "Les actions qui battent le marché ont tendance à continuer" })
  }

  const warnings: string[] = []
  if (opts.deep && (info.cls === "action" || info.cls === "etf")) {
    const [q, ern] = await Promise.all([getQuality(sym).catch(() => null), getEarnings(sym).catch(() => null)])
    const p = (q?.piotroski as { score?: number } | null)?.score
    if (p != null) factors.push({ group: "macro", label: "Qualité des comptes (Piotroski)", value: `${p}/9`, vote: clamp((p - 4.5) / 4.5), detail: "Rentabilité, endettement et efficacité qui s'améliorent ou se dégradent" })
    for (const fl of q?.flags ?? []) warnings.push(fl)
    const est = ern?.nextEarningsEstimate as unknown
    const next = typeof est === "string" ? est : (est as { date?: string } | null)?.date ?? null
    if (next && Date.parse(next) - Date.now() < 10 * 86_400_000 && Date.parse(next) > Date.now() - 86_400_000) warnings.push(`Résultats attendus vers le ${next} (estimation : 91 jours après les derniers) : risque de gap`)
  }

  const ccys = info.cls === "forex" ? [sym.slice(0, 3), sym.slice(3)] : EVENT_CCY[sym] ?? (info.cls === "action" || info.cls === "etf" ? ["USD"] : [])
  const events = c.cal.filter((e) => ccys.includes(e.currency) && e.impact === "high" && e.at > Date.now() && e.at < Date.now() + 72 * H).slice(0, 6)
  for (const e of events) warnings.push(`${e.currency} ${e.event} le ${new Date(e.at).toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`)

  const res = combine(factors)
  if (res.conflict) warnings.unshift("Macro et technique en désaccord : attendre un signal clair ou réduire la taille")
  const lv = s?.levels
  return {
    symbol: sym, name: info.name, cls: info.cls, price: s?.price ?? null, changePct: s?.changePct ?? null,
    ...res, factors, warnings, events,
    levels: lv ? { atr: lv.atr, swingHigh: lv.swingHigh, swingLow: lv.swingLow, stopLong: lv.stopLong, stopShort: lv.stopShort, sma50: lv.sma50, sma200: lv.sma200 } : null,
    decimals: info.decimals ?? 2, source: tech?.source ?? null,
  }
}

/** Tableau multi-actifs (hors forex, couvert par BIAS forex). */
export async function getMultiBias(group: string) {
  const list = BIAS_GROUPS[group] ?? BIAS_GROUPS.Indices
  return memo(`bias:board:${group}`, (v: unknown[]) => (v.length >= list.length - 2 ? 30 * 60_000 : 120_000), async () => {
    const rows = await mapLimit(list, 3, async (s) => {
      const b = await getAssetBias(s).catch(() => null)
      if (!b) return null
      const top = [...b.factors].sort((a, z) => Math.abs(z.vote) - Math.abs(a.vote)).slice(0, 3)
      const g = (k: string) => b.groups.find((x) => x.group === k)?.score ?? null
      return { symbol: b.symbol, name: b.name, price: b.price, changePct: b.changePct, score: b.score, label: b.label, macro: g("macro"), pos: g("positionnement"), tech: g("technique"), conflict: b.conflict, events: b.events.length, reasons: top.map((f) => ({ label: f.label, value: f.value, vote: f.vote })), decimals: b.decimals }
    })
    return rows.filter((x): x is NonNullable<typeof x> => !!x).sort((a, z) => z.score - a.score)
  }).then(async (rows) => {
    await recordBias(rows.map((r) => ({ symbol: r.symbol, cls: group, score: r.score }))).catch(() => null)
    return { group, groups: Object.keys(BIAS_GROUPS), rows, asOf: new Date().toISOString() }
  })
}

// ─── Relevé quotidien du biais et vérification 5 séances plus tard ──────────
const parisDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date())
const snapKey = (d: string) => `biassnap:v1:${d}`

/** Ajoute au relevé du jour (heure de Paris, jours de semaine) le premier score vu de chaque actif. */
export async function recordBias(rows: BiasSnap["rows"]) {
  const wd = new Date().toLocaleDateString("en-US", { timeZone: "Europe/Paris", weekday: "short" })
  if (wd === "Sat" || wd === "Sun" || !rows.length) return
  const d = parisDay()
  const prev = (await kvGet<BiasSnap>(snapKey(d)))?.rows ?? []
  const seen = new Set(prev.map((r) => r.symbol))
  const fresh = rows.filter((r) => !seen.has(r.symbol) && Number.isFinite(r.score))
  if (fresh.length) await kvPut<BiasSnap>(snapKey(d), { date: d, rows: [...prev, ...fresh] })
}

/** Relevé complet (forex et tous les groupes), appelé par la tâche planifiée ; ne recalcule que s'il manque des actifs. */
export async function snapshotAllBias() {
  const have = (await kvGet<BiasSnap>(snapKey(parisDay())))?.rows.length ?? 0
  if (have >= 40) return { recorded: have }
  const fx = await biasRows().catch(() => [])
  await recordBias(fx.map((r) => ({ symbol: r.pair, cls: "Forex", score: r.score })))
  for (const g of Object.keys(BIAS_GROUPS)) await getMultiBias(g).catch(() => null)
  return { recorded: (await kvGet<BiasSnap>(snapKey(parisDay())))?.rows.length ?? 0 }
}

export async function getBiasTrack(horizon = 5) {
  return memo(`bias:track:${horizon}`, 30 * 60_000, async () => {
    const snaps = (await kvList<BiasSnap>("biassnap:v1:")).map((x) => x.data).sort((a, b) => a.date.localeCompare(b.date))
    const symbols = [...new Set(snaps.flatMap((s) => s.rows.map((r) => r.symbol)))]
    const bars = Object.fromEntries(await mapLimit(symbols, 3, async (s) => [s, (await getBars(s, "1d").catch(() => null))?.bars ?? []] as const))
    const items: TrackItem[] = []
    let pending = 0
    for (const sn of snaps) for (const r of sn.rows) {
      const m = forwardMove(bars[r.symbol] ?? [], sn.date, horizon)
      if (m == null) { pending++; continue }
      items.push({ symbol: r.symbol, cls: r.cls, score: r.score, move: m, date: sn.date })
    }
    return { horizon, days: snaps.length, since: snaps[0]?.date ?? null, pending, ...trackStats(items) }
  })
}

// ─── Thèses ─────────────────────────────────────────────────────────────────
const tkey = (userId: string) => `thesis:v1:${userId}`

export async function listTheses(userId: string, symbol?: string) {
  const all = (await kvGet<Thesis[]>(tkey(userId))) ?? []
  const pick = symbol ? all.filter((t) => t.symbol === symbol) : all
  const syms = [...new Set(pick.map((t) => t.symbol))]
  const bars = Object.fromEntries(await mapLimit(syms, 3, async (s) => [s, (await getBars(s, "1d").catch(() => null))?.bars ?? []] as const))
  const rows = pick.map((t) => ({ t, o: evaluateThesis(t, bars[t.symbol] ?? []) })).sort((a, b) => b.t.createdAt.localeCompare(a.t.createdAt))
  const allRows = symbol ? null : rows
  return { rows, stats: thesisStats(allRows ?? rows) }
}

export async function saveThesis(userId: string, t: Omit<Thesis, "id" | "createdAt" | "bias" | "entry"> & { entry?: number | null }) {
  const info = resolveSymbol(t.symbol)
  if (!info) throw new Error("Symbole inconnu")
  const [b, bars] = await Promise.all([getAssetBias(info.symbol).catch(() => null), getBars(info.symbol, "1d")])
  const entry = t.entry ?? bars.bars.at(-1)?.c
  if (!entry) throw new Error("Pas de prix pour ce symbole")
  if (t.invalidation != null && (t.side === "long" ? t.invalidation >= entry : t.invalidation <= entry)) throw new Error(t.side === "long" ? "Pour un achat, l'invalidation doit être sous le prix" : "Pour une vente, l'invalidation doit être au-dessus du prix")
  const all = (await kvGet<Thesis[]>(tkey(userId))) ?? []
  const th: Thesis = { ...t, symbol: info.symbol, id: crypto.randomUUID(), createdAt: new Date().toISOString(), entry, bias: b ? { score: b.score, label: b.label } : null }
  await kvPut(tkey(userId), [th, ...all].slice(0, 500))
  return th
}

export async function updateThesis(userId: string, id: string, action: "delete" | "juste" | "fausse") {
  const all = (await kvGet<Thesis[]>(tkey(userId))) ?? []
  const next = action === "delete" ? all.filter((t) => t.id !== id) : all.map((t) => (t.id === id ? { ...t, manual: action, closedAt: new Date().toISOString() } : t))
  await kvPut(tkey(userId), next)
}
