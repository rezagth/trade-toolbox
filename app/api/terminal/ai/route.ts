import Anthropic from "@anthropic-ai/sdk"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { buildContext, SYSTEM_PROMPT } from "@/lib/terminal/copilot"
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
})

const TITLES = { brief: "Briefing", check: "Contrôle de trade", review: "Bilan de séance", ask: "Question" } as const

/** GET : derniers briefs et bilans enregistrés. */
export async function GET() {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const notes = await prisma.aiNote.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 30 })
  return NextResponse.json({ notes, configured: !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) })
}

/** POST : réponse du copilote diffusée en texte au fil de l'eau (Markdown). */
export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
  const { mode, question, trade, history } = parsed.data
  const symbols = [...new Set([...(trade ? [trade.symbol] : []), ...parsed.data.symbols].map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s))]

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
