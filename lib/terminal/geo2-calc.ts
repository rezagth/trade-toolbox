/**
 * Géopolitique avancée : risque par pays (indices GPR de Caldara et Iacoviello) et points de passage stratégiques.
 * Fonctions pures, testées sans réseau.
 */

export type MonthVal = { month: string; value: number }

/** Date d'une cellule Excel (numéro de série, date JS ou texte) au format AAAA-MM. */
export function excelMonth(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 7)
  if (typeof v === "number" && Number.isFinite(v)) {
    // Série Excel : jours depuis le 30/12/1899
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86_400_000)
    return d.getUTCFullYear() > 1900 ? d.toISOString().slice(0, 7) : null
  }
  if (typeof v === "string") {
    const m = /^(\d{4})[-/](\d{1,2})/.exec(v.trim())
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}`
    const t = Date.parse(v)
    if (Number.isFinite(t)) return new Date(t).toISOString().slice(0, 7)
  }
  return null
}

/** Colonnes GPRC_XXX du fichier mensuel : une série par pays (code ISO à 3 lettres). */
export function parseCountryGpr(rows: Record<string, unknown>[]): Record<string, MonthVal[]> {
  const out: Record<string, MonthVal[]> = {}
  for (const r of rows) {
    const dateKey = Object.keys(r).find((k) => /^(month|date)$/i.test(k.trim()))
    const month = dateKey ? excelMonth(r[dateKey]) : null
    if (!month) continue
    for (const [k, v] of Object.entries(r)) {
      const m = /^GPRC_([A-Z]{3})$/.exec(k.trim())
      if (!m) continue
      const n = typeof v === "number" ? v : Number(v)
      if (!Number.isFinite(n)) continue
      ;(out[m[1]] ??= []).push({ month, value: n })
    }
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.month.localeCompare(b.month))
  return out
}

/** Niveau, écart à la normale (sur 3 ans), variation sur 3 mois et rang historique d'une série pays. */
export function countryStats(s: MonthVal[]) {
  if (!s.length) return null
  const last = s.at(-1)!
  const win = s.slice(-37, -1).map((x) => x.value)
  const mean = win.length ? win.reduce((a, b) => a + b, 0) / win.length : null
  const sd = win.length > 2 && mean != null ? Math.sqrt(win.reduce((a, b) => a + (b - mean) ** 2, 0) / (win.length - 1)) : null
  const z = mean != null && sd ? (last.value - mean) / sd : null
  const prev3 = s.length > 3 ? s.at(-4)!.value : null
  const hist = s.filter((x) => x.month >= "2000-01").map((x) => x.value)
  const pct = hist.length ? (hist.filter((v) => v <= last.value).length / hist.length) * 100 : null
  const avg12 = s.slice(-12).reduce((a, b) => a + b.value, 0) / Math.min(12, s.length)
  return { month: last.month, value: last.value, avg12, z, chg3m: prev3 != null ? last.value - prev3 : null, pct, spark: s.slice(-36).map((x) => x.value) }
}

export type CountryMeta = { iso: string; name: string; flag: string; region: string; assets: { symbol: string; why: string }[] }

/** Pays couverts par les indices GPR pays, avec les actifs qui y sont le plus exposés (ETF pays, devise, indice). */
export const GPR_COUNTRIES: CountryMeta[] = [
  { iso: "USA", name: "États-Unis", flag: "🇺🇸", region: "Amériques", assets: [{ symbol: "SPX", why: "indice" }, { symbol: "DXY", why: "dollar" }] },
  { iso: "CAN", name: "Canada", flag: "🇨🇦", region: "Amériques", assets: [{ symbol: "USDCAD", why: "devise" }, { symbol: "EWC", why: "ETF pays" }] },
  { iso: "MEX", name: "Mexique", flag: "🇲🇽", region: "Amériques", assets: [{ symbol: "EWW", why: "ETF pays" }] },
  { iso: "BRA", name: "Brésil", flag: "🇧🇷", region: "Amériques", assets: [{ symbol: "EWZ", why: "ETF pays" }] },
  { iso: "ARG", name: "Argentine", flag: "🇦🇷", region: "Amériques", assets: [{ symbol: "ARGT", why: "ETF pays" }] },
  { iso: "CHL", name: "Chili", flag: "🇨🇱", region: "Amériques", assets: [{ symbol: "ECH", why: "ETF pays" }, { symbol: "COPPER", why: "cuivre" }] },
  { iso: "COL", name: "Colombie", flag: "🇨🇴", region: "Amériques", assets: [{ symbol: "GXG", why: "ETF pays" }] },
  { iso: "PER", name: "Pérou", flag: "🇵🇪", region: "Amériques", assets: [{ symbol: "EPU", why: "ETF pays" }, { symbol: "COPPER", why: "cuivre" }] },
  { iso: "VEN", name: "Venezuela", flag: "🇻🇪", region: "Amériques", assets: [{ symbol: "USOIL", why: "pétrole" }] },
  { iso: "GBR", name: "Royaume-Uni", flag: "🇬🇧", region: "Europe", assets: [{ symbol: "GBPUSD", why: "devise" }, { symbol: "UK100", why: "indice" }] },
  { iso: "DEU", name: "Allemagne", flag: "🇩🇪", region: "Europe", assets: [{ symbol: "GER40", why: "indice" }, { symbol: "EURUSD", why: "euro" }] },
  { iso: "FRA", name: "France", flag: "🇫🇷", region: "Europe", assets: [{ symbol: "FRA40", why: "indice" }, { symbol: "EURUSD", why: "euro" }] },
  { iso: "ITA", name: "Italie", flag: "🇮🇹", region: "Europe", assets: [{ symbol: "EWI", why: "ETF pays" }, { symbol: "EURUSD", why: "euro" }] },
  { iso: "ESP", name: "Espagne", flag: "🇪🇸", region: "Europe", assets: [{ symbol: "EWP", why: "ETF pays" }] },
  { iso: "PRT", name: "Portugal", flag: "🇵🇹", region: "Europe", assets: [{ symbol: "EURUSD", why: "euro" }] },
  { iso: "NLD", name: "Pays-Bas", flag: "🇳🇱", region: "Europe", assets: [{ symbol: "EWN", why: "ETF pays" }] },
  { iso: "BEL", name: "Belgique", flag: "🇧🇪", region: "Europe", assets: [{ symbol: "EWK", why: "ETF pays" }] },
  { iso: "CHE", name: "Suisse", flag: "🇨🇭", region: "Europe", assets: [{ symbol: "USDCHF", why: "franc" }, { symbol: "CH20", why: "indice" }] },
  { iso: "SWE", name: "Suède", flag: "🇸🇪", region: "Europe", assets: [{ symbol: "EURSEK", why: "couronne" }] },
  { iso: "NOR", name: "Norvège", flag: "🇳🇴", region: "Europe", assets: [{ symbol: "EURNOK", why: "couronne" }, { symbol: "UKOIL", why: "pétrole" }] },
  { iso: "DNK", name: "Danemark", flag: "🇩🇰", region: "Europe", assets: [{ symbol: "EDEN", why: "ETF pays" }] },
  { iso: "FIN", name: "Finlande", flag: "🇫🇮", region: "Europe", assets: [{ symbol: "EFNL", why: "ETF pays" }] },
  { iso: "POL", name: "Pologne", flag: "🇵🇱", region: "Europe", assets: [{ symbol: "EPOL", why: "ETF pays" }] },
  { iso: "HUN", name: "Hongrie", flag: "🇭🇺", region: "Europe", assets: [{ symbol: "EURUSD", why: "Europe centrale" }] },
  { iso: "UKR", name: "Ukraine", flag: "🇺🇦", region: "Europe", assets: [{ symbol: "WHEAT", why: "blé" }, { symbol: "NATGAS", why: "gaz" }] },
  { iso: "RUS", name: "Russie", flag: "🇷🇺", region: "Europe", assets: [{ symbol: "NATGAS", why: "gaz" }, { symbol: "UKOIL", why: "pétrole" }, { symbol: "WHEAT", why: "blé" }] },
  { iso: "TUR", name: "Turquie", flag: "🇹🇷", region: "Moyen-Orient", assets: [{ symbol: "TUR", why: "ETF pays" }] },
  { iso: "ISR", name: "Israël", flag: "🇮🇱", region: "Moyen-Orient", assets: [{ symbol: "EIS", why: "ETF pays" }, { symbol: "XAUUSD", why: "refuge" }] },
  { iso: "SAU", name: "Arabie saoudite", flag: "🇸🇦", region: "Moyen-Orient", assets: [{ symbol: "KSA", why: "ETF pays" }, { symbol: "UKOIL", why: "pétrole" }] },
  { iso: "EGY", name: "Égypte", flag: "🇪🇬", region: "Moyen-Orient", assets: [{ symbol: "UKOIL", why: "canal de Suez" }] },
  { iso: "TUN", name: "Tunisie", flag: "🇹🇳", region: "Afrique", assets: [] },
  { iso: "ZAF", name: "Afrique du Sud", flag: "🇿🇦", region: "Afrique", assets: [{ symbol: "EZA", why: "ETF pays" }, { symbol: "PLATINUM", why: "platine" }] },
  { iso: "CHN", name: "Chine", flag: "🇨🇳", region: "Asie", assets: [{ symbol: "FXI", why: "ETF pays" }, { symbol: "AUDUSD", why: "lien commercial" }, { symbol: "COPPER", why: "demande industrielle" }] },
  { iso: "HKG", name: "Hong Kong", flag: "🇭🇰", region: "Asie", assets: [{ symbol: "HK50", why: "indice" }] },
  { iso: "TWN", name: "Taïwan", flag: "🇹🇼", region: "Asie", assets: [{ symbol: "EWT", why: "ETF pays" }, { symbol: "TSM", why: "semi-conducteurs" }, { symbol: "NAS100", why: "chaîne des puces" }] },
  { iso: "JPN", name: "Japon", flag: "🇯🇵", region: "Asie", assets: [{ symbol: "USDJPY", why: "yen" }, { symbol: "JP225", why: "indice" }] },
  { iso: "KOR", name: "Corée du Sud", flag: "🇰🇷", region: "Asie", assets: [{ symbol: "EWY", why: "ETF pays" }] },
  { iso: "IND", name: "Inde", flag: "🇮🇳", region: "Asie", assets: [{ symbol: "INDA", why: "ETF pays" }] },
  { iso: "IDN", name: "Indonésie", flag: "🇮🇩", region: "Asie", assets: [{ symbol: "EIDO", why: "ETF pays" }] },
  { iso: "MYS", name: "Malaisie", flag: "🇲🇾", region: "Asie", assets: [{ symbol: "EWM", why: "ETF pays" }] },
  { iso: "PHL", name: "Philippines", flag: "🇵🇭", region: "Asie", assets: [{ symbol: "EPHE", why: "ETF pays" }] },
  { iso: "THA", name: "Thaïlande", flag: "🇹🇭", region: "Asie", assets: [{ symbol: "THD", why: "ETF pays" }] },
  { iso: "VNM", name: "Viêt Nam", flag: "🇻🇳", region: "Asie", assets: [{ symbol: "VNM", why: "ETF pays" }] },
  { iso: "AUS", name: "Australie", flag: "🇦🇺", region: "Asie", assets: [{ symbol: "AUDUSD", why: "devise" }, { symbol: "AUS200", why: "indice" }] },
]

export type Chokepoint = {
  id: string; name: string; region: string
  /** Ordre de grandeur des flux (EIA et sources publiques, 2023-2024). */
  flows: string
  risk: string
  query: string
  assets: { symbol: string; why: string }[]
}

/** Points de passage dont un blocage déplace les prix de l'énergie, des matières premières ou du fret. */
export const CHOKEPOINTS: Chokepoint[] = [
  { id: "hormuz", name: "Détroit d'Ormuz", region: "Golfe persique", flows: "≈ 20 millions de barils par jour, soit environ un cinquième du pétrole consommé dans le monde, et environ un cinquième du GNL échangé (Qatar)", risk: "Iran, menaces de fermeture, saisies de pétroliers", query: '"Strait of Hormuz" OR "Hormuz"', assets: [{ symbol: "UKOIL", why: "Brent" }, { symbol: "NATGAS", why: "GNL du Qatar" }, { symbol: "XAUUSD", why: "refuge" }, { symbol: "FRO", why: "pétroliers" }] },
  { id: "babelmandeb", name: "Bab el-Mandeb et mer Rouge", region: "Yémen, Corne de l'Afrique", flows: "≈ 8 à 9 millions de barils par jour avant les attaques de 2024, environ deux fois moins ensuite (détours par le cap de Bonne-Espérance)", risk: "Attaques houthies contre les navires", query: '"Red Sea" shipping OR Houthi OR "Bab el-Mandeb"', assets: [{ symbol: "UKOIL", why: "Brent" }, { symbol: "ZIM", why: "fret conteneurs" }, { symbol: "FRO", why: "pétroliers" }] },
  { id: "suez", name: "Canal de Suez", region: "Égypte", flows: "≈ 12 à 15 % du commerce mondial avant 2024 ; trafic fortement réduit par la crise de la mer Rouge", risk: "Blocages, insécurité en mer Rouge", query: '"Suez Canal"', assets: [{ symbol: "UKOIL", why: "Brent" }, { symbol: "ZIM", why: "fret conteneurs" }, { symbol: "NATGAS", why: "GNL vers l'Europe" }] },
  { id: "malacca", name: "Détroit de Malacca", region: "Malaisie, Singapour, Indonésie", flows: "≈ 23 millions de barils par jour, premier passage pétrolier du monde, vers la Chine, le Japon et la Corée", risk: "Tensions en mer de Chine, piraterie", query: '"Strait of Malacca" OR "Malacca Strait"', assets: [{ symbol: "UKOIL", why: "Brent" }, { symbol: "AUDUSD", why: "commerce asiatique" }] },
  { id: "taiwan", name: "Détroit de Taïwan", region: "Chine, Taïwan", flows: "Une grande part de la flotte mondiale de porte-conteneurs y passe ; Taïwan fabrique l'essentiel des puces les plus avancées", risk: "Manœuvres militaires chinoises, blocus", query: '"Taiwan Strait"', assets: [{ symbol: "TSM", why: "semi-conducteurs" }, { symbol: "NAS100", why: "chaîne des puces" }, { symbol: "USDJPY", why: "yen refuge" }] },
  { id: "bosphorus", name: "Bosphore et Dardanelles", region: "Turquie", flows: "≈ 3 à 4 millions de barils par jour (brut russe et kazakh), céréales de la mer Noire", risk: "Guerre en Ukraine, sanctions", query: 'Bosphorus OR "Black Sea" shipping OR "Turkish Straits"', assets: [{ symbol: "WHEAT", why: "blé de la mer Noire" }, { symbol: "CORN", why: "maïs" }, { symbol: "UKOIL", why: "Brent" }] },
  { id: "panama", name: "Canal de Panama", region: "Panama", flows: "≈ 5 % du commerce maritime mondial ; GNL et céréales américains vers l'Asie", risk: "Sécheresse (niveau du lac Gatún), restrictions de passage", query: '"Panama Canal"', assets: [{ symbol: "NATGAS", why: "GNL américain" }, { symbol: "SOYBEAN", why: "soja vers l'Asie" }, { symbol: "CORN", why: "maïs" }] },
  { id: "danish", name: "Détroits danois", region: "Baltique", flows: "≈ 5 millions de barils par jour, surtout du brut russe vers l'ouest", risk: "Flotte fantôme russe, sabotages de câbles et de gazoducs", query: '"Baltic Sea" shipping OR "shadow fleet" OR "Danish straits"', assets: [{ symbol: "UKOIL", why: "Brent" }, { symbol: "NATGAS", why: "gaz européen" }] },
  { id: "cape", name: "Cap de Bonne-Espérance", region: "Afrique du Sud", flows: "Route de détour quand la mer Rouge est fermée : 10 à 14 jours de plus vers l'Europe", risk: "Hausse du coût du fret et des délais", query: '"Cape of Good Hope" shipping OR rerouting', assets: [{ symbol: "ZIM", why: "fret conteneurs" }, { symbol: "BDRY", why: "fret vrac sec" }] },
]

/**
 * Intensité de la presse sur un sujet à partir d'une liste d'articles datés (Google Actualités) :
 * articles des dernières 24 h rapportés à la moyenne quotidienne de la semaine.
 * Si la liste est pleine et récente, l'intensité est « saturée » (le flux plafonne à 100 articles).
 */
export function newsHeat(dates: (string | null)[], now = Date.now(), cap = 100) {
  const t = dates.map((d) => (d ? Date.parse(d) : NaN)).filter(Number.isFinite)
  const n1 = t.filter((x) => now - x < 86_400_000).length
  const n7 = t.filter((x) => now - x < 7 * 86_400_000).length
  const oldest = t.length ? Math.min(...t) : null
  // Flux plein (100 titres) : la semaine n'est pas couverte en entier ; le rythme normal se mesure sur la durée réellement couverte.
  const saturated = t.length >= cap * 0.95 && oldest != null && now - oldest < 7 * 86_400_000
  const days = saturated && oldest != null ? Math.max(1, (now - oldest) / 86_400_000) : 7
  const base = saturated ? t.length / days : n7 / 7
  const ratio = base ? n1 / base : null
  const level = ratio == null ? "Calme" : ratio >= 2 ? "En forte hausse" : ratio >= 1.3 ? "En hausse" : !saturated && n7 < 5 ? "Calme" : "Normale"
  return { n1, n7, ratio, saturated, level }
}
