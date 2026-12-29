/** Courbes de contrats à terme : contango, portage, écarts calendaires, marges de raffinage (purs, testés). */
const CODES = "FGHJKMNQUVXZ"
export type Produit = { id: string; nom: string; racine: string; place: string; mois: number[]; unite: string; decimals: number; sym: string }
const TOUS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
export const PRODUITS: Produit[] = [
  { id: "CL", nom: "Pétrole WTI", racine: "CL", place: "NYM", mois: TOUS, unite: "$/baril", decimals: 2, sym: "USOIL" }, { id: "BZ", nom: "Pétrole Brent", racine: "BZ", place: "NYM", mois: TOUS, unite: "$/baril", decimals: 2, sym: "UKOIL" },
  { id: "NG", nom: "Gaz naturel", racine: "NG", place: "NYM", mois: TOUS, unite: "$/MMBtu", decimals: 3, sym: "NATGAS" }, { id: "GC", nom: "Or", racine: "GC", place: "CMX", mois: [2, 4, 6, 8, 10, 12], unite: "$/once", decimals: 1, sym: "XAUUSD" },
  { id: "SI", nom: "Argent", racine: "SI", place: "CMX", mois: [3, 5, 7, 9, 12], unite: "$/once", decimals: 3, sym: "XAGUSD" }, { id: "HG", nom: "Cuivre", racine: "HG", place: "CMX", mois: [3, 5, 7, 9, 12], unite: "$/livre", decimals: 3, sym: "COPPER" },
  { id: "ZW", nom: "Blé", racine: "ZW", place: "CBT", mois: [3, 5, 7, 9, 12], unite: "cts/boisseau", decimals: 2, sym: "WHEAT" }, { id: "ZC", nom: "Maïs", racine: "ZC", place: "CBT", mois: [3, 5, 7, 9, 12], unite: "cts/boisseau", decimals: 2, sym: "CORN" }, { id: "ZS", nom: "Soja", racine: "ZS", place: "CBT", mois: [1, 3, 5, 7, 8, 9, 11], unite: "cts/boisseau", decimals: 2, sym: "SOYBEAN" },
]
/** Prochaines échéances : on saute le mois en cours et, pour l'énergie, le mois suivant expire avant la fin du mois. */
export function echeances(p: Produit, n: number, now = new Date()) {
  const out: { ym: string; ticker: string }[] = []
  for (let k = p.place === "NYM" ? 2 : 1; out.length < n && k < 40; k++) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1)), m = d.getUTCMonth() + 1; if (p.mois.includes(m)) out.push({ ym: d.toISOString().slice(0, 7), ticker: `${p.racine}${CODES[m - 1]}${String(d.getUTCFullYear()).slice(2)}.${p.place}` }) }
  return out
}
const moisEntre = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))
export function structure(c: { ym: string; prix: number }[]) {
  if (c.length < 2) return null
  const a = c[0], b = c[1], z = c.find((x) => moisEntre(a.ym, x.ym) >= 11) ?? c.at(-1)!, m = moisEntre(a.ym, z.ym), pente = (z.prix / a.prix - 1) * (12 / m) * 100
  // Portage : ce que gagne (ou perd) par an un acheteur qui renouvelle son contrat si la courbe ne bouge pas
  const portage = (a.prix / b.prix - 1) * (12 / moisEntre(a.ym, b.ym)) * 100
  return { forme: pente > 1 ? "contango" as const : pente < -1 ? "déport" as const : "plate" as const, pente, portage, jusque: z.ym, ecarts: c.slice(1).map((x, i) => ({ de: c[i].ym, a: x.ym, v: x.prix - c[i].prix })) }
}
/** Marges de raffinage en $/baril (essence et fioul cotés en $/gallon, 42 gallons par baril). */
export function raffinage(cl: number | null, rb: number | null, ho: number | null) {
  if (!cl) return null
  return { essence: rb ? rb * 42 - cl : null, fioul: ho ? ho * 42 - cl : null, m321: rb && ho ? (2 * rb * 42 + ho * 42) / 3 - cl : null }
}
