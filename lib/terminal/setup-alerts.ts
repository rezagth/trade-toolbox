import "server-only"
import { ffCalendar } from "./world"
import { kvGet, kvPut } from "./kv"
import { sendTelegram, telegramReady } from "./notify"
import { getMarketStates } from "./session"
import { alertsText, buildAlerts, type SetupAlert } from "./setup-alerts-calc"
import { checkAlerts } from "./alerts-check"

const WATCHED = new Set(["USD", "EUR", "GBP"])
const SENT_KEY = "term:setup-alerts:sent"
const OPEN_KEY = "term:open"

/** Alertes du moment (sans effet de bord) : servies au navigateur, qui les déduplique lui-même. */
export async function currentAlerts(now = Date.now()): Promise<SetupAlert[]> {
  const [markets, cal] = await Promise.all([getMarketStates(now), ffCalendar().catch(() => [])])
  const events = cal.filter((e) => e.impact === "high" && WATCHED.has(e.currency)).map((e) => ({ at: e.at, currency: e.currency, event: e.event, forecast: e.forecast }))
  return buildAlerts(markets, events, now)
}

/** Le terminal signale qu'il est ouvert (une fois par minute) : Telegram n'envoie alors rien en double. */
export async function markTerminalOpen() {
  await kvPut(OPEN_KEY, { at: Date.now() })
}

/**
 * Tâche planifiée (toutes les 5 minutes) : envoie sur Telegram les nouvelles alertes du setup,
 * seulement si le terminal est fermé (pas de signe de vie depuis 3 minutes). Chaque alerte n'est envoyée qu'une fois.
 */
export async function runSetupAlerts(now = Date.now()) {
  const list = await currentAlerts(now)
  const sent = (await kvGet<Record<string, number>>(SENT_KEY)) ?? {}
  const fresh = list.filter((a) => !sent[a.key])
  const open = await kvGet<{ at: number }>(OPEN_KEY)
  const terminalOpen = !!open && now - open.at < 3 * 60_000
  let telegram: { sent: boolean; reason?: string } | null = null
  if (fresh.length && !terminalOpen && telegramReady()) telegram = await sendTelegram(alertsText(fresh))
  // Marquées comme vues même terminal ouvert : le navigateur les a déjà montrées.
  if (fresh.length && (terminalOpen || telegram?.sent || !telegramReady())) {
    for (const a of fresh) sent[a.key] = now
    // On ne garde que 10 jours de clés
    for (const [k, t] of Object.entries(sent)) if (now - t > 10 * 86_400_000) delete sent[k]
    await kvPut(SENT_KEY, sent)
  }
  // Alertes de prix de tous les utilisateurs : Telegram seulement si le terminal est fermé (sinon le navigateur les montre)
  const prices = await checkAlerts(undefined, { telegram: !terminalOpen }).catch(() => [])
  return { alerts: list.length, fresh: fresh.length, priceAlerts: prices.length, terminalOpen, telegram: telegram ?? (telegramReady() ? null : { sent: false, reason: "Telegram non configuré" }) }
}
