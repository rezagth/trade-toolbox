/**
 * Fiche investisseur (calculs purs, testés) : ratios mesurés sur le compte démo réel (valeur du compte relevée chaque jour et
 * trades réellement fermés), et feux d'étape du plan du 19/12/2026 — démo 3 mois, puis petit compte réel, puis historique
 * présentable. Aucun seuil n'est réglé après coup : ce sont ceux écrits dans le plan.
 */

export type EqPoint = { date: string; equity: number }
export type LightState = "vert" | "orange" | "rouge" | "attente"
export type Light = { id: string; label: string; value: string; target: string; state: LightState }

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN)
const std = (v: number[]) => { const m = mean(v); return v.length > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1)) : NaN }
const fin = (x: number) => (Number.isFinite(x) ? x : null)

/** Ratios du compte à partir des relevés quotidiens de sa valeur (aucun dépôt ni retrait sur le compte démo). */
export function equityStats(points: EqPoint[]) {
  const p = [...points].filter((x) => x.equity > 0).sort((a, b) => a.date.localeCompare(b.date))
  if (p.length < 2) return { from: p[0]?.date ?? null, to: p.at(-1)?.date ?? null, days: 0, total: null, annual: null, vol: null, sharpe: null, sortino: null, maxDD: null, calmar: null, months: [] as { month: string; r: number }[], monthsPositive: null, bestMonth: null, worstMonth: null }
  const rets = p.slice(1).map((x, i) => x.equity / p[i].equity - 1)
  const total = p.at(-1)!.equity / p[0].equity - 1
  const days = (Date.parse(p.at(-1)!.date) - Date.parse(p[0].date)) / 86_400_000
  const annual = days >= 28 ? (1 + total) ** (365 / days) - 1 : null
  const vol = std(rets) * Math.sqrt(252)
  const down = rets.filter((r) => r < 0)
  let peak = p[0].equity, maxDD = 0
  for (const x of p) { peak = Math.max(peak, x.equity); maxDD = Math.max(maxDD, 1 - x.equity / peak) }
  // Mois : dernière valeur du mois contre dernière valeur du mois précédent (ou premier relevé)
  const lastOf = new Map<string, number>()
  for (const x of p) lastOf.set(x.date.slice(0, 7), x.equity)
  const months: { month: string; r: number }[] = []
  let prev = p[0].equity
  for (const [month, eq] of lastOf) { months.push({ month, r: eq / prev - 1 }); prev = eq }
  const sharpe = rets.length >= 20 ? (mean(rets) * 252) / vol : NaN
  const sortino = rets.length >= 20 && down.length > 1 ? (mean(rets) * 252) / (std(down) * Math.sqrt(252)) : NaN
  return {
    from: p[0].date, to: p.at(-1)!.date, days, total, annual, vol: fin(vol), sharpe: fin(sharpe), sortino: fin(sortino), maxDD,
    calmar: annual != null && maxDD > 0 ? annual / maxDD : null, months,
    monthsPositive: months.length ? months.filter((m) => m.r > 0).length / months.length : null,
    bestMonth: months.length ? Math.max(...months.map((m) => m.r)) : null, worstMonth: months.length ? Math.min(...months.map((m) => m.r)) : null,
  }
}

/** Statistiques des trades réellement fermés (R mesurés sur le prix de remplissage et la distance du stop). */
export function tradeStats(closed: { liveR: number | null }[]) {
  const r = closed.map((c) => c.liveR).filter((x): x is number => x != null && Number.isFinite(x))
  const w = r.filter((x) => x > 0), l = r.filter((x) => x <= 0)
  const lossSum = -l.reduce((a, b) => a + b, 0)
  return { n: r.length, hit: r.length ? w.length / r.length : null, exp: r.length ? mean(r) : null, total: r.reduce((a, b) => a + b, 0),
    profitFactor: lossSum > 0 ? w.reduce((a, b) => a + b, 0) / lossSum : null, avgWin: w.length ? mean(w) : null, avgLoss: l.length ? mean(l) : null }
}

/** Corrélation de deux séries de rendements journaliers sur leurs dates communes (au moins `min` jours, sinon null). */
export function correlation(a: { date: string; r: number }[], b: { date: string; r: number }[], min = 60): { corr: number | null; days: number } {
  const mb = new Map(b.map((x) => [x.date, x.r]))
  const pairs = a.filter((x) => mb.has(x.date)).map((x) => [x.r, mb.get(x.date)!] as const)
  if (pairs.length < min) return { corr: null, days: pairs.length }
  const xa = pairs.map((p) => p[0]), xb = pairs.map((p) => p[1]), ma = mean(xa), mbm = mean(xb)
  const cov = pairs.reduce((s, [x, y]) => s + (x - ma) * (y - mbm), 0), va = xa.reduce((s, x) => s + (x - ma) ** 2, 0), vb = xb.reduce((s, y) => s + (y - mbm) ** 2, 0)
  return { corr: va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : null, days: pairs.length }
}

const pc = (v: number | null, d = 1) => (v == null ? "—" : `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d })} %`)
const rr = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toLocaleString("fr-FR", { maximumFractionDigits: 3, minimumFractionDigits: 3 })} R`)
const nb = (v: number | null, d = 2) => (v == null ? "—" : v.toLocaleString("fr-FR", { maximumFractionDigits: d, minimumFractionDigits: d }))

export type StageInput = {
  monthsLive: number | null; trades: number; exp: number | null; gap: number | null; compared: number
  sharpe: number | null; maxDD: number | null; calmar: number | null; monthsPositive: number | null; monthsCount: number; cryptoCorr: number | null
}

/** Feux du plan. Étape 1 : la démo valide-t-elle le robot ? Étape 2 : l'historique atteint-il le niveau d'un investisseur ? */
export function stageLights(x: StageInput) {
  const s1: Light[] = [
    { id: "duree", label: "Durée du test réel", value: x.monthsLive == null ? "pas encore commencé" : `${nb(x.monthsLive, 1)} mois`, target: "au moins 3 mois", state: x.monthsLive != null && x.monthsLive >= 3 ? "vert" : "attente" },
    { id: "trades", label: "Trades réels fermés", value: String(x.trades), target: "au moins 60", state: x.trades >= 60 ? "vert" : "attente" },
    { id: "esperance", label: "Espérance réelle par trade", value: rr(x.exp), target: "au-dessus de +0,03 R",
      state: x.exp == null || x.trades < 30 ? "attente" : x.exp > 0.03 ? "vert" : x.exp < 0 ? "rouge" : "orange" },
    { id: "ecart", label: "Écart réel − modèle par trade", value: rr(x.gap), target: "entre −0,05 et +0,05 R",
      state: x.gap == null || x.compared < 20 ? "attente" : Math.abs(x.gap) < 0.05 ? "vert" : Math.abs(x.gap) < 0.1 ? "orange" : "rouge" },
    { id: "baisse1", label: "Pire baisse du compte", value: pc(x.maxDD), target: "sous 15 % (arrêt automatique à 25 %)",
      state: x.maxDD == null ? "attente" : x.maxDD < 0.15 ? "vert" : x.maxDD < 0.25 ? "orange" : "rouge" },
  ]
  const enough = x.monthsCount >= 3
  const s2: Light[] = [
    { id: "sharpe", label: "Sharpe réel", value: nb(x.sharpe), target: "au-dessus de 1 (minimum 0,7)", state: !enough || x.sharpe == null ? "attente" : x.sharpe > 1 ? "vert" : x.sharpe > 0.7 ? "orange" : "rouge" },
    { id: "baisse2", label: "Pire baisse", value: pc(x.maxDD), target: "sous 15 %", state: x.maxDD == null || !enough ? "attente" : x.maxDD < 0.15 ? "vert" : x.maxDD < 0.2 ? "orange" : "rouge" },
    { id: "calmar", label: "Calmar (rendement annuel ÷ pire baisse)", value: nb(x.calmar), target: "au-dessus de 0,7", state: !enough || x.calmar == null ? "attente" : x.calmar > 0.7 ? "vert" : x.calmar > 0.3 ? "orange" : "rouge" },
    { id: "mois", label: "Mois positifs", value: x.monthsPositive == null ? "—" : `${pc(x.monthsPositive, 0)} (${x.monthsCount} mois)`, target: "au-dessus de 60 %, sur au moins 6 mois",
      state: x.monthsCount < 6 || x.monthsPositive == null ? "attente" : x.monthsPositive > 0.6 ? "vert" : x.monthsPositive >= 0.5 ? "orange" : "rouge" },
    { id: "diversif", label: "Corrélation avec la crypto en tendance (test sans argent)", value: x.cryptoCorr == null ? "—" : nb(x.cryptoCorr), target: "sous 0,3",
      state: x.cryptoCorr == null ? "attente" : x.cryptoCorr < 0.3 ? "vert" : x.cryptoCorr < 0.5 ? "orange" : "rouge" },
  ]
  const verdict = s1.some((l) => l.state === "rouge")
    ? { state: "rouge" as LightState, text: "Un feu rouge : ne pas passer en réel. Regarder le détail avant de continuer (aucune règle n'est changée automatiquement)." }
    : s1.every((l) => l.state === "vert")
      ? { state: "vert" as LightState, text: "Étape 1 validée : la démo confirme le robot. Étape suivante prévue : petit compte réel à 0,5 % par trade." }
      : { state: "attente" as LightState, text: "Étape 1 en cours : continuer la démo sans rien changer jusqu'à ce que tous les feux soient au vert." }
  return { stage1: s1, stage2: s2, verdict }
}

/** Mois écoulés entre deux dates ISO (jours / 30,44). */
export const monthsBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / (30.44 * 86_400_000)
