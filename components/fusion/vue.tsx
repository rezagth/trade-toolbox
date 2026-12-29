"use client"
/** Vue complète d'un marché : le fond (terminal) et le flux (Order Flow) réunis, avec les réponses aux questions. Affichée par les deux apps. */
import { useEffect, useMemo, useRef, useState } from "react"
import { bilan, CLE_FLUX, couches, fluxValide, QUESTIONS, repond, type Cote, type Donnees, type Fait, type FluxPublie } from "@/lib/fusion/calc"
import "./fusion.css"

const cl = (c: Cote) => (c > 0 ? "a" : c < 0 ? "v" : ""), fl = (c: Cote) => (c > 0 ? "▲" : c < 0 ? "▼" : "●"), s1 = (v: number | null, d = 2, u = "") => (v == null || !Number.isFinite(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d).replace(".", ",")}${u}`)
const quand = (t: number | null, now: number) => { if (t == null) return ""; const m = Math.round((now - t) / 60_000); return Math.abs(m) < 1 ? "à l'instant" : m > 0 && m < 90 ? `il y a ${m} min` : new Date(t).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" }) }
const Faits = ({ l, now, cls = "fu-obs" }: { l: Fait[]; now: number; cls?: string }) => <ul className={cls}>{l.map((f, i) => <li key={i}><i className={cl(f.c)} aria-label={f.c > 0 ? "pousse à la hausse" : f.c < 0 ? "pousse à la baisse" : "neutre"}>{fl(f.c)}</i><span>{f.txt}<small>{f.deduit ? "Déduit" : "Observé"} · {f.source}{f.at ? ` · ${quand(f.at, now)}` : ""}</small></span></li>)}</ul>

/** Dernier flux déposé par Order Flow dans ce navigateur, relu toutes les deux secondes. */
export function useFlux(): FluxPublie | null {
  const [f, setF] = useState<FluxPublie | null>(null)
  useEffect(() => { let der = ""; const lit = () => { try { const t = localStorage.getItem(CLE_FLUX) ?? ""; if (t !== der) { der = t; setF(t ? JSON.parse(t) : null) } } catch { /* stockage indisponible */ } }; lit(); const i = setInterval(lit, 2000); return () => clearInterval(i) }, [])
  return f
}

export function VueComplete({ symbol, ouvrir, ouvrirNom, suivi, metSuivi }: { symbol: string; ouvrir: () => void; ouvrirNom: string; suivi?: boolean; metSuivi?: (v: boolean) => void }) {
  const [d, setD] = useState<Donnees | null>(null), [err, setErr] = useState<string | null>(null), [now, setNow] = useState(() => Date.now()), [q, setQ] = useState(""), [pose, setPose] = useState<string | null>(null), flux = useFlux(), rep = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let ok = true; setD(null); setErr(null); setPose(null)
    const va = () => { if (document.hidden) return; fetch(`/api/terminal/data/fusion?s=${encodeURIComponent(symbol)}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`); if (ok) { setD(j); setErr(null) } }).catch((e: Error) => ok && setErr(e.message)) }
    va(); const i = setInterval(va, 120_000); return () => { ok = false; clearInterval(i) }
  }, [symbol])
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 10_000); return () => clearInterval(i) }, [])
  const L = useMemo(() => (d ? couches(d, flux, Math.max(now, flux?.t ?? 0)) : []), [d, flux, now]), B = useMemo(() => (L.length ? bilan(L) : null), [L]), R = useMemo(() => (d && pose ? repond(pose, d, flux, Math.max(now, flux?.t ?? 0)) : null), [d, pose, flux, now])
  const demande = (t: string) => { const x = t.trim(); if (x.length < 3) return; setQ(x); setPose(x); setTimeout(() => rep.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 60) }
  if (!d || !B) return <div className="fu">{err ? <p className="fu-err">Vue indisponible : {err}</p> : <p className="fu-note">Je rassemble la macro, les marchés liés, les options, les niveaux et le flux. La première fois peut prendre une demi-minute.</p>}</div>
  const m = d.marches, vif = fluxValide(flux, d.symbol, Math.max(now, flux?.t ?? 0))
  return (
    <div className="fu">
      <header className="fu-tete"><h2>{B.phrase}</h2>{metSuivi && <button className="fu-b" data-on={suivi ? "1" : "0"} aria-pressed={!!suivi} title="Quand tu changes de marché dans Order Flow, cet écran suit" onClick={() => metSuivi(!suivi)}>Suivre Order Flow</button>}<button className="fu-b" onClick={ouvrir}>{ouvrirNom}</button>
        <p>{d.nom}. {B.pour.length > 0 && `Pour : ${B.pour.join(", ").toLowerCase()}. `}{B.contre.length > 0 && `Contre : ${B.contre.join(", ").toLowerCase()}. `}{B.manque.length > 0 && `Il manque : ${B.manque.join(", ")}.`}</p></header>
      <div className="fu-couches">{L.map((l, i) => <details key={l.id} data-c={l.cote} open={i === 1 || (l.id === "reaction" && vif) || undefined}><summary><span className="fu-rang">{i + 1}</span><b>{l.nom}</b><em>{l.resume}</em><small>{l.faits.length} élément{l.faits.length > 1 ? "s" : ""}</small></summary><div className="fu-faits"><p>{l.question}</p>{l.faits.length ? <Faits l={l.faits} now={now} cls="" /> : <p>{l.id === "reaction" ? "Order Flow est fermé, ou affiche un autre marché. Ouvre-le sur ce marché : cette ligne se remplira toute seule." : "Donnée indisponible pour l'instant."}</p>}</div></details>)}</div>
      <section className="fu-bloc fu-q"><h3>Pose ta question</h3><form onSubmit={(e) => { e.preventDefault(); demande(q) }}><input value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} placeholder={`Pourquoi ${d.symbol} ne monte pas alors que le contexte semble haussier ?`} aria-label="Ta question" /><button className="fu-b" disabled={q.trim().length < 3}>Demander</button></form>
        <div className="fu-idees">{QUESTIONS(d.symbol).map((x) => <button key={x} onClick={() => demande(x)}>{x}</button>)}</div>
        {R && <div className="fu-rep" ref={rep} aria-live="polite"><p>{R.direct}</p>
          {R.observations.length > 0 && <div><h4>Ce que je vois</h4><Faits l={R.observations} now={now} /></div>}
          {R.hypotheses.length > 0 && <div><h4>Hypothèses, de la plus solide à la plus fragile</h4><ol className="fu-hyp" style={{ listStyle: "none" }}>{R.hypotheses.map((h) => <li key={h.txt}>{h.txt}<small>S&apos;appuie sur : {h.appui}.</small><small>Serait fausse {h.dement}.</small></li>)}</ol></div>}
          {R.surveiller.length > 0 && <div><h4>À surveiller</h4><ul className="liste">{R.surveiller.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {R.manque.length > 0 && <div><h4>Ce que je n&apos;ai pas</h4><ul className="liste">{R.manque.map((x) => <li key={x}>{x}</li>)}</ul></div>}</div>}</section>
      <div className="fu-gr">
        <section className="fu-bloc"><h3>Marchés liés</h3>{!m ? <p>Cours indisponibles pour l&apos;instant.</p> : <><p>Séance du {new Date(`${m.date}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. « Attendu » : ce que ce marché fait d&apos;habitude quand l&apos;autre bouge comme aujourd&apos;hui.</p>
          <div className="fu-tab"><table><thead><tr><th>Marché</th><th>Aujourd&apos;hui</th><th>Lien</th><th>Avant</th><th>Attendu ici</th><th>Accord</th></tr></thead><tbody>{m.liens.map((l) => <tr key={l.sym}><td>{l.nom}</td><td className="n">{s1(l.jour, l.taux ? 0 : 2, l.taux ? " pb" : " %")}</td><td className="n">{l.corr == null ? "–" : s1(l.corr)}</td><td className="n" title={l.rompu ? "Ce lien a beaucoup changé" : undefined}>{l.corrAvant == null ? "–" : s1(l.corrAvant)}{l.rompu ? " !" : ""}</td><td className="n">{s1(l.attendu, 2, " %")}</td><td className={l.accord == null ? "" : l.accord ? "a" : "v"}>{l.accord == null ? "–" : l.accord ? "oui" : "non"}</td></tr>)}<tr><td><b>{d.symbol}</b></td><td className="n"><b>{s1(m.jour, 2, " %")}</b></td><td /><td /><td className="n">{s1(m.attendu, 2, " %")}</td><td /></tr></tbody></table></div>
          <p>{m.r2 == null || m.attendu == null ? "Pas encore assez de cotations aujourd'hui pour comparer." : m.r2 < 0.15 ? `Ses moteurs n'expliquent que ${Math.round(m.r2 * 100)} % de ses mouvements en ce moment : n'en tire rien.` : Math.abs(m.z ?? 0) < 0.7 ? `Il se comporte comme ses moteurs le laissent attendre (${Math.round(m.r2 * 100)} % expliqué).` : `Il est ${m.ecart! > 0 ? "plus fort" : "plus faible"} que ce que ses moteurs laissent attendre, de ${s1(Math.abs(m.ecart!), 2).replace("+", "")} point.${m.rattrape && m.rattrape.n >= 30 ? ` Dans ce cas, il est revenu le lendemain ${Math.round((m.rattrape.ok / m.rattrape.n) * 100)} % du temps (${m.rattrape.n} cas) : ${Math.abs(m.rattrape.ok / m.rattrape.n - 0.5) < 1 / Math.sqrt(m.rattrape.n) ? "autant que le hasard, ne parie pas dessus." : m.rattrape.ok / m.rattrape.n > 0.5 ? "un léger penchant." : "il a plutôt continué."}` : ""}`}</p></>}</section>
        <section className="fu-bloc"><h3>Actualités de ce marché</h3>{d.titres.length ? <ul className="fu-obs">{d.titres.map((t) => <li key={t.url}><i>●</i><span><a href={t.url} target="_blank" rel="noreferrer">{t.titre}</a><small>{t.source}{t.date ? ` · ${quand(Date.parse(t.date), now)}` : ""}</small></span></li>)}</ul> : <p>Aucun titre récent.</p>}</section>
      </div>
      <p className="fu-note">Fond calculé {quand(d.at, now)}. {vif ? `Flux reçu d'Order Flow ${quand(flux!.t, now)} (${flux!.places.join(", ")}).` : "Aucun flux reçu."} Les réponses viennent de règles écrites, pas d&apos;une IA : elles ne citent que des données affichées ici. Elles expliquent, elles ne prédisent pas.{d.manque.length > 0 && ` Indisponible à ce passage : ${d.manque.join(", ")}.`}</p>
    </div>
  )
}
