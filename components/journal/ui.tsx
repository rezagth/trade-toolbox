"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import type { AccountLike } from "@/lib/terminal/journal-calc"
import { score, type Group, type JTrade, type Summary } from "@/lib/journal/analytics"

// ─── Données ────────────────────────────────────────────────────────────────
export type Account = AccountLike & { id: string; login: string; label: string; firm: string | null; program: string | null; currency: string; archived: boolean }
export type Trade = JTrade & { ticket: string; openTime: string; closeTime: string | null; mistakes: string[]; checklist: string[]; createdAt?: string }
export type Setup = { id: string; name: string; code: string | null; color: string | null; description: string | null; checklist: string[] }
export type Review = { kind: "day" | "week"; date: string; plan: string | null; recap: string | null; good: string | null; fix: string | null; mood: number | null }
export type WarRoom = { date: string; session: string; sleepScore: number | null; focusScore: number | null; stressScore: number | null; decision: string | null }
export type Rule = { id: string; text: string; active: boolean }
export type BtRun = { id: string; name: string; setup: string | null; symbol: string | null; timeframe: string | null; source: string; riskAmount: number | null; rMode: string; notes: string | null; createdAt: string; trades: { symbol: string; side: string; openTime: string; closeTime: string | null; profit: number; r: number | null }[] }
export type JournalData = { accounts: Account[]; trades: Trade[]; setups: Setup[]; reviews: Review[]; warRoom: WarRoom[]; rules: Rule[]; backtests: BtRun[] }

export async function postJson<T = unknown>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Erreur ${res.status}`)
  return json as T
}

/** Chargement des données du journal ; `reload` après chaque modification. */
export function useJournalData() {
  const [data, setData] = useState<JournalData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/journal", { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? `Erreur ${res.status}`)
      setData(json); setError(null)
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { reload() }, [reload])
  return { data, error, reload }
}

type Ctx = { data: JournalData; reload: () => Promise<void>; act: (body: Record<string, unknown>) => Promise<unknown>; bt: (body: Record<string, unknown>) => Promise<unknown>; accountLabel: (id: string) => string }
export const JournalCtx = createContext<Ctx | null>(null)
export const useJ = () => { const c = useContext(JournalCtx); if (!c) throw new Error("JournalCtx manquant"); return c }

// ─── Format ─────────────────────────────────────────────────────────────────
/** L'espace fine des milliers se voit à peine dans cette police : espace insécable normale. */
const nf = (d: number) => { const f = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }); return { format: (v: number) => f.format(v).replace(/\u202f/g, "\u00a0") } }
export const num = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : nf(d).format(v))
export const signed = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${nf(d).format(Math.abs(v))}`)
export const usd = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${signed(v, d)} $`)
export const plain$ = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${nf(d).format(v)} $`)
export const rr = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${signed(v, d)} R`)
export const pct = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${nf(d).format(v)} %`)
export const pf = (v: number | null | undefined) => (v == null ? "—" : v === Infinity ? "∞" : num(v))
export const tone = (v: number | null | undefined) => (v == null || !Number.isFinite(v) || v === 0 ? "" : v > 0 ? "j-up" : "j-down")
export const color = (v: number | null | undefined) => (v == null || v === 0 ? "var(--muted)" : v > 0 ? "var(--up)" : "var(--down)")
/** Résultat principal d'un groupe : R total si on juge en R, sinon $. */
export const result = (s: Summary) => (s.useR && s.totalR != null ? rr(s.totalR, 1) : usd(s.net))
export const perTrade = (s: Summary) => (s.useR && s.avgR != null ? rr(s.avgR) : usd(s.expectancy, 2))
export const dateFr = (d: string | Date, withTime = false) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: withTime ? undefined : "numeric", hour: withTime ? "2-digit" : undefined, minute: withTime ? "2-digit" : undefined, timeZone: "Europe/Paris" })

// ─── Briques ────────────────────────────────────────────────────────────────
export function Card({ title, sub, right, children, style, className }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; style?: React.CSSProperties; className?: string }) {
  return (
    <section className={`j-card ${className ?? ""}`} style={style}>
      {(title || right) && <div className="j-between" style={{ marginBottom: 12 }}><div><div className="j-lb">{title}</div>{sub && <div className="j-sub" style={{ marginTop: 3 }}>{sub}</div>}</div>{right}</div>}
      {children}
    </section>
  )
}

export function Kpi({ label, value, sub, cls, children }: { label: string; value: ReactNode; sub?: ReactNode; cls?: string; children?: ReactNode }) {
  return (
    <section className="j-card">
      <div className="j-lb">{label}</div>
      <div className={`j-big ${cls ?? ""}`}>{value}</div>
      {sub && <div className="j-sub mo" style={{ marginTop: 2 }}>{sub}</div>}
      {children}
    </section>
  )
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="j-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" data-on={value === k ? "1" : "0"} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  )
}

export function Modal({ title, onClose, children, width }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [onClose])
  return (
    <div className="j-modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-label={title} style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        <div className="j-between"><h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>{title}</h2><button className="j-btn sm" aria-label="Fermer" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  )
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="j-empty">{children}</div>

// ─── Graphiques (SVG) ───────────────────────────────────────────────────────
function path(values: number[], W: number, H: number, min: number, max: number) {
  const n = values.length
  if (n < 2) return { line: "", area: "", y: (v: number) => H / 2 }
  const rg = max - min || 1
  const y = (v: number) => H - 6 - ((v - min) / rg) * (H - 12)
  const line = values.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * W).toFixed(1)} ${y(v).toFixed(1)}`).join(" ")
  return { line, area: `${line} L${W} ${H} L0 ${H} Z`, y }
}

/** Courbe avec remplissage ; plusieurs séries possibles (la première est remplie). */
export function LineChart({ series, height = 180, label, zero = true, labels }: { series: { values: number[]; color: string; dash?: boolean; fill?: boolean }[]; height?: number; label: string; zero?: boolean; labels?: [string, string] }) {
  const all = series.flatMap((s) => s.values)
  if (!all.length) return <div className="j-dim" style={{ height, display: "grid", placeItems: "center" }}>Pas encore de données</div>
  const min = Math.min(zero ? 0 : Infinity, ...all), max = Math.max(zero ? 0 : -Infinity, ...all)
  const W = 600
  const gid = `g${label.replace(/[^a-z]/gi, "").slice(0, 12)}`
  const zeroY = path([min, max], W, height, min, max).y(0)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ width: "100%", height, display: "block" }} role="img" aria-label={label}>
        {zero && <line x1="0" x2={W} y1={zeroY} y2={zeroY} stroke="rgba(255,255,255,.2)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
        {series.map((s, i) => {
          const p = path(s.values.length === 1 ? [s.values[0], s.values[0]] : s.values, W, height, min, max)
          return (
            <g key={i}>
              {s.fill && <><defs><linearGradient id={`${gid}${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.color} stopOpacity=".26" /><stop offset="1" stopColor={s.color} stopOpacity="0" /></linearGradient></defs><path d={p.area} fill={`url(#${gid}${i})`} /></>}
              <path d={p.line} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? "6 5" : undefined} vectorEffect="non-scaling-stroke" />
            </g>
          )
        })}
      </svg>
      {labels && <div className="j-between mo j-dim" style={{ fontSize: 11, marginTop: 6 }}><span>{labels[0]}</span><span>{labels[1]}</span></div>}
    </div>
  )
}

/** Barres verticales positives / négatives (P&L par jour, par mois…). La ligne du zéro se place selon les données. */
export function Bars({ items, height = 160, label }: { items: { label: string; value: number; title?: string }[]; height?: number; label: string }) {
  if (!items.length) return <div className="j-dim" style={{ height, display: "grid", placeItems: "center" }}>Pas encore de données</div>
  const hi = Math.max(0, ...items.map((x) => x.value)), lo = Math.min(0, ...items.map((x) => x.value)), k = height / (hi - lo || 1), z = hi * k
  return (
    <div className="j-barres" style={{ height }} role="img" aria-label={label}>
      <u style={{ top: z }} />
      {items.map((x, i) => { const h = Math.max(2, Math.abs(x.value) * k); return <div key={i} title={x.title ?? `${x.label} : ${signed(x.value)}`}><i data-s={x.value >= 0 ? "1" : "-1"} style={{ top: x.value >= 0 ? z - h : z, height: h }} /></div> })}
    </div>
  )
}

/** Liste de groupes avec barre divergente (gain à droite, perte à gauche). `*` = moins de `min` trades. */
export function Groups({ groups, min = 8, empty = "Pas encore de données" }: { groups: Group[]; min?: number; empty?: string }) {
  if (!groups.length) return <div className="j-dim" style={{ padding: "8px 0" }}>{empty}</div>
  const mx = Math.max(1e-9, ...groups.map((g) => Math.abs(score(g))))
  return (
    <div>
      {groups.map((g) => {
        const v = score(g), w = (Math.abs(v) / mx) * 50
        return (
          <div className="j-grp" key={g.key}>
            <div className="lab"><b title={g.key}>{g.key}</b><span className="mo j-dim" style={{ fontSize: 11 }}>{g.n} trade{g.n > 1 ? "s" : ""}{g.n < min ? "*" : ""} · {num(g.winRate, 0)} % · {perTrade(g)}</span></div>
            <div className="track"><i /><span style={{ left: `${v >= 0 ? 50 : 50 - w}%`, width: `${Math.max(w, 0.6)}%`, background: color(v) }} /></div>
            <div className="val" style={{ color: color(v) }}>{result(g)}</div>
          </div>
        )
      })}
    </div>
  )
}

/** Histogramme des R. */
export function Histogram({ bins, height = 140 }: { bins: { from: number; n: number }[]; height?: number }) {
  const mx = Math.max(1, ...bins.map((b) => b.n))
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height }}>
        {bins.map((b) => (
          <div key={b.from} title={`${signed(b.from, 1)} à ${signed(b.from + 0.5, 1)} R : ${b.n} trade(s)`} style={{ flex: 1, height: `${(b.n / mx) * 100}%`, minHeight: b.n ? 3 : 1, borderRadius: 3, background: b.from >= 0 ? "#45dca4" : "#ff7f94", opacity: b.n ? 0.9 : 0.15 }} />
        ))}
      </div>
      <div className="j-between mo j-dim" style={{ fontSize: 11, marginTop: 6 }}><span>≤ −3 R</span><span>0</span><span>≥ +5 R</span></div>
    </div>
  )
}

export const Dot = ({ c }: { c: string }) => <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 8, background: c, flex: "none" }} />
