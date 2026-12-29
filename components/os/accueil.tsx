"use client"

/** Accueil du bureau : horloge, recherche, sessions, annonces, accès rapides, routine, notes, journée et derniers trades. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ChevronRight, CloudOff, FlaskConical, Lock, Minus, Moon, NotebookPen, Pause, Pencil, Play, Plus, Route, Search, Settings, Sparkles, Split, Sun, Volume2, VolumeX, X } from "lucide-react"
import { BoutonTrade, useDecisions } from "@/components/decision/trade"
import type { Frein, Reglages } from "@/lib/decision/calc"
import { enrich, summarize, type JTrade, type Row } from "@/lib/journal/analytics"
import { bilanParcours, type Cpt, type Parcours, type Regles, type Trd } from "@/lib/journal/parcours"
import { POLES, type OsAppId, type Pole } from "@/lib/os/bridge"
import { AccueilInvest } from "./accueil-invest"

const lit = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }
const pose = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage indisponible */ } }
const jourP = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })
const heure = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
const signe = (v: number, d: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })}`
const dure = (mn: number) => (mn >= 1440 ? `${Math.floor(mn / 1440)} j ${Math.floor((mn % 1440) / 60)} h` : mn >= 60 ? `${Math.floor(mn / 60)} h ${String(mn % 60).padStart(2, "0")}` : `${mn} min`)

// ─── Sessions de marché (heure réelle de chaque place) ───────────────────────
const PLACES: [string, string, number, number][] = [["Tokyo", "Asia/Tokyo", 540, 900], ["Londres", "Europe/London", 480, 990], ["New York", "America/New_York", 570, 960]]
/** Jours fermés à date fixe (mois-jour). Les fériés mobiles (Pâques, Thanksgiving…) ne sont pas suivis. */
const FERIES: Record<string, string[]> = { Tokyo: ["01-01", "01-02", "01-03", "12-31"], Londres: ["01-01", "12-25", "12-26"], "New York": ["01-01", "06-19", "07-04", "12-25"] }
export type Place = { nom: string; on: boolean; dans: number }
/** Place ouverte ou non, et minutes avant sa fermeture ou sa prochaine ouverture. */
export function places(now: number): Place[] {
  return PLACES.map(([nom, tz, o, c]) => {
    const lu = (t: number) => { const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date(t)), g = (k: string) => p.find((x) => x.type === k)?.value ?? ""; return { m: +g("hour") * 60 + +g("minute"), ouvre: !["Sat", "Sun"].includes(g("weekday")) && !FERIES[nom].includes(`${g("month")}-${g("day")}`) } }
    const { m, ouvre } = lu(now), on = ouvre && m >= o && m < c; if (on) return { nom, on, dans: c - m }
    let q = m < o ? 0 : 1; while (q < 12 && !lu(now + q * 864e5).ouvre) q++
    return { nom, on, dans: q * 1440 + o - m }
  })
}

type Annonce = { id: string; at: number; event: string; currency: string; impact: "high" | "medium" | "low" }
type Jour = { n: number; net: number; r: number | null; useR: boolean }
function useDonnees() {
  const [trades, setTrades] = useState<{ jour: Jour; derniers: Row[]; regles: string[]; comptes: Cpt[]; tous: Trd[] } | "err" | null>(null), [route, setRoute] = useState<{ parcours: Parcours; regles: Regles } | null>(null), [annonces, setAnnonces] = useState<Annonce[] | "err" | null>(null), [frein, setFrein] = useState<{ frein: Frein; reglages: Reglages } | "err" | null>(null)
  const lire = useCallback(() => {
    const j = <T,>(u: string) => fetch(u, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.json() as Promise<T> })
    j<{ trades: JTrade[]; accounts: Cpt[]; rules?: { text: string; active: boolean }[] }>("/api/journal").then((d) => { const ids = new Set(d.accounts.filter((a) => !a.archived).map((a) => a.id)), l = enrich(d.trades.filter((t) => ids.has(t.accountId))), s = summarize(l.filter((x) => x.date === jourP(Date.now()))); setTrades({ jour: { n: s.n, net: s.net, r: s.totalR, useR: s.useR }, derniers: l.slice(-3).reverse(), regles: (d.rules ?? []).filter((r) => r.active).map((r) => r.text), comptes: d.accounts, tous: d.trades as Trd[] }) }).catch(() => setTrades("err"))
    j<{ items: Annonce[] }>("/api/terminal/data/calendar").then((d) => setAnnonces(d.items.filter((e) => e.at > Date.now() - 15 * 60000 && e.impact !== "low").sort((a, b) => a.at - b.at).slice(0, 6))).catch(() => setAnnonces("err"))
    j<{ parcours: Parcours; regles: Regles }>("/api/parcours").then(setRoute).catch(() => setRoute(null))
    j<{ frein: Frein; reglages: Reglages }>("/api/decision?etat=1").then(setFrein).catch(() => setFrein("err"))
  }, [])
  useEffect(() => { lire(); const i = setInterval(() => { if (document.visibilityState === "visible") lire() }, 20 * 60_000); return () => clearInterval(i) }, [lire]); useDecisions(lire)
  return { trades, annonces, frein, route }
}

export const Carte = ({ titre, droite, children, c }: { titre: ReactNode; droite?: ReactNode; children: ReactNode; c: string }) => <section className={`ac-carte ${c}`}><header><h2>{titre}</h2>{droite}</header>{children}</section>
export const Vide = ({ children }: { children: ReactNode }) => <p className="ac-vide">{children}</p>

// ─── À faire : liste personnelle, décochée chaque matin ──────────────────────
type Tache = { id: string; t: string; f: string | null }
const DEFAUT = ["Lire les annonces du jour", "Écrire mon biais", "Noter aussi les trades refusés"]
function AFaire() {
  const [l, setL] = useState<Tache[]>(() => lit("tradeos-afaire", DEFAUT.map((t, i) => ({ id: `d${i}`, t, f: null })))), [ajoute, setAjoute] = useState(false), [q, setQ] = useState(""), auj = jourP(Date.now())
  const met = (x: Tache[]) => { setL(x); pose("tradeos-afaire", x) }, fait = l.filter((x) => x.f === auj).length
  return (
    <Carte c="ac-taches" titre="À faire" droite={<button className="ac-b" aria-expanded={ajoute} onClick={() => setAjoute((a) => !a)}><Plus size={14} />Ajouter</button>}>
      <div className="ac-pile">
        {ajoute && <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) met([...l, { id: `${Date.now()}`, t: q.trim().slice(0, 90), f: null }]); setQ(""); setAjoute(false) }}><input autoFocus className="ac-champ" value={q} maxLength={90} placeholder="Nouvelle tâche, puis Entrée" aria-label="Nouvelle tâche" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setAjoute(false) } }} /></form>}
        {l.map((x) => <div key={x.id} className="ac-ligne ac-tache" data-on={x.f === auj ? "1" : "0"}><button role="checkbox" aria-checked={x.f === auj} onClick={() => met(l.map((y) => (y.id === x.id ? { ...y, f: x.f === auj ? null : auj } : y)))}><i>{x.f === auj && <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2.1 2L8 3" fill="none" stroke="#1a0a10" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>}</i><span>{x.t}</span></button><button className="ac-x" aria-label={`Supprimer « ${x.t} »`} onClick={() => met(l.filter((y) => y.id !== x.id))}><X size={13} /></button></div>)}
        {!l.length && !ajoute && <Vide>Rien à faire. Ajoute les étapes de ta routine.</Vide>}
      </div>
      {!!l.length && <footer>Fait {fait} / {l.length}<span className="ac-jauge">{l.map((x, i) => <i key={x.id} data-on={i < fait ? "1" : "0"} />)}</span></footer>}
    </Carte>
  )
}

// ─── Notes ───────────────────────────────────────────────────────────────────
function Notes() {
  const [n, setN] = useState(() => lit<{ t: string; at: number | null }>("tradeos-notes", { t: "", at: null }))
  return <Carte c="ac-notes" titre={<><NotebookPen size={16} />Notes</>} droite={n.at ? <small>{jourP(n.at) === jourP(Date.now()) ? `aujourd'hui, ${heure(n.at)}` : new Date(n.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small> : undefined}><textarea value={n.t} maxLength={4000} placeholder="Écris ici : un niveau à surveiller, une idée, un rappel. C'est gardé sur cet ordinateur." aria-label="Notes" onChange={(e) => { const x = { t: e.target.value, at: Date.now() }; setN(x); pose("tradeos-notes", x) }} /></Carte>
}

// ─── Concentration : minuteur et son d'ambiance fabriqué sur place ───────────
/** Vent sur le lac : bruit brun filtré, dont le volume monte et descend lentement. */
function vent(): () => void {
  const C = new AudioContext(), n = C.sampleRate * 8, b = C.createBuffer(2, n, C.sampleRate)
  for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let v = 0; for (let i = 0; i < n; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.2 } for (let i = 0; i < 4000; i++) { const a = i / 4000; d[i] = d[i] * a + d[n - 4000 + i] * (1 - a) } }
  const s = C.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 4000) / C.sampleRate
  const f = C.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 620; const g = C.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.42, C.currentTime + 2)
  const o = C.createOscillator(), p = C.createGain(); o.frequency.value = 0.07; p.gain.value = 260; o.connect(p).connect(f.frequency); s.connect(f).connect(g).connect(C.destination); s.start(); o.start()
  return () => { g.gain.cancelScheduledValues(C.currentTime); g.gain.setTargetAtTime(0, C.currentTime, 0.25); setTimeout(() => void C.close(), 900) }
}
function Concentration() {
  const [min, setMin] = useState(() => lit("tradeos-focus", 25)), [fin, setFin] = useState<number | null>(null), [reste, setReste] = useState<number | null>(null), [son, setSon] = useState(() => lit("tradeos-son", true)), [t, setT] = useState(() => Date.now()), coupe = useRef<(() => void) | null>(null)
  const total = min * 60_000, r = fin != null ? Math.max(0, fin - t) : reste ?? total, joue = fin != null && r > 0
  useEffect(() => { if (fin == null) return; const i = setInterval(() => { const n = Date.now(); setT(n); if (n >= fin) { setFin(null); setReste(null) } }, 500); return () => clearInterval(i) }, [fin])
  useEffect(() => { if (!joue || !son) return; try { coupe.current = vent() } catch { coupe.current = null } return () => { coupe.current?.(); coupe.current = null } }, [joue, son])
  const change = (d: number) => { const m = Math.max(5, Math.min(120, min + d)); setMin(m); pose("tradeos-focus", m); setFin(null); setReste(null) }
  const s = Math.ceil(r / 1000)
  return (
    <section className="ac-carte ac-focus" aria-label="Concentration">
      <button className="ac-son" aria-pressed={son} aria-label={son ? "Couper le son du vent" : "Mettre le son du vent"} title={son ? "Son du vent : activé" : "Son du vent : coupé"} onClick={() => { setSon(!son); pose("tradeos-son", !son) }}>{son ? <Volume2 size={16} /> : <VolumeX size={16} />}</button>
      <div><h2>Concentration</h2><small>{joue ? "Reste sur ton plan" : reste != null ? "En pause" : `${min} minutes de calme`}</small>
        <b role="timer">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</b>
        <div className="ac-lect"><button aria-label="Cinq minutes de moins" onClick={() => change(-5)}><Minus size={18} /></button><button className="ac-joue" aria-label={joue ? "Pause" : "Démarrer"} onClick={() => { const n = Date.now(); setT(n); if (joue) { setReste(r); setFin(null) } else { setFin(n + r); setReste(null) } }}>{joue ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button><button aria-label="Cinq minutes de plus" onClick={() => change(5)}><Plus size={18} /></button></div>
        <span className="ac-fil"><i style={{ width: `${(1 - r / total) * 100}%` }} /></span></div>
    </section>
  )
}

// ─── Accueil ─────────────────────────────────────────────────────────────────
export type Acces = { id: OsAppId; nom: string; icone: ReactNode; couleur: string }
export function Accueil({ now, nom, apps, ouvre, cherche, verrouille, mobile, pole, changePole }: { pole: Pole; changePole: (p: Pole) => void; now: number; nom: string | null; apps: Acces[]; ouvre: (id: OsAppId, suite?: string) => void; cherche: () => void; verrouille: () => void; mobile: boolean }) {
  const { trades, annonces, frein, route } = useDonnees(), P = places(now), on = P.filter((p) => p.on), proche = [...(on.length ? on : P)].sort((a, b) => a.dans - b.dans)[0], h = +heure(now).slice(0, 2)
  const F = frein && frein !== "err" ? frein : null, T = trades && trades !== "err" ? trades : null, regle = T?.regles.length ? T.regles[Math.floor(now / 864e5) % T.regles.length] : F ? `Stop après ${F.reglages.pertes} pertes d'affilée, ${F.reglages.maxJour} trades maximum par jour.` : null
  const etape = useMemo(() => { if (!route || !trades || trades === "err") return null; const b = bilanParcours(route.parcours, trades.comptes, trades.tous, route.regles, Date.now()); return { ...b.etapes[b.actuelle], rang: b.actuelle + 1, sur: b.etapes.length } }, [route, trades])
  const jauge = (n: number, max: number) => <span className="ac-jauge">{Array.from({ length: Math.min(max, 12) }, (_, i) => <i key={i} data-on={i < n ? "1" : "0"} />)}</span>
  const tuiles: { cle: string; nom: string; icone: ReactNode; couleur: string; f: () => void }[] = [...apps.map((a) => ({ cle: a.id, nom: a.nom, icone: a.icone, couleur: a.couleur, f: () => ouvre(a.id) })), ...(pole === "investir" ? [] : [{ cle: "dec", nom: "Décisions", icone: <Split size={27} strokeWidth={1.7} />, couleur: "#f29bb4", f: () => ouvre("journal", "#decisions") }, { cle: "bt", nom: "Backtests", icone: <FlaskConical size={27} strokeWidth={1.7} />, couleur: "#c7a8ff", f: () => ouvre("journal", "#backtests") }])]
  const choix = <div className="ac-pole" role="group" aria-label="Pôle">{(Object.keys(POLES) as Pole[]).map((p) => <button key={p} aria-pressed={pole === p} onClick={() => changePole(p)}>{POLES[p]}</button>)}</div>
  return (
    <div className="ac" data-mobile={mobile ? "1" : "0"}>
      <div className="ac-haut">
        <div className="ac-pil">{h < 5 || h >= 18 ? "Bonsoir" : "Bonjour"}{nom ? `, ${nom}` : ""}</div>
        <div className="ac-pil ac-outils"><BoutonTrade className="ac-trade"><Pencil size={16} />Trade</BoutonTrade><span /><button aria-label="Verrouiller" title="Verrouiller" onClick={verrouille}><Lock size={17} /></button><span /><button aria-label="Réglages" title="Réglages" onClick={() => ouvre("reglages")}><Settings size={18} /></button></div>
      </div>

      <div className="ac-centre">
        <time className="ac-heure">{heure(now)}</time>
        <p>{new Date(now).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }).replace(/^./, (x) => x.toUpperCase())}</p>
        <button className="ac-cherche" onClick={cherche}><Search size={20} /><span>Ouvrir une app ou un écran</span><kbd>⌘ K</kbd></button>
      </div>

      <section className="ac-carte ac-seance" aria-label="Sessions de marché">
        {on.length ? <Sun size={34} strokeWidth={1.5} color="#f5c27a" /> : <Moon size={34} strokeWidth={1.5} color="#8fb4ff" fill="#8fb4ff" />}
        <div><b>{on.length ? on.map((p) => p.nom).join(" et ") : "Marchés fermés"}</b><span>{on.length ? `${on.length > 1 ? `${proche.nom} ferme` : "ferme"} dans ${dure(proche.dans)}` : `${proche.nom} ouvre dans ${dure(proche.dans)}`}</span><small>{P.map((p) => <em key={p.nom} data-on={p.on ? "1" : "0"}>{p.nom}</em>)}</small></div>
      </section>

      {pole === "investir" ? <div className="ac-grille ac-inv">
        <Carte c="ac-acces" titre="Accès rapide" droite={choix}><div className="ac-tuiles">{tuiles.map((t) => <button key={t.cle} onClick={t.f}><span style={{ color: t.couleur }}>{t.icone}</span>{t.nom}</button>)}</div></Carte>
        <AccueilInvest ouvre={ouvre} />
        <AFaire />
        <Notes />
      </div> : <div className="ac-grille">
        <Carte c="ac-annonces" titre="Prochaines annonces" droite={<button className="ac-b" onClick={() => ouvre("terminal", "?go=CAL")}>Calendrier</button>}>
          <div className="ac-pile">{annonces === null ? <Vide>Chargement…</Vide> : annonces === "err" ? <Vide><CloudOff size={15} /> Calendrier indisponible pour l&apos;instant.</Vide> : !annonces.length ? <Vide>Rien d&apos;important à venir.</Vide> : annonces.map((e) => <button key={e.id} className="ac-ligne" onClick={() => ouvre("terminal", "?go=CAL")} title={`${e.event} · impact ${e.impact === "high" ? "fort" : "moyen"}`}><i className="ac-dev" data-fort={e.impact === "high" ? "1" : "0"}>{e.currency}</i><span>{e.event}</span><small>{jourP(e.at) === jourP(now) ? heure(e.at) : new Date(e.at).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</small><ChevronRight size={15} /></button>)}</div>
        </Carte>
        <Carte c="ac-acces" titre="Accès rapide" droite={choix}><div className="ac-tuiles">{tuiles.map((t) => <button key={t.cle} onClick={t.f}><span style={{ color: t.couleur }}>{t.icone}</span>{t.nom}</button>)}</div></Carte>
        <AFaire />
        <Concentration />
        <Notes />
        <Carte c="ac-jour" titre="Ma journée" droite={T && T.jour.n > 0 ? <b className={(T.jour.useR ? T.jour.r ?? 0 : T.jour.net) >= 0 ? "ac-up" : "ac-dn"}>{T.jour.useR && T.jour.r != null ? `${signe(T.jour.r, 1)} R` : `${signe(T.jour.net, 0)} $`}</b> : undefined}>
          {frein === null ? <Vide>Chargement…</Vide> : !F ? <Vide>Frein indisponible : compte tes pertes toi-même.</Vide> : <>
            <p className="ac-dit" data-arret={F.frein.arret ? "1" : "0"}>{F.frein.motif ?? (F.reglages.actif ? "Tu peux trader." : "Ton frein est coupé.")}</p>
            <footer>Trades {F.frein.pris} / {F.reglages.maxJour}{jauge(F.frein.pris, F.reglages.maxJour)}</footer><footer>Pertes d&apos;affilée {F.frein.suite} / {F.reglages.pertes}{jauge(F.frein.suite, F.reglages.pertes)}</footer></>}
        </Carte>
        <Carte c="ac-trades" titre="Derniers trades" droite={<button className="ac-b" onClick={() => ouvre("journal", "#trades")}>Tout voir</button>}>
          <div className="ac-pile">{trades === null ? <Vide>Chargement…</Vide> : trades === "err" ? <Vide>Journal indisponible pour l&apos;instant.</Vide> : !trades.derniers.length ? <Vide>Aucun trade dans ton journal.</Vide> : trades.derniers.map((x) => <button key={x.t.id} className="ac-ligne" onClick={() => ouvre("journal", "#trades")}><i className="ac-rond" data-s={x.net >= 0 ? "1" : "-1"} /><span>{x.t.symbol} <em>{x.t.side === "long" ? "achat" : "vente"}</em></span><small>{new Date(x.t.closeTime!).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</small><b className={x.net >= 0 ? "ac-up" : "ac-dn"}>{x.r != null ? `${signe(x.r, 1)} R` : `${signe(x.net, 0)} $`}</b></button>)}</div>
        </Carte>
      </div>}
      {pole === "trading" && <div className="ac-bas">
        {etape && <button className="ac-pil ac-route" onClick={() => ouvre("journal", "#parcours")} title="Ouvrir mon parcours"><Route size={17} /><span>Étape {etape.rang} sur {etape.sur} : <b>{etape.nom}</b></span><span className="ac-fil"><i style={{ width: `${etape.pct}%` }} /></span>{Math.round(etape.pct)} %</button>}
        {regle && <div className="ac-pil ac-regle"><Sparkles size={16} />{regle}</div>}
      </div>}
    </div>
  )
}
