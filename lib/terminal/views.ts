import "server-only"
import { getAssetBias } from "./bias"
import { kvGet, kvPut } from "./kv"
import { mapLimit } from "./market"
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
