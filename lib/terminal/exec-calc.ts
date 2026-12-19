/**
 * Exécution du robot : logique pure (sans courtier ni base), testée à part.
 * Le robot dit quelles positions il tient ; ce module compare avec ce qui est réellement ouvert chez le courtier
 * et en déduit les ordres, sans jamais doubler une position.
 */

import { FX_MARKETS } from "./bot-calc"

/**
 * Marchés suivis sans ordre (décision du 19/12/2026, recherche v18) : les 13 règles forex perdaient sur 2010-2018, années
 * jamais vues par leur sélection, et doublaient la pire baisse. Le robot continue de les calculer (test sans argent dans
 * BOT) ; l'exécution n'ouvre plus de position sur ces marchés. Les positions déjà ouvertes vont jusqu'à leur sortie normale.
 */
export const PAPER_ONLY_MARKETS: ReadonlySet<string> = FX_MARKETS
export const isPaperOnly = (market: string) => PAPER_ONLY_MARKETS.has(market)

/**
 * Plafonds de risque du portefeuille (décidés le 20/12/2026) : risque initial total des positions ouvertes (robot + actions)
 * et part sur les actions américaines (Nasdaq, S&P 500, actions US), en % du solde. Sur 2010-2026, robot sans forex à 1 % :
 * 10 % / 7 % coûtent ≈ 4 % du rendement (+1,41 R/mois au lieu de +1,47) et ramènent la pire baisse de 26 à 23 R, le pire mois
 * de −21 à −18 R ; des plafonds plus serrés coûtaient bien plus (les signaux groupés après une chute sont les meilleurs).
 */
export const MAX_OPEN_RISK_PCT = 10
export const MAX_US_RISK_PCT = 7
export const US_EQUITY_MARKETS: ReadonlySet<string> = new Set(["NSXUSD", "SPXUSD"])
export type OpenRisk = { riskPct: number; us: boolean }

/** Le nouveau trade tient-il dans les plafonds ? (risques en % du solde) */
export function riskCheck(open: OpenRisk[], add: OpenRisk, caps = { total: MAX_OPEN_RISK_PCT, us: MAX_US_RISK_PCT }) {
  const total = open.reduce((s, x) => s + x.riskPct, 0), us = open.filter((x) => x.us).reduce((s, x) => s + x.riskPct, 0)
  const eps = 1e-9
  if (total + add.riskPct > caps.total + eps) return { ok: false, total, us, reason: `plafond de risque total atteint (${total.toFixed(2)} % ouverts, maximum ${caps.total} %)` }
  if (add.us && us + add.riskPct > caps.us + eps) return { ok: false, total, us, reason: `plafond actions américaines atteint (${us.toFixed(2)} % ouverts, maximum ${caps.us} %)` }
  return { ok: true, total, us, reason: null as string | null }
}

/** Risque initial d'une position en % du solde (les plus anciennes, sans donnée, comptent au risque actuel du robot). */
export const dealRiskPct = (riskAcct: number | null | undefined, balance: number) => (riskAcct != null && Number.isFinite(riskAcct) && balance > 0 ? (riskAcct / balance) * 100 : RISK_PCT)

/** Correspondance marché du robot → code du marché chez Capital.com (vérifiable dans BOT). */
export const CAPITAL_EPICS: Record<string, string> = {
  XAUUSD: "GOLD", NSXUSD: "US100", SPXUSD: "US500", GBPUSD: "GBPUSD", EURUSD: "EURUSD", UKXGBP: "UK100", JPXJPY: "J225",
  XAGUSD: "SILVER", BCOUSD: "OIL_BRENT", USDJPY: "USDJPY", EURJPY: "EURJPY", GBPJPY: "GBPJPY", CHFJPY: "CHFJPY", EURGBP: "EURGBP",
}

export const RISK_PCT = 1 // % du solde risqué par trade sur le compte démo (0,25 % jusqu'au 19/12/2026, passé à 1 % à la demande de l'utilisateur)

export type RobotPos = { key: string; market: string; label: string; kind: string; dir: 1 | -1; entryDate: string; entry: number; stop: number }
export type Deal = { key: string; dealId: string; epic: string; dir: 1 | -1; size: number; fill: number | null; stopDist: number; entryModel: number; openedAt: string; kind: string; riskAcct?: number }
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
export function positionSize(o: { balance: number; riskPct: number; stopDist: number; lotSize?: number | null; fx: number; minSize: number; step?: number | null }) {
  const lot = o.lotSize && o.lotSize > 0 ? o.lotSize : 1
  const riskAcct = (o.balance * o.riskPct) / 100
  const perUnit = o.stopDist * lot * o.fx
  if (!(perUnit > 0) || !(o.minSize > 0)) return null
  const raw = riskAcct / perUnit
  // Pas de taille : celui du courtier s'il est donné, sinon la taille minimale quand elle vaut 1 ou plus (forex : 100
  // unités), sinon sa dernière décimale (0,01 → pas de 0,01). Toujours arrondi vers le bas : jamais plus que le risque voulu.
  const step = o.step && o.step > 0 ? o.step : o.minSize >= 1 ? o.minSize : Math.pow(10, -Math.max(0, Math.min(6, Math.ceil(-Math.log10(o.minSize) - 1e-9))))
  const decimals = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)))
  const size = Math.floor(raw / step + 1e-9) * step
  if (size < o.minSize) return { size: 0, riskAcct, tooSmall: true, minRisk: o.minSize * perUnit }
  return { size: +size.toFixed(decimals), riskAcct: size * perUnit, tooSmall: false, minRisk: o.minSize * perUnit }
}

type DistRule = { value: number; unit?: string } | undefined

/** Distance d'une règle de Capital.com en points de prix (règle exprimée en points ou en pourcentage du prix). */
export function ruleDistance(rule: DistRule, price: number) {
  if (!rule?.value || !(rule.value > 0)) return 0
  if (rule.unit === "PERCENTAGE") return (rule.value / 100) * price
  return !rule.unit || rule.unit === "POINTS" ? rule.value : 0
}

/** Distance minimale du stop au prix : la règle générale, et celle du stop garanti quand il est utilisé. */
export function minStopDistance(rules: { minStopOrProfitDistance?: DistRule; minGuaranteedStopDistance?: DistRule } | undefined, price: number, guaranteed: boolean) {
  return Math.max(ruleDistance(rules?.minStopOrProfitDistance, price), guaranteed ? ruleDistance(rules?.minGuaranteedStopDistance, price) : 0)
}

/** Stop suiveur : niveau ramené à la distance minimale du prix actuel (sinon Capital.com refuse la modification). */
export function clampStopLevel(dir: 1 | -1, level: number, price: number, minDist: number) {
  return dir === 1 ? Math.min(level, price - minDist) : Math.max(level, price + minDist)
}

/**
 * Rattrapage demandé à la main : positions que le robot tient encore, dont l'ouverture a été refusée par le courtier,
 * et qui ne sont pas déjà ouvertes. Ce n'est PAS le fonctionnement normal (pas d'entrée en retard) : déclenché seulement
 * par l'utilisateur, après la correction d'un refus.
 */
export function retryCandidates(robot: RobotPos[], deals: Deal[], failed: Set<string>) {
  const have = new Set(deals.map((d) => d.key))
  return robot.filter((r) => failed.has(r.key) && !have.has(r.key))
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

/**
 * Regroupe les mouvements du compte par nature : frais de stop garanti, financement de nuit, résultats des trades, autres.
 * Montants dans la devise du compte (négatif = payé). Les libellés de Capital.com ne sont pas documentés : classement par
 * mots-clés, la nature d'origine est gardée pour contrôle.
 */
export function feeBreakdown(tx: { transactionType?: string; note?: string; size?: string | number }[]) {
  const out = { gsl: 0, swap: 0, trades: 0, other: 0, n: tx.length, types: {} as Record<string, number> }
  for (const t of tx) {
    const v = Number(t.size)
    if (!Number.isFinite(v)) continue
    const k = `${t.transactionType ?? ""} ${t.note ?? ""}`.toLowerCase()
    out.types[t.transactionType ?? "?"] = (out.types[t.transactionType ?? "?"] ?? 0) + v
    if (/guarant|gsl/.test(k)) out.gsl += v
    else if (/swap|overnight|rollover|financ/.test(k)) out.swap += v
    else if (/deposit|withdraw|transfer|adjust/.test(k)) out.other += v
    else if (/trade|deal|position/.test(k)) out.trades += v
    else out.other += v
  }
  return out
}

// ─── Arrêt automatique ───────────────────────────────────────────────────────
/** Baisse au-delà de laquelle le robot n'ouvre plus de position : pire baisse du backtest 2019-2026 (25 R, soit 25 % du compte à 1 %). En simulation,
 *  une baisse de 22 R en trois mois n'arrive qu'une fois sur cent si le robot fonctionne comme en backtest. */
export const HALT_R = 25

/** Baisse du compte depuis son plus haut, en R (1 R = RISK_PCT % du plus haut). */
export function drawdownR(peak: number, equity: number, riskPct = RISK_PCT): number {
  if (!(peak > 0) || !(riskPct > 0)) return 0
  return Math.max(0, (peak - equity) / ((peak * riskPct) / 100))
}

/** Seuils de décision du test démo, fixés le 15/12/2026 avant tout résultat (simulation de 20 000 tirages des trades
 *  du backtest corrigé 2019-2026). `stop` : sous ce gain moyen par trade, il y a moins de 5 % de chances que le robot
 *  fonctionne comme en backtest. `go` : au-dessus, moins de 5 % de chances qu'un robot sans avantage fasse aussi bien. */
export const DECISION = [
  { n: 100, stop: -0.064, go: 0.143 },
  { n: 200, stop: -0.02, go: 0.102 },
  { n: 300, stop: 0.0, go: 0.083 },
] as const

export function decisionFor(trades: number, exp: number | null): { n: number; stop: number; go: number; verdict: "attendre" | "arrêter" | "réel possible" | "continuer" } {
  const step = [...DECISION].reverse().find((d) => trades >= d.n)
  if (!step || exp == null) return { ...DECISION[0], verdict: "attendre" }
  return { ...step, verdict: exp < step.stop ? "arrêter" : exp > step.go ? "réel possible" : "continuer" }
}
