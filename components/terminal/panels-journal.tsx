"use client"

import { useEffect, useMemo, useState } from "react"
import { computeStats, detectFlags, EMOTIONS, localParts, MISTAKES, netOf, PROGRAMS, propProgress, readiness, riskAmount, rMultiple, type AccountLike, type TradeLike } from "@/lib/terminal/journal-calc"
import { ErrorBox, fmt, fmtSigned, Gauge, Kpi, Loading, money, postJson, Spark, Tabs, tone, useApi } from "./ui"

type Account = AccountLike & { id: string; login: string; label: string; firm: string | null; program: string | null; currency: string; size: number }
type Trade = TradeLike & { id: string; ticket: string; openTime: string; closeTime: string | null; emotionAfter: string | null; confidence: number | null; tags: string | null; notes: string | null; checklist: string[]; mistakes: string[] }
type Review = { kind: "day" | "week"; date: string; plan: string | null; recap: string | null; good: string | null; fix: string | null; mood: number | null }
type WarRoom = { date: string; session: string; sleepScore: number | null; focusScore: number | null; stressScore: number | null; decision: string | null }
type Journal = { accounts: Account[]; accountId: string | null; trades: Trade[]; reviews: Review[]; warRoom: WarRoom[] }

const ACC_KEY = "ttb-terminal-account"

/** Données du journal partagées entre les panneaux (rechargées quand un panneau modifie quelque chose). */
function useJournal() {
  const [acc, setAcc] = useState<string>("")
  useEffect(() => { setAcc(localStorage.getItem(ACC_KEY) ?? "") }, [])
  const api = useApi<Journal>(`/api/terminal/journal${acc ? `?account=${acc}` : ""}`)
  const { reload } = api
  useEffect(() => {
    const h = () => reload()
    window.addEventListener("ttb-journal", h)
    return () => window.removeEventListener("ttb-journal", h)
  }, [reload])
  const choose = (id: string) => { localStorage.setItem(ACC_KEY, id); setAcc(id) }
  const account = api.data?.accounts.find((a) => a.id === api.data?.accountId) ?? null
  return { ...api, account, choose }
}
const changed = () => window.dispatchEvent(new Event("ttb-journal"))
const action = async (body: Record<string, unknown>) => { const r = await postJson("/api/terminal/journal", body); changed(); return r }

function AccountBar({ j, extra }: { j: ReturnType<typeof useJournal>; extra?: React.ReactNode }) {
  const [edit, setEdit] = useState<Account | "new" | null>(null)
  return (
    <div className="t-bar">
      {j.data && j.data.accounts.length > 0 && (
        <select value={j.data.accountId ?? ""} onChange={(e) => j.choose(e.target.value)}>
          {j.data.accounts.map((a) => <option key={a.id} value={a.id}>{a.label} · {a.login}</option>)}
        </select>
      )}
      {j.account && <button className="t-btn" onClick={() => setEdit(j.account)}>Compte</button>}
      <button className="t-btn" onClick={() => setEdit("new")}>+ Compte</button>
      {extra}
      {edit && <AccountModal initial={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function AccountModal({ initial, onClose }: { initial: Account | null; onClose: () => void }) {
  const [a, setA] = useState(() => initial ?? { id: "", login: "", label: "", firm: "The5ers", program: "BOOTCAMP", currency: "USD", size: 5000, stageIndex: 0, stages: PROGRAMS.BOOTCAMP.stages.map(([name, size, target]) => ({ name, size, target })), stageFrom: null, maxLossPct: 5, dailyLossPct: null, riskMaxPct: 2, maxTradesPerDay: 5, slRequired: true })
  const [err, setErr] = useState<string | null>(null)
  const applyProgram = (k: string) => {
    const p = PROGRAMS[k]
    setA((x) => ({ ...x, program: k, firm: p.firm || x.firm, maxLossPct: p.maxLossPct, dailyLossPct: p.dailyLossPct, slRequired: p.slRequired, riskMaxPct: p.riskMaxPct, stageIndex: 0, stages: p.stages.map(([name, size, target]) => ({ name, size: size || x.size, target })) }))
  }
  const set = (k: string, v: unknown) => setA((x) => ({ ...x, [k]: v }))
  const save = async () => {
    try {
      const stage = a.stages[a.stageIndex]
      await action({ action: "account.save", account: { ...a, id: a.id || undefined, size: stage?.size || a.size, dailyLossPct: a.dailyLossPct || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-h">{initial ? "Modifier le compte" : "Nouveau compte de trading"}</div>
        <div className="t-form">
          <label>Programme<select value={a.program ?? ""} onChange={(e) => applyProgram(e.target.value)}>{Object.entries(PROGRAMS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></label>
          <label>Numéro de compte<input value={a.login} onChange={(e) => set("login", e.target.value)} /></label>
          <label>Nom<input value={a.label} onChange={(e) => set("label", e.target.value)} placeholder="Bootcamp 20K (5K)" /></label>
          <label>Société<input value={a.firm ?? ""} onChange={(e) => set("firm", e.target.value)} /></label>
          <label>Perte max (% du capital)<input type="number" value={a.maxLossPct} onChange={(e) => set("maxLossPct", +e.target.value)} /></label>
          <label>Perte max du jour (%, vide = aucune)<input type="number" value={a.dailyLossPct ?? ""} onChange={(e) => set("dailyLossPct", e.target.value ? +e.target.value : null)} /></label>
          <label>Risque max par trade (%)<input type="number" step="0.1" value={a.riskMaxPct} onChange={(e) => set("riskMaxPct", +e.target.value)} /></label>
          <label>Trades max par jour<input type="number" value={a.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", +e.target.value)} /></label>
          <label>Stop loss obligatoire<select value={a.slRequired ? "1" : "0"} onChange={(e) => set("slRequired", e.target.value === "1")}><option value="1">Oui</option><option value="0">Non</option></select></label>
          <label>Étape en cours<select value={a.stageIndex} onChange={(e) => set("stageIndex", +e.target.value)}>{a.stages.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>
          <label>Début de l&apos;étape (vide = tout l&apos;historique)<input type="date" value={a.stageFrom?.slice(0, 10) ?? ""} onChange={(e) => set("stageFrom", e.target.value || null)} /></label>
        </div>
        <div className="t-h">Étapes</div>
        <table className="t-table">
          <thead><tr><th className="l">Étape</th><th>Capital ($)</th><th>Objectif (%)</th></tr></thead>
          <tbody>
            {a.stages.map((s, i) => (
              <tr key={i}>
                <td className="l"><input value={s.name} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ width: 160 }} /></td>
                <td><input type="number" value={s.size} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, size: +e.target.value } : x)))} /></td>
                <td><input type="number" value={s.target} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, target: +e.target.value } : x)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="t-muted">Valeurs du programme à vérifier selon ton offre exacte.</p>
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
          <button className="t-btn" onClick={onClose}>Annuler</button>
          <button className="t-btn primary" onClick={save} disabled={!a.login || !a.label}>Enregistrer</button>
        </div>
      </div>
    </div>
  )
}

function ImportModal({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const [format, setFormat] = useState<"paste" | "csv">("paste")
  const [text, setText] = useState("")
  const [res, setRes] = useState<{ found: number; added: number; duplicates: number; expected: number | null; skipped: number } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const run = async () => {
    setErr(null)
    try { setRes((await action({ action: "trades.import", accountId, text, format, tz: "Europe/Paris" })) as NonNullable<typeof res>) } catch (e) { setErr((e as Error).message) }
  }
  const file = async (f: File | undefined) => { if (f) { setText(await f.text()); setFormat("csv") } }
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-h">Importer des trades</div>
        <div className="t-row" style={{ marginBottom: 6 }}>
          <Tabs value={format} options={[["paste", "Coller depuis The5ers / MT5"], ["csv", "Fichier CSV"]]} onChange={setFormat} />
          {format === "csv" && <input type="file" accept=".csv,.txt" onChange={(e) => file(e.target.files?.[0])} />}
        </div>
        <p className="t-muted">{format === "paste" ? "Dans l'historique de ton compte The5ers, sélectionne tout le tableau des trades (avec la ligne « Trades: »), copie, puis colle ici. Les heures sont lues à l'heure de Paris." : "Export MT4/MT5, cTrader ou maison : colonnes reconnues par leur intitulé (Symbol, Type, Volume, Open Time, Open Price, S/L, T/P, Close Time, Close Price, Commission, Swap, Profit)."}</p>
        <textarea rows={12} style={{ width: "100%" }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Colle ici…" />
        {res && (
          <div className="t-box" style={{ marginTop: 6 }}>
            {res.found} trades lus, <b className="t-up">{res.added} ajoutés</b>, {res.duplicates} déjà présents{res.skipped ? `, ${res.skipped} lignes ignorées` : ""}.
            {res.expected != null && res.expected > res.found && <div className="t-amber">Le relevé annonce {res.expected} trades : il en manque {res.expected - res.found}. Vérifie que tout le tableau a été copié (pages suivantes comprises).</div>}
          </div>
        )}
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
          <button className="t-btn" onClick={onClose}>Fermer</button>
          <button className="t-btn primary" onClick={run} disabled={!text.trim()}>Importer</button>
        </div>
      </div>
    </div>
  )
}

function TradeDrawer({ t, account, onClose }: { t: Trade; account: Account; onClose: () => void }) {
  const [x, setX] = useState(t)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Trade, v: unknown) => setX((o) => ({ ...o, [k]: v }))
  const save = async () => {
    try {
      await action({ action: "trade.update", trade: { id: x.id, stopLoss: x.stopLoss || null, takeProfit: x.takeProfit || null, setup: x.setup || null, style: x.style || null, emotionBefore: x.emotionBefore || null, emotionAfter: x.emotionAfter || null, confidence: x.confidence || null, planFollowed: x.planFollowed ?? null, mistakes: x.mistakes, tags: x.tags || null, notes: x.notes || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  const r = rMultiple(x), risk = riskAmount(x), size = account.stages[account.stageIndex]?.size || account.size
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div className="t-h">{x.symbol} · {x.side === "long" ? "achat" : "vente"} · {x.volume} lots · ticket {x.ticket}</div>
          <b className={tone(netOf(x))}>{money(netOf(x))}</b>
        </div>
        <div className="t-kpis">
          <Kpi label="Entrée → sortie" value={`${x.openPrice} → ${x.closePrice ?? "ouvert"}`} />
          <Kpi label="Risque" value={risk ? `${money(risk)} · ${fmt((risk / size) * 100)} %` : "stop à saisir"} cls={risk && (risk / size) * 100 > account.riskMaxPct ? "t-down" : ""} />
          <Kpi label="Multiple de R" value={r != null ? `${fmtSigned(r)} R` : "—"} cls={tone(r)} />
          <Kpi label="Durée" value={x.closeTime ? `${Math.round((Date.parse(x.closeTime) - Date.parse(x.openTime)) / 60000)} min` : "—"} />
        </div>
        <div className="t-form" style={{ marginTop: 8 }}>
          <label>Stop loss<input type="number" step="any" value={x.stopLoss ?? ""} onChange={(e) => set("stopLoss", e.target.value ? +e.target.value : null)} /></label>
          <label>Take profit<input type="number" step="any" value={x.takeProfit ?? ""} onChange={(e) => set("takeProfit", e.target.value ? +e.target.value : null)} /></label>
          <label>Setup<input value={x.setup ?? ""} onChange={(e) => set("setup", e.target.value)} list="ttb-setups" /></label>
          <label>Style<select value={x.style ?? ""} onChange={(e) => set("style", e.target.value || null)}><option value="">—</option><option value="day">Day trading</option><option value="swing">Swing</option></select></label>
          <label>Émotion avant<select value={x.emotionBefore ?? ""} onChange={(e) => set("emotionBefore", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Émotion après<select value={x.emotionAfter ?? ""} onChange={(e) => set("emotionAfter", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Confiance (1 à 5)<input type="number" min={1} max={5} value={x.confidence ?? ""} onChange={(e) => set("confidence", e.target.value ? +e.target.value : null)} /></label>
          <label>Plan respecté<select value={x.planFollowed == null ? "" : x.planFollowed ? "1" : "0"} onChange={(e) => set("planFollowed", e.target.value === "" ? null : e.target.value === "1")}><option value="">—</option><option value="1">Oui</option><option value="0">Non</option></select></label>
        </div>
        <div className="t-h">Erreurs</div>
        <div className="t-row">
          {Object.entries(MISTAKES).map(([k, l]) => (
            <button key={k} className="t-btn" data-on={x.mistakes.includes(k) ? "1" : "0"} onClick={() => set("mistakes", x.mistakes.includes(k) ? x.mistakes.filter((m) => m !== k) : [...x.mistakes, k])}>{l}</button>
          ))}
        </div>
        <label className="t-col" style={{ marginTop: 8 }}><span className="t-muted">Étiquettes</span><input value={x.tags ?? ""} onChange={(e) => set("tags", e.target.value)} placeholder="ex. london-open, A+" /></label>
        <label className="t-col" style={{ marginTop: 6 }}><span className="t-muted">Notes (pourquoi l&apos;entrée, gestion, leçon)</span><textarea rows={5} value={x.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></label>
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "space-between" }}>
          <button className="t-btn danger" onClick={async () => { if (confirm("Supprimer ce trade du journal ?")) { await action({ action: "trade.delete", id: x.id }); onClose() } }}>Supprimer</button>
          <div className="t-row"><button className="t-btn" onClick={onClose}>Annuler</button><button className="t-btn primary" onClick={save}>Enregistrer</button></div>
        </div>
      </div>
    </div>
  )
}

export function JournalPanel() {
  const j = useJournal()
  const [imp, setImp] = useState(false)
  const [open, setOpen] = useState<Trade | null>(null)
  const [filter, setFilter] = useState<"all" | "win" | "loss" | "nosl" | "long" | "short">("all")
  const [q, setQ] = useState("")
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const acc = j.account
  const trades = j.data.trades.filter((t) =>
    (filter === "all" || (filter === "win" && netOf(t) > 0) || (filter === "loss" && netOf(t) < 0) || (filter === "nosl" && !t.stopLoss) || filter === t.side) &&
    (!q || `${t.symbol} ${t.setup ?? ""} ${t.tags ?? ""} ${t.notes ?? ""}`.toLowerCase().includes(q.toLowerCase())))
  const setups = [...new Set(j.data.trades.map((t) => t.setup).filter(Boolean))] as string[]
  const saveSl = async (t: Trade, k: "stopLoss" | "takeProfit", v: string) => {
    const n = v ? parseFloat(v.replace(",", ".")) : null
    if (n === (t[k] ?? null) || (n != null && !(n > 0))) return
    await action({ action: "trade.update", trade: { id: t.id, [k]: n } })
  }
  const size = acc ? acc.stages[acc.stageIndex]?.size || acc.size : 0
  return (
    <div>
      <AccountBar j={j} extra={acc && <><button className="t-btn primary" onClick={() => setImp(true)}>Importer</button>
        <Tabs value={filter} options={[["all", "Tous"], ["win", "Gagnants"], ["loss", "Perdants"], ["long", "Achats"], ["short", "Ventes"], ["nosl", "Stop à saisir"]]} onChange={setFilter} />
        <input placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 120 }} /></>} />
      <datalist id="ttb-setups">{setups.map((s) => <option key={s} value={s} />)}</datalist>
      {!acc ? <div className="t-msg">Crée ton compte (bouton « + Compte »), puis importe tes trades depuis The5ers ou un CSV.</div> : (
        <table className="t-table">
          <thead><tr><th className="l">Ouverture (Paris)</th><th className="l">Symbole</th><th className="l">Sens</th><th>Lots</th><th>Entrée</th><th>Sortie</th><th>Stop loss</th><th>Take profit</th><th>Risque %</th><th>R</th><th>Net</th><th className="l">Setup</th><th className="l">Émotion</th></tr></thead>
          <tbody>
            {trades.map((t) => {
              const r = rMultiple(t), risk = riskAmount(t), lp = localParts(t.openTime)
              const over = risk && (risk / size) * 100 > acc.riskMaxPct
              return (
                <tr key={t.id} data-click onClick={() => setOpen(t)}>
                  <td className="l">{lp.date.slice(5)} {String(lp.hour).padStart(2, "0")}:{new Date(t.openTime).toISOString().slice(14, 16)}</td>
                  <td className="l t-amber">{t.symbol}</td>
                  <td className={`l ${t.side === "long" ? "t-up" : "t-down"}`}>{t.side === "long" ? "Achat" : "Vente"}</td>
                  <td>{t.volume}</td><td>{t.openPrice}</td><td>{t.closePrice ?? "—"}</td>
                  <td onClick={(e) => e.stopPropagation()}><input defaultValue={t.stopLoss ?? ""} placeholder={acc.slRequired ? "requis" : ""} style={!t.stopLoss && acc.slRequired ? { borderColor: "var(--t-down)" } : undefined} onBlur={(e) => saveSl(t, "stopLoss", e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                  <td onClick={(e) => e.stopPropagation()}><input defaultValue={t.takeProfit ?? ""} onBlur={(e) => saveSl(t, "takeProfit", e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                  <td className={over ? "t-down" : "t-muted"}>{risk ? fmt((risk / size) * 100) : "—"}</td>
                  <td className={tone(r)}>{r != null ? fmtSigned(r) : "—"}</td>
                  <td className={tone(netOf(t))}>{fmtSigned(netOf(t))}</td>
                  <td className="l">{t.setup ?? <span className="t-dim">—</span>}</td>
                  <td className="l t-muted">{t.emotionBefore ?? ""}{t.mistakes.length ? <span className="t-down"> · {t.mistakes.length} erreur{t.mistakes.length > 1 ? "s" : ""}</span> : ""}</td>
                </tr>
              )
            })}
            {!trades.length && <tr><td colSpan={13} className="l t-muted">Aucun trade{j.data.trades.length ? " pour ce filtre" : " : clique sur « Importer »"}.</td></tr>}
          </tbody>
        </table>
      )}
      {imp && acc && <ImportModal accountId={acc.id} onClose={() => setImp(false)} />}
      {open && acc && <TradeDrawer t={open} account={acc} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Curve({ points, base, floor, target }: { points: { t: number; equity: number }[]; base: number; floor?: number; target?: number | null }) {
  const W = 600, H = 150
  const vals = [base, ...points.map((p) => p.equity), ...(floor ? [floor] : []), ...(target ? [target] : [])]
  const min = Math.min(...vals), max = Math.max(...vals), r = max - min || 1
  const y = (v: number) => H - 6 - ((v - min) / r) * (H - 12)
  const xs = (i: number) => (i / Math.max(1, points.length)) * W
  const path = [`0,${y(base)}`, ...points.map((p, i) => `${xs(i + 1)},${y(p.equity)}`)].join(" ")
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: 150, background: "#070707" }} preserveAspectRatio="none">
      {target && <line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke="#31d17c" strokeDasharray="4 3" />}
      {floor && <line x1={0} x2={W} y1={y(floor)} y2={y(floor)} stroke="#ff5252" strokeDasharray="4 3" />}
      <line x1={0} x2={W} y1={y(base)} y2={y(base)} stroke="#333" />
      <polyline points={path} fill="none" stroke="#ff9e1b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Buckets({ title, rows }: { title: string; rows: { key: string; n: number; net: number; winRate: number }[] }) {
  if (!rows.length) return null
  const max = Math.max(...rows.map((r) => Math.abs(r.net)), 1)
  return (
    <div>
      <div className="t-h">{title}</div>
      <table className="t-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="l">{r.key}</td><td className="t-muted">{r.n}</td><td className="t-muted">{fmt(r.winRate, 0)} %</td>
              <td style={{ width: "35%" }}><div style={{ height: 8, width: `${(Math.abs(r.net) / max) * 100}%`, background: r.net >= 0 ? "var(--t-up)" : "var(--t-down)", marginLeft: r.net >= 0 ? 0 : "auto" }} /></td>
              <td className={tone(r.net)}>{fmtSigned(r.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PropPanel() {
  const j = useJournal()
  const [range, setRange] = useState<"stage" | "all" | "30">("stage")
  const acc = j.account
  const trades = useMemo(() => j.data?.trades ?? [], [j.data])
  const since = acc?.stageFrom ? Date.parse(acc.stageFrom) : 0
  const scoped = trades.filter((t) => range === "all" ? true : range === "30" ? Date.parse(t.openTime) > Date.now() - 30 * 86_400_000 : Date.parse(t.closeTime ?? t.openTime) >= since)
  const size = acc ? acc.stages[acc.stageIndex]?.size || acc.size : 0
  const s = useMemo(() => computeStats(scoped, size), [scoped, size])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  if (!acc) return <><AccountBar j={j} /><div className="t-msg">Aucun compte.</div></>
  const p = propProgress(acc, trades)
  const pf = s.profitFactor === Infinity ? "∞" : fmt(s.profitFactor)
  return (
    <div>
      <AccountBar j={j} extra={<Tabs value={range} options={[["stage", "Étape en cours"], ["30", "30 jours"], ["all", "Tout"]]} onChange={setRange} />} />
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div><span className="t-muted">{acc.firm} · {acc.label} · #{acc.login}</span><div className="t-big">{money(p.balance)}</div></div>
          <div style={{ textAlign: "right" }}>
            <div>Étape <b className="t-amber">{p.stage.name}</b> ({p.stage.index + 1}/{p.stage.count})</div>
            <div className={tone(p.todayPnl)}>Aujourd&apos;hui : {money(p.todayPnl)} ({p.todayTrades} trades)</div>
          </div>
        </div>
        {p.target != null && (
          <div style={{ margin: "8px 0" }}>
            <div className="t-row" style={{ justifyContent: "space-between" }}><span>{money(p.pnl)} gagnés sur {money(p.target - p.stage.size)}</span><span className="t-amber">reste {money(p.remaining)}</span></div>
            <Gauge pct={p.progressPct ?? 0} color={p.passed ? "var(--t-up)" : undefined} />
            {p.passed && p.stage.index < p.stage.count - 1 && <button className="t-btn primary" style={{ marginTop: 6 }} onClick={() => action({ action: "stage.next", id: acc.id })}>Objectif atteint : passer à l&apos;étape suivante</button>}
          </div>
        )}
        <div className="t-kpis">
          <Kpi label="Plancher (perte max)" value={money(p.floor)} sub={<>marge <b className={p.marginToFloor < p.stage.size * 0.015 ? "t-down" : ""}>{money(p.marginToFloor)}</b></>} />
          <Kpi label="Perte du jour autorisée" value={p.dailyLimit != null ? money(p.dailyRoom) : "aucune limite"} cls={p.dailyRoom != null && p.dailyRoom < p.stage.size * 0.01 ? "t-down" : ""} />
          <Kpi label="Trades" value={s.count} sub={`${s.wins} gagnants · ${s.losses} perdants`} />
          <Kpi label="Taux de réussite" value={`${fmt(s.winRate, 1)} %`} />
          <Kpi label="Facteur de profit" value={pf} cls={s.profitFactor >= 1 ? "t-up" : "t-down"} />
          <Kpi label="Espérance / trade" value={money(s.expectancy)} cls={tone(s.expectancy)} />
          <Kpi label="Gain moyen / perte moyenne" value={`${fmt(s.avgWin)} / ${fmt(s.avgLoss)}`} sub={s.payoff != null ? `ratio ${fmt(s.payoff)}` : undefined} />
          <Kpi label="R moyen" value={s.avgR != null ? fmtSigned(s.avgR) : "—"} sub={`${s.withSl}/${s.count} avec stop`} />
          <Kpi label="Drawdown max" value={money(s.maxDD)} sub={`${fmt(s.maxDDPct)} %`} cls="t-down" />
          <Kpi label="Séries" value={`${s.bestStreak} G · ${s.worstStreak} P`} sub={`en cours : ${s.currentStreak > 0 ? `${s.currentStreak} G` : s.currentStreak < 0 ? `${-s.currentStreak} P` : "—"}`} />
          <Kpi label="Durée moyenne" value={`${fmt(s.avgDurationMin, 0)} min`} />
          <Kpi label="Frais" value={money(s.fees)} />
          <Kpi label="Discipline" value={`${fmt(s.discipline, 0)} %`} sub="stop + plan + sans erreur" />
          <Kpi label="Meilleur / pire jour" value={`${fmtSigned(s.bestDay?.net)} / ${fmtSigned(s.worstDay?.net)}`} sub={`${s.bestDay?.key ?? ""} · ${s.worstDay?.key ?? ""}`} />
        </div>
        <div className="t-h">Courbe des résultats</div>
        <Curve points={s.curve} base={size} floor={range === "stage" ? p.floor : undefined} target={range === "stage" ? p.target : null} />
        <div className="t-grid2" style={{ marginTop: 6 }}>
          <Buckets title="Par symbole" rows={s.bySymbol} />
          <Buckets title="Par setup" rows={s.bySetup} />
          <Buckets title="Par heure d'ouverture (Paris)" rows={s.byHour} />
          <Buckets title="Par jour de la semaine" rows={s.byWeekday} />
          <Buckets title="Achats / ventes" rows={s.bySide} />
          <Buckets title="Day trading / swing" rows={s.byStyle} />
        </div>
      </div>
    </div>
  )
}

export function PsyPanel() {
  const j = useJournal()
  const today = new Date().toISOString().slice(0, 10)
  const war = j.data?.warRoom.find((w) => w.date === today)
  const [self, setSelf] = useState<{ sleep: number | null; focus: number | null; stress: number | null; emotion: string | null }>({ sleep: null, focus: null, stress: null, emotion: null })
  useEffect(() => { if (war) setSelf((s) => ({ ...s, sleep: s.sleep ?? war.sleepScore, focus: s.focus ?? war.focusScore, stress: s.stress ?? war.stressScore })) }, [war])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const acc = j.account
  if (!acc) return <><AccountBar j={j} /><div className="t-msg">Crée un compte pour suivre ta psychologie de trading.</div></>
  const trades = j.data.trades
  const r = readiness(acc, trades, self)
  const flags = detectFlags(acc, trades).slice(0, 40)
  const s = computeStats(trades, acc.size)
  const color = r.level === "green" ? "var(--t-up)" : r.level === "yellow" ? "var(--t-amber)" : "var(--t-down)"
  const scale = (k: "sleep" | "focus" | "stress", label: string, hint: string) => (
    <div className="t-row" style={{ flexWrap: "nowrap" }}>
      <span style={{ width: 110 }}>{label}</span>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} className="t-btn" data-on={self[k] === n ? "1" : "0"} onClick={() => setSelf((x) => ({ ...x, [k]: n }))}>{n}</button>)}
      <span className="t-dim">{hint}</span>
    </div>
  )
  const days = s.days.slice(-30)
  return (
    <div>
      <AccountBar j={j} />
      <div className="t-pad">
        <div className="t-grid2">
          <div className="t-box" style={{ borderColor: color }}>
            <div className="t-muted">État du jour</div>
            <div className="t-row" style={{ alignItems: "baseline" }}><span className="t-big" style={{ color, fontSize: 34 }}>{r.score}</span><span className="t-muted">/ 100</span></div>
            <b style={{ color }}>{r.verdict}</b>
            {r.reasons.length > 0 && <ul style={{ margin: "6px 0 0 16px", listStyle: "square" }}>{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          </div>
          <div className="t-box">
            <div className="t-muted" style={{ marginBottom: 4 }}>Check-in {war ? "(repris du War Room, modifiable)" : "(non enregistré : War Room pour le garder)"}</div>
            <div className="t-col">
              {scale("sleep", "Sommeil", "1 mauvais · 5 excellent")}
              {scale("focus", "Concentration", "1 dispersé · 5 très concentré")}
              {scale("stress", "Sérénité", "1 très stressé · 5 serein")}
              <div className="t-row"><span style={{ width: 110 }}>Émotion</span><select value={self.emotion ?? ""} onChange={(e) => setSelf((x) => ({ ...x, emotion: e.target.value || null }))}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></div>
            </div>
          </div>
        </div>
        <div className="t-h" style={{ marginTop: 10 }}>Calendrier des 30 derniers jours tradés</div>
        <div className="t-heat" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))" }}>
          {days.map((d) => <div key={d.key} style={{ minHeight: 40, background: d.net >= 0 ? `rgba(49,209,124,${0.15 + Math.min(0.6, Math.abs(d.net) / (acc.size * 0.02))})` : `rgba(255,82,82,${0.15 + Math.min(0.6, Math.abs(d.net) / (acc.size * 0.02))})` }}><span className="t-muted">{d.key.slice(5)}</span><b>{fmtSigned(d.net, 0)}</b></div>)}
        </div>
        <div className="t-grid2" style={{ marginTop: 6 }}>
          <Buckets title="Résultat selon l'émotion à l'entrée" rows={s.byEmotion} />
          <Buckets title="Coût des erreurs" rows={s.byMistake} />
        </div>
        {!s.byEmotion.length && <p className="t-muted">Renseigne l&apos;émotion à l&apos;entrée dans tes trades (journal) pour voir dans quel état tu gagnes et perds.</p>}
        <div className="t-h">Alertes comportementales</div>
        <table className="t-table">
          <tbody>
            {flags.map((f, i) => (
              <tr key={i}><td className="l">{f.date}</td><td className={`l ${f.severity === 3 ? "t-down" : f.severity === 2 ? "t-amber" : "t-muted"}`}>{"●".repeat(f.severity)} {f.label}</td><td className="l t-muted">{f.detail}</td></tr>
            ))}
            {!flags.length && <tr><td className="l t-up">Aucun comportement à risque détecté. Continue comme ça.</td></tr>}
          </tbody>
        </table>
        <p className="t-dim" style={{ marginTop: 6 }}>Détection : revanche (entrée moins de 15 min après une perte avec une taille ×1,5), surtrading, série de 3 pertes, risque au-dessus de la limite, absence de stop, trade après la limite de perte du jour, émotion à risque.</p>
      </div>
    </div>
  )
}

const mondayOf = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10) }

export function ReviewPanel() {
  const j = useJournal()
  const [kind, setKind] = useState<"day" | "week">("day")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const key = kind === "week" ? mondayOf(new Date(date)) : date
  const saved = j.data?.reviews.find((r) => r.kind === kind && r.date === key)
  const [form, setForm] = useState<Partial<Review>>({})
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { setForm(saved ?? {}); setMsg(null) }, [saved, key, kind])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const inRange = (t: Trade) => { const d = localParts(t.openTime).date; return kind === "day" ? d === key : d >= key && d < new Date(Date.parse(key) + 7 * 86_400_000).toISOString().slice(0, 10) }
  const trades = j.data.trades.filter(inRange)
  const s = computeStats(trades, 0)
  const flags = j.account ? detectFlags(j.account, j.data.trades).filter((f) => (kind === "day" ? f.date === key : f.date >= key && f.date < new Date(Date.parse(key) + 7 * 86_400_000).toISOString().slice(0, 10))) : []
  const fields: [keyof Review, string, string][] = kind === "day"
    ? [["plan", "Plan avant la séance", "Biais, niveaux, scénarios, ce que je ne ferai pas"], ["recap", "Bilan de la séance", "Ce qui s'est passé, respect du plan"], ["good", "Ce qui a marché", ""], ["fix", "À corriger demain", ""]]
    : [["good", "Ce qui a marché cette semaine", ""], ["fix", "À corriger la semaine prochaine", ""], ["plan", "Plan de la semaine prochaine", "Actifs, événements, objectifs de process"], ["recap", "Notes libres", ""]]
  const save = async () => {
    try { await action({ action: "review.save", review: { kind, date: key, plan: form.plan ?? null, recap: form.recap ?? null, good: form.good ?? null, fix: form.fix ?? null, mood: form.mood ?? null } }); setMsg("Enregistré") } catch (e) { setMsg((e as Error).message) }
  }
  const shift = (n: number) => setDate(new Date(Date.parse(date) + n * (kind === "week" ? 7 : 1) * 86_400_000).toISOString().slice(0, 10))
  return (
    <div>
      <div className="t-bar">
        <Tabs value={kind} options={[["day", "Jour"], ["week", "Semaine"]]} onChange={setKind} />
        <button className="t-btn" onClick={() => shift(-1)}>◀</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="t-btn" onClick={() => shift(1)}>▶</button>
        {kind === "week" && <span className="t-muted">semaine du {key}</span>}
      </div>
      <div className="t-pad">
        <div className="t-kpis">
          <Kpi label="Trades" value={s.count} />
          <Kpi label="Résultat net" value={money(s.net)} cls={tone(s.net)} />
          <Kpi label="Réussite" value={`${fmt(s.winRate, 0)} %`} />
          <Kpi label="R total" value={s.totalR != null ? fmtSigned(s.totalR) : "—"} cls={tone(s.totalR)} />
          <Kpi label="Discipline" value={`${fmt(s.discipline, 0)} %`} />
          <Kpi label="Alertes" value={flags.length} cls={flags.length ? "t-down" : "t-up"} />
        </div>
        {s.curve.length > 1 && <div style={{ marginTop: 6 }}><Spark data={s.curve.map((c) => c.equity)} w={300} h={36} /></div>}
        {flags.length > 0 && <div className="t-box" style={{ marginTop: 6 }}>{flags.map((f, i) => <div key={i} className="t-down">● {f.label} <span className="t-muted">{f.detail}</span></div>)}</div>}
        <div className="t-grid2" style={{ marginTop: 8 }}>
          {fields.map(([k, label, ph]) => (
            <label key={k} className="t-col"><span className="t-amber">{label}</span><textarea rows={5} value={(form[k] as string) ?? ""} placeholder={ph} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></label>
          ))}
        </div>
        <div className="t-row" style={{ marginTop: 6 }}>
          <span className="t-muted">Humeur</span>
          {[1, 2, 3, 4, 5].map((n) => <button key={n} className="t-btn" data-on={form.mood === n ? "1" : "0"} onClick={() => setForm((f) => ({ ...f, mood: n }))}>{n}</button>)}
          <button className="t-btn primary" onClick={save}>Enregistrer</button>
          {msg && <span className={msg === "Enregistré" ? "t-up" : "t-down"}>{msg}</span>}
        </div>
      </div>
    </div>
  )
}
