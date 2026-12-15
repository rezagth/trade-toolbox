/**
 * Plan de la semaine (top-down), fonctions pures : structure mensuelle, hebdomadaire et Daily, FVG hebdo et Daily
 * encore ouverts, niveaux de la semaine et du mois précédents, deux scénarios (haussier, baissier) avec leur invalidation,
 * puis le résultat en fin de semaine.
 */
import type { Bar } from "./indicators"
import { findFvgs, type Fvg } from "./ict"
import { structureTrend } from "./setup-calc"

export type Lvl = { label: string; price: number; kind: "niveau" | "fvg" }
export type Zone = { label: string; top: number; bottom: number }
export type Scenario = { zone: Zone; target: Lvl | null; invalidation: number; text: string }
export type WeekPlan = {
  price: number
  trends: { M: number; W: number; D: number }
  main: "haussier" | "baissier" | null
  levels: Lvl[]
  fvgW: Fvg[]
  fvgD: Fvg[]
  bull: Scenario | null
  bear: Scenario | null
}

const dayKey = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
/** Lundi (UTC) de la semaine d'une date AAAA-MM-JJ. */
export function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  const wd = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - wd)
  return d.toISOString().slice(0, 10)
}

/** Regroupe des bougies Daily par clé (semaine ou mois). */
export function groupBy(bars: Bar[], key: (b: Bar) => string): (Bar & { key: string })[] {
  const out: (Bar & { key: string })[] = []
  for (const b of bars) {
    const k = key(b), last = out.at(-1)
    if (last && last.key === k) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.v += b.v }
    else out.push({ ...b, key: k })
  }
  return out
}

const fmtP = (v: number, d: number) => v.toFixed(d)

/**
 * `daily` : bougies Daily jusqu'à maintenant ; `weekStart` : lundi (AAAA-MM-JJ) de la semaine planifiée.
 * Seules les bougies d'avant la semaine planifiée servent (le plan est figé avant l'ouverture).
 */
export function buildPlan(daily: Bar[], weekStart: string, decimals = 2): WeekPlan | null {
  const before = daily.filter((b) => dayKey(b.t) < weekStart)
  if (before.length < 60) return null
  const W = groupBy(before, (b) => mondayOf(dayKey(b.t)))
  const M = groupBy(before, (b) => dayKey(b.t).slice(0, 7))
  const price = before.at(-1)!.c
  const tr = (cs: Bar[]) => structureTrend(cs, 3).at(-1) ?? 0
  const trends = { M: tr(M), W: tr(W), D: tr(before) }
  const main = trends.W === trends.D && trends.W !== 0 ? (trends.W === 1 ? "haussier" : "baissier") : trends.W !== 0 ? (trends.W === 1 ? "haussier" : "baissier") : null
  const pw = W.at(-1)!, pm = M.at(-1)!, pd = before.at(-1)!
  // La dernière semaine et le dernier mois de `before` sont complets (on planifie avant l'ouverture)
  const levels: Lvl[] = [
    { label: "Plus haut semaine préc.", price: pw.h, kind: "niveau" }, { label: "Plus bas semaine préc.", price: pw.l, kind: "niveau" },
    { label: "Plus haut mois", price: pm.h, kind: "niveau" }, { label: "Plus bas mois", price: pm.l, kind: "niveau" },
    { label: "Plus haut veille", price: pd.h, kind: "niveau" }, { label: "Plus bas veille", price: pd.l, kind: "niveau" },
  ]
  const fvgW = findFvgs(W, 6, 0.001)
  const fvgD = findFvgs(before.slice(-160), 6, 0.0005)
  const zones: (Zone & { side: "haussier" | "baissier" })[] = [
    ...fvgW.map((g) => ({ label: `FVG hebdo ${g.side === "haussier" ? "haussier" : "baissier"}`, top: g.top, bottom: g.bottom, side: g.side })),
    ...fvgD.map((g) => ({ label: `FVG Daily ${g.side === "haussier" ? "haussier" : "baissier"}`, top: g.top, bottom: g.bottom, side: g.side })),
  ]
  const asZone = (l: Lvl, pad: number): Zone => ({ label: l.label, top: l.price + pad, bottom: l.price - pad })
  const pad = price * 0.0008
  // Haussier : zone d'achat = FVG haussier ou niveau sous le prix (le plus proche) ; objectif = résistance au-dessus
  const supZ = zones.filter((z) => z.side === "haussier" && z.top <= price * 1.001).sort((a, b) => b.top - a.top)[0]
  const supL = levels.filter((l) => l.price < price).sort((a, b) => b.price - a.price)[0]
  const resZ = zones.filter((z) => z.side === "baissier" && z.bottom >= price * 0.999).sort((a, b) => a.bottom - b.bottom)[0]
  const resL = levels.filter((l) => l.price > price).sort((a, b) => a.price - b.price)[0]
  const bullZone: Zone | null = supZ ?? (supL ? asZone(supL, pad) : null)
  const bearZone: Zone | null = resZ ?? (resL ? asZone(resL, pad) : null)
  const above = levels.filter((l) => l.price > price).sort((a, b) => a.price - b.price)
  const below = levels.filter((l) => l.price < price).sort((a, b) => b.price - a.price)
  // Objectif = liquidité la plus proche de l'autre côté du prix (plus haut / plus bas récent), sinon le FVG opposé
  const bullTarget: Lvl | null = above[0] ?? (resZ ? { label: resZ.label, price: resZ.bottom, kind: "fvg" } : null)
  const bearTarget: Lvl | null = below[0] ?? (supZ ? { label: supZ.label, price: supZ.top, kind: "fvg" } : null)
  const d = decimals
  const bull: Scenario | null = bullZone ? {
    zone: bullZone, target: bullTarget, invalidation: bullZone.bottom,
    text: `Retour dans ${bullZone.label} (${fmtP(bullZone.bottom, d)} – ${fmtP(bullZone.top, d)}), CRT H4 puis CISD M15 à l'achat${bullTarget ? ` ; objectif ${bullTarget.label} ${fmtP(bullTarget.price, d)}` : ""}. Invalidé par une clôture Daily sous ${fmtP(bullZone.bottom, d)}.`,
  } : null
  const bear: Scenario | null = bearZone ? {
    zone: bearZone, target: bearTarget, invalidation: bearZone.top,
    text: `Retour dans ${bearZone.label} (${fmtP(bearZone.bottom, d)} – ${fmtP(bearZone.top, d)}), CRT H4 puis CISD M15 à la vente${bearTarget ? ` ; objectif ${bearTarget.label} ${fmtP(bearTarget.price, d)}` : ""}. Invalidé par une clôture Daily au-dessus de ${fmtP(bearZone.top, d)}.`,
  } : null
  return { price, trends, main, levels, fvgW, fvgD, bull, bear }
}

export type Outcome = "objectif atteint" | "invalidé" | "zone non touchée" | "zone touchée, en cours"
/**
 * Résultat de la semaine : pour chaque scénario, la zone a-t-elle été touchée, puis l'objectif atteint
 * ou l'invalidation (clôture Daily) arrivée d'abord ? Bougies Daily de la semaine planifiée.
 */
export function weekResult(plan: WeekPlan, week: Bar[]) {
  if (!week.length) return null
  const open = plan.price, close = week.at(-1)!.c
  const high = Math.max(...week.map((b) => b.h)), low = Math.min(...week.map((b) => b.l))
  const judge = (s: Scenario | null, dir: 1 | -1): Outcome | null => {
    if (!s) return null
    let touched = false
    for (const b of week) {
      if (!touched && (dir === 1 ? b.l <= s.zone.top : b.h >= s.zone.bottom)) touched = true
      if (!touched) continue
      if (s.target && (dir === 1 ? b.h >= s.target.price : b.l <= s.target.price)) return "objectif atteint"
      if (dir === 1 ? b.c < s.invalidation : b.c > s.invalidation) return "invalidé"
    }
    return touched ? "zone touchée, en cours" : "zone non touchée"
  }
  return { open, close, high, low, changePct: ((close - open) / open) * 100, bull: judge(plan.bull, 1), bear: judge(plan.bear, -1), days: week.length }
}
