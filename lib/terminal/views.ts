import "server-only"
import { getFairBoard } from "./expert"
import { getAssetBias } from "./bias"
import { kvGet, kvPut } from "./kv"
import { mapLimit } from "./market"
import { doitEcrire } from "@/lib/sobriete"
import { prepared, refreshPrepared } from "./sources"
import { getMarketBrief } from "./synth"

/**
 * Écrans lents servis tout prêts : le tableau du matin et les fiches de biais ouvertes récemment.
 * La tâche planifiée les recalcule (warmViews) ; l'ouverture n'attend plus le calcul.
 */
const FRESH = 10 * 60_000
const DEFAULT = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"].map((s) => `${s}:0`).concat(["EURUSD:1"])
const RECENT_KEY = "views:abias:recent"

const abiasKey = (sym: string, deep: boolean) => `abias2:${sym}:${deep ? 1 : 0}`
// GitHub n'exécute la tâche planifiée qu'environ toutes les 12 h : une synthèse ancienne (moins de 24 h) est servie
// tout de suite, datée, et recalculée en arrière-plan ; l'écran la recharge dès qu'elle est prête.
const briefView = () => prepared("mkt", 5 * 60_000, getMarketBrief, { maxStaleMs: 24 * 3_600_000 })

export function marketBriefView() {
  return briefView()
}

/** Fiche de biais toute prête ; le symbole rejoint la liste préparée par la tâche planifiée. */
export async function assetBiasView(sym: string, deep: boolean) {
  void remember(`${sym}:${deep ? 1 : 0}`)
  return prepared(abiasKey(sym, deep), FRESH, () => getAssetBias(sym, { deep }))
}

async function remember(entry: string) {
  if (!doitEcrire(`vue:${entry}`, Date.now(), 12 * 3_600_000)) return
  const list = (await kvGet<string[]>(RECENT_KEY).catch(() => null)) ?? []
  if (list[0] === entry) return
  await kvPut(RECENT_KEY, [entry, ...list.filter((x) => x !== entry)].slice(0, 12)).catch(() => {})
}

/** Recalcule toutes les vues préparées (appelé par la tâche planifiée toutes les 15 minutes). */
export async function warmViews() {
  const t0 = Date.now()
  const recent = (await kvGet<string[]>(RECENT_KEY).catch(() => null)) ?? []
  const entries = [...new Set([...DEFAULT, ...recent])]
  const brief = refreshPrepared("mkt", getMarketBrief).then(() => true, () => false)
  const fiches = await mapLimit(entries, 3, async (e) => {
    const [sym, deep] = e.split(":")
    return refreshPrepared(abiasKey(sym, deep === "1"), () => getAssetBias(sym, { deep: deep === "1" })).then(() => true, () => false)
  })
  return { mkt: await brief, bias: fiches.filter(Boolean).length, of: entries.length, ms: Date.now() - t0 }
}

// ─── Écrans lents : servis tout prêts, recalculés en arrière-plan ───────────
import { getScreener } from "./boards"
import { getWorld } from "./world"
import { getFxFundamentals } from "./fxgeo"
import { getFundScreener } from "./fund"
import { BIAS_GROUPS, getMultiBias } from "./bias"
import { getMacroRegimes } from "./macro-adv"
import { getCurrencyProfile } from "./fxfund"
import { getWorldBonds } from "./bonds"
import { getVolBoard, recordDailyIv } from "./options"
import { getFactors, getPairScan } from "./pro"
import { getChokepoints, getCountryRisk } from "./geo2"
import { getResearch } from "./research"
import { getBourses } from "./bourses"
import { getCountryScores, getPredictions, getWatchRoom } from "./intel"

const SLOW: Record<string, (arg: string) => Promise<unknown>> = {
  wb: () => getWorldBonds(),
  world: () => getWorld(),
  regime: () => getMacroRegimes(),
  screener: (p) => getScreener(p || "all"),
  fscr: (p) => getFundScreener(p || "all"),
  fxf: (s) => getFxFundamentals(s),
  ccy: (c) => getCurrencyProfile(c || "USD"),
  mbias: (g) => getMultiBias(g || "Indices"),
  volboard: () => getVolBoard(),
  factors: () => getFactors(),
  pairscan: () => getPairScan(),
  geor: () => getCountryRisk(),
  jvboard: () => getFairBoard(),
  chok: () => getChokepoints(),
  vigi: () => getWatchRoom(),
  pays: () => getCountryScores(),
  bourses: () => getBourses(),
  research: () => getResearch(),
  pred: () => getPredictions(),
  ivdaily: () => recordDailyIv(),
}
export type SlowName = keyof typeof SLOW
const SLOW_RECENT = "views:slow:recent"
const SLOW_DEFAULT = ["wb:", "world:", "regime:", "volboard:", "factors:", "pairscan:", "jvboard:", "geor:", "chok:", "pays:", "vigi:", "bourses:", "research:", "ivdaily:", "screener:all", "fscr:all", "ccy:USD", "ccy:EUR", "fxf:EURUSD", ...Object.keys(BIAS_GROUPS).map((g) => `mbias:${g}`)]
const H = 3_600_000

/** Écran lent servi aussitôt depuis la base (calculé il y a moins de 24 h), rafraîchi en arrière-plan après 15 min. */
export async function slowView<T>(name: string, arg = ""): Promise<T> {
  const fn = SLOW[name]
  if (!fn) throw new Error(`Écran inconnu : ${name}`)
  void rememberSlow(`${name}:${arg}`)
  const r = await prepared(`slow:${name}:${arg}`, 15 * 60_000, async () => ({ v: await fn(arg) }), { maxStaleMs: 24 * H })
  return r.v as T
}

async function rememberSlow(entry: string) {
  if (SLOW_DEFAULT.includes(entry) || !doitEcrire(`lent:${entry}`, Date.now(), 12 * 3_600_000)) return
  const list = (await kvGet<string[]>(SLOW_RECENT).catch(() => null)) ?? []
  if (list[0] === entry) return
  await kvPut(SLOW_RECENT, [entry, ...list.filter((x) => x !== entry)].slice(0, 16)).catch(() => {})
}

/** Recalcule les écrans lents (tâche planifiée, après sa réponse) : 3 à la fois, dans la limite de `budgetMs`. */
export async function warmSlowViews(budgetMs = 200_000) {
  const t0 = Date.now()
  const recent = (await kvGet<string[]>(SLOW_RECENT).catch(() => null)) ?? []
  const entries = [...new Set([...SLOW_DEFAULT, ...recent])]
  let ok = 0
  await mapLimit(entries, 3, async (e) => {
    if (Date.now() - t0 > budgetMs) return
    const i = e.indexOf(":"), name = e.slice(0, i), arg = e.slice(i + 1)
    const fn = SLOW[name]
    if (!fn) return
    await refreshPrepared(`slow:${name}:${arg}`, async () => ({ v: await fn(arg) })).then(() => { ok++ }, () => {})
  })
  return { ok, of: entries.length, ms: Date.now() - t0 }
}
