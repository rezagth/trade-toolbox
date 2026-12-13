import "server-only"
import { getMultiBias } from "./bias"
import { biasRows } from "./fxfund"
import { getFedPath } from "./macro-adv"
import { getGpr } from "./gpr"
import { getRisk } from "./boards"
import { ffCalendar } from "./world"

const s2 = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`

/** Brief du matin en texte brut (Telegram) : sentiment, Fed, biais les plus nets, désaccords, annonces du jour. Sans IA. */
export async function morningBrief(): Promise<string> {
  const [risk, fx, idx, cmd, fed, gpr, cal] = await Promise.all([
    getRisk().catch(() => null), biasRows().catch(() => []), getMultiBias("Indices").catch(() => null), getMultiBias("Matières premières").catch(() => null),
    getFedPath().catch(() => null), getGpr().catch(() => null), ffCalendar().catch(() => [] as Awaited<ReturnType<typeof ffCalendar>>),
  ])
  const date = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" })
  const out: string[] = [`☀️ Brief du ${date}`]
  if (risk) out.push(`\nSentiment : ${risk.regime} (${s2(risk.score)})`)
  const f1 = fed?.steps[0]
  if (f1) out.push(`Fed du ${new Date(`${f1.date}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} : ${f1.dir}${f1.dir !== "statu quo" ? ` (${Math.round(f1.probMove * 100)} %)` : ""}, cumul 6 mois ${fed!.steps.slice(0, 4).at(-1)!.cumBp > 0 ? "+" : ""}${fed!.steps.slice(0, 4).at(-1)!.cumBp} pb`)
  if (gpr) out.push(`Géopolitique : GPR ${Math.round(gpr.ma7 ?? 0)} (7 j), ${Math.round(gpr.percentile3y)}e centile, ${gpr.trend ?? ""}`)
  type Row = { symbol: string; score: number; label: string; conflict?: boolean }
  const rows: Row[] = [
    ...(fx as { pair: string; score: number; label: string }[]).map((r) => ({ symbol: r.pair, score: r.score, label: r.label })),
    ...((idx?.rows ?? []) as Row[]), ...((cmd?.rows ?? []) as Row[]),
  ].filter((r) => Number.isFinite(r.score))
  const strong = [...rows].sort((a, b) => Math.abs(b.score) - Math.abs(a.score)).slice(0, 6)
  if (strong.length) out.push(`\nBiais les plus nets :\n${strong.map((r) => `• ${r.symbol} ${r.label} (${s2(r.score)})`).join("\n")}`)
  const conflicts = rows.filter((r) => r.conflict).map((r) => r.symbol)
  if (conflicts.length) out.push(`\n⚠️ Macro et technique en désaccord : ${conflicts.join(", ")}`)
  const today = cal.filter((e) => e.impact === "high" && e.at > Date.now() && e.at < Date.now() + 24 * 3_600_000)
  out.push(today.length ? `\nAnnonces fortes (24 h, Paris) :\n${today.map((e) => `• ${new Date(e.at).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })} ${e.currency} ${e.event}${e.forecast ? ` (prévu ${e.forecast})` : ""}`).join("\n")}` : "\nAucune annonce forte dans les 24 h.")
  out.push("\nDétails : BIAS, WIRP, GPR, CAL dans le terminal.")
  return out.join("\n")
}
