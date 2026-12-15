/**
 * Moteurs des marchés (fonctions pures) : corrélation glissante sur 20 séances entre les variations quotidiennes
 * d'un marché et celles de ses moteurs (écart de taux, dollar, taux réels, VIX, risque géopolitique…).
 * Les taux et écarts se comparent en variation absolue, les prix en variation relative.
 */
export type Pt = { date: string; value: number }

export function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length)
  if (n < 8) return null
  let sa = 0, sb = 0
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i] }
  const ma = sa / n, mb = sb / n
  let cov = 0, va = 0, vb = 0
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; cov += x * y; va += x * x; vb += y * y }
  return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : null
}

/** Variations quotidiennes alignées sur les dates communes (le moteur prend sa dernière valeur connue ce jour-là ou avant). */
export function alignedChanges(market: Pt[], driver: Pt[], driverIsRate: boolean): { date: string; m: number; d: number }[] {
  const dv = [...driver].sort((x, y) => x.date.localeCompare(y.date))
  const out: { date: string; m: number; d: number }[] = []
  let j = 0, prevM: number | null = null, prevD: number | null = null
  for (const p of [...market].sort((x, y) => x.date.localeCompare(y.date))) {
    while (j + 1 < dv.length && dv[j + 1].date <= p.date) j++
    const d = dv[j] && dv[j].date <= p.date ? dv[j].value : null
    if (d != null && prevM != null && prevD != null && prevM > 0) {
      out.push({ date: p.date, m: Math.log(p.value / prevM), d: driverIsRate ? d - prevD : prevD > 0 ? Math.log(d / prevD) : 0 })
    }
    if (d != null) { prevM = p.value; prevD = d }
  }
  return out
}

export function rollingCorr(ch: { date: string; m: number; d: number }[], win = 20): Pt[] {
  const out: Pt[] = []
  for (let i = win; i <= ch.length; i++) {
    const s = ch.slice(i - win, i)
    // Un moteur qui ne bouge pas (jour férié, série mensuelle) ne donne pas de corrélation
    if (s.filter((x) => x.d !== 0).length < win * 0.6) continue
    const c = pearson(s.map((x) => x.m), s.map((x) => x.d))
    if (c != null) out.push({ date: s.at(-1)!.date, value: c })
  }
  return out
}

/** Lecture d'une corrélation (sens habituel donné : +1 ou −1). */
export function readCorr(c: number | null, usual: 1 | -1): { strength: "fort" | "modéré" | "faible"; usualSign: boolean; text: string } | null {
  if (c == null) return null
  const a = Math.abs(c)
  const strength = a >= 0.5 ? "fort" : a >= 0.25 ? "modéré" : "faible"
  const usualSign = Math.sign(c) === usual
  const text = strength === "faible" ? "ne guide pas le marché en ce moment"
    : usualSign ? (strength === "fort" ? "moteur dominant, dans le sens habituel" : "moteur actif, dans le sens habituel")
    : "lien inversé par rapport à l'habitude : prudence"
  return { strength, usualSign, text }
}

const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)

/** Mouvement de l'indice la séance qui suit chaque publication, comparé à une séance ordinaire. */
export function earningsDayMoves(index: { t: number; o: number; c: number }[], dates: string[], beforeOpen = false) {
  const moves: number[] = []
  for (const d of dates) {
    const t = Date.parse(`${d}T00:00:00Z`) / 1000
    const i = index.findIndex((b) => b.t >= t - 3600)
    // Publication après la clôture : réaction sur la séance suivante ; avant l'ouverture : la séance du jour
    const k = beforeOpen ? i : i + 1
    if (i < 1 || k >= index.length || (beforeOpen && day(index[i].t) !== d)) continue
    moves.push(Math.abs(index[k].c / index[k - 1].c - 1) * 100)
  }
  const all: number[] = []
  for (let i = 1; i < index.length; i++) all.push(Math.abs(index[i].c / index[i - 1].c - 1) * 100)
  const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
  return { n: moves.length, avgMove: avg(moves), normalMove: avg(all.slice(-500)) }
}
