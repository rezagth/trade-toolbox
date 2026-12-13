import { NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { checkAlerts } from "@/lib/terminal/alerts-check"
import { morningBrief } from "@/lib/terminal/brief"
import { sendTelegram, telegramReady } from "@/lib/terminal/notify"
import { archiveCalendar } from "@/lib/terminal/macro-adv"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** Vérifie « Authorization: Bearer <CRON_SECRET> » (en-tête envoyé par GitHub Actions ou par le cron de Vercel). */
function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const got = Buffer.from(req.headers.get("authorization") ?? "")
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

/** Tâches planifiées : ?task=alerts (alertes de cours vers Telegram) ou ?task=brief (brief du matin vers Telegram). */
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  const task = new URL(req.url).searchParams.get("task") ?? "alerts"
  if (task === "alerts") {
    const [fired] = await Promise.all([checkAlerts(), archiveCalendar().catch(() => null)])
    return NextResponse.json({ ok: true, fired: fired.length, telegram: telegramReady() })
  }
  if (task === "brief") {
    const text = await morningBrief()
    const r = await sendTelegram(text)
    return NextResponse.json({ ok: r.sent, reason: r.reason ?? null, text })
  }
  return NextResponse.json({ error: "Tâche inconnue" }, { status: 400 })
}
