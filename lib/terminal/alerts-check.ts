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

/** Évalue les alertes actives (d'un utilisateur ou de tous), marque celles déclenchées et les envoie sur Telegram. */
export async function checkAlerts(userId?: string): Promise<string[]> {
  const active = await prisma.priceAlert.findMany({ where: { active: true, triggeredAt: null, ...(userId ? { userId } : {}) }, take: 1000 })
  const symbols = [...new Set(active.map((a) => a.symbol))]
  const data = Object.fromEntries(await mapLimit(symbols, 4, async (s) => [s, await getBars(s, "1d")] as const))
  const fired: string[] = []
  for (const a of active) {
    const b = data[a.symbol]?.bars ?? []
    if (b.length < 2 || data[a.symbol].source === "demo") continue
    const price = b.at(-1)!.c, prev = b.at(-2)!.c
    const value = a.kind.startsWith("rsi") ? lastVal(rsi(b.map((x) => x.c))) : a.kind === "move" ? Math.abs((price / prev - 1) * 100) : price
    if (value == null) continue
    const hit = a.kind === "above" || a.kind === "rsi_above" || a.kind === "move" ? value >= a.value : value <= a.value
    await prisma.priceAlert.update({ where: { id: a.id }, data: { lastValue: value, ...(hit ? { triggeredAt: new Date() } : {}) } })
    if (hit) {
      fired.push(a.id)
      const label = ALERT_KINDS[a.kind as keyof typeof ALERT_KINDS] ?? a.kind
      await sendTelegram(`🔔 ${a.symbol} : ${label} ${a.value} (valeur ${value.toFixed(4)})${a.note ? `\n${a.note}` : ""}`)
    }
  }
  return fired
}
