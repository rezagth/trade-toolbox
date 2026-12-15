/**
 * Verdict du backtest de la stratégie (dossier backtest-smc, résultats v3, 13/12/2026) :
 * biais Daily → CRT H4 dont la mèche touche un FVG → CISD M15, entrée à la clôture, stop derrière la mèche,
 * sortie forcée après 3 bougies H4. Données minute HistData, janvier 2019 à novembre 2026, spread compris, sans commission.
 * Périodes : contrôle 2019-2022, sélection 2023-2024, validation 2025-2026.
 * Deux cibles : « opposé » (côté opposé du range, la règle du détecteur du terminal) et « milieu » (50 % du range).
 */
export type BtLine = { trades: number; win: number; avgR: number; periods: [number, number, number] }
export type BtVerdict = { opposite: BtLine; mid: BtLine; label: "perdant" | "légèrement perdant" | "autour de zéro"; note: string }

const L = (trades: number, win: number, avgR: number, p: [number, number, number]): BtLine => ({ trades, win, avgR, periods: p })

export const BACKTEST: Record<string, BtVerdict> = {
  US500: { opposite: L(727, 57, -0.029, [-0.04, -0.03, -0.01]), mid: L(427, 72, 0.008, [0.03, -0.05, 0.02]), label: "autour de zéro", note: "Pas d'avantage mesuré ; la cible au milieu du range fait à peine zéro." },
  NAS100: { opposite: L(682, 59, 0.005, [-0.02, 0.02, 0.04]), mid: L(410, 70, 0.029, [0.04, 0.05, -0.02]), label: "autour de zéro", note: "Le moins mauvais des marchés testés, sans avantage net : positif sur 2 périodes sur 3." },
  XAUUSD: { opposite: L(705, 56, -0.044, [-0.11, 0.04, -0.01]), mid: L(446, 69, -0.043, [-0.12, 0.07, -0.02]), label: "légèrement perdant", note: "Perdant sur 2019-2022, instable ensuite." },
  EURUSD: { opposite: L(745, 56, -0.046, [-0.02, -0.14, -0.01]), mid: L(449, 66, -0.033, [-0.04, -0.07, 0.03]), label: "légèrement perdant", note: "Négatif sur la plupart des périodes." },
  GBPUSD: { opposite: L(745, 50, -0.17, [-0.11, -0.27, -0.19]), mid: L(450, 62, -0.118, [-0.08, -0.16, -0.15]), label: "perdant", note: "Perdant sur les 3 périodes et avec les 2 cibles : le marché à éviter ou à trader avec un risque réduit." },
}

export const BT_PERIODS = ["2019-2022", "2023-2024", "2025-2026"] as const

/** Avertissement pour la checklist : seulement quand le backtest est nettement perdant. */
export function backtestWarning(market: string): string | null {
  const b = BACKTEST[market]
  return b?.label === "perdant" ? `Backtest 2019-2026 perdant sur ${market} (${b.opposite.avgR.toFixed(2).replace(".", ",").replace("-", "−")} R par trade, perdant sur les 3 périodes) : risque réduit ou pas de trade` : null
}
