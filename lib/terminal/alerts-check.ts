import "server-only"
import { prisma } from "@/lib/prisma"
import { getBars, mapLimit } from "./market"
import { lastVal, rsi } from "./indicators"
import { sendTelegram } from "./notify"

export const ALERT_KINDS = {
  above: "Cours au-dessus de",
  below: "Cours en dessous de",
  rsi_above: "RSI 14 (jour) au-dessus de",
  rsi_below: "RSI 14 (jour) en dessous de",
  move: "Variation du jour (en valeur absolue, %) supérieure à",
} as const

/**
 * Prix touché depuis la création de l'alerte (ou le dernier contrôle) : plus haut / plus bas des bougies 5 min,
 * pour ne pas rater un niveau touché entre deux contrôles. Fonction pure.
 */
export function touched(kind: string, level: number, bars: { t: number; h: number; l: number }[], sinceSec: number): boolean {
  const win = bars.filter((b) => b.t + 300 > sinceSec)
  if (!win.length) return false
  return kind === "above" ? Math.max(...win.map((b) => b.h)) >= level : Math.min(...win.map((b) => b.l)) <= level
}

export type FiredAlert = { id: string; symbol: string; text: string; at: number }

/**
 * Évalue les alertes actives (d'un utilisateur ou de tous), marque celles déclenchées et, si `telegram`,
 * les envoie sur Telegram. Niveaux de prix : contrôlés sur les bougies 5 min (touche), RSI et variation : sur le Daily.
 */
export async function checkAlerts(userId?: string, opts: { telegram?: boolean } = {}): Promise<FiredAlert[]> {
  const sendTg = opts.telegram ?? true
  const active = await prisma.priceAlert.findMany({ where: { active: true, triggeredAt: null, ...(userId ? { userId } : {}) }, take: 1000 })
  const symbols = [...new Set(active.map((a) => a.symbol))]
  const needIntra = new Set(active.filter((a) => a.kind === "above" || a.kind === "below").map((a) => a.symbol))
  const data = Object.fromEntries(await mapLimit(symbols, 4, async (s) => [s, await getBars(s, "1d")] as const))
  const intra = Object.fromEntries(await mapLimit([...needIntra], 4, async (s) => [s, await getBars(s, "5m")] as const))
  const fired: FiredAlert[] = []
  for (const a of active) {
    const b = data[a.symbol]?.bars ?? []
    if (b.length < 2 || data[a.symbol].source === "demo") continue
    const i5 = intra[a.symbol]?.bars ?? []
    const price = i5.at(-1)?.c ?? b.at(-1)!.c, prev = b.at(-2)!.c
    const value = a.kind.startsWith("rsi") ? lastVal(rsi(b.map((x) => x.c))) : a.kind === "move" ? Math.abs((price / prev - 1) * 100) : price
    if (value == null) continue
    const since = Math.floor(a.createdAt.getTime() / 1000)
    const hit = a.kind === "above" || a.kind === "below"
      ? touched(a.kind, a.value, i5, since) || (a.kind === "above" ? value >= a.value : value <= a.value)
      : a.kind === "rsi_above" || a.kind === "move" ? value >= a.value : value <= a.value
    await prisma.priceAlert.update({ where: { id: a.id }, data: { lastValue: value, ...(hit ? { triggeredAt: new Date() } : {}) } })
    if (hit) {
      const label = ALERT_KINDS[a.kind as keyof typeof ALERT_KINDS] ?? a.kind
      const text = `${a.symbol} : ${label} ${a.value} (dernier ${value.toFixed(a.value < 20 ? 5 : 2)})${a.note ? ` · ${a.note}` : ""}`
      fired.push({ id: a.id, symbol: a.symbol, text, at: Date.now() })
      if (sendTg) await sendTelegram(`🔔 ${text}`)
    }
  }
  return fired
}
