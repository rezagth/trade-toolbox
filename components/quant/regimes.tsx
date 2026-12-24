"use client"

import { useMemo } from "react"
import { fmt } from "@/components/terminal/ui"
import { MARCHES_ATELIER, robotComplet } from "@/lib/quant/atelier"
import { garch, moments, regimes } from "@/lib/quant/calc"
import { Attente, Bloc, C, Chiffre, Courbes, pc, R, ton, useJours } from "./kit"

/** Volatilité et régimes d'un marché, et ce que chaque climat change pour le robot. */
export function Regimes({ sym }: { sym: string }) {
  const { D, pret, erreurs } = useJours([sym]), j = D[sym]
  const K = useMemo(() => {
    if (!j || j.length < 400) return null
    const r = j.slice(1).map((d, i) => Math.log(d.c / j[i].c)), d = j.slice(1).map((x) => x.date), g = garch(r), h = regimes(r); if (!g || !h) return null
    const m = MARCHES_ATELIER.find((x) => x.sym === sym && x.robot), P = new Map(d.map((x, i) => [x, h.filtre[i]])), t = m ? robotComplet({ [m.id]: j }).flatMap((x) => x.trades) : [], par = (f: (p: number) => boolean) => { const l = t.filter((x) => f(P.get(x.entree) ?? 0)).map((x) => x.r); return { n: l.length, m: l.length ? moments(l).m : null } }
    const suite = (f: (p: number) => boolean, n: number) => { const l: number[] = []; for (let i = 0; i < r.length - n; i++) if (f(h.filtre[i])) l.push(Math.abs(Math.log(j[i + 1 + n].c / j[i + 1].c))); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null }
    return { d, r, g, h, m, robot: [par((p) => p < 0.5), par((p) => p >= 0.5)], suite: [suite((p) => p < 0.5, 5), suite((p) => p >= 0.5, 5)] }
  }, [j, sym])
  if (!K) return pret ? <div className="q-page"><Bloc titre={sym}><p className="q-txt">{erreurs.join(" · ") || "Il faut deux ans de séances au moins."}</p></Bloc></div> : <Attente t="Dix ans de séances…" />
  const { g, h } = K, N = 756, A = Math.sqrt(252), agite = h.maintenant > 0.5
  return (
    <div className="q-page">
      <Bloc titre={<span className="q-verdict">{sym} : régime {agite ? "agité" : "calme"} ({pc(agite ? h.maintenant : 1 - h.maintenant)})</span>} aide={`Un régime calme dure en moyenne ${fmt(h.calme.duree, 0)} séances, un régime agité ${fmt(h.nerveux.duree, 0)}. Sur dix ans, le marché a été agité ${pc(h.part)} du temps.`}>
        <div className="q-chif"><Chiffre nom="Mouvement attendu demain" v={`± ${pc(g.demain, 2)}`} sous={`normale : ± ${pc(g.longue, 2)}`} /><Chiffre nom="D'ici une semaine" v={`± ${pc(Math.sqrt(g.prevision.slice(0, 5).reduce((a, x) => a + x * x, 0)), 1)}`} /><Chiffre nom="D'ici un mois" v={`± ${pc(Math.sqrt(g.prevision.reduce((a, x) => a + x * x, 0)), 1)}`} /><Chiffre nom="Un choc s'efface de moitié en" v={`${fmt(Math.min(999, g.demiVie), 0)} séances`} /></div>
      </Bloc>
      <div className="q-gr">
        <Bloc c="c6" titre="Volatilité prévue (GARCH)" aide="Annualisée, trois dernières années."><Courbes h={220} x={K.d.slice(-N)} xf={(d) => d.slice(0, 7)} f={(v) => pc(v)} series={[{ nom: "Volatilité", couleur: C[0], v: g.serie.slice(-N).map((x) => x * A) }]} reperes={[{ v: g.longue * A, nom: "normale" }]} /></Bloc>
        <Bloc c="c6" titre="Probabilité du régime agité" aide="Mise à jour jour après jour ; les deux climats, eux, sont définis sur les dix ans."><Courbes h={220} x={K.d.slice(-N)} xf={(d) => d.slice(0, 7)} f={(v) => pc(v)} series={[{ nom: "Agité", couleur: C[2], v: h.filtre.slice(-N) }]} reperes={[{ v: 0.5, nom: "bascule" }]} /></Bloc>
        <Bloc titre="Ce que ça change">
          <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Climat le jour J</th><th>Volatilité annuelle</th><th>Rendement moyen par jour</th><th>Déplacement sur cinq séances</th>{K.m && <><th>Trades du robot</th><th>R par trade</th></>}</tr></thead><tbody>{([["Calme", h.calme, 0], ["Agité", h.nerveux, 1]] as const).map(([n, q, i]) => <tr key={n} data-on={(i === 1) === agite ? "1" : "0"}><td className="l"><b>{n}</b></td><td>{pc(q.sd * A)}</td><td className={ton(q.mu)}>{pc(q.mu, 3)}</td><td>{K.suite[i] == null ? "–" : pc(K.suite[i], 1)}</td>{K.m && <><td>{K.robot[i].n}</td><td className={ton(K.robot[i].m)}>{R(K.robot[i].m)}</td></>}</tr>)}</tbody></table></div>
          <p className="q-txt">En régime agité, le même stop en points est touché bien plus souvent : on élargit le stop et on réduit la taille d&apos;autant. Le régime mesure l&apos;amplitude, il ne dit pas le sens.</p>
        </Bloc>
      </div>
    </div>
  )
}
