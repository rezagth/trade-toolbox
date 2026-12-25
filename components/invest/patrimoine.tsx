"use client"

/** Patrimoine : ce que tu as, ce que tu dois, ce que tu peux investir et où mettre le prochain euro. */
import { useEffect, useMemo, useState } from "react"
import { ChartPie, Download, LineChart as Courbe, Plus, Trash2, Upload, Wallet, WalletCards } from "lucide-react"
import { bilan, CRISES, depuisProjets, encaisse, projection, repartition, type Bilan } from "@/lib/invest/calc"
import { CLASSES, GENRES, nouvelId, reglagesDefaut, type Classe, type Genre, type Reglages } from "@/lib/invest/types"
import { Card, Empty, Kpi, LineChart } from "@/components/journal/ui"
import { aujourdhui, Cadre, court, eur, eurS, Ligne, nb, Nombre, pc, useFiches, useVue, type Fiches } from "./kit"

const ECRANS = { bilan: { nom: "Vue d'ensemble", icone: ChartPie }, saisie: { nom: "Ce que j'ai", icone: WalletCards }, avenir: { nom: "Avenir et crises", icone: Courbe } }
const COUL: Record<Classe, string> = { cash: "#86c5ee", bourse: "#5fdcae", immo: "#f0c36c", entreprise: "#e39a6b", trading: "#a995e8", crypto: "#e88fb4", autre: "#9aaba7" }
const KL = Object.keys(CLASSES) as Classe[]

export function PatrimoineApp() {
  const F = useFiches(), { vue, va } = useVue("bilan"), FF = F as Fiches, { data, pose } = F, reg = { ...reglagesDefaut, ...data?.reglages[0] }
  const calc = useMemo(() => { if (!data) return null; const p = depuisProjets(data.bien, data.cible), r = { ...reglagesDefaut, ...data.reglages[0] }; return { b: bilan([...data.actif, ...p.actifs], [...data.dette, ...p.dettes], [...data.flux, ...p.flux], r), p } }, [data])
  // Une photo par mois, pour la courbe : celle du mois courant suit les changements
  const mois = aujourdhui().slice(0, 7), vieille = data?.photo.find((x) => x.id === mois)
  useEffect(() => { if (!calc || (!calc.b.actifs && !calc.b.dettes) || (vieille && Math.round(vieille.net) === Math.round(calc.b.net) && Math.round(vieille.actifs) === Math.round(calc.b.actifs))) return; pose("photo", { id: mois, actifs: calc.b.actifs, dettes: calc.b.dettes, net: calc.b.net }) }, [calc, vieille, mois, pose])
  const vide = !!data && !data.actif.length && !data.flux.length && !calc?.p.actifs.length
  return (
    <Cadre nom="Patrimoine" icone={Wallet} ecrans={ECRANS} vue={vue} va={va} F={F} titre={ECRANS[vue as keyof typeof ECRANS]?.nom ?? "Vue d'ensemble"} actions={data && <Sauvegarde F={FF} />}>
      {calc && (vue === "saisie" ? <Saisie F={FF} auto={calc.p} /> : vide ? <Empty><b style={{ color: "var(--text)", fontSize: 16 }}>Dis d&apos;abord ce que tu as</b><br />Tes comptes, tes crédits, tes revenus et tes dépenses : cinq minutes suffisent.<br /><button className="j-btn pri" style={{ marginTop: 14 }} onClick={() => va("saisie")}><Plus size={15} />Remplir</button></Empty> : vue === "avenir" ? <Avenir F={FF} b={calc.b} reg={reg} /> : <Vue F={FF} b={calc.b} reg={reg} />)}
    </Cadre>
  )
}

function Vue({ F, b, reg }: { F: Fiches; b: Bilan; reg: Reglages }) {
  const R = repartition(b, reg.cibles), ph = [...F.data.photo].sort((x, y) => x.id.localeCompare(y.id)), manqueReserve = Math.max(0, b.reserve - b.cash), somme = KL.reduce((s, k) => s + (reg.cibles[k] ?? 0), 0)
  const conseil = b.revenus && b.epargne < 0 ? { t: `Tu dépenses ${eur(-b.epargne)} de plus que tu ne gagnes chaque mois`, d: "Avant tout investissement, il faut repasser au-dessus de zéro." } : manqueReserve > 0 ? { t: `Mets d'abord ${eur(manqueReserve)} de côté`, d: `C'est ce qui manque pour tenir ${nb(reg.reserve, 0)} mois sans revenu.${b.epargne > 0 ? ` À ton rythme, il faut environ ${Math.ceil(manqueReserve / b.epargne)} mois.` : ""}` } : b.investissable > 0 ? { t: `Tu peux investir ${eur(b.investissable)}`, d: R.prochain ? `La catégorie la plus en retard sur ton objectif : ${CLASSES[R.prochain].toLowerCase()}.` : "Ta répartition est proche de ton objectif." } : { t: "Ajoute tes dépenses pour savoir ce que tu peux investir", d: "La réserve de sécurité se calcule avec elles." }
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <section className="iv-rep" data-n={b.revenus && b.epargne < 0 ? "grave" : manqueReserve > 0 ? "attention" : "bon"}><small>Ta prochaine étape</small><b>{conseil.t}</b><p>{conseil.d}</p></section>
      <div className="j-kpis"><Kpi label="Valeur nette" value={eur(b.net)} sub={`${eur(b.actifs)} possédés, ${eur(b.dettes)} dus`} /><Kpi label="Épargne par mois" value={eurS(b.epargne)} sub={b.revenus ? `${pc((b.epargne / b.revenus) * 100, 0)} de tes revenus` : "revenus à saisir"} /><Kpi label="Réserve" value={b.moisDeReserve == null ? "—" : `${nb(b.moisDeReserve)} mois`} sub={`objectif ${nb(reg.reserve, 0)} mois, soit ${eur(b.reserve)}`} /><Kpi label="Crédits sur revenus" value={pc(b.taux, 0)} sub="35 % au plus pour un nouveau crédit" /></div>
      <div className="iv-2">
        <div><Card title="Où est ton argent" sub="La barre blanche marque ton objectif."><div>{R.lignes.map((l) => <div key={l.classe} className="iv-ec"><span>{CLASSES[l.classe]}</span><div role="img" aria-label={`${CLASSES[l.classe]} : ${pc(l.part, 0)}, objectif ${pc(l.cible, 0)}`}><i style={{ width: `${Math.max(0, Math.min(100, l.part))}%`, background: COUL[l.classe] }} />{l.cible > 0 && <u style={{ left: `calc(${l.cible}% - 1px)` }} />}</div><span>{court(l.valeur)} · {pc(l.part, 0)}</span></div>)}</div></Card>
          <Card title="Évolution">{ph.length < 2 ? <p className="j-note">Une photo est prise chaque mois. La courbe apparaît dès le deuxième.</p> : <LineChart label="Valeur nette par mois" zero={false} series={[{ values: ph.map((x) => x.net), color: "#5fdcae", fill: true }]} labels={[ph[0].id, ph.at(-1)!.id]} />}</Card></div>
        <div><Card title="Tes objectifs" sub={somme === 100 ? "Total : 100 %" : `Total : ${nb(somme, 0)} %, ramené à 100 % dans les calculs`}><div className="j-form"><Nombre label="Réserve de sécurité" v={reg.reserve} pose={(reserve) => F.pose("reglages", { ...reg, reserve })} u="mois" />{KL.map((k) => <Nombre key={k} label={CLASSES[k]} v={reg.cibles[k] ?? 0} pose={(x) => F.pose("reglages", { ...reg, cibles: { ...reg.cibles, [k]: Math.min(100, x) } })} u="%" />)}</div><p className="j-note" style={{ margin: "12px 0 0" }}>Répartition de départ à adapter : c&apos;est un exemple, pas un conseil personnalisé.</p></Card></div>
      </div>
    </div>
  )
}

function Saisie({ F, auto }: { F: Fiches; auto: ReturnType<typeof depuisProjets> }) {
  const D = F.data, X = ({ g, id, n }: { g: Genre; id: string; n: string }) => <button aria-label={`Supprimer ${n || "la ligne"}`} title="Supprimer" onClick={() => F.ote(g, id)}><Trash2 size={15} className="j-dim" /></button>
  const plus = (f: () => void) => <button className="j-btn sm pri" onClick={f}><Plus size={14} />Ajouter</button>
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <Card title="Ce que tu possèdes" sub="Un compte financé par une prop firm n'est pas à toi : ne compte que tes fonds propres." right={plus(() => F.pose("actif", { id: nouvelId(), nom: "", classe: "cash", valeur: 0, maj: aujourdhui() }))}><div className="j-scroll"><table className="iv-t"><tbody>
        {D.actif.map((a) => <tr key={a.id}><td className="t"><input aria-label="Nom" value={a.nom} maxLength={80} placeholder="Livret A, PEA, voiture…" onChange={(e) => F.pose("actif", { ...a, nom: e.target.value })} /></td><td><select aria-label="Catégorie" value={a.classe} onChange={(e) => F.pose("actif", { ...a, classe: e.target.value as Classe })}>{KL.map((k) => <option key={k} value={k}>{CLASSES[k]}</option>)}</select></td><td style={{ width: 170 }}><Cell v={a.valeur} n="Valeur" pose={(valeur) => F.pose("actif", { ...a, valeur, maj: aujourdhui() })} /></td><td className="r"><X g="actif" id={a.id} n={a.nom} /></td></tr>)}
        {auto.actifs.map((a) => <tr key={a.id}><td className="t">{a.nom}</td><td className="j-dim">{CLASSES[a.classe]}, repris de {a.id.startsWith("bien") ? "Immobilier" : "Rachat"}</td><td className="r"><b>{eur(a.valeur)}</b></td><td /></tr>)}
        {!D.actif.length && !auto.actifs.length && <tr><td className="j-dim">Rien pour l&apos;instant.</td></tr>}
      </tbody></table></div></Card>
      <Card title="Ce que tu dois" right={plus(() => F.pose("dette", { id: nouvelId(), nom: "", reste: 0, taux: 0, mensualite: 0, fin: "" }))}><div className="j-scroll"><table className="iv-t"><thead><tr><th>Crédit</th><th>Reste à payer</th><th>Par mois</th><th /></tr></thead><tbody>
        {D.dette.map((d) => <tr key={d.id}><td className="t"><input aria-label="Nom" value={d.nom} maxLength={80} placeholder="Crédit auto, prêt étudiant…" onChange={(e) => F.pose("dette", { ...d, nom: e.target.value })} /></td><td style={{ width: 170 }}><Cell v={d.reste} n="Reste à payer" pose={(reste) => F.pose("dette", { ...d, reste })} /></td><td style={{ width: 150 }}><Cell v={d.mensualite} n="Mensualité" pose={(mensualite) => F.pose("dette", { ...d, mensualite })} /></td><td className="r"><X g="dette" id={d.id} n={d.nom} /></td></tr>)}
        {auto.dettes.map((d) => <tr key={d.id}><td className="t">{d.nom}</td><td><b>{eur(d.reste)}</b></td><td>{d.mensualite ? eur(d.mensualite) : "—"}</td><td /></tr>)}
        {!D.dette.length && !auto.dettes.length && <tr><td className="j-dim" colSpan={4}>Aucune dette.</td></tr>}
      </tbody></table></div></Card>
      {(["revenu", "depense"] as const).map((s) => <Card key={s} title={s === "revenu" ? "Ce qui rentre" : "Ce qui sort"} sub={s === "depense" ? "Sans les crédits, déjà comptés au-dessus." : "Net, après impôt."} right={plus(() => F.pose("flux", { id: nouvelId(), nom: "", sens: s, montant: 0, rythme: "mois" }))}><div className="j-scroll"><table className="iv-t"><tbody>
        {D.flux.filter((f) => f.sens === s).map((f) => <tr key={f.id}><td className="t"><input aria-label="Nom" value={f.nom} maxLength={80} placeholder={s === "revenu" ? "Salaire, missions…" : "Loyer, courses, abonnements…"} onChange={(e) => F.pose("flux", { ...f, nom: e.target.value })} /></td><td style={{ width: 170 }}><Cell v={f.montant} n="Montant" pose={(montant) => F.pose("flux", { ...f, montant })} /></td><td><select aria-label="Rythme" value={f.rythme} onChange={(e) => F.pose("flux", { ...f, rythme: e.target.value as "mois" | "trimestre" | "an" })}><option value="mois">par mois</option><option value="trimestre">par trimestre</option><option value="an">par an</option></select></td><td className="r"><X g="flux" id={f.id} n={f.nom} /></td></tr>)}
        {s === "revenu" && auto.flux.map((f) => <tr key={f.id}><td className="t">{f.nom}</td><td><b>{eur(f.montant)}</b></td><td className="j-dim">par mois, repris d&apos;Immobilier</td><td /></tr>)}
        {!D.flux.some((f) => f.sens === s) && !(s === "revenu" && auto.flux.length) && <tr><td className="j-dim">Rien pour l&apos;instant.</td></tr>}
      </tbody></table></div></Card>)}
    </div>
  )
}
const Cell = ({ v, pose, n }: { v: number; pose: (v: number) => void; n: string }) => <div className="iv-cell"><Nombre label={n} v={v} pose={pose} /></div>

function Avenir({ F, b, reg }: { F: Fiches; b: Bilan; reg: Reglages }) {
  const [ans, setAns] = useState(15), [plus, setPlus] = useState(0), P = projection(b.net, b.epargne + plus, reg.rendement, ans), bas = projection(b.net, b.epargne + plus, Math.max(0, reg.rendement - 3), ans)
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <Card title={`Dans ${ans} ans : ${court(P.at(-1))}`} sub={`Si tout ton patrimoine rapporte ${nb(reg.rendement)} % par an et que tu places ${eur(b.epargne + plus)} par mois. En pointillé, avec 3 points de moins. Calcul simple, pas une promesse.`}>
        <LineChart label="Valeur nette projetée" series={[{ values: P, color: "#5fdcae", fill: true }, { values: bas, color: "#f0c36c", dash: true }]} labels={["Aujourd'hui", `Dans ${ans} ans`]} height={220} />
        <div className="j-form" style={{ marginTop: 16 }}><Nombre label="Durée" v={ans} pose={(x) => setAns(Math.max(1, Math.min(50, Math.round(x))))} u="ans" /><Nombre label="Rendement supposé" v={reg.rendement} pose={(x) => F.pose("reglages", { ...reg, rendement: Math.min(20, x) })} u="%" /><Nombre label="Épargne en plus par mois" v={plus} pose={setPlus} /></div>
      </Card>
      <Card title="Si une crise arrive" sub="Baisses du même ordre que dans des crises passées. La dette, elle, ne baisse pas.">{CRISES.map((c) => { const p = encaisse(b, c.choc); return <Ligne key={c.nom} n={<><b style={{ color: "var(--text)", fontWeight: 600 }}>{c.nom}</b> : tu perds {eur(-p)}</>} v={`il te reste ${eur(b.net + p)}`} cls={b.net + p < 0 ? "j-down" : ""} /> })}</Card>
    </div>
  )
}

/** Copie de toutes les fiches d'investissement dans un fichier, et retour en arrière depuis ce fichier. */
function Sauvegarde({ F }: { F: Fiches }) {
  const [msg, setMsg] = useState<string | null>(null)
  const exporte = () => { const u = URL.createObjectURL(new Blob([JSON.stringify(F.data, null, 1)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = `investissement-${aujourdhui()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000) }
  const importe = async (f: File | undefined) => { if (!f) return; try { const d = JSON.parse(await f.text()) as Record<string, { id?: unknown }[]>; let n = 0; for (const g of GENRES) for (const x of Array.isArray(d[g]) ? d[g] : []) if (x && typeof x.id === "string") { F.pose(g, x as never); n++ } setMsg(n ? `${n} fiches restaurées` : "Aucune fiche dans ce fichier") } catch { setMsg("Fichier illisible") } }
  return <>{msg && <span className="j-sub" role="status">{msg}</span>}<button className="j-btn" onClick={exporte}><Download size={15} />Sauvegarder</button><label className="j-btn" style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 15px", borderRadius: 999, border: "1px solid var(--line2)", fontSize: 13, cursor: "pointer" }}><Upload size={15} />Restaurer<input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={(e) => { void importe(e.target.files?.[0]); e.target.value = "" }} /></label></>
}
