"use client"

import { useMemo, useState } from "react"
import { edgeStats } from "@/lib/terminal/quant-calc"
import { breakdowns, insights, rHistogram, summarize, WEEKDAYS, type Row } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Card, Dot, Empty, Groups, Histogram, num, rr, Seg, signed, usd, useJ } from "./ui"

const TONE = { up: "#45dca4", down: "#ff7f94", warn: "#f5b65f", info: "#7cc0f7" }

/** Carte de chaleur jour × heure (Paris). */
export function HourHeat({ rows, useR }: { rows: { net: number; r: number | null; hour: number; weekday: number }[]; useR: boolean }) {
  const cells = new Map<string, { n: number; v: number }>()
  for (const x of rows) { const k = `${x.weekday}-${x.hour}`; const c = cells.get(k) ?? { n: 0, v: 0 }; c.n++; c.v += useR ? x.r ?? 0 : x.net; cells.set(k, c) }
  const hours = [...new Set(rows.map((x) => x.hour))].sort((a, b) => a - b)
  const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => rows.some((x) => x.weekday === d))
  const mx = Math.max(1e-9, ...[...cells.values()].map((c) => Math.abs(c.v)))
  if (!hours.length) return null
  return (
    <div className="j-scroll">
      <div style={{ display: "grid", gridTemplateColumns: `64px repeat(${hours.length}, minmax(30px, 1fr))`, gap: 3, minWidth: 64 + hours.length * 33 }}>
        <div />
        {hours.map((h) => <div key={h} className="mo j-dim" style={{ fontSize: 10.5, textAlign: "center" }}>{h} h</div>)}
        {days.flatMap((d) => [
          <div key={`d${d}`} className="j-muted" style={{ fontSize: 12, alignSelf: "center" }}>{WEEKDAYS[d].slice(0, 3)}.</div>,
          ...hours.map((h) => {
            const c = cells.get(`${d}-${h}`)
            const a = c ? (0.15 + (Math.abs(c.v) / mx) * 0.6).toFixed(2) : "0"
            return <div key={`${d}-${h}`} title={c ? `${WEEKDAYS[d]} ${h} h : ${c.n} trade(s), ${useR ? rr(c.v) : usd(c.v)}` : `${WEEKDAYS[d]} ${h} h : aucun trade`} className="mo" style={{ height: 30, borderRadius: 4, display: "grid", placeItems: "center", fontSize: 10, background: c ? (c.v >= 0 ? `rgba(47,212,138,${a})` : `rgba(255,107,115,${a})`) : "rgba(255,255,255,.045)" }}>{c ? c.n : ""}</div>
          }),
        ])}
      </div>
    </div>
  )
}

export function AnalysisView({ rows }: ViewProps) {
  const { accountLabel } = useJ()
  const [tab, setTab] = useState<"contexte" | "execution" | "psycho">("contexte")
  const s = useMemo(() => summarize(rows), [rows])
  const b = useMemo(() => breakdowns(rows, accountLabel), [rows, accountLabel])
  const found = useMemo(() => insights(rows), [rows])
  const rs = useMemo(() => rows.map((x) => x.r).filter((x): x is number => x != null), [rows])
  const edge = useMemo(() => edgeStats(s.useR ? rs : rows.map((x) => x.net)), [rows, rs, s.useR])
  if (rows.length < 2) return <Empty>Il faut au moins deux trades fermés sur la période pour analyser.</Empty>
  const unit = s.useR ? "R" : "$"
  const annotated = rows.filter((x) => x.t.htfBias || x.t.orderFlow || x.t.grade).length
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-row">
        {found.map((i) => (
          <section key={i.title} className="j-card" style={{ flex: "1 1 290px", padding: "15px 17px" }}>
            <div className="j-flex"><Dot c={TONE[i.tone]} /><span className="j-lb">{i.title}</span>{i.weak && <span className="j-pill" style={{ background: "rgba(255,255,255,.1)", color: "var(--muted)" }}>échantillon faible</span>}</div>
            <div style={{ marginTop: 9, lineHeight: 1.5 }}>{i.text}</div>
          </section>
        ))}
      </div>

      <div className="j-row">
        <Card title="Chance ou avantage ?" sub={`test statistique sur tes résultats en ${unit}`} style={{ flex: "2 1 380px" }}>
          {edge ? (
            <div className="j-col" style={{ gap: 8 }}>
              <div className="j-flex"><b style={{ fontSize: 18, color: edge.verdict === "avantage probable" ? "var(--up)" : edge.verdict === "perte probable" ? "var(--down)" : "var(--warn)" }}>{edge.verdict === "avantage probable" ? "Avantage probable" : edge.verdict === "perte probable" ? "Perte probable" : "Pas encore prouvé"}</b></div>
              <div className="j-note">Moyenne par trade : <b className="mo">{signed(edge.mean)} {unit}</b>. Intervalle de confiance à 95 % : de <b className="mo">{signed(edge.lo)}</b> à <b className="mo">{signed(edge.hi)} {unit}</b>. Probabilité que l&apos;espérance soit positive : <b className="mo">{num(edge.pPositive * 100, 0)} %</b>.</div>
              {edge.missing != null && edge.missing > 0 && <div className="j-note">Il faudrait environ <b>{edge.missing}</b> trades de plus au même rythme pour trancher.</div>}
            </div>
          ) : <div className="j-note">Pas assez de trades.</div>}
        </Card>
        <Card title="Répartition des résultats en R" sub={`${rs.length} trades avec stop sur ${rows.length}`} style={{ flex: "2 1 380px" }}>
          {rs.length ? <Histogram bins={rHistogram(rs)} /> : <div className="j-note">Ajoute le stop loss de tes trades pour obtenir les R.</div>}
        </Card>
      </div>

      <div className="j-flex"><Seg label="Thème" value={tab} onChange={setTab} options={[["contexte", "Contexte de marché"], ["execution", "Exécution"], ["psycho", "Discipline et psychologie"]]} /><span className="j-note">* moins de 8 trades : simple indice. Résultats en {unit}.</span></div>

      {tab === "contexte" && (
        <div className="j-row">
          <Card title="Par session" sub="heure de New York : Asie 19h–02h, Londres 02h–07h, New York 07h–16h"><Groups groups={b.session} /></Card>
          <Card title="Par killzone ICT"><Groups groups={b.killzone} /></Card>
          <Card title="Par actif"><Groups groups={b.symbol} /></Card>
          <Card title="Par jour de la semaine"><Groups groups={b.weekday} /></Card>
          <Card title="Biais de fond (HTF)" sub={annotated ? undefined : "renseigne le biais dans la fiche de tes trades"}><Groups groups={b.bias} empty="Aucun trade annoté" /></Card>
          <Card title="Order flow"><Groups groups={b.orderFlow} empty="Aucun trade annoté" /></Card>
          <Card title="Résultat par jour et heure (Paris)" style={{ flex: "1 1 100%" }}><HourHeat rows={rows} useR={s.useR} /></Card>
        </div>
      )}
      {tab === "execution" && (
        <div className="j-row">
          <Card title="Par setup"><Groups groups={b.setup} /></Card>
          <Card title="Qualité du setup"><Groups groups={b.grade} empty="Note tes setups (A+, A, B, C) dans la fiche des trades" /></Card>
          <Card title="Achats / ventes"><Groups groups={b.side} /></Card>
          <Card title="Durée du trade"><Groups groups={b.duration} /></Card>
          <Card title="Par heure d'ouverture (Paris)"><Groups groups={b.hour} /></Card>
          <Card title="Day trading / swing"><Groups groups={b.style} empty="Indique le style dans la fiche des trades" /></Card>
          {b.account.length > 1 && <Card title="Par compte"><Groups groups={b.account} /></Card>}
        </div>
      )}
      {tab === "psycho" && (
        <div className="j-row">
          <Card title="Coût des erreurs" sub="un trade peut avoir plusieurs erreurs"><Groups groups={b.mistake} empty="Aucune erreur notée" /></Card>
          <Card title="Respect du plan"><Groups groups={b.plan} empty="Indique si le plan a été respecté" /></Card>
          <Card title="Rang du trade dans la journée"><Groups groups={b.rank} /></Card>
          <Card title="Trade suivant"><Groups groups={b.after} /></Card>
          <Card title="Émotion à l'entrée"><Groups groups={b.emotion} empty="Renseigne l'émotion à l'entrée" /></Card>
        </div>
      )}
    </div>
  )
}
