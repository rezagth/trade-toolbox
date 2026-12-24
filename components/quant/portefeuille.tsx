"use client"

import { useMemo, useState } from "react"
import { fmt } from "@/components/terminal/ui"
import { MARCHES_ATELIER } from "@/lib/quant/atelier"
import { aligne, baisseMax, contributions, correlation, covariance, essaiMethodes, moments, nombreEffectif, parMois, poids, retrecie, risquesExtremes, vol, type Methode } from "@/lib/quant/calc"
import { Attente, Bloc, C, Carte, Chiffre, Courbes, jourFr, pc, R, ton, useGarde, useJours } from "./kit"
import { useRejeu } from "./robot"

const PLUS = ["BTCUSD", "US10Y", "DXY", "COPPER", "NATGAS"], TOUS = [...new Set([...MARCHES_ATELIER.map((m) => m.sym), ...PLUS])]
const METH: [Methode, string, string][] = [["egal", "Parts égales", "la même part partout"], ["inverse", "Volatilité inverse", "moins sur ce qui bouge plus"], ["parite", "Parité de risque", "chacun pèse autant dans le risque"], ["minimum", "Risque minimal", "la volatilité totale la plus basse"], ["diversifie", "Diversification maximale", "favorise ce qui bouge différemment"]]

export function PortefeuilleMarches() {
  const [l, setL] = useGarde<string[]>("ptf", ["XAUUSD", "NAS100", "US500", "EURUSD", "GBPUSD", "USOIL"]), [m, setM] = useGarde<Methode>("ptf-m", "parite"), { D, pret, erreurs } = useJours(l)
  const K = useMemo(() => {
    const ok = l.filter((s) => (D[s]?.length ?? 0) > 400); if (ok.length < 2) return null
    const { dates, X } = aligne(ok.map((s) => D[s])); if (dates.length < 400) return null
    const an = X.map((x) => x.slice(-252)), Q = retrecie(covariance(an)), P = Object.fromEntries(METH.map(([k]) => [k, poids(Q, k)])) as Record<Methode, number[]>
    // Corrélations les jours où la moyenne du panier est la plus mauvaise : c'est là que la diversification compte
    const moy = dates.map((_, t) => X.reduce((a, x) => a + x[t] / Math.sqrt(moments(x).s ** 2 || 1), 0)), s = [...moy].sort((a, b) => a - b)[Math.floor(dates.length * 0.1)], pires = dates.map((_, t) => t).filter((t) => moy[t] <= s), Cs = correlation(covariance(X.map((x) => pires.map((t) => x[t]))))
    return { ok, dates, X, Q, P, Co: correlation(covariance(an)), Cs, E: essaiMethodes(X, METH.map((x) => x[0])) }
  }, [l, D])
  const vA = (r: number[]) => moments(r).s * Math.sqrt(252)
  return (
    <div className="q-page">
      <Bloc titre="Actifs du portefeuille" aide="Répartition du risque entre marchés, calculée sur la dernière année de séances. C'est une mesure du risque, pas une prévision de rendement.">
        <div className="q-puces">{TOUS.map((s) => <button key={s} className="q-puce" data-on={l.includes(s) ? "1" : "0"} aria-pressed={l.includes(s)} onClick={() => { const w = l.includes(s) ? l.filter((x) => x !== s) : [...l, s].slice(0, 12); if (w.length > 1) setL(w) }}>{s}</button>)}</div>
        {erreurs.length > 0 && <p className="q-txt t-down">{erreurs.join(" · ")}</p>}
      </Bloc>
      {!K ? (pret ? <Bloc titre="Historique insuffisant"><p className="q-txt">Il faut au moins deux marchés avec deux ans de séances communes.</p></Bloc> : <Attente t="Dix ans de séances par marché…" />) : (() => {
        const w = K.P[m], rc = contributions(K.Q, w), corr = K.Co.flatMap((q, i) => q.filter((_, j) => j > i)), corrS = K.Cs.flatMap((q, i) => q.filter((_, j) => j > i)), a = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length, jr = K.dates.map((_, t) => K.X.reduce((s, x, i) => s + w[i] * x[t], 0)), ex = risquesExtremes(jr), pires = jr.map((v, t) => ({ v, d: K.dates[t] })).sort((p, q) => p.v - q.v).slice(0, 5)
        return <div className="q-gr">
          <Bloc c="c7" titre="Répartition" droite={<select value={m} onChange={(e) => setM(e.target.value as Methode)} aria-label="Méthode">{METH.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>} aide={METH.find((x) => x[0] === m)![2]}>
            <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Actif</th><th>Part</th><th style={{ width: "26%" }}>Part du risque</th><th>Volatilité</th>{METH.filter(([k]) => k !== m).map(([k, n]) => <th key={k}>{n}</th>)}</tr></thead><tbody>{K.ok.map((s, i) => <tr key={s}><td className="l"><b>{s}</b></td><td><b>{pc(w[i])}</b></td><td><span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="q-barre" style={{ flex: 1 }}><i style={{ width: `${Math.max(0, rc[i]) * 100}%` }} /></span><span style={{ width: 38 }}>{pc(rc[i])}</span></span></td><td>{pc(Math.sqrt(K.Q[i][i] * 252))}</td>{METH.filter(([k]) => k !== m).map(([k]) => <td key={k} className="t-muted">{pc(K.P[k][i])}</td>)}</tr>)}</tbody></table></div>
          </Bloc>
          <Bloc c="c5" titre="Risque de cette répartition">
            <div className="q-chif"><Chiffre nom="Volatilité annuelle" v={pc(vol(K.Q, w) * Math.sqrt(252), 1)} /><Chiffre nom="Paris vraiment différents" v={fmt(nombreEffectif(K.Q, w), 1)} sous={`sur ${K.ok.length} actifs`} /><Chiffre nom="Mauvais jour (1 sur 20)" v={pc(ex.var, 2)} cls="t-down" sous={`en moyenne ${pc(ex.cvar, 2)} ces jours-là`} /><Chiffre nom="Corrélation moyenne" v={fmt(a(corr), 2)} sous={`${fmt(a(corrS), 2)} les pires jours`} /></div>
            <p className="q-txt">Les pires journées de cette répartition :</p>
            <div className="q-tab"><table className="t-table"><tbody>{pires.map((x) => <tr key={x.d}><td className="l">{jourFr(x.d)}</td><td className="t-down">{pc(x.v, 1)}</td><td className="l t-muted">{K.ok.map((s, i) => ({ s, v: K.X[i][K.dates.indexOf(x.d)] * w[i] })).sort((p, q) => p.v - q.v).slice(0, 2).map((q) => q.s).join(", ")}</td></tr>)}</tbody></table></div>
          </Bloc>
          <Bloc c="c6" titre="Corrélations sur un an" aide="Violet : ils bougent ensemble. Orange : ils s'opposent."><Carte deux lignes={K.ok} colonnes={K.ok} v={K.Co} ech={1} l0="78px" /></Bloc>
          <Bloc c="c6" titre="Corrélations les 10 % de pires jours" aide="Quand tout baisse, des marchés indépendants le sont souvent moins."><Carte deux lignes={K.ok} colonnes={K.ok} v={K.Cs} ech={1} l0="78px" /></Bloc>
          <Bloc titre="Les méthodes, jouées sans connaître la suite" aide="Chaque mois, les poids sont recalculés avec l'année passée seulement, puis on mesure le mois suivant.">
            <Courbes h={240} x={K.dates.slice(252)} f={(v) => pc(v)} zero xf={(d) => d.slice(0, 7)} series={METH.map(([k, n], j) => { let c = 0; return { nom: n, couleur: C[j], v: K.E[k].map((x) => (c += x)) } })} />
            <div className="q-tab" style={{ marginTop: 10 }}><table className="t-table"><thead><tr><th className="l">Méthode</th><th>Rendement annuel</th><th>Volatilité</th><th>Rendement / risque</th><th>Pire baisse</th></tr></thead><tbody>{METH.map(([k, n]) => { const r = K.E[k], an = (r.reduce((p, q) => p + q, 0) / r.length) * 252; return <tr key={k} data-on={k === m ? "1" : "0"}><td className="l">{n}</td><td className={ton(an)}>{pc(an, 1)}</td><td>{pc(vA(r), 1)}</td><td>{fmt(an / vA(r), 2)}</td><td className="t-down">−{pc(baisseMax(r).max, 1)}</td></tr> })}</tbody></table></div>
          </Bloc>
        </div>
      })()}
    </div>
  )
}

/** Le robot vu comme un portefeuille : quels marchés portent le résultat, lesquels portent le risque. */
export function PortefeuilleRobot() {
  const rj = useRejeu(), [hors, setHors] = useState<string[]>([])
  const K = useMemo(() => {
    if (!rj.trades.length) return null
    const de = rj.trades[0].entree, a = rj.trades[rj.trades.length - 1].sortie, ids = [...new Set(rj.regles.map((x) => x.marche.id))], M = ids.map((i) => parMois(rj.trades.filter((t) => t.m === i), de, a).map((x) => x.r)), Q = covariance(M)
    return { ids, M, Q, Co: correlation(Q), n: M[0].length, mois: parMois([], de, a).map((x) => x.mois) }
  }, [rj.trades, rj.regles])
  if (!K) return rj.pret ? <div className="q-page"><Bloc titre="Historique indisponible"><p className="q-txt">{rj.erreurs.join(" · ")}</p></Bloc></div> : <Attente t="Rejeu des 35 règles sur dix ans…" />
  const nom = (i: string) => MARCHES_ATELIER.find((m) => m.id === i)!.nom, garde = K.ids.map((i) => (hors.includes(i) ? 0 : 1)), rc = contributions(K.Q, garde), som = (g: number[]) => K.mois.map((_, t) => K.M.reduce((s, x, i) => s + g[i] * x[t], 0)), S = som(garde), T = som(garde.map(() => 1)), st = (r: number[]) => { const q = moments(r); return { m: q.m, sh: q.s ? (q.m / q.s) * Math.sqrt(12) : 0, dd: baisseMax(r).max, neg: r.filter((x) => x < 0).length / r.length } }, a = st(T), b = st(S), cum = (r: number[]) => { let c = 0; return r.map((x) => (c += x)) }
  const sans = K.ids.map((_, i) => st(som(garde.map((g, j) => (j === i ? 0 : g)))).sh)
  return (
    <div className="q-page"><div className="q-gr">
      <Bloc c="c7" titre="Qui rapporte, qui pèse" aide="Clique un marché pour le retirer de la simulation. Rien ne change dans le vrai robot.">
        <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th>R par mois</th><th>Part du résultat</th><th style={{ width: "24%" }}>Part du risque</th><th>Rendement / risque sans lui</th></tr></thead><tbody>{K.ids.map((id, i) => { const m = moments(K.M[i]).m, on = garde[i] === 1; return <tr key={id} data-click onClick={() => setHors(on ? [...hors, id] : hors.filter((x) => x !== id))} style={{ opacity: on ? 1 : 0.45 }}><td className="l">{on ? "" : "retiré : "}<b>{nom(id)}</b></td><td className={ton(m)}>{R(m)}</td><td>{on && b.m ? pc(m / b.m) : "–"}</td><td>{on ? <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="q-barre" style={{ flex: 1 }}><i style={{ width: `${Math.max(0, Math.min(1, rc[i])) * 100}%` }} /></span><span style={{ width: 38 }}>{pc(rc[i])}</span></span> : "–"}</td><td className={on && sans[i] > b.sh + 0.05 ? "t-down" : "t-muted"}>{on ? fmt(sans[i], 2) : "–"}</td></tr> })}</tbody></table></div>
        <p className="q-txt">En rouge : le robot aurait un meilleur rapport rendement / risque sans ce marché. Sur le passé seulement : retirer après coup ce qui a mal marché embellit toujours le résultat.</p>
      </Bloc>
      <Bloc c="c5" titre={hors.length ? `Robot sans ${hors.map(nom).join(", ")}` : "Robot complet"}>
        <div className="q-chif"><Chiffre nom="Par mois" v={R(b.m)} cls={ton(b.m)} sous={hors.length ? `complet ${R(a.m)}` : undefined} /><Chiffre nom="Rendement / risque" v={fmt(b.sh, 2)} sous={hors.length ? `complet ${fmt(a.sh, 2)}` : undefined} /><Chiffre nom="Pire baisse" v={`−${fmt(b.dd, 0)} R`} sous={hors.length ? `complet −${fmt(a.dd, 0)} R` : undefined} /><Chiffre nom="Mois négatifs" v={pc(b.neg)} /></div>
        <Courbes h={210} x={K.mois} f={(v) => `${fmt(v, 0)} R`} zero series={[{ nom: hors.length ? "Sélection" : "Robot", couleur: C[0], v: cum(S) }, ...(hors.length ? [{ nom: "Robot complet", couleur: C[1], v: cum(T) }] : [])]} />
      </Bloc>
      <Bloc titre="Corrélation des résultats mensuels entre marchés" aide="Des marchés qui gagnent et perdent les mêmes mois ne diversifient pas."><Carte deux lignes={K.ids.map(nom)} colonnes={K.ids.map((i) => nom(i).replace(/ \d+$/, ""))} v={K.Co} ech={1} l0="96px" f={(x) => fmt(Math.abs(x) < 0.05 ? 0 : x, 1)} /></Bloc>
    </div></div>
  )
}
