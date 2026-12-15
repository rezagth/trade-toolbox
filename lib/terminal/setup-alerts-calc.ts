/**
 * Alertes du setup (fonction pure, partagée par le navigateur et la tâche planifiée) :
 *  1. « CRT H4 dans un FVG, aligné avec le biais : surveille le M15 »  (setup en attente du CISD)
 *  2. « CISD M15 clôturé à X »  (entrée possible)
 *  3. Annonce forte USD, EUR ou GBP dans les 5 à 10 prochaines minutes.
 * Chaque alerte a une clé stable : on ne l'envoie qu'une fois.
 */
import type { Signal } from "./setup-calc"

export type AlertMarket = { symbol: string; label: string; decimals: number; price: number | null; setup: Signal | null }
export type AlertEvent = { at: number; currency: string; event: string; forecast?: string | null }
export type SetupAlert = { key: string; kind: "watch" | "cisd" | "event"; title: string; body: string; at: number }

const fx = (s: string) => s === "EURUSD" || s === "GBPUSD"
const f = (v: number, d: number) => v.toFixed(d)
const distTxt = (s: string, v: number) => (fx(s) ? `${(v * 10_000).toFixed(1)} pips` : `${v.toFixed(2)} pts`)
const hm = (ms: number) => new Date(ms).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })

/** Fenêtre d'alerte avant une annonce : entre 0 et 10 minutes avant (vérification toutes les 5 minutes). */
export const EVENT_LEAD_MS = 10 * 60_000

export function buildAlerts(markets: AlertMarket[], events: AlertEvent[], now = Date.now()): SetupAlert[] {
  const out: SetupAlert[] = []
  for (const m of markets) {
    const s = m.setup
    if (!s) continue
    const side = s.dir === 1 ? "achat" : "vente"
    if (s.state === "attente") {
      out.push({
        key: `watch:${m.symbol}:${s.c2.t}`, kind: "watch", at: s.c2.t * 1000 + 14_400_000,
        title: `${m.label} : CRT H4 dans un FVG, aligné avec le biais`,
        body: `Surveille le M15 (${side}).${s.cisdLevel != null ? ` Niveau CISD ${f(s.cisdLevel, m.decimals)}.` : ""} Annulé si le prix dépasse ${f(s.extreme, m.decimals)}.`,
      })
    } else if (s.state === "entree" && s.entry) {
      const risk = Math.abs(s.entry.price - s.extreme)
      const rOpp = risk > 0 ? ((s.targets.opposite - s.entry.price) * s.dir) / risk : null
      out.push({
        key: `cisd:${m.symbol}:${s.c2.t}`, kind: "cisd", at: s.entry.t * 1000,
        title: `${m.label} : CISD M15 clôturé à ${f(s.entry.price, m.decimals)} (${side})`,
        body: `Stop derrière la mèche ${f(s.extreme, m.decimals)} (${distTxt(m.symbol, risk)}). Objectifs : ${(s.targets.mid - s.entry.price) * s.dir > 0 ? `milieu ${f(s.targets.mid, m.decimals)}, ` : ""}opposé ${f(s.targets.opposite, m.decimals)}${rOpp != null ? ` (${rOpp.toFixed(1)} R)` : ""}, 2R ${distTxt(m.symbol, risk * 2)}.`,
      })
    }
  }
  for (const e of events) {
    if (e.at > now && e.at - now <= EVENT_LEAD_MS) {
      out.push({
        key: `event:${e.at}:${e.currency}:${e.event}`, kind: "event", at: e.at,
        title: `Annonce forte à ${hm(e.at)} : ${e.currency} ${e.event}`,
        body: `Pas de trade de 10 min avant à 5 min après.${e.forecast ? ` Prévision ${e.forecast}.` : ""}`,
      })
    }
  }
  return out
}

/** Texte Telegram de plusieurs alertes. */
export function alertsText(list: SetupAlert[]): string {
  const icon = { watch: "👀", cisd: "✅", event: "⚠️" } as const
  return list.map((a) => `${icon[a.kind]} ${a.title}\n${a.body}`).join("\n\n")
}
