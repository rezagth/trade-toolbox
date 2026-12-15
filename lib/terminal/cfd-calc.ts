/**
 * Écart entre le prix CFD du courtier et le contrat à terme affiché (Yahoo).
 * L'utilisateur saisit le prix CFD au même moment ; l'écart (base) bouge lentement mais change au roulement
 * des contrats : on le considère valable 20 heures.
 */
export const CFD_VALID_MS = 20 * 3_600_000

export function cfdOffset(cfdPrice: number, futPrice: number): number | null {
  if (!Number.isFinite(cfdPrice) || !Number.isFinite(futPrice) || cfdPrice <= 0 || futPrice <= 0) return null
  // Plus de 3 % d'écart : faute de frappe ou mauvais marché, refusé
  if (Math.abs(cfdPrice / futPrice - 1) > 0.03) return null
  return cfdPrice - futPrice
}

export function activeOffset(e: { off: number; at: number } | undefined, now = Date.now()): number | null {
  return e && now - e.at < CFD_VALID_MS ? e.off : null
}
