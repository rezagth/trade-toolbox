"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { fmt } from "@/components/terminal/ui"
import type { LabPrefill } from "@/components/terminal/panels-lab"
import { paramsLabel, ROBOT_MARKETS, type Params } from "@/lib/terminal/lab/strategies"
import { bornes, epreuves, essai, grille, joue, MARCHES_ATELIER, regleDe, REGLES, type Essai } from "@/lib/quant/atelier"
import { parMois, resume, type TradeR } from "@/lib/quant/calc"
import { Attente, Bloc, Carte, Chiffre, Cumul, ecris, Histo, jourFr, lis, pc, R, TableMois, ton, useGarde, useJours, Voyant } from "./kit"

type Valeurs = Record<string, (number | string | boolean)[]>
const GROUPES: [string, string[]][] = [["Robot (14)", ROBOT_MARKETS], ["Indices", MARCHES_ATELIER.filter((m) => m.famille === "Indices").map((m) => m.id)], ["Métaux et énergie", MARCHES_ATELIER.filter((m) => m.famille === "Métaux et énergie").map((m) => m.id)], ["Forex", MARCHES_ATELIER.filter((m) => m.famille === "Forex").map((m) => m.id)]]
const nom = (id: string) => MARCHES_ATELIER.find((m) => m.id === id)?.nom ?? id
const MAXI = 80
const texte = (p: Params, id: string) => { const r = REGLES.find((x) => x.id === id)!; const l = r.params.map((d) => { const v = p[d.key]; return d.type === "choice" ? d.options.find((o) => o.value === v)?.label ?? String(v) : d.type === "bool" ? `${d.label.toLowerCase()} ${v ? "oui" : "non"}` : `${d.label.replace(/ \(.*/, "")} ${fmt(Number(v), Number(v) % 1 ? 2 : 0)}` }); return l.join(", ") || paramsLabel(id, p) }

/** Champ « 2, 3, 4 » ou « 2-5 » : liste de valeurs bornée par la définition du réglage. */
function lireValeurs(t: string, d: { min: number; max: number; step: number; type: string }) {
  const out = new Set<number>(); for (const m of t.replace(/(\d),(\d)/g, "$1.$2").split(/[;\s]+|,/).filter(Boolean)) { const b = m.match(/^([\d.]+)-([\d.]+)$/), va = (x: number) => { if (Number.isFinite(x) && x >= d.min && x <= d.max) out.add(d.type === "int" ? Math.round(x) : +x.toFixed(4)) }; if (b) for (let x = +b[1], i = 0; x <= +b[2] + 1e-9 && i < 40; x += d.step, i++) va(x); else va(+m) }
  return [...out].sort((a, b) => a - b).slice(0, 14)
}

export function Atelier({ simuler, labo }: { simuler: (nom: string, t: TradeR[]) => void; labo: (p: LabPrefill) => void }) {
  const [id, setId] = useGarde("atelier-regle", "rsi2"), [ms, setMs] = useGarde<string[]>("atelier-marches", ["XAUUSD", "NSXUSD", "SPXUSD"]), [frais, setFrais] = useGarde("atelier-frais", 1), [ch, setCh] = useGarde<Record<string, Valeurs>>("atelier-choix", {})
  const [sel, setSel] = useState<string | null>(null), [vue, setVue] = useState<"courbe" | "mois" | "marches" | "trades">("courbe"), [ouvert, setOuvert] = useState(0)
  const r = REGLES.find((x) => x.id === id) ?? REGLES[0], choix = useMemo(() => Object.fromEntries(r.params.map((p) => [p.key, ch[r.id]?.[p.key]?.length ? ch[r.id][p.key] : (p.defaults as (number | string | boolean)[])])), [r, ch])
  const combos = useMemo(() => grille(r.params, choix), [r, choix]), trop = combos.length > MAXI
  const { D, pret, erreurs } = useJours(ms.map((m) => MARCHES_ATELIER.find((x) => x.id === m)?.sym ?? m))
  const ent = useDeferredValue(useMemo(() => ({ combos: combos.slice(0, MAXI), ms, D, frais, id: r.id }), [combos, ms, D, frais, r.id]))
  const calc = useMemo(() => {
    const J = Object.fromEntries(ent.ms.map((m) => [m, ent.D[MARCHES_ATELIER.find((x) => x.id === m)!.sym]]).filter(([, d]) => (d as unknown[] | undefined)?.length)) as Record<string, import("@/lib/terminal/bot-calc").Day[]>
    const ids = ent.ms.filter((m) => J[m]?.length > 400); if (!ids.length) return null
    const b = bornes(J, ids), l = ent.combos.map((p) => essai(p, texte(p, ent.id), ids.flatMap((m) => joue(J[m], regleDe(ent.id, p)!, MARCHES_ATELIER.find((x) => x.id === m)!, ent.frais)).sort((a, c) => a.sortie.localeCompare(c.sortie)), b))
    return { l, b, J, ids, id: ent.id, frais: ent.frais }
  }, [ent])
  const best = useMemo(() => { if (!calc) return 0; let k = 0; calc.l.forEach((e, i) => { if ((e.conception.n >= 20 ? e.conception.sharpe ?? -9 : -9) > (calc.l[k].conception.n >= 20 ? calc.l[k].conception.sharpe ?? -9 : -9)) k = i }); return k }, [calc])
  // Essais déjà faits sur cette règle et ces marchés : le hasard a eu autant d'occasions de plus
  const cleE = `essais:${r.id}`, passe = useMemo(() => { if (!calc || calc.id !== r.id) return 0; const vu = new Set(lis<string[]>(cleE, [])); const n = vu.size; calc.l.forEach((e) => vu.add(`${e.label}|${calc.ids.join()}`)); if (vu.size !== n) ecris(cleE, [...vu].slice(-3000)); return Math.max(0, vu.size - calc.l.length) }, [calc, r.id, cleE])
  const i = calc ? Math.max(0, sel ? calc.l.findIndex((e) => e.label === sel) : best) : 0, e = calc?.l[i]
  const dbl = useMemo(() => (calc && e ? calc.ids.flatMap((m) => joue(calc.J[m], regleDe(calc.id, e.p)!, MARCHES_ATELIER.find((x) => x.id === m)!, calc.frais * 2)) : null), [calc, e])
  const ep = useMemo(() => (calc && e ? epreuves(calc.l, i, calc.b, dbl, passe) : null), [calc, e, i, dbl, passe])
  const cleR = e && calc ? `reserve:${r.id}:${e.label}:${calc.ids.join()}` : "", res = useMemo(() => { void ouvert; return cleR ? lis<string | null>(cleR, null) : null }, [cleR, ouvert]), nbRes = useMemo(() => { void ouvert; return lis<number>(`reserves:${r.id}`, 0) }, [r.id, ouvert])
  const num = r.params.filter((p) => choix[p.key].length > 1), [A, B] = num, reste = num.slice(2)
  const v = (x: string | number | boolean) => (typeof x === "number" ? fmt(x, x % 1 ? 2 : 0) : typeof x === "boolean" ? (x ? "oui" : "non") : (r.params.flatMap((p) => (p.type === "choice" ? p.options : [])).find((o) => o.value === x)?.label ?? x))
  const poser = (k: string, w: (number | string | boolean)[]) => { setCh({ ...ch, [r.id]: { ...choix, [k]: w } }); setSel(null) }
  const visibles = e && calc ? (res ? e.trades : e.trades.filter((t) => t.sortie < calc.b.coupe)) : [], Rz = calc && e && res ? resume(e.trades.filter((t) => t.sortie >= calc.b.coupe), calc.b.coupe, calc.b.a) : null
  const verdict = !ep ? "" : !res ? (ep.note === ep.sur && ep.sur >= 6 ? "Solide : ce réglage mérite le labo" : ep.note >= ep.sur - 2 ? "Fragile : il manque des preuves" : "À jeter : ressemble à de la chance") : (Rz?.n ?? 0) < 20 ? "Trop peu de trades dans la réserve pour conclure" : (Rz?.esp ?? -1) <= 0 ? "La réserve dément : à jeter" : ep.note === ep.sur ? "La réserve confirme : ce réglage mérite le labo" : `La réserve est positive, mais ${ep.sur - ep.note} épreuve(s) manquent encore`
  return (
    <div className="q-page">
      <div className="q-gr">
        <Bloc c="c4" titre="Ce que tu testes" aide="Le calcul se fait ici, à chaque changement, avec le code exact du robot.">
          <label className="q-champ">Règle<select value={r.id} onChange={(x) => { setId(x.target.value); setSel(null) }}>{[...new Set(REGLES.map((x) => x.famille))].map((f) => <optgroup key={f} label={f}>{REGLES.filter((x) => x.famille === f).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</optgroup>)}</select></label>
          <p className="q-txt">{r.aide}</p>
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            {r.params.map((p) => p.type === "int" || p.type === "float" ? <ChampValeurs key={`${r.id}${p.key}`} nom={p.label} v={choix[p.key] as number[]} on={(t) => { const l = lireValeurs(t, p); if (l.length) poser(p.key, l) }} aide={`de ${fmt(p.min, p.min % 1 ? 2 : 0)} à ${fmt(p.max, 0)}`} />
              : <div key={p.key} className="q-champ">{p.label}<div className="q-puces">{(p.type === "choice" ? p.options : [{ value: true, label: "oui" }, { value: false, label: "non" }]).map((o) => { const on = choix[p.key].includes(o.value); return <button key={String(o.value)} className="q-puce" data-on={on ? "1" : "0"} aria-pressed={on} onClick={() => { const w = on ? choix[p.key].filter((x) => x !== o.value) : [...choix[p.key], o.value]; if (w.length) poser(p.key, w) }}>{o.label}</button> })}</div></div>)}
            <label className="q-champ">Frais<select value={frais} onChange={(x) => setFrais(+x.target.value)}><option value={1}>ceux du robot (écart et financement de nuit)</option><option value={1.5}>une fois et demie</option><option value={2}>doublés</option><option value={0}>aucun (pour voir l&apos;effet des frais)</option></select></label>
            <div className="q-champ">Marchés
              <div className="q-puces">{GROUPES.map(([g, l]) => <button key={g} className="q-puce" onClick={() => { setMs(l); setSel(null) }}>{g}</button>)}</div>
              <div className="q-puces">{MARCHES_ATELIER.map((m) => { const on = ms.includes(m.id); return <button key={m.id} className="q-puce" data-on={on ? "1" : "0"} aria-pressed={on} onClick={() => { const w = on ? ms.filter((x) => x !== m.id) : [...ms, m.id]; if (w.length) { setMs(w); setSel(null) } }}>{m.nom}</button> })}</div>
            </div>
          </div>
          <p className="q-txt">{combos.length} réglage(s) sur {ms.length} marché(s){trop ? ` : seuls les ${MAXI} premiers sont calculés` : ""}. {passe > 0 && `Déjà ${passe} autres essais sur cette règle : ils comptent dans le jugement.`}</p>
          {erreurs.length > 0 && <p className="q-txt t-down">{erreurs.join(" · ")}</p>}
        </Bloc>
        <div className="c8" style={{ display: "grid", gap: 14 }}>
          {!calc || !e || !ep ? <Bloc titre="Résultat">{pret ? <p className="q-txt">Pas assez d&apos;historique sur ces marchés.</p> : <Attente t="Dix ans de séances par marché…" />}</Bloc> : <>
            <Bloc titre={<span className="q-verdict">{verdict}</span>} droite={<><button className="t-btn" onClick={() => simuler(`Atelier : ${r.nom}, ${e.label}`, visibles)}>Simuler sur un compte</button>{r.id !== "trend" && <button className="t-btn primary" onClick={() => labo({ sid: r.id, markets: calc.ids.filter((m) => ROBOT_MARKETS.includes(m)), choices: choix })}>Vérifier au labo</button>}</>}
              aide={<>{e.label} · {calc.ids.map(nom).slice(0, 5).join(", ")}{calc.ids.length > 5 ? ` et ${calc.ids.length - 5} autres` : ""}. {ep.note} épreuves sur {ep.sur} passées, sur la période de conception ({jourFr(calc.b.de)} au {jourFr(calc.b.coupe)}).</>}>
              <div className="q-chif"><Chiffre nom="Par trade" v={R(e.conception.esp, 3)} cls={ton(e.conception.esp)} /><Chiffre nom="Par mois" v={R(e.conception.parMois)} cls={ton(e.conception.parMois)} /><Chiffre nom="Trades" v={e.conception.n} /><Chiffre nom="Gagnants" v={pc(e.conception.gagnants)} /><Chiffre nom="Facteur de profit" v={e.conception.fp == null ? "–" : fmt(e.conception.fp, 2)} /><Chiffre nom="Sharpe annuel" v={e.conception.sharpe == null ? "–" : fmt(e.conception.sharpe, 2)} /><Chiffre nom="Pire baisse" v={`−${fmt(e.conception.baisse, 1)} R`} sous={`${e.conception.baisseMois} mois sous l'eau`} /></div>
            </Bloc>
            <Bloc titre={res ? "Conception et réserve" : "Résultat sur la conception"} droite={<div className="q-puces">{([["courbe", "Courbe"], ["mois", "Mois"], ["marches", "Marchés"], ["trades", "Trades"]] as const).map(([k, n]) => <button key={k} className="q-puce" data-on={vue === k ? "1" : "0"} onClick={() => setVue(k)}>{n}</button>)}</div>}>
              {!visibles.length ? <p className="q-txt">Aucun trade avec ce réglage.</p> : vue === "courbe" ? <><Cumul t={visibles} zone={res ? calc.b.coupe : undefined} /><p className="q-txt">Répartition des résultats, en R par trade :</p><Histo v={visibles.map((t) => Math.max(-3, Math.min(8, t.r)))} pas={0.5} f={(x) => fmt(x, 1)} /></> : vue === "mois" ? <TableMois m={parMois(visibles, calc.b.de, res ? calc.b.a : calc.b.coupe)} /> : vue === "marches" ? <ParMarche t={visibles} de={calc.b.de} a={res ? calc.b.a : calc.b.coupe} /> : <div className="q-tab" style={{ maxHeight: 330, overflow: "auto" }}><table className="t-table"><thead><tr><th className="l">Marché</th><th>Entrée</th><th>Sortie</th><th>Résultat</th></tr></thead><tbody>{[...visibles].reverse().slice(0, 300).map((t, k) => <tr key={k}><td className="l">{nom(t.m ?? "")}</td><td>{jourFr(t.entree)}</td><td>{jourFr(t.sortie)}</td><td className={ton(t.r)}>{R(t.r)}</td></tr>)}</tbody></table></div>}
            </Bloc>
          </>}
        </div>
        {calc && e && ep && <>
          <Bloc c="c6" titre={A ? "Tous les réglages" : "Réglage unique"} aide={A ? "R par trade sur la conception. Un vrai avantage forme une zone verte ; un point vert isolé est de la chance. Clique une case pour l'étudier." : "Donne plusieurs valeurs à un réglage pour voir si ses voisins gagnent aussi."}>
            {A && B ? <Carte coin={`${A.label.replace(/ \(.*/, "")} ↓ · ${B.label.replace(/ \(.*/, "")} →`} l0="minmax(110px, 1.3fr)" lignes={choix[A.key].map((x) => String(v(x)))} colonnes={choix[B.key].map((x) => String(v(x)))} v={choix[A.key].map((a) => choix[B.key].map((b) => idx(calc.l, e, A.key, a, B.key, b, reste.map((x) => x.key))?.conception.esp ?? null))} choisi={[choix[A.key].indexOf(e.p[A.key]), choix[B.key].indexOf(e.p[B.key])]} onClic={(l, c) => { const x = idx(calc.l, e, A.key, choix[A.key][l], B.key, choix[B.key][c], reste.map((q) => q.key)); if (x) setSel(x.label) }} /> : null}
            <div className="q-tab" style={{ maxHeight: 270, overflow: "auto", marginTop: 10 }}><table className="t-table"><thead><tr><th className="l">Réglage</th><th>Trades</th><th>Par trade</th><th>Par mois</th><th>Sharpe</th><th>Pire baisse</th></tr></thead><tbody>{[...calc.l].sort((a, b) => (b.conception.sharpe ?? -9) - (a.conception.sharpe ?? -9)).map((x) => <tr key={x.label} data-click data-on={x === e ? "1" : "0"} onClick={() => setSel(x.label)}><td className="l" style={{ whiteSpace: "normal" }}>{x.label}</td><td>{x.conception.n}</td><td className={ton(x.conception.esp)}>{R(x.conception.esp)}</td><td className={ton(x.conception.parMois)}>{R(x.conception.parMois)}</td><td>{x.conception.sharpe == null ? "–" : fmt(x.conception.sharpe, 2)}</td><td>−{fmt(x.conception.baisse, 0)} R</td></tr>)}</tbody></table></div>
          </Bloc>
          <Bloc c="c6" titre={`Épreuves : ${ep.note} sur ${ep.sur}`} aide="Ce qui sépare un avantage d'un coup de chance.">
            {ep.liste.map((x) => <div key={x.nom} className="q-epr"><Voyant ok={x.ok} /><b>{x.nom}</b><span>{x.valeur}</span><small>{x.quoi}</small></div>)}
          </Bloc>
          <Bloc c="c6" titre="Marche avant" aide="À chaque étape, le réglage est choisi avec le passé seulement, puis jugé sur la période suivante. C'est le plus proche de ce que tu aurais vécu.">
            <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Période jugée</th><th className="l">Réglage choisi avant</th><th>Trades</th><th>Par trade</th><th>Total</th></tr></thead><tbody>{ep.wf.plis.map((p) => <tr key={p.de}><td className="l">{jourFr(p.de)} → {jourFr(p.a)}</td><td className="l t-muted" style={{ whiteSpace: "normal" }}>{calc.l[p.choix].label}</td><td>{p.suite.n}</td><td className={ton(p.suite.esp)}>{R(p.suite.esp)}</td><td className={ton(p.suite.total)}>{R(p.suite.total, 1)}</td></tr>)}</tbody></table></div>
            {ep.wf.efficacite != null && <p className="q-txt">Rendement gardé après le choix : <b>{pc(ep.wf.efficacite)}</b> de celui du passé. Au-dessus de 50 %, c&apos;est bon signe.</p>}
          </Bloc>
          <Bloc c="c6" titre="La réserve" aide={`Le dernier tiers de l'historique (depuis le ${jourFr(calc.b.coupe)}) n'a servi à rien jusqu'ici. Il ne vaut preuve qu'une fois : à regarder quand ton choix est fait.`}>
            {res && Rz ? <><div className="q-chif"><Chiffre nom="Par trade" v={R(Rz.esp, 3)} cls={ton(Rz.esp)} sous={`${R(e.conception.esp, 3)} en conception`} /><Chiffre nom="Trades" v={Rz.n} /><Chiffre nom="Total" v={R(Rz.total, 1)} cls={ton(Rz.total)} /><Chiffre nom="Pire baisse" v={`−${fmt(Rz.baisse, 1)} R`} /></div><p className="q-txt">Ouverte le {jourFr(res)}. {nbRes > 1 && <b>{nbRes} réserves ouvertes sur cette règle : chaque ouverture affaiblit la preuve.</b>}</p></>
              : <><button className="t-btn primary" onClick={() => { ecris(cleR, new Date().toISOString()); ecris(`reserves:${r.id}`, nbRes + 1); setSel(e.label); setOuvert((x) => x + 1) }}>Ouvrir la réserve pour ce réglage</button>{nbRes > 0 && <p className="q-txt">Déjà {nbRes} ouverture(s) sur cette règle.</p>}</>}
          </Bloc>
        </>}
      </div>
      <p className="q-txt">Prix journaliers de Yahoo, avec les frais du robot. La clôture n&apos;est pas exactement celle de 17 h à New York : l&apos;atelier sert à explorer, le labo (données minute, clôture exacte) sert à décider. Aucun de ces résultats ne garantit la suite.</p>
    </div>
  )
}
const idx = (l: Essai[], e: Essai, ka: string, a: unknown, kb: string, b: unknown, reste: string[]) => l.find((x) => x.p[ka] === a && x.p[kb] === b && reste.every((k) => x.p[k] === e.p[k]))

function ChampValeurs({ nom, v, on, aide }: { nom: string; v: number[]; on: (t: string) => void; aide: string }) {
  const s = v.map((x) => String(x).replace(".", ",")).join(" ; "), [t, setT] = useState<string | null>(null)
  return <label className="q-champ">{nom} <input value={t ?? s} inputMode="decimal" onChange={(e) => setT(e.target.value)} onBlur={() => { if (t != null) on(t); setT(null) }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur() }} title={`Plusieurs valeurs séparées par « ; », ou un intervalle comme 2-5 (${aide})`} /></label>
}
function ParMarche({ t, de, a }: { t: TradeR[]; de: string; a: string }) {
  const l = [...new Set(t.map((x) => x.m!))].map((m) => ({ m, q: resume(t.filter((x) => x.m === m), de, a) })).sort((x, y) => y.q.total - x.q.total)
  return <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th>Trades</th><th>Gagnants</th><th>Par trade</th><th>Total</th><th>Pire baisse</th></tr></thead><tbody>{l.map((x) => <tr key={x.m}><td className="l">{nom(x.m)}</td><td>{x.q.n}</td><td>{pc(x.q.gagnants)}</td><td className={ton(x.q.esp)}>{R(x.q.esp)}</td><td className={ton(x.q.total)}>{R(x.q.total, 1)}</td><td>−{fmt(x.q.baisse, 1)} R</td></tr>)}</tbody></table></div>
}
