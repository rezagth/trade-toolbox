/**
 * Contrôles de l'exécution du robot (logique pure, testée à part) : rapprochement modèle / courtier, qualité des prix
 * avant un ordre, résultat réel des trades comparé au modèle, exposition par devise. Aucun de ces contrôles ne change
 * les règles de trading : ils bloquent un ordre sur des données douteuses, réparent un stop manquant, ou préviennent.
 */
import type { Deal, HeldPos } from "./exec-calc"

export type Issue = { level: "error" | "warn"; epic: string; key?: string; text: string; fix?: { dealId: string; stopLevel: number } }

/**
 * Compare ce que le robot a enregistré avec ce qui est réellement ouvert chez Capital.com.
 * `robotKeys` : positions que le modèle tient ; `robotEpics` : marchés du robot (pour repérer une position inconnue).
 */
export function reconcile(deals: Deal[], held: HeldPos[], robotKeys: Set<string>, robotEpics: Set<string>): Issue[] {
  const out: Issue[] = []
  const byId = new Map(held.map((h) => [h.dealId, h]))
  const dealIds = new Set(deals.map((d) => d.dealId))
  for (const d of deals) {
    const h = byId.get(d.dealId)
    if (!h) continue // disparue : traitée par l'exécution (stop touché chez le courtier)
    if (h.dir !== d.dir) out.push({ level: "error", epic: d.epic, key: d.key, text: "sens différent entre le robot et le courtier" })
    if (h.stopLevel == null) {
      const ref = d.fill ?? h.level
      out.push({ level: "error", epic: d.epic, key: d.key, text: "position SANS stop chez le courtier", fix: { dealId: d.dealId, stopLevel: +(ref - d.dir * d.stopDist).toPrecision(6) } })
    }
    if (Math.abs(h.size - d.size) > 1e-9) out.push({ level: "warn", epic: d.epic, key: d.key, text: `taille ${h.size} chez le courtier au lieu de ${d.size}` })
    if (!robotKeys.has(d.key)) out.push({ level: "warn", epic: d.epic, key: d.key, text: "le modèle l'a quittée : fermeture au prochain passage du soir" })
  }
  for (const h of held) {
    if (!dealIds.has(h.dealId) && robotEpics.has(h.epic)) out.push({ level: "warn", epic: h.epic, text: "position ouverte sur un marché du robot mais pas par lui (manuelle ?) : elle n'est pas gérée" })
  }
  return out
}

/** Écart maximal admis entre le prix du modèle (Yahoo) et celui du CFD avant d'envoyer un ordre. Au-delà, une des deux
 *  sources est fausse (mauvais tick, marché mal associé, changement d'échéance) : l'ordre n'est pas passé. */
export const MAX_PRICE_GAP = 0.05

export function priceCheck(modelClose: number | undefined, cfd: number): string | null {
  if (!(modelClose && modelClose > 0) || !(cfd > 0)) return "prix du modèle ou du courtier manquant"
  const gap = cfd / modelClose - 1
  return Math.abs(gap) > MAX_PRICE_GAP ? `écart de ${(gap * 100).toFixed(1)} % entre le prix du modèle et celui de Capital.com (maximum ${MAX_PRICE_GAP * 100} %)` : null
}

/** Résultat réel d'un trade en R : mouvement de prix du CFD rapporté à la distance du stop posée à l'ouverture. */
export function liveR(dir: 1 | -1, fill: number | null, exit: number | null, stopDist: number): number | null {
  if (fill == null || exit == null || !(stopDist > 0)) return null
  return (dir * (exit - fill)) / stopDist
}

export type ClosedDeal = { key: string; epic: string; dir: 1 | -1; size: number; fill: number | null; exit: number | null; stopDist: number; openedAt: string; closedAt: string; reason: string; estimated: boolean; liveR: number | null; modelR: number | null }

/** Écart d'exécution : résultat réel moyen contre résultat du modèle sur les mêmes trades. */
export function liveVsModel(closed: ClosedDeal[]) {
  const both = closed.filter((c) => c.liveR != null && c.modelR != null)
  const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
  const live = mean(both.map((c) => c.liveR!)), model = mean(both.map((c) => c.modelR!))
  return { n: closed.length, compared: both.length, live, model, gap: live != null && model != null ? live - model : null, estimated: closed.filter((c) => c.estimated).length }
}

const NON_FX: Record<string, string> = { XAUUSD: "USD", XAGUSD: "USD", BCOUSD: "USD", NSXUSD: "USD", SPXUSD: "USD", UKXGBP: "GBP", JPXJPY: "JPY" }

/**
 * Exposition nette par devise, en nombre de positions (1 position ≈ 1 R de risque à l'ouverture). Une paire forex compte
 * +1 sur la devise achetée et −1 sur l'autre ; un indice ou un métal compte dans sa devise de cotation.
 */
export function exposureByCurrency(pos: { market: string; dir: 1 | -1 }[]): { ccy: string; net: number; gross: number }[] {
  const m = new Map<string, { net: number; gross: number }>()
  const add = (c: string, v: number) => { const x = m.get(c) ?? { net: 0, gross: 0 }; x.net += v; x.gross += Math.abs(v); m.set(c, x) }
  for (const p of pos) {
    if (NON_FX[p.market]) add(NON_FX[p.market], p.dir)
    else if (/^[A-Z]{6}$/.test(p.market)) { add(p.market.slice(0, 3), p.dir); add(p.market.slice(3), -p.dir) }
  }
  return [...m.entries()].map(([ccy, v]) => ({ ccy, ...v })).sort((a, b) => b.gross - a.gross)
}
