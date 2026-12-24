"use client"

import { useMemo, useState } from "react"
import { cartesian, MAX_GRID, paramsLabel, ROBOT_MARKETS, STRATEGIES, strategyOf, UNIVERSES, type Params, type ParamDef } from "@/lib/terminal/lab/strategies"
import { Card, ErrorBox, fmt, fmtSigned, heat, Kpi, LineChart, Loading, Markdown, Pill, postJson, Spark, Tabs, tone, useApi } from "./ui"

// ─── Types des réponses ─────────────────────────────────────────────────────
type Period = { from: string | null; to: string | null; years: number | null; sharpe: number | null; trades: number; r_trade: number | null; hit: number | null; r_total: number | null; r_month: number | null; max_dd: number | null; neg_months: number | null }
type Result = { params: Params; is: Period; h1: Period; h2: Period; oos?: Period; dsr: number | null; sr_luck: number | null; stable_halves: boolean; per_market: { market: string; trades_is: number; r_trade_is: number | null; r_total_is: number | null; trades_oos?: number; r_trade_oos?: number | null; r_total_oos?: number | null }[]; curve: [string, number][] }
type RunOut = { strategy: string; strategy_name: string; universe: string; mode: "is" | "oos"; markets: string[]; results: Result[]; summary: { n: number; share_positive: number | null; median_sharpe: number | null; stable_group: boolean }; seconds: number }
type Job = { id: string; createdAt: string; status: "queued" | "running" | "done" | "error"; strategy: string; universe: string; markets?: string[]; grid: Params[]; mode: "is" | "oos"; trialsBefore: number; error?: string | null; seconds?: number; summary?: RunOut["summary"]; best?: { label: string; sharpe: number | null } | null }
type Promoted = { id: string; market: string; strategy: string; params: Params; at: string; note: string }
type LabState = { jobs: Job[]; trials: { prior: number; lab: number; total: number }; promoted: Promoted[]; config: { ready: boolean; repo: string; missing: string[] } }
type Research = {
  variants: { v: string; fam: string; rule: string; cls: string; cfg: string; name: string; years: number | null; sr: number | null; h1: number | null; h2: number | null; n: number | null; ok: boolean; testable: boolean }[]
  candidates: { v: string; name: string; strict: boolean; dsr: number | null; sr_is: number | null; sr_oos: number | null; r_month: number | null; max_dd: number | null; neg_months: number | null; corr_robot: number | null; period: string; curve?: [string, number][] }[]
  trials: { prior: number; var_sr_daily: number }
  robot: { r_month: number; r_trade: number; max_dd: number; neg_months: number; trades: number; period: string; note: string }
  versions: Record<string, { title: string; is_end: string }>
  reports: Record<string, string>
}

const API = "/api/terminal/lab"
const sr = (v: number | null | undefined) => (v == null ? "—" : fmtSigned(v, 2))
const pc = (v: number | null | undefined, d = 0) => (v == null ? "—" : `${fmt(v * 100, d)} %`)
const R = (v: number | null | undefined, d = 3) => (v == null ? "—" : `${fmtSigned(v, d)} R`)
const uniLabel = (id: string) => UNIVERSES.find((u) => u.id === id)?.label ?? id
const STATUS: Record<Job["status"], [string, "up" | "down" | "amber" | undefined]> = { queued: ["en attente", "amber"], running: ["en cours", "amber"], done: ["terminé", "up"], error: ["erreur", "down"] }

/** Réglages envoyés par l'atelier pour ouvrir « Nouveau test » déjà rempli. */
export type LabPrefill = { sid: string; markets: string[]; choices: Record<string, (number | string | boolean)[]> }

export function LabPanel({ prefill }: { prefill?: LabPrefill | null }) {
  const [tab, setTab] = useState<"hist" | "new" | "runs">(prefill ? "new" : "hist")
  const [open, setOpen] = useState<string | null>(null)
  const st = useApi<LabState>(API, 15_000)
  const busy = st.data?.jobs.some((j) => j.status === "queued" || j.status === "running")
  return (
    <div className="t-pad">
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <Tabs value={tab} options={[["hist", "Historique de recherche"], ["new", "Nouveau test"], ["runs", `Mes tests${st.data?.jobs.length ? ` (${st.data.jobs.length})` : ""}`]]} onChange={setTab} />
        {st.data && <span className="t-muted">Essais au total : <b className="t-amber">{st.data.trials.total}</b> <span className="t-dim">({st.data.trials.prior} de la recherche + {st.data.trials.lab} du labo)</span>{busy ? <span className="t-amber"> · test en cours…</span> : null}</span>}
      </div>
      {st.data && !st.data.config.ready && (
        <div className="t-err" style={{ margin: "8px 0" }}>
          Le labo n&apos;est pas encore relié à GitHub : il manque {st.data.config.missing.join(", ")} dans Vercel. L&apos;historique fonctionne déjà ; les nouveaux tests seront lancés une fois la configuration faite (voir lab/README.md).
        </div>
      )}
      <div style={{ marginTop: 8 }}>
        {tab === "hist" && <HistoryTab />}
        {tab === "new" && <NewTestTab prefill={prefill} state={st.data} onLaunched={(id) => { setOpen(id); setTab("runs"); st.reload() }} />}
        {tab === "runs" && <RunsTab state={st.data} error={st.error} open={open} setOpen={setOpen} reload={st.reload} />}
      </div>
    </div>
  )
}

// ─── Historique de recherche (v12 à v15) ───────────────────────────────────
function HistoryTab() {
  const { data, error } = useApi<Research>("/api/terminal/data/research")
  const [v, setV] = useState("tous")
  const [fam, setFam] = useState("toutes")
  const [q, setQ] = useState("")
  const [okOnly, setOkOnly] = useState(false)
  const [rep, setRep] = useState("v19")
  const fams = useMemo(() => [...new Set((data?.variants ?? []).map((x) => x.fam))].sort(), [data])
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Historique de recherche…" />
  const rows = data.variants.filter((x) => (v === "tous" || x.v === v) && (fam === "toutes" || x.fam === fam) && (!okOnly || x.ok) && (!q || x.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => (b.sr ?? -9) - (a.sr ?? -9))
  const cands = data.candidates.slice().sort((a, b) => (b.r_month ?? -9) - (a.r_month ?? -9))
  return (
    <>
      <div className="t-kpis">
        <Kpi label="Variantes testées" value={data.variants.length} sub="v12 à v19 (règles fixées avant les résultats)" />
        <Kpi label="Retenues sur la conception" value={data.variants.filter((x) => x.ok).length} sub="gagnantes sur les deux moitiés" />
        <Kpi label="Candidats ouverts sur 2018-2026" value={data.candidates.length} />
        <Kpi label="Passent le filtre anti-chance" value={data.candidates.filter((c) => c.strict).length} cls={data.candidates.some((c) => c.strict) ? "t-up" : "t-down"} sub="Sharpe dégonflé ≥ 0,95" />
        <Kpi label={`Robot, ${data.robot.period}`} value={`${fmt(data.robot.r_month, 2)} R / mois`} sub={`${fmtSigned(data.robot.r_trade, 3)} R / trade · pire baisse ${fmt(data.robot.max_dd, 1)} R`} />
      </div>
      <p className="t-dim" style={{ marginTop: 6 }}>{data.robot.note} Conclusion des recherches v12 à v19 (audit v15 compris) : aucune stratégie retenue ne bat le robot, et 2018-2026 a déjà été regardé ; un nouveau résultat sur ces années reste exploratoire.</p>

      <div className="t-h">Candidats (classés par R par mois à risque égal au robot)</div>
      <table className="t-table">
        <thead><tr><th className="l">Version</th><th className="l">Candidat</th><th>Sharpe conception</th><th>Sharpe 2018-26</th><th>Sharpe dégonflé</th><th>R / mois</th><th>Pire baisse</th><th>Mois négatifs</th><th>Corr. robot</th><th>Courbe (10 % de vol.)</th></tr></thead>
        <tbody>
          {cands.map((c) => (
            <tr key={c.v + c.name}>
              <td className="l t-muted">{c.v}</td><td className="l" style={{ whiteSpace: "normal", minWidth: 260 }}>{c.name} {c.strict && <Pill tone="up">retenu strict</Pill>}</td>
              <td>{sr(c.sr_is)}</td><td className={tone(c.sr_oos)}>{sr(c.sr_oos)}</td><td className={(c.dsr ?? 0) >= 0.95 ? "t-up" : "t-muted"}>{c.dsr == null ? "—" : fmt(c.dsr, 2)}</td>
              <td className={(c.r_month ?? 0) >= data.robot.r_month ? "t-up" : ""}>{c.r_month == null ? "—" : fmt(c.r_month, 2)}</td><td>{c.max_dd == null ? "—" : `${fmt(c.max_dd, 1)} R`}</td><td>{pc(c.neg_months)}</td><td>{c.corr_robot == null ? "—" : fmt(c.corr_robot, 2)}</td>
              <td>{c.curve ? <Spark data={c.curve.map((p) => p[1])} w={110} /> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="t-h">Toutes les variantes ({rows.length})</div>
      <div className="t-row" style={{ marginBottom: 6 }}>
        <select className="t-btn" value={v} onChange={(e) => setV(e.target.value)}><option value="tous">Toutes versions</option>{Object.keys(data.versions).map((k) => <option key={k} value={k}>{k}</option>)}</select>
        <select className="t-btn" value={fam} onChange={(e) => setFam(e.target.value)}><option value="toutes">Toutes familles</option>{fams.map((f) => <option key={f} value={f}>{f}</option>)}</select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher (règle, classe, réglage)" style={{ minWidth: 220 }} />
        <label className="t-muted"><input type="checkbox" checked={okOnly} onChange={(e) => setOkOnly(e.target.checked)} /> retenues seulement</label>
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Variante</th><th className="l">Famille</th><th>Années</th><th>Sharpe</th><th>Avant 2009</th><th>2009-2017</th><th>Trades / op.</th><th className="l">Retenue</th></tr></thead>
        <tbody>
          {rows.slice(0, 300).map((x) => (
            <tr key={x.v + x.name}>
              <td className="l"><span className="t-dim">{x.v} </span>{x.name}</td><td className="l t-muted">{x.fam}</td><td>{fmt(x.years, 1)}</td>
              <td style={{ background: heat(x.sr, 1.2) }}>{sr(x.sr)}</td><td className={tone(x.h1)}>{sr(x.h1)}</td><td className={tone(x.h2)}>{sr(x.h2)}</td><td>{x.n ?? "—"}</td>
              <td className="l">{x.ok ? <Pill tone="up">oui</Pill> : x.testable ? <span className="t-dim">non</span> : <span className="t-dim">trop court</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 300 && <p className="t-dim">300 premières lignes affichées ; affine les filtres.</p>}

      <div className="t-h">Rapports</div>
      <Tabs value={rep} options={Object.keys(data.reports).map((k) => [k, k === "v15" ? "Audit v15" : k === "v16" ? "v16 ICT intraday" : k === "v17" ? "v17 bilan complet" : k === "v18" ? "v18 audit du robot" : k === "v19" ? "v19 diversification" : k] as [string, string])} onChange={setRep} />
      <div className="t-box t-md" style={{ marginTop: 6 }}><Markdown text={data.reports[rep] ?? ""} /></div>
    </>
  )
}

// ─── Nouveau test ──────────────────────────────────────────────────────────
function valuesFor(d: ParamDef, raw: string): (number | string | boolean)[] {
  if (d.type === "bool" || d.type === "choice") return []
  return [...new Set(raw.split(/[\s;]+/).map((x) => Number(x.replace(",", "."))).filter((x) => Number.isFinite(x)))]
}

function NewTestTab({ state, onLaunched, prefill }: { prefill?: LabPrefill | null; state: LabState | null; onLaunched: (id: string) => void }) {
  const [sid, setSid] = useState(prefill && strategyOf(prefill.sid) ? prefill.sid : "rsi2")
  const [universe, setUniverse] = useState("robot")
  const [markets, setMarkets] = useState<string[]>(prefill?.markets ?? [])
  const s = strategyOf(sid)!
  const init = (st = s) => Object.fromEntries(st.params.map((d) => [d.key, d.type === "int" || d.type === "float" ? d.defaults.join(" ") : JSON.stringify(d.defaults)]))
  const [raw, setRaw] = useState<Record<string, string>>(() => ({ ...init(), ...Object.fromEntries(Object.entries(prefill?.choices ?? {}).filter(([k]) => s.params.some((d) => d.key === k)).map(([k, v]) => [k, typeof v[0] === "number" ? v.join(" ") : JSON.stringify(v)])) }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const choices: Record<string, (number | string | boolean)[]> = Object.fromEntries(s.params.map((d) => [d.key, d.type === "int" || d.type === "float" ? valuesFor(d, raw[d.key] ?? "") : (JSON.parse(raw[d.key] || "[]") as (string | boolean)[])]))
  const grid = Object.values(choices).some((v) => !v.length) ? [] : cartesian(choices)
  const total = state?.trials.total ?? 678
  const pick = (id: string) => { const st = strategyOf(id)!; setSid(id); setRaw(init(st)); setErr(null) }
  const toggle = (k: string, v: string | boolean) => {
    const cur = JSON.parse(raw[k] || "[]") as (string | boolean)[]
    setRaw({ ...raw, [k]: JSON.stringify(cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]) })
  }
  const launch = async () => {
    setBusy(true); setErr(null)
    try {
      const r = await postJson<{ job: Job }>(API, { action: "run", strategy: sid, universe, markets: universe === "robot" && markets.length ? markets : undefined, grid, mode: "is" })
      onLaunched(r.job.id)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const families = [...new Set(STRATEGIES.map((x) => x.family))]
  return (
    <div className="t-grid2" style={{ alignItems: "start" }}>
      <Card title="Stratégie et marchés">
        <div className="t-form">
          <label>Stratégie
            <select value={sid} onChange={(e) => pick(e.target.value)}>
              {families.map((f) => <optgroup key={f} label={f}>{STRATEGIES.filter((x) => x.family === f).map((x) => <option key={x.id} value={x.id}>{x.name}{x.bot ? " · existe dans le robot" : ""}</option>)}</optgroup>)}
            </select>
          </label>
          <label>Univers
            <select value={universe} onChange={(e) => { setUniverse(e.target.value); setMarkets([]) }}>{UNIVERSES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
          </label>
        </div>
        <p className="t-muted" style={{ marginTop: 6 }}>{s.help}</p>
        <p className="t-dim">{UNIVERSES.find((u) => u.id === universe)?.help}</p>
        {universe === "robot" && (
          <>
            <div className="t-label" style={{ marginTop: 6 }}>Marchés (aucun coché = les 14)</div>
            <div className="t-row" style={{ gap: 4 }}>
              {ROBOT_MARKETS.map((m) => <button key={m} className="t-btn" data-on={markets.includes(m) ? "1" : "0"} onClick={() => setMarkets(markets.includes(m) ? markets.filter((x) => x !== m) : [...markets, m])}>{m}</button>)}
            </div>
            {markets.length > 0 && <p className="t-dim">Choisir les marchés un par un multiplie les occasions de trouver un résultat par hasard : la recherche appliquait chaque règle à toute une classe.</p>}
          </>
        )}
      </Card>
      <Card title="Réglages à tester" sub={`${grid.length} combinaison${grid.length > 1 ? "s" : ""}`}>
        {s.params.map((d) => (
          <div key={d.key} style={{ marginBottom: 8 }}>
            <div className="t-label">{d.label}</div>
            {d.type === "int" || d.type === "float" ? (
              <>
                <input value={raw[d.key] ?? ""} onChange={(e) => setRaw({ ...raw, [d.key]: e.target.value })} style={{ width: "100%" }} />
                <div className="t-dim" style={{ fontSize: 10.5 }}>valeurs séparées par des espaces · de {String(d.min).replace(".", ",")} à {String(d.max).replace(".", ",")}, pas de {String(d.step).replace(".", ",")}</div>
              </>
            ) : (
              <div className="t-row" style={{ gap: 4 }}>
                {(d.type === "bool" ? [{ value: true, label: "oui" }, { value: false, label: "non" }] : (d as Extract<ParamDef, { type: "choice" }>).options as { value: string | boolean; label: string }[]).map((o) => (
                  <button key={String(o.value)} className="t-btn" data-on={(JSON.parse(raw[d.key] || "[]") as unknown[]).includes(o.value) ? "1" : "0"} onClick={() => toggle(d.key, o.value)}>{o.label}</button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="t-box" style={{ marginTop: 6 }}>
          Chaque réglage compte comme un essai : le total passera de <b>{total}</b> à <b className="t-amber">{total + grid.length}</b>, et le Sharpe à battre pour écarter le hasard monte avec.
          Seule la période de conception (jusqu&apos;à 2017) est calculée ; 2018-2026 s&apos;ouvre ensuite une fois, pour un réglage figé.
        </div>
        {grid.length > MAX_GRID && <p className="t-down">{MAX_GRID} combinaisons au plus par test.</p>}
        {err && <ErrorBox error={err} />}
        <button className="t-btn primary" style={{ marginTop: 8 }} disabled={busy || !grid.length || grid.length > MAX_GRID} onClick={launch}>{busy ? "Lancement…" : `Lancer ${grid.length} réglage${grid.length > 1 ? "s" : ""} (≈ 1 à 2 min)`}</button>
      </Card>
    </div>
  )
}

// ─── Mes tests ─────────────────────────────────────────────────────────────
function RunsTab({ state, error, open, setOpen, reload }: { state: LabState | null; error: string | null; open: string | null; setOpen: (id: string | null) => void; reload: () => void }) {
  if (error) return <ErrorBox error={error} />
  if (!state) return <Loading />
  const remove = async (pid: string) => { if (confirm("Ne plus suivre cette règle ?")) { await postJson(API, { action: "unpromote", id: pid }).catch(() => null); reload() } }
  const followed = state.promoted.length > 0 && (
    <>
      <div className="t-h">Règles suivies par le robot (test sans argent)</div>
      <table className="t-table" style={{ marginBottom: 10 }}>
        <tbody>
          {state.promoted.map((p) => (
            <tr key={p.id}><td className="l t-amber">{p.market}</td><td className="l">{strategyOf(p.strategy)?.name} · {paramsLabel(p.strategy, p.params)}</td><td className="t-muted">depuis le {new Date(p.at).toLocaleDateString("fr-FR")}</td><td><button className="t-btn danger" onClick={() => remove(p.id)}>Retirer</button></td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
  if (!state.jobs.length) return <>{followed}<p className="t-msg">Aucun test pour l&apos;instant : lance-en un depuis « Nouveau test ».</p></>
  return (
    <>
      {followed}
      <table className="t-table">
        <thead><tr><th className="l">Lancé le</th><th className="l">Stratégie</th><th className="l">Univers</th><th>Réglages</th><th className="l">Période</th><th className="l">État</th><th>Meilleur Sharpe</th><th>Groupe stable</th></tr></thead>
        <tbody>
          {state.jobs.map((j) => (
            <tr key={j.id} data-click onClick={() => setOpen(open === j.id ? null : j.id)} style={open === j.id ? { outline: "1px solid var(--t-amber)" } : undefined}>
              <td className="l">{new Date(j.createdAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
              <td className="l">{strategyOf(j.strategy)?.name ?? j.strategy}</td><td className="l t-muted">{uniLabel(j.universe)}{j.markets?.length ? ` · ${j.markets.join(", ")}` : ""}</td>
              <td>{j.grid.length}</td><td className="l">{j.mode === "oos" ? <Pill tone="amber">2018-2026</Pill> : "conception"}</td>
              <td className="l"><Pill tone={STATUS[j.status][1]}>{STATUS[j.status][0]}</Pill>{j.error ? <span className="t-down" title={j.error}> {j.error.slice(0, 60)}</span> : null}</td>
              <td>{sr(j.best?.sharpe)}</td><td>{j.summary ? (j.summary.stable_group ? <Pill tone="up">oui</Pill> : <span className="t-dim">non</span>) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && <JobDetail id={open} promoted={state.promoted} reload={reload} />}
    </>
  )
}

function JobDetail({ id, promoted, reload }: { id: string; promoted: Promoted[]; reload: () => void }) {
  const { data, error, reload: again } = useApi<{ job: Job; result: RunOut | null }>(`${API}?id=${id}`, 10_000)
  const [sel, setSel] = useState(0)
  const [msg, setMsg] = useState<string | null>(null)
  const [market, setMarket] = useState("")
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const { job, result } = data
  if (job.status === "error") {
    return (
      <div className="t-err" style={{ marginTop: 8 }}>
        {job.error}
        {<div><button className="t-btn" style={{ marginTop: 6 }} onClick={async () => { try { await postJson(API, { action: "retry", id }); again(); reload() } catch (e) { setMsg((e as Error).message) } }}>Relancer</button></div>}
        {msg && <div>{msg}</div>}
      </div>
    )
  }
  if (!result) return <Loading text={job.status === "running" ? "Calcul en cours sur GitHub Actions…" : "En attente d'une machine GitHub (1 à 2 minutes)…"} />
  const rows = result.results
  const r = rows[Math.min(sel, rows.length - 1)]
  const s = strategyOf(result.strategy)
  const canPromote = !!s?.bot && result.universe === "robot"
  const oos = async () => {
    if (!confirm("Ouvrir 2018-2026 pour ce réglage ? Une seule fois : on ne pourra plus le rouvrir ni changer de réglage après coup.")) return
    try { await postJson(API, { action: "run", strategy: result.strategy, universe: result.universe, markets: job.markets, grid: [r.params], mode: "oos" }); setMsg("Ouverture de 2018-2026 lancée : voir la liste des tests."); reload() } catch (e) { setMsg((e as Error).message) }
  }
  const promote = async () => {
    try { await postJson(API, { action: "promote", jobId: id, strategy: result.strategy, params: r.params, market }); setMsg(`Règle suivie par le robot (test sans argent) sur ${market}.`); reload() } catch (e) { setMsg((e as Error).message) }
  }
  return (
    <div style={{ marginTop: 10 }}>
      <div className="t-h">{result.strategy_name} · {uniLabel(result.universe)} · {result.markets.length} marchés · {result.seconds} s</div>
      {result.mode === "is" && (
        <p className="t-muted">
          Groupe de {result.summary.n} réglage{result.summary.n > 1 ? "s" : ""} : {pc(result.summary.share_positive)} gagnants, Sharpe médian {sr(result.summary.median_sharpe)} →{" "}
          {result.summary.stable_group ? <Pill tone="up">groupe stable</Pill> : <Pill tone="down">groupe instable</Pill>}. La recherche ne retenait que les groupes stables (au moins la moitié des réglages gagnants, médiane positive).
        </p>
      )}
      <table className="t-table">
        <thead><tr><th className="l">Réglage</th><th>Sharpe conception</th><th>Avant 2009</th><th>2009-2017</th>{result.mode === "oos" && <th>Sharpe 2018-26</th>}<th>Trades</th><th>R / trade</th><th>R / mois</th><th>Pire baisse</th><th>Sharpe dégonflé</th><th>Seuil du hasard</th></tr></thead>
        <tbody>
          {rows.map((x, k) => (
            <tr key={k} data-click onClick={() => setSel(k)} style={k === sel ? { outline: "1px solid var(--t-amber)" } : undefined}>
              <td className="l">{paramsLabel(result.strategy, x.params)} {x.stable_halves && (x.is.sharpe ?? 0) > 0 ? <Pill tone="up">2 moitiés +</Pill> : null}</td>
              <td style={{ background: heat(x.is.sharpe, 1.2) }}>{sr(x.is.sharpe)}</td><td className={tone(x.h1.sharpe)}>{sr(x.h1.sharpe)}</td><td className={tone(x.h2.sharpe)}>{sr(x.h2.sharpe)}</td>
              {result.mode === "oos" && <td className={tone(x.oos?.sharpe)}>{sr(x.oos?.sharpe)}</td>}
              <td>{x.is.trades}</td><td className={tone(x.is.r_trade)}>{R(x.is.r_trade)}</td><td className={tone(x.is.r_month)}>{R(x.is.r_month, 2)}</td><td>{x.is.max_dd == null ? "—" : `${fmt(x.is.max_dd, 1)} R`}</td>
              <td className={(x.dsr ?? 0) >= 0.95 ? "t-up" : "t-muted"}>{x.dsr == null ? "—" : fmt(x.dsr, 2)}</td><td className="t-muted">{sr(x.sr_luck)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">Sharpe dégonflé : probabilité que le vrai Sharpe dépasse le meilleur résultat attendu du seul hasard, compte tenu de tous les essais faits jusqu&apos;ici ({job.trialsBefore} avant ce test). La recherche exigeait au moins 0,95.</p>

      <div className="t-grid2" style={{ marginTop: 8 }}>
        <Card title={`R cumulés · ${paramsLabel(result.strategy, r.params)}`} sub={result.mode === "oos" ? "conception puis 2018-2026" : "période de conception"}>
          <LineChart series={[{ name: "R cumulés", color: "#f5a623", points: r.curve.map(([d, v]) => ({ date: `${d}-28`, value: v })) }]} h={160} zero />
          {r.oos && (
            <table className="t-table" style={{ marginTop: 6 }}><tbody>
              <tr><td className="l">2018-2026 : Sharpe</td><td className={tone(r.oos.sharpe)}>{sr(r.oos.sharpe)}</td><td className="l">R / trade</td><td className={tone(r.oos.r_trade)}>{R(r.oos.r_trade)}</td></tr>
              <tr><td className="l">Trades</td><td>{r.oos.trades}</td><td className="l">R / mois</td><td className={tone(r.oos.r_month)}>{R(r.oos.r_month, 2)}</td></tr>
            </tbody></table>
          )}
          {r.oos && <p className="t-dim">2018-2026 a déjà été regardé par les recherches précédentes : résultat exploratoire. La vraie validation, ce sont les mois à venir en test sans argent.</p>}
        </Card>
        <Card title="Par marché">
          <table className="t-table">
            <thead><tr><th className="l">Marché</th><th>Trades</th><th>R / trade</th><th>Total</th>{r.oos && <><th>2018-26 : R / trade</th><th>Total</th></>}</tr></thead>
            <tbody>
              {r.per_market.map((m) => (
                <tr key={m.market}><td className="l t-amber">{m.market}</td><td>{m.trades_is}</td><td className={tone(m.r_trade_is)}>{R(m.r_trade_is)}</td><td className={tone(m.r_total_is)}>{m.r_total_is == null ? "—" : fmtSigned(m.r_total_is, 1)}</td>
                  {r.oos && <><td className={tone(m.r_trade_oos)}>{R(m.r_trade_oos)}</td><td className={tone(m.r_total_oos)}>{m.r_total_oos == null ? "—" : fmtSigned(m.r_total_oos, 1)}</td></>}</tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="t-row" style={{ marginTop: 10 }}>
        {result.mode === "is" && <button className="t-btn" onClick={oos}>Ouvrir 2018-2026 pour ce réglage (une seule fois)</button>}
        {canPromote && (
          <>
            <select className="t-btn" value={market} onChange={(e) => setMarket(e.target.value)}>
              <option value="">Marché à suivre…</option>{r.per_market.map((m) => <option key={m.market} value={m.market}>{m.market}</option>)}
            </select>
            <button className="t-btn" disabled={!market} onClick={promote}>Suivre en test sans argent</button>
          </>
        )}
        {msg && <span className="t-amber">{msg}</span>}
      </div>
      {canPromote && <p className="t-dim">Une règle suivie n&apos;est jamais exécutée : elle apparaît à part dans Robot, onglet Règles, avec son rejeu et ses résultats depuis la promotion. {promoted.length ? `${promoted.length} règle(s) déjà suivie(s).` : ""}</p>}
    </div>
  )
}
