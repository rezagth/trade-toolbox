"use client"
import { useEffect, useRef, useState } from "react"
import { court, grossit, idx, zoneDeValeur, volumes, type Cellule } from "@/lib/orderflow/calculs"
import { paquets, regime, type Gamma, type LigneP } from "@/lib/orderflow/gamma"
import { cibles, lit, preuves, rayonX, type VolumeCme } from "@/lib/orderflow/lecture"
import { fmtQ, SIGNAUX, total, vitesse, type Decoupage, type Moteur, type Signal } from "@/lib/orderflow/moteur"
import type { Etude } from "@/lib/orderflow/strategie"
import { C, heure, mono, Toile, useTic } from "./outils"

export type Fmt = (p: number) => string
const Absent = () => <p className="of-vide">Aucun flux gratuit en direct sur ce marché pour l&apos;instant. Le graphique montre les bougies du CME, différées d&apos;une dizaine de minutes : pas de carnet ni de lecture possible. Détail dans le panneau Sources.</p>
const muet = (m: Moteur) => !m.ref && m.sources.size > 0 && ![...m.sources.values()].some((s) => s.etat === "attente" || s.etat === "direct")
const signe = (v: number) => `${v > 0 ? "+" : ""}${court(v)}`
const cl = (c: number) => (c > 0 ? "of-a" : c < 0 ? "of-v" : "")

// ─── Carnet d'ordres ─────────────────────────────────────────────────────────
export function CarnetOrdres({ m, fmt, gamma, cme }: { m: Moteur; fmt: Fmt; gamma: Gamma | null; cme: VolumeCme | null }) {
  const [gr, setGr] = useState(1), [cu, setCu] = useState(false), centre = useRef<number | null>(null), libre = useRef(0), prof = useRef<{ t: number; c: Map<number, Cellule>; m: Moteur | null }>({ t: 0, c: new Map(), m: null })
  const pas = m.m.pas * gr, R = 18
  const dessine = (g: CanvasRenderingContext2D, W: number, H: number) => {
    const now = Date.now(), P = m.prix; g.fillStyle = C.fond; g.fillRect(0, 0, W, H); if (P == null) return
    const n = Math.floor((H - R) / R), i0 = idx(P, pas); if (centre.current == null || (now > libre.current && Math.abs(centre.current - i0) > n * 0.28)) centre.current = i0
    const f = m.fond(pas, now), haut = centre.current + Math.floor(n / 2)
    if (now - prof.current.t > 700 || prof.current.m !== m) { const s = m.debutJour, c = new Map<number, Cellule>(); for (const b of m.serie(300)) if (b.t >= s) for (const [i, v] of b.cel) { const x = c.get(i); if (x) { x[0] += v[0]; x[1] += v[1] } else c.set(i, [v[0], v[1]]) } prof.current = { t: now, c: grossit(c, 1), m } }
    const jour = new Map<number, Cellule>(); for (const [i, v] of prof.current.c) { const j = idx(i * m.m.pas, pas), x = jour.get(j); if (x) { x[0] += v[0]; x[1] += v[1] } else jour.set(j, [v[0], v[1]]) }
    const rec = new Map<number, Cellule>(); for (let k = m.tous.length - 1; k >= 0 && m.tous[k].t > now - 60_000; k--) { const x = m.tous[k], j = idx(x.p, pas), c = rec.get(j) ?? [0, 0]; c[x.s > 0 ? 1 : 0] += x.q; rec.set(j, c) }
    let mq = 1, mj = 1, mr = 1; for (let k = 0; k < n; k++) { const i = haut - k, c = f.get(i), j = jour.get(i), r = rec.get(i); if (c) mq = Math.max(mq, c[0], c[1]); if (j) mj = Math.max(mj, j[0] + j[1]); if (r) mr = Math.max(mr, r[0], r[1]) }
    const z = zoneDeValeur(volumes(jour)), wp = 74, large = W > 300, wv = large ? Math.min(90, W * 0.18) : 0, we = large ? 46 : 0, wq = (W - wp - wv - we * 2) / 2, xa = we, xp = xa + wq, xv = xp + wp, xe = xv + wq, xj = xe + we
    const mq2 = [...f].filter(([i]) => Math.abs(i - centre.current!) < n).flatMap(([, c]) => c).filter((x) => x > 0).sort((a, b) => b - a), mur = Math.max((mq2[Math.floor(mq2.length * 0.5)] ?? 0) * 5, mq2[Math.floor(mq2.length * 0.06)] ?? 0)
    const rep = new Map<number, [string, string]>(), pose = (p: number | null | undefined, t: string, c: string) => { if (p != null) rep.set(idx(p, pas), [t, c]) }
    for (const q of m.points) if (q.etat === "intact") pose(q.p, q.nom, C.blanc); if (cme) { pose(cme.poc, "POC CME", C.ambre); pose(cme.haut, "Haut valeur", C.ambre); pose(cme.bas, "Bas valeur", C.ambre) } if (gamma) { pose(gamma.murHaut, "Mur calls", C.gamma); pose(gamma.murBas, "Mur puts", C.gammaNeg); pose(gamma.bascule, "Bascule", C.blanc) }
    // Ordres ajoutés ou retirés à chaque prix depuis une dizaine de secondes, et profondeur cumulée
    const mv = new Map<number, number>(); let mm = 1; for (const [i, x] of m.mouvements) { const j = idx(i * m.m.pas, pas), v = (mv.get(j) ?? 0) + x.aj - x.ret; mv.set(j, v) } for (let k = 0; k < n; k++) mm = Math.max(mm, Math.abs(mv.get(haut - k) ?? 0))
    const cum = new Map<number, number>(); if (cu) { let q = 0; for (let i = i0; i > haut - n; i--) { q += f.get(i)?.[0] ?? 0; cum.set(i, q) } q = 0; for (let i = i0 + 1; i <= haut; i++) { q += f.get(i)?.[1] ?? 0; cum.set(i, q) } } const mcu = Math.max(1, ...cum.values())
    g.textBaseline = "middle"; g.fillStyle = C.doux; g.font = mono(9.5); g.textAlign = "center"; const court2 = wq < 92; g.fillText(court2 ? "Achat" : "Achat en attente", xa + wq / 2, R / 2); g.fillText("Prix", xp + wp / 2, R / 2); g.fillText(court2 ? "Vente" : "Vente en attente", xv + wq / 2, R / 2); if (large) { g.fillStyle = C.vente; g.fillText("Vendu", we / 2, R / 2); g.fillStyle = C.achat; g.fillText("Acheté", xe + we / 2, R / 2); g.fillStyle = C.doux; g.fillText("Séance", xj + wv / 2, R / 2) }
    for (let k = 0; k < n; k++) {
      const i = haut - k, y = (k + 1) * R, c = f.get(i), r = rec.get(i), j = jour.get(i), ici = i === i0; if (k % 2) { g.fillStyle = "rgba(255,255,255,.014)"; g.fillRect(0, y, W, R) }
      if (c?.[0]) { const w = (c[0] / mq) * (wq - 2); g.fillStyle = c[0] >= mur ? "rgba(47,212,138,.55)" : "rgba(47,212,138,.20)"; g.fillRect(xp - w, y + 1, w, R - 2); g.fillStyle = C.texte; g.font = mono(11, c[0] >= mur ? 700 : 500); g.textAlign = "right"; g.fillText(court(c[0]), xp - 6, y + R / 2 + 0.5) }
      if (c?.[1]) { const w = (c[1] / mq) * (wq - 2); g.fillStyle = c[1] >= mur ? "rgba(255,95,107,.55)" : "rgba(255,95,107,.20)"; g.fillRect(xv, y + 1, w, R - 2); g.fillStyle = C.texte; g.font = mono(11, c[1] >= mur ? 700 : 500); g.textAlign = "left"; g.fillText(court(c[1]), xv + 6, y + R / 2 + 0.5) }
      if (cu && cum.has(i)) { const w = (cum.get(i)! / mcu) * (wq - 2); g.strokeStyle = i <= i0 ? "rgba(47,212,138,.7)" : "rgba(255,95,107,.7)"; g.lineWidth = 1; const x = i <= i0 ? xp - w : xv + w; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + R); g.stroke() }
      { const v = mv.get(i) ?? 0, a = Math.abs(v) / mm; if (a > 0.12) { const g0 = i <= i0, x = g0 ? xa + 3 : xe - 3; g.fillStyle = v > 0 ? "#7fd3ff" : C.ambre; g.globalAlpha = 0.35 + a * 0.65; g.font = mono(9.5, 600); g.textAlign = g0 ? "left" : "right"; g.fillText(`${v > 0 ? "+" : "−"}${court(Math.abs(v))}`, x, y + R / 2 + 0.5); g.globalAlpha = 1 } }
      if (large && r) { g.font = mono(10.5); if (r[0]) { g.fillStyle = `rgba(255,95,107,${0.12 + (r[0] / mr) * 0.4})`; g.fillRect(0, y + 1, we - 2, R - 2); g.fillStyle = "#ffb3b9"; g.textAlign = "right"; g.fillText(court(r[0]), we - 6, y + R / 2 + 0.5) } if (r[1]) { g.fillStyle = `rgba(47,212,138,${0.12 + (r[1] / mr) * 0.4})`; g.fillRect(xe + 2, y + 1, we - 2, R - 2); g.fillStyle = "#a8f5d0"; g.textAlign = "left"; g.fillText(court(r[1]), xe + 6, y + R / 2 + 0.5) } }
      if (large && j) { const a = (j[0] / mj) * (wv - 6), b = (j[1] / mj) * (wv - 6), va = z && i >= z.bas && i <= z.haut; g.globalAlpha = va ? 0.75 : 0.35; g.fillStyle = C.vente; g.fillRect(xj + 4, y + 3, a, R - 6); g.fillStyle = C.achat; g.fillRect(xj + 4 + a, y + 3, b, R - 6); g.globalAlpha = 1; if (i === z?.poc) { g.strokeStyle = C.blanc; g.strokeRect(xj + 4.5, y + 2.5, a + b, R - 5) } }
      const e = rep.get(i); g.fillStyle = ici ? C.blanc : "#0f1216"; g.fillRect(xp + 1, y, wp - 2, R); if (e) { g.fillStyle = e[1]; g.fillRect(xp + 1, y, 3, R) }
      g.font = mono(11.5, ici ? 700 : 500); g.textAlign = "center"; g.fillStyle = ici ? "#07080a" : e ? e[1] : C.doux; g.fillText(fmt(i * pas), xp + wp / 2 + 1, y + R / 2 + 0.5)
      if (e && large) { g.font = mono(9.5); g.textAlign = "left"; const w = g.measureText(e[0]).width; g.fillStyle = "rgba(7,8,9,.8)"; g.fillRect(xe - w - 10, y + 2, w + 8, R - 4); g.fillStyle = e[1]; g.fillText(e[0], xe - w - 6, y + R / 2 + 0.5) }
    }
    g.textBaseline = "alphabetic"
  }
  const now = Date.now(), p = m.pression(now, 10); useTic(m, 500); if (m.horloge) return <p className="of-vide">Le carnet passé n&apos;est pas enregistré : en replay, seuls le footprint, le delta et les signaux reviennent.</p>; if (muet(m)) return <Absent />
  const q = m.liquidite.slice(-60).reduce((a, x) => ({ aj: a.aj + x.aj, ret: a.ret + x.ret, ex: a.ex + x.ex }), { aj: 0, ret: 0, ex: 0 }), sort = q.ret + q.ex
  return (
    <div className="of-col">
      <div className="of-sous"><span title="Lignes regroupées">Regrouper</span>{[1, 2, 5, 10].map((x) => <button key={x} data-on={gr === x} onClick={() => { setGr(x); centre.current = null }}>×{x}</button>)}<button onClick={() => { centre.current = null; libre.current = 0 }}>Centrer</button><button data-on={cu} title="Profondeur cumulée depuis le prix" onClick={() => setCu(!cu)}>Cumul</button>{p != null && <span className={`of-fin ${cl(Math.abs(p) < 0.15 ? 0 : p)}`} title="Part des ordres en attente à l'achat, sur les 10 premiers prix">{Math.round(50 + p * 50)} % achat</span>}</div>
      <p className="of-ligne" title="Ordres proches du prix qui ont disparu depuis une minute : traités, ou retirés par leur auteur"><span>En bleu, ordres ajoutés. En ambre, retirés.</span>{sort > 0 && <b>{Math.round((q.ret / sort) * 100)} % des ordres partis ont été retirés sans être traités</b>}</p>
      <div className="of-reste" onWheel={(e) => { centre.current = (centre.current ?? 0) - Math.sign(e.deltaY) * 2; libre.current = Date.now() + 8000 }}><Toile dessine={dessine} ips={10} label={`Carnet d'ordres ${m.m.nom}`} /></div>
    </div>
  )
}

// ─── Ruban des transactions ──────────────────────────────────────────────────
export function Ruban({ m, fmt }: { m: Moteur; fmt: Fmt }) {
  useTic(m, 250); const [seuil, setSeuil] = useState(0), vt = vitesse(m, m.maintenant()), rp = vt.rapport
  // Les morceaux d'un même ordre (même côté, même place, même instant) n'en font qu'un
  const l: { t: number; p: number; q: number; s: number; v: string }[] = []; for (const x of m.ruban) { const k = l[l.length - 1]; if (k && k.s === x.s && k.v === x.v && Math.abs(k.t - x.t) < 40) k.q += x.q; else l.push({ ...x }); if (l.length > 420) break }
  const v = l.filter((x) => x.q >= seuil).slice(0, 90), mx = Math.max(1, ...v.map((x) => x.q)), w = m.fenetre(m.maintenant(), 60_000), r = w.a + w.v
  return (
    <div className="of-col">
      <div className="of-sous"><span>Taille mini</span>{[["Tout", 0], ["10k", 1e4], ["50k", 5e4], ["250k", 25e4]].map(([x, v]) => <button key={x} data-on={seuil === v} onClick={() => setSeuil(+v)}>{x}</button>)}<input className="of-petit" inputMode="numeric" aria-label="Taille mini en milliers de dollars" placeholder="k$" onChange={(e) => { const v = parseFloat(e.target.value.replace(",", ".")); setSeuil(v > 0 ? v * 1000 : 0) }} /><span className="of-fin" title="Volume des 60 dernières secondes">{fmtQ(r)}/min</span></div>
      <p className="of-ligne"><span>{vt.parSeconde.toFixed(1).replace(".", ",")} transactions par seconde</span>{rp != null && vt.normale > 0.1 && <b className={rp > 1.8 ? "of-am" : ""}>{rp > 1.8 ? `accélère, ${rp.toFixed(1).replace(".", ",")} fois la normale` : rp < 0.5 ? "ralentit" : "rythme normal"}</b>}</p>
      <div className="of-jauge" title="Achats et ventes agressifs des 60 dernières secondes"><i style={{ width: `${r ? (w.a / r) * 100 : 50}%` }} /></div>
      <div className="of-reste of-defile of-mono"><table className="of-ruban"><tbody>{v.map((x, i) => <tr key={`${x.t}-${x.p}-${i}`} style={{ background: `linear-gradient(90deg, ${x.s > 0 ? "rgba(47,212,138,.26)" : "rgba(255,95,107,.26)"} ${(x.q / mx) * 100}%, transparent 0)` }}><td className="of-faible">{heure(x.t, true)}</td><td className={cl(x.s)}>{fmt(x.p)}</td><td className="of-d">{court(x.q)}</td><td className="of-faible of-d" title={x.v}>{x.v.slice(0, 2)}</td></tr>)}</tbody></table>{!v.length && <p className="of-vide">Aucune transaction de cette taille pour l&apos;instant.</p>}</div>
    </div>
  )
}

// ─── Gamma, vanna, charm ─────────────────────────────────────────────────────
const MES = { net: ["Gamma", "Dollars que les teneurs de marché doivent traiter pour 1 % de mouvement"], vanna: ["Vanna", "Dollars à traiter si la volatilité monte d'un point"], charm: ["Charm", "Dollars à traiter par jour qui passe, même si le prix ne bouge pas"], oi: ["Contrats ouverts", "Calls à droite, puts à gauche"], vol: ["Volume du jour", "Calls à droite, puts à gauche"] } as const
export function PanneauGamma({ m, g, err, fmt, relance }: { m: Moteur; g: Gamma | null; err: string | null; fmt: Fmt; relance: () => void }) {
  useTic(m, 1500); const [ech, setEch] = useState<string>("toutes"), [mes, setMes] = useState<keyof typeof MES>("net"), [vue, setVue] = useState<"barres" | "tableau" | "echeances">("barres")
  if (!m.m.options) return <p className="of-vide">Pas d&apos;options suivies sur ce marché.</p>
  if (!g) return <div className="of-vide">{err ? <><p>Gamma indisponible : {err}</p><button className="of-btn" onClick={relance}>Réessayer</button></> : "Lecture des options…"}</div>
  const P = m.prix ?? 0, r = regime(g, P), E = g.echeances.find((e) => e.exp === ech), src = E?.lignes.length ? E.lignes : ech === "courtes" && g.lignesCourt.length ? g.lignesCourt : g.lignes, l = src.filter((s) => Math.abs(s.p / P - 1) < 0.045), n = 30, pas = l.length > n ? Math.ceil(l.length / n) : 1
  const val = (s: LigneP): [number, number] => (mes === "oi" ? [s.oiP, s.oiC] : mes === "vol" ? [s.volP, s.volC] : mes === "net" ? [Math.max(0, -s.net), Math.max(0, s.net)] : [Math.max(0, -s[mes]), Math.max(0, s[mes])]), q: { p: number; a: number; b: number; s: LigneP }[] = []
  for (let i = 0; i < l.length; i += pas) { const s = l.slice(i, i + pas), som = (k: 0 | 1) => { if (mes === "oi" || mes === "vol") return s.reduce((x, y) => x + val(y)[k], 0); const t = s.reduce((x, y) => x + y[mes], 0); return k ? Math.max(0, t) : Math.max(0, -t) }; q.push({ p: s.reduce((a, b) => a + b.p, 0) / s.length, a: som(0), b: som(1), s: s[0] }) } q.reverse()
  const mx = Math.max(1e-9, ...q.map((s) => Math.max(s.a, s.b))), ip = q.findIndex((s) => s.p < P), jj = (e: string) => `${e.slice(8)}/${e.slice(5, 7)}`, murs: [string, number | null, string][] = [["Mur de calls", E ? E.murHaut : g.murHaut, "of-gp"], ["Bascule (gamma zéro)", E ? E.bascule : g.bascule, ""], ["Mur de puts", E ? E.murBas : g.murBas, "of-gn"], ["Max pain", g.douleur, ""]]
  return (
    <div className="of-col of-defile">
      <div className="of-bloc"><b className={r === "freine" ? "of-gp" : "of-gn"}>{r === "freine" ? "Gamma positif : le marché est freiné" : "Gamma négatif : le marché s'emballe plus vite"}</b><p>{r === "freine" ? "Les teneurs de marché vendent les hausses et achètent les baisses. Les bords tiennent mieux." : "Les teneurs de marché suivent le mouvement. Les cassures vont plus loin."}</p></div>
      <dl className="of-dl">{murs.map(([k, v, c]) => <div key={k}><dt>{k}</dt><dd className={c}>{v ? fmt(v) : "–"}</dd></div>)}<div><dt>Gamma total</dt><dd>{signe(E ? E.total : g.total)} $</dd></div><div><dt>Vanna totale</dt><dd>{g.vanna == null ? "–" : `${signe(g.vanna)} $`}</dd></div>{g.attendu && <div className="of-2"><dt>Mouvement attendu ({jj(g.attendu.exp)})</dt><dd>{fmt(g.attendu.bas)} à {fmt(g.attendu.haut)}</dd></div>}</dl>
      <div className="of-sous">{(["barres", "tableau", "echeances"] as const).map((k) => <button key={k} data-on={vue === k} onClick={() => setVue(k)}>{k === "barres" ? "Graphique" : k === "tableau" ? "Tableau" : "Échéances"}</button>)}{vue !== "echeances" && <select className="of-choix of-fin" aria-label="Échéance" value={ech} onChange={(e) => setEch(e.target.value)}><option value="toutes">Toutes les échéances</option>{g.lignesCourt.length > 0 && <option value="courtes">Aujourd&apos;hui et demain</option>}{g.echeances.filter((e) => e.lignes.length).map((e) => <option key={e.exp} value={e.exp}>{jj(e.exp)} ({Math.max(0, Math.ceil(e.jours))} j)</option>)}</select>}</div>
      {vue === "barres" && <><div className="of-sous">{(Object.keys(MES) as (keyof typeof MES)[]).map((k) => <button key={k} data-on={mes === k} title={MES[k][1]} onClick={() => setMes(k)}>{MES[k][0]}</button>)}</div>
        <p className="of-note">{MES[mes][1]}.</p><div className="of-mono of-gex">{!q.length && <p>Aucun prix d&apos;exercice proche.</p>}{q.map((s, i) => <div key={s.p}>{i === ip && <div className="of-ici"><span>{fmt(P)}</span></div>}<div className="of-gl"><span>{fmt(s.p)}</span><i>{s.b > 0 && <b className="p" style={{ width: `${(s.b / mx) * 50}%` }} />}{s.a > 0 && <b className="n" style={{ width: `${(s.a / mx) * 50}%` }} />}</i></div></div>)}</div></>}
      {vue === "tableau" && <div className="of-large"><table className="of-t"><thead><tr><th>Prix</th><th>Gamma</th><th>Vanna</th><th>Charm</th><th>Calls</th><th>Puts</th><th>Vol. calls</th><th>Vol. puts</th><th title="Volatilité implicite">Vol. impl.</th></tr></thead><tbody>{[...l].reverse().map((s, i, t) => <tr key={s.p} data-ici={s.p <= P && (i === 0 || t[i - 1].p > P)}><td className="of-mono">{fmt(s.p)}</td><td className={`of-mono ${s.net >= 0 ? "of-gp" : "of-gn"}`}>{signe(s.net)}</td><td className="of-mono">{signe(s.vanna)}</td><td className="of-mono">{signe(s.charm)}</td><td className="of-mono">{court(s.oiC)}</td><td className="of-mono">{court(s.oiP)}</td><td className="of-mono">{court(s.volC)}</td><td className="of-mono">{court(s.volP)}</td><td className="of-mono">{s.iv ? `${Math.round(s.iv * 100)} %` : "–"}</td></tr>)}</tbody></table></div>}
      {vue === "echeances" && (g.echeances.length ? <div className="of-large"><table className="of-t"><thead><tr><th>Échéance</th><th>Poids</th><th>Gamma</th><th>Mur calls</th><th>Mur puts</th><th>Attendu</th><th>Contrats</th></tr></thead><tbody>{g.echeances.map((e) => <tr key={e.exp}><td>{e.lignes.length ? <button className="of-lien" onClick={() => { setEch(e.exp); setVue("barres") }}>{jj(e.exp)}</button> : jj(e.exp)}<em>{Math.max(0, Math.ceil(e.jours))} j</em></td><td className="of-mono">{Math.round(e.part * 100)} %</td><td className={`of-mono ${e.total >= 0 ? "of-gp" : "of-gn"}`}>{signe(e.total)}</td><td className="of-mono">{e.murHaut ? fmt(e.murHaut) : "–"}</td><td className="of-mono">{e.murBas ? fmt(e.murBas) : "–"}</td><td className="of-mono">{e.mouvement ? `±${(e.mouvement * 100).toFixed(1).replace(".", ",")} %` : "–"}</td><td className="of-mono">{court(e.oi)}</td></tr>)}</tbody></table></div> : <p className="of-vide">Détail par échéance pas encore disponible.</p>)}
      <p className="of-note">{g.etiquette}, données différées du {new Date(g.asOf).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}. Le sens (calls achetés, puts vendus par les teneurs de marché) est une hypothèse courante, pas une donnée publiée.</p>
    </div>
  )
}

// ─── Rayon X ─────────────────────────────────────────────────────────────────
export function RayonXPanneau({ m, d, choisi, fmt, choisit }: { m: Moteur; d: Decoupage; choisi: number | null; fmt: Fmt; choisit: (t: number | null) => void }) {
  const T = d.T; useTic(m, 600); const [ong, setOng] = useState<"bougie" | "acteurs">("bougie")
  const l = m.vue(d.style === "heikin" ? { ...d, style: "temps" } : d), ib = choisi != null ? l.findIndex((x) => x.t === choisi) : -1, b = l[ib >= 0 ? ib : l.length - 1], r = b && ong === "bougie" ? rayonX(m, b, d.style === "temps" || d.style === "heikin" ? b.t + T * 1000 : l[(ib >= 0 ? ib : l.length - 1) + 1]?.t ?? Infinity) : null
  const ac = ong === "acteurs" ? [...m.acteurs.values()].sort((a, c) => total(c) - total(a)).slice(0, 18) : [], barre = (a: number, v: number) => <span className="of-ab"><i style={{ width: `${a + v ? (a / (a + v)) * 100 : 50}%` }} /></span>
  return (
    <div className="of-col">
      <div className="of-sous"><button data-on={ong === "bougie"} onClick={() => setOng("bougie")}>La bougie</button><button data-on={ong === "acteurs"} onClick={() => setOng("acteurs")}>Les acteurs</button>{ong === "bougie" && b && <span className="of-fin">{choisi != null ? <button onClick={() => choisit(null)}>{heure(b.t, T < 60)} ×</button> : `${heure(b.t, T < 60)} en cours`}</span>}</div>
      <div className="of-reste of-defile">
        {ong === "bougie" && !r && <p className="of-vide">Pas de détail pour cette bougie : l&apos;app n&apos;était pas ouverte. Clique une bougie plus récente.</p>}
        {r && <><ul className="of-verdict">{r.verdict.map((x) => <li key={x}>{x}</li>)}</ul>
          <dl className="of-dl"><div><dt>Achats agressifs</dt><dd className="of-a">{fmtQ(r.ach)}</dd></div><div><dt>Ventes agressives</dt><dd className="of-v">{fmtQ(r.ven)}</dd></div><div><dt>Delta</dt><dd className={cl(r.d)}>{signe(r.d)} $</dd></div><div><dt>Prix le plus traité</dt><dd>{r.poc != null ? fmt(r.poc) : "–"}</dd></div><div><dt>Acheteurs piégés</dt><dd>{fmtQ(r.piegesA)}</dd></div><div><dt>Vendeurs piégés</dt><dd>{fmtQ(r.piegesV)}</dd></div></dl>
          {r.detail && <><h4>Qui a tapé, par taille d&apos;ordre</h4>{r.tailles.map((x) => <div key={x.nom} className="of-li"><span>{x.nom}</span>{barre(x.ach, x.ven)}<span className="of-mono of-d">{court(x.ach)} / {court(x.ven)}</span></div>)}</>}
          {r.acteurs.length > 0 && <><h4>Les plus gros sur cette bougie</h4>{r.acteurs.map((a) => <div key={a.id} className="of-li"><span className="of-mono">{a.id.slice(0, 6)}…{a.id.slice(-3)}</span>{barre(a.achA + a.achP, a.venA + a.venP)}<span className="of-mono of-d">{a.achA + a.venA > a.achP + a.venP ? "agressif" : "passif"}</span></div>)}</>}</>}
        {ong === "acteurs" && (ac.length ? <><p className="of-note">Hyperliquid publie l&apos;adresse de chaque participant. Voici les plus actifs depuis l&apos;ouverture de l&apos;app.</p><table className="of-t"><thead><tr><th>Adresse</th><th>Net</th><th>Style</th><th>Position</th><th>Liquidation</th></tr></thead><tbody>{ac.map((a) => { const net = a.achA + a.achP - a.venA - a.venP, ag = (a.achA + a.venA) / total(a); return <tr key={a.id}><td className="of-mono">{a.id.slice(0, 6)}…{a.id.slice(-3)}</td><td className={`of-mono ${cl(net)}`}>{signe(net)}</td><td>{ag > 0.7 ? "tape" : ag < 0.3 ? "attend" : "mixte"}</td><td className={`of-mono ${a.pos ? cl(a.pos.taille) : ""}`}>{a.pos === undefined ? "…" : a.pos ? signe(a.pos.taille > 0 ? a.pos.valeur : -a.pos.valeur) : "aucune"}</td><td className="of-mono">{a.pos?.liq ? fmt(a.pos.liq) : "–"}</td></tr> })}</tbody></table></> : <p className="of-vide">Les acteurs apparaissent avec les premières transactions Hyperliquid de ce marché.</p>)}
      </div>
    </div>
  )
}

/** Garde la ligne du prix au milieu de la liste, sauf quand la souris est dessus. */
function useCentre() {
  const ref = useRef<HTMLDivElement>(null), dessus = useRef(false)
  useEffect(() => { const e = ref.current, l = e?.querySelector<HTMLElement>("[data-ici='true']"); if (e && l && !dessus.current) e.scrollTop += l.getBoundingClientRect().top - e.getBoundingClientRect().top - e.clientHeight / 2 + l.offsetHeight / 2 })
  return { ref, onPointerEnter: () => { dessus.current = true }, onPointerLeave: () => { dessus.current = false } }
}
// ─── Calls et puts, niveaux proches, voyants ────────────────────────────────
export function CallsPanneau({ m, g, err, fmt, relance }: { m: Moteur; g: Gamma | null; err: string | null; fmt: Fmt; relance: () => void }) {
  useTic(m, 1500); const P = m.prix, centre = useCentre()
  if (!m.m.options) return <p className="of-vide">Pas d&apos;options suivies sur ce marché.</p>
  if (!g || P == null) return <div className="of-vide">{err ? <><p>Le relevé des options n&apos;arrive pas. Le reste de l&apos;écran marche sans lui.</p><p className="of-faible">{err}</p><button className="of-btn" onClick={relance}>Réessayer</button></> : "Lecture des options…"}</div>
  const R = P * 0.03, { l, quoi } = paquets(g, P - R, P + R, (2 * R) / 16), mx = Math.max(1, ...l.flatMap((s) => [s.calls, s.puts])), hc = Math.max(0, ...l.map((s) => s.calls)), hp = Math.max(0, ...l.map((s) => s.puts)), pres = l.reduce((a, s) => (Math.abs(s.p - P) < Math.abs(a - P) ? s.p : a), Infinity)
  return (
    <div className="of-col of-defile" {...centre}>
      <div className="of-cp of-mono"><div className="of-cpt"><span className="of-gn">Puts</span><span>{quoi}</span><span className="of-ca">Calls</span></div>
        {l.length ? [...l].reverse().map((s) => <div key={s.p} data-ici={s.p === pres} title={`${court(s.puts)} puts, ${court(s.calls)} calls`}><i><b style={{ width: `${(s.puts / mx) * 100}%` }} data-max={s.puts === hp} /></i><span>{fmt(s.p)}</span><i><b style={{ width: `${(s.calls / mx) * 100}%` }} data-max={s.calls === hc} /></i></div>) : <p className="of-vide">Aucun contrat proche du prix.</p>}</div>
      <p className="of-note">{g.etiquette}, données différées du {new Date(g.asOf).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.</p>
    </div>
  )
}

/** Tout ce qui compte autour du prix, du plus haut au plus bas : zones, CRT, liquidité, murs d'options, volume du CME. */
export function NiveauxPanneau({ m, e, g, cme, fmt }: { m: Moteur; e: Etude | null; g: Gamma | null; cme: VolumeCme | null; fmt: Fmt }) {
  useTic(m, 1000); const P = m.prix, centre = useCentre(); if (P == null) return <p className="of-vide">En attente du premier prix…</p>
  type N = { tag: string; nom: string; p: number; dans?: boolean }
  const l: N[] = cibles(m, g, cme).map((c) => ({ tag: c.genre === "gamma" ? "Opt." : c.genre === "volume" ? "CME" : "Liq.", nom: c.nom, p: c.p }))
  for (const z of e?.zonesHT ?? []) l.push({ tag: z.tf, nom: `FVG ${z.s > 0 ? "achat" : "vente"}`, p: P > z.haut ? z.haut : P < z.bas ? z.bas : P, dans: P <= z.haut && P >= z.bas })
  for (const c of e?.crt ?? []) l.push({ tag: "CRT", nom: "Haut du range H4", p: c.ref.h }, { tag: "CRT", nom: "Bas du range H4", p: c.ref.l })
  // Plusieurs raisons au même prix : une seule ligne
  const u: N[] = [], tol = m.unite() * 0.5; for (const x of l) { const k = x.dans ? undefined : u.find((y) => !y.dans && Math.abs(y.p - x.p) <= tol && (y.p > P) === (x.p > P)); if (!k) u.push({ ...x }); else if (!k.nom.includes(x.nom)) { k.nom += `, ${/^(FVG|POC|CRT)/.test(x.nom) ? x.nom : x.nom.charAt(0).toLowerCase() + x.nom.slice(1)}`; if (["M", "W", "D", "H4"].includes(x.tag)) k.tag = x.tag } }
  const dans = u.filter((x) => x.dans), haut = u.filter((x) => !x.dans && x.p > P).sort((a, b) => a.p - b.p).slice(0, 9).reverse(), bas = u.filter((x) => !x.dans && x.p <= P).sort((a, b) => b.p - a.p).slice(0, 9)
  const L = (x: N, i: number) => <div key={`${x.tag}${x.nom}${x.p}${i}`}><em>{x.tag}</em><span title={x.nom}>{x.nom}</span><b className="of-mono">{fmt(x.p)}</b><b className={`of-mono ${x.p > P ? "of-a" : "of-v"}`}>{x.p > P ? "+" : "−"}{Math.abs(x.p - P).toFixed(m.m.dec).replace(".", ",")}</b></div>
  return <div className="of-col of-defile" {...centre}><div className="of-niv">{haut.map(L)}<div className="of-nivp" data-ici="true"><em>Prix</em><span>{dans.length ? `dans ${dans.map((x) => `${x.nom} ${x.tag}`).join(", ")}` : "entre deux niveaux"}</span><b className="of-mono">{fmt(P)}</b><b /></div>{bas.map(L)}</div></div>
}

/** Les trois voyants de la lecture guidée, sans le détail. */
export function VoyantsPanneau({ m, g, cme, fmt }: { m: Moteur; g: Gamma | null; cme: VolumeCme | null; fmt: Fmt }) {
  useTic(m, 1000); if (muet(m)) return <Absent />
  const l = lit(m, g, cme, m.maintenant(), fmt); if (!l) return <p className="of-vide">En attente du premier prix…</p>
  return <div className="of-col of-defile"><div className="of-voy">{l.etapes.slice(1, 4).map((x) => <span key={x.nom} data-ok={x.ok} title={x.faits.map((f) => f.txt).join("\n")}>{x.nom}</span>)}</div><p className="of-voyp">{l.phrase}</p></div>
}

// ─── Lecture guidée ──────────────────────────────────────────────────────────
const ETAT = { attendre: "Attendre", surveiller: "Surveiller", reaction: "Réaction", confirmation: "Confirmé par le flux" } as const
export function LecturePanneau({ m, g, cme, fmt }: { m: Moteur; g: Gamma | null; cme: VolumeCme | null; fmt: Fmt }) {
  useTic(m, 1000); if (muet(m)) return <Absent />
  const l = lit(m, g, cme, m.maintenant(), fmt); if (!l) return <p className="of-vide">En attente du premier prix…</p>
  const P = m.prix ?? 0
  return (
    <div className="of-col of-defile">
      <div className="of-etat" data-e={l.etat} data-c={l.cote}><b>{ETAT[l.etat]}</b><span>{l.phrase}</span></div>
      <ol className="of-etapes">{l.etapes.map((e) => <li key={e.nom} data-ok={e.ok}><h4>{e.nom}</h4><p className="of-note">{e.quoi}</p><ul>{e.faits.map((f) => <li key={f.txt} className={cl(f.c)}><span>{f.txt}</span></li>)}</ul></li>)}</ol>
      {l.invalidation && <p className="of-inval">{l.invalidation.txt}</p>}
      <h4 className="of-h">Où le prix peut aller chercher des ordres</h4>
      <div className="of-cibles of-mono">{[...l.dessus].reverse().map((c) => <div key={c.nom + c.p} data-g={c.genre}><span>{c.nom}</span><span>{fmt(c.p)}</span><span>+{((c.p / P - 1) * 100).toFixed(2).replace(".", ",")} %</span></div>)}<div className="of-ici2"><span>Prix</span><span>{fmt(P)}</span><span /></div>{l.dessous.map((c) => <div key={c.nom + c.p} data-g={c.genre}><span>{c.nom}</span><span>{fmt(c.p)}</span><span>{((c.p / P - 1) * 100).toFixed(2).replace(".", ",").replace("-", "−")} %</span></div>)}</div>
      <p className="of-note">Une aide pour lire, pas un signal : cette méthode n&apos;a pas été backtestée. L&apos;onglet Preuves mesure ce que chaque signal donne vraiment.</p>
    </div>
  )
}

// ─── Signaux et preuves ──────────────────────────────────────────────────────
export function SignauxPanneau({ m, tous, fmtDe, va }: { m: Moteur; tous: Signal[]; fmtDe: (id: string) => Fmt; va: (s: Signal) => void }) {
  useTic(m, 900); const [ong, setOng] = useState<"direct" | "preuves">("direct"), [ici, setIci] = useState(true), [h, setH] = useState<"r5" | "r15" | "r30">("r15")
  const l = (ici ? tous.filter((s) => s.m === m.m.id) : tous), p = ong === "preuves" ? preuves(l.filter((s) => !s.faible), h).filter((x) => x.n > 0).sort((a, b) => b.n - a.n) : []
  return (
    <div className="of-col">
      <div className="of-sous"><button data-on={ong === "direct"} onClick={() => setOng("direct")}>En direct</button><button data-on={ong === "preuves"} onClick={() => setOng("preuves")}>Preuves</button><button data-on={!ici} onClick={() => setIci(!ici)} className="of-fin">Tous les marchés</button></div>
      <div className="of-reste of-defile">
        {ong === "direct" ? (l.length ? [...l].reverse().slice(0, 60).map((s) => <button key={s.id} className="of-sig" data-faible={s.faible} title={s.faible ? "Marché fermé ou trop calme : ce signal ne compte pas" : undefined} onClick={() => va(s)}><time className="of-mono">{heure(s.t)}</time><span><b className={cl(s.cote)}>{SIGNAUX[s.type].nom}{!ici && ` · ${s.m}`}</b><em>{s.txt}{s.faible && " (marché trop calme ou fermé)"}</em></span><span className="of-mono">{fmtDe(s.m)(s.p)}</span></button>) : <p className="of-vide">Rien pour l&apos;instant. Les seuils s&apos;adaptent au marché : compte une à deux minutes après l&apos;ouverture.</p>)
          : <><div className="of-sous"><span>Résultat après</span>{([["r5", "5 min"], ["r15", "15 min"], ["r30", "30 min"]] as const).map(([k, n]) => <button key={k} data-on={h === k} onClick={() => setH(k)}>{n}</button>)}</div>
            {p.length ? <table className="of-t"><thead><tr><th>Signal</th><th>Cas</th><th title="Part des cas où le prix est allé dans le sens du signal">Justes</th><th>Moyenne</th></tr></thead><tbody>{p.map((x) => <tr key={x.type} title={SIGNAUX[x.type].quoi}><td>{SIGNAUX[x.type].nom}<em data-avis={x.avis}>{x.avis === "court" ? `encore ${30 - x.n} cas` : x.avis === "utile" ? "utile" : x.avis === "inverse" ? "à l'envers" : "pas mieux que le hasard"}</em></td><td className="of-mono">{x.n}</td><td className="of-mono">{Math.round((x.ok / x.n) * 100)} %</td><td className={`of-mono ${cl(x.moy)}`}>{x.moy >= 0 ? "+" : "−"}{Math.abs(x.moy).toFixed(1).replace(".", ",")}</td></tr>)}</tbody></table> : <p className="of-vide">Chaque signal est noté, puis son résultat mesuré 5, 15 et 30 minutes plus tard. Laisse l&apos;app ouverte pendant tes séances.</p>}
            <p className="of-note">Moyenne en « amplitudes d&apos;une minute » : +2,0 veut dire que le prix est allé deux fois l&apos;amplitude normale d&apos;une minute dans le sens du signal. Frais et spread non compris.</p></>}
      </div>
    </div>
  )
}

// ─── Sources ─────────────────────────────────────────────────────────────────
const ET = { attente: "connexion…", direct: "en direct", muet: "silencieux", erreur: "coupé", absent: "absent" } as const
export function SourcesPanneau({ m, tous, cme, change }: { m: Moteur; tous: Moteur[]; cme: string; change: () => void }) {
  useTic(m, 1000)
  return (
    <div className="of-col of-defile">
      <table className="of-t"><thead><tr><th>Place</th><th>Contrat</th><th>État</th><th>Volume 24 h</th><th>Compter</th></tr></thead><tbody>{[...m.sources.values()].map((s) => <tr key={s.cle} title={s.msg}><td>{s.place}{m.ref === s && <span className="of-ref">référence</span>}</td><td className="of-mono">{s.nom}</td><td data-etat={s.etat}>{ET[s.etat]}{s.msg && s.etat !== "direct" ? <em>{s.msg}</em> : null}</td><td className="of-mono">{s.vol24 ? fmtQ(s.vol24) : "–"}</td><td>{s.nom !== "–" && s.etat !== "absent" && <input type="checkbox" checked={s.actif} aria-label={`Compter ${s.place} ${s.nom}`} onChange={(e) => { s.actif = e.target.checked; m.version++; change() }} />}</td></tr>)}</tbody></table>
      <p className="of-note">Les prix des autres places sont alignés sur la référence. Le volume est réel, mais c&apos;est celui de ces places, pas celui du CME. Volume du CME : {cme}.</p>
      <h4 className="of-h">Tous les marchés</h4>
      <div className="of-cibles of-mono">{tous.map((x) => <div key={x.m.id}><span>{x.m.nom}</span><span>{[...x.sources.values()].filter((s) => s.etat === "direct").length} place(s)</span><span>{fmtQ([...x.sources.values()].filter((s) => s.etat === "direct" && s.actif).reduce((a, s) => a + s.vol24, 0))}</span></div>)}</div>
    </div>
  )
}

// ─── Guide ───────────────────────────────────────────────────────────────────
export function Guide() {
  return (
    <div className="of-col of-defile of-guide">
      <h4>La méthode, en quatre temps</h4>
      <ol><li><b>Contexte.</b> Regarde le gamma et la zone de valeur. Gamma positif, au milieu de la valeur : il ne se passe rien, attends un bord.</li><li><b>Lieu.</b> Attends que le prix arrive sur un niveau : haut ou bas de la veille, hauts égaux, mur de gamma, POC du CME.</li><li><b>Réaction.</b> Sur ce niveau, cherche une prise de liquidité, une absorption ou un iceberg. Sans réaction, le niveau ne vaut rien.</li><li><b>Confirmation.</b> Le delta passe du bon côté, des déséquilibres s&apos;empilent. Tu passes alors ton ordre toi-même, sur ta plateforme.</li></ol>
      <h4>Les signaux</h4>
      <dl>{Object.values(SIGNAUX).map((s) => <div key={s.nom}><dt>{s.nom} <small>{s.mesure ? "mesuré" : "déduit"}</small></dt><dd>{s.quoi}</dd></div>)}</dl>
      <p><b>Mesuré</b> : lu tel quel dans les transactions ou le carnet. <b>Déduit</b> : une interprétation, qui peut être fausse. Personne ne publie les ordres cachés ni les stops.</p>
      <p><b>En gris</b> : le CME était fermé ou il y avait trop peu d&apos;échanges. Ces signaux ne comptent ni dans la lecture, ni dans les setups, ni dans les preuves. La note « Données » en haut dit où on en est : passe la souris dessus.</p>
      <h4>Lire un footprint</h4>
      <p>Chaque ligne d&apos;une bougie montre les ventes agressives à gauche et les achats agressifs à droite, en dollars. En gras et en couleur : un côté est au moins trois fois plus fort que l&apos;autre en diagonale. Le cadre clair est le prix le plus traité.</p>
      <h4>Caler sur ton courtier</h4>
      <p>Les prix d&apos;ici peuvent être décalés de ceux de The5ers. Clique « Caler », tape le prix que tu vois chez eux, et tous les niveaux suivent. À refaire si l&apos;écart bouge.</p>
      <h4>Souris</h4>
      <p>Molette : zoom. Maj + molette, ou glisser l&apos;axe des prix : zoom vertical. Glisser : se déplacer. Double-clic : revenir. Clic sur une bougie : rayon X. Clic droit : poser une alerte, une ligne, un VWAP ancré ou les prix de ton plan.</p>
      <h4>D&apos;où viennent les données</h4>
      <p>Le footprint, le carnet et la heatmap viennent de places crypto qui cotent ces marchés en continu. Le carnet et le footprint du CME sont payants, même pour un particulier. Les volumes d&apos;ici sont donc réels, mais plus petits que ceux du marché principal.</p>
    </div>
  )
}
