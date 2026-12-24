"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Bell, BellOff, Copy, Crosshair, GripVertical, Plus, X } from "lucide-react"
import { BoutonTrade, CLE_OF, type LectureOf } from "@/components/decision/trade"
import { openApp } from "@/lib/os/bridge"
import { debutSeance, profilBougies, zoneDeValeur, type Bougie } from "@/lib/orderflow/calculs"
import { Flux } from "@/lib/orderflow/flux"
import { gammaSurPrix, type Gamma, type OptionsApi } from "@/lib/orderflow/gamma"
import { lit, type VolumeCme } from "@/lib/orderflow/lecture"
import { MARCHE, MARCHES, TEMPS, type MarcheId, type Temps } from "@/lib/orderflow/marches"
import { litBarres, litSignaux, menage, rangeBarres, rangeSignaux } from "@/lib/orderflow/memoire"
import { Moteur, SIGNAUX, type Signal } from "@/lib/orderflow/moteur"
import { Graphe, type Mode, type Options } from "./graphe"
import { garde, heure, useTic } from "./outils"
import { CarnetOrdres, Guide, LecturePanneau, PanneauGamma, RayonXPanneau, Ruban, SignauxPanneau, SourcesPanneau } from "./panneaux"

const PANNEAUX = { graphe: "Graphique", lecture: "Lecture", carnet: "Carnet d'ordres", ruban: "Transactions", gamma: "Gamma (GEX)", rayonx: "Rayon X", signaux: "Signaux", sources: "Sources", guide: "Guide" } as const
type Pid = keyof typeof PANNEAUX
type Disposition = { w: number; p: { id: Pid; h: number }[] }[]
const DISPOS: Record<string, { nom: string; d: Disposition; mode?: Mode; o?: Partial<Options> }> = {
  salle: { nom: "Salle", mode: "footprint", o: { heat: false }, d: [{ w: 21, p: [{ id: "lecture", h: 62 }, { id: "signaux", h: 38 }] }, { w: 47, p: [{ id: "graphe", h: 100 }] }, { w: 32, p: [{ id: "carnet", h: 60 }, { id: "rayonx", h: 40 }] }] },
  liquidite: { nom: "Liquidité", mode: "bougies", o: { heat: true }, d: [{ w: 68, p: [{ id: "graphe", h: 100 }] }, { w: 32, p: [{ id: "carnet", h: 68 }, { id: "ruban", h: 32 }] }] },
  gamma: { nom: "Gamma", mode: "bougies", o: { heat: false, gex: true }, d: [{ w: 27, p: [{ id: "gamma", h: 100 }] }, { w: 50, p: [{ id: "graphe", h: 100 }] }, { w: 23, p: [{ id: "lecture", h: 100 }] }] },
  detail: { nom: "Détail", mode: "footprint", o: { heat: false }, d: [{ w: 50, p: [{ id: "graphe", h: 100 }] }, { w: 27, p: [{ id: "rayonx", h: 58 }, { id: "signaux", h: 42 }] }, { w: 23, p: [{ id: "ruban", h: 100 }] }] },
}
type Reglages = { m: MarcheId; T: Temps; mode: Mode; o: Options; dispo: string; d: Disposition; decal: Partial<Record<MarcheId, number>>; son: boolean }
const DEFAUT: Reglages = { m: "NAS100", T: 60, mode: "footprint", o: { heat: false, profil: true, gex: true, niveaux: true, signaux: true, vwap: true, liq: false, cme: true }, dispo: "salle", d: DISPOS.salle.d, decal: {}, son: false }
const CLE = "orderflow-v1", NOMS: Record<keyof Options, [string, string]> = { heat: ["Heatmap", "Ordres en attente dans le carnet, seconde par seconde"], profil: ["Profil", "Volume de la séance par prix (flux direct)"], cme: ["CME", "Vrai volume du CME, différé"], gex: ["Gamma", "Gamma des options par prix"], niveaux: ["Niveaux", "Points de liquidité"], vwap: ["VWAP", "Prix moyen pondéré du jour"], signaux: ["Signaux", "Absorption, prise de liquidité, gros ordres…"], liq: ["Liquidations", "Prix de liquidation des plus gros acteurs"] }
type Agenda = { at: number; event: string; currency: string; impact: string }
type Cme = { contrat: string | null; erreur: string | null; prof: Map<number, number> | null; va: VolumeCme | null; dernier: number | null }

export function OrderFlow() {
  const [pret, setPret] = useState(false), [r, setR] = useState<Reglages>(DEFAUT), [choisi, setChoisi] = useState<number | null>(null), [, rafraichit] = useState(0)
  const moteurs = useMemo(() => new Map(MARCHES.map((m) => [m.id, new Moteur(m)])), []), flux = useRef<Flux | null>(null), tous = useRef<Signal[]>([]), attendu = useRef<Partial<Record<MarcheId, number>>>({}), son = useRef(false), actif = useRef<MarcheId>("NAS100")
  const m = moteurs.get(r.m)!; son.current = r.son; actif.current = r.m; if (flux.current) flux.current.actif = r.m
  const change = useCallback((p: Partial<Reglages>) => setR((x) => { const y = { ...x, ...p }; garde.met(CLE, y); return y }), [])

  useEffect(() => {
    const g = garde.lit(CLE, DEFAUT); if (!(g.m in MARCHE)) g.m = "NAS100"; g.o = { ...DEFAUT.o, ...g.o }; if (!Array.isArray(g.d) || !g.d.length || g.d.some((c) => !c.p?.length || c.p.some((p) => !(p.id in PANNEAUX)))) g.d = DISPOS.salle.d
    if (window.innerWidth < 760) g.d = [{ w: 100, p: [{ id: g.d.length === 1 ? g.d[0].p[0].id : "graphe", h: 100 }] }]
    setR(g); setPret(true); let vivant = true; const aRanger = new Map<string, Parameters<typeof rangeBarres>[1]>(), sigs = new Map<string, Signal>()
    for (const x of moteurs.values()) {
      x.onBarre = (b) => { const l = aRanger.get(x.m.id) ?? []; l.push(b); aRanger.set(x.m.id, l) }
      x.onSignal = (s) => { sigs.set(s.id, s); if (!tous.current.includes(s)) { tous.current.push(s); if (son.current && s.m === actif.current && ["prise", "absorption", "iceberg"].includes(s.type)) bip(s.cote) } }
      const t = Date.now(); void litBarres(x.m.id, t - (x.m.id === g.m ? 48 : 20) * 3_600_000).then((bs) => { if (vivant) x.ajouteBarres(bs) })
    }
    void litSignaux<Signal>(Date.now() - 120 * 86_400_000).then((l) => { if (!vivant) return; const vus = new Set(tous.current.map((s) => s.id)); tous.current = [...l.filter((s) => !vus.has(s.id)), ...tous.current].sort((a, b) => a.t - b.t); for (const x of moteurs.values()) x.signaux = [...l.filter((s) => s.m === x.m.id && s.t > Date.now() - 2 * 86_400_000 && !x.signaux.some((y) => y.id === s.id)), ...x.signaux] })
    const f = new Flux(moteurs, () => attendu.current, () => vivant && rafraichit((n) => n + 1)); f.actif = g.m; flux.current = f
    // Prix de référence (CME) d'abord : ils servent à reconnaître le bon contrat ; au bout de 4 s on part sans eux
    const prix = fetch("/api/orderflow").then((q) => (q.ok ? q.json() : null)).then((d) => { if (d?.prix) attendu.current = d.prix }).catch(() => {}); void Promise.race([prix, new Promise((ok) => setTimeout(ok, 4000))]).then(() => { if (vivant) f.demarre() })
    const range = () => { for (const [k, l] of aRanger) void rangeBarres(k, l); aRanger.clear(); if (sigs.size) { void rangeSignaux([...sigs.values()]); sigs.clear() } }
    const sec = setInterval(() => { const t = Date.now(); for (const x of moteurs.values()) { x.tic(t); f.majHist(x) } }, 1000), dix = setInterval(range, 10_000); void menage(Date.now()); window.addEventListener("pagehide", range)
    return () => { vivant = false; clearInterval(sec); clearInterval(dix); window.removeEventListener("pagehide", range); range(); f.arret(); flux.current = null }
  }, [moteurs])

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
      setCme({ ...info, dernier: der[0] * 1000, prof: pj, va: z ? { poc: z.poc * pas, bas: z.bas * pas, haut: z.haut * pas, pocV: v ? v.poc * pas : null, basV: v ? v.bas * pas : null, hautV: v ? v.haut * pas : null } : null })
    }
    const va = async () => { if (!m.m.cme) { info = { contrat: null, erreur: "pas de contrat CME suivi" }; return calc() } try { const q = await fetch(`/api/orderflow?s=${r.m}`), d = await q.json(); info = { contrat: d.contrat ?? null, erreur: q.ok ? d.erreur : d.error }; if (d.bougies?.length) brut = d.bougies } catch { info.erreur = "connexion impossible" } calc() }
    void va(); const i = setInterval(va, 120_000), j = setInterval(calc, 10_000); return () => { ok = false; clearInterval(i); clearInterval(j) }
  }, [pret, r.m, m])

  // Lecture déposée pour la boîte « Trade » des autres apps : tous les marchés suivis ne donnent qu'un prix, seul le marché affiché a tout son contexte
  const lecture = useRef<() => void>(() => {}); lecture.current = () => { const l = m.prix != null && [...m.sources.values()].some((x) => x.etat === "direct") ? lit(m, gamma, cme?.va ?? null, Date.now(), fmt) : null; if (l) garde.met(CLE_OF, { m: r.m, t: Date.now(), etat: l.etat, cote: l.cote, phrase: l.phrase } satisfies LectureOf) }
  useEffect(() => { if (!pret) return; const f = () => lecture.current(); f(); const i = setInterval(f, 10_000); return () => clearInterval(i) }, [pret, r.m])

  // ─── Annonces économiques ─────────────────────────────────────────────────
  const [agenda, setAgenda] = useState<Agenda[]>([]); useEffect(() => { const f = () => fetch("/api/terminal/data/calendar").then((q) => (q.ok ? q.json() : null)).then((d) => d?.items && setAgenda((d.items as Agenda[]).filter((e) => e.impact === "high"))).catch(() => {}); void f(); const i = setInterval(f, 10 * 60_000); return () => clearInterval(i) }, [])

  const dec = r.decal[r.m] ?? 0, fmtDe = useCallback((id: string) => { const x = MARCHE[id as MarcheId], d = r.decal[id as MarcheId] ?? 0; return (p: number) => (p + d).toLocaleString("fr-FR", { minimumFractionDigits: x.dec, maximumFractionDigits: x.dec }) }, [r.decal]), fmt = useMemo(() => fmtDe(r.m), [fmtDe, r.m])
  const va = useCallback((id: MarcheId) => { setChoisi(null); change({ m: id }) }, [change]), [mot, setMot] = useState<string | null>(null), dit = (x: string) => { setMot(x); setTimeout(() => setMot(null), 3500) }
  useEffect(() => { const h = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const n = Number(e.key); if (n >= 1 && n <= MARCHES.length) va(MARCHES[n - 1].id); else if (e.key === "f") change({ mode: r.mode === "footprint" ? "bougies" : "footprint" }); else if (e.key === "h") change({ o: { ...r.o, heat: !r.o.heat } }); else if (e.key === "Escape") setChoisi(null) }; window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h) }, [va, change, r.mode, r.o])

  const copie = async () => {
    const l = lit(m, gamma, cme?.va ?? null, Date.now(), fmt); if (!l) return
    const t = [`${m.m.nom} · ${new Date().toLocaleString("fr-FR")} · ${fmt(m.prix ?? 0)}`, `Lecture : ${l.phrase}`, ...l.etapes.map((e) => `${e.nom} : ${e.faits.map((f) => f.txt).join(" ; ")}`), l.invalidation ? `Invalidation : ${l.invalidation.txt}` : "", `Au-dessus : ${l.dessus.map((c) => `${c.nom} ${fmt(c.p)}`).join(", ")}`, `En dessous : ${l.dessous.map((c) => `${c.nom} ${fmt(c.p)}`).join(", ")}`].filter(Boolean).join("\n")
    try { await navigator.clipboard.writeText(t); dit("Contexte copié : colle-le dans la note de ton trade"); openApp("journal", "/journal", true) } catch { dit("Copie refusée par le navigateur") }
  }
  const dispo = (k: string) => { const x = DISPOS[k]; change({ dispo: k, d: x.d, mode: x.mode ?? r.mode, o: { ...r.o, ...x.o } }) }

  const contenu = (id: Pid) => {
    switch (id) {
      case "graphe": return <div className="of-col"><div className="of-sous of-barre">
        <span className="of-seg">{TEMPS.map(([t, n]) => <button key={t} data-on={r.T === t} onClick={() => { setChoisi(null); change({ T: t }) }}>{n}</button>)}</span>
        <span className="of-seg"><button data-on={r.mode === "bougies"} onClick={() => change({ mode: "bougies" })}>Bougies</button><button data-on={r.mode === "footprint"} onClick={() => change({ mode: "footprint" })}>Footprint</button></span>
        <span className="of-seg of-couches">{(Object.keys(NOMS) as (keyof Options)[]).map((k) => <button key={k} title={NOMS[k][1]} aria-pressed={r.o[k]} data-on={r.o[k]} onClick={() => change({ o: { ...r.o, [k]: !r.o[k] } })}>{NOMS[k][0]}</button>)}</span></div>
        <div className="of-reste"><Graphe m={m} T={r.T} mode={r.mode} o={r.o} gamma={gamma} cme={cme?.va ?? null} cmeProfil={cme?.prof ?? null} fmt={fmt} choisi={choisi} choisit={setChoisi} /></div></div>
      case "carnet": return <CarnetOrdres key={r.m} m={m} fmt={fmt} gamma={gamma} cme={cme?.va ?? null} />
      case "ruban": return <Ruban m={m} fmt={fmt} />
      case "gamma": return <PanneauGamma m={m} g={gamma} err={typeof opts[r.m] === "string" ? (opts[r.m] as string) : null} fmt={fmt} relance={() => { setOpts((o) => ({ ...o, [r.m]: undefined })); void litOpts(r.m) }} />
      case "rayonx": return <RayonXPanneau m={m} T={r.T} choisi={choisi} fmt={fmt} choisit={setChoisi} />
      case "lecture": return <LecturePanneau m={m} g={gamma} cme={cme?.va ?? null} fmt={fmt} />
      case "signaux": return <SignauxPanneau m={m} tous={tous.current} fmtDe={fmtDe} va={(s) => { if (s.m !== r.m) change({ m: s.m as MarcheId }); setChoisi(Math.floor((s.t - 1) / (r.T * 1000)) * r.T * 1000) }} />
      case "sources": return <SourcesPanneau m={m} tous={[...moteurs.values()]} change={() => rafraichit((n) => n + 1)} cme={cme?.contrat ? cme.dernier ? `${cme.contrat}, jusqu'à ${heure(cme.dernier)}` : `${cme.contrat}, ${cme.erreur ?? "indisponible"}` : cme?.erreur ?? "lecture…"} />
      case "guide": return <Guide />
    }
  }
  if (!pret) return <div className="of" />
  return (
    <div className="of">
      <nav className="of-marches" aria-label="Marchés">{MARCHES.map((x) => <Onglet key={x.id} m={moteurs.get(x.id)!} on={x.id === r.m} fmt={fmtDe(x.id)} va={() => va(x.id)} />)}</nav>
      <header className="of-haut">
        <Tete m={m} fmt={fmt} /><Caler key={r.m} prix={m.prix} dec={dec} pas={m.m.dec} met={(d) => change({ decal: { ...r.decal, [r.m]: d } })} />
        <Annonce l={agenda} />
        <span className="of-seg of-dispos">{Object.entries(DISPOS).map(([k, x]) => <button key={k} data-on={r.dispo === k} onClick={() => dispo(k)}>{x.nom}</button>)}</span>
        <button className="of-ic" title={r.son ? "Couper le son des signaux" : "Entendre les signaux"} aria-label="Son des signaux" aria-pressed={r.son} onClick={() => { if (!r.son) bip(1); change({ son: !r.son }) }}>{r.son ? <Bell size={15} /> : <BellOff size={15} />}</button>
        <BoutonTrade className="of-btn" sym={r.m}><Plus size={13} />Trade</BoutonTrade>
        <button className="of-btn" onClick={() => void copie()}><Copy size={13} />Vers le journal</button>
      </header>
      <Dock d={r.d} met={(d) => change({ d, dispo: "" })} contenu={contenu} />
      {mot && <div className="of-mot" role="status">{mot}</div>}
    </div>
  )
}

/** Deux notes courtes : montantes côté acheteur, descendantes côté vendeur. */
let audio: AudioContext | null = null
function bip(cote: number) { try { audio ??= new AudioContext(); void audio.resume(); const t = audio.currentTime; (cote > 0 ? [660, 880] : [660, 495]).forEach((f, i) => { const o = audio!.createOscillator(), g = audio!.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0, t + i * 0.12); g.gain.linearRampToValueAtTime(0.09, t + i * 0.12 + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.12 + 0.16); o.connect(g).connect(audio!.destination); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.18) }) } catch { /* son indisponible */ } }

function variation(m: Moteur) { const s = m.debutJour, b = m.bougies(60).find((x) => x.t >= s), p = m.prix; return b && p ? (p / b.o - 1) * 100 : null }
const pc = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2).replace(".", ",")} %`

function Onglet({ m, on, fmt, va }: { m: Moteur; on: boolean; fmt: (p: number) => string; va: () => void }) {
  useTic(m, 1200); const v = variation(m), s = m.signaux.at(-1), neuf = s && Date.now() - s.t < 90_000, vit = [...m.sources.values()].some((x) => x.etat === "direct")
  return <button data-on={on} onClick={va} aria-pressed={on} title={neuf ? `${SIGNAUX[s.type].nom} à l'instant` : undefined}><span>{m.m.court}{neuf && <i data-c={s.cote} />}</span><b className="of-mono" data-vit={vit}>{m.prix != null ? fmt(m.prix) : vit ? "…" : "–"}</b><em className={`of-mono ${v == null ? "" : v >= 0 ? "of-a" : "of-v"}`}>{v == null ? "" : pc(v)}</em></button>
}
function Tete({ m, fmt }: { m: Moteur; fmt: (p: number) => string }) {
  useTic(m, 250); const l = [...m.sources.values()].filter((s) => s.etat === "direct"), b = m.ref?.carnet.meilleur(), v = variation(m)
  return <div className="of-tete"><h1>{m.m.nom}</h1><strong className="of-mono">{m.prix != null ? fmt(m.prix) : "–"}</strong>{v != null && <span className={`of-mono ${v >= 0 ? "of-a" : "of-v"}`}>{pc(v)}</span>}<span className="of-src" data-ok={l.length > 0} title={l.map((s) => `${s.place} ${s.nom}`).join(", ")}>{l.length ? `${l.length} place${l.length > 1 ? "s" : ""} en direct` : [...m.sources.values()].some((s) => s.etat === "attente") || !m.sources.size ? "connexion…" : "aucun flux gratuit pour l'instant"}{b ? ` · écart ${((b[1] - b[0]) / m.m.pas).toFixed(1).replace(".", ",")} pas` : ""}</span></div>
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
function Dock({ d, met, contenu }: { d: Disposition; met: (d: Disposition) => void; contenu: (id: Pid) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<string | null>(null), [glisse, setGlisse] = useState<{ de: string; vers: string | null } | null>(null), copie = () => d.map((c) => ({ w: c.w, p: c.p.map((p) => ({ ...p })) })), pris = new Set(d.flatMap((c) => c.p.map((p) => p.id)))
  const [etroit, setEtroit] = useState(false); useEffect(() => { const f = () => setEtroit(window.innerWidth < 760); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f) }, [])
  const tire = (e: React.PointerEvent, bouge: (dx: number, dy: number, W: number, H: number) => void) => { e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, b = ref.current!.getBoundingClientRect(), f = (v: PointerEvent) => bouge(((v.clientX - x0) / b.width) * 100, ((v.clientY - y0) / b.height) * 100, b.width, b.height), z = () => { window.removeEventListener("pointermove", f); window.removeEventListener("pointerup", z) }; window.addEventListener("pointermove", f); window.addEventListener("pointerup", z) }
  const porte = (e: React.PointerEvent, cle: string) => { if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); const sous = (v: PointerEvent) => (document.elementFromPoint(v.clientX, v.clientY)?.closest("[data-pan]") as HTMLElement | null)?.dataset.pan ?? null, x0 = e.clientX, y0 = e.clientY; let on = false, vers: string | null = null; const f = (v: PointerEvent) => { if (!on && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return; on = true; vers = sous(v); setGlisse({ de: cle, vers }) }, z = () => { window.removeEventListener("pointermove", f); window.removeEventListener("pointerup", z); setGlisse(null); if (!on || !vers || vers === cle) return; const [a, b] = cle.split("-").map(Number), [i, j] = vers.split("-").map(Number), n = copie(), x = n[a].p[b].id; n[a].p[b].id = n[i].p[j].id; n[i].p[j].id = x; met(n) }; window.addEventListener("pointermove", f); window.addEventListener("pointerup", z) }
  if (etroit) { const id = d[0].p[0].id; return <><div className="of-dock"><section className="of-pan" style={{ width: "100%" }}><div className="of-corps">{contenu(id)}</div></section></div><nav className="of-bas" aria-label="Panneaux">{(Object.keys(PANNEAUX) as Pid[]).map((k) => <button key={k} data-on={k === id} onClick={() => met([{ w: 100, p: [{ id: k, h: 100 }] }])}>{PANNEAUX[k]}</button>)}</nav></> }
  return (
    <div className="of-dock" ref={ref}>
      {d.map((c, i) => <div className="of-colonne" key={i} style={{ flexGrow: c.w }}>
        {c.p.map((p, j) => { const cle = `${i}-${j}`; return <section key={p.id} className="of-pan" data-pan={cle} data-cible={glisse?.vers === cle && glisse.de !== cle} data-porte={glisse?.de === cle} style={{ flexGrow: p.h }}>
          <div className="of-tpan" onPointerDown={(e) => porte(e, cle)}><GripVertical size={12} aria-hidden /><button className="of-nom" aria-expanded={menu === cle} onClick={() => setMenu(menu === cle ? null : cle)}>{PANNEAUX[p.id]}</button><button className="of-ic" aria-label="Ajouter un panneau dessous" title="Ajouter un panneau dessous" onClick={() => { const l = (Object.keys(PANNEAUX) as Pid[]).find((k) => !pris.has(k)); if (!l) return; const n = copie(); n[i].p[j].h /= 2; n[i].p.splice(j + 1, 0, { id: l, h: n[i].p[j].h }); met(n) }}><Plus size={13} /></button>{d.length + c.p.length > 2 && <button className="of-ic" aria-label={`Fermer ${PANNEAUX[p.id]}`} title="Fermer" onClick={() => { const n = copie(); n[i].p.splice(j, 1); met(n.filter((x) => x.p.length)) }}><X size={13} /></button>}
            {menu === cle && <div className="of-pop of-menu" onPointerDown={(e) => e.stopPropagation()}>{(Object.keys(PANNEAUX) as Pid[]).map((k) => <button key={k} data-on={k === p.id} onClick={() => { const n = copie(); for (const x of n) for (const y of x.p) if (y.id === k) y.id = p.id; n[i].p[j].id = k; met(n); setMenu(null) }}>{PANNEAUX[k]}</button>)}</div>}</div>
          <div className="of-corps">{contenu(p.id)}</div>
          {j < c.p.length - 1 && <div className="of-sep h" role="separator" aria-orientation="horizontal" onPointerDown={(e) => { const s = c.p.reduce((a, x) => a + x.h, 0), a = p.h, b = c.p[j + 1].h; tire(e, (_, dy) => { const v = Math.max(-a + s * 0.12, Math.min(b - s * 0.12, (dy / 100) * s)), n = copie(); n[i].p[j].h = a + v; n[i].p[j + 1].h = b - v; met(n) }) }} />}
        </section> })}
        {i < d.length - 1 && <div className="of-sep v" role="separator" aria-orientation="vertical" onPointerDown={(e) => { const s = d.reduce((a, x) => a + x.w, 0), a = c.w, b = d[i + 1].w; tire(e, (dx) => { const v = Math.max(-a + s * 0.12, Math.min(b - s * 0.12, (dx / 100) * s)), n = copie(); n[i].w = a + v; n[i + 1].w = b - v; met(n) }) }} />}
      </div>)}
    </div>
  )
}
