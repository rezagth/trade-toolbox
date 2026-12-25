"use client"

/** Briques communes des apps d'investissement : données, enregistrement automatique, champs et formats en euros. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Check, TriangleAlert, X, type LucideIcon } from "lucide-react"
import type { Point } from "@/lib/invest/calc"
import type { Donnees, Fiche, Genre } from "@/lib/invest/types"

const URL_API = "/api/invest"
const espace = (s: string) => s.replace(/\u202f/g, "\u00a0")
export const eur = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${espace((Math.abs(v) < 0.5 && !d ? 0 : v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }))} €`)
export const eurS = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0.5 ? "+" : ""}${eur(v)}`)
/** Montant court : 1,2 M€, 350 k€. */
export const court = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 1e6 ? `${nb(v / 1e6, 1)} M€` : Math.abs(v) >= 1e4 ? `${nb(v / 1e3, 0)} k€` : eur(v))
export const nb = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : espace(v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })))
export const pc = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${nb(v, d)} %`)
export const dateFr = (d: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—")
export const aujourdhui = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })

type Etat = "ok" | "attente" | "erreur"
/**
 * Fiches de l'utilisateur. `pose` met à jour l'écran tout de suite et enregistre 600 ms après la dernière frappe ;
 * ce qui attend part aussi à la fermeture de la fenêtre. En cas d'échec, la fiche reste en attente et repart toute seule.
 */
export function useFiches() {
  const [data, setData] = useState<Donnees | null>(null), [erreur, setErreur] = useState<string | null>(null), [etat, setEtat] = useState<Etat>("ok")
  const attente = useRef(new Map<string, object>()), minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lire = useCallback(async () => {
    try { const r = await fetch(URL_API, { cache: "no-store" }), j = await r.json(); if (!r.ok) throw new Error(j.error ?? `Erreur ${r.status}`); setData(j); setErreur(null) } catch (e) { setErreur((e as Error).message) }
  }, [])
  const envoie = useCallback(async () => {
    clearTimeout(minuterie.current); const lot = [...attente.current]; if (!lot.length) return
    const r = await Promise.all(lot.map(async ([k, body]) => { try { const x = await fetch(URL_API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }); if (!x.ok) return false; if (attente.current.get(k) === body) attente.current.delete(k); return true } catch { return false } }))
    if (r.every(Boolean)) { if (!attente.current.size) setEtat("ok") } else { setEtat("erreur"); minuterie.current = setTimeout(envoie, 5000) }
  }, [])
  useEffect(() => { void lire(); const h = () => { void envoie() }; window.addEventListener("pagehide", h); return () => { window.removeEventListener("pagehide", h); h() } }, [lire, envoie])
  const note = useCallback((k: string, body: object, delai: number) => { attente.current.set(k, body); setEtat("attente"); clearTimeout(minuterie.current); minuterie.current = setTimeout(envoie, delai) }, [envoie])
  const pose = useCallback(<G extends Genre>(genre: G, fiche: Fiche<G>) => {
    setData((d) => { if (!d) return d; const l = d[genre] as Fiche<G>[], i = l.findIndex((x) => x.id === fiche.id); return { ...d, [genre]: i < 0 ? [...l, fiche] : l.map((x) => (x.id === fiche.id ? fiche : x)) } })
    note(`${genre}:${fiche.id}`, { action: "enregistre", genre, fiche }, 600)
  }, [note])
  const ote = useCallback((genre: Genre, id: string) => { setData((d) => d && { ...d, [genre]: (d[genre] as { id: string }[]).filter((x) => x.id !== id) }); note(`${genre}:${id}`, { action: "supprime", genre, id }, 0) }, [note])
  return { data, erreur, etat, pose, ote, lire }
}
export type Fiches = Omit<ReturnType<typeof useFiches>, "data"> & { data: Donnees }

export type Ecran = { nom: string; icone: LucideIcon }
/** Cadre commun : menu à gauche, titre, état de l'enregistrement. L'écran courant est dans l'adresse (#…). */
export function Cadre({ nom, icone: I, ecrans, vue, va, titre, actions, F, children }: { nom: string; icone: LucideIcon; ecrans: Record<string, Ecran>; vue: string; va: (v: string) => void; titre: ReactNode; actions?: ReactNode; F: ReturnType<typeof useFiches>; children: ReactNode }) {
  return (
    <div className="jr iv">
      <aside className="j-side">
        <div className="j-logo"><span style={{ width: 32, height: 32, borderRadius: 11, display: "grid", placeItems: "center", background: "linear-gradient(140deg,#f0d9a4,#b98f3e)", color: "#1f1705" }}><I size={18} strokeWidth={2} /></span>{nom}</div>
        <nav className="j-nav" aria-label={nom}>{Object.entries(ecrans).map(([k, e]) => <button key={k} data-on={vue === k ? "1" : "0"} aria-current={vue === k ? "page" : undefined} onClick={() => va(k)}><e.icone size={17} strokeWidth={1.8} aria-hidden="true" />{e.nom}</button>)}</nav>
        <div className="j-col" style={{ marginTop: "auto", gap: 6, padding: "0 10px" }}><span className="iv-ok" role="status" data-e={F.etat === "erreur" ? "1" : "0"}>{F.etat === "ok" ? "Tout est enregistré" : F.etat === "attente" ? "Enregistrement…" : "Pas enregistré : nouvel essai en cours"}</span><a href="/" target="_top" className="j-note" style={{ color: "var(--muted)" }}>← Bureau</a></div>
      </aside>
      <main className="j-main">
        <header className="j-between" style={{ alignItems: "center" }}><h1 className="j-h1">{titre}</h1><div className="j-flex">{actions}</div></header>
        {F.erreur ? <div className="j-empty">Impossible de charger tes données : {F.erreur}. <a href="/login" target="_top">Se reconnecter</a> ou <button className="j-btn sm" onClick={() => void F.lire()}>Réessayer</button></div> : !F.data ? <div className="j-muted">Chargement…</div> : children}
      </main>
    </div>
  )
}
/** Écran courant lu dans l'adresse : #cibles ou #fiche/<id>. */
export function useVue(defaut: string) {
  const [h, setH] = useState(defaut)
  useEffect(() => { const l = () => { setH(window.location.hash.slice(1) || defaut); window.scrollTo({ top: 0 }) }; l(); window.addEventListener("hashchange", l); return () => window.removeEventListener("hashchange", l) }, [defaut])
  return { vue: h.split("/")[0], id: h.split("/")[1] ?? "", va: (v: string) => { window.location.hash = v } }
}

// ─── Champs ──────────────────────────────────────────────────────────────────
const lisNombre = (t: string) => { const v = parseFloat(t.replace(/[\s\u00a0\u202f€%]/g, "").replace(",", ".")); return Number.isFinite(v) ? v : 0 }
const ecrit = (v: number) => (v ? espace(v.toLocaleString("fr-FR", { maximumFractionDigits: 4 })) : "")
/** Nombre à la française : « 12 500,50 » accepté, vide = 0. */
export function Nombre({ label, v, pose, u = "€", aide, min = 0 }: { label: string; v: number; pose: (v: number) => void; u?: string; aide?: string; min?: number }) {
  const [t, setT] = useState(() => ecrit(v)), actif = useRef(false)
  useEffect(() => { if (!actif.current) setT(ecrit(v)) }, [v])
  return <label><span>{label}</span><span className="iv-u"><input inputMode="decimal" value={t} placeholder="0" onFocus={() => { actif.current = true }} onBlur={() => { actif.current = false; setT(ecrit(v)) }} onChange={(e) => { setT(e.target.value); pose(Math.max(min, lisNombre(e.target.value))) }} /><i>{u}</i></span>{aide && <span className="iv-aide">{aide}</span>}</label>
}
export const Texte = ({ label, v, pose, type = "text", placeholder }: { label: string; v: string; pose: (v: string) => void; type?: string; placeholder?: string }) => <label><span>{label}</span><input type={type} value={v} maxLength={300} placeholder={placeholder} style={type === "date" ? { colorScheme: "dark" } : undefined} onChange={(e) => pose(e.target.value)} /></label>
export const Choix = <T extends string>({ label, v, pose, options }: { label: string; v: T; pose: (v: T) => void; options: [T, string][] }) => <label><span>{label}</span><select value={v} onChange={(e) => pose(e.target.value as T)}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>

export const Points = ({ l }: { l: Point[] }) => <div>{l.map((p, i) => <div key={i} className="iv-pt" data-n={p.niveau}><i>{p.niveau === "bon" ? <Check size={15} strokeWidth={2.6} /> : p.niveau === "grave" ? <X size={15} strokeWidth={2.6} /> : <TriangleAlert size={14} strokeWidth={2.2} />}</i><b>{p.titre}</b><small>{p.detail}</small></div>)}</div>
export const Ligne = ({ n, v, t, cls }: { n: ReactNode; v: ReactNode; t?: boolean; cls?: string }) => <div className="iv-l" data-t={t ? "1" : "0"}><span>{n}</span><b className={cls}>{v}</b></div>
export function Suppr({ quoi, f }: { quoi: string; f: () => void }) {
  const [sur, setSur] = useState(false)
  useEffect(() => { if (!sur) return; const t = setTimeout(() => setSur(false), 4000); return () => clearTimeout(t) }, [sur])
  return <button className="j-btn danger" onClick={() => (sur ? f() : setSur(true))}>{sur ? `Confirmer : supprimer ${quoi}` : "Supprimer"}</button>
}
/** Appel à une source publique, avec attente et erreur lisibles. */
export function useAppel<T>() {
  const [r, setR] = useState<{ v: T | null; attend: boolean; erreur: string | null }>({ v: null, attend: false, erreur: null }), n = useRef(0)
  const lance = useCallback(async (f: () => Promise<T>) => { const k = ++n.current; setR((x) => ({ ...x, attend: true, erreur: null })); try { const v = await f(); if (k === n.current) setR({ v, attend: false, erreur: null }); return v } catch (e) { if (k === n.current) setR({ v: null, attend: false, erreur: (e as Error).message }); return null } }, [])
  return { ...r, lance }
}
export const Attente = ({ a, texte }: { a: { attend: boolean; erreur: string | null }; texte: string }) => (a.attend ? <p className="j-note" role="status">{texte}</p> : a.erreur ? <p className="j-err" role="alert">{a.erreur}</p> : null)
