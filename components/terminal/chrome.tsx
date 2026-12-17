"use client"

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { FN, FUNCTIONS, SECTORS, SECTOR_SYMBOLS, type FnCode } from "@/lib/terminal/functions"
import { BOARD, ETF_EXTRA, resolveSymbol, TICKER_STRIP, UNIVERSE } from "@/lib/terminal/symbols"
import { useTerminal } from "@/lib/terminal/store"
import { useApi } from "./ui"

/** Tous les symboles proposés à la saisie (tableau, bandeau, classes d'actifs, univers actions). */
export const KNOWN_SYMBOLS = [...new Set([...BOARD.flatMap((b) => b.symbols), ...Object.values(SECTOR_SYMBOLS).flat(), ...TICKER_STRIP, ...Object.values(UNIVERSE).flat(), ...ETF_EXTRA])]
  .map((s) => resolveSymbol(s)?.symbol ?? s).filter((v, i, a) => a.indexOf(v) === i).sort()

/** Ferme un menu flottant au clic extérieur ou sur Échap. */
function useDismiss(open: boolean, close: () => void, ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close() }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close() }
    window.addEventListener("mousedown", onDown)
    window.addEventListener("keydown", onKey)
    return () => { window.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey) }
  }, [open, close, ref])
}

/** Pertinence d'une fonction pour une recherche : code exact, début du code, titre, puis description. */
const rank = (f: { code: string; title: string }, t: string) => (f.code === t ? 0 : f.code.startsWith(t) ? 1 : f.title.toUpperCase().includes(t) ? 2 : 3)

/** Sélecteur de fonction : code en clair, recherche, fonctions rangées par classe d'actifs. */
export function FnPicker({ value, onPick }: { value: FnCode; onPick: (f: FnCode) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(open, () => setOpen(false), ref)
  const list = useMemo(() => {
    const t = q.trim().toUpperCase()
    const order = SECTORS.map((s) => s.group).concat(["Outils"])
    return FUNCTIONS.filter((f) => !f.hidden && f.code !== "MENU")
      .filter((f) => !t || f.code.startsWith(t) || f.title.toUpperCase().includes(t) || f.help.toUpperCase().includes(t))
      .sort((a, b) => (t ? rank(a, t) - rank(b, t) : 0) || order.indexOf(a.group) - order.indexOf(b.group))
  }, [q])
  const pick = (f: FnCode) => { onPick(f); setOpen(false); setQ("") }
  return (
    <div className="t-pick" ref={ref}>
      <button className="t-fn" onClick={() => { setOpen((o) => !o); setSel(0) }} title={`${FN[value]?.title ?? value} · changer de fonction`}>{value}<span className="t-caret">▾</span></button>
      {open && (
        <div className="t-pop">
          <input autoFocus value={q} placeholder="Chercher une fonction (code ou mot)…" onChange={(e) => { setQ(e.target.value); setSel(0) }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(list.length - 1, s + 1)) }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
              else if (e.key === "Enter" && list[sel]) pick(list[sel].code)
            }} />
          <div className="t-pop-list">
            {list.map((f, k) => {
              const head = k === 0 || list[k - 1].group !== f.group
              return (
                <div key={f.code}>
                  {head && !q && <div className="t-pop-g">{f.group}</div>}
                  <button data-on={k === sel ? "1" : "0"} data-cur={f.code === value ? "1" : "0"} onMouseEnter={() => setSel(k)} onClick={() => pick(f.code)} title={f.help}>
                    <b>{f.code}</b><span>{f.title}</span>{q && <i>{f.group}</i>}
                  </button>
                </div>
              )
            })}
            {!list.length && <div className="t-dim" style={{ padding: 8 }}>Aucune fonction ne correspond.</div>}
          </div>
        </div>
      )}
    </div>
  )
}

/** Champ symbole du panneau, avec suggestions (symbole et nom). */
export function SymbolInput({ value, onCommit }: { value: string; onCommit: (s: string) => void }) {
  const [v, setV] = useState(value)
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => setV(value), [value])
  useDismiss(open, () => { setOpen(false); setV(value) }, ref)
  const t = v.trim().toUpperCase()
  const list = t && t !== value ? KNOWN_SYMBOLS.filter((s) => s.startsWith(t) || (resolveSymbol(s)?.name ?? "").toUpperCase().includes(t)).slice(0, 8) : []
  const commit = (s: string) => {
    const r = resolveSymbol(s)
    if (r) onCommit(r.symbol); else setV(value)
    setOpen(false)
  }
  return (
    <div className="t-pick" ref={ref}>
      <input className="t-sym" value={v} aria-label="Symbole du panneau" spellCheck={false}
        onFocus={(e) => { e.target.select(); setOpen(true) }}
        onChange={(e) => { setV(e.target.value.toUpperCase()); setOpen(true); setSel(0) }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(list.length - 1, s + 1)) }
          else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) }
          else if (e.key === "Enter") { commit(list[sel] ?? v); (e.target as HTMLInputElement).blur() }
          else if (e.key === "Escape") { setV(value); setOpen(false); (e.target as HTMLInputElement).blur() }
        }} />
      {open && list.length > 0 && (
        <div className="t-pop t-pop-sym">
          {list.map((s, k) => (
            <button key={s} data-on={k === sel ? "1" : "0"} onMouseDown={(e) => { e.preventDefault(); commit(s) }}><b>{s}</b><span>{resolveSymbol(s)?.name}</span></button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Isole un panneau : une erreur d'affichage n'emporte pas tout le terminal. */
export class PanelBoundary extends Component<{ children: ReactNode; label: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error) { console.error(`[terminal] ${this.props.label}`, error) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="t-err" role="alert">
        L&apos;écran {this.props.label} a rencontré une erreur d&apos;affichage ; les autres panneaux ne sont pas touchés.
        <div className="t-dim" style={{ marginTop: 4 }}>{this.state.error.message}</div>
        <button className="t-btn" style={{ marginTop: 8 }} onClick={() => this.setState({ error: null })}>Réessayer</button>
      </div>
    )
  }
}

/** Séparateurs à faire glisser entre les panneaux (tailles gardées d'une visite à l'autre ; double-clic : remise à 50/50). */
export function Splitters({ layout, gridRef }: { layout: number; gridRef: React.RefObject<HTMLElement | null> }) {
  const { split, setSplit } = useTerminal()
  if (layout < 2) return null
  const drag = (axis: "col" | "row") => (e: React.PointerEvent) => {
    e.preventDefault()
    const box = gridRef.current?.getBoundingClientRect()
    if (!box) return
    const move = (ev: PointerEvent) => setSplit(axis === "col" ? { col: (ev.clientX - box.left) / box.width } : { row: (ev.clientY - box.top) / box.height })
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); document.body.style.cursor = "" }
    document.body.style.cursor = axis === "col" ? "col-resize" : "row-resize"
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }
  return (
    <>
      <div className="t-split t-split-v" style={{ left: `${split.col * 100}%` }} onPointerDown={drag("col")} onDoubleClick={() => setSplit({ col: 0.5 })} title="Glisser pour redimensionner · double-clic : moitié-moitié" />
      {layout >= 3 && <div className="t-split t-split-h" style={{ top: `${split.row * 100}%`, left: layout === 3 ? `${split.col * 100}%` : 0 }} onPointerDown={drag("row")} onDoubleClick={() => setSplit({ row: 0.5 })} title="Glisser pour redimensionner · double-clic : moitié-moitié" />}
    </>
  )
}

/** Gabarit de grille selon la disposition et les tailles choisies. */
export function gridTemplate(layout: number, split: { col: number; row: number }) {
  const c = `${split.col}fr ${1 - split.col}fr`, r = `${split.row}fr ${1 - split.row}fr`
  return layout === 1 ? "1fr / 1fr" : layout === 2 ? `1fr / ${c}` : `${r} / ${c}`
}

type Src = { id: string; label: string; state: string }
/** Pastille d'état des sources de données dans la barre d'état (clic : écran STAT). */
export function SourcesDot({ onOpen }: { onOpen: () => void }) {
  const { data } = useApi<Src[]>("/api/terminal/data/status", 5 * 60_000)
  if (!data) return null
  const down = data.filter((s) => s.state.startsWith("en panne")), old = data.filter((s) => s.state === "ancienne" || s.state === "clé manquante")
  const tone = down.length ? "alert" : old.length ? "warn" : "ok"
  const label = down.length ? `${down.length} source${down.length > 1 ? "s" : ""} en panne` : old.length ? `${old.length} source${old.length > 1 ? "s" : ""} à vérifier` : "sources à jour"
  return (
    <button className="t-srcdot" data-s={tone} onClick={onOpen} title={[...down, ...old].map((s) => `${s.label} : ${s.state}`).join("\n") || "Toutes les sources répondent"}>
      <i />{label}
    </button>
  )
}
