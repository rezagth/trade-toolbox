"use client"

import { useState } from "react"
import type { driversView, heavyEarningsView } from "@/lib/terminal/drivers"
import type { getIndexValuation } from "@/lib/terminal/index-val"
import { Card, ErrorBox, fmt, fmtSigned, Kpi, LineChart, Loading, Pill, Spark, Tabs, useApi } from "./ui"

type Drv = Awaited<ReturnType<typeof driversView>>
type Ern = Awaited<ReturnType<typeof heavyEarningsView>>

const corrCls = (c: number | null, usual: number) => (c == null || Math.abs(c) < 0.25 ? "t-dim" : Math.sign(c) === usual ? "t-up" : "t-amber")

/** Barre de corrélation de −1 à +1, centrée sur 0 ; repère gris pour la valeur sur 60 séances. */
function CorrBar({ c, c60, usual }: { c: number | null; c60: number | null; usual: number }) {
  const col = c == null || Math.abs(c) < 0.25 ? "var(--x636363,#636363)" : Math.sign(c) === usual ? "var(--t-up)" : "var(--t-amber)"
  return (
    <div style={{ position: "relative", height: 14, background: "var(--x121212,#121212)", borderRadius: 3, border: "1px solid var(--t-line)" }}>
      <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: "var(--x454545,#454545)" }} />
      {[-0.5, 0.5].map((v) => <div key={v} style={{ position: "absolute", left: `${(v + 1) * 50}%`, top: 0, bottom: 0, width: 1, background: "var(--x272727,#272727)" }} />)}
      {c != null && <div style={{ position: "absolute", top: 2, bottom: 2, left: `${c >= 0 ? 50 : (c + 1) * 50}%`, width: `${Math.abs(c) * 50}%`, background: col, borderRadius: 2 }} />}
      {c60 != null && <div title={`60 séances : ${fmtSigned(c60)}`} style={{ position: "absolute", top: -2, bottom: -2, left: `calc(${(c60 + 1) * 50}% - 1px)`, width: 2, background: "var(--xd8d8d8,#d8d8d8)", opacity: 0.7 }} />}
    </div>
  )
}

function Drivers() {
  const { data, error } = useApi<Drv>("/api/terminal/data/drivers", 30 * 60_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Corrélations sur 20 séances…" />
  return (
    <div className="t-pad">
      <div className="t-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(360px, 100%), 1fr))" }}>
        {data.markets.map((m) => {
          const lead = [...m.drivers].filter((d) => d.c20 != null && Math.abs(d.c20) >= 0.5).sort((a, b) => Math.abs(b.c20!) - Math.abs(a.c20!))[0]
          return (
            <Card key={m.symbol} title={<b className="t-amber" style={{ fontSize: 14 }}>{m.label}</b>} right={lead ? <Pill tone={Math.sign(lead.c20!) === lead.usual ? "up" : "amber"}>Guidé par : {lead.label}</Pill> : <Pill>Aucun moteur dominant</Pill>}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {m.drivers.map((d) => (
                  <div key={d.key} title={`Sens habituel : ${d.usual === 1 ? "même sens" : "sens opposé"} (${d.why})`}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                      <span className="t-sans" style={{ fontWeight: 500, fontSize: 12.5 }}>{d.label}</span>
                      <span style={{ flex: 1 }} />
                      <b className={`t-num ${corrCls(d.c20, d.usual)}`} style={{ fontSize: 14 }}>{d.c20 == null ? "—" : fmtSigned(d.c20)}</b>
                      <span className="t-num t-dim" style={{ fontSize: 10.5, width: 64, textAlign: "right" }}>60 j {d.c60 == null ? "—" : fmtSigned(d.c60)}</span>
                    </div>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      <div style={{ flex: 1 }}><CorrBar c={d.c20} c60={d.c60} usual={d.usual} /></div>
                      <div style={{ width: 90, flex: "none" }}>{d.history.length > 5 ? <Spark data={d.history.map((h) => h.value)} w={90} h={22} color="var(--x979797,#979797)" /> : null}</div>
                    </div>
                    <div className="t-dim t-sans" style={{ fontSize: 10.5, marginTop: 3 }}>{!d.available ? "Série indisponible." : d.read?.text ?? "Pas assez de données."}</div>
                  </div>
                ))}
              </div>
            </Card>
          )
        })}
      </div>
      <p className="t-dim t-sans" style={{ marginTop: 10, fontSize: 11 }}>
        Corrélation des variations quotidiennes sur 20 séances, de −1 (à gauche) à +1 (à droite). Trait clair : valeur sur 60 séances ; courbe grise : évolution sur 3 mois. Vert : lien fort ou modéré dans le sens habituel ; orange : lien inversé ; gris : faible, le moteur ne compte pas en ce moment. {data.note}
      </p>
    </div>
  )
}

function Earnings() {
  const { data, error } = useApi<Ern>("/api/terminal/data/heavyern", 60 * 60_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Dates de résultats (SEC)…" />
  const today = new Date().toISOString().slice(0, 10)
  return (
    <div className="t-pad">
      <table className="t-table zebra">
        <thead><tr><th className="l">Société</th><th className="l">Indices</th><th className="l">Prochains résultats</th><th className="l">Derniers</th><th>Indice le lendemain</th><th>Séance normale</th><th>Publications</th></tr></thead>
        <tbody>
          {data.rows.map((r) => {
            const soon = r.next && r.next >= today && Date.parse(r.next) - Date.now() < 14 * 86_400_000
            return (
              <tr key={r.symbol}>
                <td className="l"><b className="t-amber">{r.symbol}</b> <span className="t-muted">{r.name}</span></td>
                <td className="l t-muted">{r.indices.map((x) => (x === "NAS100" ? "US100" : x)).join(", ")}</td>
                <td className={`l ${soon ? "t-amber" : ""}`}>{r.error ? <span className="t-dim" title={r.error}>indisponible</span> : r.next ? `vers le ${new Date(`${r.next}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}${r.next < today ? " (imminent)" : ""}` : "—"}</td>
                <td className="l t-muted" title={r.beforeOpen ? "publie avant l'ouverture" : "publie après la clôture"}>{r.beforeOpen ? "☀ " : "☾ "}{r.last ? new Date(`${r.last}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "2-digit" }) : "—"}</td>
                <td className={r.avgMove != null && r.normalMove != null && r.avgMove > r.normalMove * 1.3 ? "t-amber" : ""}>{r.avgMove != null ? `${fmt(r.avgMove)} %` : "—"} <span className="t-dim">{r.index === "NAS100" ? "US100" : r.index}</span></td>
                <td className="t-muted">{r.normalMove != null ? `${fmt(r.normalMove)} %` : "—"}</td>
                <td className="t-muted">{r.n}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="t-dim" style={{ marginTop: 8 }}>Mouvement moyen de l&apos;indice (en valeur absolue) la séance qui suit la publication, comparé à une séance ordinaire sur 2 ans (☀ publication avant l&apos;ouverture : réaction le jour même ; ☾ après la clôture : le lendemain). En orange : l&apos;indice bouge nettement plus ces jours-là. {data.note}</p>
    </div>
  )
}

/** Moteurs de tes marchés (corrélations glissantes) et résultats des poids lourds des indices US. */
export function DriversPanel() {
  const [tab, setTab] = useState<"drv" | "ern" | "val">("drv")
  return (
    <div>
      <div className="t-bar"><Tabs value={tab} options={[["drv", "Moteurs (corrélations)"], ["ern", "Résultats des poids lourds"], ["val", "Valorisation du S&P 500"]]} onChange={setTab} /></div>
      {tab === "drv" ? <Drivers /> : tab === "ern" ? <Earnings /> : <Valuation />}
    </div>
  )
}

type Val = Awaited<ReturnType<typeof getIndexValuation>>

/** Prime de risque implicite du S&P 500 : ce que les actions rapportent en plus des obligations d'État. */
function Valuation() {
  const { data: d, error } = useApi<Val>("/api/terminal/data/idxval", 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Prime de risque mensuelle de NYU Stern…" />
  const month = new Date(d.date + "T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label={`Prime de risque (${month})`} value={`${fmt(d.erp, 2)} %`} sub={`plus basse que ${fmt(100 - d.rank10, 0)} % des mois sur 10 ans`} cls={d.rank10 <= 20 ? "t-down" : d.rank10 >= 80 ? "t-up" : ""} />
        <Kpi label="Estimée au cours du jour" value={d.erpNow != null ? `${fmt(d.erpNow, 2)} %` : "—"} sub={d.spxNow != null ? `S&P 500 à ${fmt(d.spxNow, 0)}, flux et taux du mois` : undefined} />
        <Kpi label="Taux à 10 ans US" value={`${fmt(d.tbond, 2)} %`} sub={`début ${month}`} />
        <Kpi label="Rendement des flux" value={d.cfYield != null ? `${fmt(d.cfYield, 2)} %` : "—"} sub="dividendes et rachats sur 12 mois / indice" />
        <Kpi label="Croissance attendue" value={d.growth != null ? `${fmt(d.growth, 1)} %` : "—"} sub="des bénéfices, par an sur 5 ans (consensus)" />
      </div>
      <p style={{ whiteSpace: "normal", margin: "10px 0" }}>{d.read}</p>
      <div className="t-h">Prime de risque et taux à 10 ans sur 10 ans</div>
      <LineChart series={[{ name: "Prime de risque", color: "var(--xff9e1b,#ff9e1b)", points: d.history }, { name: "Taux 10 ans", color: "var(--x4ea4ff,#4ea4ff)", points: d.tbondHist, dashed: true }]} unitLeft="%" />
      <p className="t-dim" style={{ whiteSpace: "normal" }}>La prime de risque est le rendement attendu des actions moins le taux sans risque : plus elle est basse, plus l&apos;indice est cher par rapport aux obligations. Chiffre publié chaque début de mois ; l&apos;estimation du jour suppose flux et taux inchangés. Le Nasdaq 100 et le Dow Jones n&apos;ont pas d&apos;équivalent gratuit et fiable : ils suivent en général le S&amp;P 500 sur ce terrain. Source : {d.source}.</p>
    </div>
  )
}
