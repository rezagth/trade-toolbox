"use client"
/** Assistant, setups, plan de trade, alertes et replay : la partie décision de l'app Order Flow. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react"
import { actionDecision, CLE_PLAN, type PlanTrade } from "@/components/decision/trade"
import type { Frein } from "@/lib/decision/calc"
import { calcule, type CompteT } from "@/lib/decision/taille"
import type { Bougie } from "@/lib/orderflow/calculs"
import { regime, type Gamma } from "@/lib/orderflow/gamma"
import { MARCHE, type MarcheId } from "@/lib/orderflow/marches"
import { fmtQ, SIGNAUX, vitesse, type Moteur } from "@/lib/orderflow/moteur"
import { bilan, rejoue, SETUPS, type Condition, type Essai, type Etude, type Setup, type SetupId } from "@/lib/orderflow/strategie"
import type { PlanG } from "./graphe"
import { heure, useTic } from "./outils"
import type { Fmt } from "./panneaux"

const cl = (c: number) => (c > 0 ? "of-a" : c < 0 ? "of-v" : ""), v2 = (x: number, d = 2) => x.toFixed(d).replace(".", ","), sg = (x: number, d = 2) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${v2(Math.abs(x), d)}`
const ETAT = { complet: "Conditions réunies", "en cours": "En formation", "sans flux": "Flux manquant", rate: "Invalidé" } as const
const MARQUE = { oui: "✓", attente: "…", non: "✕", inconnu: "?" } as const, LIRE = { oui: "remplie", attente: "en attente", non: "non remplie", inconnu: "donnée absente" } as const
const Cond = ({ l }: { l: Condition[] }) => <ul className="of-cond">{l.map((c) => <li key={c.nom} data-e={c.etat}><i aria-label={LIRE[c.etat]}>{MARQUE[c.etat]}</i><span>{c.nom}{!c.req && <small> facultatif</small>}<em>{c.txt}</em></span></li>)}</ul>

/** Prix du plan tiré d'un setup : entrée au prix du moment (ou à la zone si elle n'est pas atteinte), stop derrière l'extrême, objectif en R. */
export function planDe(s: Setup, P: number, rr: number): PlanG | null { if (s.stop == null) return null; const z = s.zone ? (s.cote > 0 ? s.zone.haut : s.zone.bas) : null, e = z != null && (P - z) * s.cote > 0 ? z : P, R = (e - s.stop) * s.cote; return R > 0 ? { sens: s.cote, entree: e, stop: s.stop, cible: e + s.cote * R * rr } : null }

// ─── Assistant ───────────────────────────────────────────────────────────────
export function Assistant({ m, e, g, fmt, rr, prepare, autre }: { m: Moteur; e: Etude | null; g: Gamma | null; fmt: Fmt; rr: number; prepare: (p: PlanG) => void; autre: string | null }) {
  useTic(m, 1000); const P = m.prix; if (P == null || !e) return <p className="of-vide">L&apos;assistant a besoin de quelques heures de bougies. Lecture de l&apos;historique…</p>
  const t = m.maintenant(), s = e.setups.find((x) => x.etat !== "rate") ?? e.setups[0] ?? null, reg = g ? regime(g, P) : null, f = m.serie(60).filter((b) => b.t > t - 4 * 60_000), v = f.reduce((a, b) => a + b.v, 0), d = f.reduce((a, b) => a + b.d, 0), jour = m.serie(300).filter((b) => b.t >= m.debutJour), cvd = jour.reduce((a, b) => a + b.d, 0)
  const ab = m.signaux.filter((x) => !x.faible && t - x.t < 15 * 60_000 && ["absorption", "iceberg", "divergence", "piege", "epuisement"].includes(x.type)).slice(-3).reverse(), vi = vitesse(m, t), der = e.cassures.at(-1), pl = s && s.etat !== "rate" ? planDe(s, P, rr) : null
  const haut = e.points.filter((p) => p.etat === "intact" && p.p > P).at(-1), bas = e.points.find((p) => p.etat === "intact" && p.p < P)
  const L: [string, string, number][] = [
    ["Biais D1 et H4", e.biais.txt, e.biais.cote], ["Position dans le range D1", e.biais.place == null ? "inconnue" : `${Math.round(e.biais.place * 100)} % : ${e.biais.place > 0.55 ? "premium (cher)" : e.biais.place < 0.45 ? "discount (bon marché)" : "milieu"}`, 0],
    ["Structure M5", der ? `${der.type} ${der.s > 0 ? "haussier" : "baissier"} à ${heure(der.t)}` : "aucune cassure récente", der?.s ?? 0],
    ["CRT", e.crt.length ? e.crt.map((c) => `H${c.T} ${c.cote > 0 ? "bas" : "haut"} pris${c.reintegre ? ", revenu dans le range" : ""}`).join(" · ") : "aucun range pris", e.crt[0]?.reintegre ? e.crt[0].cote : 0],
    ["SMT", !autre ? "pas de marché lié" : e.smt ? `divergence ${e.smt.cote > 0 ? "haussière" : "baissière"} avec ${e.smt.avec}` : `d'accord avec ${autre}`, e.smt?.cote ?? 0],
    ["Gamma", reg ? (reg === "freine" ? "positif, mouvements freinés" : "négatif, mouvements amplifiés") : "indisponible", 0],
    ["Delta, 3 minutes", v ? `${d >= 0 ? "+" : "−"}${fmtQ(Math.abs(d))} (${Math.round(Math.abs(d / v) * 100)} % du volume)` : "pas de flux", v && Math.abs(d / v) > 0.1 ? Math.sign(d) : 0], ["CVD de la séance", jour.length ? `${cvd >= 0 ? "+" : "−"}${fmtQ(Math.abs(cvd))}` : "pas de flux", jour.length ? Math.sign(cvd) : 0],
    ["Rythme", vi.rapport == null ? "pas de flux" : vi.rapport > 1.8 ? "accélération" : vi.rapport < 0.5 ? "ralentissement" : "normal", 0],
  ], c = s?.cote ?? 0, pour = c ? L.filter((x) => x[2] === c).length : 0, contre = c ? L.filter((x) => x[2] === -c).length : 0
  return (
    <div className="of-col of-defile">
      <div className="of-etat" data-e={!s || s.etat === "rate" ? "attendre" : s.etat === "complet" ? "confirmation" : "surveiller"} data-c={c}>
        <b>{!s || s.etat === "rate" ? "Rien à faire" : `${ETAT[s.etat]} : ${s.cote > 0 ? "achat" : "vente"}`}</b>
        <span>{!s || s.etat === "rate" ? "Aucun de tes setups ne se forme en ce moment." : `${SETUPS[s.id].nom}. ${s.etat === "complet" ? "À toi de décider." : s.etat === "sans flux" ? "La structure est bonne, mais le flux ne peut pas la confirmer ici." : `Prochaine étape : ${s.manque?.toLowerCase().replace("mss", "MSS").replace("m5", "M5").replace("fvg", "FVG").replace(" ob", " OB")}.`}`}</span>
        {s && s.etat !== "rate" && <div className="of-prog"><i style={{ width: `${s.fait * 100}%` }} /></div>}
      </div>
      {s && s.etat !== "rate" && <><Cond l={s.conditions} />
        <dl className="of-dl"><div><dt>Invalidation</dt><dd className="of-v">{s.stop != null ? fmt(s.stop) : "–"}</dd></div><div><dt>Liquidité visée</dt><dd>{s.objectif ? fmt(s.objectif.p) : "–"}</dd></div>{pl && s.objectif && <div className="of-2"><dt>{s.objectif.nom}</dt><dd>{v2(Math.max(0, ((s.objectif.p - pl.entree) * s.cote) / Math.abs(pl.entree - pl.stop)), 1)} R</dd></div>}</dl>
        {pl && <div className="of-act"><button className="of-btn" onClick={() => prepare(pl)}>Préparer ce trade</button><span>{pour} élément{pour > 1 ? "s" : ""} pour, {contre} contre</span></div>}</>}
      <h4 className="of-h">Ce que montre le marché</h4>
      <dl className="of-lis">{L.map(([k, x, s2]) => <div key={k}><dt>{k}</dt><dd className={cl(s2)}>{x}</dd></div>)}<div><dt>Liquidité au-dessus</dt><dd>{haut ? `${haut.nom}, ${fmt(haut.p)}` : "aucune proche"}</dd></div><div><dt>Liquidité en dessous</dt><dd>{bas ? `${bas.nom}, ${fmt(bas.p)}` : "aucune proche"}</dd></div></dl>
      {ab.length > 0 && <><h4 className="of-h">Réactions des 15 dernières minutes</h4><ul className="of-lis2">{ab.map((x) => <li key={x.id}><time className="of-mono">{heure(x.t)}</time><span><b className={cl(x.cote)}>{SIGNAUX[x.type].nom}</b> <small>{SIGNAUX[x.type].mesure ? "mesuré" : "déduit"}</small><em>{x.txt}</em></span></li>)}</ul></>}
      <p className="of-note">L&apos;assistant range des faits, il ne prévoit pas. Regarde l&apos;onglet Test des setups avant de lui faire confiance.</p>
    </div>
  )
}

// ─── Setups et tests ─────────────────────────────────────────────────────────
const AVIS = { court: "trop peu de cas", utile: "avantage mesuré", perdant: "perdant", hasard: "pas mieux que le hasard" } as const
type Test = { m: MarcheId; rr: number; l: Essai[]; de: number; a: number }
const tests = new Map<string, Test>()
const TableBilan = ({ l }: { l: Essai[] }) => { const B = [...(Object.keys(SETUPS) as SetupId[]).map((k) => bilan(k, l.filter((x) => x.id === k && x.r != null).map((x) => x.r!))), bilan("tous", l.filter((x) => x.r != null).map((x) => x.r!))].filter((b) => b.n); return <div className="of-large"><table className="of-t"><thead><tr><th>Setup</th><th>Cas</th><th>Gagnés</th><th>Moyenne</th><th title="La vraie moyenne est dans cet intervalle 95 fois sur 100">Marge</th><th title="Pire série de pertes cumulées">Creux</th></tr></thead><tbody>{B.map((b) => <tr key={b.id}><td>{b.id === "tous" ? <b>Tous</b> : SETUPS[b.id].nom}<em data-avis={b.avis === "perdant" ? "inverse" : b.avis}>{AVIS[b.avis]}</em></td><td className="of-mono">{b.n}</td><td className="of-mono">{Math.round((b.gagne / b.n) * 100)} %</td><td className={`of-mono ${cl(b.moy)}`}>{sg(b.moy)} R</td><td className="of-mono">{sg(b.bas, 1)} à {sg(b.haut, 1)}</td><td className="of-mono">{v2(b.creux, 0)} R</td></tr>)}</tbody></table></div> }
export function SetupsPanneau({ m, e, fmt, rr, metRr, essais, prepare }: { m: Moteur; e: Etude | null; fmt: Fmt; rr: number; metRr: (v: number) => void; essais: Essai[]; prepare: (p: PlanG) => void }) {
  useTic(m, 1500); const [ong, setOng] = useState<"direct" | "test" | "suivi">("direct"), [ouvert, setOuvert] = useState<string | null>(null), [p, setP] = useState<number | null>(null), [err, setErr] = useState<string | null>(null), [, maj] = useState(0), stop = useRef(false), cle = `${m.m.id}:${rr}`, T = tests.get(cle), P = m.prix ?? 0
  useEffect(() => () => { stop.current = true }, [])
  const lance = async () => {
    setErr(null); setP(0); stop.current = false; const id = m.m.id
    const lit = async (s: MarcheId): Promise<Bougie[]> => { const r = await fetch(`/api/orderflow?s=${s}&tf=60j`), d = await r.json(); if (!r.ok || !d.bougies?.length) throw new Error(d.erreur ?? d.error ?? "historique indisponible"); return (d.bougies as number[][]).map((b) => ({ t: b[0] * 1000, o: b[1], h: b[2], l: b[3], c: b[4], v: b[5], d: null })) }
    try { const a = await lit(id), k = m.m.smt, b = k ? await lit(k).catch(() => null) : null, l = await rejoue(a, k && b ? { nom: MARCHE[k].court, b5: b, inverse: !!m.m.smtInverse } : null, { rr, cout: m.m.cout, avance: (x) => setP(x), arret: () => stop.current }); if (!stop.current) { tests.set(cle, { m: id, rr, l, de: a[0].t, a: a[a.length - 1].t }); maj((x) => x + 1) } } catch (q) { setErr((q as Error).message) } finally { setP(null) }
  }
  const mien = essais.filter((x) => x.m === m.m.id)
  return (
    <div className="of-col">
      <div className="of-sous">{([["direct", "En direct"], ["test", "Test sur 60 jours"], ["suivi", "Suivi réel"]] as const).map(([k, n]) => <button key={k} data-on={ong === k} onClick={() => setOng(k)}>{n}</button>)}<label className="of-fin">Objectif <select className="of-choix" value={rr} onChange={(q) => metRr(+q.target.value)}>{[1, 1.5, 2, 3].map((x) => <option key={x} value={x}>{String(x).replace(".", ",")} R</option>)}</select></label></div>
      <div className="of-reste of-defile">
        {ong === "direct" && (!e ? <p className="of-vide">Lecture de l&apos;historique…</p> : (Object.keys(SETUPS) as SetupId[]).map((id) => { const l = e.setups.filter((s) => s.id === id), s = l[0], k = s?.cle ?? id, on = ouvert === id, pl = s && s.etat !== "rate" ? planDe(s, P, rr) : null; return <section key={k} className="of-set" data-e={s?.etat ?? "absent"}><button aria-expanded={on} onClick={() => setOuvert(on ? null : id)}><span><b>{SETUPS[id].nom}</b><em>{s ? `${s.cote > 0 ? "Achat" : "Vente"} · ${ETAT[s.etat].toLowerCase()}${s.manque ? ` · ${s.etat === "rate" ? "" : "attend : "}${s.manque}` : ""}` : "pas présent"}</em></span>{s && <span className="of-mono">{s.conditions.filter((c) => c.req && c.etat === "oui").length}/{s.conditions.filter((c) => c.req).length}</span>}</button>{on && <><p className="of-note">{SETUPS[id].quoi}</p>{s && <Cond l={s.conditions} />}{s?.stop != null && <p className="of-inval">Invalidé {s.cote > 0 ? "sous" : "au-dessus de"} {fmt(s.stop)}</p>}{pl && <div className="of-act"><button className="of-btn" onClick={() => prepare(pl)}>Préparer ce trade</button></div>}</>}</section> }))}
        {ong === "test" && <><div className="of-bloc"><p>Rejoue tes cinq setups sur les bougies de 5 minutes du CME des 60 derniers jours, une par une, sans montrer la suite. Frais compris ({fmt(m.m.cout + 0).replace(/^−/, "")} par aller-retour).</p></div>
          {p != null ? <div className="of-act"><div className="of-prog"><i style={{ width: `${p * 100}%` }} /></div><button className="of-btn" onClick={() => { stop.current = true }}>Arrêter</button></div> : <div className="of-act"><button className="of-btn pri" onClick={() => void lance()}>{T ? "Refaire le test" : "Lancer le test"}</button></div>}{err && <p className="of-inval of-v">Test impossible : {err}</p>}
          {T && (T.l.length ? <><TableBilan l={T.l} /><p className="of-note">Du {new Date(T.de).toLocaleDateString("fr-FR")} au {new Date(T.a).toLocaleDateString("fr-FR")}, objectif {String(T.rr).replace(".", ",")} R. Structure seule : les confirmations du flux ne sont pas testées, car aucun historique gratuit de carnet n&apos;existe. Changer les réglages jusqu&apos;à trouver un bon chiffre ne prouve rien.</p></> : <p className="of-vide">Aucun setup complet sur la période.</p>)}</>}
        {ong === "suivi" && (mien.length ? <><TableBilan l={mien} /><table className="of-t"><tbody>{[...mien].reverse().slice(0, 30).map((x) => <tr key={x.cle + x.t}><td>{new Date(x.t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}<em>{SETUPS[x.id].nom}</em></td><td className={cl(x.cote)}>{x.cote > 0 ? "Achat" : "Vente"}</td><td className="of-mono">{fmt(x.prix)}</td><td className={`of-mono ${cl(x.r ?? 0)}`}>{x.r == null ? "en cours" : `${sg(x.r, 1)} R`}</td></tr>)}</tbody></table></> : <p className="of-vide">Chaque setup complet, flux compris, est noté ici quand l&apos;app est ouverte. Son résultat se calcule tout seul : stop, objectif, ou 24 heures.</p>)}
      </div>
    </div>
  )
}

// ─── Plan de trade ───────────────────────────────────────────────────────────
const nb = (t: string) => { const x = parseFloat(t.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : null }
function Prix({ nom, v, met, dec, c }: { nom: string; v: number | null; met: (v: number) => void; dec: number; c?: string }) {
  const [t, setT] = useState<string | null>(null)
  return <label><span className={c}>{nom}</span><input inputMode="decimal" value={t ?? (v == null ? "" : v.toFixed(dec).replace(".", ","))} onFocus={(e) => setT(e.target.value)} onChange={(e) => { setT(e.target.value); const x = nb(e.target.value); if (x != null && x > 0) met(x) }} onBlur={() => setT(null)} /></label>
}
export function PlanPanneau({ m, plan, met, decal, rr, risque, metRisque, agenda, alerte }: { m: Moteur; plan: PlanG | null; met: (p: PlanG | null) => void; decal: number; rr: number; risque: number | null; metRisque: (v: number | null) => void; agenda: { at: number; event: string; currency: string }[]; alerte: (p: number) => void }) {
  useTic(m, 1500); const sym = m.m.id, dec = m.m.dec, P = m.prix, [d, setD] = useState<{ sym: string; comptes: CompteT[]; risque: number } | null>(null), [frein, setFrein] = useState<Frein | null>(null), [err, setErr] = useState<string | null>(null), [dit, setDit] = useState<string | null>(null), [lot, setLot] = useState<Record<string, string>>({}), px = useRef<number | null>(null); px.current = P
  const lire = useCallback(() => { fetch(`/api/decision?comptes=${sym}&prix=${px.current ?? ""}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD({ sym, ...j }); setErr(null) }).catch((e: Error) => setErr(e.message)); fetch("/api/decision?etat=1").then((r) => (r.ok ? r.json() : null)).then((j) => j && setFrein(j.frein)).catch(() => {}) }, [sym])
  useEffect(() => { lire(); const i = setInterval(() => { if (!document.hidden) lire() }, 20 * 60_000); return () => clearInterval(i) }, [lire])
  const cree = (s: 1 | -1) => { if (P == null) return; const u = Math.max(m.unite() * 5, m.m.pas * 10); met({ sens: s, entree: P, stop: P - s * u, cible: P + s * u * rr }) }
  if (!plan) return <div className="of-col of-defile"><div className="of-vide"><p>Prépare un trade : le calcul de la taille suit tes règles, et le scénario s&apos;affiche sur le graphique.</p><div className="of-duo"><button className="of-btn" disabled={P == null} onClick={() => cree(1)}>Plan d&apos;achat</button><button className="of-btn" disabled={P == null} onClick={() => cree(-1)}>Plan de vente</button></div></div></div>
  const R = Math.abs(plan.entree - plan.stop), ratio = R ? Math.abs(plan.cible - plan.entree) / R : 0, ok = (plan.entree - plan.stop) * plan.sens > 0 && (plan.cible - plan.entree) * plan.sens > 0, pct = risque ?? d?.risque ?? 0.5, an = agenda.find((a) => a.at > Date.now() - 5 * 60_000 && a.at < Date.now() + 45 * 60_000), f = (v: number) => (v + decal).toFixed(dec).replace(".", ",")
  const ecrit = [`${plan.sens > 0 ? "ACHAT" : "VENTE"} ${sym}`, `Entrée ${f(plan.entree)}`, `Stop ${f(plan.stop)}`, `Objectif ${f(plan.cible)} (${v2(ratio, 1)} R)`, `Risque ${v2(pct)} %`]
  const note = () => { try { localStorage.setItem(CLE_PLAN, JSON.stringify({ at: Date.now(), sym, sens: plan.sens > 0 ? "long" : "short", prix: f(plan.entree), stop: f(plan.stop), cible: f(plan.cible) } satisfies PlanTrade)); localStorage.setItem("ttb-decision-sym", JSON.stringify(sym)) } catch { /* stockage indisponible */ } window.dispatchEvent(new Event("ttb-trade")) }
  return (
    <div className="of-col of-defile">
      {frein?.arret && <p className="of-stop" role="alert">{frein.motif}</p>}{an && <p className="of-stop am">{an.currency} {an.event} à {heure(an.at)} : évite d&apos;entrer juste avant.</p>}
      <div className="of-duo pad"><button className="of-btn" data-s={plan.sens > 0 ? "a" : ""} onClick={() => plan.sens < 0 && met({ sens: 1, entree: plan.entree, stop: plan.entree - R, cible: plan.entree + R * ratio })}>Achat</button><button className="of-btn" data-s={plan.sens < 0 ? "v" : ""} onClick={() => plan.sens > 0 && met({ sens: -1, entree: plan.entree, stop: plan.entree + R, cible: plan.entree - R * ratio })}>Vente</button></div>
      <div className="of-prix"><Prix nom="Entrée" dec={dec} v={plan.entree + decal} met={(v) => met({ ...plan, entree: v - decal })} /><Prix nom="Stop" c="of-v" dec={dec} v={plan.stop + decal} met={(v) => met({ ...plan, stop: v - decal })} /><Prix nom="Objectif" c="of-a" dec={dec} v={plan.cible + decal} met={(v) => met({ ...plan, cible: v - decal })} /></div>
      <div className="of-sous"><span>Objectif</span>{[1, 1.5, 2, 3].map((x) => <button key={x} data-on={Math.abs(ratio - x) < 0.02} onClick={() => met({ ...plan, cible: plan.entree + plan.sens * R * x })}>{String(x).replace(".", ",")} R</button>)}</div>
      <div className="of-sous"><span>Risque</span>{[null, 0.25, 0.5, 1].map((x) => <button key={String(x)} data-on={risque === x} onClick={() => metRisque(x)}>{x == null ? `Mon plan${d ? ` (${v2(d.risque).replace(/,?0+$/, "")} %)` : ""}` : `${String(x).replace(".", ",")} %`}</button>)}</div>
      {!ok && <p className="of-inval of-v">Le stop et l&apos;objectif doivent être de part et d&apos;autre de l&apos;entrée.</p>}
      {ok && (err ? <p className="of-inval">Taille indisponible : {err}</p> : !d || d.sym !== sym ? <p className="of-note">Calcul de la taille…</p> : !d.comptes.length ? <p className="of-inval">Crée tes comptes dans le journal pour connaître la taille à prendre.</p> : d.comptes.map((c) => { const t = calcule(c, R, pct); return <div key={c.id} className="of-compte" data-n={t?.niveau ?? "?"}><span>{c.nom}</span>{t ? <><b className="of-mono">{t.niveau === "trop" ? "–" : `${v2(t.lots)} lot`}</b><small>{t.niveau === "trop" ? "" : `perte possible ${Math.round(t.perte)} $ · gain visé ${Math.round(t.perte * ratio)} $. `}{t.dit}</small></> : <form onSubmit={(q) => { q.preventDefault(); const v = nb(lot[c.id] ?? ""); if (v) void actionDecision({ action: "lot", compte: c.id, sym, v }).then(lire, (e: Error) => setErr(e.message)) }}><label>Combien de $ rapporte 1 lot quand {sym} bouge de 1 ?<input className="of-petit" inputMode="decimal" value={lot[c.id] ?? ""} onChange={(q) => setLot({ ...lot, [c.id]: q.target.value })} /></label><button className="of-btn">Garder</button></form>}</div> }))}
      <div className="of-act"><button className="of-btn pri" disabled={!ok} onClick={note}>Noter ce trade</button><button className="of-btn" onClick={() => navigator.clipboard.writeText(ecrit.join("\n")).then(() => { setDit("Copié"); setTimeout(() => setDit(null), 2000) }, () => setDit("Copie refusée"))}>{dit ?? "Copier l'ordre"}</button><button className="of-btn" onClick={() => alerte(plan.entree)}>Alerte à l&apos;entrée</button><button className="of-btn" onClick={() => met(null)}>Effacer</button></div>
      <ul className="of-regles"><li>Deux pertes de suite : la journée est finie.{frein && ` Aujourd'hui : ${frein.suite} perte${frein.suite > 1 ? "s" : ""} de suite, ${sg(frein.r, 1)} R.`}</li><li>Pas de prise de profit partielle.</li><li>Stop derrière l&apos;extrême du sweep.</li></ul>
      <p className="of-note">L&apos;app ne passe aucun ordre : tu le recopies toi-même sur ta plateforme. Glisse les trois lignes sur le graphique pour ajuster.</p>
    </div>
  )
}

// ─── Alertes ─────────────────────────────────────────────────────────────────
export type Alerte = { id: string; m: MarcheId; p: number; haut: boolean; at: number; fait?: number }
export function AlertesPanneau({ m, l, met, fmtDe, ajoute, decal }: { m: Moteur; l: Alerte[]; met: (l: Alerte[]) => void; fmtDe: (id: string) => Fmt; ajoute: (p: number) => void; decal: number }) {
  useTic(m, 1500); const [v, setV] = useState(""), [n, setN] = useState(() => (typeof Notification === "undefined" ? "denied" : Notification.permission)), x = nb(v), ok = x != null && m.prix != null && Math.abs((x - decal) / m.prix - 1) < 0.2
  return <div className="of-col"><form className="of-sous" onSubmit={(e) => { e.preventDefault(); if (ok) { ajoute(x! - decal); setV("") } }}><input className="of-petit large" inputMode="decimal" aria-label="Prix de l'alerte" placeholder={m.prix != null ? fmtDe(m.m.id)(m.prix) : "prix"} value={v} onChange={(e) => setV(e.target.value)} /><button className="of-btn" disabled={!ok}>Ajouter</button>{n === "default" && <button type="button" className="of-fin" onClick={() => void Notification.requestPermission().then(setN)}>Autoriser les notifications</button>}</form>
    <div className="of-reste of-defile">{l.length ? [...l].sort((a, b) => Number(!!a.fait) - Number(!!b.fait) || b.at - a.at).map((a) => <div key={a.id} className="of-al" data-f={!!a.fait}><span>{MARCHE[a.m].court}</span><b className="of-mono">{fmtDe(a.m)(a.p)}</b><em>{a.fait ? `touchée à ${heure(a.fait)}` : a.haut ? "si le prix monte jusque-là" : "si le prix descend jusque-là"}</em><button className="of-ic" aria-label="Supprimer l'alerte" onClick={() => met(l.filter((y) => y.id !== a.id))}><X size={13} /></button></div>) : <p className="of-vide">Aucune alerte. Tape un prix, ou fais un clic droit sur le graphique.</p>}<p className="of-note">Les alertes d&apos;ici sonnent quand l&apos;app est ouverte. Pour être prévenu app fermée, utilise ALRT dans le terminal.</p></div></div>
}

// ─── Commandes du replay ─────────────────────────────────────────────────────
export function BarreRejeu({ t, debut, fin, va, quitte }: { t: number; debut: number; fin: number; va: (t: number) => void; quitte: () => void }) {
  const [joue, setJoue] = useState(false), [vit, setVit] = useState(10), ref = useRef(t); ref.current = t; const f = useRef(va); f.current = va
  useEffect(() => { if (!joue) return; let der = performance.now(); const i = setInterval(() => { const n = performance.now(), d = n - der; der = n; if (ref.current >= fin) return setJoue(false); f.current(ref.current + d * vit) }, 250); return () => clearInterval(i) }, [joue, vit, fin])
  const jours = useMemo(() => new Date(t).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), [t])
  return <div className="of-rejeu"><b>Replay</b><button className="of-ic" aria-label="Reculer de cinq minutes" onClick={() => va(t - 300_000)}><SkipBack size={14} /></button><button className="of-ic" aria-label={joue ? "Pause" : "Lecture"} onClick={() => setJoue(!joue)}>{joue ? <Pause size={15} /> : <Play size={15} />}</button><button className="of-ic" aria-label="Avancer de cinq minutes" onClick={() => va(t + 300_000)}><SkipForward size={14} /></button><select className="of-choix" aria-label="Vitesse" value={vit} onChange={(e) => setVit(+e.target.value)}>{[1, 5, 10, 30, 60, 300].map((v) => <option key={v} value={v}>×{v}</option>)}</select><input type="range" aria-label="Moment du replay" min={debut} max={fin} step={60_000} value={t} onChange={(e) => va(+e.target.value)} /><span className="of-mono">{jours}</span><button className="of-btn" onClick={quitte}>Revenir au direct</button></div>
}
