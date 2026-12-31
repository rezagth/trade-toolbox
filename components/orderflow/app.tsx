"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Bell, BellOff, ChevronDown, Copy, Crosshair, GripVertical, History, Maximize2, Minimize2, Minus, Plus, Settings2, Slash, Square, Trash2, Waypoints, X } from "lucide-react"
import { BoutonTrade, CLE_OF, type LectureOf } from "@/components/decision/trade"
import { openApp } from "@/lib/os/bridge"
import { debutSeance, profilBougies, zoneDeValeur, type Bougie } from "@/lib/orderflow/calculs"
import { Flux } from "@/lib/orderflow/flux"
import { gammaSurPrix, type Gamma, type OptionsApi } from "@/lib/orderflow/gamma"
import { lit, type VolumeCme } from "@/lib/orderflow/lecture"
import { MARCHE, MARCHES, TEMPS, type MarcheId, type Temps } from "@/lib/orderflow/marches"
import { litBarres, litSignaux, menage, rangeBarres, rangeSignaux } from "@/lib/orderflow/memoire"
import { Moteur, SIGNAUX, type Decoupage, type Signal } from "@/lib/orderflow/moteur"
import { STYLES, type Style } from "@/lib/orderflow/barres"
import { Rejeu } from "@/lib/orderflow/rejeu"
import { accordCme, fiabilite } from "@/lib/orderflow/fiabilite"
import { etudie, HORIZON, issue, SETUPS, type Essai, type Etude } from "@/lib/orderflow/strategie"
import { FP, Graphe, RENDU, type Dessin, type Fp, type Menu, type Mode, type Options, type Outil, type PlanG, type Rendu } from "./graphe"
import { VueComplete } from "@/components/fusion/vue"
import { CANAL_MARCHE, CLE_FLUX, type FluxPublie } from "@/lib/fusion/calc"
import { AlertesPanneau, Assistant, BarreRejeu, PlanPanneau, SetupsPanneau, type Alerte } from "./strategie"
import { garde, heure, useTic } from "./outils"
import { CallsPanneau, CarnetOrdres, Guide, LecturePanneau, NiveauxPanneau, PanneauGamma, RayonXPanneau, Ruban, SignauxPanneau, SourcesPanneau, VoyantsPanneau } from "./panneaux"

const PANNEAUX = { graphe: "Graphique", htf: "Contexte H4", assistant: "Assistant", contexte: "Vue complète", setups: "Setups", plan: "Plan de trade", flux: "Heatmap et CVD", domtape: "Carnet et transactions", carnet: "Carnet d'ordres", ruban: "Transactions", gamma: "Gamma (GEX)", calls: "Calls et puts", niveaux: "Niveaux proches", voyants: "Lieu, réaction, confirmation", lie: "Marché lié", rayonx: "Rayon X", signaux: "Signaux", lecture: "Lecture", alertes: "Alertes", sources: "Sources", guide: "Guide" } as const
type Pid = keyof typeof PANNEAUX
/** Une phrase par panneau, affichée en bas de l’espace Pro. */
const AIDE: Record<Pid, string> = {
  graphe: "Le graphique principal. En footprint : ventes à gauche, achats à droite, à chaque prix. Clic droit pour poser une alerte ou une ligne.", htf: "Tes FVG en H4, jour, semaine et mois, pas encore comblés, et le range CRT H4.", assistant: "Le setup le plus avancé, avec ce qui est rempli et ce qui manque.", contexte: "L'analyse du terminal et le flux sur un seul écran.", setups: "Tes cinq setups et leurs résultats passés.", plan: "Entrée, stop, cible et taille.", flux: "Les ordres en attente au fil du temps : plus c'est clair, plus il y en a. Dessous, le delta cumulé.", domtape: "Le carnet et les transactions côte à côte.", carnet: "Les ordres qui attendent : acheteurs à gauche, vendeurs à droite. Un gros mur peut freiner le prix, ou être retiré.", ruban: "Chaque transaction en direct. Vert : quelqu'un a acheté tout de suite. Rouge : quelqu'un a vendu.", gamma: "Le détail du gamma des options, par prix et par échéance.", calls: "Les options ouvertes autour du prix. Les plus grosses barres sont des prix souvent défendus ou visés.", niveaux: "Tout ce qui compte autour du prix, avec la distance.", voyants: "Lieu : le prix est sur un niveau. Réaction : le marché y répond. Confirmation : le flux va dans le même sens. Passe la souris sur un voyant pour le détail.", lie: "Le marché lié, pour repérer une divergence SMT.", rayonx: "Le détail d'une bougie : clique sur une bougie du graphique.", signaux: "Ce que l'app a repéré. En gris : marché fermé ou trop calme, ça ne compte pas.", lecture: "La méthode en quatre étapes, avec les faits mesurés.", alertes: "Tes alertes de prix.", sources: "Les places qui envoient des données, et leur état.", guide: "Le mode d'emploi.",
}
type Disposition = { w: number; p: { id: Pid; h: number }[] }[]
type Espace = { nom: string; d: Disposition; mode?: Mode; T?: Temps; o?: Partial<Options> }
const SANS = { heat: false, sessions: false, structure: false, profil: true, table: false }
const DISPOS: Record<string, Espace> = {
  terminal: { nom: "Pro", mode: "footprint", T: 300, o: { ...SANS, structure: true, calls: true, gex: false }, d: [{ w: 20, p: [{ id: "htf", h: 42 }, { id: "niveaux", h: 32 }, { id: "calls", h: 26 }] }, { w: 43, p: [{ id: "graphe", h: 68 }, { id: "flux", h: 32 }] }, { w: 16, p: [{ id: "carnet", h: 64 }, { id: "ruban", h: 36 }] }, { w: 21, p: [{ id: "voyants", h: 14 }, { id: "assistant", h: 38 }, { id: "signaux", h: 24 }, { id: "lie", h: 24 }] }] },
  trading: { nom: "Trading", mode: "footprint", T: 300, o: { ...SANS, profil: false }, d: [{ w: 30, p: [{ id: "htf", h: 48 }, { id: "flux", h: 52 }] }, { w: 44, p: [{ id: "graphe", h: 58 }, { id: "domtape", h: 42 }] }, { w: 26, p: [{ id: "assistant", h: 62 }, { id: "plan", h: 38 }] }] },
  crt: { nom: "CRT", mode: "bougies", T: 300, o: { ...SANS, structure: true, sessions: true, profil: false }, d: [{ w: 34, p: [{ id: "htf", h: 100 }] }, { w: 42, p: [{ id: "graphe", h: 100 }] }, { w: 24, p: [{ id: "assistant", h: 55 }, { id: "setups", h: 45 }] }] },
  smt: { nom: "SMT", mode: "bougies", T: 300, o: { ...SANS, structure: true, sessions: true, profil: false }, d: [{ w: 74, p: [{ id: "graphe", h: 50 }, { id: "lie", h: 50 }] }, { w: 26, p: [{ id: "assistant", h: 60 }, { id: "setups", h: 40 }] }] },
  complet: { nom: "Vue complète", mode: "footprint", T: 300, o: { ...SANS, profil: false }, d: [{ w: 40, p: [{ id: "contexte", h: 100 }] }, { w: 36, p: [{ id: "graphe", h: 100 }] }, { w: 24, p: [{ id: "assistant", h: 60 }, { id: "plan", h: 40 }] }] },
  scalping: { nom: "Scalping", mode: "footprint", T: 60, o: { ...SANS, table: true }, d: [{ w: 24, p: [{ id: "carnet", h: 100 }] }, { w: 52, p: [{ id: "graphe", h: 62 }, { id: "flux", h: 38 }] }, { w: 24, p: [{ id: "ruban", h: 50 }, { id: "plan", h: 50 }] }] },
  salle: { nom: "Order flow", mode: "footprint", T: 60, o: { ...SANS }, d: [{ w: 21, p: [{ id: "lecture", h: 62 }, { id: "signaux", h: 38 }] }, { w: 47, p: [{ id: "graphe", h: 100 }] }, { w: 32, p: [{ id: "carnet", h: 60 }, { id: "rayonx", h: 40 }] }] },
  liquidite: { nom: "Liquidité", mode: "points", T: 60, o: { ...SANS, heat: true, colonnes: true, profil: false }, d: [{ w: 74, p: [{ id: "graphe", h: 100 }] }, { w: 26, p: [{ id: "carnet", h: 68 }, { id: "ruban", h: 32 }] }] },
  detail: { nom: "Détail", mode: "footprint", T: 60, o: { ...SANS, table: true }, d: [{ w: 50, p: [{ id: "graphe", h: 100 }] }, { w: 27, p: [{ id: "rayonx", h: 58 }, { id: "signaux", h: 42 }] }, { w: 23, p: [{ id: "ruban", h: 100 }] }] },
}
type Reglages = { m: MarcheId; T: Temps; mode: Mode; o: Options; dispo: string; d: Disposition; decal: Partial<Record<MarcheId, number>>; son: boolean; style: Style; k: number; Th: 3600 | 14400 | 86400; rendu: Rendu; rr: number; risque: number | null; perso: (Espace & { id: string })[]; v?: number; /** Ligne d'explication en bas de l'écran. */ aide?: boolean }
const DEFAUT: Reglages = { m: "NAS100", T: 300, mode: "footprint", o: { heat: false, profil: false, gex: true, niveaux: true, signaux: true, vwap: true, liq: false, cme: true, sessions: false, structure: false, table: false, ema: false, colonnes: false, calls: true }, dispo: "trading", d: DISPOS.trading.d, decal: {}, son: false, style: "temps", k: 1, Th: 14400, rendu: RENDU, rr: 2, risque: null, perso: [] }
const CLE = "orderflow-v1", NOMS: Record<keyof Options, [string, string]> = { structure: ["Structure", "FVG en H4, D, W et M, structure M5 et range CRT H4"], sessions: ["Sessions", "Asie, Londres et New York"], niveaux: ["Niveaux", "Veille, sessions, H4 et hauts ou bas égaux"], vwap: ["VWAP", "Prix moyen pondéré du jour"], ema: ["Moyennes", "Deux moyennes mobiles, réglables"], signaux: ["Signaux", "Absorption, prise de liquidité, gros ordres…"], heat: ["Heatmap", "Ordres en attente dans le carnet, seconde par seconde"], colonnes: ["Colonnes", "Carnet actuel, cumul et volume de la séance, à droite"], profil: ["Profil", "Volume de la séance par prix (flux direct)"], cme: ["CME", "Vrai volume du CME, différé"], gex: ["Gamma", "Gamma des options par prix"], calls: ["Calls et puts", "Contrats d'options ouverts par prix : calls en bleu, puts en orange. Données différées"], table: ["Tableau", "Achats, ventes, delta et volume par barre"], liq: ["Liquidations", "Prix de liquidation des plus gros acteurs"] }
const OUTILS: [Outil, string, typeof Minus][] = [["ligne", "Ligne de prix", Minus], ["tendance", "Ligne de tendance", Slash], ["zone", "Zone", Square], ["vwap", "VWAP ancré", Waypoints]]
const HTF: Options = { heat: false, profil: false, gex: true, niveaux: false, signaux: false, vwap: false, liq: false, cme: false, sessions: false, structure: true, table: false, ema: false, colonnes: false, calls: false }
const FLUX: Options = { ...HTF, calls: false, heat: true, gex: false, vwap: true, niveaux: true, structure: false, colonnes: true, signaux: true }
/** Listes gardées dans le navigateur (garde.lit est fait pour des objets). */
const liste = <T,>(k: string): T[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : [] } catch { return [] } }
type Agenda = { at: number; event: string; currency: string; impact: string }
type Cme = { contrat: string | null; erreur: string | null; prof: Map<number, number> | null; va: VolumeCme | null; dernier: number | null; accord?: number | null }

export function OrderFlow() {
  const [plans, setPlans] = useState<Partial<Record<MarcheId, PlanG>>>({}), [dessins, setDessins] = useState<Record<string, Dessin[]>>({}), [alertes, setAlertes] = useState<Alerte[]>([]), [outil, setOutil] = useState<Outil | null>(null), [clic, setClic] = useState<Menu | null>(null), [rejeu, setRejeu] = useState<{ j: Rejeu; t: number } | null>(null), [etude, setEtude] = useState<Etude | null>(null), essais = useRef<Essai[]>([]), al = useRef<Alerte[]>([])
  const [pret, setPret] = useState(false), [r, setR] = useState<Reglages>(DEFAUT), [choisi, setChoisi] = useState<number | null>(null), [, rafraichit] = useState(0)
  const moteurs = useMemo(() => new Map(MARCHES.map((m) => [m.id, new Moteur(m)])), []), flux = useRef<Flux | null>(null), tous = useRef<Signal[]>([]), attendu = useRef<Partial<Record<MarcheId, number>>>({}), son = useRef(false), actif = useRef<MarcheId>("NAS100")
  const vrai = moteurs.get(r.m)!, m = rejeu?.j.m ?? vrai; son.current = r.son; actif.current = r.m; if (flux.current) flux.current.actif = r.m
  const change = useCallback((p: Partial<Reglages>) => setR((x) => { const y = { ...x, ...p }; garde.met(CLE, y); return y }), [])

  useEffect(() => {
    const g = garde.lit(CLE, DEFAUT); const lien = new URLSearchParams(window.location.search).get("m"); if (lien && lien in MARCHE) { g.m = lien as MarcheId; window.history.replaceState(null, "", window.location.pathname) } if (!(g.m in MARCHE)) g.m = "NAS100"; g.o = { ...DEFAUT.o, ...g.o }; g.rendu = { ...RENDU, ...g.rendu }; if (!TEMPS.some(([t]) => t === g.T)) g.T = 300; if (g.v !== 2) Object.assign(g, { v: 2, dispo: "trading", d: DISPOS.trading.d, T: 300, mode: "footprint", o: { ...g.o, ...DISPOS.trading.o } }); setPlans(garde.lit("orderflow-plans", {})); setDessins(garde.lit("orderflow-dessins", {})); al.current = liste<Alerte>("orderflow-alertes"); setAlertes(al.current); essais.current = liste<Essai>("orderflow-essais"); if (g.dispo === "gamma") Object.assign(g, { dispo: "terminal", aide: true, d: DISPOS.terminal.d, mode: DISPOS.terminal.mode, T: DISPOS.terminal.T, o: { ...g.o, ...DISPOS.terminal.o } }); if (!Array.isArray(g.d) || !g.d.length || g.d.some((c) => !c.p?.length || c.p.some((p) => !(p.id in PANNEAUX)))) g.d = DISPOS.trading.d
    if (window.innerWidth < 760) g.d = [{ w: 100, p: [{ id: g.d.length === 1 ? g.d[0].p[0].id : "graphe", h: 100 }] }]
    setR(g); setPret(true); let vivant = true; const aRanger = new Map<string, Parameters<typeof rangeBarres>[1]>(), sigs = new Map<string, Signal>()
    for (const x of moteurs.values()) {
      x.onBarre = (b) => { const l = aRanger.get(x.m.id) ?? []; l.push(b); aRanger.set(x.m.id, l) }
      x.onSignal = (s) => { sigs.set(s.id, s); if (!tous.current.includes(s)) { tous.current.push(s); if (!s.faible && son.current && s.m === actif.current && ["prise", "absorption", "iceberg"].includes(s.type)) bip(s.cote) } }
      const t = Date.now(); void litBarres(x.m.id, t - (x.m.id === g.m ? 48 : 20) * 3_600_000).then((bs) => { if (vivant) x.ajouteBarres(bs) })
    }
    void litSignaux<Signal>(Date.now() - 120 * 86_400_000).then((l) => { if (!vivant) return; const vus = new Set(tous.current.map((s) => s.id)); tous.current = [...l.filter((s) => !vus.has(s.id)), ...tous.current].sort((a, b) => a.t - b.t); for (const x of moteurs.values()) x.signaux = [...l.filter((s) => s.m === x.m.id && s.t > Date.now() - 2 * 86_400_000 && !x.signaux.some((y) => y.id === s.id)), ...x.signaux] })
    const f = new Flux(moteurs, () => attendu.current, () => vivant && rafraichit((n) => n + 1)); f.actif = g.m; flux.current = f
    // Prix de référence (CME) d'abord : ils servent à reconnaître le bon contrat ; au bout de 4 s on part sans eux
    const prix = fetch("/api/orderflow").then((q) => (q.ok ? q.json() : null)).then((d) => { if (d?.prix) attendu.current = d.prix }).catch(() => {}); void Promise.race([prix, new Promise((ok) => setTimeout(ok, 4000))]).then(() => { if (vivant) f.demarre() })
    const range = () => { for (const [k, l] of aRanger) void rangeBarres(k, l); aRanger.clear(); if (sigs.size) { void rangeSignaux([...sigs.values()]); sigs.clear() } }
    const sec = setInterval(() => { const t = Date.now(); for (const x of moteurs.values()) { x.tic(t); f.majHist(x) } surveille.current(t) }, 1000), dix = setInterval(range, 10_000); void menage(Date.now()); window.addEventListener("pagehide", range)
    return () => { vivant = false; clearInterval(sec); clearInterval(dix); window.removeEventListener("pagehide", range); range(); f.arret(); flux.current = null }
  }, [moteurs])

  // ─── Alertes de prix ──────────────────────────────────────────────────────
  const metAlertes = useCallback((l: Alerte[]) => { al.current = l; setAlertes(l); garde.met("orderflow-alertes", l) }, [])
  const surveille = useRef<(t: number) => void>(() => {}); surveille.current = (t) => {
    const touche = al.current.filter((a) => { const x = moteurs.get(a.m), s = x?.ref; return !a.fait && s?.prix != null && t - s.tPrix < 15_000 && (a.haut ? s.prix >= a.p : s.prix <= a.p) }); if (!touche.length) return
    metAlertes(al.current.map((a) => (touche.includes(a) ? { ...a, fait: t } : a))); bip(touche[0].haut ? 1 : -1); const txt = touche.map((a) => `${MARCHE[a.m].court} a touché ${fmtDe(a.m)(a.p)}`).join(" · "); dit(txt); try { if (Notification.permission === "granted") new Notification("Order flow", { body: txt }) } catch { /* notifications indisponibles */ }
  }
  const alerte = useCallback((p: number) => { const P = moteurs.get(r.m)?.prix; if (P == null) return; metAlertes([...al.current, { id: `${Date.now()}`, m: r.m, p, haut: p > P, at: Date.now() }].slice(-60)) }, [moteurs, r.m, metAlertes])

  // ─── Contexte long (CME, 5 minutes et 1 heure) du marché affiché et de son marché lié ───
  const lie = MARCHE[r.m].smt ?? null
  useEffect(() => {
    if (!pret) return; let ok = true
    const va = async () => { for (const id of [r.m, lie]) { const x = id && moteurs.get(id); if (!x) continue; const [m5, h1, j] = await Promise.all(["5m", "1h", "1d"].map((tf) => fetch(`/api/orderflow?s=${id}&tf=${tf}`).then((q) => (q.ok ? q.json() : null)).then((d) => (d?.bougies ?? []) as number[][]).catch(() => [] as number[][]))); if (!ok) return
      // Ramené au prix d'ici par le rapport médian des clôtures communes
      const ref = new Map(x.bougies(300).map((b) => [b.t / 1000, b.c])), q = m5.slice(-120).flatMap((b) => { const c = ref.get(b[0]); return c ? [c / b[4]] : [] }).sort((a, b) => a - b), der = m5.at(-1), k = q.length > 5 ? q[q.length >> 1] : x.ref && x.prix && der ? x.prix / der[4] : 1, B = (l: number[][]) => l.map((b): Bougie => ({ t: b[0] * 1000, o: b[1] * k, h: b[2] * k, l: b[3] * k, c: b[4] * k, v: b[5] * b[4] * k, d: null })); x.long = { m5: m5.length ? B(m5) : x.long.m5, h1: h1.length ? B(h1) : x.long.h1, j: j.length ? B(j) : x.long.j }; x.version++ } }
    // Une première fois, puis quand le direct a donné de quoi caler les prix
    void va(); const j = setTimeout(va, 25_000), i = setInterval(va, 10 * 60_000); return () => { ok = false; clearTimeout(j); clearInterval(i) }
  }, [pret, r.m, lie, moteurs])

  // ─── Étude des setups, et suivi de ceux qui se complètent ─────────────────
  const etudier = useRef<() => void>(() => {}); etudier.current = () => {
    const t = m.maintenant(), au = lie ? moteurs.get(lie)! : null, coupe = (l: Bougie[]) => { let z = l.length; while (z && l[z - 1].t >= t) z--; return l.slice(Math.max(0, z - 900), z) }, min = m.serie(60), frais = min.length > 3 && t - min[min.length - 1].t < 3 * 60_000, ab = au ? coupe(au.m5()) : [], b5 = coupe(m.m5())
    const fia = fiabilite(m, t, cme?.accord ?? null), bas = fia?.n === 1; let e: Etude | null = null; try { e = etudie({ t, b5, h1: m.finies(3600, t), h4: m.finies(14400, t), d1: m.finies(86400, t), j: m.long.j, autre: au && ab.length > 60 ? { nom: au.m.court, b5: ab, inverse: !!m.m.smtInverse } : null, sansFlux: bas ? "données trop faibles en ce moment" : undefined, flux: frais && !bas ? { signaux: m.signaux.filter((s) => !s.faible), minutes: min.slice(-6), pression: m.horloge ? null : m.pression(t) } : null, fmt }) } catch { /* historique incomplet */ }
    setEtude(e); if (rejeu) return
    let neuf = false; const P = m.prix; for (const s of e?.setups ?? []) if (s.etat === "complet" && s.stop != null && P != null && !essais.current.some((x) => x.cle === s.cle && x.m === r.m) && !essais.current.some((x) => x.r == null && x.id === s.id && x.m === r.m)) { essais.current.push({ cle: s.cle, m: r.m, id: s.id, cote: s.cote, t, prix: P, stop: s.stop, rr: r.rr }); neuf = true; if (son.current) bip(s.cote); dit(`${SETUPS[s.id].nom} : conditions réunies à ${s.cote > 0 ? "l'achat" : "la vente"}`) }
    for (const x of essais.current) if (x.r == null) { const mo = moteurs.get(x.m as MarcheId), bs = mo?.bougies(60) ?? []; if (!bs.length || bs[0].t > x.t) { if (t - x.t > HORIZON * 3) { essais.current = essais.current.filter((y) => y !== x); neuf = true } continue } const z = issue(x, bs, Math.max(0, bs.findIndex((b) => b.t >= x.t))); if (z) { x.r = z.r - MARCHE[x.m as MarcheId].cout / Math.abs(x.prix - x.stop); x.tFin = z.t; neuf = true } }
    if (neuf) { essais.current = essais.current.slice(-500); garde.met("orderflow-essais", essais.current) }
  }
  useEffect(() => { if (!pret) return; setEtude(null); const f = () => { if (!document.hidden || !rejeu) etudier.current() }, d = setTimeout(f, 300), i = setInterval(f, 2500); return () => { clearTimeout(d); clearInterval(i) } }, [pret, r.m, !!rejeu]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Replay ───────────────────────────────────────────────────────────────
  const lanceRejeu = async () => { const bs = await litBarres(r.m, Date.now() - 5 * 86_400_000), sig = tous.current.filter((s) => s.m === r.m).sort((a, b) => a.t - b.t); if (vrai.hist.length < 300 && bs.length < 1200) return dit("Pas encore assez d'historique pour rejouer ce marché"); const j = new Rejeu(vrai, bs, vrai.hist, sig); setChoisi(null); setRejeu({ j, t: j.m.horloge! }) }
  const vaRejeu = useCallback((t: number) => setRejeu((x) => { if (!x) return x; x.j.va(t); return { j: x.j, t: x.j.m.horloge! } }), [])

  // ─── Gamma et volume du CME ───────────────────────────────────────────────
  const [opts, setOpts] = useState<Partial<Record<MarcheId, OptionsApi | string>>>({}), [gamma, setGamma] = useState<Gamma | null>(null), [cme, setCme] = useState<Cme | null>(null)
  const litOpts = useCallback(async (id: MarcheId) => { const s = MARCHE[id].options; if (!s) return; try { const q = await fetch(`/api/terminal/data/options?s=${s}`), d = await q.json(); setOpts((o) => ({ ...o, [id]: q.ok ? (d as OptionsApi) : String(d.error ?? "erreur") })) } catch { setOpts((o) => ({ ...o, [id]: o[id] && typeof o[id] !== "string" ? o[id] : "connexion impossible" })) } }, [])
  useEffect(() => { if (!pret) return; void litOpts(r.m); const i = setInterval(() => void litOpts(r.m), 10 * 60_000); return () => clearInterval(i) }, [pret, r.m, litOpts])
  useEffect(() => {
    const o = opts[r.m], calc = () => { if (!o || typeof o === "string") return setGamma(null); const t = Date.parse(o.asOf), b = m.bougies(60).findLast((x) => x.t <= t), ref = b && t - b.t < 90 * 60_000 ? b.c : m.prix; setGamma(ref ? gammaSurPrix(o, ref) : null) }
    calc(); const i = setInterval(calc, 5000); return () => clearInterval(i)
  }, [opts, r.m, m])
  useEffect(() => {
    if (!pret) return; setCme(null); let ok = true, brut: number[][] = [], info: { contrat: string | null; erreur: string | null } = { contrat: null, erreur: null }
    const calc = () => {
      if (!ok) return; if (!brut.length) return setCme({ ...info, prof: null, va: null, dernier: null })
      const ref = new Map(m.bougies(60).map((b) => [Math.round(b.t / 1000), b.c])), rap = brut.slice(-90).flatMap((b) => { const c = ref.get(b[0]); return c ? [c / b[4]] : [] }).sort((a, b) => a - b), der = brut[brut.length - 1]
      const k = rap.length > 5 ? rap[rap.length >> 1] : m.ref && m.prix ? m.prix / der[4] : 1, S = debutSeance(Date.now()) / 1000, B = (l: number[][]) => l.map((b) => ({ h: b[2] * k, l: b[3] * k, v: b[5] })), pas = m.m.pasHeat
      const sansFlux = !m.ref && m.sources.size > 0 && [...m.sources.values()].every((x) => x.etat === "absent" || x.etat === "erreur")
      if (!m.hist.length && (m.ref || sansFlux)) { m.hist = brut.map((b): Bougie => ({ t: b[0] * 1000, o: b[1] * k, h: b[2] * k, l: b[3] * k, c: b[4] * k, v: b[5] * b[4] * k, d: null })); m.majPoints(Date.now()); m.version++ }
      const jour = brut.filter((b) => b[0] >= S), avant = brut.filter((b) => b[0] < S), sj = avant.length ? debutSeance(avant[avant.length - 1][0] * 1000) / 1000 : 0, veille = avant.filter((b) => b[0] >= sj), pj = profilBougies(B(jour.length > 20 ? jour : veille), pas), z = zoneDeValeur(pj), v = jour.length > 20 ? zoneDeValeur(profilBougies(B(veille), pas)) : null
      setCme({ ...info, dernier: der[0] * 1000, accord: accordCme(m.bougies(60), brut), prof: pj, va: z ? { poc: z.poc * pas, bas: z.bas * pas, haut: z.haut * pas, pocV: v ? v.poc * pas : null, basV: v ? v.bas * pas : null, hautV: v ? v.haut * pas : null } : null })
    }
    const va = async () => { if (!m.m.cme) { info = { contrat: null, erreur: "pas de contrat CME suivi" }; return calc() } try { const q = await fetch(`/api/orderflow?s=${r.m}`), d = await q.json(); info = { contrat: d.contrat ?? null, erreur: q.ok ? d.erreur : d.error }; if (d.bougies?.length) brut = d.bougies } catch { info.erreur = "connexion impossible" } calc() }
    void va(); const i = setInterval(va, 120_000), j = setInterval(calc, 10_000); return () => { ok = false; clearInterval(i); clearInterval(j) }
  }, [pret, r.m, m])

  // Lecture déposée pour la boîte « Trade » des autres apps : tous les marchés suivis ne donnent qu'un prix, seul le marché affiché a tout son contexte
  const lecture = useRef<() => void>(() => {}); lecture.current = () => { const l = m.prix != null && [...m.sources.values()].some((x) => x.etat === "direct") ? lit(m, gamma, cme?.va ?? null, Date.now(), fmt) : null; if (l) garde.met(CLE_OF, { m: r.m, t: Date.now(), etat: l.etat, cote: l.cote, phrase: l.phrase } satisfies LectureOf) }
  useEffect(() => { if (!pret) return; const f = () => lecture.current(); f(); const i = setInterval(f, 10_000); return () => clearInterval(i) }, [pret, r.m])

  // ─── Flux publié pour la vue complète (ici et dans le terminal) ───────────
  const publie = useRef<() => void>(() => {}); publie.current = () => {
    if (rejeu) return; const t = Date.now(), direct = [...vrai.sources.values()].filter((x) => x.etat === "direct" && x.actif && t - x.dernier < 60_000); if (!direct.length || vrai.prix == null) return
    const l = lit(vrai, gamma, cme?.va ?? null, t, fmt), min = vrai.serie(60).filter((b) => b.t > t - 4 * 60_000), jour = vrai.serie(300).filter((b) => b.t >= vrai.debutJour), s = etude?.setups.find((x) => x.etat !== "rate")
    garde.met(CLE_FLUX, { m: r.m, t, prix: vrai.prix, places: [...new Set(direct.map((x) => x.place))], etat: l?.etat ?? "attendre", cote: l?.cote ?? 0, phrase: l?.phrase ?? "Pas de lecture", delta: min.length ? min.reduce((a, b) => a + b.d, 0) : null, volume: min.length ? min.reduce((a, b) => a + b.v, 0) : null, cvd: jour.length ? jour.reduce((a, b) => a + b.d, 0) : null, pression: vrai.pression(t), reactions: vrai.signaux.filter((x) => !x.faible && t - x.t < 20 * 60_000 && ["absorption", "iceberg", "divergence", "piege", "epuisement", "prise"].includes(x.type)).slice(-4).reverse().map((x) => ({ nom: SIGNAUX[x.type].nom, cote: x.cote, t: x.t, mesure: !!SIGNAUX[x.type].mesure, txt: x.txt })), setup: s ? { nom: SETUPS[s.id].nom, cote: s.cote, etat: s.etat === "complet" ? "conditions réunies" : s.etat, manque: s.manque, stop: s.stop } : null, biais: etude?.biais.txt ?? null, smt: etude?.smt ? `${etude.smt.cote > 0 ? "haussière" : "baissière"} avec ${etude.smt.avec}` : null } satisfies FluxPublie)
  }
  useEffect(() => { if (!pret) return; try { const b = new BroadcastChannel(CANAL_MARCHE); b.postMessage(r.m); b.close() } catch { /* ancien navigateur */ } const i = setInterval(() => publie.current(), 3000); return () => clearInterval(i) }, [pret, r.m])

  // ─── Annonces économiques ─────────────────────────────────────────────────
  const [agenda, setAgenda] = useState<Agenda[]>([]); useEffect(() => { const f = () => fetch("/api/terminal/data/calendar").then((q) => (q.ok ? q.json() : null)).then((d) => d?.items && setAgenda((d.items as Agenda[]).filter((e) => e.impact === "high"))).catch(() => {}); void f(); const i = setInterval(f, 10 * 60_000); return () => clearInterval(i) }, [])

  const dec = r.decal[r.m] ?? 0, fmtDe = useCallback((id: string) => { const x = MARCHE[id as MarcheId], d = r.decal[id as MarcheId] ?? 0; return (p: number) => (p + d).toLocaleString("fr-FR", { minimumFractionDigits: x.dec, maximumFractionDigits: x.dec }) }, [r.decal]), fmt = useMemo(() => fmtDe(r.m), [fmtDe, r.m])
  const va = useCallback((id: MarcheId) => { setChoisi(null); setRejeu(null); setOutil(null); change({ m: id }) }, [change]), metPlan = useCallback((p: PlanG | null) => setPlans((x) => { const y = { ...x }; if (p) y[r.m] = p; else delete y[r.m]; garde.met("orderflow-plans", y); return y }), [r.m]), metDessins = useCallback((f: (l: Dessin[]) => Dessin[]) => setDessins((x) => { const y = { ...x, [r.m]: f(x[r.m] ?? []).slice(-60) }; garde.met("orderflow-dessins", y); return y }), [r.m]), prepare = (p: PlanG) => { metPlan(p); if (!r.d.some((c) => c.p.some((q) => q.id === "plan"))) { const d = r.d.map((c) => ({ w: c.w, p: c.p.map((q) => ({ ...q })) })), c = d[d.length - 1]; c.p.push({ id: "plan", h: c.p.reduce((a, q) => a + q.h, 0) * 0.7 }); change({ d, dispo: "" }) } }, [mot, setMot] = useState<string | null>(null), dit = (x: string) => { setMot(x); setTimeout(() => setMot(null), 3500) }
  useEffect(() => { const h = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const n = Number(e.key); if (n >= 1 && n <= MARCHES.length) va(MARCHES[n - 1].id); else if (e.key === "f") change({ mode: r.mode === "footprint" ? "bougies" : "footprint" }); else if (e.key === "h") change({ o: { ...r.o, heat: !r.o.heat } }); else if (e.key === "Escape") { setChoisi(null); setOutil(null); setClic(null) } }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h) }, [va, change, r.mode, r.o])

  const copie = async () => {
    const l = lit(m, gamma, cme?.va ?? null, Date.now(), fmt); if (!l) return
    const t = [`${m.m.nom} · ${new Date().toLocaleString("fr-FR")} · ${fmt(m.prix ?? 0)}`, `Lecture : ${l.phrase}`, ...l.etapes.map((e) => `${e.nom} : ${e.faits.map((f) => f.txt).join(" ; ")}`), l.invalidation ? `Invalidation : ${l.invalidation.txt}` : "", `Au-dessus : ${l.dessus.map((c) => `${c.nom} ${fmt(c.p)}`).join(", ")}`, `En dessous : ${l.dessous.map((c) => `${c.nom} ${fmt(c.p)}`).join(", ")}`].filter(Boolean).join("\n")
    try { await navigator.clipboard.writeText(t); dit("Contexte copié : colle-le dans la note de ton trade"); openApp("journal", "/journal", true) } catch { dit("Copie refusée par le navigateur") }
  }
  const dispo = (k: string) => { const x = DISPOS[k] ?? r.perso.find((e) => e.id === k); if (x) change({ aide: k === "terminal", dispo: k, d: x.d, mode: x.mode ?? r.mode, T: x.T ?? r.T, style: "temps", o: { ...r.o, ...x.o } }) }
  const dec0: Decoupage = { style: r.style, T: r.T, k: r.k }, taille = r.style === "temps" || r.style === "heikin" ? 0 : m.taille(dec0), G = rejeu ? null : gamma, V = rejeu ? null : cme?.va ?? null, commun = { m, gamma: G, cme: V, cmeProfil: rejeu ? null : cme?.prof ?? null, fmt }

  const contenu = (id: Pid) => {
    switch (id) {
      case "graphe": return <div className="of-col"><div className="of-sous of-barre">
        <select className="of-choix" aria-label="Type de barres" title={STYLES[r.style][1]} value={r.style} onChange={(e) => { setChoisi(null); change({ style: e.target.value as Style }) }}>{(Object.keys(STYLES) as Style[]).map((k) => <option key={k} value={k}>{STYLES[k][0]}</option>)}</select>
        {r.style === "temps" || r.style === "heikin" ? <span className="of-seg">{TEMPS.map(([t, n]) => <button key={t} data-on={r.T === t} onClick={() => { setChoisi(null); change({ T: t }) }}>{n}</button>)}</span> : <span className="of-seg">{[0.5, 1, 2, 4].map((k) => <button key={k} data-on={r.k === k} onClick={() => { setChoisi(null); change({ k }) }}>×{String(k).replace(".", ",")}</button>)}<em>{taille ? (r.style === "ticks" ? `${Math.round(taille)} transactions` : r.style === "volume" ? `${taille >= 1e6 ? `${taille / 1e6} M$` : `${taille / 1000} k$`}` : `${+taille.toFixed(5)} de prix`.replace(".", ",")) : "…"}</em></span>}
        <span className="of-seg">{([["bougies", "Bougies"], ["footprint", "Footprint"], ["points", "Bulles"]] as const).map(([k, n]) => <button key={k} data-on={r.mode === k} onClick={() => change({ mode: k })}>{n}</button>)}</span>
        {r.mode === "footprint" && <select className="of-choix" aria-label="Type de footprint" value={r.rendu.fp} onChange={(e) => change({ rendu: { ...r.rendu, fp: e.target.value as Fp } })}>{(Object.keys(FP) as Fp[]).map((k) => <option key={k} value={k}>{FP[k]}</option>)}</select>}
        <Couches o={r.o} met={(o) => change({ o })} rendu={r.rendu} metRendu={(x) => change({ rendu: x })} />
        <span className="of-seg of-outils">{OUTILS.map(([k, n, I]) => <button key={k} title={n} aria-label={n} aria-pressed={outil === k} data-on={outil === k} onClick={() => setOutil(outil === k ? null : k)}><I size={14} /></button>)}{(dessins[r.m]?.length ?? 0) > 0 && <button title="Effacer tous les dessins" aria-label="Effacer tous les dessins" onClick={() => metDessins(() => [])}><Trash2 size={13} /></button>}</span></div>
        <div className="of-reste"><Graphe {...commun} d={dec0} mode={r.mode} o={r.o} r={r.rendu} choisi={choisi} choisit={setChoisi} etude={etude} dessins={dessins[r.m]} outil={outil} dessine1={(d) => { metDessins((l) => [...l, d]); setOutil(null) }} annule={() => setOutil(null)} plan={plans[r.m] ?? null} bougePlan={metPlan} alertes={alertes.filter((a) => a.m === r.m && !a.fait).map((a) => a.p)} menu={setClic} /></div></div>
      case "htf": return <div className="of-col"><div className="of-sous"><span className="of-seg">{([[3600, "1 h"], [14400, "4 h"], [86400, "1 j"]] as const).map(([t, n]) => <button key={t} data-on={r.Th === t} onClick={() => change({ Th: t })}>{n}</button>)}</span><span className="of-fin">{etude ? `Biais ${etude.biais.cote > 0 ? "haussier" : etude.biais.cote < 0 ? "baissier" : "partagé"}` : ""}</span></div><div className="of-reste"><Graphe {...commun} d={{ style: "temps", T: r.Th, k: 1 }} mode="bougies" o={HTF} choisi={null} choisit={() => {}} etude={etude} dessins={dessins[r.m]} plan={plans[r.m] ?? null} menu={setClic} ips={6} /></div></div>
      case "flux": return <div className="of-reste"><Graphe {...commun} d={{ style: "temps", T: 60, k: 1 }} mode="points" o={{ ...FLUX, heat: !rejeu }} r={r.rendu} choisi={null} choisit={() => {}} plan={plans[r.m] ?? null} menu={setClic} ips={10} /></div>
      case "lie": return lie ? <div className="of-reste"><Graphe {...commun} m={moteurs.get(lie)!} gamma={null} cme={null} cmeProfil={null} fmt={fmtDe(lie)} titre={MARCHE[lie].court} d={{ style: "temps", T: r.T, k: 1 }} mode="bougies" o={{ ...HTF, gex: false, calls: false, niveaux: true, sessions: true, structure: false }} choisi={null} choisit={() => {}} ips={8} /></div> : <p className="of-vide">Pas de marché lié pour la SMT ici.</p>
      case "assistant": return <Assistant m={m} e={etude} g={G} fmt={fmt} rr={r.rr} prepare={prepare} autre={lie ? MARCHE[lie].court : null} />
      case "contexte": return rejeu ? <p className="of-vide">Le contexte affiché serait celui d'aujourd'hui, pas celui du replay. Reviens au direct pour le voir.</p> : <VueComplete symbol={r.m} ouvrirNom="Ouvrir le terminal" ouvrir={() => openApp("terminal", `/terminal?go=${r.m}%20VUE`, true)} />
      case "setups": return <SetupsPanneau key={r.m} m={m} e={etude} fmt={fmt} rr={r.rr} metRr={(rr) => change({ rr })} essais={essais.current} prepare={prepare} />
      case "plan": return <PlanPanneau key={r.m} m={m} plan={plans[r.m] ?? null} met={metPlan} decal={dec} rr={r.rr} risque={r.risque} metRisque={(risque) => change({ risque })} agenda={agenda} alerte={(p) => { alerte(p); dit("Alerte posée") }} />
      case "alertes": return <AlertesPanneau m={m} l={alertes} met={metAlertes} fmtDe={fmtDe} ajoute={alerte} decal={dec} />
      case "domtape": return <div className="of-cote"><div><CarnetOrdres key={r.m} m={m} fmt={fmt} gamma={G} cme={V} /></div><div><Ruban m={m} fmt={fmt} /></div></div>
      case "carnet": return <CarnetOrdres key={r.m} m={m} fmt={fmt} gamma={G} cme={V} />
      case "ruban": return <Ruban m={m} fmt={fmt} />
      case "gamma": return <PanneauGamma m={m} g={gamma} err={typeof opts[r.m] === "string" ? (opts[r.m] as string) : null} fmt={fmt} relance={() => { setOpts((o) => ({ ...o, [r.m]: undefined })); void litOpts(r.m) }} />
      case "calls": return <CallsPanneau m={m} g={gamma} err={typeof opts[r.m] === "string" ? (opts[r.m] as string) : null} fmt={fmt} relance={() => { setOpts((o) => ({ ...o, [r.m]: undefined })); void litOpts(r.m) }} />
      case "niveaux": return <NiveauxPanneau m={m} e={etude} g={G} cme={V} fmt={fmt} />
      case "voyants": return <VoyantsPanneau m={m} g={G} cme={V} fmt={fmt} />
      case "rayonx": return <RayonXPanneau m={m} d={dec0} choisi={choisi} fmt={fmt} choisit={setChoisi} />
      case "lecture": return <LecturePanneau m={m} g={G} cme={V} fmt={fmt} />
      case "signaux": return <SignauxPanneau m={m} tous={rejeu ? m.signaux : tous.current} fmtDe={fmtDe} va={(s) => { if (s.m !== r.m) change({ m: s.m as MarcheId }); setChoisi(moteurs.get(s.m as MarcheId)!.vue(dec0).findLast((b) => b.t <= s.t - 1)?.t ?? null) }} />
      case "sources": return <SourcesPanneau m={m} tous={[...moteurs.values()]} change={() => rafraichit((n) => n + 1)} cme={cme?.contrat ? cme.dernier ? `${cme.contrat}, jusqu'à ${heure(cme.dernier)}` : `${cme.contrat}, ${cme.erreur ?? "indisponible"}` : cme?.erreur ?? "lecture…"} />
      case "guide": return <Guide />
    }
  }
  if (!pret) return <div className="of" />
  return (
    <div className="of">
      <nav className="of-marches" aria-label="Marchés">{MARCHES.map((x) => <Onglet key={x.id} m={moteurs.get(x.id)!} on={x.id === r.m} fmt={fmtDe(x.id)} va={() => va(x.id)} />)}</nav>
      <header className="of-haut">
        <Tete m={m} fmt={fmt} rejeu={!!rejeu} accord={cme?.accord ?? null} /><Caler key={r.m} prix={m.prix} dec={dec} pas={m.m.dec} met={(d) => change({ decal: { ...r.decal, [r.m]: d } })} />
        <Annonce l={agenda} />
        <Espaces r={r} va={dispo} garde={(nom) => { const id = `p${Date.now()}`; change({ perso: [...r.perso, { id, nom, d: r.d, mode: r.mode, T: r.T, o: r.o }].slice(-12), dispo: id }) }} ote={(id) => change({ perso: r.perso.filter((x) => x.id !== id), ...(r.dispo === id ? { dispo: "" } : {}) })} />
        <button className="of-ic" title="Rejouer les derniers jours" aria-label="Replay" aria-pressed={!!rejeu} onClick={() => (rejeu ? setRejeu(null) : void lanceRejeu())}><History size={15} /></button>
        <button className="of-ic" title={r.son ? "Couper le son des signaux" : "Entendre les signaux"} aria-label="Son des signaux" aria-pressed={r.son} onClick={() => { if (!r.son) bip(1); change({ son: !r.son }) }}>{r.son ? <Bell size={15} /> : <BellOff size={15} />}</button>
        <BoutonTrade className="of-btn" sym={r.m}><Plus size={13} />Trade</BoutonTrade>
        <button className="of-btn" onClick={() => void copie()}><Copy size={13} />Vers le journal</button>
      </header>
      {rejeu && <BarreRejeu t={rejeu.t} debut={rejeu.j.debut} fin={rejeu.j.fin} va={vaRejeu} quitte={() => setRejeu(null)} />}
      <Dock d={r.d} met={(d) => change({ d, dispo: "" })} contenu={contenu} aide={!!r.aide} />
      {clic && <ClicDroit c={clic} fmt={fmt} plan={plans[r.m] ?? null} prix={m.prix} rr={r.rr} ferme={() => setClic(null)} alerte={() => { alerte(clic.p); dit("Alerte posée") }} dessine={(type) => metDessins((l) => [...l, { id: `${Date.now()}`, type, t1: clic.t, p1: clic.p, t2: clic.t, p2: clic.p }])} ote={() => metDessins((l) => l.filter((x) => x.id !== clic.dessin))} metPlan={metPlan} />}
      {mot && <div className="of-mot" role="status">{mot}</div>}
    </div>
  )
}

/** Couches du graphique et réglages d'affichage. */
function Couches({ o, met, rendu: q, metRendu }: { o: Options; met: (o: Options) => void; rendu: Rendu; metRendu: (r: Rendu) => void }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLSpanElement>(null), n = (k: keyof Rendu, nom: string, mi: number, mx: number, pas: number, u = "") => <label key={k}><span>{nom}</span><input type="range" min={mi} max={mx} step={pas} value={q[k] as number} onChange={(e) => metRendu({ ...q, [k]: +e.target.value })} /><b className="of-mono">{String(q[k]).replace(".", ",")}{u}</b></label>
  useEffect(() => { if (!on) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOn(false) }; window.addEventListener("pointerdown", f); return () => window.removeEventListener("pointerdown", f) }, [on])
  return <span className="of-cou" ref={ref}><button className="of-btn" aria-expanded={on} onClick={() => setOn(!on)}><Settings2 size={13} />Affichage</button>{on && <div className="of-pop of-aff"><div className="of-coches">{(Object.keys(NOMS) as (keyof Options)[]).map((k) => <label key={k} title={NOMS[k][1]}><input type="checkbox" checked={o[k]} onChange={() => met({ ...o, [k]: !o[k] })} />{NOMS[k][0]}</label>)}</div>
    <h4>Footprint</h4>{n("ratio", "Déséquilibre à partir de", 1.5, 10, 0.5, " ×")}{n("pile", "Empilement à partir de", 2, 6, 1, " prix")}{n("mini", "Volume mini par prix", 0, 500, 10, " k$")}<h4>Heatmap</h4>{n("bas", "Cacher les petits ordres", 0, 90, 5, " %")}{n("haut", "Plein éclat à partir de", 91, 99.5, 0.5, " %")}{n("bulle", "Taille des bulles", 0.5, 3, 0.25, " ×")}<h4>Moyennes mobiles</h4>{n("ema1", "Rapide", 5, 100, 1)}{n("ema2", "Lente", 10, 300, 5)}<p>Ces réglages changent l&apos;affichage seulement. Les signaux gardent leurs seuils, pour que leurs résultats restent comparables.</p><button className="of-btn" onClick={() => metRendu({ ...RENDU, fp: q.fp })}>Réglages de départ</button></div>}</span>
}
/** Espaces de travail : les miens et ceux fournis. */
function Espaces({ r, va, garde: g, ote }: { r: Reglages; va: (k: string) => void; garde: (nom: string) => void; ote: (id: string) => void }) {
  const [on, setOn] = useState(false), [nom, setNom] = useState(""), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!on) return; const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOn(false) }; window.addEventListener("pointerdown", f); return () => window.removeEventListener("pointerdown", f) }, [on])
  return <div className="of-caler of-dispos" ref={ref}><button className="of-btn" aria-expanded={on} onClick={() => setOn(!on)}>Espace : {DISPOS[r.dispo]?.nom ?? r.perso.find((x) => x.id === r.dispo)?.nom ?? "modifié"}<ChevronDown size={13} /></button>{on && <div className="of-pop of-esp">{Object.entries(DISPOS).map(([k, x]) => <button key={k} data-on={r.dispo === k} onClick={() => { va(k); setOn(false) }}>{x.nom}</button>)}{r.perso.map((x) => <span key={x.id}><button data-on={r.dispo === x.id} onClick={() => { va(x.id); setOn(false) }}>{x.nom}</button><button className="of-ic" aria-label={`Supprimer ${x.nom}`} onClick={() => ote(x.id)}><X size={12} /></button></span>)}<form onSubmit={(e) => { e.preventDefault(); const t = nom.trim().slice(0, 30); if (t) { g(t); setNom(""); setOn(false) } }}><input value={nom} maxLength={30} onChange={(e) => setNom(e.target.value)} placeholder="Garder cet écran sous…" aria-label="Nom de l'espace" /><button className="of-btn" disabled={!nom.trim()}>Garder</button></form></div>}</div>
}
function ClicDroit({ c, fmt, plan, prix, rr, ferme, alerte, dessine, ote, metPlan }: { c: Menu; fmt: (p: number) => string; plan: PlanG | null; prix: number | null; rr: number; ferme: () => void; alerte: () => void; dessine: (t: Outil) => void; ote: () => void; metPlan: (p: PlanG) => void }) {
  const ref = useRef<HTMLDivElement>(null); useEffect(() => { const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) ferme() }; window.addEventListener("pointerdown", f); return () => window.removeEventListener("pointerdown", f) }, [ferme])
  // Un prix déplacé garde le plan cohérent : l'objectif suit le stop, à R constant
  const pose = (k: "entree" | "stop" | "cible") => { if (prix == null) return; const b = plan ?? { sens: 1 as const, entree: prix, stop: prix, cible: prix }, q = { ...b, [k]: c.p }; if (k !== "cible" && q.entree !== q.stop) { q.sens = q.entree > q.stop ? 1 : -1; const R = Math.abs(q.entree - q.stop), n = plan && plan.entree !== plan.stop ? Math.abs(plan.cible - plan.entree) / Math.abs(plan.entree - plan.stop) : rr; q.cible = q.entree + q.sens * R * n } metPlan(q as PlanG) }
  const L: [string, () => void][] = [[`Alerte à ${fmt(c.p)}`, alerte], ["Ligne ici", () => dessine("ligne")], ["VWAP ancré à cette bougie", () => dessine("vwap")], ["Stop du plan ici", () => pose("stop")], ["Entrée du plan ici", () => pose("entree")], ...(plan ? [["Objectif du plan ici", () => pose("cible")] as [string, () => void]] : []), ...(c.dessin ? [["Supprimer ce dessin", ote] as [string, () => void]] : [])]
  return <div ref={ref} className="of-pop of-menu of-clic" style={{ left: Math.min(c.x, window.innerWidth - 220), top: Math.min(c.y, window.innerHeight - 40 - L.length * 33) }}>{L.map(([n, f]) => <button key={n} onClick={() => { f(); ferme() }}>{n}</button>)}</div>
}

/** Deux notes courtes : montantes côté acheteur, descendantes côté vendeur. */
let audio: AudioContext | null = null
function bip(cote: number) { try { audio ??= new AudioContext(); void audio.resume(); const t = audio.currentTime; (cote > 0 ? [660, 880] : [660, 495]).forEach((f, i) => { const o = audio!.createOscillator(), g = audio!.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0, t + i * 0.12); g.gain.linearRampToValueAtTime(0.09, t + i * 0.12 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.12 + 0.16); o.connect(g).connect(audio!.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.18) }) } catch { /* son indisponible */ } }

function variation(m: Moteur) { const s = m.debutJour, b = m.bougies(60).find((x) => x.t >= s), p = m.prix; return b && p ? (p / b.o - 1) * 100 : null }
const pc = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2).replace(".", ",")} %`

function Onglet({ m, on, fmt, va }: { m: Moteur; on: boolean; fmt: (p: number) => string; va: () => void }) {
  useTic(m, 1200); const v = variation(m), s = m.signaux.findLast((x) => !x.faible), neuf = s && Date.now() - s.t < 90_000, vit = [...m.sources.values()].some((x) => x.etat === "direct")
  return <button data-on={on} onClick={va} aria-pressed={on} title={neuf ? `${SIGNAUX[s.type].nom} à l'instant` : undefined}><span>{m.m.court}{neuf && <i data-c={s.cote} />}</span><b className="of-mono" data-vit={vit}>{m.prix != null ? fmt(m.prix) : vit ? "…" : "–"}</b><em className={`of-mono ${v == null ? "" : v >= 0 ? "of-a" : "of-v"}`}>{v == null ? "" : pc(v)}</em></button>
}
function Tete({ m, fmt, rejeu, accord }: { m: Moteur; fmt: (p: number) => string; rejeu: boolean; accord: number | null }) {
  useTic(m, 250); const l = [...m.sources.values()].filter((s) => s.etat === "direct"), b = m.ref?.carnet.meilleur(), v = variation(m), f = fiabilite(m, Date.now(), accord)
  return <div className="of-tete"><h1>{m.m.nom}</h1><strong className="of-mono">{m.prix != null ? fmt(m.prix) : "–"}</strong>{v != null && <span className={`of-mono ${v >= 0 ? "of-a" : "of-v"}`}>{pc(v)}</span>}<span className="of-src" data-ok={l.length > 0} title={l.map((s) => `${s.place} ${s.nom}`).join(", ")}>{rejeu ? "données enregistrées" : l.length ? `${l.length} place${l.length > 1 ? "s" : ""} en direct` : [...m.sources.values()].some((s) => s.etat === "attente") || !m.sources.size ? "connexion…" : "aucun flux gratuit pour l'instant"}{b ? ` · écart ${((b[1] - b[0]) / m.m.pas).toFixed(1).replace(".", ",")} pas` : ""}</span>{f && <span className="of-fia" data-n={f.n} title={f.raisons.join("\n")}>Données {f.nom}</span>}</div>
}
function Caler({ prix, dec, pas, met }: { prix: number | null; dec: number; pas: number; met: (d: number) => void }) {
  const [o, setO] = useState(false), [v, setV] = useState("")
  return <div className="of-caler"><button className="of-btn" data-on={dec !== 0} onClick={() => setO(!o)} title="Aligner les prix sur ceux de ton courtier"><Crosshair size={13} />{dec ? `Calé ${dec > 0 ? "+" : "−"}${Math.abs(dec).toFixed(Math.min(pas, 5)).replace(".", ",")}` : "Caler"}</button>{o && <form className="of-pop" onSubmit={(e) => { e.preventDefault(); const x = Number(v.replace(/\s/g, "").replace(",", ".")); if (x > 0 && prix && Math.abs(x / prix - 1) < 0.05) { met(x - prix); setO(false); setV("") } }}><label>Prix affiché chez ton courtier, maintenant<input autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder={prix ? prix.toFixed(pas).replace(".", ",") : ""} /></label><div><button className="of-btn pri" type="submit" disabled={!prix}>Caler</button>{dec !== 0 && <button className="of-btn" type="button" onClick={() => { met(0); setO(false) }}>Enlever</button>}</div></form>}</div>
}
function Annonce({ l }: { l: Agenda[] }) {
  const [t, setT] = useState(() => Date.now()); useEffect(() => { const i = setInterval(() => setT(Date.now()), 15_000); return () => clearInterval(i) }, [])
  const e = l.filter((x) => x.at > t - 5 * 60_000).sort((a, b) => a.at - b.at)[0]; if (!e || e.at - t > 12 * 3_600_000) return <span className="of-ann" />
  const mn = Math.round((e.at - t) / 60_000); return <span className="of-ann" data-chaud={mn <= 30} title="Annonce à fort impact : l'order flow devient illisible autour de l'heure exacte"><b>{mn <= 0 ? "maintenant" : mn < 90 ? `dans ${mn} min` : heure(e.at)}</b> {e.currency} {e.event}</span>
}

// ─── Panneaux déplaçables ────────────────────────────────────────────────────
function Dock({ d, met, contenu, aide }: { d: Disposition; met: (d: Disposition) => void; contenu: (id: Pid) => React.ReactNode; aide: boolean }) {
  const [grand, setGrand] = useState<Pid | null>(null), [sur, setSur] = useState<Pid | null>(null); useEffect(() => { if (!grand) return; const f = (e: KeyboardEvent) => { if (e.key === "Escape") setGrand(null) }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f) }, [grand])
  const ref = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<string | null>(null), [glisse, setGlisse] = useState<{ de: string; vers: string | null } | null>(null), copie = () => d.map((c) => ({ w: c.w, p: c.p.map((p) => ({ ...p })) })), pris = new Set(d.flatMap((c) => c.p.map((p) => p.id)))
  const [etroit, setEtroit] = useState(false); useEffect(() => { const f = () => setEtroit(window.innerWidth < 760); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f) }, [])
  const tire = (e: React.PointerEvent, bouge: (dx: number, dy: number, W: number, H: number) => void) => { e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, b = ref.current!.getBoundingClientRect(), f = (v: PointerEvent) => bouge(((v.clientX - x0) / b.width) * 100, ((v.clientY - y0) / b.height) * 100, b.width, b.height), z = () => { window.removeEventListener("pointermove", f); window.removeEventListener("pointerup", z) }; window.addEventListener("pointermove", f); window.addEventListener("pointerup", z) }
  const porte = (e: React.PointerEvent, cle: string) => { if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); const sous = (v: PointerEvent) => (document.elementFromPoint(v.clientX, v.clientY)?.closest("[data-pan]") as HTMLElement | null)?.dataset.pan ?? null, x0 = e.clientX, y0 = e.clientY; let on = false, vers: string | null = null; const f = (v: PointerEvent) => { if (!on && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; on = true; vers = sous(v); setGlisse({ de: cle, vers }) }, z = () => { window.removeEventListener("pointermove", f); window.removeEventListener("pointerup", z); setGlisse(null); if (!on || !vers || vers === cle) return; const [a, b] = cle.split("-").map(Number), [i, j] = vers.split("-").map(Number), n = copie(), x = n[a].p[b].id; n[a].p[b].id = n[i].p[j].id; n[i].p[j].id = x; met(n) }; window.addEventListener("pointermove", f); window.addEventListener("pointerup", z) }
  if (etroit) { const id = d[0].p[0].id; return <><div className="of-dock"><section className="of-pan" style={{ width: "100%" }}><div className="of-corps">{contenu(id)}</div></section></div><nav className="of-bas" aria-label="Panneaux">{(Object.keys(PANNEAUX) as Pid[]).map((k) => <button key={k} data-on={k === id} onClick={() => met([{ w: 100, p: [{ id: k, h: 100 }] }])}>{PANNEAUX[k]}</button>)}</nav></> }
  const bas = aide && <p className="of-aide">{sur ? <><b>{PANNEAUX[sur]}</b> {AIDE[sur]}</> : "Passe la souris sur un panneau pour savoir à quoi il sert. Le bouton en haut à droite de chaque panneau l'agrandit."}</p>
  if (grand && pris.has(grand)) return <><div className="of-dock"><section className="of-pan"><div className="of-tpan"><span className="of-nom of-nomg">{PANNEAUX[grand]}</span><button className="of-ic of-agr" aria-label="Réduire" title="Réduire (Échap)" onClick={() => setGrand(null)}><Minimize2 size={13} /></button></div><div className="of-corps">{contenu(grand)}</div></section></div>{bas}</>
  return (<>
    <div className="of-dock" ref={ref} onPointerOver={aide ? (e) => { const c = (e.target as HTMLElement).closest<HTMLElement>("[data-pan]")?.dataset.pan; if (c) { const [i, j] = c.split("-").map(Number); setSur(d[i]?.p[j]?.id ?? null) } } : undefined}>
      {d.map((c, i) => <div className="of-colonne" key={i} style={{ flexGrow: c.w }}>
        {c.p.map((p, j) => { const cle = `${i}-${j}`; return <section key={p.id} className="of-pan" data-pan={cle} data-cible={glisse?.vers === cle && glisse.de !== cle} data-porte={glisse?.de === cle} style={{ flexGrow: p.h }}>
          <div className="of-tpan" onPointerDown={(e) => porte(e, cle)}><GripVertical size={12} aria-hidden /><button className="of-nom" aria-expanded={menu === cle} onClick={() => setMenu(menu === cle ? null : cle)}>{PANNEAUX[p.id]}</button><button className="of-ic" aria-label="Ajouter un panneau dessous" title="Ajouter un panneau dessous" onClick={() => { const l = (Object.keys(PANNEAUX) as Pid[]).find((k) => !pris.has(k)); if (!l) return; const n = copie(); n[i].p[j].h /= 2; n[i].p.splice(j + 1, 0, { id: l, h: n[i].p[j].h }); met(n) }}><Plus size={13} /></button>{d.length + c.p.length > 2 && <button className="of-ic" aria-label={`Fermer ${PANNEAUX[p.id]}`} title="Fermer" onClick={() => { const n = copie(); n[i].p.splice(j, 1); met(n.filter((x) => x.p.length)) }}><X size={13} /></button>}<button className="of-ic of-agr" aria-label={`Agrandir ${PANNEAUX[p.id]}`} title="Agrandir" onClick={() => setGrand(p.id)}><Maximize2 size={12} /></button>
            {menu === cle && <div className="of-pop of-menu" onPointerDown={(e) => e.stopPropagation()}>{(Object.keys(PANNEAUX) as Pid[]).map((k) => <button key={k} data-on={k === p.id} onClick={() => { const n = copie(); for (const x of n) for (const y of x.p) if (y.id === k) y.id = p.id; n[i].p[j].id = k; met(n); setMenu(null) }}>{PANNEAUX[k]}</button>)}</div>}</div>
          <div className="of-corps">{contenu(p.id)}</div>
          {j < c.p.length - 1 && <div className="of-sep h" role="separator" aria-orientation="horizontal" onPointerDown={(e) => { const s = c.p.reduce((a, x) => a + x.h, 0), a = p.h, b = c.p[j + 1].h; tire(e, (_, dy) => { const v = Math.max(-a + s * 0.12, Math.min(b - s * 0.12, (dy / 100) * s)), n = copie(); n[i].p[j].h = a + v; n[i].p[j + 1].h = b - v; met(n) }) }} />}
        </section> })}
        {i < d.length - 1 && <div className="of-sep v" role="separator" aria-orientation="vertical" onPointerDown={(e) => { const s = d.reduce((a, x) => a + x.w, 0), a = c.w, b = d[i + 1].w; tire(e, (dx) => { const v = Math.max(-a + s * 0.12, Math.min(b - s * 0.12, (dx / 100) * s)), n = copie(); n[i].w = a + v; n[i + 1].w = b - v; met(n) }) }} />}
      </div>)}
    </div>{bas}
  </>)
}
