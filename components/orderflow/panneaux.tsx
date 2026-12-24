"use client"
import { useRef, useState } from "react"
import { court, grossit, idx, zoneDeValeur, volumes, type Cellule } from "@/lib/orderflow/calculs"
import { regime, type Gamma } from "@/lib/orderflow/gamma"
import { lit, preuves, rayonX, type VolumeCme } from "@/lib/orderflow/lecture"
import { fmtQ, SIGNAUX, total, type Moteur, type Signal } from "@/lib/orderflow/moteur"
import { C, heure, mono, Toile, useTic } from "./outils"

export type Fmt = (p: number) => string
const Absent = () => <p className="of-vide">Aucun flux gratuit en direct sur ce marché pour l&apos;instant. Le graphique montre les bougies du CME, différées d&apos;une dizaine de minutes : pas de carnet ni de lecture possible. Détail dans le panneau Sources.</p>
const muet = (m: Moteur) => !m.ref && m.sources.size > 0 && ![...m.sources.values()].some((s) => s.etat === "attente" || s.etat === "direct")
const signe = (v: number) => `${v > 0 ? "+" : ""}${court(v)}`
const cl = (c: number) => (c > 0 ? "of-a" : c < 0 ? "of-v" : "")

// ─── Carnet d'ordres ─────────────────────────────────────────────────────────
export function CarnetOrdres({ m, fmt, gamma, cme }: { m: Moteur; fmt: Fmt; gamma: Gamma | null; cme: VolumeCme | null }) {
  const [gr, setGr] = useState(1), centre = useRef<number | null>(null), libre = useRef(0), prof = useRef<{ t: number; c: Map<number, Cellule>; m: Moteur | null }>({ t: 0, c: new Map(), m: null })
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
    g.textBaseline = "middle"; g.fillStyle = C.doux; g.font = mono(9.5); g.textAlign = "center"; g.fillText("Achat en attente", xa + wq / 2, R / 2); g.fillText("Prix", xp + wp / 2, R / 2); g.fillText("Vente en attente", xv + wq / 2, R / 2); if (large) { g.fillStyle = C.vente; g.fillText("Vendu", we / 2, R / 2); g.fillStyle = C.achat; g.fillText("Acheté", xe + we / 2, R / 2); g.fillStyle = C.doux; g.fillText("Séance", xj + wv / 2, R / 2) }
    for (let k = 0; k < n; k++) {
      const i = haut - k, y = (k + 1) * R, c = f.get(i), r = rec.get(i), j = jour.get(i), ici = i === i0; if (k % 2) { g.fillStyle = "rgba(255,255,255,.014)"; g.fillRect(0, y, W, R) }
      if (c?.[0]) { const w = (c[0] / mq) * (wq - 2); g.fillStyle = c[0] >= mur ? "rgba(47,212,138,.55)" : "rgba(47,212,138,.20)"; g.fillRect(xp - w, y + 1, w, R - 2); g.fillStyle = C.texte; g.font = mono(11, c[0] >= mur ? 700 : 500); g.textAlign = "right"; g.fillText(court(c[0]), xp - 6, y + R / 2 + 0.5) }
      if (c?.[1]) { const w = (c[1] / mq) * (wq - 2); g.fillStyle = c[1] >= mur ? "rgba(255,95,107,.55)" : "rgba(255,95,107,.20)"; g.fillRect(xv, y + 1, w, R - 2); g.fillStyle = C.texte; g.font = mono(11, c[1] >= mur ? 700 : 500); g.textAlign = "left"; g.fillText(court(c[1]), xv + 6, y + R / 2 + 0.5) }
      if (large && r) { g.font = mono(10.5); if (r[0]) { g.fillStyle = `rgba(255,95,107,${0.12 + (r[0] / mr) * 0.4})`; g.fillRect(0, y + 1, we - 2, R - 2); g.fillStyle = "#ffb3b9"; g.textAlign = "right"; g.fillText(court(r[0]), we - 6, y + R / 2 + 0.5) } if (r[1]) { g.fillStyle = `rgba(47,212,138,${0.12 + (r[1] / mr) * 0.4})`; g.fillRect(xe + 2, y + 1, we - 2, R - 2); g.fillStyle = "#a8f5d0"; g.textAlign = "left"; g.fillText(court(r[1]), xe + 6, y + R / 2 + 0.5) } }
      if (large && j) { const a = (j[0] / mj) * (wv - 6), b = (j[1] / mj) * (wv - 6), va = z && i >= z.bas && i <= z.haut; g.globalAlpha = va ? 0.75 : 0.35; g.fillStyle = C.vente; g.fillRect(xj + 4, y + 3, a, R - 6); g.fillStyle = C.achat; g.fillRect(xj + 4 + a, y + 3, b, R - 6); g.globalAlpha = 1; if (i === z?.poc) { g.strokeStyle = C.blanc; g.strokeRect(xj + 4.5, y + 2.5, a + b, R - 5) } }
      const e = rep.get(i); g.fillStyle = ici ? C.blanc : "#0f1216"; g.fillRect(xp + 1, y, wp - 2, R); if (e) { g.fillStyle = e[1]; g.fillRect(xp + 1, y, 3, R) }
      g.font = mono(11.5, ici ? 700 : 500); g.textAlign = "center"; g.fillStyle = ici ? "#07080a" : e ? e[1] : C.doux; g.fillText(fmt(i * pas), xp + wp / 2 + 1, y + R / 2 + 0.5)
      if (e && large) { g.font = mono(9.5); g.textAlign = "left"; const w = g.measureText(e[0]).width; g.fillStyle = "rgba(7,8,9,.8)"; g.fillRect(xe - w - 10, y + 2, w + 8, R - 4); g.fillStyle = e[1]; g.fillText(e[0], xe - w - 6, y + R / 2 + 0.5) }
    }
    g.textBaseline = "alphabetic"
  }
  const now = Date.now(), p = m.pression(now, 10); useTic(m, 500); if (muet(m)) return <Absent />
  return (
    <div className="of-col">
      <div className="of-sous"><span title="Lignes regroupées">Regrouper</span>{[1, 2, 5, 10].map((x) => <button key={x} data-on={gr === x} onClick={() => { setGr(x); centre.current = null }}>×{x}</button>)}<button onClick={() => { centre.current = null; libre.current = 0 }}>Centrer</button>{p != null && <span className={`of-fin ${cl(Math.abs(p) < 0.15 ? 0 : p)}`} title="Part des ordres en attente à l'achat, sur les 10 premiers prix">{Math.round(50 + p * 50)} % à l&apos;achat</span>}</div>
      <div className="of-reste" onWheel={(e) => { centre.current = (centre.current ?? 0) - Math.sign(e.deltaY) * 2; libre.current = Date.now() + 8000 }}><Toile dessine={dessine} ips={10} label={`Carnet d'ordres ${m.m.nom}`} /></div>
    </div>
  )
}

// ─── Ruban des transactions ──────────────────────────────────────────────────
export function Ruban({ m, fmt }: { m: Moteur; fmt: Fmt }) {
  useTic(m, 250); const [mini, setMini] = useState(0), seuil = [0, 10_000, 50_000, 250_000][mini]
  // Les morceaux d'un même ordre (même côté, même place, même instant) n'en font qu'un
  const l: { t: number; p: number; q: number; s: number; v: string }[] = []; for (const x of m.ruban) { const k = l[l.length - 1]; if (k && k.s === x.s && k.v === x.v && Math.abs(k.t - x.t) < 40) k.q += x.q; else l.push({ ...x }); if (l.length > 420) break }
  const v = l.filter((x) => x.q >= seuil).slice(0, 90), mx = Math.max(1, ...v.map((x) => x.q)), w = m.fenetre(Date.now(), 60_000), r = w.a + w.v
  return (
    <div className="of-col">
      <div className="of-sous"><span>Taille mini</span>{["Tout", "10k", "50k", "250k"].map((x, i) => <button key={x} data-on={mini === i} onClick={() => setMini(i)}>{x}</button>)}<span className="of-fin" title="Volume des 60 dernières secondes">{fmtQ(r)}/min</span></div>
      <div className="of-jauge" title="Achats et ventes agressifs des 60 dernières secondes"><i style={{ width: `${r ? (w.a / r) * 100 : 50}%` }} /></div>
      <div className="of-reste of-defile of-mono"><table className="of-ruban"><tbody>{v.map((x, i) => <tr key={`${x.t}-${x.p}-${i}`} style={{ background: `linear-gradient(90deg, ${x.s > 0 ? "rgba(47,212,138,.26)" : "rgba(255,95,107,.26)"} ${(x.q / mx) * 100}%, transparent 0)` }}><td className="of-faible">{heure(x.t, true)}</td><td className={cl(x.s)}>{fmt(x.p)}</td><td className="of-d">{court(x.q)}</td><td className="of-faible of-d" title={x.v}>{x.v.slice(0, 2)}</td></tr>)}</tbody></table>{!v.length && <p className="of-vide">Aucune transaction de cette taille pour l&apos;instant.</p>}</div>
    </div>
  )
}

// ─── Gamma ───────────────────────────────────────────────────────────────────
export function PanneauGamma({ m, g, err, fmt, relance }: { m: Moteur; g: Gamma | null; err: string | null; fmt: Fmt; relance: () => void }) {
  useTic(m, 1500); const [crt, setCrt] = useState(false)
  if (!m.m.options) return <p className="of-vide">Pas d&apos;options suivies sur ce marché.</p>
  if (!g) return <div className="of-vide">{err ? <><p>Gamma indisponible : {err}</p><button className="of-btn" onClick={relance}>Réessayer</button></> : "Lecture des options…"}</div>
  const P = m.prix ?? 0, r = regime(g, P), src = crt && g.lignesCourt.length ? g.lignesCourt : g.lignes, l = src.filter((s) => Math.abs(s.p / P - 1) < 0.045), n = 26, pas = l.length > n ? Math.ceil(l.length / n) : 1, q: { p: number; net: number }[] = []
  for (let i = 0; i < l.length; i += pas) { const s = l.slice(i, i + pas); q.push({ p: s.reduce((a, b) => a + b.p, 0) / s.length, net: s.reduce((a, b) => a + b.net, 0) }) } q.reverse()
  const mx = Math.max(1, ...q.map((s) => Math.abs(s.net))), ip = q.findIndex((s) => s.p < P)
  return (
    <div className="of-col">
      <div className="of-bloc"><b className={r === "freine" ? "of-gp" : "of-gn"}>{r === "freine" ? "Gamma positif : le marché est freiné" : "Gamma négatif : le marché s'emballe plus vite"}</b><p>{r === "freine" ? "Les teneurs de marché vendent les hausses et achètent les baisses. Les bords tiennent mieux." : "Les teneurs de marché suivent le mouvement. Les cassures vont plus loin."}</p></div>
      <dl className="of-dl"><div><dt>Mur de calls</dt><dd className="of-gp">{g.murHaut ? fmt(g.murHaut) : "–"}</dd></div><div><dt>Bascule</dt><dd>{g.bascule ? fmt(g.bascule) : "–"}</dd></div><div><dt>Mur de puts</dt><dd className="of-gn">{g.murBas ? fmt(g.murBas) : "–"}</dd></div><div><dt>Max pain</dt><dd>{g.douleur ? fmt(g.douleur) : "–"}</dd></div>{g.attendu && <div className="of-2"><dt>Mouvement attendu ({g.attendu.exp.slice(8)}/{g.attendu.exp.slice(5, 7)})</dt><dd>{fmt(g.attendu.bas)} à {fmt(g.attendu.haut)}</dd></div>}</dl>
      <div className="of-sous"><button data-on={!crt} onClick={() => setCrt(false)}>Toutes échéances</button><button data-on={crt} disabled={!g.lignesCourt.length} onClick={() => setCrt(true)}>Aujourd&apos;hui et demain</button><span className="of-fin">{signe(crt ? g.court ?? 0 : g.total)} $ / 1 %</span></div>
      <div className="of-reste of-defile of-mono of-gex">{q.map((s, i) => <div key={s.p}>{i === ip && <div className="of-ici"><span>{fmt(P)}</span></div>}<div className="of-gl"><span>{fmt(s.p)}</span><i><b className={s.net >= 0 ? "p" : "n"} style={{ width: `${(Math.abs(s.net) / mx) * 50}%` }} /></i></div></div>)}</div>
      <p className="of-note">{g.etiquette}, données différées du {new Date(g.asOf).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}. Le sens (calls achetés, puts vendus par les teneurs de marché) est une hypothèse courante, pas une donnée publiée.</p>
    </div>
  )
}

// ─── Rayon X ─────────────────────────────────────────────────────────────────
export function RayonXPanneau({ m, T, choisi, fmt, choisit }: { m: Moteur; T: number; choisi: number | null; fmt: Fmt; choisit: (t: number | null) => void }) {
  useTic(m, 600); const [ong, setOng] = useState<"bougie" | "acteurs">("bougie")
  const l = m.bougies(T), b = (choisi != null ? l.find((x) => x.t === choisi) : null) ?? l[l.length - 1], r = b && ong === "bougie" ? rayonX(m, b, b.t + T * 1000) : null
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

// ─── Lecture guidée ──────────────────────────────────────────────────────────
const ETAT = { attendre: "Attendre", surveiller: "Surveiller", reaction: "Réaction", confirmation: "Confirmé par le flux" } as const
export function LecturePanneau({ m, g, cme, fmt }: { m: Moteur; g: Gamma | null; cme: VolumeCme | null; fmt: Fmt }) {
  useTic(m, 1000); if (muet(m)) return <Absent />
  const l = lit(m, g, cme, Date.now(), fmt); if (!l) return <p className="of-vide">En attente du premier prix…</p>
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
  const l = (ici ? tous.filter((s) => s.m === m.m.id) : tous), p = ong === "preuves" ? preuves(l, h).filter((x) => x.n > 0).sort((a, b) => b.n - a.n) : []
  return (
    <div className="of-col">
      <div className="of-sous"><button data-on={ong === "direct"} onClick={() => setOng("direct")}>En direct</button><button data-on={ong === "preuves"} onClick={() => setOng("preuves")}>Preuves</button><button data-on={!ici} onClick={() => setIci(!ici)} className="of-fin">Tous les marchés</button></div>
      <div className="of-reste of-defile">
        {ong === "direct" ? (l.length ? [...l].reverse().slice(0, 60).map((s) => <button key={s.id} className="of-sig" onClick={() => va(s)}><time className="of-mono">{heure(s.t)}</time><span><b className={cl(s.cote)}>{SIGNAUX[s.type].nom}{!ici && ` · ${s.m}`}</b><em>{s.txt}</em></span><span className="of-mono">{fmtDe(s.m)(s.p)}</span></button>) : <p className="of-vide">Rien pour l&apos;instant. Les seuils s&apos;adaptent au marché : compte une à deux minutes après l&apos;ouverture.</p>)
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
      <dl>{Object.values(SIGNAUX).map((s) => <div key={s.nom}><dt>{s.nom}</dt><dd>{s.quoi}</dd></div>)}</dl>
      <h4>Lire un footprint</h4>
      <p>Chaque ligne d&apos;une bougie montre les ventes agressives à gauche et les achats agressifs à droite, en dollars. En gras et en couleur : un côté est au moins trois fois plus fort que l&apos;autre en diagonale. Le cadre clair est le prix le plus traité.</p>
      <h4>Caler sur ton courtier</h4>
      <p>Les prix d&apos;ici peuvent être décalés de ceux de The5ers. Clique « Caler », tape le prix que tu vois chez eux, et tous les niveaux suivent. À refaire si l&apos;écart bouge.</p>
      <h4>Souris</h4>
      <p>Molette : zoom. Maj + molette, ou glisser l&apos;axe des prix : zoom vertical. Glisser : se déplacer. Double-clic : revenir. Clic sur une bougie : rayon X.</p>
    </div>
  )
}
