"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { BarChart3, Brain, CalendarDays, FlaskConical, GitCompare, Layers, LayoutDashboard, List, NotebookPen, Plus, Route, Split, Upload, Wallet } from "lucide-react"
import { enrich, type Row } from "@/lib/journal/analytics"
import { numero } from "@/lib/terminal/journal-calc"
import { openApp } from "@/lib/os/bridge"
import { JournalCtx, postJson, Seg, useJournalData, type Account, type Trade } from "./ui"
import { AddTradeModal, ImportModal, TradesView } from "./view-trades"
import { DashboardView } from "./view-dashboard"
import { AnalysisView } from "./view-analysis"
import { PeriodsView } from "./view-periods"
import { SetupsView } from "./view-setups"
import { AccountsView } from "./view-accounts"
import { PsyView } from "./view-psy"
import { ReviewsView } from "./view-reviews"
import { BacktestsView } from "./view-backtests"
import { DecisionsView } from "./view-decisions"
import { EtSiView } from "./view-etsi"
import { ParcoursView } from "./view-parcours"
import { BoutonTrade } from "@/components/decision/trade"

export type ViewProps = { rows: Row[]; trades: Trade[]; account: Account | null; scope: string }

const VIEWS = {
  dashboard: { label: "Tableau de bord", icon: LayoutDashboard },
  parcours: { label: "Mon parcours", icon: Route },
  trades: { label: "Trades", icon: List },
  decisions: { label: "Décisions", icon: Split },
  etsi: { label: "Et si ?", icon: GitCompare },
  periodes: { label: "Calendrier et périodes", icon: CalendarDays },
  analyse: { label: "Analyse", icon: BarChart3 },
  setups: { label: "Setups", icon: Layers },
  backtests: { label: "Backtests", icon: FlaskConical },
  comptes: { label: "Comptes", icon: Wallet },
  psychologie: { label: "Psychologie", icon: Brain },
  revues: { label: "Revues", icon: NotebookPen },
} as const
type View = keyof typeof VIEWS
const RANGES: [string, string][] = [["7", "7 j"], ["30", "30 j"], ["90", "90 j"], ["365", "1 an"], ["all", "Tout"]]
const RANGE_LABEL: Record<string, string> = { "7": "7 derniers jours", "30": "30 derniers jours", "90": "90 derniers jours", "365": "12 derniers mois", all: "tout l'historique" }

const readHash = (): View => { const h = typeof window === "undefined" ? "" : window.location.hash.slice(1); return (h in VIEWS ? h : "dashboard") as View }
const store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* stockage indisponible */ } } }

export function JournalApp() {
  const { data, error, reload } = useJournalData()
  const [view, setView] = useState<View>("dashboard")
  const [acc, setAcc] = useState("all")
  const [range, setRange] = useState("all")
  const [modal, setModal] = useState<"add" | "import" | null>(null)

  useEffect(() => {
    setView(readHash()); setAcc(store.get("jr-acc") ?? "all"); setRange(store.get("jr-range") ?? "all")
    const h = () => setView(readHash())
    window.addEventListener("hashchange", h)
    return () => window.removeEventListener("hashchange", h)
  }, [])
  const go = (v: View) => { window.location.hash = v; setView(v); window.scrollTo({ top: 0 }) }
  const chooseAcc = (v: string) => { setAcc(v); store.set("jr-acc", v) }
  const chooseRange = (v: string) => { setRange(v); store.set("jr-range", v) }

  const act = useCallback(async (body: Record<string, unknown>) => { const r = await postJson("/api/terminal/journal", body); await reload(); return r }, [reload])
  const bt = useCallback(async (body: Record<string, unknown>) => { const r = await postJson("/api/journal", body); await reload(); return r }, [reload])
  const accounts = useMemo(() => (data?.accounts ?? []).filter((a) => !a.archived), [data])
  const accountLabel = useCallback((id: string) => data?.accounts.find((a) => a.id === id)?.label ?? "Compte supprimé", [data])
  const account = accounts.find((a) => a.id === acc) ?? null

  const trades = useMemo(() => {
    if (!data) return []
    const since = range === "all" ? 0 : Date.now() - +range * 86_400_000
    const ids = new Set(accounts.map((a) => a.id))
    return data.trades.filter((t) => (account ? t.accountId === account.id : ids.has(t.accountId)) && Date.parse(t.closeTime ?? t.openTime) >= since)
  }, [data, accounts, account, range])
  const rows = useMemo(() => enrich(trades), [trades])

  if (error) return <div className="jr"><main className="j-main"><div className="j-empty">Impossible de charger le journal : {error}. <a href="/login?next=/journal">Se reconnecter</a></div></main></div>
  if (!data) return <div className="jr"><main className="j-main"><div className="j-muted">Chargement du journal…</div></main></div>

  const scope = `${account ? account.label : "Tous les comptes"} · ${RANGE_LABEL[range]}`
  const ctx = { data, reload, act, bt, accountLabel }
  const props: ViewProps = { rows, trades, account, scope }
  const V = VIEWS[view]
  return (
    <JournalCtx.Provider value={ctx}>
      <div className="jr">
        <aside className="j-side">
          <div className="j-logo">
<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><defs><linearGradient id="jlogo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f7b767" /><stop offset=".6" stopColor="#b4527a" /><stop offset="1" stopColor="#6c55c8" /></linearGradient></defs><rect width="30" height="30" rx="10" fill="url(#jlogo)" /><path d="M7 19.5l5.2-5.8 4 3.4 6.8-8" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>Edge<span className="j-up">Log</span></span>
          </div>
          <nav className="j-nav" aria-label="Journal">
            {(Object.keys(VIEWS) as View[]).map((k) => { const I = VIEWS[k].icon; return <button key={k} data-on={view === k ? "1" : "0"} aria-current={view === k ? "page" : undefined} onClick={() => go(k)}><I size={17} strokeWidth={1.8} aria-hidden="true" />{VIEWS[k].label}</button> })}
          </nav>
          <div className="j-col" style={{ gap: 6 }}>
            <div className="j-lb" style={{ padding: "0 10px" }}>Comptes</div>
            {accounts.map((a) => {
              const net = data.trades.filter((t) => t.accountId === a.id).reduce((s, t) => s + t.profit + t.commission + t.swap, 0)
              return (
                <button key={a.id} onClick={() => chooseAcc(acc === a.id ? "all" : a.id)} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 10px", borderRadius: 9, background: acc === a.id ? "rgba(255,255,255,.17)" : "rgba(255,255,255,.055)", fontSize: 13 }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.label}</span>
                  <span className={`mo ${net >= 0 ? "j-up" : "j-down"}`} style={{ fontSize: 12 }}>{net >= 0 ? "+" : "−"}{Math.abs(Math.round(net)).toLocaleString("fr-FR")} $</span>
                </button>
              )
            })}
            {!accounts.length && <div className="j-note" style={{ padding: "0 10px" }}>Aucun compte : crée-le dans « Comptes ».</div>}
          </div>
          <div className="j-col" style={{ marginTop: "auto", gap: 4, padding: "0 10px" }}>
            <button className="j-note" style={{ color: "var(--muted)", textAlign: "left" }} onClick={() => openApp("terminal", "/terminal")}>Ouvrir le terminal</button>
            <a href="/" target="_top" className="j-note" style={{ color: "var(--muted)" }}>← Bureau</a>
          </div>
        </aside>

        <main className="j-main">
          <header className="j-between" style={{ alignItems: "center" }}>
            <div><h1 className="j-h1">{V.label}</h1><div className="j-sub mo" style={{ marginTop: 4 }}>{view === "decisions" ? "Trades pris et refusés, tous comptes" : view === "parcours" ? "Tous tes comptes, tout ton historique" : <>{scope} · {rows.length} trade{rows.length > 1 ? "s" : ""}</>}</div></div>
            <div className="j-flex">
              <BoutonTrade className="j-btn">Noter une décision</BoutonTrade>
              <button className="j-btn" onClick={() => setModal("import")}><Upload size={15} aria-hidden="true" />Importer</button>
              <button className="j-btn pri" onClick={() => setModal("add")} disabled={!accounts.length}><Plus size={15} aria-hidden="true" />Ajouter un trade</button>
            </div>
          </header>
          {view !== "comptes" && view !== "revues" && view !== "backtests" && view !== "decisions" && view !== "parcours" && (
            <div className="j-flex">
              <select aria-label="Compte" value={account ? account.id : "all"} onChange={(e) => chooseAcc(e.target.value)} style={{ width: "auto", minWidth: 200 }}>
                <option value="all">Tous les comptes</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}{numero(a.login) ? ` · ${a.login}` : ""}</option>)}
              </select>
              <Seg label="Période" value={range} options={RANGES} onChange={chooseRange} />
            </div>
          )}
          {view === "dashboard" && <DashboardView {...props} go={go} />}
          {view === "parcours" && <ParcoursView go={go} />}
          {view === "trades" && <TradesView {...props} />}
          {view === "decisions" && <DecisionsView />}
          {view === "etsi" && <EtSiView {...props} />}
          {view === "periodes" && <PeriodsView {...props} />}
          {view === "analyse" && <AnalysisView {...props} />}
          {view === "setups" && <SetupsView {...props} />}
          {view === "backtests" && <BacktestsView {...props} />}
          {view === "comptes" && <AccountsView {...props} choose={chooseAcc} />}
          {view === "psychologie" && <PsyView {...props} />}
          {view === "revues" && <ReviewsView {...props} />}
        </main>
        {modal === "add" && <AddTradeModal defaultAccount={account?.id ?? accounts[0]?.id ?? ""} onClose={() => setModal(null)} />}
        {modal === "import" && <ImportModal defaultAccount={account?.id ?? accounts[0]?.id ?? ""} onClose={() => setModal(null)} />}
      </div>
    </JournalCtx.Provider>
  )
}
