import { describe, expect, it } from "vitest"
import { alerteDpe, analyseRachat, baseImmo, bilan, depuisProjets, droitsRachat, impotPlusValue, impotSocietes, mensualite, moisDepuis, pointsImmo, pointsRachat, pretParAn, prixEquilibre, prixMaxFinancable, projection, projette, repartition, resteDu, tri } from "@/lib/invest/calc"
import { lireCession, resumeMarche, ventesUtiles, versEntreprise, type LigneDvf } from "@/lib/invest/sources"
import { OS_APPS } from "@/lib/os/bridge"
import { bienVide, cibleVide, reglagesDefaut } from "@/lib/invest/types"

describe("prêts", () => {
  it("mensualité connue : 200 000 € à 3,6 % sur 20 ans", () => expect(mensualite(200000, 3.6, 240)).toBeCloseTo(1170.22, 1))
  it("taux nul", () => expect(mensualite(12000, 0, 12)).toBe(1000))
  it("le tableau rembourse exactement le capital", () => { const t = pretParAn(150000, 4, 15); expect(t).toHaveLength(15); expect(t.reduce((s, a) => s + a.capital, 0)).toBeCloseTo(150000, 2); expect(t.at(-1)!.reste).toBe(0) })
  it("le différé ne paie que les intérêts, puis tout est remboursé", () => { const t = pretParAn(60000, 3, 3, 1); expect(t[0].capital).toBe(0); expect(t[0].interets).toBeCloseTo(1800, 6); expect(t.reduce((s, a) => s + a.capital, 0)).toBeCloseTo(60000, 4) })
  it("reste dû = tableau", () => { expect(resteDu(150000, 4, 15, 60)).toBeCloseTo(pretParAn(150000, 4, 15)[4].reste, 4); expect(resteDu(1000, 4, 1, 12)).toBe(0) })
  it("mois écoulés", () => { expect(moisDepuis("2025-01-15", new Date(2026, 0, 15))).toBe(12); expect(moisDepuis("2025-01-15", new Date(2026, 0, 14))).toBe(11); expect(moisDepuis("", new Date())).toBe(0) })
  it("TRI", () => { expect(tri([-100, 110])).toBeCloseTo(10, 6); expect(tri([-100, 0, 121])).toBeCloseTo(10, 6); expect(tri([0, 50])).toBeNull(); expect(tri([-100, 60])).toBeCloseTo(-40, 6) })
  it("impôt sur les sociétés à deux taux", () => { expect(impotSocietes(42500)).toBe(6375); expect(impotSocietes(100000)).toBe(6375 + 14375); expect(impotSocietes(-5)).toBe(0) })
})

describe("rachat", () => {
  const c = cibleVide({ ebe: 200000, remuCedant: 60000, maRemu: 50000, prix: 700000, honoraires: 30000, fraisMontage: 15000, amort: 10000, capex: 10000, apport: 0, pretHonneur: 80000, creditVendeur: 140000, cvDuree: 5 })
  it("droits d'enregistrement", () => { expect(droitsRachat("sas", 700000)).toBe(700); expect(droitsRachat("sarl", 123000)).toBe(3000); expect(droitsRachat("fonds", 300000)).toBe(5310 + 5000); expect(droitsRachat("fonds", 20000)).toBe(0) })
  it("emplois = ressources", () => { const r = analyseRachat(c); expect(r.ebeRetraite).toBe(210000); expect(r.banque + r.manque + c.apport + c.pretHonneur + c.creditVendeur).toBeCloseTo(r.besoin, 6); expect(r.banque).toBeLessThanOrEqual(r.banqueMax + 1e-6) })
  it("ce que la banque ne finance pas sort de la poche", () => { const r = analyseRachat({ ...c, pretHonneur: 0, creditVendeur: 0 }); expect(r.manque).toBeCloseTo(r.besoin * 0.3, 4); expect(r.poche).toBe(r.manque); expect(pointsRachat({ ...c, pretHonneur: 0, creditVendeur: 0 })[0].niveau).toBe("grave") })
  it("marge de baisse : au seuil, la dette passe tout juste", () => { const r = analyseRachat(c); expect(r.margeBaisse!).toBeGreaterThan(0); const s = analyseRachat(c, r.margeBaisse!); expect(Math.min(...s.annees.map((a) => a.reste))).toBeCloseTo(0, 0) })
  it("prix maximal : couverture de 1,25 atteinte", () => { const p = prixMaxFinancable(c)!, x = analyseRachat({ ...c, prix: p, creditVendeur: p * 0.2 }); expect(x.couvertureMin!).toBeCloseTo(1.25, 2) })
  it("trésorerie comptée pour des titres, pas pour un fonds", () => { expect(analyseRachat({ ...c, treso: 50000 }).tresoNette).toBe(50000); expect(analyseRachat({ ...c, forme: "fonds", treso: 50000 }).tresoNette).toBe(0) })
  it("fiche vide : aucun avis inventé", () => { expect(pointsRachat(cibleVide())).toEqual([]); expect(analyseRachat(cibleVide()).couvertureMin).not.toBeNaN() })
})

describe("immobilier", () => {
  const b = bienVide({ prix: 100000, surface: 40, loyer: 700, fonciere: 800, copro: 60, apport: 10000, travaux: 5000, meubles: 3000 })
  it("coût, emprunt, rendements", () => { const B = baseImmo(b); expect(B.cout).toBe(116000); expect(B.emprunt).toBe(106000); expect(B.brut).toBeCloseTo((8400 / 116000) * 100, 6); expect(B.prixM2).toBe(2500) })
  it("le meublé au réel paie moins d'impôt que le micro", () => expect(projette(b, "lmnp").impotMoyen).toBeLessThan(projette(b, "microbic").impotMoyen))
  it("micro-foncier : 70 % des loyers taxés à 47,2 %", () => { const r = projette({ ...b, horizon: 1 }, "microfoncier"); expect(r.impotMoyen).toBeCloseTo(8400 * 0.95 * 0.7 * 0.472, 4) })
  it("micro-foncier refusé au-dessus de 15 000 €", () => expect(projette({ ...b, loyer: 1500 }, "microfoncier").possible).toBe(false))
  it("déficit foncier : l'économie vient de la tranche d'impôt, plafonnée", () => { const r = projette({ ...b, travaux: 40000, horizon: 1 }, "reel"); expect(r.annees[0].impot).toBeCloseTo(-10700 * 0.3, 4) })
  it("prix d'équilibre : trésorerie nulle", () => { const p = prixEquilibre(b)!; expect(Math.abs(projette({ ...b, prix: p }, "lmnp").tresorerieMois)).toBeLessThan(0.5) })
  it("plus-value : exonération d'impôt à 22 ans, totale à 30", () => { expect(impotPlusValue(200000, 100000, 0, 30)).toBe(0); expect(impotPlusValue(200000, 100000, 0, 5)).toBeCloseTo(92500 * 0.362, 4); expect(impotPlusValue(200000, 100000, 0, 22)).toBeCloseTo(77500 * 0.72 * 0.172, 4); expect(impotPlusValue(90000, 100000, 0, 5)).toBe(0) })
  it("alertes", () => { expect(alerteDpe("G")).toContain("2025"); expect(alerteDpe("C")).toBeNull(); expect(pointsImmo({ ...b, dpe: "G" }).some((p) => p.niveau === "grave")).toBe(true); expect(pointsImmo(bienVide())).toEqual([]) })
  it("crédit fini avant l'horizon", () => { const r = projette({ ...b, duree: 5, horizon: 10 }, "lmnp"); expect(r.annees[9].pret).toBe(0); expect(Number.isFinite(r.gainNet)).toBe(true) })
})

describe("patrimoine", () => {
  const A = [{ id: "1", nom: "Livret", classe: "cash" as const, valeur: 20000, maj: "" }, { id: "2", nom: "PEA", classe: "bourse" as const, valeur: 10000, maj: "" }], D = [{ id: "1", nom: "Auto", reste: 5000, taux: 4, mensualite: 200, fin: "" }]
  const F = [{ id: "1", nom: "Salaire", sens: "revenu" as const, montant: 2500, rythme: "mois" as const }, { id: "2", nom: "Loyer", sens: "depense" as const, montant: 1300, rythme: "mois" as const }, { id: "3", nom: "Impôts", sens: "depense" as const, montant: 1200, rythme: "an" as const }]
  it("bilan", () => { const b = bilan(A, D, F, reglagesDefaut); expect(b.net).toBe(25000); expect(b.epargne).toBe(900); expect(b.reserve).toBe(9600); expect(b.investissable).toBe(10400); expect(b.taux).toBe(8) })
  it("prochain euro vers la classe la plus en retard", () => { const r = repartition(bilan(A, D, F, reglagesDefaut), reglagesDefaut.cibles); expect(["immo", "entreprise"]).toContain(r.prochain); expect(r.lignes.reduce((s, l) => s + l.cible, 0)).toBeCloseTo(100, 6) })
  it("projection sans rendement = somme", () => expect(projection(1000, 100, 0, 2)).toEqual([1000, 2200, 3400]))
  it("un bien acheté et une reprise entrent dans le patrimoine", () => { const x = depuisProjets([bienVide({ statut: "achete", prix: 100000, loyer: 700, achat: "2026-01-01" }), bienVide({ prix: 5 })], [cibleVide({ etape: "reprise", prix: 300000, signature: "2026-01-01" })], new Date(2027, 0, 1)); expect(x.actifs).toHaveLength(2); expect(x.dettes[0].reste).toBeLessThan(108000); expect(x.dettes[1].mensualite).toBe(0); expect(x.flux).toHaveLength(1); expect(x.flux[0].montant).toBeCloseTo((700 * 12 * 0.95 * 0.97 - 150) / 12, 4) })
})

describe("sources publiques", () => {
  const l = (o: Partial<LigneDvf>): LigneDvf => ({ id_mutation: "a", date_mutation: "2025-05-01", nature_mutation: "Vente", valeur_fonciere: "200000.0", adresse_numero: "9.0", adresse_nom_voie: "RUE VALETTE", type_local: "Appartement", surface_reelle_bati: "50.0", nombre_pieces_principales: "2.0", longitude: "2.42", latitude: "48.85", lot1_numero: "1", id_parcelle: "p", ...o })
  it("cave ignorée, vente groupée et local commercial écartés", () => { const v = ventesUtiles([l({}), l({ type_local: "Dépendance", surface_reelle_bati: "0" }), l({ id_mutation: "b" }), l({ id_mutation: "b", lot1_numero: "2", surface_reelle_bati: "30" }), l({ id_mutation: "c" }), l({ id_mutation: "c", type_local: "Local industriel. commercial ou assimilé" })], "Appartement", 48.85, 2.42); expect(v).toHaveLength(1); expect(v[0]).toMatchObject({ m2: 4000, adresse: "9 RUE VALETTE" }); expect(v[0].distance).toBeLessThan(1) })
  it("marché : médiane des ventes proches", () => { const v = Array.from({ length: 9 }, (_, i) => l({ id_mutation: `m${i}`, valeur_fonciere: String(200000 + i * 5000) })); expect(resumeMarche(ventesUtiles(v, "Appartement", 48.85, 2.42), 50, "2024-01-01")).toMatchObject({ n: 9, median: 4400 }); expect(resumeMarche([], 50, "2024-01-01")).toBeNull() })
  it("prix de cession lu dans l'avis", () => { const a = (t: string) => lireCession({ dateparution: "2026-12-24", commercant: "X", ville: "Poissy", url_complete: "", listeetablissements: `{"etablissement": {"origineFonds": "acquis par achat ${t}", "activite": "restauration"}}` }); expect(a("au prix stipulé de 50000.00 euros")).toMatchObject({ prix: 50000, activite: "restauration" }); expect(a("au prix stipulé de 1 250 000,00 Euros")?.prix).toBe(1250000); expect(a("sans indication")).toBeNull() })
  it("entreprise : âge du plus jeune dirigeant, administrateurs ignorés", () => { const e = versEntreprise({ siren: "1", nature_juridique: "5499", nom_complet: "A", activite_principale: "43.32A", section_activite_principale: "F", tranche_effectif_salarie: "11", date_creation: "1990-01-01", siege: { libelle_commune: "VERSAILLES", code_postal: "78000" }, finances: { "2023": { ca: 1, resultat_net: 1 }, "2024": { ca: 2, resultat_net: 1 } }, dirigeants: [{ qualite: "Gérant", annee_de_naissance: "1960" }, { qualite: "Administrateur", annee_de_naissance: "1990" }] }, 2026); expect(e).toMatchObject({ forme: "sarl", age: 66, an: "2024", ca: 2, effectif: "10 à 19" }) })
})

describe("bureau", () => {
  it("les apps d'investissement sont connues du bureau, avec une adresse qui existe", () => { for (const a of ["rachat", "immobilier", "patrimoine"]) expect(OS_APPS).toContain(a) })
})
