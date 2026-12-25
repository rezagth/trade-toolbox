"use client"

/** Immobilier locatif : un bien, son prix de quartier, son loyer probable, ce qu'il rapporte et combien proposer. */
import { useMemo, useState } from "react"
import { ArrowLeft, ExternalLink, House, LayoutGrid, MapPin, Plus, Scale } from "lucide-react"
import { baseImmo, bilan, depuisProjets, pointsImmo, prixEquilibre, projette, REGIMES } from "@/lib/invest/calc"
import { chercheAdresse, loyerCommune, ventesProches, type Adresse, type Loyer, type Marche } from "@/lib/invest/sources"
import { bienVide, reglagesDefaut, STATUTS, type Bien, type RegimeId, type Statut } from "@/lib/invest/types"
import { Card, Empty, Seg } from "@/components/journal/ui"
import { Attente, aujourdhui, Cadre, Choix, court, dateFr, eur, eurS, Ligne, nb, Nombre, pc, Points, Suppr, Texte, useAppel, useFiches, useVue, type Fiches } from "./kit"

const ECRANS = { biens: { nom: "Mes biens", icone: LayoutGrid }, comparer: { nom: "Comparer", icone: Scale } }
const REG = Object.keys(REGIMES) as RegimeId[]
const ton = (v: number) => (v >= 0 ? "j-up" : v > -150 ? "j-warn" : "j-down")
const complet = (b: Bien) => b.prix > 0 && b.loyer > 0

export function ImmobilierApp() {
  const F = useFiches(), { vue, id, va } = useVue("biens"), b = F.data?.bien.find((x) => x.id === id) ?? null, fiche = vue === "fiche", FF = F as Fiches
  const nouveau = () => { const x = bienVide(); F.pose("bien", x); va(`fiche/${x.id}`) }
  return (
    <Cadre nom="Immobilier" icone={House} ecrans={ECRANS} vue={fiche ? "biens" : vue} va={va} F={F} titre={fiche ? b?.nom || "Bien" : ECRANS[vue as keyof typeof ECRANS]?.nom ?? "Mes biens"}
      actions={fiche ? <button className="j-btn" onClick={() => va("biens")}><ArrowLeft size={15} />Mes biens</button> : <button className="j-btn pri" onClick={nouveau} disabled={!F.data}><Plus size={15} />Analyser un bien</button>}>
      {fiche ? (b ? <FicheBien key={b.id} F={FF} b={b} fini={() => va("biens")} /> : <Empty>Cette fiche n&apos;existe plus.</Empty>) : !F.data?.bien.length ? <Empty><b style={{ color: "var(--text)", fontSize: 16 }}>Aucun bien pour l&apos;instant</b><br />Donne une adresse, une surface et un prix : l&apos;app trouve les ventes du quartier et le loyer de la commune.<br /><button className="j-btn pri" style={{ marginTop: 14 }} onClick={nouveau}><Plus size={15} />Analyser un bien</button></Empty> : vue === "comparer" ? <Comparer l={F.data.bien} va={va} /> : <Liste l={F.data.bien} va={va} />}
    </Cadre>
  )
}
function Liste({ l, va }: { l: Bien[]; va: (v: string) => void }) {
  const [s, setS] = useState<Statut | "tous">("tous"), x = l.filter((b) => (s === "tous" ? b.statut !== "ecarte" : b.statut === s))
  return <div className="j-col" style={{ gap: 16 }}><div><Seg label="Statut" value={s} options={[["tous", "En cours"], ...(Object.entries(STATUTS) as [Statut, string][])]} onChange={setS} /></div><div className="iv-grille">{x.map((b) => { const t = complet(b) ? projette(b, b.regime).tresorerieMois : null; return <button key={b.id} className="iv-fiche" onClick={() => va(`fiche/${b.id}`)}><b>{b.nom}</b><small>{[STATUTS[b.statut], b.surface ? `${nb(b.surface, 0)} m²` : "", b.prix ? court(b.prix) : ""].filter(Boolean).join(" · ")}</small>{t == null ? <em className="j-dim">Prix et loyer à saisir</em> : <><em className={ton(t)} style={{ fontSize: 17 }}>{eurS(t)} par mois</em><small>{pc(baseImmo(b).net)} net de charges</small></>}</button> })}</div>{!x.length && <Empty>Aucun bien avec ce statut.</Empty>}</div>
}
function Comparer({ l, va }: { l: Bien[]; va: (v: string) => void }) {
  const x = l.filter((b) => complet(b) && b.statut !== "ecarte").map((b) => ({ b, B: baseImmo(b), r: projette(b, b.regime) })).sort((a, z) => z.r.tresorerieMois - a.r.tresorerieMois)
  if (!x.length) return <Empty>Complète le prix et le loyer d&apos;au moins un bien pour comparer.</Empty>
  return <Card title="Du plus rentable au moins rentable" sub="Trésorerie moyenne après crédit, charges et impôt. Le gain compte la revente à la fin de la durée choisie."><div className="j-scroll"><table className="iv-t"><thead><tr><th>Bien</th><th className="r">Prix</th><th className="r">€ par m²</th><th className="r">Net de charges</th><th className="r">Par mois</th><th className="r">Gain final</th><th className="r">Rendement annuel</th></tr></thead><tbody>{x.map(({ b, B, r }) => <tr key={b.id}><td className="t"><button onClick={() => va(`fiche/${b.id}`)}><b>{b.nom}</b></button><br /><span className="j-dim">{REGIMES[b.regime].court}, {b.horizon} ans</span></td><td className="r">{court(b.prix)}</td><td className="r">{b.surface ? eur(B.prixM2) : "—"}</td><td className="r">{pc(B.net)}</td><td className={`r ${ton(r.tresorerieMois)}`}><b>{eurS(r.tresorerieMois)}</b></td><td className="r">{court(r.gainNet)}</td><td className="r">{r.tri == null ? "sans mise" : pc(r.tri)}</td></tr>)}</tbody></table></div></Card>
}

function FicheBien({ F, b, fini }: { F: Fiches; b: Bien; fini: () => void }) {
  const [o, setO] = useState("bien"), m = (p: Partial<Bien>) => F.pose("bien", { ...b, ...p }), B = useMemo(() => baseImmo(b), [b]), R = useMemo(() => REG.map((r) => projette(b, r)), [b]), r = R.find((x) => x.regime === b.regime)!, P = useMemo(() => pointsImmo(b), [b]), eq = useMemo(() => (b.loyer > 0 ? prixEquilibre(b) : null), [b]), ok = complet(b)
  const possibles = R.filter((x) => x.possible), mieux = possibles.reduce((a, x) => (x.tresorerieMois > a.tresorerieMois ? x : a), possibles[0])
  const dispo = useMemo(() => { const p = depuisProjets(F.data.bien, F.data.cible); return bilan([...F.data.actif, ...p.actifs], [...F.data.dette, ...p.dettes], [...F.data.flux, ...p.flux], F.data.reglages[0] ?? reglagesDefaut).investissable }, [F.data])
  const pire = P[0]?.niveau
  return (
    <div className="j-col" style={{ gap: 16 }}>
      {ok ? <section className="iv-rep" data-n={pire}>
        <small>{pire === "grave" ? "À ce prix, ce bien te coûte" : pire === "attention" ? "Correct, avec des points à régler" : "Bon dossier"}</small>
        <b>{r.tresorerieMois >= 0 ? `Il te reste ${eur(r.tresorerieMois)} par mois` : `Tu ajoutes ${eur(-r.tresorerieMois)} par mois`}</b>
        <p>{eq != null && eq > 1000 ? (eq >= b.prix ? `Il s'autofinance jusqu'à un prix d'environ ${eur(Math.floor(eq / 1000) * 1000)}.` : `Pour qu'il se paie tout seul, il faudrait l'acheter autour de ${eur(Math.floor(eq / 1000) * 1000)}, soit ${pc((1 - eq / b.prix) * 100, 0)} de moins.`) : "Même gratuit, ce bien ne se paierait pas tout seul avec ces charges."}</p>
        <div className="iv-chiffres"><div><span>Coût total</span><b>{eur(B.cout)}</b></div><div><span>Mensualité</span><b>{eur(B.mensualite)}</b></div><div><span>Rendement net de charges</span><b>{pc(B.net)}</b></div><div><span>Gain à {b.horizon} ans, revente comprise</span><b>{court(r.gainNet)}</b></div><div><span>Rendement annuel de ta mise</span><b>{r.tri == null ? (b.apport > 0 ? "—" : "sans mise") : pc(r.tri)}</b></div></div>
      </section> : <Empty>Renseigne le <b>prix</b> et le <b>loyer</b> : la réponse s&apos;affiche ici.</Empty>}
      <div><Seg label="Partie de la fiche" value={o} options={[["bien", "Le bien"], ["credit", "Loyer et crédit"], ["suivi", "Suivi"]]} onChange={setO} /></div>
      <div className="iv-2">
        <div>
          {o === "bien" && <><Quartier b={b} m={m} /><Card title="Le bien"><div className="j-form"><Texte label="Nom" v={b.nom} pose={(nom) => m({ nom })} /><Choix label="Type" v={b.type} pose={(type) => m({ type, marcheM2: null, loyerM2: null })} options={[["Appartement", "Appartement"], ["Maison", "Maison"]]} /><Nombre label="Surface" v={b.surface} pose={(surface) => m({ surface })} u="m²" /><Choix label="Classe énergie (DPE)" v={b.dpe} pose={(dpe) => m({ dpe })} options={["A", "B", "C", "D", "E", "F", "G"].map((x) => [x, x] as [string, string])} /></div></Card>
            <Card title="Le prix"><div className="j-form"><Nombre label="Prix demandé" v={b.prix} pose={(prix) => m({ prix })} /><Nombre label="Frais de notaire" v={b.notaire} pose={(notaire) => m({ notaire })} u="%" aide="Environ 8 % dans l'ancien, 3 % dans le neuf" /><Nombre label="Agence, si en plus du prix" v={b.agence} pose={(agence) => m({ agence })} /><Nombre label="Travaux" v={b.travaux} pose={(travaux) => m({ travaux })} /><Nombre label="Meubles" v={b.meubles} pose={(meubles) => m({ meubles })} /></div></Card></>}
          {o === "credit" && <><Card title="Ce qu'il rapporte et coûte"><div className="j-form"><Nombre label="Loyer par mois" v={b.loyer} pose={(loyer) => m({ loyer })} aide="Hors charges récupérées sur le locataire" /><Nombre label="Mois vides et impayés" v={b.vacance} pose={(x) => m({ vacance: Math.min(100, x) })} u="%" aide="5 % = environ 18 jours par an" /><Nombre label="Copropriété par mois" v={b.copro} pose={(copro) => m({ copro })} aide="Seulement la part que le locataire ne paie pas" /><Nombre label="Taxe foncière par an" v={b.fonciere} pose={(fonciere) => m({ fonciere })} /><Nombre label="Assurance par an" v={b.assurance} pose={(assurance) => m({ assurance })} /><Nombre label="Agence de gestion" v={b.gestion} pose={(gestion) => m({ gestion })} u="%" aide="0 si tu gères toi-même, sinon 6 à 8 %" /><Nombre label="Réserve pour l'entretien" v={b.entretien} pose={(entretien) => m({ entretien })} u="%" /></div></Card>
            <Card title="Le crédit" sub={dispo > 0 ? `D'après ton Patrimoine, tu peux investir ${eur(dispo)} sans toucher à ta réserve.` : "Remplis l'app Patrimoine pour voir ici ce que tu peux investir."}><div className="j-form"><Nombre label="Ton apport" v={b.apport} pose={(apport) => m({ apport })} aide={`Les banques demandent souvent de payer au moins les frais : ${eur((b.prix * b.notaire) / 100)}`} /><Nombre label="Taux du crédit" v={b.taux} pose={(taux) => m({ taux })} u="%" aide="À remplacer par le taux de ta banque" /><Nombre label="Durée" v={b.duree} pose={(x) => m({ duree: Math.min(30, x) })} u="ans" /><Nombre label="Assurance du prêt" v={b.assPret} pose={(assPret) => m({ assPret })} u="%" /></div></Card>
            <Card title="Hypothèses"><div className="j-form"><Choix label="Ta tranche d'impôt" v={String(b.tmi)} pose={(x) => m({ tmi: +x })} options={["0", "11", "30", "41", "45"].map((x) => [x, `${x} %`] as [string, string])} /><Nombre label="Revente après" v={b.horizon} pose={(x) => m({ horizon: Math.min(30, x) })} u="ans" /><Nombre label="Hausse des prix par an" v={b.hausse} pose={(hausse) => m({ hausse })} min={-10} u="%" aide="Mets 0 pour rester prudent" /></div></Card></>}
          {o === "suivi" && <Card title="Où en es-tu ?"><div className="j-form"><Choix label="Statut" v={b.statut} pose={(statut) => m({ statut, ...(statut === "achete" && !b.achat ? { achat: aujourdhui() } : {}) })} options={Object.entries(STATUTS) as [Statut, string][]} />{b.statut === "achete" && <Texte label="Date d'achat" type="date" v={b.achat} pose={(achat) => m({ achat })} />}<Texte label="Lien de l'annonce" v={b.lien} pose={(lien) => m({ lien })} /></div>{b.statut === "achete" && <p className="j-note">Ce bien et son crédit apparaissent maintenant dans ton Patrimoine.</p>}{/^https?:\/\//.test(b.lien) && <a className="j-btn sm" style={{ marginTop: 12 }} href={b.lien} target="_blank" rel="noopener"><ExternalLink size={14} />Ouvrir l&apos;annonce</a>}<label className="j-field" style={{ marginTop: 14 }}><span>Notes de visite</span><textarea rows={7} maxLength={8000} value={b.note} onChange={(e) => m({ note: e.target.value })} /></label><div style={{ marginTop: 14 }}><Suppr quoi="ce bien" f={() => { F.ote("bien", b.id); fini() }} /></div></Card>}
        </div>
        <div className="iv-fixe">
          {ok && <><Card title="Ce que j'en pense"><Points l={P} /></Card>
            <Card title="Chaque mois, la première année"><Ligne n="Loyer encaissé" v={eur(B.loyersAn / 12)} /><Ligne n="Charges, taxe, entretien" v={eurS(-r.annees[0].charges / 12)} /><Ligne n="Crédit et assurance" v={eurS(-r.annees[0].pret / 12)} /><Ligne n={r.annees[0].impot < 0 ? "Impôt économisé" : "Impôt"} v={eurS(-r.annees[0].impot / 12)} /><Ligne n="Reste" v={eurS(r.annees[0].tresorerie / 12)} cls={ton(r.annees[0].tresorerie / 12)} t /></Card>
            <Card title="Quel régime fiscal ?" sub="Clique pour changer. Meublé et nu supposent ici le même loyer."><div className="j-scroll"><table className="iv-t"><thead><tr><th>Régime</th><th className="r">Impôt par an</th><th className="r">Par mois</th><th className="r">Gain final</th></tr></thead><tbody>{R.map((x) => <tr key={x.regime} data-on={x.regime === b.regime ? "1" : "0"} data-off={x.possible ? "0" : "1"}><td><button disabled={!x.possible} aria-pressed={x.regime === b.regime} title={x.motif} onClick={() => m({ regime: x.regime })}><b>{REGIMES[x.regime].court}</b>{x === mieux && <span className="j-pill" style={{ marginLeft: 8, background: "rgba(95,220,174,.18)", color: "var(--up)" }}>le mieux</span>}</button></td><td className="r">{eur(x.impotMoyen)}</td><td className={`r ${ton(x.tresorerieMois)}`}>{eurS(x.tresorerieMois)}</td><td className="r">{court(x.gainNet)}</td></tr>)}</tbody></table></div><p className="j-note" style={{ margin: "10px 0 0" }}>En SCI à l&apos;IS, l&apos;argent reste dans la société : le sortir coûte un impôt de plus, non compté ici.</p></Card></>}
        </div>
      </div>
      <p className="j-note">Estimations avec les règles fiscales 2026 simplifiées, hors surtaxe sur les fortes plus-values et hors encadrement local des loyers. À valider avant de signer.</p>
    </div>
  )
}

/** Adresse → ventes proches (DVF) et loyer de la commune, en un clic. */
function Quartier({ b, m }: { b: Bien; m: (p: Partial<Bien>) => void }) {
  const [q, setQ] = useState(b.adresse), s = useAppel<Adresse[]>(), M = useAppel<Marche | null>(), L = useAppel<Loyer | null>(), [liste, setListe] = useState(false)
  const lit = async (a: { insee: string; lat: number; lon: number }, extra: Partial<Bien> = {}) => {
    const [v, l] = await Promise.all([M.lance(() => ventesProches(a, b.type, b.surface)), L.lance(() => loyerCommune(a.insee, b.type, b.surface))])
    m({ ...extra, marcheM2: v?.median ?? null, loyerM2: l?.m2 ?? null })
  }
  const choisit = (a: Adresse) => { setQ(a.label); s.lance(async () => []); void lit(a, { adresse: a.label, insee: a.insee, lat: a.lat, lon: a.lon, ...(b.nom === "Nouveau bien" ? { nom: a.label } : {}) }) }
  return <Card title="Le quartier" sub="Ventes réelles enregistrées chez les notaires (DVF) et loyers d'annonce du ministère du Logement.">
    <form className="j-flex" style={{ flexWrap: "nowrap" }} onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 3) void s.lance(() => chercheAdresse(q)) }}><input aria-label="Adresse du bien" value={q} placeholder="10 rue de la République, Montreuil" onChange={(e) => setQ(e.target.value)} /><button className="j-btn pri" disabled={s.attend}><MapPin size={15} />Chercher</button></form>
    <Attente a={s} texte="Recherche de l'adresse…" />{s.v && (s.v.length ? <div className="iv-sugg" style={{ marginTop: 8 }}>{s.v.map((a) => <button key={a.label + a.insee} onClick={() => choisit(a)}>{a.label}</button>)}</div> : null)}
    <div style={{ marginTop: 12 }}>
      <Attente a={M} texte="Lecture des ventes proches…" />
      {M.v ? <><Ligne n={`Prix médian, ${M.v.n} ventes${M.v.rayon < 5000 ? ` à moins de ${nb(Math.ceil(M.v.rayon / 100) * 100, 0)} m` : ""}`} v={`${eur(M.v.median)} par m²`} /><Ligne n="La moitié se vend entre" v={`${eur(M.v.bas)} et ${eur(M.v.haut)}`} />{b.surface > 0 && <Ligne n={`Pour ${nb(b.surface, 0)} m²`} v={eur(M.v.median * b.surface)} t />}<button className="j-btn sm" onClick={() => setListe(!liste)} aria-expanded={liste}>{liste ? "Masquer" : "Voir"} les ventes</button>{liste && <table className="iv-t" style={{ marginTop: 8 }}><tbody>{M.v.ventes.slice(0, 15).map((x) => <tr key={x.id}><td className="t">{x.adresse}<br /><span className="j-dim">{dateFr(x.date)} · {nb(x.surface, 0)} m² · {x.pieces} p.</span></td><td className="r"><b>{eur(x.prix)}</b><br /><span className="j-dim">{eur(x.m2)} par m²</span></td></tr>)}</tbody></table>}</> : !M.attend && !M.erreur && (b.marcheM2 ? <Ligne n="Prix médian du quartier" v={`${eur(b.marcheM2)} par m²`} /> : b.lat != null ? <p className="j-note">Trop peu de ventes comparables autour de cette adresse.</p> : <p className="j-note">Remplis d&apos;abord la surface pour comparer des logements de même taille.</p>)}
      <Attente a={L} texte="Lecture des loyers…" />
      {(L.v || b.loyerM2) && <><Ligne n={`Loyer d'annonce${L.v ? ` à ${L.v.commune}` : ""}, charges comprises, vide`} v={`${nb(L.v?.m2 ?? b.loyerM2, 1)} € par m²`} />{b.surface > 0 && <div className="j-flex"><button className="j-btn sm" onClick={() => m({ loyer: Math.round((b.loyerM2 ?? 0) * b.surface * 0.9) })}>Utiliser {eur((b.loyerM2 ?? 0) * b.surface * 0.9)} par mois</button><span className="iv-aide">10 % retirés pour les charges</span></div>}</>}
      {b.lat != null && !M.attend && <button className="j-btn sm" style={{ marginTop: 10 }} onClick={() => void lit({ insee: b.insee, lat: b.lat!, lon: b.lon! })}>Actualiser le quartier</button>}
    </div>
  </Card>
}
