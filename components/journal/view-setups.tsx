"use client"

import { useMemo, useState } from "react"
import { compareToBacktest, setupReport, shortDate } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Card, Dot, Empty, Groups, LineChart, Modal, num, perTrade, pf, result, rr, tone, usd, useJ, type Setup } from "./ui"

const PALETTE = ["#5b9cf0", "#25b07d", "#e2a94b", "#b48cf2", "#ef6f6c", "#4cc3c9", "#d98cc4", "#a0a0a0"]

function SetupForm({ initial, count, onClose }: { initial: Setup | null; count: number; onClose: () => void }) {
  const { act } = useJ()
  const [s, setS] = useState({ name: initial?.name ?? "", code: initial?.code ?? "", color: initial?.color ?? PALETTE[count % PALETTE.length], description: initial?.description ?? "", checklist: (initial?.checklist ?? []).join("\n") })
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    try {
      await act({ action: "setup.save", setup: { id: initial?.id || undefined, name: s.name, code: s.code || null, color: s.color, description: s.description || null, checklist: s.checklist.split("\n").map((x) => x.trim()).filter(Boolean) } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Modal title={initial?.id ? `Modifier « ${initial.name} »` : "Nouveau setup"} onClose={onClose} width={640}>
      <div className="j-form">
        <label><span>Nom</span><input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="CRT H1 + CISD M5" /></label>
        <label><span>Code (dans le commentaire MT5)</span><input value={s.code} onChange={(e) => setS({ ...s, code: e.target.value.toUpperCase() })} placeholder="CRT" maxLength={12} /></label>
        <label><span>Couleur</span><div className="j-flex">{PALETTE.map((c) => <button key={c} aria-label={`Couleur ${c}`} aria-pressed={s.color === c} onClick={() => setS({ ...s, color: c })} style={{ width: 26, height: 26, borderRadius: 8, background: c, outline: s.color === c ? "2px solid #fff" : "none", outlineOffset: 2 }} />)}</div></label>
      </div>
      <label className="j-field"><span>Description : contexte, entrée, stop, objectif</span><textarea rows={4} value={s.description} onChange={(e) => setS({ ...s, description: e.target.value })} /></label>
      <label className="j-field"><span>Checklist : une condition par ligne</span><textarea rows={6} value={s.checklist} onChange={(e) => setS({ ...s, checklist: e.target.value })} placeholder={"Biais Daily clair\nSweep de liquidité H1\nCISD M5\nRR ≥ 2"} /></label>
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>Annuler</button><button className="j-btn pri" disabled={!s.name.trim()} onClick={save}>Enregistrer</button></div>
    </Modal>
  )
}

export function SetupsView({ rows }: ViewProps) {
  const { data, act } = useJ()
  const reports = useMemo(() => setupReport(rows, data.setups), [rows, data.setups])
  const [open, setOpen] = useState<string | null>(null)
  const [edit, setEdit] = useState<Setup | "new" | null>(null)
  const cur = reports.find((r) => r.name === open) ?? reports[0]
  const bts = data.backtests.filter((b) => b.setup && b.setup === cur?.name)
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-between"><p className="j-note" style={{ margin: 0 }}>Chaque setup a sa fiche : résultats, actifs et sessions où il marche, effet de la checklist complète, et comparaison avec son backtest.</p><button className="j-btn pri" onClick={() => setEdit("new")}>+ Nouveau setup</button></div>
      {!reports.length ? <Empty>Aucun setup. Crée tes setups (CRT, Order Block, FVG…) avec leur checklist, puis classe tes trades dans leur fiche.</Empty> : (<>
        <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="j-scroll"><table className="j-t" style={{ minWidth: 900 }}>
            <thead><tr><th style={{ width: "24%" }}>Setup</th><th className="r" style={{ width: "9%" }}>Trades</th><th className="r" style={{ width: "10%" }}>Réussite</th><th className="r" style={{ width: "11%" }}>Par trade</th><th className="r" style={{ width: "10%" }}>Fact. profit</th><th className="r" style={{ width: "12%" }}>R total</th><th className="r" style={{ width: "12%" }}>Net</th><th className="r" style={{ width: "12%" }}>Drawdown</th></tr></thead>
            <tbody>{reports.map((r) => (
              <tr key={r.name} data-click onClick={() => setOpen(r.name)} style={cur?.name === r.name ? { background: "rgba(255,255,255,.06)" } : undefined}>
                <td><span className="j-flex" style={{ flexWrap: "nowrap" }}><Dot c={r.def?.color ?? "#a89da2"} /><b>{r.name}</b>{r.def?.code && <span className="j-pill" style={{ background: "rgba(255,255,255,.1)", color: "var(--muted)" }}>{r.def.code}</span>}</span></td>
                <td className="r mo">{r.stats.n}</td><td className="r mo">{num(r.stats.winRate, 0)} %</td><td className={`r mo ${tone(r.stats.useR ? r.stats.avgR : r.stats.expectancy)}`}>{r.stats.n ? perTrade(r.stats) : "—"}</td>
                <td className="r mo">{pf(r.stats.useR ? r.stats.profitFactorR : r.stats.profitFactor)}</td><td className={`r mo ${tone(r.stats.totalR)}`}>{rr(r.stats.totalR, 1)}</td><td className={`r mo ${tone(r.stats.net)}`}>{usd(r.stats.net)}</td><td className="r mo j-down">{r.stats.useR ? rr(-(r.stats.maxDDR ?? 0), 1) : usd(-r.stats.maxDD)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>

        {cur && (
          <div className="j-col" style={{ gap: 12 }}>
            <div className="j-between">
              <h2 className="j-flex" style={{ margin: 0, fontSize: 18 }}><Dot c={cur.def?.color ?? "#a89da2"} />{cur.name}</h2>
              <div className="j-flex">
                {cur.def && <button className="j-btn" onClick={() => setEdit(data.setups.find((s) => s.name === cur.name) ?? null)}>Modifier</button>}
                {cur.def && <button className="j-btn danger" onClick={async () => { const s = data.setups.find((x) => x.name === cur.name); if (s && window.confirm(`Supprimer le setup « ${s.name} » ? Les trades gardent leur nom de setup.`)) await act({ action: "setup.delete", id: s.id }) }}>Supprimer</button>}
                {!cur.def && <button className="j-btn" onClick={() => setEdit({ id: "", name: cur.name, code: null, color: null, description: null, checklist: [] } as Setup)}>Créer la fiche</button>}
              </div>
            </div>
            {cur.def?.description && <p className="j-note" style={{ margin: 0, whiteSpace: "pre-line" }}>{cur.def.description}</p>}
            <div className="j-row">
              <Card title="Courbe du setup" sub={`${cur.stats.n} trades · ${result(cur.stats)}`} style={{ flex: "3 1 440px" }}>
                <LineChart label={`Courbe ${cur.name}`} series={[{ values: [0, ...cur.curve.map((c) => (cur.stats.useR ? c.equityR : c.equity))], color: cur.def?.color ?? "#45dca4", fill: true }]} labels={cur.curve.length ? [shortDate(cur.curve[0].date), shortDate(cur.curve[cur.curve.length - 1].date)] : undefined} />
              </Card>
              <Card title="Checklist" sub={cur.def?.checklist.length ? `${cur.def.checklist.length} conditions` : "aucune checklist"} style={{ flex: "2 1 300px" }}>
                {cur.checklist ? (
                  <div className="j-col" style={{ gap: 8 }}>
                    <div className="j-kv"><span>Checklist complète</span><span className={tone(cur.checklist.full.useR ? cur.checklist.full.avgR : cur.checklist.full.expectancy)}>{cur.checklist.full.n ? `${perTrade(cur.checklist.full)} · ${cur.checklist.full.n} trades` : "aucun trade"}</span></div>
                    <div className="j-kv"><span>Checklist incomplète</span><span className={tone(cur.checklist.partial.useR ? cur.checklist.partial.avgR : cur.checklist.partial.expectancy)}>{cur.checklist.partial.n ? `${perTrade(cur.checklist.partial)} · ${cur.checklist.partial.n} trades` : "aucun trade"}</span></div>
                    <ul style={{ margin: "6px 0 0 16px", padding: 0, color: "var(--muted)", fontSize: 13, lineHeight: 1.7 }}>{cur.def!.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
                  </div>
                ) : <div className="j-note">Ajoute une checklist au setup pour mesurer si la respecter en entier change tes résultats.</div>}
              </Card>
            </div>
            <div className="j-row">
              <Card title="Par actif"><Groups groups={cur.bySymbol} /></Card>
              <Card title="Par session"><Groups groups={cur.bySession} /></Card>
              <Card title="Achats / ventes"><Groups groups={cur.bySide} /></Card>
              <Card title="Qualité"><Groups groups={cur.byGrade} empty="Aucune note A+ / A / B / C" /></Card>
            </div>
            <Card title="Comparaison avec le backtest" sub={bts.length ? undefined : "importe un backtest et relie-le à ce setup (écran Backtests)"}>
              {bts.length ? bts.map((b) => {
                const c = compareToBacktest(b.trades.map((t) => t.r).filter((x): x is number => x != null), rows.filter((x) => x.t.setup === cur.name && x.r != null).map((x) => x.r!))
                return <div key={b.id} className="j-kv" style={{ fontSize: 13 }}><span>{b.name}</span><span>backtest {rr(c.btMean)} · réel {c.nReal ? rr(c.realMean) : "—"} · écart <b className={tone(c.diff)}>{c.nReal ? rr(c.diff) : "—"}</b> · {c.verdict}</span></div>
              }) : null}
            </Card>
          </div>
        )}
      </>)}
      {edit && <SetupForm initial={edit === "new" ? null : edit} count={data.setups.length} onClose={() => setEdit(null)} />}
    </div>
  )
}
