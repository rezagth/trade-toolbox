"use client"

import { useState } from "react"
import type { getWorldBonds } from "@/lib/terminal/bonds"
import type { Tenor } from "@/lib/terminal/bonds-calc"
import { Card, ErrorBox, fmt, LineChart, Loading, Spark, Tabs, useApi } from "./ui"
import type { Go } from "./panels-market"

type W = Awaited<ReturnType<typeof getWorldBonds>>
const COLORS = ["var(--xf5a623,#f5a623)", "var(--x4ea1ff,#4ea1ff)", "var(--x31d17c,#31d17c)", "var(--xff5252,#ff5252)", "var(--xb78cff,#b78cff)", "var(--xe0e0e0,#e0e0e0)"]

/** Variation en points de base : hausse de taux en rouge (prix de l'obligation en baisse), baisse en vert. */
function Bp({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="t-dim">—</span>
  return <span className={v > 0 ? "t-down" : v < 0 ? "t-up" : ""}>{v > 0 ? "+" : ""}{v}</span>
}
const Sp = ({ v }: { v: number | null | undefined }) => (v == null ? <span className="t-dim">—</span> : <span>{v > 0 ? "+" : ""}{v}</span>)
function Rate({ t }: { t: Tenor | null }) {
  if (!t) return <span className="t-dim">—</span>
  return <span title={`${t.source} · ${t.freq} · au ${t.date}`}>{fmt(t.value, 3)}{t.freq === "mensuel" && <sup className="t-dim" style={{ fontSize: 9 }}> m</sup>}</span>
}

export function WorldBondsPanel({ go }: { go: Go }) {
  const { data, error } = useApi<W>("/api/terminal/data/wb", 600_000)
  const [view, setView] = useState<"10" | "2">("10")
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Taux souverains (FRED, BCE, Banque d'Angleterre, Trésor japonais, Banque du Canada, OCDE)…" />
  const k = view === "10" ? "y10" : "y2"
  const c = data.usCurve
  return (
    <div className="t-pad">
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <span className="t-muted">Taux en %, variations et écarts en points de base. <sup className="t-dim">m</sup> = donnée mensuelle (OCDE), datée au survol.</span>
        <Tabs value={view} options={[["10", "10 ans"], ["2", "2 ans"]]} onChange={setView} />
      </div>
      <table className="t-table" style={{ marginTop: 6 }}>
        <thead><tr>
          <th className="l">Pays</th><th>Directeur</th><th>{view} ans</th><th>1 sem.</th><th>1 mois</th><th>1 an</th><th>12 mois</th>
          <th>2 ans</th><th>10 ans</th><th>Pente 2-10</th><th>Écart / US 10 ans</th><th>Écart / Bund</th><th className="l">Source</th>
        </tr></thead>
        <tbody>
          {data.rows.map((r) => {
            const t = r[k]
            return (
              <tr key={r.key}>
                <td className="l">{r.flag} {r.name}</td>
                <td>{fmt(r.policy, 2)}</td>
                <td><b><Rate t={t} /></b></td>
                <td><Bp v={t?.w1} /></td><td><Bp v={t?.m1} /></td><td><Bp v={t?.y1} /></td>
                <td>{t ? <Spark data={t.spark} color="var(--t-amber)" /> : null}</td>
                <td><Rate t={r.y2} /></td><td><Rate t={r.y10} /></td>
                <td className={r.slopeBp != null && r.slopeBp < 0 ? "t-down" : ""}>{r.slopeBp != null ? `${r.slopeBp > 0 ? "+" : ""}${r.slopeBp}` : "—"}</td>
                <td><Sp v={r.vsUs10} /></td><td><Sp v={r.vsDe10} /></td>
                <td className="l t-dim" style={{ fontSize: 10 }}>{t ? `${t.source}${t.freq === "mensuel" ? ` (${t.date.slice(0, 7)})` : ""}` : ""}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="t-dim">Pente négative (2 ans au-dessus du 10 ans) = courbe inversée. Écart / Bund : prime payée face à l&apos;Allemagne (France, Italie, Espagne : le baromètre du risque souverain européen).</p>
      <div className="t-grid2" style={{ marginTop: 8 }}>
        <Card title="Taux à 10 ans (quotidiens, 2 ans)">
          <LineChart series={data.history.map((h, i) => ({ name: h.name, color: COLORS[i % COLORS.length], points: h.obs }))} h={170} unitLeft=" %" />
        </Card>
        <Card title="Courbe américaine" right={<button className="t-btn" onClick={() => go("US10Y", "GC")}>GC</button>}>
          <table className="t-table"><tbody>
            <tr><td className="l">3 mois</td><td>{fmt(c.m3, 3)}</td></tr>
            <tr><td className="l">2 ans</td><td>{fmt(c.y2, 3)}</td></tr>
            <tr><td className="l">10 ans</td><td>{fmt(c.y10, 3)}</td></tr>
            <tr><td className="l">30 ans</td><td>{fmt(c.y30, 3)}</td></tr>
            <tr><td className="l">Pente 3 mois – 10 ans</td><td>{c.m3 != null && c.y10 != null ? `${Math.round((c.y10 - c.m3) * 100)} pb` : "—"}</td></tr>
            <tr><td className="l">Pente 2 – 10 ans</td><td>{c.y2 != null && c.y10 != null ? `${Math.round((c.y10 - c.y2) * 100)} pb` : "—"}</td></tr>
          </tbody></table>
          <p className="t-dim">Contrats à terme sur le Trésor : ZT, ZF, ZN, ZB (tape par ex. ZN OV).</p>
        </Card>
      </div>
    </div>
  )
}
