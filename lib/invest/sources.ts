/**
 * Données publiques françaises lues directement par le navigateur (sans clé, accès libre) :
 * registre des entreprises, prix de cession (BODACC), adresses et cadastre (IGN), ventes immobilières (DVF), loyers d'annonce.
 */
import { mediane, quantile } from "./calc"

async function lire<T>(url: string, quoi: string): Promise<T> {
  let r: Response
  try { r = await fetch(url, { signal: AbortSignal.timeout(20000) }) } catch { throw new Error(`${quoi} : pas de réponse, réessaie dans un instant.`) }
  if (r.status === 429) throw new Error(`${quoi} : trop de demandes, attends quelques secondes.`)
  if (!r.ok) throw new Error(`${quoi} : indisponible (erreur ${r.status}).`)
  return (await r.json()) as T
}

// ─── Entreprises ─────────────────────────────────────────────────────────────
export const SECTIONS: Record<string, string> = { C: "Industrie, fabrication", F: "Bâtiment, travaux", G: "Commerce, réparation auto", H: "Transport, entrepôts", I: "Hôtels, restaurants", J: "Informatique, communication", L: "Immobilier", M: "Conseil, ingénierie", N: "Services aux entreprises, sécurité, nettoyage", P: "Formation", Q: "Santé, social", R: "Loisirs, sport", S: "Autres services" }
export const EFFECTIFS: Record<string, string> = { "01": "1 à 2 salariés", "02": "3 à 5", "03": "6 à 9", "11": "10 à 19", "12": "20 à 49", "21": "50 à 99", "22": "100 à 199" }
type ApiEnt = { siren: string; nature_juridique?: string | null; nom_complet: string; activite_principale: string; section_activite_principale: string; tranche_effectif_salarie: string | null; date_creation: string | null; siege: { libelle_commune: string | null; code_postal: string | null }; finances: Record<string, { ca: number | null; resultat_net: number | null }> | null; dirigeants: { qualite?: string | null; annee_de_naissance?: string | null; type_dirigeant?: string }[] }
export type Entreprise = { forme: "sas" | "sarl"; siren: string; nom: string; ape: string; section: string; effectif: string; creation: string; ville: string; an: string | null; ca: number | null; resultat: number | null; age: number | null }
const DIRIGE = /g[ée]rant|pr[ée]sident|directeur g[ée]n[ée]ral|exploitant|entrepreneur/i
export function versEntreprise(e: ApiEnt, annee = new Date().getFullYear()): Entreprise {
  const an = Object.keys(e.finances ?? {}).sort().at(-1) ?? null, f = an ? e.finances![an] : null
  const nes = e.dirigeants.filter((d) => d.annee_de_naissance && DIRIGE.test(d.qualite ?? "") && !/conseil|surveillance/i.test(d.qualite ?? "")).map((d) => +d.annee_de_naissance!)
  // Catégorie juridique INSEE : 54xx = SARL, EURL. Le reste est traité comme des actions.
  return { forme: e.nature_juridique?.startsWith("54") ? "sarl" : "sas", siren: e.siren, nom: e.nom_complet, ape: e.activite_principale, section: SECTIONS[e.section_activite_principale] ?? "", effectif: EFFECTIFS[e.tranche_effectif_salarie ?? ""] ?? "effectif inconnu", creation: e.date_creation?.slice(0, 4) ?? "", ville: [e.siege.libelle_commune, e.siege.code_postal].filter(Boolean).join(" "), an, ca: f?.ca ?? null, resultat: f?.resultat_net ?? null, age: nes.length ? annee - Math.max(...nes) : null }
}
export type Recherche = { texte: string; departement: string; section: string; effectif: string; caMin: number; caMax: number; ageMin: number; page: number }
/** L'âge retenu est celui du plus jeune dirigeant connu : un associé jeune veut souvent dire que la relève est prête. */
export async function chercheEntreprises(q: Recherche): Promise<{ total: number; pages: number; liste: Entreprise[] }> {
  const p = new URLSearchParams({ etat_administratif: "A", per_page: "25", page: String(q.page) })
  if (q.texte.trim()) p.set("q", q.texte.trim())
  if (q.departement.trim()) p.set("departement", q.departement.replace(/\s/g, ""))
  if (q.section) p.set("section_activite_principale", q.section)
  if (q.effectif) p.set("tranche_effectif_salarie", q.effectif)
  if (q.caMin > 0) p.set("ca_min", String(Math.round(q.caMin)))
  if (q.caMax > 0) p.set("ca_max", String(Math.round(q.caMax)))
  if (q.ageMin > 0) { p.set("date_naissance_personne_max", `${new Date().getFullYear() - q.ageMin}-12-31`); p.set("type_personne", "dirigeant") }
  const d = await lire<{ results: ApiEnt[]; total_results: number; total_pages: number }>(`https://recherche-entreprises.api.gouv.fr/search?${p}`, "Registre des entreprises")
  return { total: d.total_results, pages: d.total_pages, liste: d.results.map((e) => versEntreprise(e)) }
}

// ─── Annonces légales ────────────────────────────────────────────────────────
const BODACC = "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?"
type Avis = { id: string; dateparution: string; familleavis: string; familleavis_lib: string; commercant: string | null; ville: string | null; listeetablissements: string | null; jugement: string | null; url_complete: string }
export type Annonce = { date: string; type: string; grave: boolean; detail: string; lien: string }
/** Historique officiel d'une société. Les procédures collectives (redressement, liquidation) sont signalées. */
export async function annoncesLegales(siren: string): Promise<Annonce[]> {
  if (!/^\d{9}$/.test(siren)) throw new Error("Numéro SIREN à 9 chiffres attendu.")
  const d = await lire<{ results: Avis[] }>(`${BODACC}${new URLSearchParams({ limit: "40", order_by: "dateparution desc", where: `registre="${siren}"` })}`, "Annonces légales")
  return d.results.map((a) => { let det = ""; try { det = a.jugement ? String((JSON.parse(a.jugement) as { nature?: string }).nature ?? "") : "" } catch { /* avis mal formé */ } return { date: a.dateparution, type: a.familleavis_lib, grave: a.familleavis === "collective", detail: det, lien: a.url_complete } })
}
export type Cession = { date: string; nom: string; ville: string; activite: string; prix: number; lien: string }
export function lireCession(a: Pick<Avis, "dateparution" | "commercant" | "ville" | "listeetablissements" | "url_complete">): Cession | null {
  const t = a.listeetablissements ?? "", m = /prix (?:stipulé )?(?:de |: ?)?\s*([\d\s.,\u00a0]+?)\s*(?:euros|EUR|€)/i.exec(t); if (!m) return null
  let x = m[1].replace(/[\s\u00a0]/g, ""); const dec = /[.,](\d{2})$/.exec(x); x = (dec ? x.slice(0, -3) : x).replace(/[.,]/g, "")
  const prix = +x; if (!(prix >= 1000) || prix > 1e9) return null
  const act = /"activite"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(t)?.[1]?.replace(/\\"/g, '"') ?? ""
  return { date: a.dateparution, nom: a.commercant ?? "", ville: a.ville ?? "", activite: act, prix, lien: a.url_complete }
}
/** Prix réellement payés pour des fonds comparables : mot de l'activité et département, trois dernières années. */
export async function cessions(mot: string, departement: string): Promise<Cession[]> {
  const net = (s: string) => s.replace(/["\\%]/g, " ").trim(), dep = departement.replace(/[^0-9AB]/gi, ""), depuis = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10)
  const where = [`familleavis="vente"`, `dateparution>=date'${depuis}'`, `search(listeetablissements,"${net(mot)}")`, `search(listeetablissements,"prix")`, ...(dep ? [`numerodepartement="${dep}"`] : [])].join(" and ")
  const d = await lire<{ results: Avis[] }>(`${BODACC}${new URLSearchParams({ limit: "100", order_by: "dateparution desc", where })}`, "Prix de cession")
  return d.results.map(lireCession).filter((x): x is Cession => !!x)
}

// ─── Adresses, ventes immobilières, loyers ───────────────────────────────────
export type Adresse = { label: string; insee: string; lat: number; lon: number; ville: string }
export async function chercheAdresse(q: string): Promise<Adresse[]> {
  const d = await lire<{ features: { geometry: { coordinates: [number, number] }; properties: { label: string; citycode: string; city: string } }[] }>(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q, limit: "5" })}`, "Recherche d'adresse")
  return d.features.map((f) => ({ label: f.properties.label, insee: f.properties.citycode, ville: f.properties.city, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))
}
export type LigneDvf = { id_mutation: string; date_mutation: string; nature_mutation: string; valeur_fonciere: string; adresse_numero: string; adresse_nom_voie: string; type_local: string; surface_reelle_bati: string; nombre_pieces_principales: string; longitude: string; latitude: string; lot1_numero?: string; id_parcelle?: string }
export type Vente = { id: string; date: string; prix: number; surface: number; m2: number; pieces: number; type: string; adresse: string; distance: number }
const metres = (a: number, b: number, c: number, d: number) => { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.hypot(x, y) * 6371000 }
/** Ne garde que les ventes d'un seul logement : le prix d'une vente groupée ne dit rien du prix au m². */
export function ventesUtiles(lignes: LigneDvf[], type: string, lat: number, lon: number): Vente[] {
  const g = new Map<string, LigneDvf[]>(); for (const l of lignes) if (l.nature_mutation === "Vente") g.set(l.id_mutation, [...(g.get(l.id_mutation) ?? []), l])
  const out: Vente[] = []
  for (const [id, L] of g) {
    const logements = new Map(L.filter((l) => l.type_local === "Appartement" || l.type_local === "Maison").map((l) => [`${l.id_parcelle}|${l.lot1_numero}|${l.type_local}|${l.surface_reelle_bati}`, l]))
    if (logements.size !== 1 || L.some((l) => /local/i.test(l.type_local ?? ""))) continue
    const l = [...logements.values()][0], prix = +l.valeur_fonciere, surface = +l.surface_reelle_bati, m2 = prix / surface
    if (l.type_local !== type || !(surface >= 8) || !(m2 > 300) || !(m2 < 40000)) continue
    const num = parseInt(l.adresse_numero), d = metres(lat, lon, +l.latitude, +l.longitude)
    out.push({ id, date: l.date_mutation, prix, surface, m2, pieces: +l.nombre_pieces_principales || 0, type: l.type_local, adresse: `${Number.isFinite(num) ? `${num} ` : ""}${l.adresse_nom_voie === "None" ? "" : l.adresse_nom_voie}`.trim(), distance: Number.isFinite(d) ? d : 1e9 })
  }
  return out.sort((a, b) => a.distance - b.distance)
}
export type Marche = { median: number; bas: number; haut: number; n: number; ventes: Vente[]; rayon: number }
/** Prix du quartier : ventes proches et de taille comparable, en élargissant tant qu'il y en a moins de 8. */
export function resumeMarche(v: Vente[], surface: number, depuis: string): Marche | null {
  const recent = v.filter((x) => x.date >= depuis), proche = (r: number, k: number) => recent.filter((x) => x.distance <= r && (!surface || Math.abs(x.surface / surface - 1) <= k))
  for (const [r, k] of [[300, 0.35], [600, 0.35], [600, 0.6], [1500, 0.6], [1e8, 9]]) { const l = proche(r, k); if (l.length >= 8 || (r === 1e8 && l.length >= 3)) { const m = l.map((x) => x.m2); return { median: mediane(m)!, bas: quantile(m, 0.25)!, haut: quantile(m, 0.75)!, n: l.length, ventes: l, rayon: Math.max(...l.map((x) => x.distance)) } } }
  return null
}
export async function ventesProches(a: { insee: string; lat: number; lon: number }, type: string, surface: number): Promise<Marche | null> {
  const p = await lire<{ features: { properties: { departmentcode: string; municipalitycode: string; oldmunicipalitycode: string; section: string } }[] }>(`https://data.geopf.fr/geocodage/reverse?${new URLSearchParams({ lon: String(a.lon), lat: String(a.lat), index: "parcel", limit: "20" })}`, "Cadastre")
  const S = [...new Set(p.features.map((f) => `${f.properties.oldmunicipalitycode || "000"}${f.properties.section.padStart(2, "0")}`))].slice(0, 4)
  if (!S.length) throw new Error("Aucune parcelle trouvée à cette adresse.")
  const r = await Promise.allSettled(S.map((s) => lire<{ mutations: LigneDvf[] }>(`https://app.dvf.etalab.gouv.fr/api/mutations3/${a.insee}/${s}`, "Ventes immobilières"))), ok = r.flatMap((x) => (x.status === "fulfilled" ? x.value.mutations : []))
  if (!r.some((x) => x.status === "fulfilled")) throw (r[0] as PromiseRejectedResult).reason
  return resumeMarche(ventesUtiles(ok, type, a.lat, a.lon), surface, new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10))
}
/** Loyer d'annonce au m², charges comprises, logement non meublé (carte des loyers 2025, ministère du Logement). */
const LOYERS = { tous: "55b34088-0964-415f-9df7-d87dd98a09be", petit: "14a1fe11-b2d1-49b3-9f6b-83d12df9482c", grand: "5e3b28a4-cf56-43a3-ae79-43cceeb27f8c", maison: "129f764d-b613-44e4-952c-5ff50a8c9b73" }
export type Loyer = { m2: number; bas: number; haut: number; annonces: number; commune: string }
export async function loyerCommune(insee: string, type: string, surface: number): Promise<Loyer | null> {
  const id = type === "Maison" ? LOYERS.maison : surface > 0 && surface < 45 ? LOYERS.petit : surface >= 60 ? LOYERS.grand : LOYERS.tous, nb = (v: unknown) => (typeof v === "number" ? v : parseFloat(String(v).replace(",", ".")))
  const d = await lire<{ data: Record<string, unknown>[] }>(`https://tabular-api.data.gouv.fr/api/resources/${id}/data/?${new URLSearchParams({ INSEE_C__exact: insee, page_size: "1" })}`, "Carte des loyers"), l = d.data?.[0]
  if (!l) return null
  const m2 = nb(l.loypredm2); return Number.isFinite(m2) ? { m2, bas: nb(l["lwr.IPm2"]), haut: nb(l["upr.IPm2"]), annonces: nb(l.nbobs_com) || 0, commune: String(l.LIBGEO ?? "") } : null
}
