"use client"

import { useMemo, useState } from "react"
import { localParts, numero, PROGRAMS, propProgress } from "@/lib/terminal/journal-calc"
import { passProbability } from "@/lib/terminal/quant-calc"
import { enrich, equity, summarize } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Empty, LineChart, Modal, num, pct, perTrade, pf, plain$, result, rr, tone, usd, useJ, type Account, type Trade } from "./ui"

type Form = { program: string; login: string; label: string; firm: string; size: string; maxLossPct: string; dailyLossPct: string; riskMaxPct: string; maxTradesPerDay: string; slRequired: boolean; stageIndex: number; stageFrom: string; stages: { name: string; size: string; target: string }[] }
const nb = (s: string) => { const x = parseFloat(s.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : NaN }
const court = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}K`.replace(".", ",") : String(n))
/** Réglages d'un programme. Le Bootcamp a ses propres montants par étape ; les autres gardent la même taille partout. */
const depuis = (k: string, size: string): Partial<Form> => { const p = PROGRAMS[k]; return { program: k, firm: p.firm, size: String(p.stages[0][1] || size), maxLossPct: String(p.maxLossPct), dailyLossPct: p.dailyLossPct ? String(p.dailyLossPct) : "", slRequired: p.slRequired, riskMaxPct: String(p.riskMaxPct), stageIndex: 0, stages: p.stages.map(([name, s, t]) => ({ name, size: String(s || size), target: String(t) })) } }

function AccountModal({ initial, onClose }: { initial: Account | null; onClose: () => void }) {
  const { act } = useJ()
  const [f, setF] = useState<Form>(() => initial
    ? { program: initial.program ?? "AUTRE", login: numero(initial.login), label: initial.label, firm: initial.firm ?? "", size: String(initial.stages[initial.stageIndex]?.size || initial.size), maxLossPct: String(initial.maxLossPct), dailyLossPct: initial.dailyLossPct ? String(initial.dailyLossPct) : "", riskMaxPct: String(initial.riskMaxPct), maxTradesPerDay: String(initial.maxTradesPerDay), slRequired: initial.slRequired, stageIndex: initial.stageIndex, stageFrom: initial.stageFrom?.slice(0, 10) ?? "", stages: initial.stages.map((s) => ({ name: s.name, size: String(s.size), target: String(s.target) })) }
    : { login: "", label: "", maxTradesPerDay: "5", stageFrom: "", ...depuis("BOOTCAMP", "5000") } as Form)
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const parEtape = (PROGRAMS[f.program]?.stages[0][1] ?? 0) > 0
  /** Changer la taille change toutes les étapes, sauf au Bootcamp où seule l'étape en cours bouge. */
  const taille = (v: string) => setF((x) => ({ ...x, size: v, stages: x.stages.map((s, i) => (parEtape && i !== x.stageIndex ? s : { ...s, size: v })) }))
  const etape = (i: number, p: Partial<Form["stages"][number]>) => setF((x) => { const stages = x.stages.map((s, j) => (j === i ? { ...s, ...p } : s)); return { ...x, stages, size: i === x.stageIndex && p.size !== undefined ? p.size : x.size } })
  const nom = `${(PROGRAMS[f.program]?.label ?? "Compte").replace("Challenge ", "")}${nb(f.size) > 0 ? ` ${court(nb(f.size))}` : ""}`
  const save = async () => {
    const pos = (v: string, n: string) => { const x = nb(v); if (!(x > 0)) throw new Error(`${n} : écris un nombre plus grand que zéro.`); return x }
    setErr(null)
    try {
      const account = {
        id: initial?.id, currency: initial?.currency ?? "USD", login: f.login.trim(), label: f.label.trim() || nom, firm: f.firm.trim() || null, program: f.program, size: pos(f.size, "Taille du compte"),
        maxLossPct: pos(f.maxLossPct, "Perte max"), dailyLossPct: f.dailyLossPct.trim() && nb(f.dailyLossPct) !== 0 ? pos(f.dailyLossPct, "Perte max du jour") : null, riskMaxPct: pos(f.riskMaxPct, "Risque max par trade"), maxTradesPerDay: Math.round(pos(f.maxTradesPerDay, "Trades max par jour")), slRequired: f.slRequired, stageIndex: f.stageIndex, stageFrom: f.stageFrom || null,
        stages: f.stages.map((s, i) => { const t = nb(s.target || "0"); if (!(t >= 0 && t <= 100)) throw new Error(`Objectif de « ${s.name} » : un nombre entre 0 et 100.`); return { name: s.name.trim() || `Étape ${i + 1}`, size: pos(s.size, `Capital de « ${s.name} »`), target: t } }),
      }
      setBusy(true); await act({ action: "account.save", account }); onClose()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Modal title={initial ? "Modifier le compte" : "Nouveau compte"} onClose={onClose}>
      <div className="j-form">
        <label><span>Programme</span><select value={f.program} onChange={(e) => setF((x) => ({ ...x, ...depuis(e.target.value, x.size) }))}>{!PROGRAMS[f.program] && <option value={f.program}>{f.program}</option>}{Object.entries(PROGRAMS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></label>
        <label><span>Taille du compte ($)</span><input inputMode="decimal" value={f.size} onChange={(e) => taille(e.target.value)} /></label>
        <label><span>Étape en cours</span><select value={f.stageIndex} onChange={(e) => { const i = +e.target.value; setF((x) => ({ ...x, stageIndex: i, size: x.stages[i]?.size ?? x.size })) }}>{f.stages.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>
        <label><span>Début de l&apos;étape</span><input type="date" value={f.stageFrom} onChange={(e) => set("stageFrom", e.target.value)} /></label>
        <label><span>Nom (facultatif)</span><input value={f.label} maxLength={80} onChange={(e) => set("label", e.target.value)} placeholder={nom} /></label>
        <label><span>Numéro de compte (facultatif)</span><input value={f.login} maxLength={40} onChange={(e) => set("login", e.target.value)} /></label>
      </div>
      <details className="j-plus" open={!!initial}>
        <summary>Règles et étapes du programme</summary>
        <div className="j-form" style={{ marginTop: 14 }}>
          <label><span>Société</span><input value={f.firm} maxLength={40} onChange={(e) => set("firm", e.target.value)} /></label>
          <label><span>Perte max (%)</span><input inputMode="decimal" value={f.maxLossPct} onChange={(e) => set("maxLossPct", e.target.value)} /></label>
          <label><span>Perte max du jour (%)</span><input inputMode="decimal" value={f.dailyLossPct} onChange={(e) => set("dailyLossPct", e.target.value)} placeholder="aucune" /></label>
          <label><span>Risque max par trade (%)</span><input inputMode="decimal" value={f.riskMaxPct} onChange={(e) => set("riskMaxPct", e.target.value)} /></label>
          <label><span>Trades max par jour</span><input inputMode="numeric" value={f.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", e.target.value)} /></label>
          <label><span>Stop obligatoire</span><select value={f.slRequired ? "1" : "0"} onChange={(e) => set("slRequired", e.target.value === "1")}><option value="1">Oui</option><option value="0">Non</option></select></label>
        </div>
        <div className="j-scroll" style={{ marginTop: 10 }}><table className="j-t">
          <thead><tr><th style={{ width: "50%" }}>Étape</th><th style={{ width: "25%" }}>Capital ($)</th><th style={{ width: "25%" }}>Objectif (%)</th></tr></thead>
          <tbody>{f.stages.map((s, i) => (
            <tr key={i}>
              <td><input aria-label={`Nom de l'étape ${i + 1}`} value={s.name} maxLength={60} onChange={(e) => etape(i, { name: e.target.value })} /></td>
              <td><input aria-label={`Capital de l'étape ${i + 1}`} inputMode="decimal" value={s.size} onChange={(e) => etape(i, { size: e.target.value })} /></td>
              <td><input aria-label={`Objectif de l'étape ${i + 1}`} inputMode="decimal" value={s.target} onChange={(e) => etape(i, { target: e.target.value })} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      </details>
      <div className="j-note">Perte max {f.maxLossPct || "—"} %{f.dailyLossPct ? `, ${f.dailyLossPct} % par jour` : ", pas de limite par jour"}, objectif {f.stages[f.stageIndex]?.target || "0"} %. Vérifie ces valeurs dans ton offre : la taille de position et les alertes en dépendent.</div>
      {err && <div className="j-err" role="alert">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>Annuler</button><button className="j-btn pri" disabled={busy} onClick={() => void save()}>{busy ? "Enregistrement…" : "Enregistrer"}</button></div>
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
        <div><div className="j-lb">{a.firm || "Compte"}{numero(a.login) ? ` · #${a.login}` : ""}</div><h2 style={{ margin: "4px 0 0", fontSize: 19 }}>{a.label}</h2><div className="j-sub">Étape {p.stage.index + 1}/{p.stage.count} : <b style={{ color: "var(--text)" }}>{p.stage.name}</b></div></div>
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
      <div className="j-flex"><button className="j-btn" onClick={() => setEdit(true)}>Modifier</button><button className="j-btn danger" onClick={async () => { if (window.confirm(`Archiver le compte « ${a.label} » ? Tu pourras le rouvrir en bas de cet écran.`)) await act({ action: "account.archive", id: a.id }) }}>Archiver</button></div>
      {edit && <AccountModal initial={a} onClose={() => setEdit(false)} />}
    </section>
  )
}

export function AccountsView({ choose }: ViewProps & { choose: (id: string) => void }) {
  const { data, act } = useJ(), archives = data.accounts.filter((a) => a.archived)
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
                  <td><b>{a.label}</b> {numero(a.login) && <span className="j-dim mo">#{a.login}</span>}</td><td className="r mo">{s.n}</td><td className="r mo">{pct(s.winRate)}</td><td className={`r mo ${tone(s.useR ? s.avgR : s.expectancy)}`}>{s.n ? perTrade(s) : "—"}</td><td className={`r mo ${tone(s.totalR)}`}>{rr(s.totalR, 1)}</td><td className={`r mo ${tone(s.net)}`}>{usd(s.net)}</td><td className="r mo j-down">{usd(-s.maxDD)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </section>
        )}
        {accounts.map((a) => <AccountCard key={a.id} a={a} trades={data.trades.filter((t) => t.accountId === a.id)} />)}
      </>)}
      {archives.length > 0 && <section className="j-card"><div className="j-lb">Comptes archivés</div>{archives.map((a) => <div key={a.id} className="pa-faute"><span>{a.label}<small>{[a.firm, numero(a.login) && `#${a.login}`].filter(Boolean).join(" · ")}</small></span><button className="j-btn sm" onClick={() => void act({ action: "account.restore", id: a.id }).catch((e: Error) => alert(e.message))}>Rouvrir</button></div>)}</section>}
      {create && <AccountModal initial={null} onClose={() => setCreate(false)} />}
    </div>
  )
}
