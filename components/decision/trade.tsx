"use client"

/** Bouton « Trade » et sa boîte : note une occasion prise ou refusée avec son contexte, et montre le frein du jour. */
import { Check, OctagonAlert, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { contexteHeure, lis, RAISONS, ratio, symbole, verifie, type Contexte, type Decision, type Frein, type OrderFlow, type Reglages, type Sens } from "@/lib/decision/calc"
import { calcule, type CompteT } from "@/lib/decision/taille"
import "./trade.css"

const MARCHES = ["XAUUSD", "NAS100", "US500", "US30", "EURUSD", "GBPUSD"]
type Etat = { frein: Frein; reglages: Reglages; ouverts: Decision[] }
type Ctx = { sym: string; ctx: Omit<Contexte, "of">; prix: number | null; decimales: number; nom: string }
export type LectureOf = { m: string; t: number; etat: string; cote: 1 | -1 | 0; phrase: string }
/** L'app Order Flow y dépose sa lecture toutes les dix secondes ; au-delà de deux minutes elle ne vaut plus rien. */
export const CLE_OF = "ttb-orderflow-lecture"
/** Un trade préparé ailleurs (plan de l'app Order Flow) remplit la boîte s'il date de moins d'une minute. */
export const CLE_PLAN = "ttb-decision-plan"
export type PlanTrade = { at: number; sym: string; sens: Sens; prix: string; stop: string; cible: string }
const canal = "ttb-decision", CLE_ECART = "ttb-decision-ecart"
const lit = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }
const pose = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage indisponible */ } }
const nb = (t: string) => { const x = parseFloat(t.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : NaN }
const ec = (v: number, d: number) => v.toFixed(d).replace(".", ",")
const signe = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${ec(Math.abs(v), d)}`

async function api<T>(url: string, corps?: unknown): Promise<T> { const r = await fetch(url, corps ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) } : { cache: "no-store" }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j as { error?: string }).error ?? `Erreur ${r.status}`); return j as T }
export const actionDecision = <T = { decision: Decision }>(c: Record<string, unknown>) => api<T>("/api/decision", c).then((r) => { try { const b = new BroadcastChannel(canal); b.postMessage(1); b.close() } catch { /* ancien navigateur */ } window.dispatchEvent(new Event(canal)); return r })
/** Rappelle `f` quand une décision change, dans cette page ou dans une autre fenêtre. */
export function useDecisions(f: () => void) { const r = useRef(f); r.current = f; useEffect(() => { const h = () => r.current(); let b: BroadcastChannel | null = null; try { b = new BroadcastChannel(canal); b.onmessage = h } catch { /* ancien navigateur */ } window.addEventListener(canal, h); return () => { b?.close(); window.removeEventListener(canal, h) } }, []) }

/** Lecture de l'order flow pour ce sens : la réaction du marché va-t-elle avec le trade ? */
export function etatOf(l: LectureOf | null, sym: string, sens: Sens, now: number): { etat: OrderFlow; phrase: string | null } {
  if (!l || l.m !== sym || now - l.t > 120_000) return { etat: "absent", phrase: null }
  const s = sens === "long" ? 1 : -1; return { etat: l.cote === 0 || l.etat === "attendre" || l.etat === "surveiller" ? "neutre" : l.cote === s ? "confirme" : "contre", phrase: l.phrase.slice(0, 240) }
}

export function BoutonTrade({ className, sym, children, raccourci = true }: { className?: string; sym?: string; children?: ReactNode; raccourci?: boolean }) {
  const [ouvert, setOuvert] = useState(false), [etat, setEtat] = useState<Etat | null>(null), [panne, setPanne] = useState(false), ferme = useCallback(() => setOuvert(false), [])
  const maj = useCallback(() => { if (document.visibilityState === "visible") api<Etat>("/api/decision?etat=1").then((e) => { setEtat(e); setPanne(false) }).catch(() => setPanne(true)) }, [])
  useEffect(() => { maj(); const i = setInterval(maj, 20 * 60_000); return () => clearInterval(i) }, [maj]); useDecisions(maj)
  useEffect(() => { if (ouvert) maj() }, [ouvert, maj]) // le frein affiché est celui de maintenant
  useEffect(() => { const h = (e: KeyboardEvent) => { if (raccourci && e.altKey && e.code === "KeyT" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setOuvert(true) } }, o = () => setOuvert(true); window.addEventListener("keydown", h); window.addEventListener("ttb-trade", o); return () => { window.removeEventListener("keydown", h); window.removeEventListener("ttb-trade", o) } }, [raccourci])
  return <>
    <button className={className} onClick={() => setOuvert(true)} title={etat?.frein.motif ?? "Noter un trade pris ou refusé (Alt+T)"}>{children ?? "Trade"}{etat?.frein.arret && <i className="tr-point" aria-label="frein activé" />}</button>
    {ouvert && createPortal(<Boite sym={sym} etat={etat} panne={panne} maj={maj} ferme={ferme} />, document.body)}
  </>
}

function Boite({ sym: s0, etat, panne, maj, ferme }: { sym?: string; etat: Etat | null; panne: boolean; maj: () => void; ferme: () => void }) {
  const [vue, setVue] = useState<"decide" | "encours">("decide"), [sym, setSym] = useState(() => symbole(s0 || lit("ttb-decision-sym", "XAUUSD"))), [autre, setAutre] = useState(""), [sens, setSens] = useState<Sens | null>(null)
  const [prix, setPrix] = useState(""), [stop, setStop] = useState(""), [cible, setCible] = useState(""), [rr, setRr] = useState<number | null>(2), [c, setC] = useState<Ctx | null>(null), [errC, setErrC] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null), [occupe, setOccupe] = useState(false), [fait, setFait] = useState<Decision | null>(null), [sur, setSur] = useState(false), touche = useRef(false), [t, setT] = useState(() => Date.now()), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 5000); return () => clearInterval(i) }, [])
  useEffect(() => { const avant = document.activeElement as HTMLElement | null; ref.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); ferme() } }; window.addEventListener("keydown", k, true); return () => { window.removeEventListener("keydown", k, true); avant?.focus?.() } }, [ferme])
  useEffect(() => {
    let ok = true; setC(null); setErrC(null); setPrix(""); setStop(""); setCible(""); touche.current = false; pose("ttb-decision-sym", sym)
    const pl = lit<PlanTrade | null>(CLE_PLAN, null); if (pl && pl.sym === sym && Date.now() - pl.at < 60_000) { touche.current = true; setSens(pl.sens); setPrix(pl.prix); setStop(pl.stop); setCible(pl.cible); setRr(null) }
    api<Ctx>(`/api/decision?ctx=${encodeURIComponent(sym)}`).then((x) => { if (!ok) return; setC(x); if (x.prix != null && !touche.current) { const e = lit<Record<string, { d: number; at: number }>>(CLE_ECART, {})[sym]; setPrix(ec(x.prix + (e && Date.now() - e.at < 7 * 864e5 ? e.d : 0), x.decimales)) } }).catch((e: Error) => ok && setErrC(e.message)); return () => { ok = false }
  }, [sym])
  const P = nb(prix), S = nb(stop), dec = c?.decimales ?? 2, dir = sens === "short" ? -1 : 1, C = rr != null && Number.isFinite(P) && Number.isFinite(S) ? P + dir * rr * Math.abs(P - S) : nb(cible)
  const plein = sens != null && Number.isFinite(P) && Number.isFinite(S) && Number.isFinite(C), faux = plein ? verifie({ sens: sens!, prix: P, stop: S, cible: C }) : null, of = useMemo(() => etatOf(lit<LectureOf | null>(CLE_OF, null), sym, sens ?? "long", t), [sym, sens, t])
  // Les niveaux sont ramenés au prix du courtier, comme au moment de l'enregistrement
  const L = useMemo(() => { if (!c || !sens) return null; const p = Number.isFinite(P) ? P : c.prix; if (p == null) return null; const d = c.prix != null && Math.abs(p / c.prix - 1) < 0.03 ? p - c.prix : 0; return lis({ ...c.ctx, ...contexteHeure(t), zones: c.ctx.zones?.map((z) => ({ ...z, bas: z.bas + d, haut: z.haut + d })) ?? null, of }, { at: t, sens, prix: p, stop: Number.isFinite(S) ? S : null, cible: Number.isFinite(C) ? C : null }) }, [c, sens, P, S, C, of, t])
  const F = etat?.frein, envoie = async (choix: "pris" | "refuse") => {
    if (!plein || faux || occupe) return
    if (choix === "pris" && F?.arret && !sur) { setSur(true); return }
    setOccupe(true); setErr(null)
    try {
      if (c?.prix != null && touche.current) pose(CLE_ECART, { ...lit<Record<string, unknown>>(CLE_ECART, {}), [sym]: { d: P - c.prix, at: Date.now() } })
      const r = await actionDecision({ action: "creer", sym, sens, choix, prix: P, stop: S, cible: +C.toFixed(Math.max(dec, 2)), outre: !!F?.arret, of: etatOf(lit<LectureOf | null>(CLE_OF, null), sym, sens!, Date.now()) }); setFait(r.decision); maj()
    } catch (e) { setErr((e as Error).message) } finally { setOccupe(false) }
  }
  return (
    <div className="tr-voile" onMouseDown={(e) => { if (e.target === e.currentTarget) ferme() }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="tr" role="dialog" aria-modal="true" aria-label="Noter un trade" ref={ref} tabIndex={-1} style={{ outline: "none" }}>
        <div className="tr-h"><h2>Trade</h2><button data-on={vue === "decide" ? "1" : "0"} onClick={() => setVue("decide")}>Décider</button><button data-on={vue === "encours" ? "1" : "0"} onClick={() => setVue("encours")}>En cours{etat?.ouverts.length ? ` (${etat.ouverts.length})` : ""}</button><button className="x" aria-label="Fermer" onClick={ferme}><X size={17} /></button></div>
        <div className="tr-c">
          {F?.arret && !fait && <div className="tr-frein" role="alert"><OctagonAlert size={18} /><span><b>Stop pour aujourd&apos;hui.</b> {F.motif}</span></div>}
          {panne && !fait && <span className="tr-err" role="alert">Frein non vérifié : le serveur ne répond pas. Compte tes pertes toi-même avant d&apos;entrer.</span>}
          {F && !fait && <div className="tr-jour"><span>Aujourd&apos;hui <b>{F.pris} trade{F.pris > 1 ? "s" : ""}</b></span><span>Résultat <b className={F.r > 0 ? "tr-h-up" : F.r < 0 ? "tr-h-dn" : ""}>{signe(F.r)} R</b></span><span>Pertes d&apos;affilée <b>{F.suite}</b></span></div>}
          {vue === "encours" ? <EnCours l={etat?.ouverts ?? []} /> : fait ? <Fini d={fait} ferme={ferme} /> : <>
            <div className="tr-pu">{MARCHES.map((m) => <button key={m} data-on={m === sym ? "1" : "0"} onClick={() => setSym(m)}>{m}</button>)}{!MARCHES.includes(sym) && <button data-on="1">{sym}</button>}<input value={autre} placeholder="Autre…" aria-label="Autre marché" onChange={(e) => setAutre(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter" && autre.trim()) { setSym(symbole(autre.trim())); setAutre("") } }} /></div>
            <div className="tr-sens">{([["long", "Achat"], ["short", "Vente"]] as const).map(([k, n]) => <button key={k} data-s={k} data-on={sens === k ? "1" : "0"} aria-pressed={sens === k} onClick={() => setSens(k)}>{n}</button>)}</div>
            <div className="tr-prix">
              <label><span>Entrée</span><input inputMode="decimal" value={prix} placeholder={c || errC ? "prix" : "…"} onChange={(e) => { touche.current = true; setPrix(e.target.value) }} /></label>
              <label><span>Stop</span><input inputMode="decimal" value={stop} placeholder="prix" onChange={(e) => setStop(e.target.value)} /></label>
              <label><span>Cible</span><input inputMode="decimal" value={rr != null ? (Number.isFinite(C) ? ec(C, dec) : "") : cible} placeholder="prix" onChange={(e) => { setRr(null); setCible(e.target.value) }} /></label>
            </div>
            <div className="tr-ligne"><div className="tr-pu">{[1, 1.5, 2, 3].map((x) => <button key={x} data-on={rr === x ? "1" : "0"} onClick={() => setRr(x)}>{String(x).replace(".", ",")} R</button>)}</div>{faux ? <span className="tr-err">{faux}</span> : plein && <span>Risque <b>{ec(Math.abs(P - S), dec)}</b>{c?.ctx.atr ? <> · <b>{Math.round((Math.abs(P - S) / c.ctx.atr) * 100)} %</b> d&apos;un jour normal</> : null} · vise <b>{ec(ratio({ prix: P, stop: S, cible: C }), 1)} R</b></span>}</div>
            {sens && Number.isFinite(P) && Number.isFinite(S) && (P - S) * dir > 0 && <Tailles sym={sym} prix={P} stop={S} dec={dec} />}
            <div className="tr-ctx" aria-live="polite">{errC ? <p className="tr-att">Contexte indisponible : {errC}. Tu peux quand même noter le trade.</p> : !c ? <p className="tr-att">Lecture du contexte…</p> : !sens ? <p className="tr-att">Choisis achat ou vente pour voir ce qui va avec toi ou contre toi.</p> : L?.map((x) => <div key={x.cle}><i data-t={x.ton} /><span>{x.nom}</span><div><b>{x.val}</b>{x.txt && <small> · {x.txt}</small>}</div></div>)}</div>
            {err && <span className="tr-err" role="alert">{err}</span>}
            <div className="tr-go"><button disabled={!plein || !!faux || occupe} onClick={() => void envoie("refuse")}>Je le refuse</button><button className={F?.arret ? "stop" : "oui"} disabled={!plein || !!faux || occupe} onClick={() => void envoie("pris")}>{F?.arret ? (sur ? "Confirmer malgré le stop" : "Passer outre le stop") : "Je le prends"}</button></div>
          </>}
        </div>
      </div>
    </div>
  )
}

const ORIGINE = { saisie: "valeur du lot saisie par toi", trades: "valeur du lot lue dans tes trades", standard: "valeur du lot standard, à vérifier chez ton courtier" } as const
/** Lots à prendre sur chaque compte, au risque du plan, et ce qu'une perte laisserait. */
function Tailles({ sym, prix, stop, dec }: { sym: string; prix: number; stop: number; dec: number }) {
  const [d, setD] = useState<{ sym: string; comptes: CompteT[]; risque: number } | null>(null), [err, setErr] = useState<string | null>(null), [saisie, setSaisie] = useState<string | null>(null), [v, setV] = useState(""), premier = useRef(prix), dist = Math.abs(prix - stop)
  const lire = useCallback(() => api<{ comptes: CompteT[]; risque: number }>(`/api/decision?comptes=${encodeURIComponent(sym)}&prix=${premier.current}`).then((x) => { setD({ sym, ...x }); setErr(null) }).catch((e: Error) => setErr(e.message)), [sym])
  useEffect(() => { void lire() }, [lire])
  if (err) return <p className="tr-att" style={{ padding: 0 }}>Taille indisponible : {err}.</p>
  if (!d || d.sym !== sym) return <p className="tr-att" style={{ padding: 0 }}>Calcul de la taille…</p>
  if (!d.comptes.length) return <p className="tr-att" style={{ padding: 0 }}>Crée tes comptes dans le journal pour voir combien de lots prendre.</p>
  const garde = async (c: CompteT) => { const x = nb(v); if (!(x > 0)) return; try { await actionDecision({ action: "lot", compte: c.id, sym, v: x }); setSaisie(null); setV(""); await lire() } catch (e) { setErr((e as Error).message) } }
  return (
    <div className="tr-lots">{d.comptes.map((c) => { const t = calcule(c, dist, d.risque), demande = !t || saisie === c.id; return (
      <div key={c.id} data-n={t?.niveau ?? "?"}>
        <span className="nom">{c.nom}<small>{ec(d.risque, 2).replace(/,?0+$/, "")} % de risque</small></span>
        {t && <b>{t.niveau === "trop" ? "—" : `${ec(t.lots, 2)} lot`}<small>{t.niveau === "trop" ? "" : `perte possible ${ec(t.perte, 0)} $`}</small></b>}
        {t && <p>{t.dit}</p>}
        {demande ? <form onSubmit={(e) => { e.preventDefault(); void garde(c) }}><label>1 lot rapporte combien de $ quand {sym} bouge de {dec >= 4 ? "1,0000" : "1 point (1,00)"} ?<input autoFocus={saisie === c.id} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder={sym === "XAUUSD" ? "100" : "ex. 1"} /></label><button>Garder</button></form> : <button className="tr-lien" onClick={() => { setSaisie(c.id); setV(c.valeur ? String(+c.valeur.v.toFixed(4)) : "") }}>{ORIGINE[c.valeur!.origine]}{c.valeur!.n ? ` (${c.valeur!.n})` : ""} : {ec(c.valeur!.v, c.valeur!.v < 10 ? 2 : 0)} $ · modifier</button>}
      </div>) })}</div>
  )
}

function Fini({ d, ferme }: { d: Decision; ferme: () => void }) {
  useEffect(() => { if (d.choix !== "pris") return; const i = setTimeout(ferme, 2600); return () => clearTimeout(i) }, [d.choix, ferme])
  if (d.choix === "pris") return <div className="tr-ok"><Check size={30} /><h3>Noté : {d.sens === "long" ? "achat" : "vente"} {d.sym}</h3><p>Le contexte est enregistré. Le résultat se calculera tout seul.</p></div>
  return <div className="tr-ok"><Check size={30} /><h3>Noté : refusé</h3><p>On suivra ce trade comme si tu l&apos;avais pris. Pourquoi tu passes ?</p><div className="tr-pu">{RAISONS.map((r) => <button key={r} onClick={() => { void actionDecision({ action: "modifier", id: d.id, raison: r }).catch(() => {}); ferme() }}>{r}</button>)}</div></div>
}

function EnCours({ l }: { l: Decision[] }) {
  const [v, setV] = useState<Record<string, string>>({}), [err, setErr] = useState<string | null>(null), met = (id: string, r: number) => { if (Number.isFinite(r)) actionDecision({ action: "modifier", id, r }).then(() => setErr(null), (e: Error) => setErr(e.message)) }
  if (!l.length) return <p className="tr-att">Aucun trade en attente de résultat.</p>
  return <div className="tr-ouv"><p className="tr-att" style={{ padding: 0 }}>Note ta vraie sortie en R. Si tu importes tes trades dans le journal, elle se remplira toute seule.</p>{err && <span className="tr-err">{err}</span>}{l.map((d) => { const q = ratio(d); return <div key={d.id}><span><b>{d.sym}</b> {d.sens === "long" ? "achat" : "vente"}<small>{new Date(d.at).toLocaleString("fr-FR", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}{d.issue ? ` · sans y toucher : ${signe(d.issue.r)} R` : " · en cours"}</small></span><span className="tr-pu"><button onClick={() => met(d.id, -1)}>Stop −1</button><button onClick={() => met(d.id, 0)}>Zéro</button><button onClick={() => met(d.id, +q.toFixed(2))}>Cible +{ec(q, 1)}</button><input inputMode="decimal" placeholder="autre R" aria-label="Résultat en R" value={v[d.id] ?? ""} onChange={(e) => setV({ ...v, [d.id]: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") met(d.id, nb(v[d.id] ?? "")) }} /></span></div> })}</div>
}
