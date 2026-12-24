"use client"

/** Décisions : ce que valent tes choix, tes refus et le contexte, avec la même mesure pour tous. */
import { Trash2 } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { actionDecision, BoutonTrade, useDecisions } from "@/components/decision/trade"
import { contextes, gestion, lis, MINIMUM, passeOutre, ratio, tri, type Decision, type Frein, type Reglages } from "@/lib/decision/calc"
import { Card, dateFr, Empty, Kpi, num, rr, Seg, tone } from "./ui"

type Rep = { decisions: Decision[]; reglages: Reglages; frein: Frein }
const LIB = { gagnant: "Cible touchée", perdant: "Stop touché", expire: "Ni l'un ni l'autre" } as const

export function DecisionsView() {
  const [d, setD] = useState<Rep | null>(null), [err, setErr] = useState<string | null>(null), [f, setF] = useState<"tous" | "pris" | "refuse">("tous")
  const lire = useCallback(() => fetch("/api/decision", { cache: "no-store" }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setD(j); setErr(null) }).catch((e: Error) => setErr(e.message)), [])
  useEffect(() => { void lire() }, [lire]); useDecisions(() => void lire())
  const A = useMemo(() => d && { tri: tri(d.decisions), g: gestion(d.decisions), c: contextes(d.decisions), o: passeOutre(d.decisions) }, [d])
  if (err && !d) return <Empty>Impossible de charger les décisions : {err}.</Empty>
  if (!d || !A) return <div className="j-muted">Calcul des résultats…</div>
  const T = A.tri, manque = Math.max(0, MINIMUM - T.pris.n) + Math.max(0, MINIMUM - T.refuse.n), l = d.decisions.filter((x) => f === "tous" || x.choix === f), bien = A.c.cases.filter((x) => x.m > (A.c.base ?? 0)).slice(0, 6), mal = A.c.cases.filter((x) => x.m < (A.c.base ?? 0)).slice(-6).reverse()
  const verdict = !d.decisions.length ? "" : !T.assez ? `Trop tôt pour conclure : il faut ${MINIMUM} trades pris et ${MINIMUM} refusés, encore ${manque}.` : T.proba! >= 0.9 ? "Ton tri t'aide : ce que tu prends vaut mieux que ce que tu refuses." : T.proba! <= 0.1 ? "Ton tri te coûte : ce que tu refuses vaut mieux que ce que tu prends." : "Ton tri ne fait pas de différence visible pour l'instant."
  if (!d.decisions.length) return <><BlocFrein r={d.reglages} f={d.frein} fait={lire} /><Empty>Aucune décision notée. À chaque occasion que tu vois, clique sur « Trade » (ou Alt+T) dans le terminal, l&apos;order flow ou ici, puis choisis « Je le prends » ou « Je le refuse ». Le résultat des deux se calcule tout seul.<div style={{ marginTop: 14 }}><BoutonTrade className="j-btn pri" raccourci={false}>Noter la première</BoutonTrade></div></Empty></>
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <Card title="Ton tri vaut-il quelque chose ?" sub="Chaque trade, pris ou refusé, est suivi jusqu'à son stop ou sa cible, sans tenir compte de ta sortie réelle.">
        <p style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 600, lineHeight: 1.4 }}>{verdict}</p>
        <div className="j-row">
          {([["Pris", T.pris], ["Refusés", T.refuse]] as const).map(([n, x]) => <div key={n} style={{ flex: "1 1 170px" }}><div className="j-lb">{n}</div><div className={`j-big ${tone(x.m)}`}>{rr(x.m)}</div><div className="j-sub">par trade, sur {x.n} terminé{x.n > 1 ? "s" : ""}</div>{x.n < MINIMUM && <div className="j-bar" style={{ marginTop: 8 }} title={`${x.n} sur ${MINIMUM}`}><span style={{ width: `${(x.n / MINIMUM) * 100}%`, background: "var(--blue)" }} /></div>}</div>)}
          <div style={{ flex: "1 1 170px" }}><div className="j-lb">Chance que ton tri aide</div><div className="j-big">{T.proba == null ? "—" : `${Math.round(T.proba * 100)} %`}</div><div className="j-sub">50 % : il ne change rien</div></div>
        </div>
      </Card>
      <div className="j-kpis">
        <Kpi label="Ta gestion" value={rr(A.g.ecart)} cls={tone(A.g.ecart)} sub={A.g.n ? `par trade, face au même trade laissé tranquille (${A.g.n})` : "se remplit avec tes vraies sorties"} />
        <Kpi label="Malgré le frein" value={A.o.n ? rr(A.o.total, 1) : "—"} cls={tone(A.o.total)} sub={A.o.n ? `${A.o.n} trade${A.o.n > 1 ? "s" : ""} pris après le stop, ${rr(A.o.m)} en moyenne` : "aucun trade pris après le stop"} />
        <Kpi label="Toutes tes occasions" value={rr(A.c.base)} cls={tone(A.c.base)} sub={`${A.c.n} terminées sur ${d.decisions.length} notées`} />
      </div>
      <BlocFrein r={d.reglages} f={d.frein} fait={lire} />
      <div className="j-row">
        {([["Ce qui marche le mieux", bien], ["Ce qui marche le moins", mal]] as const).map(([n, x]) => <Card key={n} title={n} sub="R moyen de toutes tes occasions dans ce cas, prises ou non.">
          {!x.length ? <div className="j-muted">Il faut au moins 5 trades terminés dans un même cas.</div> : <div className="j-scroll"><table className="j-t"><thead><tr><th>Contexte</th><th>Trades</th><th>R moyen</th><th title="Ramené vers ta moyenne générale tant qu'il y a peu de trades">R prudent</th></tr></thead><tbody>{x.map((c) => <tr key={c.dim + c.val}><td><b>{c.val}</b><div className="j-dim" style={{ fontSize: 12 }}>{c.dim}{c.net ? " · écart net" : c.n < 20 ? " · à confirmer" : ""}</div></td><td className="mo">{c.n}</td><td className={`mo ${tone(c.m)}`}>{rr(c.m)}</td><td className={`mo ${tone(c.prudent)}`}>{rr(c.prudent)}</td></tr>)}</tbody></table></div>}
        </Card>)}
      </div>
      <p className="j-note" style={{ margin: 0 }}>Avec autant de cas comparés, un ou deux sortent toujours du lot par hasard. Ne change ta méthode que sur un écart net, avec au moins 20 trades, et vérifie-le sur les suivants.</p>
      <Card title="Toutes tes décisions" right={<Seg label="Filtre" value={f} options={[["tous", "Toutes"], ["pris", "Prises"], ["refuse", "Refusées"]]} onChange={setF} />}>
        <div className="j-scroll"><table className="j-t"><thead><tr><th>Quand</th><th>Trade</th><th>Choix</th><th>Contexte</th><th>Mesure</th><th>Ton résultat</th><th /></tr></thead><tbody>{l.slice(0, 200).map((x) => { const L = lis(x.ctx, x), p = L.filter((q) => q.ton > 0).length, c = L.filter((q) => q.ton < 0).length; return <tr key={x.id}>
          <td className="mo">{dateFr(new Date(x.at), true)}</td><td><b>{x.sym}</b> <span className={x.sens === "long" ? "j-up" : "j-down"}>{x.sens === "long" ? "achat" : "vente"}</span><div className="j-dim mo" style={{ fontSize: 12 }}>vise {num(ratio(x), 1)} R</div></td>
          <td>{x.choix === "pris" ? <span className="j-pill" style={{ background: "#e8eaee", color: "#0a0b0d" }}>pris</span> : <span className="j-pill" style={{ background: "rgba(255,255,255,.1)", color: "var(--muted)" }}>refusé</span>}{x.outre && <div className="j-down" style={{ fontSize: 12, marginTop: 3 }}>malgré le frein</div>}{x.raison && <div className="j-dim" style={{ fontSize: 12, marginTop: 3 }}>{x.raison}</div>}</td>
          <td title={L.map((q) => `${q.nom} : ${q.val}`).join("\n")}><span className="j-up">{p} pour</span> · <span className="j-down">{c} contre</span><div className="j-dim" style={{ fontSize: 12 }}>{x.ctx.session}</div></td>
          <td>{x.issue ? <><b className={`mo ${tone(x.issue.r)}`}>{rr(x.issue.r)}</b><div className="j-dim" style={{ fontSize: 12 }}>{LIB[x.issue.statut]}</div></> : <span className="j-dim">en cours</span>}</td>
          <td>{x.choix === "refuse" ? <span className="j-dim">—</span> : x.reel ? <><b className={`mo ${tone(x.reel.r)}`}>{rr(x.reel.r)}</b><div className="j-dim" style={{ fontSize: 12 }}>{x.reel.source === "journal" ? "du journal" : "saisi"}</div></> : <span className="j-dim">à noter</span>}</td>
          <td><button aria-label="Supprimer cette décision" title="Supprimer" className="j-dim" onClick={() => { if (confirm("Supprimer cette décision ? Supprimer celles qui t'ont coûté fausse le résultat.")) void actionDecision({ action: "supprimer", id: x.id }).then(lire, (e: Error) => setErr(e.message)) }}><Trash2 size={15} /></button></td></tr> })}</tbody></table></div>
        {l.length > 200 && <p className="j-note">Les 200 plus récentes sur {l.length}. Les calculs les prennent toutes.</p>}
      </Card>
      {err && <span className="j-err">{err}</span>}
    </div>
  )
}

/** Réglages du frein et état du jour. */
function BlocFrein({ r, f, fait }: { r: Reglages; f: Frein; fait: () => void }) {
  const met = (p: Partial<Reglages>) => void actionDecision({ action: "reglages", reglages: { ...r, ...p } }).then(fait, () => {})
  const n = (v: number, k: "pertes" | "maxJour", max: number) => <input type="number" min={1} max={max} defaultValue={v} key={`${k}${v}`} style={{ width: 66 }} onBlur={(e) => { const x = Math.round(+e.target.value); if (x >= 1 && x <= max && x !== v) met({ [k]: x }) }} />
  return <Card title="Frein du jour" right={<label className="j-flex" style={{ gap: 8, fontSize: 13 }}><input type="checkbox" checked={r.actif} onChange={(e) => met({ actif: e.target.checked })} />actif</label>}>
    <div className="j-between" style={{ alignItems: "center" }}><span className={f.arret ? "j-down" : ""} style={{ fontWeight: 600 }}>{f.motif ?? (r.actif ? `Tu peux trader : ${f.pris} trade${f.pris > 1 ? "s" : ""} aujourd'hui, ${f.suite} perte${f.suite > 1 ? "s" : ""} d'affilée.` : "Le frein est coupé.")}</span>
      <span className="j-flex j-muted" style={{ fontSize: 13 }}>Stop après {n(r.pertes, "pertes", 10)} pertes d&apos;affilée ou {n(r.maxJour, "maxJour", 50)} trades par jour</span></div>
  </Card>
}
