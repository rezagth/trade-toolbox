/**
 * Chiffres officiels détaillés de la zone euro (Eurostat, BCE) et du Royaume-Uni (ONS) : lecteurs des formats
 * publiés et résumé de chaque série (dernier chiffre, variation, tendance). Fonctions pures.
 */
export type Obs = { date: string; value: number }

/** Eurostat (JSON-stat) d'une seule série : valeurs indexées par la position dans la dimension temps. */
export function parseEurostat(j: { value?: Record<string, number>; dimension?: { time?: { category?: { index?: Record<string, number> } } } }): Obs[] {
  const idx = j.dimension?.time?.category?.index ?? {}
  const v = j.value ?? {}
  return Object.entries(idx).flatMap(([date, i]) => (v[String(i)] == null ? [] : [{ date, value: v[String(i)] }])).sort((a, b) => a.date.localeCompare(b.date))
}

/** Une ligne CSV avec champs entre guillemets. */
function csvLine(line: string): string[] {
  const out: string[] = []
  let cur = "", q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false; else cur += ch }
    else if (ch === '"') q = true
    else if (ch === ",") { out.push(cur); cur = "" }
    else cur += ch
  }
  out.push(cur)
  return out
}

/** CSV de l'API de la BCE (colonnes TIME_PERIOD et OBS_VALUE). */
export function parseEcbCsv(csv: string): Obs[] {
  const lines = csv.split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) return []
  const head = csvLine(lines[0])
  const ti = head.indexOf("TIME_PERIOD"), vi = head.indexOf("OBS_VALUE")
  if (ti < 0 || vi < 0) return []
  return lines.slice(1).map(csvLine).flatMap((c) => { const v = parseFloat(c[vi]); return Number.isFinite(v) ? [{ date: c[ti], value: v }] : [] })
}

const MONTHS: Record<string, string> = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" }
/** CSV de l'ONS : lignes « "2026 OCT","3.6" » (mensuel) ou « "2026 Q3","0.1" » (trimestriel) ; le plus fin disponible. */
export function parseOnsCsv(csv: string): Obs[] {
  const m: Obs[] = [], q: Obs[] = []
  for (const line of csv.split(/\r?\n/)) {
    const c = csvLine(line)
    if (c.length < 2) continue
    const v = parseFloat(c[1])
    if (!Number.isFinite(v)) continue
    let r = /^(\d{4}) ([A-Z]{3})$/.exec(c[0])
    if (r && MONTHS[r[2]]) { m.push({ date: `${r[1]}-${MONTHS[r[2]]}`, value: v }); continue }
    r = /^(\d{4}) Q([1-4])$/.exec(c[0])
    if (r) q.push({ date: `${r[1]}-Q${r[2]}`, value: v })
  }
  return m.length ? m : q
}

export type Indicator = { key: string; label: string; unit: string; last: number | null; date: string | null; prev: number | null; chg3: number | null; spark: number[]; note?: string }

/** Dernier chiffre, précédent, variation sur 3 publications, 24 dernières valeurs. */
export function summarize(key: string, label: string, obs: Obs[], unit = "%", note?: string): Indicator {
  const o = obs.slice(-24)
  const last = o.at(-1) ?? null
  return {
    key, label, unit, note,
    last: last?.value ?? null, date: last?.date ?? null, prev: o.at(-2)?.value ?? null,
    chg3: o.length > 3 && last ? +(last.value - o[o.length - 4].value).toFixed(2) : null,
    spark: o.map((x) => x.value),
  }
}

export type Point = { text: string; tone: 1 | 0 | -1 }

/** Âge en mois d'une période « 2026-10 » ou « 2026-Q3 » (fin de période). */
export function ageMonths(date: string, now = new Date()): number {
  const q = /^(\d{4})-Q([1-4])$/.exec(date)
  const [y, m] = q ? [Number(q[1]), Number(q[2]) * 3] : date.split("-").map(Number)
  return (now.getUTCFullYear() - y) * 12 + (now.getUTCMonth() + 1 - m)
}
const f1 = (v: number) => v.toFixed(1).replace(".", ",")

/** Points clés tirés du détail officiel, du point de vue de la devise (+1 favorable : la banque centrale reste ferme). */
export function officialPoints(ind: Indicator[], now = new Date()): Point[] {
  // Un chiffre de plus de 9 mois ne sert plus à juger la conjoncture
  const g = (k: string) => ind.find((i) => i.key === k && i.last != null && i.date != null && ageMonths(i.date, now) <= 9)
  const pts: Point[] = []
  const core = g("core"), serv = g("serv"), pay = g("pay") ?? g("wages"), une = g("une"), gdp = g("gdp")
  if (core) pts.push(core.last! >= 3 ? { text: `Inflation sous-jacente à ${f1(core.last!)} %, loin de la cible de 2 %${core.chg3 != null ? ` (${core.chg3 >= 0 ? "+" : ""}${f1(core.chg3)} pt sur 3 mois)` : ""} : la banque centrale reste ferme`, tone: 1 }
    : core.last! <= 2.2 ? { text: `Inflation sous-jacente à ${f1(core.last!)} %, proche de la cible : la porte des baisses de taux est ouverte`, tone: -1 }
    : { text: `Inflation sous-jacente à ${f1(core.last!)} %, encore un peu au-dessus de la cible${core.chg3 != null ? ` (${core.chg3 >= 0 ? "+" : ""}${f1(core.chg3)} pt sur 3 mois)` : ""}`, tone: core.chg3 != null && core.chg3 < -0.2 ? -1 : 0 })
  if (serv && serv.last! >= 3.5) pts.push({ text: `Inflation des services à ${f1(serv.last!)} % : la plus tenace, celle que la banque centrale surveille`, tone: 1 })
  if (pay) pts.push(pay.last! >= 4 ? { text: `Salaires en hausse de ${f1(pay.last!)} % sur un an : nourrit l'inflation des services`, tone: 1 } : pay.last! <= 3 ? { text: `Salaires en hausse de ${f1(pay.last!)} % seulement : la pression sur les prix baisse`, tone: -1 } : { text: `Salaires en hausse de ${f1(pay.last!)} % sur un an`, tone: 0 })
  if (une && une.chg3 != null && Math.abs(une.chg3) >= 0.2) pts.push({ text: `Chômage ${une.chg3 > 0 ? "en hausse" : "en baisse"} de ${f1(Math.abs(une.chg3))} pt en 3 mois (${f1(une.last!)} %)`, tone: une.chg3 > 0 ? -1 : 1 })
  if (gdp) pts.push(gdp.last! < 0 ? { text: `PIB en recul de ${f1(-gdp.last!)} % sur le dernier trimestre`, tone: -1 } : gdp.last! >= 0.5 ? { text: `Croissance solide : +${f1(gdp.last!)} % sur le dernier trimestre`, tone: 1 } : { text: `Croissance faible : +${f1(gdp.last!)} % sur le dernier trimestre`, tone: 0 })
  return pts
}
