import { after, NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { checkAlerts } from "@/lib/terminal/alerts-check"
import { morningBriefAi } from "@/lib/terminal/brief"
import { sendTelegram, telegramReady } from "@/lib/terminal/notify"
import { archiveCalendar } from "@/lib/terminal/macro-adv"
import { snapshotAllBias } from "@/lib/terminal/bias"
import { snapshotBot } from "@/lib/terminal/bot"
import { snapshotStocks } from "@/lib/terminal/stocks-paper"
import { warmBiasRows } from "@/lib/terminal/fxfund"
import { warmSlowViews, warmViews } from "@/lib/terminal/views"
import { runExecution } from "@/lib/terminal/exec"
import { runStocksExecution } from "@/lib/terminal/exec-stocks"
import { monthlyReview, snapshotEquity } from "@/lib/terminal/investor"
import { runWatch, weeklyReport } from "@/lib/terminal/watch"
import { runShadow } from "@/lib/terminal/shadow"
import { CLE_COMPLET, passageComplet } from "@/lib/terminal/cron-calc"
import { prisma } from "@/lib/prisma"
import { kvPut } from "@/lib/terminal/kv"

export const dynamic = "force-dynamic"
export const maxDuration = 300

/** Vérifie « Authorization: Bearer <CRON_SECRET> » (en-tête envoyé par GitHub Actions ou par le cron de Vercel). */
function authorized(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 16) return false
  const got = Buffer.from(req.headers.get("authorization") ?? "")
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

/** Tâches planifiées : ?task=alerts (alertes de cours vers Telegram) ?task=brief (brief du matin vers Telegram) ; ?task=setup est retirée (plus de signaux de setup) et répond sans rien faire. */
export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  const task = new URL(req.url).searchParams.get("task") ?? "alerts"
  if (task === "alerts") {
    const t0 = Date.now()
    // Recalcul de tous les écrans : trois fois par jour au plus (voir cron-calc). Alertes et robot passent à chaque fois.
    // Base en refus (quota) : sans cette sortie, la date du dernier recalcul serait illisible et tout serait recalculé à chaque passage.
    const dernier = await prisma.cacheEntry.findUnique({ where: { key: CLE_COMPLET } }).catch(() => "panne" as const)
    if (dernier === "panne") return NextResponse.json({ ok: false, reason: "Base de données indisponible : passage annulé" }, { status: 503 })
    const complet = passageComplet((dernier?.data as { at?: number } | undefined)?.at, t0)
    if (complet) await kvPut(CLE_COMPLET, { at: t0 }).catch(() => null)
    // Le tableau des biais forex est recalculé d'abord : l'archivage des biais et les fiches s'en servent.
    const fxBias = complet ? await warmBiasRows() : null
    const [fired, , snap, bot, views] = await Promise.all([checkAlerts(), archiveCalendar().catch(() => null), complet ? snapshotAllBias().catch(() => null) : null, snapshotBot().catch(() => null), complet ? warmViews().catch(() => null) : null])
    // Test sans argent n° 2 (IBS sur actions US) : signaux du dernier soir figés une fois par jour
    const stocks = await snapshotStocks().catch((e: Error) => ({ error: e.message }))
    // Exécution du robot sur le compte démo (ne fait rien hors de la fenêtre du soir, ni deux fois le même soir).
    const exec = await runExecution().catch((e: Error) => ({ ran: false, reason: e.message }))
    // Stratégie actions sur le compte démo : un passage par séance, juste avant la clôture de New York (15 h 30 → 15 h 58).
    const execStocks = await runStocksExecution().catch((e: Error) => ({ ran: false, reason: e.message }))
    // Fiche investisseur : relevé quotidien de la valeur du compte, puis bilan mensuel sur Telegram (une fois par mois)
    const equity = await snapshotEquity().catch((e: Error) => ({ recorded: false, reason: e.message }))
    const review = await monthlyReview().catch((e: Error) => ({ sent: false, reason: e.message }))
    // Surveillance (une fois par heure) et point hebdomadaire du lundi matin, sur Telegram
    const watch = await runWatch().catch((e: Error) => ({ checked: false, sent: [], reason: e.message }))
    const weekly = await weeklyReport().catch((e: Error) => ({ sent: false, reason: e.message }))
    // Contrôle de la source de prix : signaux recalculés sur les prix de Capital.com, sans ordre (après l'exécution).
    const shadow = await runShadow().catch((e: Error) => ({ error: e.message }))
    // Écrans lents (obligations, screeners, biais par groupe, fiches devise…) recalculés après la réponse.
    if (complet) after(() => warmSlowViews(Math.max(30_000, 270_000 - (Date.now() - t0))).then(() => undefined, () => undefined))
    return NextResponse.json({ ok: true, complet, fired: fired.length, telegram: telegramReady(), biasRecorded: snap?.recorded ?? null, bot, stocks, views: views && { ...views, fxBias }, exec, execStocks, equity, review, watch, weekly, shadow })
  }
  // Ancienne tâche des alertes de setup (cron-job.org) : retirée avec les signaux ; répond sans erreur pour ne pas alerter le planificateur.
  if (task === "setup") return NextResponse.json({ ok: true, retired: "Les alertes de setup ont été retirées : cette tâche peut être supprimée du planificateur." })
  if (task === "brief") {
    const { text, engine } = await morningBriefAi()
    const r = await sendTelegram(text)
    return NextResponse.json({ ok: r.sent, reason: r.reason ?? null, engine, text })
  }
  return NextResponse.json({ error: "Tâche inconnue" }, { status: 400 })
}
