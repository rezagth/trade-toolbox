"use client"

/** Mon parcours : la route vers « vivre du trading », la discipline, l'argent réel et les comptes perdus. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { Check, Pencil, Trash2, X } from "lucide-react"
import { bilanParcours, capitalPour, CAUSES, FAUTES, type Cause, type Mouvement, type Objectif, type Parcours, type Perdu, type Regles } from "@/lib/journal/parcours"
import { shortDate } from "@/lib/journal/analytics"
import { Bars, Card, Empty, Kpi, Modal, num, pct, plain$, postJson, rr, tone, useJ, usd } from "./ui"

const jour = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }), nb = (s: string) => { const x = parseFloat(s.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) && x >= 0 ? x : null }
type Poste = (b: Record<string, unknown>) => Promise<void>

/** Formulaire de compte perdu ou de mouvement d'argent. */
function Saisie({ perdu, mouv, poste, ferme }: { perdu?: Partial<Perdu>; mouv?: Partial<Mouvement>; poste: Poste; ferme: () => void }) {
  const [f, setF] = useState({ date: perdu?.date ?? mouv?.date ?? jour(), nom: perdu?.nom ?? mouv?.compte ?? "", montant: String(perdu?.cout ?? mouv?.montant ?? ""), cause: perdu?.cause ?? "", lecon: perdu?.lecon ?? "", type: mouv?.type ?? "achat" }), [err, setErr] = useState<string | null>(null), [b, setB] = useState(false)
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v })), m = nb(f.montant)
  const envoie = async () => { setB(true); setErr(null); try { await poste(perdu ? { action: "perdu", perdu: { id: perdu.id, date: f.date, nom: f.nom, cout: m ?? 0, cause: (f.cause || null) as Cause | null, lecon: f.lecon || null } } : { action: "mouvement", mouvement: { id: mouv?.id, date: f.date, type: f.type, montant: m, compte: f.nom } }); ferme() } catch (e) { setErr((e as Error).message) } finally { setB(false) } }
  return (
    <Modal title={perdu ? (perdu.id ? "Compte perdu" : "Ajouter un compte perdu") : "Argent dépensé ou touché"} onClose={ferme} width={600}>
      <div className="j-form">
        {!perdu && <label><span>Type</span><select value={f.type} onChange={(e) => set("type", e.target.value)}><option value="achat">J&apos;ai acheté un compte</option><option value="payout">J&apos;ai touché un payout</option></select></label>}
        <label><span>Compte</span><input value={f.nom} maxLength={60} onChange={(e) => set("nom", e.target.value)} placeholder="FTMO 10K" /></label>
        <label><span>Date</span><input type="date" value={f.date} max={jour()} onChange={(e) => set("date", e.target.value)} /></label>
        <label><span>{perdu ? "Prix payé ($)" : "Montant ($)"}</span><input inputMode="decimal" value={f.montant} onChange={(e) => set("montant", e.target.value)} placeholder="95" /></label>
        {perdu && <label><span>Ce qui l&apos;a fait perdre</span><select value={f.cause} onChange={(e) => set("cause", e.target.value)}><option value="">— choisir —</option>{Object.entries(CAUSES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
      </div>
      {perdu && <label className="j-field"><span>Ce que tu feras différemment</span><textarea rows={3} maxLength={400} value={f.lecon} onChange={(e) => set("lecon", e.target.value)} placeholder="Après deux pertes, je ferme la plateforme." /></label>}
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={ferme}>Annuler</button><button className="j-btn pri" disabled={b || !f.nom.trim() || !f.date || (!perdu && !m)} onClick={() => void envoie()}>Enregistrer</button></div>
    </Modal>
  )
}

function Objectifs({ o, poste, ferme }: { o: Objectif; poste: Poste; ferme: () => void }) {
  const [f, setF] = useState({ salaire: String(o.salaire ?? ""), fonds: String(o.fonds ?? ""), risque: String(o.risque), part: String(o.part) }), [err, setErr] = useState<string | null>(null), set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  return (
    <Modal title="Mes objectifs" onClose={ferme} width={600}>
      <div className="j-form">
        <label><span>Revenu visé par mois ($)</span><input inputMode="decimal" value={f.salaire} onChange={(e) => set("salaire", e.target.value)} placeholder="2000" /></label>
        <label><span>Capital propre visé ($)</span><input inputMode="decimal" value={f.fonds} onChange={(e) => set("fonds", e.target.value)} placeholder="10000" /></label>
        <label><span>Risque par trade de ton plan (%)</span><input inputMode="decimal" value={f.risque} onChange={(e) => set("risque", e.target.value)} /></label>
        <label><span>Part des gains qui te revient (%)</span><input inputMode="decimal" value={f.part} onChange={(e) => set("part", e.target.value)} /></label>
      </div>
      <p className="j-note" style={{ margin: 0 }}>La part dépend de ta prop firm : vérifie-la dans ton contrat.</p>
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={ferme}>Annuler</button><button className="j-btn pri" onClick={() => void poste({ action: "objectif", objectif: { salaire: nb(f.salaire) || null, fonds: nb(f.fonds) || null, risque: nb(f.risque) ?? 1, part: nb(f.part) ?? 80 } }).then(ferme, (e: Error) => setErr(e.message))}>Enregistrer</button></div>
    </Modal>
  )
}

export function ParcoursView({ go }: { go: (v: "comptes" | "etsi") => void }) {
  const { data } = useJ(), [d, setD] = useState<{ parcours: Parcours; regles: Regles } | null>(null), [err, setErr] = useState<string | null>(null), [m, setM] = useState<ReactNode>(null), ferme = useCallback(() => setM(null), [])
  useEffect(() => { fetch("/api/parcours", { cache: "no-store" }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j) }).catch((e: Error) => setErr(e.message)) }, [])
  const poste: Poste = useCallback(async (b) => { const j = await postJson<{ parcours: Parcours }>("/api/parcours", b); setD((x) => x && { ...x, parcours: j.parcours }) }, [])
  const B = useMemo(() => d && bilanParcours(d.parcours, data.accounts, data.trades, d.regles, Date.now()), [d, data])
  if (err) return <Empty>Impossible de charger ton parcours : {err}.</Empty>
  if (!d || !B) return <div className="j-muted">Calcul de ton parcours…</div>
  const P = d.parcours, O = P.objectif, D = B.discipline, A = B.argent, V = B.vivre
  const supprime = (id: string, quoi: string) => { if (confirm(`Supprimer « ${quoi} » ?`)) void poste({ action: "supprimer", id }).catch((e: Error) => alert(e.message)) }
  const journal = [...P.mouvements].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <section className="j-card pa-tete">
        <div className="j-between" style={{ alignItems: "center" }}><span className="j-lb">Ma route</span><button className="j-btn sm" onClick={() => setM(<Objectifs o={O} poste={poste} ferme={ferme} />)}><Pencil size={13} />Mes objectifs</button></div>
        <ol className="pa-route">{B.etapes.map((e, i) => <li key={e.cle} data-e={e.fait ? "fait" : i === B.actuelle ? "ici" : "apres"} aria-current={i === B.actuelle ? "step" : undefined}><i>{e.fait ? <Check size={15} strokeWidth={3} /> : i + 1}</i><b>{e.nom}</b><small>{e.dit}</small><span className="j-bar"><span style={{ width: `${e.pct}%`, background: e.fait ? "var(--up)" : "linear-gradient(90deg,#6db4f2,#f5b65f)" }} /></span></li>)}</ol>
        <div className="pa-conseil"><small>La prochaine chose à faire</small><b>{B.conseil.titre}</b><p>{B.conseil.dit}</p></div>
      </section>

      <div className="j-kpis">
        <Kpi label="Plan suivi" value={D.note == null ? "—" : pct(D.note)} sub={D.note == null ? "il faut au moins 5 trades" : "de tes 20 derniers trades"} />
        <Kpi label="Par trade" value={B.avantage ? rr(B.avantage.moyenne) : "—"} cls={tone(B.avantage?.moyenne)} sub={B.avantage ? `sur ${B.avantage.n} trades, ${Math.round(B.avantage.proba * 100)} % de chances d'être gagnant` : "il faut au moins 20 trades"} />
        <Kpi label="Argent réel" value={A.depense || A.touche ? usd(A.net) : "—"} cls={tone(A.net)} sub={A.depense || A.touche ? `${plain$(A.touche)} touchés, ${plain$(A.depense)} dépensés` : "note tes achats et tes payouts"} />
        <Kpi label="Racheter un compte ?" value={<span style={{ fontSize: 24 }}>{B.feu.ok ? "Possible" : "Pas maintenant"}</span>} sub={`${B.feu.points.filter((p) => p.ok).length} sur ${B.feu.points.length} conditions remplies`} />
      </div>

      {!!B.comptes.length && <div className="j-row">{B.comptes.map((c) => (
        <Card key={c.id} title={c.nom} sub={c.etape} right={<b style={{ fontSize: 19 }}>{plain$(c.solde)}</b>}>
          {c.perdu ? <p className="j-err" style={{ margin: 0 }}>Limite de perte atteinte. Archive-le dans « Comptes » et note-le plus bas.</p> : c.finance ? <p style={{ margin: 0 }}>Compte financé. Il te reste <b>{c.vies}</b> pertes pleines avant le plancher.</p> : <>
            <div className="j-bar" style={{ height: 9 }}><span style={{ width: `${c.pct}%`, background: "linear-gradient(90deg,#6db4f2,#f5b65f)" }} /></div>
            <div className="j-kv"><span>Chemin vers le compte financé</span><b>{pct(c.pct)}</b></div>
            <div className="j-kv"><span>Reste pour finir l&apos;étape</span><b>{c.resteR != null ? `${num(c.resteR, 1)} R` : "—"}</b></div>
            <div className="j-kv"><span>Pertes pleines possibles avant la limite</span><b className={c.vies <= 2 ? "j-down" : ""}>{c.vies}</b></div>
            {c.chance ? <p className="j-note" style={{ margin: "12px 0 0" }}>Avec tes trades récents, à {num(c.chance.risque, 2)} % de risque : <b className="j-up">{pct(c.chance.reussir * 100)}</b> de chances de finir l&apos;étape en 200 trades, <b className="j-down">{pct(c.chance.perdre * 100)}</b> de le perdre.{c.chance.meilleur !== c.chance.risque && c.chance.reussirMeilleur - c.chance.reussir > 0.03 ? <> À {num(c.chance.meilleur, 2)} % : {pct(c.chance.reussirMeilleur * 100)} et {pct(c.chance.perdreMeilleur * 100)}.</> : null}</p> : <p className="j-note" style={{ margin: "12px 0 0" }}>Les chances de réussite s&apos;affichent à partir de 20 trades.</p>}
          </>}
        </Card>))}</div>}

      <div className="j-row">
        <Card title="Ta discipline, semaine par semaine" sub="Part des trades qui respectent ton plan. C'est la seule courbe qui dépend entièrement de toi." style={{ flex: "3 1 420px" }}>
          {!D.semaines.length ? <div className="j-muted">Importe tes trades pour voir tes semaines.</div> : <div className="pa-sem">{D.semaines.map((s) => { const v = (s.propres / s.n) * 100; return <div key={s.lundi} title={`Semaine du ${shortDate(s.lundi)} : ${s.propres} sur ${s.n} trades propres, ${rr(s.r, 1)}`}><small>{Math.round(v)}</small><span><i data-bon={v >= 90 ? "1" : "0"} style={{ height: `${Math.max(3, v)}%` }} /></span><small>{shortDate(s.lundi)}</small></div> })}</div>}
          <p className="j-note" style={{ margin: "12px 0 0" }}>Ton plan : {num(O.risque, 2)} % par trade, stop après {d.regles.pertes} pertes d&apos;affilée, {d.regles.maxJour} trades par jour. Vert à partir de 90 %.{D.sansStop > 0 && ` ${D.sansStop} trade${D.sansStop > 1 ? "s" : ""} sans stop noté : risque impossible à vérifier.`}</p>
        </Card>
        <Card title="Ce qui casse ton plan" sub="Du plus coûteux au moins coûteux" style={{ flex: "2 1 300px" }}>
          {!D.fautes.length ? <div className="j-muted">{D.n ? "Aucun écart trouvé. Continue comme ça." : "Rien à analyser pour l'instant."}</div> : D.fautes.map((f) => <div key={f.cle} className="pa-faute"><span>{FAUTES[f.cle]}<small>{f.n} trade{f.n > 1 ? "s" : ""}</small></span><b className={tone(f.r)}>{rr(f.r, 1)}</b></div>)}
          {!!D.fautes.length && <button className="j-btn sm" style={{ marginTop: 12 }} onClick={() => go("etsi")}>Tester une règle dans « Et si ? »</button>}
        </Card>
      </div>
      {D.semaines.length > 1 && <Card title="Résultat par semaine" sub="En R, copies d'un même trade sur deux comptes comptées une fois"><Bars height={130} label="Résultat par semaine en R" items={D.semaines.map((s) => ({ label: s.lundi, value: s.r, title: `Semaine du ${shortDate(s.lundi)} : ${rr(s.r, 1)} · ${s.n} trades` }))} /><div className="j-axe"><span>{shortDate(D.semaines[0].lundi)}</span><span>{shortDate(D.semaines[D.semaines.length - 1].lundi)}</span></div></Card>}

      <div className="j-row">
        <Card title="Mes comptes perdus" sub="Un compte perdu et compris coûte moins cher qu'un compte perdu deux fois" right={<button className="j-btn sm" onClick={() => setM(<Saisie perdu={{}} poste={poste} ferme={ferme} />)}>Ajouter</button>}>
          {!P.perdus.length ? <div className="j-muted">Aucun compte perdu noté. Ajoute les tiens : ce que tu as payé, ce qui les a fait perdre, et ce que tu changes.</div> : [...P.perdus].sort((a, b) => b.date.localeCompare(a.date)).map((p) => <div key={p.id} className="pa-perdu"><div><b>{p.nom}</b><small>{shortDate(p.date)} {p.date.slice(0, 4)}{p.cout ? ` · ${plain$(p.cout)}` : ""}</small></div><p>{p.cause ? <span className="j-warn">{CAUSES[p.cause]}</span> : <span className="j-down">Cause à écrire</span>}{p.lecon ? <> : {p.lecon}</> : p.cause ? <span className="j-down"> : leçon à écrire</span> : null}</p><button aria-label={`Modifier ${p.nom}`} onClick={() => setM(<Saisie perdu={p} poste={poste} ferme={ferme} />)}><Pencil size={15} /></button><button aria-label={`Supprimer ${p.nom}`} onClick={() => supprime(p.id, p.nom)}><Trash2 size={15} /></button></div>)}
        </Card>
        <Card title="Argent réel" sub="Ce que le trading t'a vraiment coûté et rapporté" right={<button className="j-btn sm" onClick={() => setM(<Saisie mouv={{}} poste={poste} ferme={ferme} />)}>Ajouter</button>}>
          <div className="j-kv" style={{ fontSize: 14, margin: "0 0 10px" }}><span>Payouts moins achats, comptes perdus compris</span><b className={tone(A.net)}>{usd(A.net)}</b></div>
          {!journal.length ? <div className="j-muted">Note l&apos;achat de tes comptes en cours, puis chaque payout.</div> : <div style={{ maxHeight: 260, overflowY: "auto" }}>{journal.map((x) => <div key={x.id} className="pa-faute"><span>{x.type === "payout" ? "Payout" : "Achat"} {x.compte}<small>{shortDate(x.date)} {x.date.slice(0, 4)}</small></span><b className={x.type === "payout" ? "j-up" : ""}>{usd(x.type === "payout" ? x.montant : -x.montant)}</b><button aria-label="Supprimer" className="j-dim" onClick={() => supprime(x.id, `${x.type === "payout" ? "Payout" : "Achat"} ${x.compte}`)}><Trash2 size={14} /></button></div>)}</div>}
        </Card>
      </div>

      <div className="j-row">
        <Card title="Racheter un compte ?" sub="Les quatre conditions avant de repayer un challenge">{B.feu.points.map((p) => <div key={p.nom} className="pa-point" data-ok={p.ok ? "1" : "0"}><i>{p.ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}</i><span>{p.nom}<small>{p.dit}</small></span></div>)}</Card>
        <Card title="Vivre du trading" sub={O.salaire ? `Pour toucher ${plain$(O.salaire)} par mois, avec ${num(O.part, 0)} % des gains pour toi` : "Fixe ton revenu visé dans « Mes objectifs »"}>
          {O.salaire ? <table className="j-t"><thead><tr><th>Gain par mois</th><th className="r">Capital nécessaire</th></tr></thead><tbody>{[1, 2, 3, 5].map((g) => <tr key={g}><td>{g} %</td><td className="r"><b>{plain$(capitalPour(O.salaire!, g, O.part))}</b></td></tr>)}</tbody></table> : null}
          <p className="j-note" style={{ margin: "12px 0 0" }}>{!V ? "Ton propre rythme s'affichera ici à partir de 20 trades fermés." : V.mois <= 0 ? <>Avec tes {V.trades} trades par mois, ta moyenne est de <b className="j-down">{num(V.mois, 1)} %</b> par mois : aucun capital ne suffit tant qu&apos;elle est négative. La priorité, c&apos;est d&apos;être rentable.</> : <>À ton rythme de {V.trades} trades par mois, ta moyenne donne <b className="j-up">+{num(V.mois, 1)} %</b> par mois{V.capital ? <>, soit {plain$(V.capital)} de capital</> : null}. {V.prudent > 0 ? <>En comptant bas : +{num(V.prudent, 1)} %{V.capitalPrudent ? `, soit ${plain$(V.capitalPrudent)}` : ""}.</> : "En comptant bas, elle peut encore être négative : ne compte pas dessus pour l'instant."} Environ {pct(V.moisPerdants * 100)} de tes mois finiraient en perte : garde d&apos;autres revenus et une réserve.</>}</p>
        </Card>
      </div>
      <p className="j-note" style={{ margin: 0 }}>Ces calculs partent de tes trades passés, ils ne promettent rien. Tes 100 derniers trades comptent, comptes archivés compris.{B.estimes > 0 && ` ${B.estimes} trade${B.estimes > 1 ? "s n'ont" : " n'a"} pas de stop : leur R est estimé avec ta perte moyenne.`}</p>
      {m}
    </div>
  )
}
