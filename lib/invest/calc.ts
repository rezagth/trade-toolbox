/**
 * Calculs des apps d'investissement. Fonctions pures, testées dans tests/invest.test.ts.
 * Fiscalité : règles françaises 2026 simplifiées (constantes ci-dessous). Ce sont des estimations, pas un conseil fiscal.
 */
import type { Actif, Bien, Cible, Classe, Dette, Flux, RegimeId, Reglages } from "./types"

export const FISC = {
  psFoncier: 17.2, psBic: 18.6, isReduit: 15, isSeuil: 42500, isNormal: 25,
  microFoncierMax: 15000, microBicMax: 77700, deficitMax: 10700, pvIr: 19,
}

// ─── Prêts ───────────────────────────────────────────────────────────────────
/** Mensualité d'un prêt amortissable (taux annuel en %). */
export function mensualite(capital: number, taux: number, mois: number): number {
  if (!(capital > 0) || !(mois > 0)) return 0
  const t = taux / 1200
  return t === 0 ? capital / mois : (capital * t) / (1 - (1 + t) ** -mois)
}
export type AnneePret = { interets: number; capital: number; reste: number }
/** Tableau annuel. `differe` : années pendant lesquelles seuls les intérêts sont payés (comprises dans la durée). */
export function pretParAn(capital: number, taux: number, ans: number, differe = 0): AnneePret[] {
  const out: AnneePret[] = [], t = taux / 1200, dm = Math.round(Math.min(differe, Math.max(0, ans - 1 / 12)) * 12), n = Math.round(ans * 12), m = mensualite(capital, taux, n - dm)
  let reste = Math.max(0, capital)
  for (let a = 0; a * 12 < n; a++) {
    let interets = 0, rembourse = 0
    for (let k = a * 12; k < Math.min(n, (a + 1) * 12); k++) { const i = reste * t; interets += i; if (k >= dm) { const c = Math.min(reste, m - i); rembourse += c; reste -= c } }
    out.push({ interets, capital: rembourse, reste: reste < 0.005 ? 0 : reste })
  }
  return out
}
/** Capital restant dû après `mois` mensualités. */
export function resteDu(capital: number, taux: number, ans: number, mois: number): number {
  const n = Math.round(ans * 12), k = Math.max(0, Math.min(n, mois)), t = taux / 1200
  if (!(capital > 0) || k >= n) return 0
  return t === 0 ? capital * (1 - k / n) : capital * (1 + t) ** k - (mensualite(capital, taux, n) * ((1 + t) ** k - 1)) / t
}
/** Mois entiers écoulés entre une date AAAA-MM-JJ et aujourd'hui. */
export function moisDepuis(d: string, now = new Date()): number {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); if (!x) return 0
  return Math.max(0, (now.getFullYear() - +x[1]) * 12 + now.getMonth() + 1 - +x[2] - (now.getDate() < +x[3] ? 1 : 0))
}
/** Taux de rendement interne annuel, en %. null s'il n'existe pas (aucune mise, ou perte totale). */
export function tri(flux: number[]): number | null {
  const van = (r: number) => flux.reduce((s, f, i) => s + f / (1 + r) ** i, 0)
  if (!flux.some((f) => f < 0) || !flux.some((f) => f > 0)) return null
  let a = -0.99, b = 1; while (van(b) > 0 && b < 1000) b *= 2
  if (van(a) * van(b) > 0) return null
  for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (van(a) * van(m) <= 0) b = m; else a = m }
  return ((a + b) / 2) * 100
}
export const impotSocietes = (base: number) => (base <= 0 ? 0 : (Math.min(base, FISC.isSeuil) * FISC.isReduit + Math.max(0, base - FISC.isSeuil) * FISC.isNormal) / 100)
/** Plus grand x de [0, max] pour lequel ok(x) est vrai, ok étant vrai puis faux quand x monte. null si jamais vrai. */
function plafond(ok: (x: number) => boolean, max: number): number | null {
  if (!ok(0)) return null
  if (ok(max)) return max
  let a = 0, b = max; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m }
  return a
}

// ─── Rachat d'entreprise ─────────────────────────────────────────────────────
/** Droits d'enregistrement pour 100 % : fonds de commerce 3 % puis 5 %, parts de SARL 3 % après abattement, actions 0,1 %. */
export function droitsRachat(forme: Cible["forme"], prix: number): number {
  if (forme === "sas") return prix * 0.001
  if (forme === "sarl") return Math.max(0, prix - 23000) * 0.03
  return Math.max(0, Math.min(prix, 200000) - 23000) * 0.03 + Math.max(0, prix - 200000) * 0.05
}
export type AnneeRachat = { an: number; flux: number; banque: number; vendeur: number; service: number; couverture: number | null; reste: number }
export type Rachat = {
  ebeRetraite: number; valeur: number; valeurBas: number; valeurHaut: number; tresoNette: number; multiplePaye: number | null
  droits: number; besoin: number; banque: number; banqueMax: number; manque: number; poche: number; pretPerso: number; partPersonnelle: number
  annees: AnneeRachat[]; couvertureMin: number | null; anneeDure: number | null; cumul: number; margeBaisse: number | null
}
/**
 * Montage complet. L'EBE retraité remplace la rémunération du cédant par la tienne : c'est ce que l'entreprise gagne avec toi aux commandes.
 * Flux disponible = EBE retraité − impôt − investissements. L'impôt déduit les intérêts (holding intégrée ou rachat de fonds).
 * Le prêt d'honneur est personnel : il compte comme de l'argent apporté, et tu le rembourses toi-même.
 */
export function analyseRachat(c: Cible, choc = 0): Rachat {
  const ebeRetraite = c.ebe + c.remuCedant + c.ajust - c.maRemu, titres = c.forme !== "fonds", tresoNette = titres ? c.treso - c.dettes : 0
  const vaut = (m: number) => Math.max(0, ebeRetraite * m + tresoNette)
  const droits = droitsRachat(c.forme, c.prix), besoin = c.prix + c.honoraires + droits + c.fraisMontage + c.tresoDepart
  const banqueMax = (besoin * c.partBanque) / 100, aTrouver = Math.max(0, besoin - c.apport - c.pretHonneur - c.creditVendeur)
  const banque = Math.min(aTrouver, banqueMax), manque = aTrouver - banque
  const B = pretParAn(banque, c.bqTaux, c.bqDuree), V = pretParAn(c.creditVendeur, c.cvTaux, c.cvDuree, c.cvDiffere)
  const plan = (x: number): AnneeRachat[] => Array.from({ length: Math.max(1, Math.ceil(c.bqDuree), Math.ceil(c.cvDuree)) }, (_, i) => {
    const e = ebeRetraite - (c.ebe + c.remuCedant + c.ajust) * x, b = B[i], v = V[i], interets = (b?.interets ?? 0) + (v?.interets ?? 0)
    const flux = e - impotSocietes(e - c.amort - interets) - c.capex, sb = b ? b.interets + b.capital : 0, sv = v ? v.interets + v.capital : 0, service = sb + sv
    return { an: i + 1, flux, banque: sb, vendeur: sv, service, couverture: service > 0 ? flux / service : null, reste: flux - service }
  })
  const annees = plan(choc), dures = annees.filter((a) => a.couverture != null), pire = dures.length ? dures.reduce((a, b) => (b.couverture! < a.couverture! ? b : a)) : null
  const tient = (x: number) => plan(x).every((a) => a.reste >= 0), poche = c.apport + manque
  return {
    ebeRetraite, valeur: vaut(c.multiple), valeurBas: vaut(Math.max(0, c.multiple - 1)), valeurHaut: vaut(c.multiple + 1), tresoNette,
    multiplePaye: ebeRetraite > 0 ? (c.prix - tresoNette) / ebeRetraite : null,
    droits, besoin, banque, banqueMax, manque, poche, pretPerso: c.pretHonneur, partPersonnelle: besoin > 0 ? ((poche + c.pretHonneur) / besoin) * 100 : 0,
    annees, couvertureMin: pire?.couverture ?? null, anneeDure: pire?.an ?? null, cumul: annees.reduce((s, a) => s + a.reste, 0),
    margeBaisse: dures.length && c.ebe > 0 ? plafond(tient, 1) : null,
  }
}
/** Prix maximal que l'entreprise peut rembourser avec une couverture d'au moins `seuil`, en gardant les mêmes parts de financement. */
export function prixMaxFinancable(c: Cible, seuil = 1.25): number | null {
  const r = c.prix > 0 ? c.creditVendeur / c.prix : 0
  return plafond((p) => { const a = analyseRachat({ ...c, prix: p, creditVendeur: p * r }); return a.couvertureMin == null ? a.ebeRetraite > 0 : a.couvertureMin >= seuil }, Math.max(1e6, c.prix * 5, c.ebe * 15))
}
export type Point = { niveau: "bon" | "attention" | "grave"; titre: string; detail: string }
const eur = (v: number) => `${Math.round(v).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} €`
export function pointsRachat(c: Cible, r = analyseRachat(c)): Point[] {
  const P: Point[] = [], add = (niveau: Point["niveau"], titre: string, detail: string) => P.push({ niveau, titre, detail })
  if (!(c.ebe > 0) || !(c.prix > 0)) return P
  if (r.ebeRetraite <= 0) add("grave", "Rien à rembourser avec", "Une fois ta rémunération payée, l'entreprise ne dégage plus rien.")
  if (r.couvertureMin != null) {
    const n = `${r.couvertureMin.toFixed(2).replace(".", ",")} fois`
    if (r.couvertureMin < 1) add("grave", "La dette ne passe pas", `En année ${r.anneeDure}, l'entreprise ne couvre que ${n} les remboursements.`)
    else if (r.couvertureMin < 1.2) add("attention", "Remboursement trop juste", `${n} les remboursements au pire. Les banques veulent en général 1,2 à 1,3.`)
    else add("bon", "La dette passe", `${n} les remboursements dans la pire année.`)
  }
  if (r.manque > 1) add("grave", `Il manque ${eur(r.manque)}`, "Ce montant n'est financé par personne : il sortirait de ta poche.")
  if (r.partPersonnelle < 20) add("attention", "Mise personnelle faible", `Apport et prêt d'honneur font ${Math.round(r.partPersonnelle)} % du besoin. Les banques demandent souvent 20 à 30 %.`)
  if (r.multiplePaye != null) {
    if (r.multiplePaye > c.multiple + 1) add("attention", "Prix élevé", `Tu paies ${r.multiplePaye.toFixed(1).replace(".", ",")} fois le bénéfice d'exploitation, pour un repère de ${c.multiple}.`)
    else if (r.multiplePaye < c.multiple - 1 && r.multiplePaye > 0) add("bon", "Prix bas", "Bonne affaire possible, mais cherche pourquoi : client perdu, litige, matériel usé.")
  }
  if (r.margeBaisse != null) { if (r.margeBaisse < 0.15) add("attention", "Peu de marge d'erreur", `Une baisse de ${Math.round(r.margeBaisse * 100)} % de la rentabilité suffit à bloquer les remboursements.`); else add("bon", "Marge d'erreur correcte", `La rentabilité peut baisser de ${Math.round(r.margeBaisse * 100)} % avant de bloquer les remboursements.`) }
  if (c.premierClient >= 30) add(c.premierClient >= 50 ? "grave" : "attention", "Dépend d'un seul client", `Le premier client pèse ${c.premierClient} % du chiffre d'affaires.`)
  if (c.dependance === 2) add("attention", "Tout repose sur le cédant", "Prévois un accompagnement écrit de 6 à 12 mois et une part du prix payée plus tard.")
  if (c.creditVendeur > 0) add("bon", "Le cédant te suit", "Un crédit-vendeur rassure la banque : le cédant y croit assez pour attendre son argent.")
  const o = { grave: 0, attention: 1, bon: 2 }
  return P.sort((a, b) => o[a.niveau] - o[b.niveau])
}

// ─── Immobilier ──────────────────────────────────────────────────────────────
export const REGIMES: Record<RegimeId, { nom: string; court: string }> = {
  lmnp: { nom: "Meublé au réel (LMNP)", court: "Meublé réel" }, microbic: { nom: "Meublé micro-BIC", court: "Meublé micro" },
  reel: { nom: "Location nue au réel", court: "Nu réel" }, microfoncier: { nom: "Location nue micro-foncier", court: "Nu micro" },
  sciis: { nom: "SCI à l'impôt sur les sociétés", court: "SCI à l'IS" },
}
/** Impôt sur la plus-value d'un particulier. `reintegre` : amortissements LMNP à rajouter au gain. */
export function impotPlusValue(vente: number, achat: number, travaux: number, ans: number, reintegre = 0): number {
  const gain = vente - achat * 1.075 - (ans > 5 ? Math.max(travaux, achat * 0.15) : travaux) + reintegre
  if (gain <= 0) return 0
  const n = Math.floor(ans), ir = n < 6 ? 0 : n >= 22 ? 100 : (n - 5) * 6, ps = n < 6 ? 0 : n >= 30 ? 100 : n >= 22 ? 16 * 1.65 + 1.6 + (n - 22) * 9 : (n - 5) * 1.65
  return gain * (1 - ir / 100) * (FISC.pvIr / 100) + gain * (1 - ps / 100) * (FISC.psFoncier / 100)
}
export type AnneeImmo = { an: number; loyers: number; charges: number; pret: number; impot: number; tresorerie: number; reste: number }
export type ResultatRegime = { regime: RegimeId; possible: boolean; motif?: string; impotMoyen: number; tresorerieMois: number; gainNet: number; tri: number | null; annees: AnneeImmo[]; impotVente: number }
export type BaseImmo = { cout: number; emprunt: number; mensualite: number; loyersAn: number; chargesAn: number; brut: number; net: number; avantImpotMois: number; prixM2: number }
export function baseImmo(b: Bien): BaseImmo {
  const cout = b.prix * (1 + b.notaire / 100) + b.agence + b.travaux + b.meubles, emprunt = Math.max(0, cout - b.apport)
  const m = mensualite(emprunt, b.taux, b.duree * 12) + (emprunt * b.assPret) / 1200
  const loyersAn = b.loyer * 12 * (1 - b.vacance / 100), chargesAn = b.copro * 12 + b.fonciere + b.assurance + (loyersAn * (b.gestion + b.entretien)) / 100
  return { cout, emprunt, mensualite: m, loyersAn, chargesAn, brut: cout ? ((b.loyer * 12) / cout) * 100 : 0, net: cout ? ((loyersAn - chargesAn) / cout) * 100 : 0, avantImpotMois: (loyersAn - chargesAn) / 12 - m, prixM2: b.surface > 0 ? b.prix / b.surface : 0 }
}
/** Projection sur `horizon` ans puis revente, pour un régime fiscal. Loyers et charges montent de 1 % par an, la valeur de `hausse` %. */
export function projette(b: Bien, regime: RegimeId): ResultatRegime {
  const B = baseImmo(b), P = pretParAn(B.emprunt, b.taux, b.duree), N = Math.max(1, Math.round(b.horizon))
  const comptable = regime === "lmnp" ? 500 : regime === "sciis" ? 1300 : 0
  const possible = regime === "microfoncier" ? B.loyersAn <= FISC.microFoncierMax : regime === "microbic" ? B.loyersAn <= FISC.microBicMax : true
  const amortBati = ((b.prix + b.agence) * 0.85) / 30, amort = (a: number) => amortBati + (a <= 10 ? b.travaux / 10 : 0) + (a <= 7 ? b.meubles / 7 : 0)
  const tauxF = (b.tmi + FISC.psFoncier) / 100, tauxB = (b.tmi + FISC.psBic) / 100
  let deficit = 0, stockAmort = 0, amortDeduit = 0, vnc = B.cout
  const annees: AnneeImmo[] = []
  for (let a = 1; a <= N; a++) {
    const k = 1.01 ** (a - 1), loyers = B.loyersAn * k, charges = B.chargesAn * k + comptable, p = P[a - 1], interets = p?.interets ?? 0, assu = p ? (B.emprunt * b.assPret) / 100 : 0, pret = p ? p.interets + p.capital + assu : 0
    let impot = 0
    if (regime === "microfoncier") impot = loyers * 0.7 * tauxF
    else if (regime === "microbic") impot = loyers * 0.5 * tauxB
    else if (regime === "reel") {
      const horsInterets = loyers - charges - (a === 1 ? b.travaux : 0), res = horsInterets - interets - assu
      if (res >= 0) { const u = Math.min(deficit, res); deficit -= u; impot = (res - u) * tauxF }
      else { const surRevenu = Math.min(FISC.deficitMax, Math.max(0, -horsInterets)); impot = (-surRevenu * b.tmi) / 100; deficit += -res - surRevenu }
    } else if (regime === "lmnp") {
      let res = loyers - charges - interets - assu; stockAmort += amort(a)
      if (res < 0) { deficit += -res; res = 0 } else { const u = Math.min(deficit, res); deficit -= u; res -= u }
      const u = Math.min(stockAmort, res); stockAmort -= u; amortDeduit += u; impot = (res - u) * tauxB
    } else {
      const x = amort(a); vnc -= x; const res = loyers - charges - interets - assu - x
      if (res < 0) deficit += -res; else { const u = Math.min(deficit, res); deficit -= u; impot = impotSocietes(res - u) }
    }
    annees.push({ an: a, loyers, charges, pret, impot, tresorerie: loyers - charges - pret - impot, reste: p?.reste ?? 0 })
  }
  const vente = b.prix * (1 + b.hausse / 100) ** N, reste = N >= b.duree ? 0 : annees[N - 1].reste
  const impotVente = regime === "sciis" ? impotSocietes(vente - Math.max(0, vnc) - deficit) : impotPlusValue(vente, b.prix, regime === "reel" ? 0 : b.travaux, N, amortDeduit)
  const sortie = vente - reste - impotVente, cumul = annees.reduce((s, x) => s + x.tresorerie, 0), mise = Math.min(b.apport, B.cout)
  return {
    regime, possible, motif: possible ? undefined : `loyers au-dessus du plafond (${eur(regime === "microfoncier" ? FISC.microFoncierMax : FISC.microBicMax)} par an)`,
    impotMoyen: annees.reduce((s, x) => s + x.impot, 0) / N, tresorerieMois: cumul / N / 12, gainNet: cumul + sortie - mise,
    tri: tri([-mise, ...annees.map((x, i) => x.tresorerie + (i === N - 1 ? sortie : 0))]), annees, impotVente,
  }
}
/** Prix d'achat maximal pour que le bien se paie tout seul (trésorerie moyenne après impôt nulle), avec le même apport. */
export const prixEquilibre = (b: Bien): number | null => plafond((p) => projette({ ...b, prix: p }, b.regime).tresorerieMois >= 0, Math.max(500000, b.prix * 3))
/** Interdictions de louer selon le DPE (loi Climat, métropole). */
export function alerteDpe(d: string): string | null {
  return d === "G" ? "Classé G : interdit à la location depuis 2025." : d === "F" ? "Classé F : interdit à la location à partir de 2028." : d === "E" ? "Classé E : interdit à la location à partir de 2034." : null
}
export function pointsImmo(b: Bien): Point[] {
  const P: Point[] = [], add = (niveau: Point["niveau"], titre: string, detail: string) => P.push({ niveau, titre, detail })
  if (!(b.prix > 0) || !(b.loyer > 0)) return P
  const B = baseImmo(b), r = projette(b, b.regime), t = Math.round(r.tresorerieMois)
  if (t < -150) add("grave", `Tu ajoutes ${eur(-t)} par mois`, "Le loyer ne couvre pas le crédit, les charges et l'impôt."); else if (t < 0) add("attention", `Tu ajoutes ${eur(-t)} par mois`, "Effort léger, à compter dans ton budget."); else add("bon", `Il te reste ${eur(t)} par mois`, "Après crédit, charges et impôt, en moyenne.")
  if (b.marcheM2 && b.surface > 0) { const e = (B.prixM2 / b.marcheM2 - 1) * 100; if (e > 10) add("attention", `${Math.round(e)} % au-dessus du quartier`, `${eur(B.prixM2)} par m², contre ${eur(b.marcheM2)} pour les ventes proches.`); else if (e < -10) add("bon", `${Math.round(-e)} % sous le quartier`, `${eur(B.prixM2)} par m², contre ${eur(b.marcheM2)}. Vérifie l'état et la copropriété.`); else add("bon", "Au prix du quartier", `${eur(B.prixM2)} par m², contre ${eur(b.marcheM2)}.`) }
  if (b.loyerM2 && b.surface > 0) { const max = b.loyerM2 * b.surface * (b.regime === "lmnp" || b.regime === "microbic" ? 1.15 : 1); if (b.loyer > max * 1.1) add("attention", "Loyer optimiste", `Les annonces de la commune donnent plutôt ${eur(max)} par mois, charges comprises.`) }
  const d = alerteDpe(b.dpe); if (d) add(b.dpe === "G" ? "grave" : "attention", "Énergie", d)
  if (b.duree > 25) add("attention", "Crédit trop long", "Les banques s'arrêtent en général à 25 ans.")
  if (B.net < b.taux) add("attention", "Rendement sous le taux du crédit", `Le bien rapporte ${B.net.toFixed(1).replace(".", ",")} % net, le crédit coûte ${String(b.taux).replace(".", ",")} %.`)
  const o = { grave: 0, attention: 1, bon: 2 }; return P.sort((x, y) => o[x.niveau] - o[y.niveau])
}
export const mediane = (x: number[]): number | null => { if (!x.length) return null; const s = [...x].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export const quantile = (x: number[], q: number): number | null => { if (!x.length) return null; const s = [...x].sort((a, b) => a - b), p = (s.length - 1) * q, i = Math.floor(p); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (p - i) }

// ─── Patrimoine ──────────────────────────────────────────────────────────────
export const parMois = (f: Flux) => f.montant / (f.rythme === "mois" ? 1 : f.rythme === "trimestre" ? 3 : 12)
export type Bilan = { actifs: number; dettes: number; net: number; parClasse: Record<Classe, number>; revenus: number; depenses: number; credits: number; epargne: number; cash: number; reserve: number; investissable: number; moisDeReserve: number | null; taux: number | null }
export function bilan(actifs: Actif[], dettes: Dette[], flux: Flux[], reg: Reglages): Bilan {
  const parClasse: Record<Classe, number> = { cash: 0, bourse: 0, immo: 0, entreprise: 0, trading: 0, crypto: 0, autre: 0 }
  for (const a of actifs) parClasse[a.classe] += a.valeur
  const A = actifs.reduce((s, a) => s + a.valeur, 0), D = dettes.reduce((s, d) => s + d.reste, 0), som = (s: Flux["sens"]) => flux.filter((f) => f.sens === s).reduce((t, f) => t + parMois(f), 0)
  const revenus = som("revenu"), depenses = som("depense"), credits = dettes.reduce((s, d) => s + (d.reste > 0 ? d.mensualite : 0), 0), sorties = depenses + credits, reserve = sorties * reg.reserve
  return { actifs: A, dettes: D, net: A - D, parClasse, revenus, depenses, credits, epargne: revenus - sorties, cash: parClasse.cash, reserve, investissable: Math.max(0, parClasse.cash - reserve), moisDeReserve: sorties > 0 ? parClasse.cash / sorties : null, taux: revenus > 0 ? (credits / revenus) * 100 : null }
}
/** Écart à la répartition voulue, et classe qui manque le plus : là où devrait aller le prochain euro. */
export function repartition(b: Bilan, cibles: Reglages["cibles"]) {
  const total = Object.values(cibles).reduce((s, x) => s + (x ?? 0), 0) || 1
  const lignes = (Object.keys(b.parClasse) as Classe[]).map((classe) => { const part = b.actifs > 0 ? (b.parClasse[classe] / b.actifs) * 100 : 0, cible = ((cibles[classe] ?? 0) / total) * 100; return { classe, valeur: b.parClasse[classe], part, cible, ecart: part - cible } }).filter((l) => l.valeur > 0 || l.cible > 0)
  const manque = [...lignes].filter((l) => l.cible > 0).sort((x, y) => x.ecart - y.ecart)[0]
  return { lignes, prochain: manque && manque.ecart < -0.5 ? manque.classe : null }
}
/** Valeur nette projetée par an : l'épargne est placée chaque mois au rendement annuel indiqué. */
export function projection(net: number, epargneMois: number, rendement: number, ans: number): number[] {
  const r = (1 + rendement / 100) ** (1 / 12) - 1, out = [net]; let v = net
  for (let a = 0; a < ans; a++) { for (let k = 0; k < 12; k++) v = v * (1 + r) + epargneMois; out.push(v) }
  return out
}
/** Baisses types par classe, en %. Ordres de grandeur de crises passées, pas des prévisions. */
export const CRISES: { nom: string; choc: Partial<Record<Classe, number>> }[] = [
  { nom: "Krach boursier", choc: { bourse: -40, crypto: -70, trading: -20, entreprise: -15 } },
  { nom: "Immobilier en baisse", choc: { immo: -20, entreprise: -5 } },
  { nom: "Récession longue", choc: { bourse: -30, immo: -10, entreprise: -40, crypto: -60, trading: -15 } },
]
export const encaisse = (b: Bilan, choc: Partial<Record<Classe, number>>) => (Object.keys(b.parClasse) as Classe[]).reduce((s, c) => s + (b.parClasse[c] * (choc[c] ?? 0)) / 100, 0)

/** Projets déjà réalisés dans Immobilier et Rachat : ils entrent dans le patrimoine sans ressaisie. */
export function depuisProjets(biens: Bien[], cibles: Cible[], now = new Date()): { actifs: Actif[]; dettes: Dette[]; flux: Flux[] } {
  const actifs: Actif[] = [], dettes: Dette[] = [], flux: Flux[] = []
  for (const b of biens) if (b.statut === "achete") {
    const B = baseImmo(b), m = moisDepuis(b.achat, now), reste = resteDu(B.emprunt, b.taux, b.duree, m)
    actifs.push({ id: `bien:${b.id}`, nom: b.nom, classe: "immo", valeur: b.prix, maj: b.achat })
    if (b.loyer > 0) flux.push({ id: `bien:${b.id}`, nom: `Loyers ${b.nom}, charges payées`, sens: "revenu", montant: (B.loyersAn - B.chargesAn) / 12, rythme: "mois" })
    if (reste > 0) dettes.push({ id: `bien:${b.id}`, nom: `Crédit ${b.nom}`, reste, taux: b.taux, mensualite: B.mensualite, fin: "" })
  }
  for (const c of cibles) if (c.etape === "reprise") {
    const r = analyseRachat(c), m = moisDepuis(c.signature, now), rb = resteDu(r.banque, c.bqTaux, c.bqDuree, m), dm = Math.round(c.cvDiffere * 12), rv = m <= dm ? c.creditVendeur : resteDu(c.creditVendeur, c.cvTaux, c.cvDuree - c.cvDiffere, m - dm)
    // La dette de reprise est payée par l'entreprise : mensualité nulle dans ton budget personnel
    actifs.push({ id: `cible:${c.id}`, nom: c.nom, classe: "entreprise", valeur: c.prix, maj: c.signature })
    if (rb + rv > 0) dettes.push({ id: `cible:${c.id}`, nom: `Dette de reprise ${c.nom} (payée par l'entreprise)`, reste: rb + rv, taux: c.bqTaux, mensualite: 0, fin: "" })
  }
  return { actifs, dettes, flux }
}
