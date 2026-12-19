/**
 * Plan de risque robot + actions (calculs purs, testés). La grille vient des séries journalières de la recherche
 * (lab/risk_plan.py) : pour chaque couple « risque par trade du robot / des actions », le % gagné par mois, la pire
 * journée, la pire baisse depuis un plus haut et le pire mois, de février 2019 à novembre 2026.
 * Ce sont des années déjà vues par la recherche : le passé ne montre pas le pire, d'où la marge sur les limites.
 */
import data from "./risk-plan.json"
import { RISK_PCT } from "./exec-calc"

export type PlanRow = (typeof data.rows)[number]
/** Limites de la prop firm en % du compte, et part de ces limites que le backtest a le droit d'utiliser (0 à 1). */
export type Limits = { daily: number; total: number; margin: number }

export const PLAN = data
export const R_UNIT = RISK_PCT              // 1 R = le risque actuel d'un trade du robot (1 % du compte depuis le 19/12/2026)
export const TARGET_R = 5

export const rPerMonth = (r: PlanRow) => r.pctMonth / R_UNIT

export function fits(r: PlanRow, l: Limits): boolean {
  return r.worstDay <= l.daily * l.margin && r.maxDD <= l.total * l.margin
}

/** Le réglage qui gagne le plus en restant dans les limites (à gain égal, la plus petite baisse). */
export function bestPlan(l: Limits, rows: PlanRow[] = data.rows): PlanRow | null {
  return rows.filter((r) => fits(r, l)).sort((a, b) => b.pctMonth - a.pctMonth || a.maxDD - b.maxDD)[0] ?? null
}

/** Le réglage qui atteint l'objectif avec la plus petite pire baisse (qu'il tienne ou non dans les limites). */
export function cheapestFor(targetR = TARGET_R, rows: PlanRow[] = data.rows): PlanRow | null {
  return rows.filter((r) => rPerMonth(r) >= targetR).sort((a, b) => a.maxDD - b.maxDD)[0] ?? null
}

export function planRow(robot: number, stocks: number, rows: PlanRow[] = data.rows): PlanRow | null {
  return rows.find((r) => Math.abs(r.robot - robot) < 1e-9 && Math.abs(r.stocks - stocks) < 1e-9) ?? null
}
