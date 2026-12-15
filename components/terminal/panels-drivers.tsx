"use client"

import { useState } from "react"
import type { driversView, heavyEarningsView } from "@/lib/terminal/drivers"
import { ErrorBox, fmt, fmtSigned, Loading, Spark, Tabs, useApi } from "./ui"

type Drv = Awaited<ReturnType<typeof driversView>>
type Ern = Awaited<ReturnType<typeof heavyEarningsView>>

const corrCls = (c: number | null, usual: number) => (c == null || Math.abs(c) < 0.25 ? "t-dim" : Math.sign(c) === usual ? "t-up" : "t-amber")

function Drivers() {
  const { data, error } = useApi<Drv>("/api/terminal/data/drivers", 30 * 60_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Corrélations sur 20 séances…" />
  return (
    <div className="t-pad">
      <div className="t-grid2">
        {data.markets.map((m) => (
          <div key={m.symbol} className="t-box">
            <b className="t-amber" style={{ fontSize: 14 }}>{m.label}</b>
            <table className="t-table" style={{ marginTop: 4 }}>
              <thead><tr><th className="l">Moteur</th><th>20 j</th><th>60 j</th><th>3 mois</th></tr></thead>
              <tbody>
                {m.drivers.map((d) => (
                  <tr key={d.key} title={`Sens habituel : ${d.usual === 1 ? "même sens" : "sens opposé"} (${d.why})`}>
                    <td className="l">{d.label}<div className="t-dim" style={{ fontSize: 10, whiteSpace: "normal" }}>{!d.available ? "série indisponible" : d.read?.text ?? "pas assez de données"}</div></td>
                    <td className={corrCls(d.c20, d.usual)}><b>{d.c20 == null ? "—" : fmtSigned(d.c20)}</b></td>
                    <td className={corrCls(d.c60, d.usual)}>{d.c60 == null ? "—" : fmtSigned(d.c60)}</td>
                    <td>{d.history.length > 5 ? <Spark data={d.history.map((h) => h.value)} w={90} h={22} /> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="t-dim" style={{ marginTop: 8 }}>
        Corrélation des variations quotidiennes, de −1 à +1. Vert : lien fort ou modéré dans le sens habituel (le moteur guide le marché) ; orange : lien inversé ; gris : faible, le moteur ne compte pas en ce moment. {data.note}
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
      <table className="t-table">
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
  const [tab, setTab] = useState<"drv" | "ern">("drv")
  return (
    <div>
      <div className="t-bar"><Tabs value={tab} options={[["drv", "Moteurs (corrélations)"], ["ern", "Résultats des poids lourds"]]} onChange={setTab} /></div>
      {tab === "drv" ? <Drivers /> : <Earnings />}
    </div>
  )
}
