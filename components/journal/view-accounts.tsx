"use client"

import { useMemo, useState } from "react"
import { localParts, PROGRAMS, propProgress } from "@/lib/terminal/journal-calc"
import { passProbability } from "@/lib/terminal/quant-calc"
import { enrich, equity, summarize } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Empty, LineChart, Modal, num, pct, perTrade, pf, plain$, result, rr, tone, usd, useJ, type Account, type Trade } from "./ui"

const blank = (): Omit<Account, "id" | "archived"> & { id: string } => ({ id: "", login: "", label: "", firm: "The5ers", program: "BOOTCAMP", currency: "USD", size: 5000, stageIndex: 0, stages: PROGRAMS.BOOTCAMP.stages.map(([name, size, target]) => ({ name, size, target })), stageFrom: null, maxLossPct: 5, dailyLossPct: null, riskMaxPct: 2, maxTradesPerDay: 5, slRequired: true })

function AccountModal({ initial, onClose }: { initial: Account | null; onClose: () => void }) {
  const { act } = useJ()
  const [a, setA] = useState(() => (initial ? { ...initial } : blank()))
  const [err, setErr] = useState<string | null>(null)
  const set = (k: string, v: unknown) => setA((x) => ({ ...x, [k]: v }))
  const applyProgram = (k: string) => {
    const p = PROGRAMS[k]
    setA((x) => ({ ...x, program: k, firm: p.firm || x.firm, maxLossPct: p.maxLossPct, dailyLossPct: p.dailyLossPct, slRequired: p.slRequired, riskMaxPct: p.riskMaxPct, stageIndex: 0, stages: p.stages.map(([name, size, target]) => ({ name, size: size || x.size, target })) }))
  }
  const save = async () => {
    try {
      const { archived: _a, ...rest } = a as Account
      void _a
      await act({ action: "account.save", account: { ...rest, id: a.id || undefined, size: a.stages[a.stageIndex]?.size || a.size, dailyLossPct: a.dailyLossPct || null, stageFrom: a.stageFrom || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Modal title={initial ? "Modifier le compte" : "Nouveau compte"} onClose={onClose}>
      <div className="j-form">
        <label><span>Programme</span><select value={a.program ?? ""} onChange={(e) => applyProgram(e.target.value)}>{Object.entries(PROGRAMS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></label>
        <label><span>Numéro de compte</span><input value={a.login} onChange={(e) => set("login", e.target.value)} /></label>
        <label><span>Nom</span><input value={a.label} onChange={(e) => set("label", e.target.value)} placeholder="Bootcamp 5K" /></label>
        <label><span>Société</span><input value={a.firm ?? ""} onChange={(e) => set("firm", e.target.value)} /></label>
        <label><span>Capital ($)</span><input type="number" value={a.size} onChange={(e) => set("size", +e.target.value)} /></label>
        <label><span>Perte max (%)</span><input type="number" value={a.maxLossPct} onChange={(e) => set("maxLossPct", +e.target.value)} /></label>
        <label><span>Perte max du jour (%)</span><input type="number" value={a.dailyLossPct ?? ""} onChange={(e) => set("dailyLossPct", e.target.value ? +e.target.value : null)} placeholder="aucune" /></label>
        <label><span>Risque max par trade (%)</span><input type="number" step="0.1" value={a.riskMaxPct} onChange={(e) => set("riskMaxPct", +e.target.value)} /></label>
        <label><span>Trades max par jour</span><input type="number" value={a.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", +e.target.value)} /></label>
        <label><span>Stop obligatoire</span><select value={a.slRequired ? "1" : "0"} onChange={(e) => set("slRequired", e.target.value === "1")}><option value="1">Oui</option><option value="0">Non</option></select></label>
        <label><span>Étape en cours</span><select value={a.stageIndex} onChange={(e) => set("stageIndex", +e.target.value)}>{a.stages.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>
        <label><span>Début de l&apos;étape</span><input type="date" value={a.stageFrom?.slice(0, 10) ?? ""} onChange={(e) => set("stageFrom", e.target.value || null)} /></label>
      </div>
      <div className="j-scroll"><table className="j-t">
        <thead><tr><th style={{ width: "50%" }}>Étape</th><th style={{ width: "25%" }}>Capital ($)</th><th style={{ width: "25%" }}>Objectif (%)</th></tr></thead>
        <tbody>{a.stages.map((s, i) => (
          <tr key={i}>
            <td><input aria-label={`Nom de l'étape ${i + 1}`} value={s.name} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></td>
            <td><input aria-label={`Capital de l'étape ${i + 1}`} type="number" value={s.size} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, size: +e.target.value } : x)))} /></td>
            <td><input aria-label={`Objectif de l'étape ${i + 1}`} type="number" value={s.target} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, target: +e.target.value } : x)))} /></td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="j-note">Valeurs du programme à vérifier selon ton offre exacte.</div>
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>Annuler</button><button className="j-btn pri" disabled={!a.login || !a.label} onClick={save}>Enregistrer</button></div>
    </Modal>
  )
}

/** Fiche d'un compte : progression de l'étape, limites, statistiques et probabilité de passer (Monte-Carlo). */
function AccountCard({ a, trades }: { a: Account; trades: Trade[] }) {
  const { act } = useJ()
  const [edit, setEdit] = useState(false)
  const p = propProgress(a, trades)
  const since = a.stageFrom ? Date.parse(a.stageFrom) : 0
  const stageTrades = useMemo(() => trades.filter((t) => t.closeTime && Date.parse(t.closeTime) >= since), [trades, since])
  const rows = useMemo(() => enrich(stageTrades), [stageTrades])
  const s = summarize(rows)
  const rs = useMemo(() => rows.map((x) => x.r).filter((x): x is number => x != null), [rows])
  const pnls = useMemo(() => rows.map((x) => x.net), [rows])
  const days = new Set(rows.map((x) => localParts(x.t.openTime).date)).size
  const perDay = days ? Math.max(1, Math.round(rows.length / days)) : 2
  const sim = useMemo(() => p.target == null || p.passed || rows.length < 5 ? null : passProbability({ balance: p.balance, size: p.stage.size, target: p.target, floor: p.floor, dailyLimitPct: a.dailyLossPct ?? null, maxTradesPerDay: a.maxTradesPerDay, tradesPerDay: perDay, rs: rs.length >= 10 ? rs : undefined, pnls }), [p.balance, p.stage.size, p.target, p.passed, p.floor, a.dailyLossPct, a.maxTradesPerDay, perDay, rs, pnls, rows.length])
  const curve = equity(rows, p.stage.size)
  return (
    <section className="j-card j-col" style={{ gap: 14 }}>
      <div className="j-between">
        <div><div className="j-lb">{a.firm || "Compte"} · #{a.login}</div><h2 style={{ margin: "4px 0 0", fontSize: 19 }}>{a.label}</h2><div className="j-sub">Étape {p.stage.index + 1}/{p.stage.count} : <b style={{ color: "var(--text)" }}>{p.stage.name}</b></div></div>
        <div style={{ textAlign: "right" }}><div className="mo" style={{ fontSize: 24, fontWeight: 600 }}>{plain$(p.balance)}</div><div className={`mo ${tone(p.todayPnl)}`}>Aujourd&apos;hui {usd(p.todayPnl)} · {p.todayTrades} trades</div></div>
      </div>
      {p.target != null && (
        <div>
          <div className="j-between mo" style={{ fontSize: 12.5 }}><span>{usd(p.pnl)} sur {plain$(p.target - p.stage.size)} visés</span><span className="j-warn">reste {plain$(p.remaining)}</span></div>
          <div className="j-bar" style={{ height: 8, marginTop: 8 }}><div style={{ width: `${p.progressPct ?? 0}%`, background: p.passed ? "var(--up)" : "var(--blue)" }} /></div>
          {p.passed && p.stage.index < p.stage.count - 1 && <button className="j-btn pri" style={{ marginTop: 10 }} onClick={() => act({ action: "stage.next", id: a.id })}>Objectif atteint : passer à l&apos;étape suivante</button>}
        </div>
      )}
      {p.breached && <div className="j-err">Limite de perte atteinte sur ce compte.</div>}
      <div className="j-kpis">
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Marge avant le plancher</div><div className={`mo ${p.marginToFloor < p.stage.size * 0.015 ? "j-down" : ""}`} style={{ marginTop: 6 }}>{plain$(p.marginToFloor)}</div><div className="j-sub mo">plancher {plain$(p.floor)}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Perte du jour autorisée</div><div className="mo" style={{ marginTop: 6 }}>{p.dailyLimit != null ? plain$(p.dailyRoom) : "aucune limite"}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Étape : résultat</div><div className={`mo ${tone(s.net)}`} style={{ marginTop: 6 }}>{result(s)}</div><div className="j-sub mo">{s.n} trades · {pct(s.winRate)}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Par trade · fact. profit</div><div className={`mo ${tone(s.useR ? s.avgR : s.expectancy)}`} style={{ marginTop: 6 }}>{s.n ? perTrade(s) : "—"}</div><div className="j-sub mo">{pf(s.useR ? s.profitFactorR : s.profitFactor)}</div></div>
      </div>
      <LineChart label={`Solde ${a.label}`} zero={false} height={150} series={[{ values: [p.stage.size, ...curve.map((c) => c.equity)], color: "#7cc0f7", fill: true }, ...(p.target ? [{ values: [p.target, p.target], color: "#45dca4", dash: true }] : []), { values: [p.floor, p.floor], color: "#ff7f94", dash: true }]} />
      {sim && sim.rows.length > 0 && (
        <div>
          <div className="j-lb" style={{ marginBottom: 8 }}>Probabilité de passer l&apos;étape · Monte-Carlo sur tes vrais trades</div>
          {sim.mode === "R" ? (
            <div className="j-scroll"><table className="j-t">
              <thead><tr><th style={{ width: "28%" }}>Risque par trade</th><th className="r" style={{ width: "18%" }}>Objectif atteint</th><th className="r" style={{ width: "18%" }}>Compte cassé</th><th className="r" style={{ width: "18%" }}>Pas fini</th><th className="r" style={{ width: "18%" }}>Trades (médiane)</th></tr></thead>
              <tbody>{sim.rows.map((r) => (
                <tr key={r.riskPct} style={r === sim.best ? { background: "rgba(47,212,138,.07)" } : undefined}>
                  <td className="mo">{num(r.riskPct, 2)} %{r === sim.best ? <span className="j-up"> · meilleur</span> : ""}{(r.riskPct ?? 0) > a.riskMaxPct ? <span className="j-down"> · au-dessus de ta règle</span> : ""}</td>
                  <td className="r mo j-up">{num(r.pass * 100, 0)} %</td><td className="r mo j-down">{num(r.bust * 100, 0)} %</td><td className="r mo j-muted">{num(r.open * 100, 0)} %</td><td className="r mo j-muted">{r.medianTrades ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : (
            <div className="j-flex mo"><span className="j-up">Objectif {num(sim.rows[0].pass * 100, 0)} %</span><span className="j-down">Casse {num(sim.rows[0].bust * 100, 0)} %</span><span className="j-muted">Pas fini {num(sim.rows[0].open * 100, 0)} %</span></div>
          )}
          {sim.zeroEdge && <div className="j-note" style={{ marginTop: 6 }}>Sans avantage (même dispersion, moyenne ramenée à 0) : {num(sim.zeroEdge.pass * 100, 0)} % d&apos;objectif, {num(sim.zeroEdge.bust * 100, 0)} % de casse. L&apos;écart, c&apos;est ce que vaut ton avantage s&apos;il est réel. {sim.mode === "$" ? "Saisis le stop de tes trades : avec au moins 10 R, le tableau compare les risques par trade." : ""}</div>}
        </div>
      )}
      <div className="j-flex"><button className="j-btn" onClick={() => setEdit(true)}>Modifier</button><button className="j-btn danger" onClick={async () => { if (window.confirm(`Archiver le compte « ${a.label} » ? Ses trades restent dans la base mais n'apparaissent plus.`)) await act({ action: "account.archive", id: a.id }) }}>Archiver</button></div>
      {edit && <AccountModal initial={a} onClose={() => setEdit(false)} />}
    </section>
  )
}

export function AccountsView({ choose }: ViewProps & { choose: (id: string) => void }) {
  const { data } = useJ()
  const [create, setCreate] = useState(false)
  const accounts = data.accounts.filter((a) => !a.archived)
  const stats = accounts.map((a) => ({ a, s: summarize(enrich(data.trades.filter((t) => t.accountId === a.id))) }))
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-between"><p className="j-note" style={{ margin: 0 }}>Tes comptes prop firm et ton compte propre : progression de l&apos;étape, limites et comparaison.</p><button className="j-btn pri" onClick={() => setCreate(true)}>+ Nouveau compte</button></div>
      {!accounts.length ? <Empty>Aucun compte. Crée ton compte The5ers (Bootcamp, High Stakes), FTMO ou ton compte propre.</Empty> : (<>
        {accounts.length > 1 && (
          <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="j-scroll"><table className="j-t" style={{ minWidth: 820 }}>
              <thead><tr><th style={{ width: "28%" }}>Compte</th><th className="r" style={{ width: "10%" }}>Trades</th><th className="r" style={{ width: "10%" }}>Réussite</th><th className="r" style={{ width: "13%" }}>Par trade</th><th className="r" style={{ width: "13%" }}>R total</th><th className="r" style={{ width: "13%" }}>Net</th><th className="r" style={{ width: "13%" }}>Drawdown</th></tr></thead>
              <tbody>{stats.map(({ a, s }) => (
                <tr key={a.id} data-click onClick={() => choose(a.id)}>
                  <td><b>{a.label}</b> <span className="j-dim mo">#{a.login}</span></td><td className="r mo">{s.n}</td><td className="r mo">{pct(s.winRate)}</td><td className={`r mo ${tone(s.useR ? s.avgR : s.expectancy)}`}>{s.n ? perTrade(s) : "—"}</td><td className={`r mo ${tone(s.totalR)}`}>{rr(s.totalR, 1)}</td><td className={`r mo ${tone(s.net)}`}>{usd(s.net)}</td><td className="r mo j-down">{usd(-s.maxDD)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </section>
        )}
        {accounts.map((a) => <AccountCard key={a.id} a={a} trades={data.trades.filter((t) => t.accountId === a.id)} />)}
      </>)}
      {create && <AccountModal initial={null} onClose={() => setCreate(false)} />}
    </div>
  )
}
