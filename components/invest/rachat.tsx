"use client"

/** Rachat d'entreprise : trouver des sociétés à reprendre, évaluer, monter le financement, suivre jusqu'à la signature. */
import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ExternalLink, FileDown, Handshake, Plus, Receipt, Search, SquareKanban } from "lucide-react"
import { analyseRachat, bilan, depuisProjets, pointsRachat, prixMaxFinancable, mediane, quantile, type Rachat } from "@/lib/invest/calc"
import { annoncesLegales, cessions, chercheEntreprises, EFFECTIFS, SECTIONS, type Annonce, type Cession, type Entreprise, type Recherche } from "@/lib/invest/sources"
import { cibleVide, ETAPES, reglagesDefaut, type Cible, type Etape } from "@/lib/invest/types"
import { Card, Empty, Seg } from "@/components/journal/ui"
import { Attente, aujourdhui, Cadre, Choix, court, dateFr, eur, eurS, Ligne, nb, Nombre, pc, Points, Suppr, Texte, useAppel, useFiches, useVue, type Fiches } from "./kit"

const ECRANS = { cibles: { nom: "Mes cibles", icone: SquareKanban }, chercher: { nom: "Trouver une entreprise", icone: Search }, prix: { nom: "Prix payés ailleurs", icone: Receipt } }
const CONTROLES: [string, string][] = [
  ["bilans", "3 derniers bilans et comptes de résultat reçus"], ["liasse", "Chiffres recoupés avec les liasses fiscales et relevés de banque"], ["clients", "Liste des 10 premiers clients avec leur part du chiffre d'affaires"], ["contrats", "Contrats clients : durée, et clause en cas de changement de propriétaire"],
  ["salaries", "Salariés : contrats, ancienneté, congés dus, litiges, personnes clés"], ["bail", "Bail des locaux : loyer, durée restante, accord du propriétaire"], ["dettes", "Dettes, cautions et nantissements vérifiés au greffe"], ["fiscal", "Attestations fiscale et Urssaf à jour"],
  ["materiel", "État du matériel et investissements à prévoir"], ["licences", "Licences, assurances et agréments transmissibles"], ["infoSalaries", "Salariés informés de la vente (obligatoire sous 250 salariés)"], ["garantie", "Garantie d'actif et de passif négociée par écrit"], ["accompagnement", "Accompagnement du cédant et clause de non-concurrence écrits"], ["comptable", "Dossier relu par un expert-comptable"],
]

export function RachatApp() {
  const F = useFiches(), { vue, id, va } = useVue("cibles"), c = F.data?.cible.find((x) => x.id === id) ?? null, fiche = vue === "fiche"
  const nouvelle = (p: Partial<Cible> = {}) => { const x = cibleVide(p); F.pose("cible", x); va(`fiche/${x.id}`) }
  const FF = F as Fiches
  return (
    <Cadre nom="Rachat" icone={Handshake} ecrans={ECRANS} vue={fiche ? "cibles" : vue} va={va} F={F} titre={fiche ? c?.nom || "Entreprise" : ECRANS[vue as keyof typeof ECRANS]?.nom ?? "Mes cibles"}
      actions={fiche ? <button className="j-btn" onClick={() => va("cibles")}><ArrowLeft size={15} />Mes cibles</button> : <button className="j-btn pri" onClick={() => nouvelle()} disabled={!F.data}><Plus size={15} />Ajouter une entreprise</button>}>
      {fiche ? (c ? <FicheCible key={c.id} F={FF} c={c} fini={() => va("cibles")} /> : <Empty>Cette fiche n&apos;existe plus.</Empty>) : vue === "chercher" ? <Chercher F={FF} ajoute={nouvelle} ouvre={(i) => va(`fiche/${i}`)} /> : vue === "prix" ? <Prix /> : <Tableau F={FF} va={va} />}
    </Cadre>
  )
}

// ─── Mes cibles ──────────────────────────────────────────────────────────────
function Tableau({ F, va }: { F: Fiches; va: (v: string) => void }) {
  const [ecartees, setE] = useState(false), l = F.data.cible, auj = aujourdhui(), actives = l.filter((c) => c.etape !== "ecartee"), etapes = (Object.keys(ETAPES) as Etape[]).filter((e) => e !== "ecartee" || ecartees)
  const agenda = actives.filter((c) => c.action || c.echeance).sort((a, b) => (a.echeance || "9") .localeCompare(b.echeance || "9")).slice(0, 6)
  if (!l.length) return <Empty><b style={{ color: "var(--text)", fontSize: 16 }}>Commence par trouver des entreprises</b><br />L&apos;app cherche dans le registre officiel, par secteur, taille et âge du dirigeant.<br /><button className="j-btn pri" style={{ marginTop: 14 }} onClick={() => va("chercher")}><Search size={15} />Trouver une entreprise</button></Empty>
  return (
    <div className="j-col" style={{ gap: 16 }}>
      {!!agenda.length && <Card title="À faire ensuite">{agenda.map((c) => <button key={c.id} style={{ width: "100%" }} onClick={() => va(`fiche/${c.id}`)}><Ligne n={<><b style={{ color: "var(--text)", fontWeight: 600 }}>{c.nom}</b>{c.action ? ` · ${c.action}` : ""}</>} v={c.echeance ? dateFr(c.echeance) : "sans date"} cls={c.echeance && c.echeance < auj ? "j-down" : ""} /></button>)}</Card>}
      <div className="iv-col">{etapes.map((e) => { const x = l.filter((c) => c.etape === e); return <section key={e}><h3>{ETAPES[e]}<em>{x.length}</em></h3>{x.map((c) => { const r = analyseRachat(c), ok = c.ebe > 0 && c.prix > 0; return <button key={c.id} className="iv-fiche" onClick={() => va(`fiche/${c.id}`)}><b>{c.nom}</b><small>{[c.ville, c.ca ? `CA ${court(c.ca)}` : ""].filter(Boolean).join(" · ") || "À compléter"}</small>{ok ? <em className={r.couvertureMin == null || r.couvertureMin >= 1.2 ? "j-up" : r.couvertureMin >= 1 ? "j-warn" : "j-down"}>{court(c.prix)} · poche {eur(r.poche)}</em> : <em className="j-dim">Chiffres à saisir</em>}</button> })}</section> })}</div>
      {l.some((c) => c.etape === "ecartee") && <button className="j-btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setE(!ecartees)}>{ecartees ? "Masquer" : "Voir"} les écartées</button>}
    </div>
  )
}

// ─── Trouver une entreprise ──────────────────────────────────────────────────
const DEPART: Recherche = { texte: "", departement: "78", section: "F", effectif: "", caMin: 500000, caMax: 5000000, ageMin: 60, page: 1 }
function Chercher({ F, ajoute, ouvre }: { F: Fiches; ajoute: (p: Partial<Cible>) => void; ouvre: (id: string) => void }) {
  const [q, setQ] = useState<Recherche>(DEPART), a = useAppel<{ total: number; pages: number; liste: Entreprise[] }>(), m = (p: Partial<Recherche>) => setQ((x) => ({ ...x, ...p }))
  const go = (page: number) => { m({ page }); void a.lance(() => chercheEntreprises({ ...q, page })) }
  const suivies = useMemo(() => new Map(F.data.cible.filter((c) => c.siren).map((c) => [c.siren, c.id])), [F.data.cible])
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <Card title="Quelles entreprises ?" sub="Registre officiel des entreprises françaises. Un dirigeant de 60 ans ou plus veut souvent dire qu'une transmission approche, même sans annonce.">
        <form onSubmit={(e) => { e.preventDefault(); go(1) }}>
          <div className="j-form">
            <Choix label="Secteur" v={q.section} pose={(section) => m({ section })} options={[["", "Tous"], ...Object.entries(SECTIONS)] as [string, string][]} />
            <Texte label="Départements" v={q.departement} pose={(departement) => m({ departement })} placeholder="75, 78, 92" />
            <Choix label="Taille" v={q.effectif} pose={(effectif) => m({ effectif })} options={[["", "Toutes"], ...Object.entries(EFFECTIFS).sort((x, y) => x[0].localeCompare(y[0]))] as [string, string][]} />
            <Nombre label="Âge du dirigeant, au moins" v={q.ageMin} pose={(ageMin) => m({ ageMin })} u="ans" />
            <Nombre label="Chiffre d'affaires, de" v={q.caMin} pose={(caMin) => m({ caMin })} />
            <Nombre label="à" v={q.caMax} pose={(caMax) => m({ caMax })} />
            <Texte label="Nom ou mot (facultatif)" v={q.texte} pose={(texte) => m({ texte })} placeholder="menuiserie" />
          </div>
          <button className="j-btn pri" style={{ marginTop: 14 }} disabled={a.attend}><Search size={15} />Chercher</button>
        </form>
      </Card>
      <Attente a={a} texte="Recherche dans le registre…" />
      {a.v && !a.attend && (a.v.liste.length ? <Card title={`${a.v.total >= 10000 ? "Plus de 10 000" : a.v.total.toLocaleString("fr-FR")} entreprise${a.v.total > 1 ? "s" : ""}`} sub="Seules les sociétés qui publient leurs comptes ont un chiffre d'affaires. L'âge est celui du plus jeune dirigeant connu. Une entreprise peut avoir son siège ailleurs et un simple établissement dans le département.">
        <div className="j-scroll"><table className="iv-t"><thead><tr><th>Entreprise</th><th>Secteur</th><th>Salariés</th><th className="r">Chiffre d&apos;affaires</th><th className="r">Résultat net</th><th className="r">Dirigeant</th><th /></tr></thead><tbody>
          {a.v.liste.map((e) => { const s = suivies.get(e.siren); return <tr key={e.siren}><td className="t"><b>{e.nom}</b><br /><span className="j-dim">{e.ville}{e.creation && ` · créée en ${e.creation}`}</span></td><td className="t">{e.section || e.ape}</td><td>{e.effectif}</td><td className="r">{court(e.ca)}{e.an && <span className="j-dim"> ({e.an})</span>}</td><td className={`r ${e.resultat != null && e.resultat < 0 ? "j-down" : ""}`}>{court(e.resultat)}</td><td className="r">{e.age != null ? `${e.age} ans` : "—"}</td>
            <td className="r"><span className="j-flex" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}><a className="j-btn sm" href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${e.siren}`} target="_blank" rel="noopener" aria-label={`Fiche officielle de ${e.nom}`} title="Fiche officielle"><ExternalLink size={14} /></a>{s ? <button className="j-btn sm" onClick={() => ouvre(s)}>Voir ma fiche</button> : <button className="j-btn sm pri" onClick={() => ajoute({ nom: e.nom, siren: e.siren, ville: e.ville, activite: e.section, ca: e.ca ?? 0, forme: e.forme, lien: `https://annuaire-entreprises.data.gouv.fr/entreprise/${e.siren}` })}><Plus size={14} />Suivre</button>}</span></td></tr> })}
        </tbody></table></div>
        {a.v.pages > 1 && <div className="j-flex" style={{ marginTop: 14 }}><button className="j-btn sm" disabled={q.page <= 1} onClick={() => go(q.page - 1)}>Page précédente</button><span className="j-sub">Page {q.page} sur {a.v.pages}</span><button className="j-btn sm" disabled={q.page >= a.v.pages} onClick={() => go(q.page + 1)}>Page suivante</button></div>}
      </Card> : <Empty>Aucune entreprise ne correspond. Élargis le chiffre d&apos;affaires, l&apos;âge ou le département.</Empty>)}
    </div>
  )
}

// ─── Prix payés ailleurs ─────────────────────────────────────────────────────
function Prix() {
  const [mot, setMot] = useState(""), [dep, setDep] = useState(""), a = useAppel<Cession[]>(), p = a.v?.map((x) => x.prix) ?? []
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <Card title="À quel prix se vendent les fonds comparables ?" sub="Prix publiés dans les annonces légales (BODACC), sur trois ans. Ce sont des ventes de fonds de commerce : le prix des actions ou parts d'une société n'est presque jamais publié.">
        <form onSubmit={(e) => { e.preventDefault(); if (mot.trim()) void a.lance(() => cessions(mot, dep)) }}><div className="j-form"><Texte label="Activité" v={mot} pose={setMot} placeholder="menuiserie, transport, sécurité" /><Texte label="Département (vide = France)" v={dep} pose={setDep} /></div><button className="j-btn pri" style={{ marginTop: 14 }} disabled={a.attend || !mot.trim()}><Search size={15} />Chercher les prix</button></form>
      </Card>
      <Attente a={a} texte="Lecture des annonces légales…" />
      {a.v && !a.attend && (a.v.length ? <>
        <div className="j-kpis"><section className="j-card"><div className="j-lb">Prix médian</div><div className="j-big">{eur(mediane(p))}</div><div className="j-sub">{p.length} vente{p.length > 1 ? "s" : ""}</div></section><section className="j-card"><div className="j-lb">La moitié se vend entre</div><div className="j-big">{court(quantile(p, 0.25))} et {court(quantile(p, 0.75))}</div></section></div>
        <Card title="Ventes récentes"><div className="j-scroll"><table className="iv-t"><thead><tr><th>Date</th><th>Activité</th><th>Ville</th><th className="r">Prix</th><th /></tr></thead><tbody>{a.v.slice(0, 40).map((x, i) => <tr key={i}><td style={{ whiteSpace: "nowrap" }}>{dateFr(x.date)}</td><td className="t">{x.activite.length > 150 ? `${x.activite.slice(0, 150)}…` : x.activite || "non précisée"}</td><td>{x.ville}</td><td className="r"><b>{eur(x.prix)}</b></td><td className="r"><a href={x.lien} target="_blank" rel="noopener" aria-label={`Annonce officielle, ${x.ville}, ${eur(x.prix)}`}><ExternalLink size={14} /></a></td></tr>)}</tbody></table></div></Card>
      </> : <Empty>Aucun prix publié pour cette recherche. Essaie un mot plus large ou vide le département.</Empty>)}
    </div>
  )
}

// ─── Fiche ───────────────────────────────────────────────────────────────────
const ONGLETS: [string, string][] = [["chiffres", "Chiffres"], ["financement", "Financement"], ["verif", "Vérifications"], ["suivi", "Suivi"]]
function FicheCible({ F, c, fini }: { F: Fiches; c: Cible; fini: () => void }) {
  const [o, setO] = useState("chiffres"), m = (p: Partial<Cible>) => F.pose("cible", { ...c, ...p }), r = useMemo(() => analyseRachat(c), [c]), P = useMemo(() => pointsRachat(c, r), [c, r]), max = useMemo(() => (r.ebeRetraite > 0 ? prixMaxFinancable(c) : null), [c, r]), pret = c.ebe > 0 && c.prix > 0
  const dispo = useMemo(() => { const p = depuisProjets(F.data.bien, F.data.cible); return bilan([...F.data.actif, ...p.actifs], [...F.data.dette, ...p.dettes], [...F.data.flux, ...p.flux], F.data.reglages[0] ?? reglagesDefaut).investissable }, [F.data])
  const pire = P[0]?.niveau, faits = CONTROLES.filter(([k]) => c.controles[k]).length
  return (
    <div className="j-col" style={{ gap: 16 }}>
      {pret ? <section className="iv-rep" data-n={pire}>
        <small>{pire === "grave" ? "En l'état, ce montage ne tient pas" : pire === "attention" ? "Faisable, avec des points à régler" : "Montage solide"}</small>
        <b>{r.poche < 1 ? "Aucun argent ne sort de ta poche" : `${eur(r.poche)} sortent de ta poche`}</b>
        <p>{r.pretPerso > 0 ? `Plus ${eur(r.pretPerso)} de prêt d'honneur, que tu rembourses toi-même. ` : ""}{max != null && max > 0 ? `Avec ce type de financement, l'entreprise peut supporter un prix d'environ ${court(max)}.` : ""}</p>
        <div className="iv-chiffres"><div><span>Bénéfice d&apos;exploitation avec toi</span><b>{eur(r.ebeRetraite)}</b></div><div><span>Valeur estimée</span><b>{court(r.valeurBas)} à {court(r.valeurHaut)}</b></div><div><span>Prix demandé</span><b>{court(c.prix)}</b></div><div><span>Couverture des remboursements</span><b>{r.couvertureMin == null ? "sans dette" : `${nb(r.couvertureMin, 2)} fois`}</b></div></div>
      </section> : <Empty>Renseigne au moins le <b>bénéfice d&apos;exploitation (EBE)</b> et le <b>prix demandé</b> : la réponse s&apos;affiche ici.</Empty>}
      <div className="j-between"><Seg label="Partie de la fiche" value={o} options={ONGLETS} onChange={setO} />{pret && <button className="j-btn" onClick={() => void dossierPdf(c, r)}><FileDown size={15} />Dossier pour la banque (PDF)</button>}</div>
      <div className="iv-2">
        <div>
          {o === "chiffres" && <>
            <Card title="L'entreprise"><div className="j-form"><Texte label="Nom" v={c.nom} pose={(nom) => m({ nom })} /><Texte label="Ville" v={c.ville} pose={(ville) => m({ ville })} /><Texte label="Activité" v={c.activite} pose={(activite) => m({ activite })} /><Texte label="SIREN" v={c.siren} pose={(x) => m({ siren: x.replace(/\D/g, "").slice(0, 9) })} /><Nombre label="Salariés" v={c.effectif} pose={(effectif) => m({ effectif })} u="pers." /><Choix label="Ce que tu achètes" v={c.forme} pose={(forme) => m({ forme })} options={[["sas", "Les actions (SAS, SA)"], ["sarl", "Les parts (SARL)"], ["fonds", "Le fonds de commerce"]]} /></div></Card>
            <Card title="Ce qu'elle gagne" sub="Dernier bilan, ou moyenne des trois derniers s'ils varient beaucoup."><div className="j-form"><Nombre label="Chiffre d'affaires" v={c.ca} pose={(ca) => m({ ca })} /><Nombre label="Bénéfice d'exploitation (EBE)" v={c.ebe} pose={(ebe) => m({ ebe })} min={-1e9} aide="Excédent brut d'exploitation, sur le compte de résultat" /><Nombre label="Coût annuel du dirigeant actuel" v={c.remuCedant} pose={(remuCedant) => m({ remuCedant })} aide="Salaire et charges déjà déduits de l'EBE" /><Nombre label="Ta rémunération, coût annuel" v={c.maRemu} pose={(maRemu) => m({ maRemu })} aide="Charges comprises" /><Nombre label="Corrections" v={c.ajust} pose={(ajust) => m({ ajust })} min={-1e9} aide="Dépenses personnelles du cédant (+), loyer anormalement bas (−)" /><Nombre label="Investissements par an" v={c.capex} pose={(capex) => m({ capex })} aide="Véhicules, machines à renouveler" /><Nombre label="Amortissements par an" v={c.amort} pose={(amort) => m({ amort })} /></div></Card>
            <Card title="Ce qu'elle vaut"><div className="j-form"><Nombre label="Repère de prix" v={c.multiple} pose={(multiple) => m({ multiple })} u="× EBE" aide="Souvent 3 à 5 pour une petite PME. À caler avec un expert-comptable." />{c.forme !== "fonds" && <><Nombre label="Trésorerie de l'entreprise" v={c.treso} pose={(treso) => m({ treso })} /><Nombre label="Dettes de l'entreprise" v={c.dettes} pose={(dettes) => m({ dettes })} /></>}<Nombre label="Prix demandé" v={c.prix} pose={(prix) => m({ prix })} /><Nombre label="Part du premier client" v={c.premierClient} pose={(x) => m({ premierClient: Math.min(100, x) })} u="%" /><Choix label="Dépendance au cédant" v={String(c.dependance) as "0" | "1" | "2"} pose={(x) => m({ dependance: +x as 0 | 1 | 2 })} options={[["0", "Faible, l'équipe tourne seule"], ["1", "Moyenne"], ["2", "Forte, tout passe par lui"]]} /></div></Card>
          </>}
          {o === "financement" && <>
            <Card title="Ce qu'il faut réunir"><div className="j-form"><Nombre label="Prix d'achat" v={c.prix} pose={(prix) => m({ prix })} /><Nombre label="Honoraires d'intermédiaire" v={c.honoraires} pose={(honoraires) => m({ honoraires })} /><Nombre label="Audit, actes, frais de dossier" v={c.fraisMontage} pose={(fraisMontage) => m({ fraisMontage })} /><Nombre label="Trésorerie de départ" v={c.tresoDepart} pose={(tresoDepart) => m({ tresoDepart })} aide="Pour payer les salaires avant les premiers encaissements" /></div></Card>
            <Card title="Qui paie quoi" sub={dispo > 0 ? `D'après ton Patrimoine, tu peux investir ${eur(dispo)} sans toucher à ta réserve.` : "Remplis l'app Patrimoine pour voir ici ce que tu peux investir."}><div className="j-form"><Nombre label="Ton argent" v={c.apport} pose={(apport) => m({ apport })} /><Nombre label="Prêt d'honneur" v={c.pretHonneur} pose={(pretHonneur) => m({ pretHonneur })} aide="Initiative France, Réseau Entreprendre : à taux zéro, mais à ton nom" /><Nombre label="Crédit-vendeur" v={c.creditVendeur} pose={(creditVendeur) => m({ creditVendeur })} aide="Part du prix que le cédant accepte de toucher plus tard" /><Nombre label="Taux du crédit-vendeur" v={c.cvTaux} pose={(cvTaux) => m({ cvTaux })} u="%" /><Nombre label="Durée du crédit-vendeur" v={c.cvDuree} pose={(x) => m({ cvDuree: Math.min(15, x) })} u="ans" /><Nombre label="Dont années sans rembourser" v={c.cvDiffere} pose={(x) => m({ cvDiffere: Math.min(10, x) })} u="ans" /><Nombre label="Part maximale de la banque" v={c.partBanque} pose={(x) => m({ partBanque: Math.min(100, x) })} u="%" aide="Souvent 70 à 80 % du besoin, et la banque peut demander ta caution personnelle" /><Nombre label="Taux du prêt bancaire" v={c.bqTaux} pose={(bqTaux) => m({ bqTaux })} u="%" /><Nombre label="Durée du prêt bancaire" v={c.bqDuree} pose={(x) => m({ bqDuree: Math.min(15, x) })} u="ans" aide="7 ans en général" /></div></Card>
          </>}
          {o === "verif" && <><Legal c={c} /><Card title="À vérifier avant de signer" right={<span className="j-sub">{faits} sur {CONTROLES.length}</span>}>{CONTROLES.map(([k, t]) => <label key={k} className="iv-coche" data-on={c.controles[k] ? "1" : "0"}><input type="checkbox" checked={!!c.controles[k]} onChange={(e) => m({ controles: { ...c.controles, [k]: e.target.checked } })} /><span>{t}</span></label>)}</Card></>}
          {o === "suivi" && <Card title="Où en es-tu ?"><div className="j-form"><Choix label="Étape" v={c.etape} pose={(etape) => m({ etape, ...(etape === "reprise" && !c.signature ? { signature: aujourdhui() } : {}) })} options={Object.entries(ETAPES) as [Etape, string][]} />{c.etape === "reprise" && <Texte label="Date de signature" type="date" v={c.signature} pose={(signature) => m({ signature })} />}<Texte label="Prochaine action" v={c.action} pose={(action) => m({ action })} placeholder="Envoyer la lettre d'intention" /><Texte label="Pour le" type="date" v={c.echeance} pose={(echeance) => m({ echeance })} /><Texte label="Lien de l'annonce" v={c.lien} pose={(lien) => m({ lien })} /></div>{/^https?:\/\//.test(c.lien) && <a className="j-btn sm" style={{ marginTop: 12 }} href={c.lien} target="_blank" rel="noopener"><ExternalLink size={14} />Ouvrir le lien</a>}<label className="j-field" style={{ marginTop: 14 }}><span>Notes</span><textarea value={c.note} maxLength={8000} rows={7} onChange={(e) => m({ note: e.target.value })} /></label><div style={{ marginTop: 14 }}><Suppr quoi="cette entreprise" f={() => { F.ote("cible", c.id); fini() }} /></div></Card>}
        </div>
        <div className="iv-fixe">
          {pret && <><Card title="Ce que j'en pense"><Points l={P} /></Card><Montage c={c} r={r} /><Annees r={r} /><Chocs c={c} /></>}
        </div>
      </div>
      <p className="j-note">Estimations avec les règles fiscales 2026 simplifiées. Un expert-comptable doit valider les chiffres et le montage avant toute offre ferme.</p>
    </div>
  )
}
function Montage({ c, r }: { c: Cible; r: Rachat }) {
  const S = [["Ton argent", c.apport, "#86c5ee"], ["Prêt d'honneur", c.pretHonneur, "#a995e8"], ["Crédit-vendeur", c.creditVendeur, "#f0c36c"], ["Banque", r.banque, "#5fdcae"], ["Manque", r.manque, "#ff8f8f"]].filter((x) => (x[1] as number) > 0.5) as [string, number, string][]
  return <Card title={`Besoin total : ${eur(r.besoin)}`} sub={`Dont ${eur(r.droits)} de droits d'enregistrement`}><div className="iv-pile" role="img" aria-label={S.map(([n, v]) => `${n} ${eur(v)}`).join(", ")}>{S.map(([n, v, k]) => <i key={n} style={{ flex: v, background: k }} />)}</div><div className="iv-leg">{S.map(([n, v, k]) => <span key={n}><i style={{ background: k }} />{n} <b>{eur(v)}</b></span>)}</div></Card>
}
function Annees({ r }: { r: Rachat }) {
  const max = Math.max(1, ...r.annees.flatMap((a) => [a.flux, a.service]))
  return <Card title="Année par année" sub="En vert, ce que l'entreprise dégage. En jaune, ce qu'elle rembourse."><div className="iv-ann">{r.annees.map((a) => <div key={a.an} title={`Année ${a.an} : dégage ${eur(a.flux)}, rembourse ${eur(a.service)}, reste ${eurS(a.reste)}`}><span><u style={{ height: `${Math.max(0, a.flux / max) * 100}%` }} /><i style={{ height: `${(a.service / max) * 100}%`, background: a.reste < 0 ? "#ff8f8f" : undefined }} /></span><small>An {a.an}</small></div>)}</div><div style={{ marginTop: 10 }}><Ligne n="Reste dans l'entreprise, au total" v={eurS(r.cumul)} cls={r.cumul >= 0 ? "j-up" : "j-down"} t /></div></Card>
}
function Chocs({ c }: { c: Cible }) {
  return <Card title="Et si ça va moins bien ?">{[0.1, 0.2, 0.3].map((x) => { const r = analyseRachat(c, x), b = Math.min(...r.annees.map((a) => a.reste)); return <Ligne key={x} n={`Rentabilité en baisse de ${x * 100} %`} v={b >= 0 ? "Ça tient" : `Il manque ${eur(-b)} dans l'année`} cls={b >= 0 ? "j-up" : "j-down"} /> })}</Card>
}
function Legal({ c }: { c: Cible }) {
  const a = useAppel<Annonce[]>(), { lance } = a, ok = /^\d{9}$/.test(c.siren)
  useEffect(() => { if (ok) void lance(() => annoncesLegales(c.siren)) }, [c.siren, ok, lance])
  const g = a.v?.filter((x) => x.grave) ?? []
  return <Card title="Passé officiel de la société" sub="Annonces légales publiées au BODACC.">{!ok ? <p className="j-note">Ajoute le SIREN dans « Chiffres » pour vérifier son passé.</p> : <><Attente a={a} texte="Lecture des annonces légales…" />{a.v && <>{g.length ? <p className="j-err" style={{ margin: "0 0 10px" }}>Attention : {g.length} annonce{g.length > 1 ? "s" : ""} de procédure collective (redressement, liquidation ou suite).</p> : <p className="j-up" style={{ margin: "0 0 10px" }}>Aucune procédure collective parmi ses {a.v.length} dernières annonces.</p>}{a.v.slice(0, 8).map((x, i) => <Ligne key={i} n={<a href={x.lien} target="_blank" rel="noopener">{x.type}{x.detail && ` : ${x.detail}`}</a>} v={dateFr(x.date)} cls={x.grave ? "j-down" : ""} />)}</>}</>}</Card>
}

// ─── PDF ─────────────────────────────────────────────────────────────────────
async function dossierPdf(c: Cible, r: Rachat) {
  const [{ jsPDF }, { default: table }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]), d = new jsPDF(), S = { theme: "grid" as const, headStyles: { fillColor: [23, 74, 85] as [number, number, number] }, styles: { fontSize: 10, cellPadding: 2.4 }, margin: { left: 16, right: 16 } }
  const e = (v: number) => eur(v).replace(/\u00a0/g, " "), fin = () => (d as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9
  d.setFontSize(19); d.text(`Projet de reprise : ${c.nom}`.slice(0, 58), 16, 22); d.setFontSize(10.5); d.setTextColor(90)
  d.text([c.activite, c.ville, c.siren && `SIREN ${c.siren}`, c.effectif ? `${c.effectif} salariés` : ""].filter(Boolean).join("  |  "), 16, 29); d.text(`Document préparatoire du ${dateFr(aujourdhui())}. Chiffres à valider par un expert-comptable.`, 16, 35); d.setTextColor(0)
  table(d, { ...S, startY: 42, head: [["Activité", ""]], body: [["Chiffre d'affaires", e(c.ca)], ["Excédent brut d'exploitation (EBE)", e(c.ebe)], ["EBE retraité, avec la rémunération du repreneur", e(r.ebeRetraite)], ["Prix d'acquisition", e(c.prix)], ["Prix hors trésorerie nette / EBE retraité", r.multiplePaye == null ? "-" : nb(r.multiplePaye, 1)]], columnStyles: { 1: { halign: "right" } } })
  table(d, { ...S, startY: fin(), head: [["Besoins", "", "Ressources", ""]], body: [["Prix", e(c.prix), "Apport personnel", e(c.apport)], ["Honoraires", e(c.honoraires), "Prêt d'honneur", e(c.pretHonneur)], ["Droits d'enregistrement", e(r.droits), "Crédit-vendeur", e(c.creditVendeur)], ["Audit, actes, dossier", e(c.fraisMontage), "Prêt bancaire", e(r.banque)], ["Trésorerie de départ", e(c.tresoDepart), r.manque > 1 ? "Reste à financer" : "", r.manque > 1 ? e(r.manque) : ""], ["Total", e(r.besoin), "Total", e(r.besoin)]], columnStyles: { 1: { halign: "right" }, 3: { halign: "right" } } })
  table(d, { ...S, startY: fin(), head: [["Année", "Flux disponible", "Banque", "Crédit-vendeur", "Reste", "Couverture"]], body: r.annees.map((a) => [String(a.an), e(a.flux), e(a.banque), e(a.vendeur), e(a.reste), a.couverture == null ? "-" : nb(a.couverture, 2)]), columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } } })
  d.setFontSize(9.5); d.setTextColor(90); d.text(d.splitTextToSize(`Prêt bancaire : ${nb(c.bqDuree, 0)} ans à ${nb(c.bqTaux, 2)} %. Crédit-vendeur : ${nb(c.cvDuree, 0)} ans à ${nb(c.cvTaux, 2)} %, dont ${nb(c.cvDiffere, 0)} sans remboursement du capital. Hypothèses : activité stable, investissements de ${e(c.capex)} par an, impôt sur les sociétés à 15 % puis 25 %.${r.margeBaisse != null ? ` L'EBE peut baisser de ${pc(r.margeBaisse * 100, 0)} avant que les remboursements ne soient plus couverts.` : ""}`.replace(/\u00a0/g, " "), 178), 16, fin())
  d.save(`Reprise ${c.nom.replace(/[^\p{L}\d _-]/gu, "").trim().slice(0, 50) || "entreprise"}.pdf`)
}
