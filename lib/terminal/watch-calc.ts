/**
 * Surveillance du compte démo (calculs purs, testés) : quelles anomalies méritent une alerte Telegram, et texte du point
 * hebdomadaire. Rien ici ne passe ni ne change un ordre : on prévient, l'utilisateur décide.
 */
export type WatchAlert = { id: string; level: "urgent" | "attention"; text: string }
export type WatchInput = {
  now: number
  configured: boolean
  paused: boolean
  heartbeat: { state: "ok" | "attente" | "manqué" | "arrêt"; asOf: string | null }
  brokerError: string | null
  issues: { level: "error" | "warn"; epic: string; text: string }[] | null
  live: { compared: number; gap: number | null }
  log: { at: string; kind: string; market?: string; text: string }[]
  stocks: { nyDate: string; nyMinutes: number; weekday: boolean; ran: boolean }
}

export const GAP_ALERT_R = 0.1           // écart réel − modèle par trade qui déclenche une alerte (au moins 20 trades comparés)
export const ERRORS_ALERT = 3            // erreurs d'ordre sur 72 h
export const STOCK_DEADLINE = 16 * 60 + 10 // après 16 h 10 à New York, le passage actions du jour aurait dû avoir lieu

export function watchAlerts(x: WatchInput): WatchAlert[] {
  if (!x.configured) return []
  const day = new Date(x.now).toISOString().slice(0, 10)
  const out: WatchAlert[] = []
  if (x.brokerError) out.push({ id: `broker:${day}`, level: "urgent", text: `connexion à Capital.com impossible : ${x.brokerError}` })
  if (x.heartbeat.state === "manqué") out.push({ id: `missed:${x.heartbeat.asOf}`, level: "urgent", text: `le passage du soir du ${x.heartbeat.asOf} n'a pas eu lieu (fenêtre fermée sans trace). Les signaux de ce soir-là ne seront pas pris : vérifier la tâche planifiée GitHub.` })
  if (x.live.compared >= 20 && x.live.gap != null && Math.abs(x.live.gap) >= GAP_ALERT_R)
    out.push({ id: `gap:${Math.floor(x.live.compared / 10)}`, level: "attention", text: `le réel s'écarte du modèle de ${x.live.gap >= 0 ? "+" : ""}${x.live.gap.toFixed(3).replace(".", ",")} R par trade sur ${x.live.compared} trades (seuil ${GAP_ALERT_R.toString().replace(".", ",")} R) : frais, glissement ou source de prix à examiner.` })
  const recent = x.log.filter((e) => e.kind === "error" && x.now - Date.parse(e.at) <= 72 * 3_600_000)
  if (recent.length >= ERRORS_ALERT)
    out.push({ id: `errors:${day}`, level: "attention", text: `${recent.length} erreurs d'ordre en 72 h, dont : ${recent.slice(0, 3).map((e) => `${e.market ?? "—"} (${e.text})`).join(" ; ")}` })
  const bad = (x.issues ?? []).filter((i) => i.level === "error")
  if (bad.length) out.push({ id: `issues:${day}`, level: "urgent", text: `positions incohérentes chez Capital.com : ${bad.slice(0, 3).map((i) => `${i.epic} (${i.text})`).join(" ; ")}` })
  if (!x.paused && x.stocks.weekday && x.stocks.nyMinutes > STOCK_DEADLINE && !x.stocks.ran)
    out.push({ id: `stkmissed:${x.stocks.nyDate}`, level: "attention", text: `le passage de la stratégie actions du ${x.stocks.nyDate} n'a pas eu lieu (aucune trace entre 15 h 30 et 15 h 58 à New York).` })
  return out
}

export type WeekInput = {
  from: string; to: string
  equityStart: number | null; equityEnd: number | null; currency: string
  robot: { liveR: number | null }[]; stocks: { liveR: number | null }[]
  events: { kind: string; text: string }[]
  openPositions: number; openRiskPct: number | null
  verdict: string; redLights: string[]
}

const sgn = (v: number, d: number) => `${v >= 0 ? "+" : ""}${v.toFixed(d).replace(".", ",")}`

/** Texte du point hebdomadaire envoyé sur Telegram. */
export function weeklyText(w: WeekInput): string {
  const sum = (a: { liveR: number | null }[]) => a.reduce((s, x) => s + (x.liveR ?? 0), 0)
  const eq = w.equityStart != null && w.equityEnd != null && w.equityStart > 0
    ? `${sgn((w.equityEnd / w.equityStart - 1) * 100, 2)} % (${sgn(w.equityEnd - w.equityStart, 2)} ${w.currency})` : "pas encore de relevés sur toute la semaine"
  const count = (k: string, re?: RegExp) => w.events.filter((e) => e.kind === k && (!re || re.test(e.text))).length
  return [
    `Point de la semaine du ${w.from} au ${w.to} — compte démo Capital.com`,
    `Compte : ${eq}.`,
    `Trades fermés : robot ${w.robot.length} (${sgn(sum(w.robot), 2)} R), actions ${w.stocks.length} (${sgn(sum(w.stocks), 2)} R).`,
    `Ordres : ${count("open")} ouverts, ${count("close")} fermés ; non ouverts : ${count("skip", /forex/)} forex (suivi sans argent), ${count("skip", /plafond/)} pour plafond de risque, ${count("skip") - count("skip", /forex/) - count("skip", /plafond/)} autres ; ${count("error")} erreurs.`,
    `En cours : ${w.openPositions} position(s)${w.openRiskPct != null ? `, ${w.openRiskPct.toFixed(1).replace(".", ",")} % du solde à risque` : ""}.`,
    `Plan : ${w.verdict}`,
    w.redLights.length ? `Feux rouges : ${w.redLights.join(" ; ")}.` : "Aucun feu rouge.",
    "Rien n'a été modifié automatiquement.",
  ].join("\n")
}
