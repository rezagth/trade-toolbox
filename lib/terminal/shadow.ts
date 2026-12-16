import "server-only"
import { allTrades, getBot, type MarketData } from "./bot"
import { MARKETS, toDaily, type Day } from "./bot-calc"
import { brokerConfig, capital } from "./broker-capital"
import { CAPITAL_EPICS } from "./exec-calc"
import { kvGet, kvPut } from "./kv"
import { capBars, compareEntries, mergeDays, type CapPrice } from "./shadow-calc"

/**
 * Signaux du robot recalculés sur les prix de Capital.com, sans aucun ordre (contrôle de la source de prix).
 * Historique journalier gardé en base et complété chaque soir ; la première constitution (≈ 330 jours, par tranches
 * de 40 jours d'heures) se fait sur plusieurs passages pour rester dans le temps imparti.
 */
const K = { days: "shadow:v1:days:", report: "shadow:v1:report" }
const HIST_DAYS = 330, CHUNK_DAYS = 40, BUILD_PER_RUN = 4

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19)

async function hourly(epic: string, from: number, to: number) {
  const out: ReturnType<typeof capBars> = []
  for (let a = from; a < to; a += CHUNK_DAYS * 86_400_000) {
    const b = Math.min(to, a + CHUNK_DAYS * 86_400_000)
    const r = await capital<{ prices?: CapPrice[] }>("GET", `/prices/${encodeURIComponent(epic)}?resolution=HOUR&max=1000&from=${iso(a)}&to=${iso(b)}`)
    out.push(...capBars(r.prices ?? []))
  }
  return out
}

export async function runShadow(): Promise<{ built: string[]; updated: number; ready: number; skipped?: boolean }> {
  if (!brokerConfig().configured) return { built: [], updated: 0, ready: 0 }
  const bot = await getBot()
  const prev = await kvGet<ShadowReport>(K.report)
  // Une fois par soir clôturé, sauf tant que l'historique n'est pas complet.
  if (prev && prev.asOf === bot.asOf && prev.markets.every((m) => !m.error)) return { built: [], updated: 0, ready: prev.markets.length, skipped: true }
  const now = Date.now()
  const built: string[] = []
  let updated = 0
  const data: MarketData[] = []
  for (const m of MARKETS) {
    const epic = CAPITAL_EPICS[m.key]
    const rec = await kvGet<{ days: Day[]; at: string }>(`${K.days}${m.key}`)
    try {
      if (!rec?.days?.length) {
        if (built.length >= BUILD_PER_RUN) { data.push({ key: m.key, name: m.name, days: [], error: "historique en cours de constitution" }); continue }
        const days = toDaily(await hourly(epic, now - HIST_DAYS * 86_400_000, now), now)
        await kvPut(`${K.days}${m.key}`, { days, at: new Date().toISOString() })
        built.push(m.key)
        data.push({ key: m.key, name: m.name, days })
      } else {
        // Recalcule les 6 derniers jours (le premier, partiel, est écarté) et remplace ceux qui ont changé.
        const last = Date.parse(`${rec.days[rec.days.length - 1].date}T00:00:00Z`)
        const fresh = toDaily(await hourly(epic, last - 6 * 86_400_000, now), now).slice(1)
        const days = mergeDays(rec.days, fresh).slice(-HIST_DAYS)
        await kvPut(`${K.days}${m.key}`, { days, at: new Date().toISOString() })
        updated++
        data.push({ key: m.key, name: m.name, days })
      }
    } catch (e) {
      data.push({ key: m.key, name: m.name, days: rec?.days ?? [], error: (e as Error).message })
    }
  }
  const ok = data.filter((d) => !d.error && d.days.length >= 220)
  const cap = allTrades(ok)
  const from = new Date(now - 120 * 86_400_000).toISOString().slice(0, 10)
  const markets = new Set(ok.map((d) => d.key))
  const report = {
    at: new Date().toISOString(),
    asOf: bot.asOf,
    markets: data.map((d) => ({ key: d.key, days: d.days.length, last: d.days.at(-1)?.date ?? null, error: d.error ?? (d.days.length < 220 ? `historique court (${d.days.length} jours)` : null) })),
    compare: compareEntries(bot.recentEntries.filter((t) => markets.has(t.market)), cap, from),
    signalsYahoo: bot.signals.filter((t) => markets.has(t.market)).map((t) => `${t.market}|${t.label}|${t.dir === 1 ? "achat" : "vente"}`),
    signalsCapital: cap.filter((t) => t.open && t.entryDate === bot.asOf).map((t) => `${t.market}|${t.label}|${t.dir === 1 ? "achat" : "vente"}`),
  }
  await kvPut(K.report, report)
  return { built, updated, ready: ok.length }
}

export type ShadowReport = { at: string; asOf: string | null; markets: { key: string; days: number; last: string | null; error: string | null }[]; compare: ReturnType<typeof compareEntries>; signalsYahoo: string[]; signalsCapital: string[] }

export const getShadow = () => kvGet<ShadowReport>(K.report)
