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

/** Budget de risque initial mémorisé par position. Les anciennes positions sans cette donnée restent explicitement inconnues. */
export function initialRiskExposure(deals: { riskAcct?: number | null }[]) {
  const known = deals.filter((d) => typeof d.riskAcct === "number" && Number.isFinite(d.riskAcct) && d.riskAcct >= 0)
  return { total: known.reduce((sum, d) => sum + d.riskAcct!, 0), positions: deals.length, known: known.length, unknown: deals.length - known.length }
}

/** Récupère le budget des anciennes positions depuis leur événement d'ouverture, quand la fiche ne le stockait pas encore. */
export function backfillInitialRisk<T extends { key: string; size: number; openedAt: string; riskAcct?: number }>(
  deals: T[], events: { kind: string; at: string; market?: string; label?: string; size?: number; riskAcct?: number }[],
): T[] {
  const opens = events.filter((e) => e.kind === "open" && Number.isFinite(e.riskAcct) && e.riskAcct! >= 0)
  return deals.map((d) => {
    if (d.riskAcct != null) return d
    const [market, label] = d.key.split("|")
    const openedAt = Date.parse(d.openedAt)
    if (!Number.isFinite(openedAt)) return d
    const match = opens
      .filter((e) => e.market === market && e.label === label && e.size === d.size && Math.abs(Date.parse(e.at) - openedAt) <= 5 * 60_000)
      .sort((a, b) => Math.abs(Date.parse(a.at) - openedAt) - Math.abs(Date.parse(b.at) - openedAt))[0]
    return match ? { ...d, riskAcct: match.riskAcct } : d
  })
}

export type MonthRow = {
  month: string
  model: { n: number; total: number; exp: number | null; hit: number | null }
  live: { n: number; exp: number | null; gap: number | null }
  slipR: number | null
  fees: { gsl: number; swap: number; total: number }
  cumR: number
  ddR: number
}

/**
 * Rapport mensuel (format comité de risque) : résultats du modèle, résultats réels, écart d'exécution, écart de prix
 * à l'entrée, frais réels, cumul et pire baisse du modèle en R. `feesOf` classe les mouvements du compte (feeBreakdown).
 */
export function monthlyReport<TX extends { date?: string; dateUtc?: string }>(
  model: { exitDate: string | null; r: number }[],
  live: ClosedDeal[],
  opens: { at: string; slipR?: number | null }[],
  tx: TX[],
  feesOf: (t: TX[]) => { gsl: number; swap: number },
): MonthRow[] {
  const months = new Set<string>()
  const mk = (d: string | null | undefined) => (d ? d.slice(0, 7) : null)
  for (const t of model) { const m = mk(t.exitDate); if (m) months.add(m) }
  for (const c of live) months.add(c.closedAt.slice(0, 7))
  for (const o of opens) months.add(o.at.slice(0, 7))
  const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
  let cum = 0, peak = 0, dd = 0
  const sorted = [...model].filter((t) => t.exitDate).sort((a, b) => a.exitDate!.localeCompare(b.exitDate!))
  let i = 0
  return [...months].sort().map((month) => {
    const mt = model.filter((t) => mk(t.exitDate) === month)
    for (; i < sorted.length && mk(sorted[i].exitDate)! <= month; i++) { cum += sorted[i].r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum) }
    const lv = live.filter((c) => c.closedAt.slice(0, 7) === month)
    const lr = lv.filter((c) => c.liveR != null), both = lv.filter((c) => c.liveR != null && c.modelR != null)
    const sl = opens.filter((o) => o.at.slice(0, 7) === month && o.slipR != null).map((o) => o.slipR!)
    const f = feesOf(tx.filter((t) => (t.dateUtc ?? t.date ?? "").slice(0, 7) === month))
    const lg = mean(both.map((c) => c.liveR!)), mg = mean(both.map((c) => c.modelR!))
    return {
      month,
      model: { n: mt.length, total: mt.reduce((s, t) => s + t.r, 0), exp: mean(mt.map((t) => t.r)), hit: mt.length ? mt.filter((t) => t.r > 0).length / mt.length : null },
      live: { n: lv.length, exp: mean(lr.map((c) => c.liveR!)), gap: lg != null && mg != null ? lg - mg : null },
      slipR: mean(sl),
      fees: { gsl: f.gsl, swap: f.swap, total: f.gsl + f.swap },
      cumR: cum,
      ddR: dd,
    }
  })
}
