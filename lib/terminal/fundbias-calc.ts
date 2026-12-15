/**
 * Biais fondamental résumé pour le poste de séance : moyenne des facteurs macro et de positionnement
 * (la tendance technique est exclue : POST a déjà son biais Daily), et conflit avec le sens du trade.
 */
export type BiasGroup = { group: string; n: number; score: number }
export type BiasFactor = { group: string; label: string; value: string; vote: number }
export type Fund = { score: number; dir: -1 | 0 | 1; label: string; strong: boolean; top: { label: string; value: string; vote: number }[] }

export function fundOf(groups: BiasGroup[], factors: BiasFactor[]): Fund | null {
  const g = groups.filter((x) => x.group !== "technique" && x.n > 0)
  const n = g.reduce((a, b) => a + b.n, 0)
  if (!n) return null
  const score = g.reduce((a, b) => a + b.score * b.n, 0) / n
  const dir = score >= 0.2 ? 1 : score <= -0.2 ? -1 : 0
  const strong = Math.abs(score) >= 0.45
  const label = dir === 0 ? "neutre" : `${dir === 1 ? "haussier" : "baissier"}${strong ? " fort" : ""}`
  const top = factors.filter((f) => f.group !== "technique" && f.vote !== 0).sort((a, b) => Math.abs(b.vote) - Math.abs(a.vote)).slice(0, 3).map((f) => ({ label: f.label, value: f.value, vote: f.vote }))
  return { score, dir, label, strong, top }
}

/** Le trade va-t-il contre le fond ? (fond net dans l'autre sens) */
export const againstFund = (fund: Fund | null | undefined, dir: number | null | undefined) => !!fund && !!dir && fund.dir !== 0 && fund.dir === -dir
