"use client"

import { motion } from "motion/react"
import dynamic from "next/dynamic"
import { createContext, Fragment, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { useModerne } from "./theme"

const CourbeModerne = dynamic(() => import("./courbe").then((m) => m.CourbeModerne), { ssr: false, loading: () => <div className="m-courbe-attente" /> })

/** Heure de la dernière donnée reçue et source, remontées à l'en-tête du panneau (même en-tête partout). */
export type PanelMeta = { at: number; source: string | null }
export const PanelMetaCtx = createContext<((m: PanelMeta) => void) | null>(null)
const SOURCE_NAMES: Record<string, string> = { yahoo: "Yahoo", twelvedata: "Twelve Data", fred: "FRED", demo: "simulé", ff: "ForexFactory" }
const sourceOf = (j: unknown): string | null => {
  if (!j || typeof j !== "object" || Array.isArray(j)) return Array.isArray(j) && j[0] && typeof j[0] === "object" && "source" in j[0] ? String((j[0] as { source: unknown }).source ?? "") || null : null
  const v = (j as { source?: unknown }).source
  return typeof v === "string" ? SOURCE_NAMES[v] ?? v : null
}

/**
 * Cache du navigateur partagé par tous les panneaux : un écran déjà vu s'affiche tout de suite avec ses dernières données,
 * puis se met à jour en arrière-plan (« stale-while-revalidate »). Gardé en mémoire le temps de la session.
 */
const apiCache = new Map<string, { at: number; data: unknown }>()
const apiInflight = new Map<string, Promise<unknown>>()
const CACHE_MAX = 200

async function fetchApi(url: string): Promise<unknown> {
  const running = apiInflight.get(url)
  if (running) return running
  const p = (async () => {
    const res = await fetch(url, { cache: "no-store" })
    const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
    if (!res.ok || (json && typeof json === "object" && "error" in json && !Array.isArray(json) && Object.keys(json).length === 1)) {
      throw new Error((json as { error?: string }).error ?? `HTTP ${res.status}`)
    }
    apiCache.set(url, { at: Date.now(), data: json })
    if (apiCache.size > CACHE_MAX) apiCache.delete(apiCache.keys().next().value as string)
    return json
  })().finally(() => apiInflight.delete(url))
  apiInflight.set(url, p)
  return p
}

/** Précharge une adresse dans le cache (sans erreur visible) : utilisé pendant les temps morts. */
export function prefetchApi(url: string, maxAgeMs = 5 * 60_000): Promise<void> {
  const hit = apiCache.get(url)
  if (hit && Date.now() - hit.at < maxAgeMs) return Promise.resolve()
  return fetchApi(url).then(() => {}, () => {})
}

/** Requête JSON avec cache partagé et rafraîchissement périodique optionnel. `stale` : données du cache en cours de mise à jour. */
export function useApi<T>(url: string | null, refreshMs = 0) {
  const cachedNow = url ? (apiCache.get(url)?.data as T | undefined) ?? null : null
  const [data, setData] = useState<T | null>(cachedNow)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [stale, setStale] = useState(false)
  const seq = useRef(0)
  const report = useContext(PanelMetaCtx)
  const load = useCallback(async () => {
    if (!url) return
    const id = ++seq.current
    setLoading(true)
    try {
      const json = await fetchApi(url)
      if (id !== seq.current) return
      setData(json as T)
      setError(null)
      setStale(false)
      report?.({ at: Date.now(), source: sourceOf(json) })
    } catch (e) {
      if (id === seq.current) { setError((e as Error).message); setStale(false) }
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [url, report])
  useEffect(() => {
    const hit = url ? apiCache.get(url) : undefined
    setData((hit?.data as T | undefined) ?? null)
    setStale(!!hit)
    setError(null)
    if (hit) report?.({ at: hit.at, source: sourceOf(hit.data) })
    load()
    if (!refreshMs) return
    const t = setInterval(() => { if (document.visibilityState === "visible") load() }, refreshMs)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, refreshMs])
  return { data, error: data && error ? null : error, staleError: data ? error : null, loading, stale, reload: load, setData }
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

/** Mini-courbe. `fluid` : prend toute la largeur disponible ; `area` : remplit sous la courbe. */
export function Spark({ data, w = 80, h = 20, color, fluid, area }: { data: number[]; w?: number; h?: number; color?: string; fluid?: boolean; area?: boolean }) {
  const moderne = useModerne(), id = useId()
  if (data.length < 2) return <svg width={fluid ? "100%" : w} height={h} />
  const min = Math.min(...data), max = Math.max(...data), r = max - min || 1
  const pts = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - ((v - min) / r) * (h - 2) - 1).toFixed(1)}`).join(" ")
  const c = color ?? (data[data.length - 1] >= data[0] ? "var(--t-up)" : "var(--t-down)")
  if (moderne) return (
    <svg width={fluid ? "100%" : w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: "block" }}>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={c} stopOpacity={0.32} /><stop offset="1" stopColor={c} stopOpacity={0} /></linearGradient></defs>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={c} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
  return (
    <svg width={fluid ? "100%" : w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ display: "block" }}>
      {area && <polygon points={`0,${h} ${pts} ${w},${h}`} fill={c} opacity={0.1} />}
      <polyline points={pts} fill="none" stroke={c} strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** Squelette animé pendant le chargement ; au-delà de 3 secondes, le temps écoulé s'affiche (écrans calculés à la demande). */
export function Loading({ text = "Chargement…" }: { text?: string }) {
  const [sec, setSec] = useState(0)
  useEffect(() => { const t0 = Date.now(); const t = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t) }, [])
  return (
    <div className="t-skel" role="status" aria-label={text}>
      {[92, 76, 84, 60, 70].map((w, i) => <i key={i} style={{ width: `${w}%` }} />)}
      <small>{text}{sec >= 3 ? ` · calcul en cours, ${sec} s` : ""}{sec >= 15 ? " (premier calcul de la journée : les suivants seront instantanés)" : ""}</small>
    </div>
  )
}

/** Carte avec en-tête (titre, sous-titre, éléments à droite) et teinte facultative. */
export function Card({ title, sub, right, tone, children, bodyStyle }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; tone?: "up" | "down" | "amber"; children: ReactNode; bodyStyle?: React.CSSProperties }) {
  return (
    <div className="t-card" data-tone={tone}>
      <div className="t-card-h"><span>{title}</span>{sub != null && <span className="t-card-sub">{sub}</span>}<span style={{ flex: 1 }} />{right}</div>
      <div className="t-card-b" style={bodyStyle}>{children}</div>
    </div>
  )
}

/** Jauge avec libellé et valeur : `pct` de remplissage, couleur selon le seuil. */
export function Meter({ label, value, pct, tone }: { label: ReactNode; value: ReactNode; pct: number; tone?: "up" | "down" | "amber" }) {
  const c = tone === "down" ? "var(--t-down)" : tone === "up" ? "var(--t-up)" : "var(--t-amber)"
  return (
    <div className="t-meter">
      <div className="t-meter-top"><span className="t-label">{label}</span><b className="t-num">{value}</b></div>
      <Gauge pct={pct} color={c} />
    </div>
  )
}

/** Pastille colorée (haussier, baissier, à surveiller). */
export function Pill({ tone, children }: { tone?: "up" | "down" | "amber"; children: ReactNode }) {
  return <span className={`t-pill ${tone ?? ""}`}>{children}</span>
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
    // italique : _texte_ seulement hors d'un mot (un nom de fichier comme candidats_oos_corrige.csv reste intact)
    s.split(/(\*\*[^*]+\*\*|`[^`]+`|(?<![\w])_[^_\s][^_]*_(?![\w])|\*[^*\s][^*]*\*)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={k + i}>{part.slice(2, -2)}</strong>
      if (/^`[^`]+`$/.test(part)) return <code key={k + i}>{part.slice(1, -1)}</code>
      if (/^(_[^_]+_|\*[^*]+\*)$/.test(part)) return <em key={k + i}>{part.slice(1, -1)}</em>
      return <Fragment key={k + i}>{part}</Fragment>
    })
  const blocks: ReactNode[] = []
  let list: string[] = []
  let table: string[][] = []
  const cells = (t: string) => t.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim())
  const flush = (key: string) => {
    if (list.length) blocks.push(<ul key={key}>{list.map((l, i) => <li key={i}>{inline(l, `${key}-${i}-`)}</li>)}</ul>)
    list = []
    if (table.length) {
      const [head, ...rows] = table
      blocks.push(
        <table key={`${key}t`} className="t-table" style={{ margin: "6px 0", width: "auto" }}>
          <thead><tr>{head.map((c, j) => <th key={j} className={j ? undefined : "l"}>{inline(c, `${key}h${j}`)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? undefined : "l"}>{inline(c, `${key}c${i}-${j}`)}</td>)}</tr>)}</tbody>
        </table>,
      )
      table = []
    }
  }
  text.split("\n").forEach((line, i) => {
    const t = line.trim()
    // tableau : lignes « | a | b | » consécutives ; la ligne de séparation |---| est ignorée
    if (/^\|.*\|$/.test(t)) { if (!/^\|[\s:|-]+\|$/.test(t)) table.push(cells(t)); return }
    if (table.length) flush(`t${i}`)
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
  const moderne = useModerne(), id = useId()
  return (
    <div className="t-tabs">
      {options.map(([v, l]) => (
        <button key={v} data-on={v === value ? "1" : "0"} onClick={() => onChange(v)}>
          {moderne ? <>{v === value && <motion.i layoutId={id} className="m-pastille" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}<span>{l}</span></> : l}
        </button>
      ))}
    </div>
  )
}

/** Couleur de fond pour une carte de chaleur (rendement en %). */
export function heat(v: number | null | undefined, scale = 3) {
  if (v == null) return "var(--x151515,#151515)"
  const a = Math.min(1, Math.abs(v) / scale)
  return v >= 0 ? `rgb(var(--h-up,49 209 124) / ${0.12 + a * 0.55})` : `rgb(var(--h-down,255 82 82) / ${0.12 + a * 0.55})`
}

export type LinePoint = { date: string; value: number }
export type LineSeries = { name: string; color: string; points: LinePoint[]; right?: boolean; dashed?: boolean }

type CourbeProps = { series: LineSeries[]; h?: number; unitLeft?: string; unitRight?: string; zero?: boolean }
/** Courbes datées : SVG d'origine, ou graphique interactif (survol, périodes) avec le thème moderne. */
export function LineChart(p: CourbeProps) { return useModerne() ? <CourbeModerne {...p} /> : <CourbeClassique {...p} /> }

/** Courbes datées en SVG, avec un second axe à droite pour les séries marquées `right`. */
function CourbeClassique({ series, h = 170, unitLeft = "", unitRight = "", zero = false }: CourbeProps) {
  const W = 640, padL = 44, padR = series.some((s) => s.right) ? 48 : 10, padT = 8, padB = 18
  const all = series.flatMap((s) => s.points)
  if (all.length < 2) return <div className="t-dim">Pas assez de données pour le graphique.</div>
  const t = (d: string) => Date.parse(d)
  const t0 = Math.min(...all.map((p) => t(p.date))), t1 = Math.max(...all.map((p) => t(p.date)))
  const x = (d: string) => padL + ((t(d) - t0) / (t1 - t0 || 1)) * (W - padL - padR)
  const range = (right: boolean) => {
    const v = series.filter((s) => !!s.right === right).flatMap((s) => s.points.map((p) => p.value))
    if (!v.length) return null
    let lo = Math.min(...v), hi = Math.max(...v)
    if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
    const m = (hi - lo) * 0.06 || 1
    return { lo: lo - m, hi: hi + m }
  }
  const L = range(false), R = range(true)
  const y = (v: number, r: { lo: number; hi: number }) => padT + (1 - (v - r.lo) / (r.hi - r.lo)) * (h - padT - padB)
  const ticks = (r: { lo: number; hi: number }) => Array.from({ length: 4 }, (_, i) => r.lo + ((i + 0.5) / 4) * (r.hi - r.lo))
  const lab = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2))
  const years = [...new Set(all.map((p) => p.date.slice(0, 4)))]
  const xLabels = years.length > 1 ? years.map((yv) => `${yv}-01-01`).filter((d) => t(d) >= t0 && t(d) <= t1) : [new Date(t0).toISOString().slice(0, 10), new Date(t1).toISOString().slice(0, 10)]
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${h}`} style={{ width: "100%", maxHeight: h + 40 }}>
        {L && ticks(L).map((v) => <g key={`l${v}`}><line x1={padL} x2={W - padR} y1={y(v, L)} y2={y(v, L)} stroke="var(--x1c1c1c,#1c1c1c)" /><text x={4} y={y(v, L) + 3} fill="var(--x777,#777)" fontSize="10">{lab(v)}{unitLeft}</text></g>)}
        {R && ticks(R).map((v) => <text key={`r${v}`} x={W - padR + 4} y={y(v, R) + 3} fill="var(--x777,#777)" fontSize="10">{lab(v)}{unitRight}</text>)}
        {zero && L && L.lo < 0 && L.hi > 0 && <line x1={padL} x2={W - padR} y1={y(0, L)} y2={y(0, L)} stroke="var(--x444,#444)" />}
        {xLabels.map((d) => <text key={d} x={x(d)} y={h - 4} fill="var(--x666,#666)" fontSize="10" textAnchor="middle">{years.length > 1 ? d.slice(0, 4) : d}</text>)}
        {series.map((s) => {
          const r = s.right ? R : L
          if (!r || s.points.length < 2) return null
          return <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={1.5} strokeDasharray={s.dashed ? "4 3" : undefined} points={s.points.map((p) => `${x(p.date).toFixed(1)},${y(p.value, r).toFixed(1)}`).join(" ")} />
        })}
      </svg>
      <div className="t-row" style={{ gap: 12 }}>
        {series.map((s) => <span key={s.name} className="t-muted"><i style={{ display: "inline-block", width: 10, height: 2, background: s.color, verticalAlign: "middle", marginRight: 4 }} />{s.name}{s.right ? " (axe droit)" : ""}</span>)}
      </div>
    </div>
  )
}

/** Jauge de 0 à 100 en demi-cercle. `scale` nomme les deux extrémités ; `hint` dit en une phrase ce que la valeur change pour le trading. */
export function Dial({ value, label, invert = false, scale, hint }: { value: number | null; label: string; invert?: boolean; scale?: [string, string]; hint?: string }) {
  const v = value == null ? null : Math.max(0, Math.min(100, value))
  const a = v == null ? 0 : (v / 100) * Math.PI
  const cx = 60, cy = 58, r = 48
  const px = cx - r * Math.cos(a), py = cy - r * Math.sin(a)
  const good = v == null ? "var(--x666,#666)" : (invert ? 100 - v : v) >= 60 ? "var(--t-up)" : (invert ? 100 - v : v) <= 40 ? "var(--t-down)" : "var(--t-alerte,var(--t-amber))"
  const moderne = useModerne()
  if (moderne) return (
    <div className="m-cadran">
      <svg viewBox="0 0 120 70">
        <path d="M 14 60 A 46 46 0 0 1 106 60" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth={7} strokeLinecap="round" />
        {v != null && <motion.path d="M 14 60 A 46 46 0 0 1 106 60" fill="none" stroke={good} strokeWidth={7} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.001, v / 100) }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />}
        <text x={60} y={57} textAnchor="middle">{v == null ? "–" : Math.round(v)}</text>
      </svg>
      {scale && <div className="m-cadran-ech"><span>{scale[0]}</span><span>{scale[1]}</span></div>}
      <b>{label}</b>
      {hint && <p>{hint}</p>}
    </div>
  )
  return (
    <div style={{ textAlign: "center" }}>
      <svg viewBox="0 0 120 66" style={{ width: 140 }}>
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="var(--x222,#222)" strokeWidth={9} />
        {v != null && <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${px.toFixed(1)} ${py.toFixed(1)}`} fill="none" stroke={good} strokeWidth={9} />}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="var(--xfff,#fff)" fontSize="20" fontWeight="700">{v == null ? "—" : Math.round(v)}</text>
      </svg>
      {scale && <div className="t-dim" style={{ display: "flex", justifyContent: "space-between", width: 160, margin: "-2px auto 2px", fontSize: 10, whiteSpace: "nowrap" }}><span>0 {scale[0]}</span><span>{scale[1]} 100</span></div>}
      <div style={{ color: good, fontWeight: 700 }}>{label}</div>
      {hint && <div className="t-muted" style={{ fontSize: 11, maxWidth: 220, margin: "2px auto 0" }}>{hint}</div>}
    </div>
  )
}

/** Pastille d'état ok / attention / alerte. */
export function StatusDot({ s }: { s: "ok" | "warn" | "alert" }) {
  return <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", marginRight: 6, background: s === "ok" ? "var(--t-up)" : s === "warn" ? "var(--t-alerte,var(--t-amber))" : "var(--t-down)" }} />
}

export const ago = (iso: string | null | undefined) => {
  if (!iso) return "—"
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (!Number.isFinite(m)) return "—"
  if (m < 1) return "à l'instant"
  if (m < 60) return `il y a ${m} min`
  if (m < 48 * 60) return `il y a ${Math.round(m / 60)} h`
  return `il y a ${Math.round(m / 1440)} j`
}
export const parisTime = (ms: number) => new Date(ms).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })

/**
 * Prix qui clignote vert ou rouge à chaque changement (comme sur un terminal de marché).
 * Format : 2 décimales pour les indices et l'or, 5 pour le forex (passées par `d`).
 */
export function Flash({ v, d = 2 }: { v: number | null | undefined; d?: number }) {
  const prev = useRef<number | null | undefined>(v)
  const [dir, setDir] = useState<"up" | "down" | null>(null)
  useEffect(() => {
    if (v != null && prev.current != null && v !== prev.current) {
      setDir(v > prev.current ? "up" : "down")
      const id = setTimeout(() => setDir(null), 900)
      prev.current = v
      return () => clearTimeout(id)
    }
    prev.current = v
  }, [v])
  return <span className={dir ? `t-flash-${dir}` : undefined}>{fmt(v, d)}</span>
}

/**
 * Bouton « 🔔 » : pose une alerte de prix sur un niveau (au-dessus ou en dessous selon le prix actuel).
 * Prévenu dans le navigateur quand le terminal est ouvert, sur Telegram sinon.
 */
export function AlertBtn({ symbol, level, price, note, label }: { symbol: string; level: number; price: number | null | undefined; note: string; label?: string }) {
  const [state, setState] = useState<"idle" | "ok" | "err">("idle")
  const kind = price != null && level < price ? "below" : "above"
  return (
    <button
      className="t-btn"
      style={{ padding: "0 6px", fontSize: 11, lineHeight: "18px", borderColor: state === "ok" ? "var(--t-up)" : undefined, color: state === "ok" ? "var(--t-up)" : state === "err" ? "var(--t-down)" : undefined }}
      title={`Alerte quand ${symbol} ${kind === "above" ? "monte à" : "descend à"} ${level} (${note})`}
      disabled={state === "ok"}
      onClick={async (e) => {
        e.stopPropagation()
        try { await postJson("/api/terminal/alerts", { symbol, kind, value: +level.toPrecision(10), note }); setState("ok"); window.dispatchEvent(new Event("ttb-alerte-creee")) } catch { setState("err") }
      }}
    >{state === "ok" ? "✓ alerte" : `🔔${label ? ` ${label}` : ""}`}</button>
  )
}
