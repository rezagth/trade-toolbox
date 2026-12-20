import "server-only"
import { getExecStatus, K, type ExecEvent } from "./exec"
import { nyClock } from "./exec-stocks-calc"
import type { ClosedDeal } from "./exec-guard"
import { getInvestorSheet } from "./investor"
import { kvGet, kvList, kvPut } from "./kv"
import { sendTelegram } from "./notify"
import { watchAlerts, weeklyText } from "./watch-calc"

/**
 * Surveillance (tâche planifiée, une fois par heure) : passage du soir manqué, passage actions manqué, écart réel/modèle,
 * erreurs d'ordre répétées, positions incohérentes, connexion impossible. Chaque alerte part une seule fois sur Telegram.
 * Point hebdomadaire le lundi matin. Rien n'est modifié : on prévient, l'utilisateur décide.
 */
const SENT = "watch:v1:sent:", WEEK = "watch:v1:week:"

export async function runWatch(): Promise<{ checked: boolean; sent: string[]; reason?: string }> {
  const now = Date.now()
  if (new Date(now).getUTCMinutes() >= 15) return { checked: false, sent: [], reason: "une vérification par heure" }
  const s = await getExecStatus()
  const ny = nyClock(now)
  const stockRun = await kvGet(`exec:stk:v1:run:${ny.date}`)
  const alerts = watchAlerts({
    now, configured: s.config.configured, paused: s.paused, heartbeat: s.heartbeat, brokerError: s.brokerError, issues: s.issues,
    live: { compared: s.live.compared, gap: s.live.gap }, log: s.log,
    stocks: { nyDate: ny.date, nyMinutes: ny.minutes, weekday: !["Sat", "Sun"].includes(ny.weekday), ran: !!stockRun },
  })
  const sent: string[] = []
  for (const a of alerts) {
    if (await kvGet(`${SENT}${a.id}`)) continue
    const r = await sendTelegram(`${a.level === "urgent" ? "⚠️ " : ""}Surveillance du compte démo — ${a.text}`).catch(() => ({ sent: false }))
    await kvPut(`${SENT}${a.id}`, { at: new Date().toISOString(), sent: r.sent, text: a.text })
    sent.push(a.id)
  }
  return { checked: true, sent }
}

/** Point hebdomadaire, le lundi à partir de 7 h UTC, une fois par semaine. */
export async function weeklyReport(): Promise<{ sent: boolean; week?: string; reason?: string }> {
  const now = new Date()
  if (now.getUTCDay() !== 1 || now.getUTCHours() < 7) return { sent: false, reason: "le lundi matin seulement" }
  const to = now.toISOString().slice(0, 10), from = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10)
  const key = `${WEEK}${to}`
  if (await kvGet(key)) return { sent: false, week: to, reason: "déjà envoyé" }
  const [sheet, robot, stocks, log, eqRows, status] = await Promise.all([
    getInvestorSheet(), kvGet<ClosedDeal[]>(K.closed), kvGet<ClosedDeal[]>("exec:stk:v1:closed"), kvGet<ExecEvent[]>(K.log),
    kvList<{ date: string; equity: number }>("inv:v1:eq:"), getExecStatus().catch(() => null),
  ])
  const inWeek = (iso: string) => iso.slice(0, 10) > from && iso.slice(0, 10) <= to
  const eq = eqRows.map((r) => r.data).filter((p) => p.date >= from && p.date <= to).sort((a, b) => a.date.localeCompare(b.date))
  const lights = [...sheet.lights.stage1, ...sheet.lights.stage2].filter((l) => l.state === "rouge").map((l) => `${l.label} : ${l.value}`)
  const bal = status?.broker?.balance ?? null
  const text = weeklyText({
    from, to, equityStart: eq[0]?.equity ?? null, equityEnd: eq.at(-1)?.equity ?? null, currency: sheet.currency,
    robot: (robot ?? []).filter((c) => inWeek(c.closedAt)), stocks: (stocks ?? []).filter((c) => inWeek(c.closedAt)),
    events: (log ?? []).filter((e) => inWeek(e.at)),
    openPositions: status?.broker?.positions.length ?? 0, openRiskPct: bal && status ? (status.openRisk.total / bal) * 100 : null,
    verdict: sheet.lights.verdict.text, redLights: lights,
  })
  const r = await sendTelegram(text)
  await kvPut(key, { at: now.toISOString(), sent: r.sent, text })
  return { sent: r.sent, week: to, reason: r.reason }
}
