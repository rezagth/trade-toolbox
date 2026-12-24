"use client"

/** « Et si ? » : rejoue les trades du journal ou des backtests avec d'autres règles, et dit si l'écart peut venir du hasard. */
import { useEffect, useMemo, useRef, useState } from "react"
import { actionDecision } from "@/components/decision/trade"
import type { Frein, Reglages } from "@/lib/decision/calc"
import { cherche, DIMS, effet, MIN_TRADES, phrases, prepare, RAISON, valeurs, type Dim, type Effet, type Regles, type Source, type Trouvaille } from "@/lib/journal/etsi"
import type { ViewProps } from "./journal-app"
import { Card, dateFr, Empty, Kpi, LineChart, num, pct, rr, Seg, tone, usd, useJ } from "./ui"

const CLE = "jr-etsi", VERDICT = { net: "Écart net", piste: "À confirmer", hasard: "Peut-être le hasard" } as const, TEINTE = { net: "var(--up)", piste: "var(--warn)", hasard: "var(--muted)" } as const
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, mins = (s: string) => { const [a, b] = s.split(":").map(Number); return Number.isFinite(a) && Number.isFinite(b) ? a * 60 + b : null }
const lit = (): Regles => { try { const x = JSON.parse(localStorage.getItem(CLE) ?? "{}"); return x && typeof x === "object" ? x : {} } catch { return {} } }

type Num = "pertes" | "maxJour" | "perteJour" | "gainJour" | "pause"
const NUMS: { k: Num; avant: string; apres: string; def: number; min: number; max: number; pas: number }[] = [
  { k: "pertes", avant: "Stop après", apres: "pertes d'affilée", def: 2, min: 1, max: 10, pas: 1 },
  { k: "maxJour", avant: "Maximum", apres: "trades par jour", def: 3, min: 1, max: 50, pas: 1 },
  { k: "perteJour", avant: "Stop du jour à −", apres: "R", def: 2, min: 0.5, max: 20, pas: 0.5 },
  { k: "gainJour", avant: "Stop du jour à +", apres: "R", def: 3, min: 0.5, max: 20, pas: 0.5 },
  { k: "pause", avant: "Pause de", apres: "min après une perte", def: 60, min: 5, max: 1440, pas: 5 },
]
const OUI: { k: "unSeul" | "moitie" | "coupe"; nom: string; titre?: string }[] = [
  { k: "unSeul", nom: "Un seul trade à la fois" }, { k: "moitie", nom: "Risque divisé par 2 après 2 pertes d'affilée", titre: "Jusqu'au prochain gain" },
  { k: "coupe", nom: "Perte plafonnée à 1 R", titre: "Comme si ton stop n'avait jamais été dépassé ni déplacé" },
]

function phrase(e: Effet, plusieurs: boolean, backtests: boolean): string {
  const [regle, aide, touche, rapporte, enleve] = plusieurs ? ["Ces règles", "t'auraient aidé", "ne touchent", "ne t'auraient rien rapporté", "elles enlèvent"] : ["Cette règle", "t'aurait aidé", "ne touche", "ne t'aurait rien rapporté", "elle enlève"]
  const creux = e.apres.creux < e.avant.creux - 0.05
  if (e.plafond >= 0.05 && e.hasard != null && (e.verdict === "net" || e.verdict === "piste" || e.verdict === "hasard")) return `Le plafond de perte t'aurait rapporté ${rr(e.plafond, 1)}. Pour le reste, ${e.verdict === "net" ? "le hasard explique mal l'écart" : e.verdict === "piste" ? "ce n'est pas encore sûr" : "le hasard fait souvent aussi bien"}.`
  switch (e.verdict) {
    case "vide": return "Choisis une règle ci-dessous pour voir ce qu'elle aurait changé."
    case "peu": return e.f.length < MIN_TRADES ? `Trop peu de trades pour conclure : ${e.f.length} sur ${MIN_TRADES} au minimum.${backtests ? "" : " Essaie aussi avec tes backtests."}` : `${regle} ${touche} presque aucun trade : impossible de conclure.`
    case "coute": return creux ? `${regle} ${rapporte}, mais ton pire creux aurait été plus petit.` : `${regle} ${rapporte} : ${enleve} au moins autant de bons trades que de mauvais.`
    case "net": return `${regle} ${aide}, et le hasard explique mal l'écart.`
    case "piste": return e.hasard == null ? "Tes pertes au-delà de 1 R t'ont coûté cher : c'est de la discipline, pas de la chance." : `${regle} ${aide}, mais ce n'est pas encore sûr.`
    default: return `${regle} ${aide}, mais le hasard fait souvent aussi bien.`
  }
}

export function EtSiView({ rows }: ViewProps) {
  const { data } = useJ()
  const [src, setSrc] = useState<"trades" | "backtests">("trades"), [run, setRun] = useState("__all"), [R, setR] = useState<Regles>({}), [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { setR(lit()) }, [])
  const met = (x: Regles) => { setR(x); setMsg(null); try { localStorage.setItem(CLE, JSON.stringify(x)) } catch { /* stockage indisponible */ } }
  const change = (p: Partial<Regles>) => met(JSON.parse(JSON.stringify({ ...R, ...p })))
  const source = useMemo<Source[]>(() => src === "trades"
    ? rows.map((x) => ({ id: x.t.id, symbol: x.t.symbol, side: x.t.side, openTime: x.t.openTime, closeTime: x.t.closeTime, net: x.net, r: x.r, compte: x.t.accountId, setup: x.t.setup, biais: x.t.htfBias, of: x.t.orderFlow, note: x.t.grade, emotion: x.t.emotionBefore }))
    : data.backtests.filter((b) => run === "__all" || b.id === run).flatMap((b) => b.trades.map((t, i) => ({ id: `${b.id}-${i}`, symbol: t.symbol, side: t.side, openTime: t.openTime, closeTime: t.closeTime, net: t.profit, r: t.r, compte: b.id, setup: b.setup }))), [src, run, rows, data.backtests])
  const P = useMemo(() => prepare(source), [source]), V = useMemo(() => valeurs(P), [P]), e = useMemo(() => effet(P, R), [P, R]), actives = phrases(R)
  const bascule = (d: Dim, v: string) => { const l = R.exclus?.[d] ?? [], n = l.includes(v) ? l.filter((x) => x !== v) : [...l, v], x = { ...R.exclus, [d]: n }; if (!n.length) delete x[d]; change({ exclus: Object.keys(x).length ? x : undefined }) }
  const frein = async (vers: boolean) => {
    try {
      const j = (await (await fetch("/api/decision?etat=1", { cache: "no-store" })).json()) as { reglages?: Reglages; frein?: Frein; error?: string }; if (!j.reglages) throw new Error(j.error ?? "réponse vide")
      if (!vers) { change({ pertes: j.reglages.pertes, maxJour: j.reglages.maxJour }); return }
      const r = { pertes: R.pertes ?? j.reglages.pertes, maxJour: R.maxJour ?? j.reglages.maxJour, actif: true }; await actionDecision({ action: "reglages", reglages: r }); setMsg(`Ton frein est réglé : ${r.pertes} perte${r.pertes > 1 ? "s" : ""} d'affilée, ${r.maxJour} trade${r.maxJour > 1 ? "s" : ""} par jour.`)
    } catch (x) { setMsg(`Frein indisponible : ${(x as Error).message}.`) }
  }
  const evites = useMemo(() => P.l.map((x, i) => ({ x, r: e.raison[i] })).filter((y) => y.r).reverse(), [P, e]), vide = e.verdict === "vide", dollars = src === "trades"

  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-flex">
        <Seg label="Trades à rejouer" value={src} options={[["trades", "Mes trades"], ["backtests", "Mes backtests"]]} onChange={setSrc} />
        {src === "backtests" && data.backtests.length > 1 && <select aria-label="Backtest" value={run} onChange={(x) => setRun(x.target.value)} style={{ width: "auto", maxWidth: 340 }}><option value="__all">Tous les backtests</option>{data.backtests.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
        <span className="j-note">{P.l.length} trade{P.l.length > 1 ? "s" : ""}{src === "backtests" ? " · le compte et la période choisis plus haut ne s'appliquent pas ici" : ""}</span>
      </div>
      {!P.l.length ? <Empty>{src === "trades" ? "Aucun trade fermé sur cette période. Élargis la période, importe tes trades, ou essaie avec tes backtests." : "Aucun backtest importé. Ajoute-en un dans « Backtests »."}</Empty> : <>
        <Card title={vide ? "Ce que tu as fait" : "Ce que ça aurait changé"} sub={actives.length ? actives.join(" · ") : undefined}>
          <p style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 600, lineHeight: 1.4 }} aria-live="polite">{phrase(e, actives.length > 1, src === "backtests")}</p>
          <div className="j-row" style={{ marginBottom: 14 }}>
            {([["Résultat", e.avant.total, e.apres.total, 1], ["Pire creux", -e.avant.creux, -e.apres.creux, 1], ["Pire journée", e.avant.pireJour, e.apres.pireJour, 1], ["Par trade", e.avant.moyenne, e.apres.moyenne, 2]] as const).map(([n, a, b, d]) => <div key={n} style={{ flex: "1 1 150px" }}><div className="j-lb">{n}</div><div className={`j-big ${tone(b)}`} style={{ fontSize: 24 }}>{rr(b, d)}</div><div className="j-sub mo">{vide ? (n === "Résultat" ? `${pct(e.avant.reussite)} de réussite` : " ") : `au lieu de ${rr(a, d)}`}</div></div>)}
          </div>
          <LineChart label="Résultat cumulé en R" series={vide ? [{ values: e.avant.courbe, color: "#5b9dff" }] : [{ values: e.apres.courbe, color: "#5b9dff", fill: true }, { values: e.avant.courbe, color: "#9aa0ad", dash: true }]} labels={[dateFr(P.l[P.fin[0]].s.openTime), dateFr(P.l[P.fin[P.fin.length - 1]].s.openTime)]} />
          {!vide && <div className="j-flex j-note" style={{ marginTop: 8 }}><span style={{ width: 14, height: 2, background: "#5b9dff" }} />avec la règle<span style={{ width: 14, borderTop: "2px dashed #9aa0ad", marginLeft: 10 }} />ce que tu as fait</div>}
        </Card>
        {!vide && <div className="j-kpis">
          <Kpi label="Trades évités" value={e.evites.n} sub={e.evites.n ? `ils t'ont ${e.evites.total >= 0 ? "rapporté" : "coûté"} ${num(Math.abs(e.evites.total), 1)} R au total` : e.reduits ? `${e.reduits} pris avec un risque divisé par 2` : "aucun, seules les pertes changent"} />
          <Kpi label="Part du hasard" value={e.hasard == null ? "—" : e.hasard < 0.01 ? "< 1 %" : pct(e.hasard * 100)} sub={e.hasard == null ? "cette règle ne trie pas les trades" : "des mélanges au hasard font aussi bien. Sous 5 %, c'est rare" + (e.plafond >= 0.05 ? " (sans le plafond de perte)" : "")} />
          <Kpi label="Écart en deux moitiés" value={<span style={{ fontSize: 20 }}><span className={tone(e.moities[0])}>{rr(e.moities[0], 1)}</span> <span className="j-dim">puis</span> <span className={tone(e.moities[1])}>{rr(e.moities[1], 1)}</span></span>} sub="une bonne règle aide dans les deux" />
          {dollars && <Kpi label="En argent" value={usd(e.apres.net - e.avant.net)} cls={tone(e.apres.net - e.avant.net)} sub={`${usd(e.apres.net)} au lieu de ${usd(e.avant.net)}`} />}
        </div>}
        <Card title="Tes règles" right={<div className="j-flex"><button className="j-btn sm" onClick={() => void frein(false)}>Mon frein actuel</button>{!!(R.pertes || R.maxJour) && <button className="j-btn sm" onClick={() => void frein(true)}>Mettre dans mon frein</button>}{!!actives.length && <button className="j-btn sm" onClick={() => met({})}>Tout enlever</button>}</div>}>
          <div className="j-regles">
            {NUMS.map((n) => { const on = R[n.k] != null; return <label key={n.k} data-on={on ? "1" : "0"}><input type="checkbox" checked={on} onChange={(x) => change({ [n.k]: x.target.checked ? n.def : undefined })} /><span>{n.avant}</span><input type="number" aria-label={`${n.avant} … ${n.apres}`} key={`${n.k}${R[n.k] ?? ""}`} defaultValue={R[n.k] ?? n.def} min={n.min} max={n.max} step={n.pas} onChange={(x) => { const v = +x.target.value; if (v >= n.min && v <= n.max && v !== R[n.k] && x.target.value !== "") met({ ...R, [n.k]: n.pas === 0.5 ? v : Math.round(v) }) }} /><span>{n.apres}</span></label> })}
            <label data-on={R.heures ? "1" : "0"}><input type="checkbox" checked={!!R.heures} onChange={(x) => change({ heures: x.target.checked ? { de: 480, a: 1080 } : undefined })} /><span>Entrées de</span>{(["de", "a"] as const).map((k) => <span key={k} className="j-flex" style={{ gap: 8, flexWrap: "nowrap" }}>{k === "a" && "à"}<input type="time" aria-label={k === "de" ? "Heure de début (Paris)" : "Heure de fin (Paris)"} value={hhmm(R.heures?.[k] ?? (k === "de" ? 480 : 1080))} onChange={(x) => { const m = mins(x.target.value); if (m != null) change({ heures: { de: 480, a: 1080, ...R.heures, [k]: m } }) }} /></span>)}</label>
            {OUI.map((o) => <label key={o.k} data-on={R[o.k] ? "1" : "0"} title={o.titre}><input type="checkbox" checked={!!R[o.k]} onChange={(x) => change({ [o.k]: x.target.checked || undefined })} /><span>{o.nom}</span></label>)}
          </div>
          {msg && <p className="j-note" role="status" style={{ margin: "10px 0 0" }}>{msg}</p>}
          <div className="j-lb" style={{ margin: "18px 0 10px" }}>Clique sur ce que tu veux enlever</div>
          <div className="j-col" style={{ gap: 9 }}>{V.map((d) => <div key={d.dim} className="j-dimr"><span className="j-muted">{DIMS[d.dim]}</span><div className="j-flex" style={{ gap: 6 }}>{d.vals.slice(0, 14).map((x) => { const off = R.exclus?.[d.dim]?.includes(x.v) ?? false; return <button key={x.v} className="j-ex" data-off={off ? "1" : "0"} aria-pressed={off} title={off ? "Enlevé : clique pour le remettre" : "Clique pour l'enlever"} onClick={() => bascule(d.dim, x.v)}>{x.v}<small>{x.n}</small></button> })}</div></div>)}</div>
        </Card>
        <Recherche P={P} essaie={(r) => { met(r); window.scrollTo({ top: 0, behavior: "smooth" }) }} />
        {!!evites.length && <Card title="Les trades évités" sub="Du plus récent au plus ancien"><div className="j-scroll" style={{ maxHeight: 420, overflowY: "auto" }}><table className="j-t"><thead><tr><th>Ouvert</th><th>Trade</th><th>Pourquoi</th><th className="r">Résultat</th></tr></thead><tbody>{evites.slice(0, 200).map(({ x, r }) => <tr key={x.s.id}><td className="mo">{dateFr(x.s.openTime, true)}</td><td><b>{x.s.symbol}</b> <span className={x.s.side === "long" ? "j-up" : "j-down"}>{x.s.side === "long" ? "achat" : "vente"}</span></td><td className="j-muted">{RAISON[r!]}</td><td className={`r mo ${tone(x.v)}`}>{x.estime && <span className="j-dim" title="Sans stop connu : R estimé">≈ </span>}{rr(x.v)}</td></tr>)}</tbody></table></div>{evites.length > 200 && <p className="j-note">Les 200 plus récents sur {evites.length}.</p>}</Card>}
        <p className="j-note" style={{ margin: 0 }}>
          Une règle ne regarde que ce que tu savais au moment d&apos;entrer : une perte compte seulement si le trade était déjà fermé. {P.estimes > 0 && <>{P.estimes} trade{P.estimes > 1 ? "s n'ont" : " n'a"} pas de stop : leur R est estimé avec ta perte moyenne, et le plafond à 1 R ne les touche pas. </>}{P.sansValeur > 0 && <>{P.sansValeur} sans R possible, comptés à zéro. </>}{P.doublons > 0 && <b className="j-warn">{P.doublons} trade{P.doublons > 1 ? "s semblent copiés" : " semble copié"} sur plusieurs comptes : choisis un seul compte pour ne pas les compter deux fois. </b>}Plus tu essaies de règles, plus tu en trouves une bonne par hasard. Avant d&apos;en adopter une, vérifie-la sur tes prochains trades.
        </p>
      </>}
    </div>
  )
}

function Recherche({ P, essaie }: { P: ReturnType<typeof prepare>; essaie: (r: Regles) => void }) {
  const [av, setAv] = useState<number | null>(null), [res, setRes] = useState<{ essais: number; lignes: Trouvaille[] } | null>(null), jeton = useRef(0)
  useEffect(() => { jeton.current++; setAv(null); setRes(null); return () => { jeton.current++ } }, [P])
  const lance = () => {
    const moi = ++jeton.current, g = cherche(P); setRes(null); setAv(0)
    const pas = () => { if (jeton.current !== moi) return; const fin = performance.now() + 30; let x = g.next(); while (!x.done && performance.now() < fin) x = g.next(); if (x.done) { setRes(x.value); setAv(null) } else { setAv(x.value); setTimeout(pas, 0) } }; setTimeout(pas, 0)
  }
  const net = res?.lignes.filter((x) => x.verdict === "net").length ?? 0
  return <Card title="Cherche pour moi" sub="Essaie chaque règle une par une et corrige du nombre d'essais, pour ne pas prendre un coup de chance pour une bonne règle." right={<button className="j-btn" disabled={av != null || P.l.length < MIN_TRADES} onClick={lance}>{av != null ? `Calcul… ${Math.round(av * 100)} %` : res ? "Relancer" : "Lancer la recherche"}</button>}>
    {P.l.length < MIN_TRADES ? <div className="j-muted">Il faut au moins {MIN_TRADES} trades fermés, tu en as {P.l.length}.</div> : res && <>
      <p style={{ margin: "0 0 12px", fontWeight: 600 }}>{net ? `${net} règle${net > 1 ? "s ressortent" : " ressort"} nettement sur ${res.essais} essayées.` : `Aucune règle ne ressort nettement sur ${res.essais} essayées.${res.lignes.length ? " Voici les meilleures, à prendre comme des pistes." : ""}`}</p>
      {!!res.lignes.length && <div className="j-scroll"><table className="j-t"><thead><tr><th>Règle</th><th className="r">Trades touchés</th><th className="r">Gain</th><th className="r">1re moitié</th><th className="r">2e moitié</th><th>Avis</th><th /></tr></thead><tbody>{res.lignes.slice(0, 10).map((x) => <tr key={x.nom}><td><b>{x.nom}</b></td><td className="r mo">{x.touches}</td><td className={`r mo ${tone(x.gain)}`}>{rr(x.gain, 1)}</td><td className={`r mo ${tone(x.moities[0])}`}>{rr(x.moities[0], 1)}</td><td className={`r mo ${tone(x.moities[1])}`}>{rr(x.moities[1], 1)}</td><td style={{ color: TEINTE[x.verdict] }}>{VERDICT[x.verdict]}</td><td className="r"><button className="j-btn sm" onClick={() => essaie(x.regle)}>Voir</button></td></tr>)}</tbody></table></div>}
    </>}
  </Card>
}
