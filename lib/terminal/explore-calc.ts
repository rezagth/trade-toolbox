/** Explorateur de données : catalogue et transformations (fichier partagé client et serveur, sans dépendance). */
export type Pt = { date: string; value: number }
export type Transform = "niveau" | "an" | "base100" | "z"
export const TRANSFORMS: [Transform, string][] = [["niveau", "Niveau"], ["an", "Variation sur 1 an"], ["base100", "Base 100"], ["z", "Écart à la moyenne"]]

/** Séries de référence : f = FRED, p = cours d'un actif. N'importe quel code FRED ou symbole peut aussi être saisi. */
export const CATALOG: { id: string; label: string; group: string; unit: string }[] = [
  { id: "f:CPIAUCSL", label: "Prix à la consommation US (indice)", group: "Inflation", unit: "indice" },
  { id: "f:CPILFESL", label: "Prix sous-jacents US, hors énergie et alimentation (indice)", group: "Inflation", unit: "indice" },
  { id: "f:PCEPILFE", label: "PCE sous-jacent US (indice suivi par la Fed)", group: "Inflation", unit: "indice" },
  { id: "f:T5YIE", label: "Inflation attendue à 5 ans", group: "Inflation", unit: "%" },
  { id: "f:T5YIFR", label: "Inflation attendue dans 5 ans, pour 5 ans", group: "Inflation", unit: "%" },
  { id: "f:MICH", label: "Inflation attendue par les ménages (Michigan)", group: "Inflation", unit: "%" },
  { id: "f:UNRATE", label: "Chômage US", group: "Emploi", unit: "%" },
  { id: "f:PAYEMS", label: "Emplois non agricoles US (NFP)", group: "Emploi", unit: "milliers" },
  { id: "f:ICSA", label: "Inscriptions hebdomadaires au chômage", group: "Emploi", unit: "personnes" },
  { id: "f:JTSJOL", label: "Offres d'emploi (JOLTS)", group: "Emploi", unit: "milliers" },
  { id: "f:CES0500000003", label: "Salaire horaire moyen US", group: "Emploi", unit: "$" },
  { id: "f:GDPC1", label: "PIB réel US", group: "Croissance", unit: "Md $" },
  { id: "f:INDPRO", label: "Production industrielle US", group: "Croissance", unit: "indice" },
  { id: "f:RSAFS", label: "Ventes au détail US", group: "Croissance", unit: "M $" },
  { id: "f:UMCSENT", label: "Confiance des ménages (Michigan)", group: "Croissance", unit: "indice" },
  { id: "f:HOUST", label: "Mises en chantier US", group: "Croissance", unit: "milliers" },
  { id: "f:DGS2", label: "Taux US 2 ans", group: "Taux", unit: "%" },
  { id: "f:DGS10", label: "Taux US 10 ans", group: "Taux", unit: "%" },
  { id: "f:DFII10", label: "Taux réel US 10 ans", group: "Taux", unit: "%" },
  { id: "f:T10Y2Y", label: "Pente 2-10 ans US", group: "Taux", unit: "%" },
  { id: "f:T10Y3M", label: "Pente 3 mois-10 ans US", group: "Taux", unit: "%" },
  { id: "f:FEDFUNDS", label: "Taux de la Fed", group: "Taux", unit: "%" },
  { id: "f:MORTGAGE30US", label: "Crédit immobilier US 30 ans", group: "Taux", unit: "%" },
  { id: "f:BAMLH0A0HYM2", label: "Écart de crédit high yield", group: "Crédit et liquidité", unit: "%" },
  { id: "f:BAMLC0A0CM", label: "Écart de crédit investment grade", group: "Crédit et liquidité", unit: "%" },
  { id: "f:WALCL", label: "Bilan de la Fed", group: "Crédit et liquidité", unit: "M $" },
  { id: "f:M2SL", label: "Masse monétaire M2 US", group: "Crédit et liquidité", unit: "Md $" },
  { id: "f:RRPONTSYD", label: "Prises en pension de la Fed", group: "Crédit et liquidité", unit: "Md $" },
  { id: "f:NFCI", label: "Conditions financières (Fed de Chicago)", group: "Crédit et liquidité", unit: "indice" },
  { id: "f:USEPUINDXD", label: "Incertitude de politique économique US", group: "Risque", unit: "indice" },
  { id: "f:VIXCLS", label: "VIX", group: "Risque", unit: "points" },
  { id: "f:STLFSI4", label: "Stress financier (Fed de Saint-Louis)", group: "Risque", unit: "indice" },
  { id: "p:EURUSD", label: "EUR/USD", group: "Marchés", unit: "" }, { id: "p:GBPUSD", label: "GBP/USD", group: "Marchés", unit: "" },
  { id: "p:USDJPY", label: "USD/JPY", group: "Marchés", unit: "" }, { id: "p:DXY", label: "Indice dollar", group: "Marchés", unit: "" },
  { id: "p:XAUUSD", label: "Or", group: "Marchés", unit: "$" }, { id: "p:UKOIL", label: "Pétrole Brent", group: "Marchés", unit: "$" },
  { id: "p:COPPER", label: "Cuivre", group: "Marchés", unit: "$" }, { id: "p:SPX", label: "S&P 500", group: "Marchés", unit: "" },
  { id: "p:NAS100", label: "Nasdaq 100", group: "Marchés", unit: "" }, { id: "p:BTCUSD", label: "Bitcoin", group: "Marchés", unit: "$" },
]

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
/** Recherche dans le catalogue : tous les mots doivent être présents (accents et majuscules ignorés). */
export function searchCatalog(q: string) {
  const w = fold(q).split(/\s+/).filter(Boolean)
  return w.length ? CATALOG.filter((c) => { const t = fold(`${c.label} ${c.group} ${c.id}`); return w.every((x) => t.includes(x)) }) : CATALOG
}
/** « f:DGS10 », « p:XAUUSD » : seule forme acceptée par le serveur. */
export const validId = (id: string) => /^f:[A-Z0-9_]{2,30}$/.test(id) || /^p:[A-Z0-9.]{1,12}$/.test(id)

const t = (d: string) => Date.parse(d)
/** Dernière valeur connue à une date (au plus `maxGap` jours avant). */
export function valueAsOf(s: Pt[], date: string, maxGap = 45): number | null {
  let lo = 0, hi = s.length - 1, k = -1
  while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m].date <= date) { k = m; lo = m + 1 } else hi = m - 1 }
  return k < 0 || t(date) - t(s[k].date) > maxGap * 86_400_000 ? null : s[k].value
}
/** `pct` : variation en %, sinon en points (séries déjà en % : une variation relative d'un taux n'a pas de sens). */
export function applyTransform(s: Pt[], k: Transform, pct = true): Pt[] {
  if (k === "niveau" || s.length < 2) return s
  if (k === "an") return s.flatMap((p) => { const d = new Date(t(p.date)); d.setUTCFullYear(d.getUTCFullYear() - 1); const b = valueAsOf(s, d.toISOString().slice(0, 10), 40); return b == null || (pct && b <= 0) ? [] : [{ date: p.date, value: pct ? (p.value / b - 1) * 100 : p.value - b }] })
  if (k === "base100") return s[0].value > 0 ? s.map((p) => ({ date: p.date, value: (p.value / s[0].value) * 100 })) : []
  const m = s.reduce((a, p) => a + p.value, 0) / s.length, sd = Math.sqrt(s.reduce((a, p) => a + (p.value - m) ** 2, 0) / (s.length - 1))
  return sd ? s.map((p) => ({ date: p.date, value: (p.value - m) / sd })) : []
}
export const isRate = (id: string) => CATALOG.find((c) => c.id === id)?.unit === "%"

/** Fins de mois communes aux deux séries, puis corrélation des variations mensuelles (et non des niveaux, qui montent souvent ensemble par hasard). */
export function monthlyCorrelation(a: Pt[], b: Pt[], ra = false, rb = false) {
  const m = (s: Pt[]) => { const o = new Map<string, number>(); for (const p of s) o.set(p.date.slice(0, 7), p.value); return o }
  const A = m(a), B = m(b), k = [...A.keys()].filter((x) => B.has(x)).sort(), x: number[] = [], y: number[] = []
  const ch = (n: number, o: number, r: boolean) => (r || o <= 0 || n <= 0 ? n - o : Math.log(n / o))
  for (let i = 1; i < k.length; i++) {
    const [y0, m0] = k[i - 1].split("-").map(Number), [y1, m1] = k[i].split("-").map(Number)
    if (y1 * 12 + m1 - (y0 * 12 + m0) !== 1) continue
    x.push(ch(A.get(k[i])!, A.get(k[i - 1])!, ra)); y.push(ch(B.get(k[i])!, B.get(k[i - 1])!, rb))
  }
  if (x.length < 24) return { n: x.length, r: null }
  const mx = x.reduce((p, q) => p + q, 0) / x.length, my = y.reduce((p, q) => p + q, 0) / y.length
  let sxy = 0, sx = 0, sy = 0
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sx += (x[i] - mx) ** 2; sy += (y[i] - my) ** 2 }
  return { n: x.length, r: sx && sy ? sxy / Math.sqrt(sx * sy) : null }
}

/** Tableau CSV lisible par Excel en français : point-virgule, virgule décimale, une colonne par série. */
export function toCsv(series: { label: string; points: Pt[] }[]) {
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort(), maps = series.map((s) => new Map(s.points.map((p) => [p.date, p.value])))
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`
  return "\ufeff" + [["Date", ...series.map((s) => q(s.label))].join(";"), ...dates.map((d) => [d, ...maps.map((m) => { const v = m.get(d); return v == null ? "" : String(v).replace(".", ",") })].join(";"))].join("\r\n")
}
