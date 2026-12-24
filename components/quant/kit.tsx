"use client"

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useModerne } from "@/components/terminal/theme"
import { fmt, fmtSigned } from "@/components/terminal/ui"
import type { Day } from "@/lib/terminal/bot-calc"
import { baisseMax, type TradeR } from "@/lib/quant/calc"

/** Évite « −0,00 ». */
const net = (v: number, d: number) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v)
/** Couleurs des séries, dans cet ordre (vérifiées pour les daltoniens sur ce fond). */
export const C = ["#8b6cf0", "#1f9e8f", "#d08a1e", "#d4568f", "#3f86e0"]
export const VERT = "var(--x2fd27f,#2fd27f)", ROUGE = "var(--xff5a5f,#ff5a5f)", GRIS = "var(--x6d6885,#6d6885)"
export const R = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "–" : `${fmtSigned(net(v, d), d)} R`)
export const pc = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "–" : `${fmt(net(v * 100, d), d)} %`)
export const jourFr = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "–")
export const ton = (v: number | null | undefined) => (v == null || v === 0 ? "" : v > 0 ? "t-up" : "t-down")

export function Bloc({ titre, aide, droite, c, children }: { titre: ReactNode; aide?: ReactNode; droite?: ReactNode; c?: string; children: ReactNode }) {
  return <section className={`q-bloc ${c ?? ""}`}><h3><span>{titre}</span>{droite && <span className="t-row" style={{ fontWeight: 400 }}>{droite}</span>}</h3>{aide && <p className="q-sub">{aide}</p>}{children}</section>
}
export function Chiffre({ nom, v, sous, cls }: { nom: ReactNode; v: ReactNode; sous?: ReactNode; cls?: string }) { return <div><span>{nom}</span><b className={cls}>{v}</b>{sous && <small>{sous}</small>}</div> }
export const Attente = ({ t = "Calcul…" }: { t?: string }) => <div className="t-skel"><i /><i style={{ width: "80%" }} /><i style={{ width: "55%" }} /><small>{t}</small></div>

function useLargeur() {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(0)
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const m = () => setW(el.clientWidth); m(); const o = new ResizeObserver(m); o.observe(el); return () => o.disconnect() }, [])
  return [ref, w] as const
}
function graduations(lo: number, hi: number, n = 4) { const e = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(e)), k = [1, 2, 2.5, 5, 10].find((x) => x * p >= e)! * p, out: number[] = []; for (let v = Math.ceil(lo / k) * k; v <= hi + 1e-9; v += k) out.push(Math.abs(v) < k / 1e6 ? 0 : v); return out }

export type Serie = { nom: string; couleur: string; v: (number | null)[]; pointille?: boolean; fin?: boolean }
/** Courbes sur un axe commun, avec bandes, repères et lecture au survol. */
export function Courbes({ series, x, h = 220, f = (v) => fmt(v, 1), bandes = [], reperes = [], zone, zero, xf = (s) => s }: { series: Serie[]; x: string[]; h?: number; f?: (v: number) => string; bandes?: { bas: (number | null)[]; haut: (number | null)[]; couleur: string; nom?: string }[]; reperes?: { v: number; nom: string; couleur?: string }[]; zone?: { de: number; nom: string }; zero?: boolean; xf?: (s: string) => string }) {
  const [ref, W] = useLargeur(), [i, setI] = useState<number | null>(null), n = x.length
  const g = useMemo(() => {
    let lo = Infinity, hi = -Infinity; const va = (v: number | null | undefined) => { if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v } }
    series.forEach((s) => s.v.forEach(va)); bandes.forEach((b) => { b.bas.forEach(va); b.haut.forEach(va) }); reperes.forEach((r) => va(r.v)); if (zero) va(0)
    if (!(hi > -Infinity)) return null; const m = (hi - lo) * 0.05 || Math.abs(hi) * 0.05 || 1; return { lo: lo - m, hi: hi + m }
  }, [series, bandes, reperes, zero])
  if (!g || n < 2) return <div ref={ref} className="t-dim">Pas encore assez de données pour tracer une courbe.</div>
  const gr = graduations(g.lo, g.hi), L = Math.max(...gr.map((v) => f(v).length)) * 6.4 + 10, D = 10, H = 10, B = 20, X = (k: number) => L + (k / (n - 1)) * (W - L - D), Y = (v: number) => H + (1 - (v - g.lo) / (g.hi - g.lo)) * (h - H - B)
  const trace = (v: (number | null)[]) => { let d = "", l = false; const pas = Math.max(1, Math.floor(n / Math.max(300, W * 1.5))); for (let k = 0; k < n; k++) { if (k % pas && k !== n - 1) continue; const y = v[k]; if (y == null || !Number.isFinite(y)) { l = false; continue } d += `${l ? "L" : "M"}${X(k).toFixed(1)},${Y(y).toFixed(1)}`; l = true } return d }
  const aire = (b: { bas: (number | null)[]; haut: (number | null)[] }) => { const k = b.haut.map((v, j) => (v != null && b.bas[j] != null ? j : -1)).filter((j) => j >= 0); return k.length < 2 ? "" : `M${k.map((j) => `${X(j).toFixed(1)},${Y(b.haut[j]!).toFixed(1)}`).join("L")}L${k.reverse().map((j) => `${X(j).toFixed(1)},${Y(b.bas[j]!).toFixed(1)}`).join("L")}Z` }
  const nb = Math.max(2, Math.min(7, Math.floor(W / 130))), xs = Array.from({ length: nb }, (_, k) => Math.round((k / (nb - 1)) * (n - 1)))
  return (
    <div>
      {(series.filter((s) => !s.fin).length > 1 || bandes.some((b) => b.nom)) && <div className="q-leg">{series.filter((s) => !s.fin).map((s) => <span key={s.nom}><i style={{ background: s.couleur }} />{s.nom}</span>)}{bandes.filter((b) => b.nom).map((b) => <span key={b.nom}><i style={{ background: b.couleur, height: 9, opacity: 0.5 }} />{b.nom}</span>)}</div>}
      <div ref={ref} style={{ position: "relative" }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setI(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - L) / (W - L - D)) * (n - 1))))) }} onPointerLeave={() => setI(null)}>
        {W > 0 && <svg className="q-svg" height={h} viewBox={`0 0 ${W} ${h}`} role="img" aria-label={series.map((s) => s.nom).join(", ")}>
          {zone && <><rect x={X(zone.de)} y={H} width={Math.max(0, W - D - X(zone.de))} height={h - H - B} fill="var(--xb39dff,#b39dff)" opacity={0.07} /><text x={X(zone.de) + 6} y={H + 12}>{zone.nom}</text></>}
          {gr.map((v) => <g key={v}><line x1={L} x2={W - D} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--x4a4465,#4a4465)" : "var(--x211d30,#211d30)"} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{f(v)}</text></g>)}
          {xs.map((k, j) => <text key={j} x={X(k)} y={h - 5} textAnchor={j === 0 ? "start" : j === nb - 1 ? "end" : "middle"}>{xf(x[k])}</text>)}
          {bandes.map((b, k) => <path key={k} d={aire(b)} fill={b.couleur} opacity={0.16} />)}
          {reperes.map((r) => <g key={r.nom}><line x1={L} x2={W - D} y1={Y(r.v)} y2={Y(r.v)} stroke={r.couleur ?? GRIS} strokeDasharray="5 4" /><text x={W - D - 4} y={Y(r.v) - 5} textAnchor="end">{r.nom}</text></g>)}
          {series.map((s) => <path key={s.nom} d={trace(s.v)} fill="none" stroke={s.couleur} strokeWidth={s.fin ? 1 : 2} opacity={s.fin ? 0.3 : 1} strokeDasharray={s.pointille ? "5 4" : undefined} strokeLinejoin="round" />)}
          {i != null && <><line x1={X(i)} x2={X(i)} y1={H} y2={h - B} stroke="var(--x6d6885,#6d6885)" />{series.filter((s) => !s.fin && s.v[i] != null).map((s) => <circle key={s.nom} cx={X(i)} cy={Y(s.v[i]!)} r={4} fill={s.couleur} stroke="var(--x13111c,#13111c)" strokeWidth={2} />)}</>}
        </svg>}
        {i != null && <div className="q-bulle" style={{ top: 8, ...(X(i) > W / 2 ? { right: W - X(i) + 12 } : { left: X(i) + 12 }) }}><b>{xf(x[i])}</b>{series.filter((s) => !s.fin && s.v[i] != null).map((s) => <div key={s.nom}><i style={{ background: s.couleur }} />{s.nom} <b>{f(s.v[i]!)}</b></div>)}{bandes.filter((b) => b.nom && b.bas[i] != null).map((b) => <div key={b.nom} className="t-muted">{b.nom} : {f(b.bas[i]!)} à {f(b.haut[i]!)}</div>)}</div>}
      </div>
    </div>
  )
}

/** Histogramme ou barres datées ; vert et rouge selon le signe si `signe`. */
export function Barres({ d, h = 140, f = (v) => fmt(v, 1), signe, couleur = C[0], ref0 }: { d: { x: string; v: number; repere?: boolean }[]; h?: number; f?: (v: number) => string; signe?: boolean; couleur?: string; ref0?: { v: number; nom: string } }) {
  const [ref, W] = useLargeur(), [i, setI] = useState<number | null>(null), moderne = useModerne(), id = useId(); if (!d.length) return <div ref={ref} className="t-dim">Rien à afficher.</div>
  const lo = Math.min(0, ...d.map((x) => x.v)), hi = Math.max(0, ...d.map((x) => x.v), ref0?.v ?? 0), gr = graduations(lo, hi || 1, 3), L = Math.max(...gr.map((v) => f(v).length)) * 6.4 + 10, B = 20, H = 8, p = (W - L - 6) / d.length, Y = (v: number) => H + (1 - (v - lo) / (hi - lo || 1)) * (h - H - B), e = p > 4 ? 2 : 0, pas = Math.max(1, Math.ceil((d[0].x.length * 7 + 14) / p))
  return <div ref={ref} style={{ position: "relative" }} onPointerMove={(ev) => { const r = ev.currentTarget.getBoundingClientRect(), k = Math.floor((ev.clientX - r.left - L) / p); setI(k >= 0 && k < d.length ? k : null) }} onPointerLeave={() => setI(null)}>
    {W > 0 && <svg className="q-svg" height={h} viewBox={`0 0 ${W} ${h}`}>
      {moderne && <defs>{([["h", "#7af0c4", "#1d9a70"], ["b", "#b93a55", "#ff8fa2"], ["n", "#f7bd72", "#69b2f3"], ["r", "#fff1d6", "#f5b65f"]] as const).map(([k, a, b]) => <linearGradient key={k} id={`${id}${k}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>)}</defs>}
      {gr.map((v) => <g key={v}><line x1={L} x2={W} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? "var(--x4a4465,#4a4465)" : "var(--x211d30,#211d30)"} /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{f(v)}</text></g>)}
      {d.map((x, k) => { const a = Y(Math.max(0, x.v)), b = Y(Math.min(0, x.v)), l = Math.max(1, Math.min(24, p - e)); return <rect key={k} x={L + k * p + (p - l) / 2} y={a} width={l} height={Math.max(x.v ? 1 : 0, b - a)} rx={Math.min(moderne ? 7 : 3, l / 3)} fill={moderne ? `url(#${id}${signe ? (x.v >= 0 ? "h" : "b") : x.repere ? "r" : "n"})` : signe ? (x.v >= 0 ? VERT : ROUGE) : x.repere ? "var(--xd08a1e,#d08a1e)" : couleur} opacity={i == null || i === k ? 0.95 : 0.5} /> })}
      {ref0 && <><line x1={L} x2={W} y1={Y(ref0.v)} y2={Y(ref0.v)} stroke={GRIS} strokeDasharray="5 4" /><text x={W - 4} y={Y(ref0.v) - 4} textAnchor="end">{ref0.nom}</text></>}
      {d.map((x, k) => k % pas === 0 && <text key={k} x={L + (k + 0.5) * p} y={h - 5} textAnchor="middle">{x.x}</text>)}
    </svg>}
    {i != null && d[i] && <div className="q-bulle" style={{ top: 4, ...(i > d.length / 2 ? { right: W - (L + i * p) + 8 } : { left: L + (i + 1) * p + 8 }) }}>{d[i].x} : <b>{f(d[i].v)}</b></div>}
  </div>
}

/** Carte de chaleur divergente (rouge, neutre, vert) avec la valeur écrite dans chaque case. */
export function Carte({ lignes, colonnes, v, f = (x) => fmt(net(x, 2), 2), ech, choisi, onClic, coin = "", deux, l0 = "minmax(64px, 1.4fr)" }: { lignes: string[]; colonnes: string[]; v: (number | null)[][]; f?: (x: number) => string; ech?: number; choisi?: [number, number] | null; onClic?: (l: number, c: number) => void; coin?: string; deux?: boolean; l0?: string }) {
  const m = ech ?? Math.max(1e-9, ...v.flat().filter((x): x is number => x != null).map(Math.abs))
  const fond = (x: number | null) => { if (x == null) return "transparent"; if (Math.abs(x) < m * 0.004) return "rgba(140,135,160,.1)"; const a = Math.min(1, Math.abs(x) / m); return deux ? `rgba(${x > 0 ? "139,108,240" : "208,138,30"},${0.08 + a * 0.6})` : `rgba(${x > 0 ? "47,190,120" : "235,80,86"},${0.08 + a * 0.55})` }
  return <div className="q-tab"><div className="q-carte" style={{ gridTemplateColumns: `${l0} repeat(${colonnes.length}, minmax(38px, 1fr))` }}>
    <span className="t g">{coin}</span>{colonnes.map((c, j) => <span key={j} className="t">{c}</span>)}
    {lignes.map((l, i) => [<span key={`l${i}`} className="t g" title={l}>{l}</span>, ...colonnes.map((c, j) => onClic ? <button key={`${i}-${j}`} style={{ background: fond(v[i][j]) }} data-on={choisi?.[0] === i && choisi[1] === j ? "1" : "0"} title={`${l} · ${c}`} onClick={() => onClic(i, j)}>{v[i][j] == null ? "" : f(v[i][j]!)}</button> : <span key={`${i}-${j}`} style={{ background: fond(v[i][j]) }} title={`${l} · ${c}`}>{v[i][j] == null ? "" : f(v[i][j]!)}</span>)])}
  </div></div>
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
export function TableMois({ m }: { m: { mois: string; r: number }[] }) {
  const an = [...new Set(m.map((x) => x.mois.slice(0, 4)))], k = new Map(m.map((x) => [x.mois, x.r])), v = an.map((a) => { const l = MOIS.map((_, i) => k.get(`${a}-${String(i + 1).padStart(2, "0")}`) ?? null); return [...l, l.reduce<number>((s, x) => s + (x ?? 0), 0)] })
  return <Carte lignes={an} colonnes={[...MOIS, "Année"]} v={v} f={(x) => fmtSigned(net(x, 1), 1)} ech={Math.max(2, ...v.flatMap((l) => l.slice(0, 12)).map((x) => Math.abs(x ?? 0)))} l0="52px" />
}
/** Cumul en R trade après trade, avec la baisse depuis le plus haut en chiffres. */
export function Cumul({ t, h = 230, zone, extra }: { t: TradeR[]; h?: number; zone?: string; extra?: Serie[] }) {
  const s = useMemo(() => [...t].sort((a, b) => a.sortie.localeCompare(b.sortie)), [t]), { x, v } = useMemo(() => { let c = 0; return { x: s.map((q) => q.sortie), v: s.map((q) => (c += q.r)) } }, [s]), k = zone ? x.findIndex((d) => d >= zone) : -1
  return <Courbes h={h} x={x} series={[{ nom: "Cumul", couleur: C[0], v }, ...(extra ?? [])]} f={(q) => `${fmt(q, 0)} R`} zero zone={k > 0 ? { de: k, nom: "réserve" } : undefined} xf={(d) => new Date(d).toLocaleDateString("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" })} />
}
export const baisse = (t: TradeR[]) => baisseMax([...t].sort((a, b) => a.sortie.localeCompare(b.sortie)).map((x) => x.r)).max
export function Histo({ v, pas, f, repere }: { v: number[]; pas: number; f: (x: number) => string; repere?: number }) {
  const k = (x: number) => Math.round(x / pas), lo = k(Math.min(...v)), hi = k(Math.max(...v)), n = Array(Math.min(80, Math.max(1, hi - lo + 1))).fill(0) as number[]; for (const x of v) n[Math.min(n.length - 1, k(x) - lo)]++
  return <Barres d={n.map((q, i) => ({ x: f((lo + i) * pas || 0), v: q, repere: repere != null && k(repere) - lo === i }))} f={(q) => fmt(q, 0)} />
}

// ─── Historiques journaliers (10 ans), gardés en mémoire pendant la visite ───
type Rep = { series: Record<string, { source: string | null; erreur: string | null; b: [string, number, number, number, number][] }> }
const cache = new Map<string, Promise<{ jours: Day[]; erreur: string | null }>>()
function charge(l: string[]) {
  const manque = l.filter((s) => !cache.has(s))
  for (let i = 0; i < manque.length; i += 5) {
    const lot = manque.slice(i, i + 5), p = fetch(`/api/quant?s=${encodeURIComponent(lot.join(","))}`).then(async (r) => { const j = (await r.json()) as Rep & { error?: string }; if (!r.ok) throw new Error(j.error ?? `Erreur ${r.status}`); return j })
    lot.forEach((s) => { const q = p.then((j) => { const x = j.series[s] ?? j.series[Object.keys(j.series)[lot.indexOf(s)]]; return { jours: (x?.b ?? []).map((b) => ({ date: b[0], o: b[1], h: b[2], l: b[3], c: b[4] })), erreur: x?.b.length ? null : x?.erreur ?? "aucune donnée" } }); q.then((x) => { if (x.erreur) cache.delete(s) }, () => cache.delete(s)); cache.set(s, q) })
  }
  return Promise.all(l.map((s) => cache.get(s)!.catch((e) => ({ jours: [] as Day[], erreur: (e as Error).message }))))
}
/** Séances de chaque symbole demandé. `D` reste celui d'avant pendant un nouveau chargement. */
export function useJours(sy: string[]) {
  const cle = sy.join(","), [e, setE] = useState<{ cle: string; D: Record<string, Day[]>; erreurs: string[] }>({ cle: "", D: {}, erreurs: [] })
  useEffect(() => { let ok = true; if (!cle) return; const l = cle.split(","); charge(l).then((r) => { if (ok) setE({ cle, D: Object.fromEntries(l.map((s, i) => [s, r[i].jours])), erreurs: l.flatMap((s, i) => (r[i].erreur ? [`${s} : ${r[i].erreur}`] : [])) }) }); return () => { ok = false } }, [cle])
  const m = new Set(e.erreurs.map((x) => x.split(" : ").slice(1).join(" : ")))
  return { D: e.D, pret: e.cle === cle && !!cle, erreurs: e.erreurs.length > 2 && m.size === 1 ? [`${e.erreurs.length} marchés, ${[...m][0]}`] : e.erreurs }
}
export function lis<T>(k: string, d: T): T { try { const v = localStorage.getItem(`ttb-quant:${k}`); return v ? (JSON.parse(v) as T) : d } catch { return d } }
export function ecris(k: string, v: unknown) { try { localStorage.setItem(`ttb-quant:${k}`, JSON.stringify(v)) } catch { /* stockage indisponible */ } }
export function useGarde<T>(k: string, d: T) { const [v, setV] = useState<T>(() => lis(k, d)); useEffect(() => ecris(k, v), [k, v]); return [v, setV] as const }
/** Lignes de texte alignées sur une grille « ok / non ». */
export const Voyant = ({ ok }: { ok: boolean | null }) => <i className={ok == null ? "t-dim" : ok ? "t-up" : "t-down"} style={{ fontStyle: "normal", fontWeight: 700 }} aria-label={ok == null ? "indéterminé" : ok ? "oui" : "non"}>{ok == null ? "○" : ok ? "✓" : "✕"}</i>
