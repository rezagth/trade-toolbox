/** Fiches enregistrées par les apps d'investissement. Une fiche = une entrée en base (clé inv:v1:<utilisateur>:<genre>:<id>). */
export const GENRES = ["cible", "bien", "actif", "dette", "flux", "photo", "reglages"] as const
export type Genre = (typeof GENRES)[number]

export const ETAPES = { reperee: "Repérée", contact: "Contact pris", dossier: "Dossier reçu", offre: "Offre envoyée", audit: "Audit et banque", reprise: "Reprise", ecartee: "Écartée" } as const
export type Etape = keyof typeof ETAPES

export type Cible = {
  id: string; nom: string; siren: string; ville: string; activite: string; lien: string; etape: Etape; note: string
  action: string; echeance: string
  forme: "sas" | "sarl" | "fonds"
  ca: number; ebe: number; remuCedant: number; ajust: number; capex: number; amort: number; effectif: number
  treso: number; dettes: number; premierClient: number; dependance: 0 | 1 | 2
  prix: number; honoraires: number; fraisMontage: number; tresoDepart: number
  maRemu: number; multiple: number
  apport: number; pretHonneur: number; creditVendeur: number; cvTaux: number; cvDuree: number; cvDiffere: number
  partBanque: number; bqTaux: number; bqDuree: number
  controles: Record<string, boolean>
  signature: string; creeLe: string
}

export const STATUTS = { etude: "À l'étude", visite: "Visité", offre: "Offre faite", achete: "Acheté", ecarte: "Écarté" } as const
export type Statut = keyof typeof STATUTS
export type RegimeId = "microfoncier" | "reel" | "microbic" | "lmnp" | "sciis"
export type Bien = {
  id: string; nom: string; adresse: string; insee: string; lat: number | null; lon: number | null; lien: string; statut: Statut; note: string
  type: "Appartement" | "Maison"; surface: number; dpe: string
  prix: number; notaire: number; agence: number; travaux: number; meubles: number
  loyer: number; vacance: number; copro: number; fonciere: number; assurance: number; gestion: number; entretien: number
  apport: number; taux: number; duree: number; assPret: number
  tmi: number; regime: RegimeId; horizon: number; hausse: number
  marcheM2: number | null; loyerM2: number | null
  achat: string; creeLe: string
}

export const CLASSES = { cash: "Épargne disponible", bourse: "Actions et ETF", immo: "Immobilier", entreprise: "Entreprises", trading: "Trading", crypto: "Crypto", autre: "Autre" } as const
export type Classe = keyof typeof CLASSES
export type Actif = { id: string; nom: string; classe: Classe; valeur: number; maj: string }
export type Dette = { id: string; nom: string; reste: number; taux: number; mensualite: number; fin: string }
export type Flux = { id: string; nom: string; sens: "revenu" | "depense"; montant: number; rythme: "mois" | "trimestre" | "an" }
export type Photo = { id: string; actifs: number; dettes: number; net: number }
export type Reglages = { id: string; reserve: number; rendement: number; cibles: Partial<Record<Classe, number>> }

export type Donnees = { cible: Cible[]; bien: Bien[]; actif: Actif[]; dette: Dette[]; flux: Flux[]; photo: Photo[]; reglages: Reglages[] }
export type Fiche<G extends Genre> = Donnees[G][number]

const jour = () => new Date().toISOString().slice(0, 10)
export const nouvelId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export const cibleVide = (p: Partial<Cible> = {}): Cible => ({
  id: nouvelId(), nom: "Nouvelle entreprise", siren: "", ville: "", activite: "", lien: "", etape: "reperee", note: "", action: "", echeance: "", forme: "sas",
  ca: 0, ebe: 0, remuCedant: 0, ajust: 0, capex: 0, amort: 0, effectif: 0, treso: 0, dettes: 0, premierClient: 0, dependance: 1,
  prix: 0, honoraires: 0, fraisMontage: 15000, tresoDepart: 0, maRemu: 45000, multiple: 4,
  apport: 0, pretHonneur: 0, creditVendeur: 0, cvTaux: 3, cvDuree: 3, cvDiffere: 1, partBanque: 70, bqTaux: 4.5, bqDuree: 7,
  controles: {}, signature: "", creeLe: jour(), ...p,
})
export const bienVide = (p: Partial<Bien> = {}): Bien => ({
  id: nouvelId(), nom: "Nouveau bien", adresse: "", insee: "", lat: null, lon: null, lien: "", statut: "etude", note: "", type: "Appartement", surface: 0, dpe: "D",
  prix: 0, notaire: 8, agence: 0, travaux: 0, meubles: 0, loyer: 0, vacance: 5, copro: 0, fonciere: 0, assurance: 150, gestion: 0, entretien: 3,
  apport: 0, taux: 3.6, duree: 20, assPret: 0.3, tmi: 30, regime: "lmnp", horizon: 10, hausse: 1, marcheM2: null, loyerM2: null, achat: "", creeLe: jour(), ...p,
})
export const reglagesDefaut: Reglages = { id: "moi", reserve: 6, rendement: 5, cibles: { cash: 15, bourse: 30, immo: 25, entreprise: 25, trading: 5 } }
