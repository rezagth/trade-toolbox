"use client"

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react"

/** Requête JSON avec rafraîchissement périodique optionnel. */
export function useApi<T>(url: string | null, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const seq = useRef(0)
  const load = useCallback(async () => {
    if (!url) return
    const id = ++seq.current
    setLoading(true)
    try {
      const res = await fetch(url, { cache: "no-store" })
      const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
      if (id !== seq.current) return
      if (!res.ok || (json && typeof json === "object" && "error" in json && !Array.isArray(json) && Object.keys(json).length === 1)) {
        setError((json as { error?: string }).error ?? `HTTP ${res.status}`)
      } else {
        setData(json as T)
        setError(null)
      }
    } catch (e) {
      if (id === seq.current) setError((e as Error).message)
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [url])
  useEffect(() => {
    setData(null)
    setError(null)
    load()
    if (!refreshMs) return
    const t = setInterval(() => { if (document.visibilityState === "visible") load() }, refreshMs)
    return () => clearInterval(t)
  }, [load, refreshMs])
  return { data, error, loading, reload: load, setData }
}

export async function postJson<T = unknown>(url: string, body: unknown, method = "POST"): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `HTTP ${res.status}`)
  return json as T
}

const nf = (d: number) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })
export const fmt = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : nf(d).format(v))
export const fmtSigned = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${nf(d).format(v)}`)
export const money = (v: number | null | undefined, d = 2, cur = "$") => (v == null || !Number.isFinite(v) ? "—" : `${nf(d).format(v)} ${cur}`)
export function big(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—"
  const a = Math.abs(v)
  if (a >= 1e12) return `${fmt(v / 1e12, 2)} T`
  if (a >= 1e9) return `${fmt(v / 1e9, 2)} Md`
  if (a >= 1e6) return `${fmt(v / 1e6, 1)} M`
  if (a >= 1e3) return `${fmt(v / 1e3, 1)} k`
  return fmt(v, 0)
}
export const tone = (v: number | null | undefined) => (v == null || v === 0 ? "" : v > 0 ? "t-up" : "t-down")

export function Pct({ v, d = 2 }: { v: number | null | undefined; d?: number }) {
  return <span className={tone(v)}>{v == null ? "—" : `${fmtSigned(v, d)} %`}</span>
}

export function Kpi({ label, value, sub, cls }: { label: string; value: ReactNode; sub?: ReactNode; cls?: string }) {
  return (
    <div className="t-kpi">
      <span>{label}</span>
      <b className={cls}>{value}</b>
      {sub != null && <small>{sub}</small>}
    </div>
  )
}

export function Spark({ data, w = 80, h = 20, color }: { data: number[]; w?: number; h?: number; color?: string }) {
  if (data.length < 2) return <svg width={w} height={h} />
  const min = Math.min(...data), max = Math.max(...data), r = max - min || 1
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((v - min) / r) * (h - 2) - 1).toFixed(1)}`).join(" ")
  const c = color ?? (data[data.length - 1] >= data[0] ? "var(--t-up)" : "var(--t-down)")
  return (
    <svg width={w} height={h} style={{ display: "block" }}>
      <polyline points={pts} fill="none" stroke={c} strokeWidth="1.2" />
    </svg>
  )
}

export function Loading({ text = "Chargement…" }: { text?: string }) {
  return <div className="t-msg">{text}</div>
}

export function ErrorBox({ error }: { error: string }) {
  return <div className="t-err">{error}</div>
}

export function SourceNote({ source }: { source?: string | null }) {
  if (source === "demo") return <div className="t-demo">DONNÉES SIMULÉES (mode démonstration) : ne pas utiliser pour trader.</div>
  return null
}

export function Gauge({ pct, color }: { pct: number; color?: string }) {
  return (
    <div className="t-gauge">
      <i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  )
}

/** Rendu Markdown minimal et sûr (titres, listes, gras, italique, code) : aucun HTML injecté. */
export function Markdown({ text }: { text: string }) {
  const inline = (s: string, k: string): ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_|\*[^*]+\*)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={k + i}>{part.slice(2, -2)}</strong>
      if (/^`[^`]+`$/.test(part)) return <code key={k + i}>{part.slice(1, -1)}</code>
      if (/^(_[^_]+_|\*[^*]+\*)$/.test(part)) return <em key={k + i}>{part.slice(1, -1)}</em>
      return <Fragment key={k + i}>{part}</Fragment>
    })
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = (key: string) => {
    if (list.length) blocks.push(<ul key={key}>{list.map((l, i) => <li key={i}>{inline(l, `${key}-${i}-`)}</li>)}</ul>)
    list = []
  }
  text.split("\n").forEach((line, i) => {
    const t = line.trim()
    if (/^[-*•]\s+/.test(t) || /^\d+[.)]\s+/.test(t)) { list.push(t.replace(/^([-*•]|\d+[.)])\s+/, "")); return }
    flush(`l${i}`)
    if (!t) return
    if (/^#{1,2}\s/.test(t)) blocks.push(<h2 key={i}>{inline(t.replace(/^#+\s*/, ""), `h${i}`)}</h2>)
    else if (/^#{3,}\s/.test(t)) blocks.push(<h3 key={i}>{inline(t.replace(/^#+\s*/, ""), `h${i}`)}</h3>)
    else if (/^-{3,}$/.test(t)) blocks.push(<hr key={i} style={{ borderColor: "var(--t-line)" }} />)
    else blocks.push(<p key={i}>{inline(t, `p${i}`)}</p>)
  })
  flush("end")
  return <div className="t-md">{blocks}</div>
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="t-tabs">
      {options.map(([v, l]) => (
        <button key={v} data-on={v === value ? "1" : "0"} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  )
}

/** Couleur de fond pour une carte de chaleur (rendement en %). */
export function heat(v: number | null | undefined, scale = 3) {
  if (v == null) return "#151515"
  const a = Math.min(1, Math.abs(v) / scale)
  return v >= 0 ? `rgba(49,209,124,${0.12 + a * 0.55})` : `rgba(255,82,82,${0.12 + a * 0.55})`
}
