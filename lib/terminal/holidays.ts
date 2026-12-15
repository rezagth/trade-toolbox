/**
 * Jours fériés et séances raccourcies qui touchent les 6 marchés (calendriers officiels publiés :
 * NYSE, Bank of England, BCE / TARGET2). Indices US : CME garde une séance réduite les jours fériés US,
 * mais la liquidité est faible ; forex : pas de fermeture, liquidité réduite quand Londres ou New York est fermé.
 */
export type Holiday = { date: string; place: "US" | "UK" | "EU"; kind: "fermé" | "raccourci"; label: string; closeNy?: string }

export const HOLIDAYS: Holiday[] = [
  // ─── 2026 ───
  { date: "2026-01-01", place: "US", kind: "fermé", label: "Jour de l'an" },
  { date: "2026-01-01", place: "UK", kind: "fermé", label: "Jour de l'an" },
  { date: "2026-01-01", place: "EU", kind: "fermé", label: "Jour de l'an" },
  { date: "2026-01-19", place: "US", kind: "fermé", label: "Martin Luther King Day" },
  { date: "2026-02-16", place: "US", kind: "fermé", label: "Presidents' Day" },
  { date: "2026-04-03", place: "US", kind: "fermé", label: "Vendredi saint" },
  { date: "2026-04-03", place: "UK", kind: "fermé", label: "Vendredi saint" },
  { date: "2026-04-03", place: "EU", kind: "fermé", label: "Vendredi saint" },
  { date: "2026-04-06", place: "UK", kind: "fermé", label: "Lundi de Pâques" },
  { date: "2026-04-06", place: "EU", kind: "fermé", label: "Lundi de Pâques" },
  { date: "2026-05-01", place: "EU", kind: "fermé", label: "Fête du travail" },
  { date: "2026-05-04", place: "UK", kind: "fermé", label: "Early May bank holiday" },
  { date: "2026-05-25", place: "US", kind: "fermé", label: "Memorial Day" },
  { date: "2026-05-25", place: "UK", kind: "fermé", label: "Spring bank holiday" },
  { date: "2026-06-19", place: "US", kind: "fermé", label: "Juneteenth" },
  { date: "2026-07-03", place: "US", kind: "fermé", label: "Independence Day (observé)" },
  { date: "2026-08-31", place: "UK", kind: "fermé", label: "Summer bank holiday" },
  { date: "2026-09-07", place: "US", kind: "fermé", label: "Labor Day" },
  { date: "2026-11-26", place: "US", kind: "fermé", label: "Thanksgiving" },
  { date: "2026-11-27", place: "US", kind: "raccourci", label: "Lendemain de Thanksgiving", closeNy: "13:00" },
  { date: "2026-12-24", place: "US", kind: "raccourci", label: "Veille de Noël", closeNy: "13:00" },
  { date: "2026-12-25", place: "US", kind: "fermé", label: "Noël" },
  { date: "2026-12-25", place: "UK", kind: "fermé", label: "Noël" },
  { date: "2026-12-25", place: "EU", kind: "fermé", label: "Noël" },
  { date: "2026-12-28", place: "UK", kind: "fermé", label: "Boxing Day (reporté)" },
  // ─── 2027 ───
  { date: "2027-01-01", place: "US", kind: "fermé", label: "Jour de l'an" },
  { date: "2027-01-01", place: "UK", kind: "fermé", label: "Jour de l'an" },
  { date: "2027-01-01", place: "EU", kind: "fermé", label: "Jour de l'an" },
  { date: "2027-01-18", place: "US", kind: "fermé", label: "Martin Luther King Day" },
  { date: "2027-02-15", place: "US", kind: "fermé", label: "Presidents' Day" },
  { date: "2027-03-26", place: "US", kind: "fermé", label: "Vendredi saint" },
  { date: "2027-03-26", place: "UK", kind: "fermé", label: "Vendredi saint" },
  { date: "2027-03-26", place: "EU", kind: "fermé", label: "Vendredi saint" },
  { date: "2027-03-29", place: "UK", kind: "fermé", label: "Lundi de Pâques" },
  { date: "2027-03-29", place: "EU", kind: "fermé", label: "Lundi de Pâques" },
  { date: "2027-05-03", place: "UK", kind: "fermé", label: "Early May bank holiday" },
  { date: "2027-05-31", place: "US", kind: "fermé", label: "Memorial Day" },
  { date: "2027-05-31", place: "UK", kind: "fermé", label: "Spring bank holiday" },
  { date: "2027-06-18", place: "US", kind: "fermé", label: "Juneteenth (observé)" },
  { date: "2027-07-05", place: "US", kind: "fermé", label: "Independence Day (observé)" },
  { date: "2027-08-30", place: "UK", kind: "fermé", label: "Summer bank holiday" },
  { date: "2027-09-06", place: "US", kind: "fermé", label: "Labor Day" },
  { date: "2027-11-25", place: "US", kind: "fermé", label: "Thanksgiving" },
  { date: "2027-11-26", place: "US", kind: "raccourci", label: "Lendemain de Thanksgiving", closeNy: "13:00" },
  { date: "2027-12-24", place: "US", kind: "fermé", label: "Noël (observé)" },
  { date: "2027-12-27", place: "UK", kind: "fermé", label: "Noël (reporté)" },
  { date: "2027-12-28", place: "UK", kind: "fermé", label: "Boxing Day (reporté)" },
]

/** Places qui comptent pour chaque marché. */
export const MARKET_PLACES: Record<string, Holiday["place"][]> = {
  US500: ["US"], NAS100: ["US"], US30: ["US"], XAUUSD: ["US", "UK"], EURUSD: ["US", "EU"], GBPUSD: ["US", "UK"],
}

const PLACE_TXT = { US: "Wall Street", UK: "Londres", EU: "zone euro" } as const

export type HolidayNote = { date: string; text: string; markets: string[]; severity: "fermé" | "raccourci" | "faible" }

/**
 * Jours spéciaux entre `from` et `from + days` (dates au format AAAA-MM-JJ), regroupés par jour,
 * avec les marchés concernés. Les 24 et 31 décembre sont signalés comme jours de faible liquidité.
 */
export function upcomingHolidays(from: string, days = 10, markets = Object.keys(MARKET_PLACES)): HolidayNote[] {
  const end = new Date(Date.parse(`${from}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  const byDate = new Map<string, Holiday[]>()
  for (const h of HOLIDAYS) if (h.date >= from && h.date <= end) byDate.set(h.date, [...(byDate.get(h.date) ?? []), h])
  // Fin d'année : liquidité faible même sans fermeture officielle
  for (const y of [from.slice(0, 4), end.slice(0, 4)]) for (const d of [`${y}-12-24`, `${y}-12-31`]) {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    if (d >= from && d <= end && wd > 0 && wd < 6 && !byDate.has(d)) byDate.set(d, [])
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, hs]) => {
    const places = new Set(hs.map((h) => h.place))
    const touched = markets.filter((m) => (MARKET_PLACES[m] ?? []).some((p) => places.has(p)))
    if (!hs.length) return { date, text: "Fin d'année : liquidité faible, mouvements trompeurs", markets, severity: "faible" as const }
    const closed = hs.filter((h) => h.kind === "fermé"), short = hs.filter((h) => h.kind === "raccourci")
    const parts = [
      ...closed.length ? [`${[...new Set(closed.map((h) => PLACE_TXT[h.place]))].join(", ")} fermé${closed.length > 1 ? "s" : ""} (${closed[0].label})`] : [],
      ...short.map((h) => `${PLACE_TXT[h.place]} ferme à ${h.closeNy} New York (${h.label})`),
    ]
    return { date, text: parts.join(" · "), markets: touched, severity: closed.some((h) => h.place === "US") ? "fermé" as const : short.length ? "raccourci" as const : "faible" as const }
  })
}
