/**
 * Valorisation du S&P 500 à partir de la prime de risque implicite mensuelle d'Aswath Damodaran (NYU).
 * Fonctions pures : lecture des lignes du classeur, rang historique, lecture en clair.
 */
export type ErpRow = { date: string; spx: number; tbond: number; cf12: number | null; growth: number | null; erp: number }

/** Lignes du classeur (en-têtes en première ligne ; dates déjà converties). */
export function parseErpRows(rows: unknown[][]): ErpRow[] {
  const head = (rows[0] ?? []).map((h) => String(h ?? "").trim())
  const col = (name: string) => head.findIndex((h) => h === name)
  const iD = col("Start of month"), iS = col("S&P 500"), iT = col("T.Bond Rate"), iC = col("CF (Trailing 12 month)"), iG = col("Expected growth rate"), iE = col("ERP (T12m)")
  if ([iD, iS, iT, iE].some((i) => i < 0)) return []
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)
  const out: ErpRow[] = []
  for (const r of rows.slice(1)) {
    const d = r[iD]
    // Date à minuit heure locale du serveur : décalée de 12 h pour retomber sur le bon jour quel que soit le fuseau
    const date = d instanceof Date ? new Date(d.getTime() + 12 * 3_600_000).toISOString().slice(0, 10) : null
    const spx = num(r[iS]), tb = num(r[iT]), erp = num(r[iE])
    if (!date || spx == null || tb == null || erp == null) continue
    out.push({ date, spx, tbond: tb * 100, cf12: iC >= 0 ? num(r[iC]) : null, growth: iG >= 0 && num(r[iG]) != null ? num(r[iG])! * 100 : null, erp: erp * 100 })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Part des valeurs passées inférieures à la dernière (0 à 100). */
export function rankOf(values: number[], v: number): number {
  if (!values.length) return 50
  return (values.filter((x) => x < v).length / values.length) * 100
}

export function erpView(rows: ErpRow[], spxNow: number | null) {
  const last = rows.at(-1)
  if (!last) return null
  const ten = rows.filter((r) => r.date >= `${Number(last.date.slice(0, 4)) - 10}${last.date.slice(4)}`)
  const rank10 = rankOf(ten.map((r) => r.erp), last.erp)
  const rankAll = rankOf(rows.map((r) => r.erp), last.erp)
  const cfYield = last.cf12 != null ? (last.cf12 / last.spx) * 100 : null
  // Le rendement des flux baisse quand l'indice monte : estimation de la prime au cours du jour, à flux et taux inchangés
  const erpNow = spxNow != null && last.cf12 != null ? last.erp - ((last.cf12 / last.spx) - (last.cf12 / spxNow)) * 100 : null
  const read = rank10 <= 20
    ? "Prime de risque parmi les plus basses des 10 dernières années : les actions rémunèrent peu le risque par rapport aux obligations d'État. L'indice est cher ; sur ce terrain, une mauvaise nouvelle (taux qui montent, résultats décevants) pèse plus."
    : rank10 >= 80
      ? "Prime de risque parmi les plus hautes des 10 dernières années : les actions sont bon marché par rapport aux obligations. Le terrain est porteur à moyen terme."
      : "Prime de risque dans la moyenne des 10 dernières années : valorisation ni tendue ni bon marché."
  return {
    date: last.date, spx: last.spx, tbond: last.tbond, erp: last.erp, erpNow, cfYield, growth: last.growth, rank10, rankAll, since: rows[0].date, read,
    history: rows.filter((r) => r.date >= `${Number(last.date.slice(0, 4)) - 10}`).map((r) => ({ date: r.date, value: r.erp })),
    tbondHist: rows.filter((r) => r.date >= `${Number(last.date.slice(0, 4)) - 10}`).map((r) => ({ date: r.date, value: r.tbond })),
  }
}
