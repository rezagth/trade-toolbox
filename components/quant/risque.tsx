"use client"

import { useDeferredValue, useEffect, useMemo, useState } from "react"
import { fmt } from "@/components/terminal/ui"
import { RiskPlan } from "@/components/terminal/panels-stocks-exec"
import { useApi } from "@/components/terminal/ui"
import { enrich, type JTrade } from "@/lib/journal/analytics"
import { RISK_PCT } from "@/lib/terminal/exec-calc"
import { STOCK_EXEC_RISK_PCT } from "@/lib/terminal/exec-stocks-calc"
import { PROGRAMS } from "@/lib/terminal/journal-calc"
import { kelly, moments, serieAttendue, simule, type TradeR } from "@/lib/quant/calc"
import { Attente, Bloc, C, Chiffre, Courbes, Histo, pc, R, ton, useGarde } from "./kit"
import { useBot, useRejeu } from "./robot"

type Jr = { trades: JTrade[]; backtests: { id: string; name: string; trades: { r: number | null }[] }[] }
type Source = { id: string; nom: string; rs: number[]; parJour?: number }
const REGLAGES: [string, string, { objectif: number | null; perteTotale: number; perteJour: number | null }][] = [
  ...Object.entries(PROGRAMS).filter(([k]) => k !== "PERSONAL" && k !== "AUTRE").flatMap(([k, p]) => p.stages.filter((s) => s[2] > 0).map((s, i) => [`${k}${i}`, `${p.label}, ${s[0].toLowerCase()} (+${s[2]} %)`, { objectif: s[2], perteTotale: p.maxLossPct, perteJour: p.dailyLossPct }] as [string, string, { objectif: number | null; perteTotale: number; perteJour: number | null }])),
  ["finance", "Compte financé (durer le plus longtemps)", { objectif: null, perteTotale: 10, perteJour: 5 }],
]

export function Simulateur({ envoi }: { envoi: { nom: string; t: TradeR[] } | null }) {
  const rj = useRejeu(), bot = useBot(), jr = useApi<Jr>("/api/journal"), [src, setSrc] = useGarde("risque-src", "robot")
  const [perso, setPerso] = useGarde("risque-perso", { g: 45, rr: 2 }), [p, setP] = useGarde("risque-compte", { risque: 0.5, trades: 200, parJour: 2, objectif: 8 as number | null, perteTotale: 10, perteJour: 5 as number | null, suiveuse: false })
  useEffect(() => { if (envoi) setSrc("atelier") }, [envoi, setSrc])
  const S = useMemo<Source[]>(() => {
    const jt = jr.data ? enrich(jr.data.trades).map((x) => x.r).filter((x): x is number => x != null) : []
    return [
      ...(envoi ? [{ id: "atelier", nom: envoi.nom, rs: envoi.t.map((x) => x.r) }] : []),
      { id: "robot", nom: `Robot, rejeu sur dix ans (${rj.trades.length} trades)`, rs: rj.trades.map((t) => t.r) },
      ...(bot.data && bot.data.closed.length > 9 ? [{ id: "test", nom: `Robot, test en cours (${bot.data.closed.length} trades)`, rs: bot.data.closed.map((t) => t.r) }] : []),
      ...(jt.length > 9 ? [{ id: "journal", nom: `Mon journal (${jt.length} trades)`, rs: jt }] : []),
      ...(jr.data?.backtests ?? []).map((b) => ({ id: `bt:${b.id}`, nom: `Backtest « ${b.name} » (${b.trades.length} trades)`, rs: b.trades.map((t) => t.r).filter((x): x is number => x != null) })).filter((b) => b.rs.length > 9),
      { id: "perso", nom: "Mes propres chiffres", rs: Array.from({ length: 200 }, (_, i) => (i < perso.g * 2 ? perso.rr : -1)) },
    ]
  }, [envoi, rj.trades, bot.data, jr.data, perso])
  const s = S.find((x) => x.id === src) ?? S.find((x) => x.id === "robot")!, ent = useDeferredValue(useMemo(() => ({ rs: s.rs, p }), [s, p]))
  const K = useMemo(() => { if (ent.rs.length < 10) return null; const base = simule(ent.rs, ent.p, 3000), pal = [0.25, 0.5, 0.75, 1, 1.5, 2, 3].map((r) => ({ r, s: simule(ent.rs, { ...ent.p, risque: r }, 1200, 9) })), q = moments(ent.rs), k = kelly(ent.rs), g = ent.rs.filter((x) => x > 0).length / ent.rs.length; return { base, pal, q, k, g, serie: serieAttendue(1 - g, ent.p.trades) } }, [ent])
  const best = K && p.objectif != null ? K.pal.reduce((a, b) => (b.s.reussi > a.s.reussi ? b : a)) : null, sage = K && best ? K.pal.find((x) => x.s.reussi >= best.s.reussi - 0.05)! : null, N = (k: keyof typeof p, nom: string, pas: number, max: number) => <label className="q-champ">{nom}<input type="number" step={pas} min={pas} max={max} value={(p[k] as number | null) ?? ""} placeholder="aucune" onChange={(e) => { const v = +e.target.value; setP({ ...p, [k]: e.target.value === "" || !(v > 0) ? (k === "objectif" || k === "perteJour" ? null : p[k]) : Math.min(max, v) }) }} /></label>
  return (
    <div className="q-page"><div className="q-gr">
      <Bloc c="c4" titre="Le compte" aide="Tes trades sont tirés au hasard des milliers de fois pour voir toutes les fins possibles.">
        <div style={{ display: "grid", gap: 10 }}>
          <label className="q-champ">Trades à rejouer<select value={s.id} onChange={(e) => setSrc(e.target.value)}>{S.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></label>
          {s.id === "perso" && <div className="q-form"><label className="q-champ">Trades gagnants (%)<input type="number" min={5} max={95} value={perso.g} onChange={(e) => setPerso({ ...perso, g: Math.max(5, Math.min(95, +e.target.value || 5)) })} /></label><label className="q-champ">Gain moyen (R)<input type="number" step={0.1} min={0.2} max={20} value={perso.rr} onChange={(e) => setPerso({ ...perso, rr: Math.max(0.2, Math.min(20, +e.target.value || 0.2)) })} /></label></div>}
          <label className="q-champ">Règles du compte<select value={REGLAGES.find((x) => x[2].objectif === p.objectif && x[2].perteTotale === p.perteTotale && x[2].perteJour === p.perteJour)?.[0] ?? ""} onChange={(e) => { const x = REGLAGES.find((q) => q[0] === e.target.value); if (x) setP({ ...p, ...x[2] }) }}><option value="">réglage personnel</option>{REGLAGES.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>
          <div className="q-form">{N("risque", "Risque par trade (%)", 0.05, 10)}{N("trades", "Nombre de trades", 10, 2000)}{N("parJour", "Trades par jour", 1, 20)}{N("objectif", "Objectif (%)", 1, 100)}{N("perteTotale", "Perte max (%)", 1, 100)}{N("perteJour", "Perte max par jour (%)", 0.5, 100)}</div>
          <label className="t-row" style={{ fontFamily: "var(--t-sans)" }}><input type="checkbox" checked={p.suiveuse} onChange={(e) => setP({ ...p, suiveuse: e.target.checked })} /> La perte max suit le plus haut du compte</label>
        </div>
        <p className="q-txt">Vérifie les règles exactes sur le site de ta prop firm : elles changent.</p>
      </Bloc>
      <div className="c8" style={{ display: "grid", gap: 14 }}>
        {!K ? <Bloc titre="Résultat">{s.rs.length < 10 && rj.pret ? <p className="q-txt">Il faut au moins 10 trades.</p> : <Attente t="Rejeu des trades…" />}</Bloc> : <>
          <Bloc titre={p.objectif != null ? <span className="q-verdict">{pc(K.base.reussi)} de chances d&apos;atteindre +{fmt(p.objectif, 0)} %</span> : <span className="q-verdict">{pc(1 - K.base.perdu)} de chances de garder le compte</span>} aide={`${fmt(3000, 0)} comptes simulés de ${p.trades} trades. ${K.q.m > 0 ? "" : "Attention : ces trades perdent en moyenne, aucun réglage de risque ne peut les sauver."}`}>
            <div className="q-chif"><Chiffre nom="Compte perdu" v={pc(K.base.perdu)} cls={K.base.perdu > 0.2 ? "t-down" : ""} />{p.objectif != null && <Chiffre nom="Ni l'un ni l'autre" v={pc(K.base.encours)} sous={`après ${p.trades} trades`} />}<Chiffre nom="Durée habituelle" v={K.base.duree ? `${fmt(K.base.duree, 0)} trades` : "–"} sous={K.base.duree ? `≈ ${fmt(K.base.duree / p.parJour, 0)} jours de trading` : undefined} /><Chiffre nom="Baisse à encaisser" v={`−${pc(K.base.baisse50, 1)}`} sous={`−${pc(K.base.baisse95, 1)} une fois sur 20`} /><Chiffre nom="Pertes d'affilée à prévoir" v={K.serie} /></div>
            <Courbes h={240} x={K.base.jalons.map(String)} xf={(k) => `${k} trades`} f={(v) => fmt(v, 0)} bandes={[{ bas: K.base.bandes.map((b) => b[0]), haut: K.base.bandes.map((b) => b[4]), couleur: C[0], nom: "9 comptes sur 10" }, { bas: K.base.bandes.map((b) => b[1]), haut: K.base.bandes.map((b) => b[3]), couleur: C[0], nom: "1 compte sur 2" }]} series={[{ nom: "Compte médian (départ 100)", couleur: C[0], v: K.base.bandes.map((b) => b[2]) }, ...K.base.chemins.slice(0, 12).map((v, i) => ({ nom: `c${i}`, couleur: "#a5a1b8", v, fin: true }))]} reperes={[...(p.objectif != null ? [{ v: 100 + p.objectif, nom: "objectif", couleur: "#2fd27f" }] : []), ...(!p.suiveuse ? [{ v: 100 - p.perteTotale, nom: "perte max", couleur: "#ff5a5f" }] : [])]} />
          </Bloc>
          <Bloc titre="Quel risque par trade ?" aide={best && sage && best.s.reussi > 0.02 ? (sage.r === best.r ? `${fmt(best.r, 2)} % donne la meilleure chance de réussir (${pc(best.s.reussi)}), avec ${pc(best.s.perdu)} de comptes perdus.` : `${fmt(sage.r, 2)} % suffit : ${pc(sage.s.reussi)} de réussite pour ${pc(sage.s.perdu)} de comptes perdus. Monter à ${fmt(best.r, 2)} % n'ajoute que ${fmt((best.s.reussi - sage.s.reussi) * 100, 0)} point(s) de réussite et fait passer les pertes à ${pc(best.s.perdu)}.`) : p.objectif == null ? "Plus le risque monte, plus le compte meurt vite." : "Avec ces trades, l'objectif est hors de portée quel que soit le risque."}>
            <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Risque par trade</th>{p.objectif != null && <th>Réussi</th>}<th>Perdu</th>{p.objectif != null && <th>En cours</th>}<th>Compte médian</th><th>Baisse habituelle</th><th>Durée</th></tr></thead><tbody>{K.pal.map((x) => <tr key={x.r} data-click data-on={x.r === p.risque ? "1" : "0"} onClick={() => setP({ ...p, risque: x.r })}><td className="l"><b>{fmt(x.r, 2)} %</b></td>{p.objectif != null && <td className="t-up">{pc(x.s.reussi)}</td>}<td className="t-down">{pc(x.s.perdu)}</td>{p.objectif != null && <td>{pc(x.s.encours)}</td>}<td>{fmt(x.s.median, 1)}</td><td>−{pc(x.s.baisse50, 1)}</td><td>{x.s.duree ? `${fmt(x.s.duree, 0)} trades` : "–"}</td></tr>)}</tbody></table></div>
          </Bloc>
          <Bloc titre="Les trades utilisés" aide={s.nom}>
            <div className="q-chif"><Chiffre nom="Par trade" v={R(K.q.m, 3)} cls={ton(K.q.m)} /><Chiffre nom="Gagnants" v={pc(K.g)} /><Chiffre nom="Risque de croissance maximale (Kelly)" v={K.k ? pc(K.k, 1) : "aucun"} sous={K.k ? `raisonnable : un quart, ${pc(K.k / 4, 1)}` : "pas d'avantage"} /></div>
            <Histo v={s.rs.map((x) => Math.max(-3, Math.min(8, x)))} pas={0.5} f={(x) => fmt(x, 1)} />
          </Bloc>
        </>}
      </div>
    </div></div>
  )
}
export const PlanRisque = () => <div className="t-pad"><RiskPlan robotRisk={RISK_PCT} stockRisk={STOCK_EXEC_RISK_PCT} /></div>
