import "server-only"
import Anthropic from "@anthropic-ai/sdk"
import { prisma } from "@/lib/prisma"
import { buildContext } from "./copilot"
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

const TELEGRAM_PROMPT = `Tu rédiges le brief du matin d'un trader francophone (forex, or, indices, sur un compte de prop firm), lu sur téléphone dans Telegram.

Tu reçois un bloc de contexte avec les données réelles du terminal et un brief automatique déjà calculé. Fonde-toi uniquement sur ces données ; quand une donnée manque, n'invente rien.

Écris en texte brut (pas de Markdown, pas de tableau), 1 200 caractères au plus, en phrases courtes. Structure : une ligne sur le contexte (sentiment, Fed, géopolitique) ; puis 3 à 5 actifs avec leur biais, la raison principale, un niveau clé et l'invalidation ; puis les annonces à risque du jour avec l'heure de Paris ; puis un rappel personnel tiré du journal s'il y en a un (taille, stop, série de pertes). Signale chaque désaccord entre macro et technique comme une raison de prudence. Tu aides à décider, tu ne donnes pas d'ordre ferme.`

/** Brief du matin rédigé par Claude à partir du contexte complet (marchés et journal du propriétaire du compte) ; repli sur le brief par règles. */
export async function morningBriefAi(): Promise<{ text: string; engine: "claude" | "rules" }> {
  const rules = await morningBrief()
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) return { text: rules, engine: "rules" }
  try {
    // Terminal personnel : le brief suit le premier compte créé et les actifs qu'il a tradés ces 60 derniers jours.
    const user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } })
    if (!user) return { text: rules, engine: "rules" }
    const recent = await prisma.trade.groupBy({ by: ["symbol"], where: { userId: user.id, openTime: { gte: new Date(Date.now() - 60 * 86_400_000) } }, _count: { symbol: true }, orderBy: { _count: { symbol: "desc" } }, take: 6 })
    const symbols = recent.length ? recent.map((r) => r.symbol) : ["EURUSD", "GBPUSD", "XAUUSD", "NAS100"]
    const context = await buildContext(user.id, "brief", symbols)
    const msg = await new Anthropic().beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: TELEGRAM_PROMPT,
      messages: [{ role: "user", content: `<contexte_terminal>\n${context}\n</contexte_terminal>\n\n<brief_automatique>\n${rules}\n</brief_automatique>\n\nRédige le brief du matin.` }],
    })
    if (msg.stop_reason === "refusal") return { text: rules, engine: "rules" }
    const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim()
    return text ? { text: `☀️ ${text}`.slice(0, 4000), engine: "claude" } : { text: rules, engine: "rules" }
  } catch {
    return { text: rules, engine: "rules" }
  }
}
