import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { buildContext, loadJournalInput, SYSTEM_PROMPT } from "@/lib/terminal/copilot"
import { briefMarkdown, checkMarkdown, checkTrade, reviewMarkdown, type CalEvent, type TechInput } from "@/lib/terminal/copilot-rules"
import { getRisk, getTech } from "@/lib/terminal/boards"
import { getEconomy } from "@/lib/terminal/macro"
import { mapLimit } from "@/lib/terminal/market"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"
export const maxDuration = 300

const MODEL = "claude-opus-5-5"

const Input = z.object({
  mode: z.enum(["brief", "check", "review", "ask"]),
  symbols: z.array(z.string()).max(10).default([]),
  question: z.string().max(4000).optional(),
  trade: z
    .object({ symbol: z.string(), side: z.enum(["long", "short"]), entry: z.number(), stop: z.number().nullish(), target: z.number().nullish(), size: z.number().nullish(), setup: z.string().max(80).nullish(), reason: z.string().max(2000).nullish(), emotion: z.string().max(30).nullish() })
    .optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20000) })).max(20).default([]),
  accountId: z.string().max(40).nullish(),
})

const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)

async function techInput(symbol: string): Promise<TechInput | null> {
  const t = await getTech(symbol).catch(() => null)
  if (!t) return null
  const pv = t.pivots.daily?.classic
  return { symbol: t.symbol, decimals: t.decimals, demo: t.source === "demo", summary: t.summary, weekly: t.weekly, pivot: pv ? { P: pv.P, R1: pv.R1, S1: pv.S1, R2: pv.R2, S2: pv.S2 } : null }
}

/** Calendrier économique de la semaine, lu via la route existante avec la session de l'utilisateur. */
async function calendar(req: Request): Promise<CalEvent[]> {
  try {
    const r = await fetch(new URL("/api/macro-calendar", req.url), { headers: { cookie: req.headers.get("cookie") ?? "" }, cache: "no-store" })
    if (!r.ok) return []
    return ((await r.json()) as { events?: CalEvent[] }).events ?? []
  } catch {
    return []
  }
}

/** Copilote sans IA : réponses calculées par règles quand aucune clé Anthropic n'est configurée. */
async function ruleBased(req: Request, userId: string, input: z.infer<typeof Input>, symbols: string[]) {
  const { mode, trade } = input
  if (mode === "ask") return "## Questions libres indisponibles\nSans clé Anthropic, le copilote fonctionne par règles : utilise **Briefing**, **Contrôle de trade** ou **Bilan**. Les questions libres demandent la clé ANTHROPIC_API_KEY."
  const journal = await loadJournalInput(userId, input.accountId)
  if (mode === "review") return reviewMarkdown(journal)
  const events = await calendar(req)
  if (mode === "check") {
    if (!trade) return "Indique au moins le symbole, le sens et le prix d'entrée."
    const tech = await techInput(trade.symbol)
    return checkMarkdown(trade, checkTrade(trade, tech, journal, events))
  }
  const [risk, eco, techs] = await Promise.all([getRisk().catch(() => null), getEconomy().catch(() => null), mapLimit(symbols.slice(0, 8), 4, techInput)])
  return briefMarkdown(
    { riskRegime: risk?.regime ?? null, riskScore: risk?.score ?? null, macroRegime: eco?.regime ? { name: eco.regime.name, text: eco.regime.text, favors: eco.regime.favors, avoid: eco.regime.avoid } : null },
    techs.filter((t): t is TechInput => !!t),
    journal,
    events,
  )
}

const TITLES = { brief: "Briefing", check: "Contrôle de trade", review: "Bilan de séance", ask: "Question" } as const

/** GET : derniers briefs et bilans enregistrés. */
export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const notes = await prisma.aiNote.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 30 })
  return NextResponse.json({ notes, configured: hasKey(), engine: hasKey() ? "claude" : "rules" })
}

/** POST : réponse du copilote diffusée en texte au fil de l'eau (Markdown). */
export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
  const { mode, question, trade, history } = parsed.data
  const symbols = [...new Set([...(trade ? [trade.symbol] : []), ...parsed.data.symbols].map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s))]

  if (!hasKey()) {
    const text = await ruleBased(req, userId, parsed.data, symbols)
    if (mode !== "ask") {
      const title = `${TITLES[mode]} (règles)${symbols.length ? ` · ${symbols.slice(0, 4).join(", ")}` : ""}`
      await prisma.aiNote.create({ data: { userId, kind: mode, title, content: text } })
    }
    return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } })
  }

  const context = await buildContext(userId, mode, symbols)
  const ask =
    mode === "brief" ? "Prépare mon briefing avant séance."
    : mode === "review" ? "Fais le bilan de ma dernière séance et de ma semaine."
    : mode === "check" && trade ? `Contrôle ce trade avant que je le prenne : ${trade.side === "long" ? "achat" : "vente"} ${trade.symbol} à ${trade.entry}, stop ${trade.stop ?? "non défini"}, objectif ${trade.target ?? "non défini"}${trade.size ? `, taille ${trade.size}` : ""}${trade.setup ? `, setup ${trade.setup}` : ""}${trade.emotion ? `, je me sens ${trade.emotion}` : ""}.${trade.reason ? ` Ma raison : ${trade.reason}` : ""}`
    : question || "Que dois-je surveiller aujourd'hui ?"

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: "user", content: [{ type: "text", text: `<contexte_terminal>\n${context}\n</contexte_terminal>` }] },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: ask },
  ]

  const client = new Anthropic()
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = ""
      try {
        const stream = client.beta.messages.stream({
          model: MODEL,
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: mode === "check" ? "high" : "medium" },
          system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
          messages,
        })
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text
            controller.enqueue(encoder.encode(event.delta.text))
          }
        }
        const final = await stream.finalMessage()
        if (final.stop_reason === "refusal") {
          const msg = "\n\n_Le modèle a refusé de répondre à cette demande._"
          text += msg
          controller.enqueue(encoder.encode(msg))
        } else if (final.stop_reason === "max_tokens") {
          controller.enqueue(encoder.encode("\n\n_Réponse tronquée (longueur maximale atteinte)._"))
        }
        if (text.trim() && mode !== "ask") {
          const title = `${TITLES[mode]}${symbols.length ? ` · ${symbols.slice(0, 4).join(", ")}` : ""}`
          await prisma.aiNote.create({ data: { userId, kind: mode, title, content: text } })
        }
      } catch (e) {
        const msg =
          e instanceof Anthropic.AuthenticationError ? "Clé Anthropic absente ou invalide : renseigne ANTHROPIC_API_KEY côté serveur."
          : e instanceof Anthropic.RateLimitError ? "Limite de requêtes Anthropic atteinte, réessaie dans un instant."
          : e instanceof Anthropic.APIError ? `Erreur de l'API Anthropic (${e.status ?? "?"}) : ${e.message}`
          : `Copilote indisponible : ${(e as Error).message}`
        controller.enqueue(encoder.encode(`\n\n**${msg}**`))
      } finally {
        controller.close()
      }
    },
  })
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } })
}
