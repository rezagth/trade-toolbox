/**
 * Exécution du robot : logique pure (sans courtier ni base), testée à part.
 * Le robot dit quelles positions il tient ; ce module compare avec ce qui est réellement ouvert chez le courtier
 * et en déduit les ordres, sans jamais doubler une position.
 */

/** Correspondance marché du robot → code du marché chez Capital.com (vérifiable dans BOT). */
export const CAPITAL_EPICS: Record<string, string> = {
  XAUUSD: "GOLD", NSXUSD: "US100", SPXUSD: "US500", GBPUSD: "GBPUSD", EURUSD: "EURUSD", UKXGBP: "UK100", JPXJPY: "J225",
  XAGUSD: "SILVER", BCOUSD: "OIL_BRENT", USDJPY: "USDJPY", EURJPY: "EURJPY", GBPJPY: "GBPJPY", CHFJPY: "CHFJPY", EURGBP: "EURGBP",
}

export const RISK_PCT = 0.25 // % du solde risqué par trade sur le compte démo

export type RobotPos = { key: string; market: string; label: string; kind: string; dir: 1 | -1; entryDate: string; entry: number; stop: number }
export type Deal = { key: string; dealId: string; epic: string; dir: 1 | -1; size: number; fill: number | null; stopDist: number; entryModel: number; openedAt: string; kind: string }
export type HeldPos = { dealId: string; epic: string; dir: 1 | -1; size: number; level: number; stopLevel?: number | null }

export type Plan = {
  open: RobotPos[]
  close: { deal: Deal; reason: string }[]
  gone: { deal: Deal; robotStillOpen: boolean }[]
  missed: RobotPos[]
  trail: { deal: Deal; robot: RobotPos }[]
}

export const tradeKey = (t: { market: string; label: string; entryDate: string }) => `${t.market}|${t.label}|${t.entryDate}`

/**
 * - ouvrir : positions du robot entrées à la clôture du soir traité, pas encore ouvertes ;
 * - manquées : positions plus anciennes jamais ouvertes (pas d'entrée en retard à un autre prix) ;
 * - fermer : positions ouvertes chez le courtier que le robot ne tient plus ;
 * - disparues : positions enregistrées mais absentes chez le courtier (stop touché chez lui) ;
 * - stop suiveur : positions de tendance tenues des deux côtés.
 */
export function planExecution(asOf: string, robot: RobotPos[], deals: Deal[], held: HeldPos[], known: Set<string>): Plan {
  const byKey = new Map(deals.map((d) => [d.key, d]))
  const heldIds = new Set(held.map((h) => h.dealId))
  const robotKeys = new Set(robot.map((r) => r.key))
  const plan: Plan = { open: [], close: [], gone: [], missed: [], trail: [] }
  for (const r of robot) {
    const d = byKey.get(r.key)
    if (!d) {
      if (r.entryDate === asOf) plan.open.push(r)
      else if (!known.has(r.key)) plan.missed.push(r)
      continue
    }
    if (!heldIds.has(d.dealId)) continue
    if (r.kind === "trend") plan.trail.push({ deal: d, robot: r })
  }
  for (const d of deals) {
    const stillHeld = heldIds.has(d.dealId)
    if (!stillHeld) plan.gone.push({ deal: d, robotStillOpen: robotKeys.has(d.key) })
    else if (!robotKeys.has(d.key)) plan.close.push({ deal: d, reason: "sortie du robot" })
  }
  return plan
}

/** Distance du stop transposée au prix du CFD (le robot calcule sur les contrats à terme ou le comptant). */
export function cfdStopDistance(entryModel: number, stopModel: number, modelPrice: number, cfdPrice: number) {
  const ratio = modelPrice > 0 && cfdPrice > 0 ? cfdPrice / modelPrice : 1
  return Math.abs(entryModel - stopModel) * ratio
}

/**
 * Taille pour risquer `riskPct` % du solde : perte au stop = taille × distance × valeur d'un point (lotSize, en devise
 * de l'instrument) × change vers la devise du compte. Arrondie vers le bas au pas de la taille minimale.
 */
export function positionSize(o: { balance: number; riskPct: number; stopDist: number; lotSize?: number | null; fx: number; minSize: number }) {
  const lot = o.lotSize && o.lotSize > 0 ? o.lotSize : 1
  const riskAcct = (o.balance * o.riskPct) / 100
  const perUnit = o.stopDist * lot * o.fx
  if (!(perUnit > 0) || !(o.minSize > 0)) return null
  const raw = riskAcct / perUnit
  const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(o.minSize) - 1e-9)))
  const step = Math.pow(10, -decimals)
  const size = Math.floor(raw / step + 1e-9) * step
  if (size < o.minSize) return { size: 0, riskAcct, tooSmall: true, minRisk: o.minSize * perUnit }
  return { size: +size.toFixed(decimals), riskAcct: size * perUnit, tooSmall: false, minRisk: o.minSize * perUnit }
}

/** Écart entre le prix obtenu et le prix du modèle, en R (positif = défavorable). Ratio de prix pour les contrats à terme. */
export function slippageR(dir: 1 | -1, fill: number, entryModel: number, stopDistModel: number, ratio = 1) {
  if (!(stopDistModel > 0)) return null
  return (dir * (fill / ratio - entryModel)) / stopDistModel
}

/**
 * Fenêtre d'exécution : du soir traité + 55 min (réouverture après la pause de 17 h à New York) jusqu'à + 8 h ;
 * pour un vendredi, à la réouverture du dimanche soir (+ 49 h à + 57 h).
 */
export function inWindow(asOfSessionEnd: number, asOf: string, now: number) {
  const friday = new Date(`${asOf}T12:00:00Z`).getUTCDay() === 5
  const from = asOfSessionEnd + (friday ? 49 * 3_600_000 : 55 * 60_000)
  const to = asOfSessionEnd + (friday ? 57 : 8) * 3_600_000
  return { ok: now >= from && now <= to, from, to }
}
