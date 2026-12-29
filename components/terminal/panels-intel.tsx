"use client"

/** Salle de veille (VIGI), risque par pays (PAYS), marchés de prédiction (PRED), explorateur de données (DATA). */
import { useEffect, useMemo, useRef, useState } from "react"
import type { getCountryScores, getCountrySheet, getPlanes, getPredictions, getWatchRoom } from "@/lib/terminal/intel"
import type { getSeries } from "@/lib/terminal/explore"
import { countryName, project, type PredTheme } from "@/lib/terminal/intel-calc"
import { applyTransform, CATALOG, isRate, monthlyCorrelation, searchCatalog, toCsv, TRANSFORMS, validId, type Transform } from "@/lib/terminal/explore-calc"
import { COUNTRY_PATHS, MAP_W } from "@/lib/terminal/world-map"
import type { getResearch } from "@/lib/terminal/research"
import { KIND_COLOR, type NewsKind } from "@/lib/terminal/context-calc"
import type { getBourses } from "@/lib/terminal/bourses"
import { moveColor } from "@/lib/terminal/bourses-calc"
import { WorldPanel, type Go } from "./panels-market"
import { ago, big, Card, ErrorBox, fmt, fmtSigned, Gauge, LineChart, Loading, Pill, Spark, Tabs, tone, useApi } from "./ui"

type R<T extends (...a: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>
const D = "/api/terminal/data/"
type Room = R<typeof getWatchRoom>
type Planes = R<typeof getPlanes>
type Bourses = R<typeof getBourses>

const riskColor = (s: number | null | undefined) => (s == null ? "#1b1e22" : s < 25 ? "#1f3d38" : s < 40 ? "#4a4a26" : s < 55 ? "#8a5418" : "#a32c26")
const LEVEL = { alerte: { c: "#ff4d4d", t: "Alerte" }, surveiller: { c: "#ff9e1b", t: "À surveiller" }, calme: { c: "#4fb89a", t: "Calme" } } as const
const ROLE_C = { ravitailleur: "#ffd84d", surveillance: "#d58bff", transport: "#6fa8ff", autre: "#9aa4b2" } as const
const riskTone = (s: number | null) => (s == null ? undefined : s >= 55 ? "down" as const : s >= 40 ? "amber" as const : s < 25 ? "up" as const : undefined)

// ─── Carte à couches ────────────────────────────────────────────────────────
const LAYERS = [["risque", "Risque des pays"], ["bourses", "Bourses"], ["detroits", "Détroits"], ["catastrophes", "Catastrophes"], ["avions", "Avions militaires"], ["presse", "Actualité"]] as const
type Layer = (typeof LAYERS)[number][0]
type Box = [number, number, number, number]
/** Cadre utile de la carte, sans les pôles ; toutes les vues gardent ses proportions. */
const Y0 = 42, H0 = 388, RATIO = H0 / MAP_W
const view = (cx: number, cy: number, w: number): Box => [cx - w / 2, cy - (w * RATIO) / 2, w, w * RATIO]
const VIEWS: [string, Box][] = [["Monde", [0, Y0, MAP_W, H0]], ["Europe", view(520, 132, 250)], ["Moyen-Orient", view(600, 190, 250)], ["Asie", view(790, 200, 330)], ["Amériques du Nord", view(230, 145, 330)], ["Amérique du Sud", view(320, 325, 380)]]

function WatchMap({ room, planes, bourses, layers, sel, onSel }: { room: Room; planes: Planes | null; bourses: Bourses | null; layers: Set<Layer>; sel: string | null; onSel: (iso: string | null) => void }) {
  const [box, setBox] = useState<Box>(VIEWS[0][1]), [tip, setTip] = useState<{ x: number; y: number; t: string } | null>(null)
  const ref = useRef<SVGSVGElement>(null), wrap = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; b: Box; moved: boolean } | null>(null)
  const by = useMemo(() => new Map(room.countries.map((c) => [c.iso, c])), [room])
  const maxNews = Math.max(5, ...Object.values(room.news)), k = box[2] / MAP_W
  const limit = (b: Box): Box => { const w = Math.min(MAP_W, Math.max(60, b[2])), h = w * RATIO; return [Math.max(0, Math.min(MAP_W - w, b[0])), Math.max(Y0, Math.min(Y0 + H0 - h, b[1])), w, h] }
  const zoom = (f: number, cx = 0.5, cy = 0.5) => setBox((b) => limit([b[0] + b[2] * cx * (1 - f), b[1] + b[3] * cy * (1 - f), b[2] * f, b[3] * f]))
  // Molette : écouteur non passif, pour zoomer sans faire défiler le panneau
  useEffect(() => {
    const el = ref.current; if (!el) return
    const w = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.18 : 0.85, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) }
    el.addEventListener("wheel", w, { passive: false }); return () => el.removeEventListener("wheel", w)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const hover = (t: string) => ({ onMouseMove: (e: React.MouseEvent) => { const r = wrap.current!.getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, t }) }, onMouseLeave: () => setTip(null) })
  const mk = layers.has("bourses") ? bourses?.byIso ?? {} : null
  const label = (iso: string) => { const c = by.get(iso), n = room.news[iso], m = mk?.[iso]; return `${countryName(iso)}${m ? ` · ${m.label}${m.etf ? " (ETF)" : ""} ${fmtSigned(m.pct, 2)} %, séance du ${jour(m.date)}` : ""}${c?.score != null ? ` · risque ${Math.round(c.score)}/100 (${c.level})` : ""}${n ? ` · ${n} titre${n > 1 ? "s" : ""} en 48 h` : ""}` }
  return (
    <div>
      <div className="t-row" style={{ gap: 4, marginBottom: 6 }}>
        {VIEWS.map(([n, b]) => <button key={n} className="t-btn" data-on={limit(b).every((v, i) => Math.abs(v - box[i]) < 0.5) ? "1" : "0"} onClick={() => setBox(limit(b))}>{n}</button>)}
        <button className="t-btn" title="Zoomer" aria-label="Zoomer" onClick={() => zoom(0.7)}>＋</button><button className="t-btn" title="Dézoomer" aria-label="Dézoomer" onClick={() => zoom(1.4)}>－</button>
        <span className="t-dim t-hide-sm">glisser pour déplacer · Ctrl + molette pour zoomer · clic sur un pays pour sa fiche</span>
      </div>
      <div ref={wrap} style={{ position: "relative" }}>
        <svg ref={ref} viewBox={box.join(" ")} role="img" aria-label="Carte mondiale des risques" style={{ width: "100%", aspectRatio: `${MAP_W} / ${H0}`, background: "#0a0f14", borderRadius: 6, cursor: drag.current ? "grabbing" : "grab", touchAction: "pan-y", display: "block" }}
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, b: box, moved: false } }}
          onPointerMove={(e) => { const g = drag.current, r = ref.current?.getBoundingClientRect(); if (!g || !r) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (Math.abs(dx) + Math.abs(dy) > 4) { g.moved = true; setTip(null); setBox(limit([g.b[0] - (dx / r.width) * g.b[2], g.b[1] - (dy / r.height) * g.b[3], g.b[2], g.b[3]])) } }}
          onPointerUp={() => { const g = drag.current; setTimeout(() => { if (drag.current === g) drag.current = null }, 0) }} onPointerLeave={() => { drag.current = null }}>
          {COUNTRY_PATHS.map(([iso, d]) => { const c = by.get(iso); return (
            <path key={iso} d={d} fill={mk ? moveColor(mk[iso]?.pct) : layers.has("risque") ? riskColor(c?.score) : "#1b1e22"} stroke={sel === iso ? "#fff" : "#0a0f14"} strokeWidth={(sel === iso ? 1.6 : 0.6) * Math.max(0.35, k)} style={{ cursor: c ? "pointer" : undefined }}
              onClick={() => { if (!drag.current?.moved && c) onSel(sel === iso ? null : iso) }} {...hover(label(iso))} />
          ) })}
          {mk && Object.entries(mk).map(([iso, m]) => { const c = ANCHOR[iso]; if (!c || Math.abs(m.pct) < 0.05) return null; const [x, y] = project(...c); return <path key={iso} transform={`translate(${x} ${y}) scale(${k * 1.1}) rotate(${m.pct > 0 ? 0 : 180})`} d="M0,-6L5,0H2V6H-2V0H-5Z" fill="#fff" stroke="#0a0f14" strokeWidth={0.8} pointerEvents="none" /> })}
          {layers.has("presse") && COUNTRY_PATHS.map(([iso, d]) => { const n = room.news[iso]; if (!n) return null; const m = d.match(/[\d.]+,[\d.]+/g)!.map((p) => p.split(",").map(Number)), xs = m.map((p) => p[0]), ys = m.map((p) => p[1]); const c = ANCHOR[iso] ? project(...ANCHOR[iso]) : [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; return <circle key={iso} cx={c[0]} cy={c[1]} r={(4 + 13 * Math.sqrt(n / maxNews)) * Math.sqrt(k)} fill={KIND_COLOR[room.newsKind?.[iso] ?? "autre"]} fillOpacity={0.24} stroke={KIND_COLOR[room.newsKind?.[iso] ?? "autre"]} strokeWidth={k} pointerEvents="none" /> })}
          {layers.has("avions") && planes?.planes.map((p) => { const [x, y] = project(p.lon, p.lat); return <g key={p.id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${p.track ?? 0}) scale(${(k * 1.15).toFixed(3)})`} {...hover(`${p.call || "Sans indicatif"} · ${p.type || "type inconnu"} · ${p.role}${p.alt != null ? ` · ${fmt(p.alt * 0.3048, 0)} m` : ""}`)}><path d="M0,-4.5L3,3.5L0,1.8L-3,3.5Z" fill={ROLE_C[p.role]} /></g> })}
          {layers.has("catastrophes") && [...room.quakes.filter((q) => q.level !== "vert" || (q.mag ?? 0) >= 6), ...room.disasters].map((q) => { const [x, y] = project(q.lon, q.lat), s = 5 * k; return <rect key={q.id} x={x - s} y={y - s} width={s * 2} height={s * 2} transform={`rotate(45 ${x} ${y})`} fill={q.level === "rouge" ? "#ff4d4d" : q.level === "orange" ? "#ff9e1b" : "#c9b458"} stroke="#0a0f14" strokeWidth={k} {...hover(`${q.title}${q.at ? ` · ${ago(q.at)}` : ""}`)} /> })}
          {layers.has("detroits") && room.points.map((p) => { const [x, y] = project(p.at[0], p.at[1]), c = LEVEL[p.level].c; return (
            <g key={p.id} {...hover(`${p.name} · ${LEVEL[p.level].t}${p.signals.length ? ` : ${p.signals.map((s) => s.kind.toLowerCase()).join(", ")}` : ""}${p.traffic ? ` · ${fmt(p.traffic.avg7, 0)} navires par jour` : ""}`)}>
              <circle cx={x} cy={y} r={9 * k} fill="transparent" stroke={c} strokeWidth={2 * k} /><circle cx={x} cy={y} r={3 * k} fill={c} />
            </g>
          ) })}
        </svg>
        {tip && <div style={{ position: "absolute", left: Math.min(tip.x + 12, (wrap.current?.clientWidth ?? 400) - 230), top: tip.y + 14, maxWidth: 225, background: "#05080bee", border: "1px solid #39424d", color: "#e8ecf1", padding: "4px 8px", borderRadius: 5, fontSize: 11.5, pointerEvents: "none", zIndex: 5 }}>{tip.t}</div>}
      </div>
    </div>
  )
}
/** Où poser les repères d'un pays (le milieu du tracé tombe parfois en mer). */
const ANCHOR: Record<string, [number, number]> = { USA: [-98, 39], FRA: [2.5, 46.5], RUS: [60, 60], NOR: [9, 61], CAN: [-105, 57], NLD: [5.5, 52.2], ESP: [-3.7, 40.2], MEX: [-102, 23.5], BRA: [-52, -10], ARG: [-65, -35], CHL: [-71, -30], PER: [-75, -10], GBR: [-1.5, 52.8], DEU: [10.3, 51], ITA: [12.5, 43], BEL: [4.6, 50.6], CHE: [8.2, 46.8], SWE: [15.5, 62], POL: [19.4, 52], TUR: [35, 39], ISR: [35, 31.4], SAU: [45, 24], ZAF: [24, -29.5], JPN: [138, 36.5], CHN: [103, 35.5], KOR: [128, 36.4], TWN: [121, 23.7], IND: [79, 22], AUS: [134, -25], IDN: [113, -1], MYS: [102, 4], THA: [101, 15.5] }
const jour = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

const Dot = ({ c, r }: { c: string; r?: boolean }) => <i style={{ display: "inline-block", width: 9, height: 9, background: c, marginRight: 5, borderRadius: r ? "50%" : 2 }} />

const KINDS: NewsKind[] = ["militaire", "politique", "économie", "commerce", "énergie", "cyber", "autre"]

// ─── VIGI : salle de veille ─────────────────────────────────────────────────
export function WatchRoomPanel({ go, run, mode }: { go: Go; run: (cmd: string) => void; mode?: string }) {
  const { data: d, error } = useApi<Room>(`${D}vigi`, 300_000)
  const [layers, setLayers] = useState<Set<Layer>>(new Set(mode === "bourses" ? ["bourses"] : ["risque", "detroits", "catastrophes", "avions"]))
  const air = layers.has("avions")
  const { data: pl, error: plErr } = useApi<Planes>(air ? `${D}planes` : null, 240_000)
  const [kind, setKind] = useState<NewsKind | null>(null)
  const { data: bs, error: bsErr } = useApi<Bourses>(layers.has("bourses") ? `${D}bourses` : null, 300_000)
  const [sel, setSel] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Détroits, pays, catastrophes, actualité et marchés…" />
  const hot = d.points.filter((p) => p.level !== "calme"), top = d.countries.filter((c) => c.score != null).slice(0, 5)
  const kinds = KINDS.filter((k) => d.feed.some((f) => f.kind === k)), feed = d.feed.filter((f) => (!sel || f.countries.includes(sel)) && (!kind || f.kind === kind))
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 4, marginBottom: 6 }}>
        {LAYERS.map(([id, n]) => <button key={id} className="t-btn" aria-pressed={layers.has(id)} data-on={layers.has(id) ? "1" : "0"} onClick={() => setLayers((s) => { const x = new Set(s); if (!x.delete(id)) { x.add(id); if (id === "risque") x.delete("bourses"); if (id === "bourses") x.delete("risque") } return x })}>{n}</button>)}
        <span className="t-dim">Mis à jour {ago(new Date(d.at).toISOString())}</span>
      </div>
      <WatchMap room={d} planes={air ? pl : null} bourses={bs} layers={layers} sel={sel} onSel={setSel} />
      <div className="t-row t-dim" style={{ gap: 12, margin: "6px 0 10px" }}>
        {layers.has("risque") && <span><Dot c={riskColor(10)} />faible <Dot c={riskColor(30)} />modéré <Dot c={riskColor(45)} />élevé <Dot c={riskColor(70)} />très élevé</span>}
        {layers.has("bourses") && (bs ? <span><Dot c={moveColor(-2)} />-2 % et moins <Dot c={moveColor(-0.7)} />baisse <Dot c={moveColor(0)} />stable <Dot c={moveColor(0.7)} />hausse <Dot c={moveColor(2)} />+2 % et plus · {bs.up} places sur {bs.of} en hausse</span> : <span>{bsErr ?? "Bourses : chargement…"}</span>)}
        {layers.has("detroits") && <span><Dot r c={LEVEL.calme.c} />calme <Dot r c={LEVEL.surveiller.c} />à surveiller <Dot r c={LEVEL.alerte.c} />alerte</span>}
        {layers.has("presse") && <span>{KINDS.slice(0, -1).map((k) => <span key={k} style={{ marginRight: 6 }}><Dot r c={KIND_COLOR[k]} />{k}</span>)}</span>}
        {air && <span><Dot c={ROLE_C.ravitailleur} />ravitailleurs <Dot c={ROLE_C.surveillance} />surveillance <Dot c={ROLE_C.transport} />transport</span>}
      </div>
      {d.missing.length > 0 && <p className="t-amber">Sans réponse pour l&apos;instant : {d.missing.join(", ")}. Le reste de l&apos;écran est à jour.</p>}
      {sel && <div style={{ marginBottom: 10 }}><CountrySheet iso={sel} go={go} onClose={() => setSel(null)} /></div>}
      <div className="t-grid2" style={{ marginBottom: 10 }}>
        <Card title="Alertes croisées" sub="au moins deux sources au même endroit" tone={hot.some((h) => h.level === "alerte") ? "down" : hot.length ? "amber" : undefined}>
          {hot.length ? hot.map((p) => (
            <div key={p.id} style={{ marginBottom: 8 }}>
              <div className="t-row"><b>{p.name}</b><Pill tone={p.level === "alerte" ? "down" : "amber"}>{LEVEL[p.level].t}</Pill>{p.assets.slice(0, 3).map((a) => <a key={a.symbol} className="t-tag" title={a.why} style={{ cursor: "pointer" }} onClick={() => go(a.symbol, "GP")}>{a.symbol} <span className={tone(a.changePct)}>{a.changePct != null ? `${fmtSigned(a.changePct, 1)} %` : ""}</span></a>)}</div>
              <div className="t-muted">{p.signals.map((s) => <div key={s.kind}>{s.kind} : {s.text}</div>)}</div>
              {p.headlines[0] && <a href={p.headlines[0].url} target="_blank" rel="noreferrer">{p.headlines[0].title}</a>}
            </div>
          )) : <p className="t-muted" style={{ margin: 0 }}>Aucun point de passage ne cumule deux signaux. C&apos;est la situation normale.</p>}
          <button className="t-btn" onClick={() => run("CHOK")}>Voir les 9 points de passage</button>
        </Card>
        <Card title="Pays les plus risqués" right={<button className="t-btn" onClick={() => run("PAYS")}>Les 44 pays</button>}>
          {top.length ? top.map((c) => <div key={c.iso} className="t-row" style={{ marginBottom: 4, cursor: "pointer" }} onClick={() => setSel(c.iso)}><span style={{ flex: "0 0 130px" }}>{c.flag} {c.name}</span><span style={{ flex: 1 }}><Gauge pct={c.score!} color={riskColor(c.score)} /></span><b>{fmt(c.score, 0)}</b>{c.chg != null && Math.round(c.chg) !== 0 && <span className={tone(-c.chg)}>{fmtSigned(c.chg, 0)}</span>}</div>) : <span className="t-dim">Notes en cours de calcul.</span>}
        </Card>
        {air && <Card title="Avions militaires en vol" sub={pl ? `${pl.planes.length} visibles` : undefined}>
          {pl ? <>{pl.zones.map((z) => <div key={z.id} style={{ marginBottom: 5 }}><div className="t-row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><span>{z.name}</span><b>{z.n}</b></div>{z.tankers + z.watch > 0 && <div className="t-dim">{[z.tankers && `${z.tankers} ravitailleur${z.tankers > 1 ? "s" : ""}`, z.watch && `${z.watch} de surveillance`].filter(Boolean).join(", ")}</div>}</div>)}<p className="t-dim">{pl.note}</p></> : plErr ? <span className="t-dim">La source ne répond pas : {plErr}</span> : <span className="t-dim">Chargement…</span>}
        </Card>}
        <Card title="Probabilités qui bougent" sub="sur 7 jours" right={<button className="t-btn" onClick={() => run("PRED")}>Tout voir</button>}>
          {d.movers.length ? d.movers.slice(0, 6).map((m) => <div key={m.id} className="t-row" style={{ justifyContent: "space-between", flexWrap: "nowrap", marginBottom: 4 }}><span>{m.title}{m.label !== "Oui" ? <span className="t-muted"> · {m.label}</span> : null}</span><span style={{ whiteSpace: "nowrap" }}><b>{fmt(m.prob, 0)} %</b> <span className="t-amber">{fmtSigned(m.d7, 0)} pts</span></span></div>) : <span className="t-dim">Aucun mouvement de 3 points ou plus.</span>}
        </Card>
        {(d.disasters.length > 0 || d.quakes.length > 0) && <Card title="Catastrophes et séismes" sub="alertes orange et rouges, séismes de 5,5 et plus">
          {[...d.disasters, ...d.quakes].slice(0, 8).map((q) => <div key={q.id}><Dot c={q.level === "rouge" ? "#ff4d4d" : q.level === "orange" ? "#ff9e1b" : "#c9b458"} />{q.url ? <a href={q.url} target="_blank" rel="noreferrer">{q.title}</a> : q.title} <span className="t-dim">{ago(q.at)}</span></div>)}
        </Card>}
      </div>
      <Card title={sel ? `Fil : ${countryName(sel)}` : "Fil du monde"} sub="titres qui citent un pays ou à fort impact" right={sel ? <button className="t-btn" onClick={() => setSel(null)}>Tout le fil</button> : null}>
        {kinds.length > 1 && <div className="t-row" style={{ gap: 4, marginBottom: 6 }}>{kinds.map((k) => <button key={k} className="t-btn" aria-pressed={kind === k} data-on={kind === k ? "1" : "0"} onClick={() => setKind(kind === k ? null : k)}><Dot r c={KIND_COLOR[k]} />{k}</button>)}</div>}
        {feed.length ? feed.slice(0, 25).map((f) => <div key={f.url} style={{ marginBottom: 3 }}><Dot r c={KIND_COLOR[f.kind ?? "autre"]} /><span className="t-dim">{ago(f.date)}</span> <a href={f.url} target="_blank" rel="noreferrer">{f.title}</a> <span className="t-dim">{f.source}</span> {f.impact === "high" && <Pill tone="amber">fort impact</Pill>} {f.countries.slice(0, 3).map((c) => <span key={c} className="t-tag" style={{ cursor: "pointer" }} onClick={() => setSel(c)}>{countryName(c)}</span>)}</div>) : <span className="t-dim">Aucun titre récent.</span>}
      </Card>
    </div>
  )
}

// ─── PAYS : note de risque ──────────────────────────────────────────────────
type Scores = R<typeof getCountryScores>
const PART: [keyof Scores["rows"][number]["parts"], string][] = [["geo", "Géopolitique"], ["politique", "Politique"], ["economie", "Économie"], ["marche", "Marché"]]

function CountrySheet({ iso, go, onClose }: { iso: string; go: Go; onClose: () => void }) {
  const { data: all } = useApi<Scores>(`${D}pays`, 3_600_000)
  const { data: s, error } = useApi<R<typeof getCountrySheet>>(`${D}country?c=${iso}`, 0)
  const r = all?.rows.find((x) => x.iso === iso)
  const row = (l: string, v: number | null, u = " %", d = 1) => <tr><td className="l">{l}</td><td>{v == null ? "—" : `${fmt(v, d)}${u}`}</td></tr>
  return (
    <Card title={`${r?.flag ?? ""} ${countryName(iso)}`} sub={r?.score != null ? `risque ${fmt(r.score, 0)}/100, ${r.level}` : undefined} tone={riskTone(r?.score ?? null)} right={<button className="t-btn" onClick={onClose}>Fermer</button>}>
      <div className="t-grid2">
        {r && <div>
          {PART.map(([k, l]) => <div key={k} className="t-row" style={{ marginBottom: 4 }}><span style={{ flex: "0 0 95px" }}>{l}</span><span style={{ flex: 1 }}><Gauge pct={r.parts[k] ?? 0} color={riskColor(r.parts[k])} /></span><b>{r.parts[k] == null ? "—" : fmt(r.parts[k], 0)}</b></div>)}
          <table className="t-table"><tbody>
            {row(`Inflation (${all!.year})`, r.macro.inflation)}{row(`Croissance (${all!.year})`, r.macro.growth)}{row("Dette publique, en % du PIB", r.macro.debt, " %", 0)}{row("Solde public, en % du PIB", r.macro.budget)}{row("Balance courante, en % du PIB", r.macro.current)}
            {row(`Stabilité politique${r.stabilityYear ? ` (${r.stabilityYear})` : ""}, de -2,5 à +2,5`, r.stability, "", 2)}{r.market && row(`${r.asset} depuis son plus haut d'un an`, r.market.drawdown)}
          </tbody></table>
          <div>{r.assets.map((a) => <a key={a.symbol} className="t-tag" title={a.why} style={{ cursor: "pointer" }} onClick={() => go(a.symbol, "GP")}>{a.symbol} <span className="t-dim">{a.why}</span></a>)}</div>
        </div>}
        <div>
          {error ? <span className="t-dim">{error}</span> : !s ? <span className="t-dim">Titres récents…</span> : <>
            {s.predictions.length > 0 && <div style={{ marginBottom: 8 }}><b>Marchés de prédiction</b>{s.predictions.map((e) => <div key={e.id}>{e.title} <b>{e.outcomes[0].label === "Oui" ? "" : `${e.outcomes[0].label} : `}{fmt(e.outcomes[0].prob, 0)} %</b></div>)}</div>}
            <b>Titres récents</b>{s.headlines.length ? s.headlines.slice(0, 8).map((h) => <div key={h.url}><span className="t-dim">{ago(h.date)}</span> <a href={h.url} target="_blank" rel="noreferrer">{h.title}</a></div>) : <div className="t-dim">Aucun titre récent.</div>}
          </>}
        </div>
      </div>
    </Card>
  )
}

export function CountryScorePanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<Scores>(`${D}pays`, 3_600_000)
  const [region, setRegion] = useState("Tous"), [sort, setSort] = useState<"score" | "chg" | keyof Scores["rows"][number]["parts"]>("score"), [sel, setSel] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Géopolitique, politique, économie et marchés de 44 pays…" />
  const val = (r: Scores["rows"][number]) => (sort === "score" ? r.score : sort === "chg" ? r.chg : r.parts[sort]) ?? -999
  const rows = d.rows.filter((r) => region === "Tous" || r.region === region).slice().sort((a, b) => val(b) - val(a))
  const Th = ({ k, l }: { k: typeof sort; l: string }) => <th aria-sort={sort === k ? "descending" : undefined}><button onClick={() => setSort(k)} style={{ background: "none", border: 0, padding: 0, color: sort === k ? "var(--t-amber)" : "inherit" }}>{l}{sort === k ? " ▾" : ""}</button></th>
  return (
    <div className="t-pad">
      <Tabs value={region} onChange={setRegion} options={["Tous", ...new Set(d.rows.map((r) => r.region))].map((r) => [r, r] as [string, string])} />
      {sel && <div style={{ marginTop: 8 }}><CountrySheet iso={sel} go={go} onClose={() => setSel(null)} /></div>}
      <table className="t-table" style={{ marginTop: 6 }}>
        <thead><tr><th className="l">Pays</th><Th k="score" l="Note" /><th className="l">Niveau</th>{d.since && <Th k="chg" l="Sur 1 mois" />}{PART.map(([k, l]) => <Th key={k} k={k} l={l} />)}<th>Inflation</th><th>Dette</th><th>Tensions, 3 ans</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.iso} data-click="1" onClick={() => setSel(sel === r.iso ? null : r.iso)}>
            <td className="l">{r.flag} <b>{r.name}</b></td><td><b>{fmt(r.score, 0)}</b></td><td className="l"><Pill tone={riskTone(r.score)}>{r.level}</Pill></td>
            {d.since && <td className={tone(r.chg != null ? -Math.round(r.chg) : null)}>{r.chg != null && Math.round(r.chg) === 0 ? "0" : fmtSigned(r.chg, 0)}</td>}
            {PART.map(([k]) => <td key={k} style={{ background: r.parts[k] == null ? undefined : `${riskColor(r.parts[k])}aa` }}>{r.parts[k] == null ? "—" : fmt(r.parts[k], 0)}</td>)}
            <td>{r.macro.inflation == null ? "—" : `${fmt(r.macro.inflation, 1)} %`}</td><td>{r.macro.debt == null ? "—" : `${fmt(r.macro.debt, 0)} %`}</td><td style={{ width: 80 }}>{r.gpr ? <Spark data={r.gpr.spark} color="var(--t-down)" /> : null}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="t-dim">{d.note}</p>
    </div>
  )
}

// ─── PRED : marchés de prédiction ───────────────────────────────────────────
export function PredictionsPanel() {
  const { data: d, error } = useApi<R<typeof getPredictions>>(`${D}pred`, 600_000)
  const [theme, setTheme] = useState<PredTheme | "tous">("tous")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Probabilités des marchés de prédiction…" />
  const ev = d.events.filter((e) => theme === "tous" || e.theme === theme)
  return (
    <div className="t-pad">
      <Tabs value={theme} onChange={setTheme} options={[["tous", "Tout"], ["fed", "Fed"], ["geo", "Géopolitique"], ["elections", "Élections"], ["eco", "Économie"]]} />
      {theme === "tous" && d.movers.length > 0 && <div style={{ marginTop: 8 }}><Card title="Ce qui a le plus bougé" sub="en points de probabilité, sur 7 jours">{d.movers.map((m) => <div key={m.id} className="t-row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><span>{m.title}{m.label !== "Oui" ? <span className="t-muted"> · {m.label}</span> : null}</span><span style={{ whiteSpace: "nowrap" }}><b>{fmt(m.prob, 0)} %</b> <span className="t-amber">{fmtSigned(m.d7, 0)} pts</span></span></div>)}</Card></div>}
      <div className="t-grid2" style={{ marginTop: 8 }}>
        {ev.map((e) => (
          <Card key={e.id} title={<span title={e.original}>{e.title}</span>} sub={e.end ? `échéance ${new Date(e.end).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : undefined}>
            {e.outcomes.map((o) => (
              <div key={o.label} style={{ marginBottom: 5 }}>
                <div className="t-row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}><span>{o.label}</span><span style={{ whiteSpace: "nowrap" }}>{o.d7 != null && Math.abs(o.d7) >= 1 && <span className="t-muted">{fmtSigned(o.d7, 0)} pts sur 7 j </span>}<b>{o.prob > 0 && o.prob < 1 ? "< 1" : o.prob > 99 && o.prob < 100 ? "> 99" : fmt(o.prob, 0)} %</b></span></div>
                <Gauge pct={o.prob} color="var(--t-blue)" />
              </div>
            ))}
            <div className="t-dim">{e.more > 0 ? `${e.more} autres issues · ` : ""}{e.exclusive ? "une seule issue possible" : e.outcomes.length > 1 ? "questions séparées : le total peut dépasser 100 %" : ""}{e.exclusive || e.outcomes.length > 1 ? " · " : ""}{big(e.volume24)} $ échangés en 24 h</div>
          </Card>
        ))}
      </div>
      {!ev.length && <p className="t-dim">Aucun marché assez liquide dans ce thème.</p>}
      <p className="t-dim">{d.note}</p>
    </div>
  )
}

// ─── DATA : explorateur ─────────────────────────────────────────────────────
const COLORS = ["#ff9e1b", "#4ea4ff", "#31d17c", "#d58bff", "#ffd84d", "#ff7ad9"]
const PERIODS: [string, string][] = [["1", "1 an"], ["5", "5 ans"], ["10", "10 ans"], ["25", "25 ans"]]
const KEY = "ttb-data-v1"
export function DataPanel() {
  const [ids, setIds] = useState<string[]>(["f:DFII10", "p:XAUUSD"]), [q, setQ] = useState(""), [tr, setTr] = useState<Transform>("niveau"), [years, setYears] = useState("5"), [ready, setReady] = useState(false)
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s?.ids?.length) { setIds((s.ids as string[]).filter(validId).slice(0, 6)); if (TRANSFORMS.some(([k]) => k === s.tr)) setTr(s.tr); if (PERIODS.some(([k]) => k === s.years)) setYears(s.years) } } catch { /* réglages illisibles : on garde le départ */ } setReady(true) }, [])
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify({ ids, tr, years })) } catch { /* stockage indisponible */ } }, [ids, tr, years, ready])
  const from = useMemo(() => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - Number(years)); return d.toISOString().slice(0, 10) }, [years])
  // Un an de plus que la période affichée, pour que la variation sur un an existe dès le premier point
  const load = useMemo(() => { const d = new Date(`${from}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 400); return d.toISOString().slice(0, 10) }, [from])
  const { data: d, error, loading } = useApi<R<typeof getSeries>>(ready && ids.length ? `${D}series?ids=${ids.join(",")}&from=${load}` : null, 0)
  const found = useMemo(() => searchCatalog(q).filter((c) => !ids.includes(c.id)), [q, ids])
  const free = q.trim().toUpperCase().replace(/\s/g, ""), add = (id: string) => { if (validId(id) && !ids.includes(id) && ids.length < 6) { setIds([...ids, id]); setQ("") } }
  const ok = useMemo(() => (d?.series ?? []).filter((s) => s.points.length > 1 && ids.includes(s.id)), [d, ids])
  const cut = (p: { date: string; value: number }[]) => p.filter((x) => x.date >= from)
  const shown = ok.map((s) => { const p = tr === "an" ? cut(applyTransform(s.points, "an", !isRate(s.id))) : applyTransform(cut(s.points), tr); return { id: s.id, name: s.label, color: COLORS[ids.indexOf(s.id) % 6], points: p } })
  // Deux séries en niveau : la seconde passe sur l'axe de droite, sinon la plus petite serait écrasée
  const chart = shown.map((s, i) => ({ ...s, right: tr === "niveau" && shown.length === 2 && i === 1 }))
  const csv = () => { const b = new Blob([toCsv(shown.map((s) => ({ label: s.name, points: s.points })))], { type: "text/csv;charset=utf-8" }), u = URL.createObjectURL(b), a = document.createElement("a"); a.href = u; a.download = `donnees-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000) }
  return (
    <div className="t-pad">
      <div className="t-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) add(found[0].id) }} placeholder="Chercher : inflation, taux, or, emploi… ou un code (DGS10, AAPL)" aria-label="Chercher une série" style={{ flex: 1, minWidth: 220 }} />
        <Tabs value={years} onChange={setYears} options={PERIODS} />
      </div>
      {(q || !ids.length) && <div style={{ margin: "6px 0", maxHeight: 190, overflow: "auto" }}>
        {found.slice(0, 40).map((c) => <button key={c.id} className="t-btn" style={{ margin: 2 }} disabled={ids.length >= 6} onClick={() => add(c.id)}>{c.label} <span className="t-dim">{c.group}</span></button>)}
        {/^[A-Z0-9_.]{2,30}$/.test(free) && !CATALOG.some((c) => c.id.slice(2) === free) && <span><button className="t-btn" style={{ margin: 2 }} onClick={() => add(`f:${free}`)}>Série FRED « {free} »</button>{free.length <= 12 && <button className="t-btn" style={{ margin: 2 }} onClick={() => add(`p:${free}`)}>Cours de « {free} »</button>}</span>}
      </div>}
      <div className="t-row" style={{ margin: "8px 0" }}>
        {ids.map((id, i) => { const s = d?.series.find((x) => x.id === id); return <span key={id} className="t-tag" style={{ borderLeft: `3px solid ${COLORS[i % 6]}` }}>{CATALOG.find((c) => c.id === id)?.label ?? s?.label ?? id.slice(2)}{s?.error && <span className="t-down"> · {s.error}</span>} <button aria-label="Retirer" title="Retirer" onClick={() => setIds(ids.filter((x) => x !== id))} style={{ background: "none", border: 0, padding: "0 2px" }}>×</button></span> })}
        {ids.length >= 6 && <span className="t-dim">six séries au maximum</span>}
      </div>
      <div className="t-row"><Tabs value={tr} onChange={setTr} options={TRANSFORMS} /><button className="t-btn" disabled={!shown.length} onClick={csv}>Exporter pour Excel</button></div>
      {error ? <ErrorBox error={error} /> : !d && loading ? <Loading text="Séries…" /> : ids.length === 0 ? <p className="t-dim">Choisis une série dans la liste.</p> : <div style={{ marginTop: 8 }}><LineChart series={chart} h={260} zero={tr === "an" || tr === "z"} unitLeft={tr === "an" && ok.every((s) => !isRate(s.id)) ? " %" : ""} /></div>}
      {ok.length > 0 && <table className="t-table" style={{ marginTop: 8 }}>
        <thead><tr><th className="l">Série</th><th>Dernier</th><th>Date</th><th>Sur 1 an</th><th>Plus bas</th><th>Plus haut</th><th className="l">Source</th></tr></thead>
        <tbody>{ok.map((s) => { const p = cut(s.points), l = s.points.at(-1)!, y = applyTransform(s.points, "an", !isRate(s.id)).at(-1), v = p.map((x) => x.value); return <tr key={s.id}><td className="l">{s.label}</td><td>{fmt(l.value, Math.abs(l.value) < 10 ? 2 : 1)} {s.unit}</td><td>{l.date}</td><td>{y ? `${fmtSigned(y.value, isRate(s.id) ? 2 : 1)} ${isRate(s.id) ? "pt" : "%"}` : "—"}</td><td>{fmt(v.length ? Math.min(...v) : null, 2)}</td><td>{fmt(v.length ? Math.max(...v) : null, 2)}</td><td className="l t-dim">{s.source}</td></tr> })}</tbody>
      </table>}
      {ok.length > 1 && <Card title="Corrélation des variations mensuelles" sub="de -1 à +1">
        {ok.flatMap((a, i) => ok.slice(i + 1).map((b) => { const c = monthlyCorrelation(cut(a.points), cut(b.points), isRate(a.id), isRate(b.id)); return <div key={a.id + b.id}>{a.label} et {b.label} : {c.r == null ? <span className="t-dim">pas assez de mois ({c.n}, il en faut 24)</span> : <><b>{fmtSigned(c.r, 2)}</b> <span className="t-dim">{Math.abs(c.r) < 0.2 ? "presque aucun lien" : Math.abs(c.r) < 0.5 ? "lien modéré" : "lien fort"}, sur {c.n} mois</span></>}</div> }))}
        <p className="t-dim">Calculée sur les variations, pas sur les niveaux : deux séries qui montent toutes les deux paraissent liées même sans rapport. Une corrélation ne dit pas laquelle entraîne l&apos;autre, et elle change avec le temps.</p>
      </Card>}
    </div>
  )
}

// ─── WEI : bourses mondiales ────────────────────────────────────────────────
const REGIONS = ["Amériques", "Europe et Moyen-Orient", "Asie et Pacifique"] as const
/** Barre de part et d'autre de zéro, pleine à 3 %. */
const Bar = ({ v }: { v: number | null }) => <svg width={62} height={11} aria-hidden style={{ display: "block" }}><line x1={31} x2={31} y1={0} y2={11} stroke="#4a4f57" />{v != null && <rect x={v < 0 ? 31 - Math.min(30, Math.abs(v) * 10) : 31} y={1.5} width={Math.min(30, Math.abs(v) * 10)} height={8} fill={v < 0 ? "var(--t-down)" : "var(--t-up)"} />}</svg>

export function WorldMarketsPanel({ go }: { go: Go }) {
  const [tab, setTab] = useState<"bourses" | "tout">("bourses")
  const { data: d, error } = useApi<Bourses>(tab === "bourses" ? `${D}bourses` : null, 300_000)
  return (
    <div>
      <div className="t-bar"><Tabs value={tab} onChange={setTab} options={[["bourses", "Bourses"], ["tout", "Toutes classes d'actifs"]]} />{tab === "bourses" && d && <span className="t-dim">{d.up} places sur {d.of} en hausse</span>}</div>
      {tab === "tout" ? <WorldPanel go={go} /> : error ? <ErrorBox error={error} /> : !d ? <Loading text="Bourses du monde…" /> : <>
        <table className="t-table">
          <thead><tr><th className="l">Place</th><th>22 séances</th><th>Dernier</th><th>Var.</th><th /><th>Var. %</th><th>Séance</th><th title="Depuis le 1er janvier, en monnaie locale">Depuis janv.</th><th title="Depuis le 1er janvier, converti en dollars">En dollars</th></tr></thead>
          {REGIONS.map((r) => (
            <tbody key={r}>
              <tr><td className="l" colSpan={9} style={{ background: "var(--t-panel3)" }}><b>{r}</b></td></tr>
              {d.rows.filter((x) => x.region === r).map((x) => { const s = x.stats, big2 = s?.sigma != null && Math.abs(s.sigma) >= 2; return (
                <tr key={x.symbol} data-click="1" onClick={() => go(x.symbol, "GP")}>
                  <td className="l t-amber">{x.label}{x.etf && <span className="t-dim"> ETF</span>}</td>
                  {!s ? <td colSpan={8} className="t-dim">cours indisponible</td> : <>
                    <td><Spark data={s.spark} w={64} h={16} /></td><td>{fmt(s.value, 2)}</td><td className={tone(s.chg)}>{fmtSigned(s.chg, 2)}</td><td style={{ width: 66, padding: "0 2px" }}><Bar v={s.chgPct} /></td>
                    <td className={tone(s.chgPct)}><span title={big2 ? `${fmt(Math.abs(s.sigma!), 1)} fois l'amplitude habituelle` : undefined} style={big2 ? { border: "1px solid currentColor", padding: "0 3px" } : undefined}>{fmtSigned(s.chgPct, 2)} %</span></td>
                    <td className="t-dim">{jour(s.date)}</td><td className={tone(s.ytd)}>{s.ytd == null ? "—" : `${fmtSigned(s.ytd, 1)} %`}</td><td className={tone(s.ytdUsd)}>{s.ytdUsd == null ? "—" : `${fmtSigned(s.ytdUsd, 1)} %`}</td>
                  </>}
                </tr>
              ) })}
            </tbody>
          ))}
        </table>
        <p className="t-dim t-pad">{d.note}</p>
      </>}
    </div>
  )
}

// ─── RSCH : recherche des banques centrales ─────────────────────────────────
export function ResearchPanel() {
  const { data: d, error } = useApi<R<typeof getResearch>>(`${D}research`, 1_800_000)
  const [ccy, setCcy] = useState("Toutes"), [theme, setTheme] = useState(""), [q, setQ] = useState(""), [all, setAll] = useState(false), [url, setUrl] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Publications de la Fed, de la BCE, de la Banque d'Angleterre et de la BRI…" />
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), pool = d.items.filter((i) => all || i.market)
  const list = pool.filter((i) => (ccy === "Toutes" || i.currencies.includes(ccy)) && (!theme || i.themes.includes(theme)) && words.every((w) => `${i.title} ${i.summary} ${i.source}`.toLowerCase().includes(w)))
  const cur = list.find((i) => i.url === url) ?? list[0], ccys = ["Toutes", ...["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNY"].filter((c) => pool.some((i) => i.currencies.includes(c)))], themes = [...new Set(pool.flatMap((i) => i.themes))].sort()
  const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" }) : "sans date")
  return (
    <div className="t-pad">
      <div className="t-row"><Tabs value={ccy} onChange={setCcy} options={ccys.map((c) => [c, c] as [string, string])} />
        <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Thème"><option value="">Tous les thèmes</option>{themes.map((t) => <option key={t}>{t}</option>)}</select>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un mot (en anglais)" aria-label="Chercher un mot" style={{ flex: 1, minWidth: 160 }} />
        <label className="t-muted"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} style={{ width: "auto" }} /> hors marchés aussi</label><span className="t-dim">{list.length} publication{list.length > 1 ? "s" : ""}</span></div>
      {!cur ? <p className="t-dim">Rien pour ces filtres.</p> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 330px), 1fr))", gap: 12, marginTop: 8, alignItems: "start" }}>
        <div style={{ maxHeight: 620, overflow: "auto", borderRight: "1px solid var(--t-line)" }}>{list.slice(0, 80).map((i) => (
          <button key={i.url} aria-current={i === cur} onClick={() => setUrl(i.url)} style={{ display: "block", width: "100%", textAlign: "left", background: i === cur ? "var(--t-panel3)" : "none", border: 0, borderLeft: `3px solid ${i === cur ? "var(--t-amber)" : "transparent"}`, borderBottom: "1px solid var(--t-line)", padding: "7px 10px" }}>
            <span className="t-dim">{date(i.date)} · {i.source}</span> {i.currencies.slice(0, 3).map((c) => <span key={c} className="t-tag">{c}</span>)}<br /><b>{i.title}</b>
          </button>
        ))}</div>
        <article style={{ position: "sticky", top: 0 }}>
          <h3 style={{ fontSize: 16, margin: "2px 0 6px", fontFamily: "var(--t-sans)", lineHeight: 1.3 }}>{cur.title}</h3>
          <div className="t-row"><span className="t-dim">{date(cur.date)} · {cur.source} · {cur.kind.toLowerCase()}</span>{cur.themes.map((t) => <span key={t} className="t-tag">{t}</span>)}{cur.tone && <Pill tone="amber">ton : {cur.tone.label.toLowerCase()}</Pill>}</div>
          <p style={{ fontFamily: "var(--t-sans)", fontSize: 13.5, lineHeight: 1.6, maxWidth: "68ch" }}>{cur.summary || "Pas de résumé dans le flux : ouvre la publication pour la lire."}</p>
          <a className="t-btn" href={cur.url} target="_blank" rel="noreferrer">Lire le texte complet</a>
        </article>
      </div>}
      {d.missing.length > 0 && <p className="t-amber">Sans réponse pour l&apos;instant : {d.missing.join(", ")}.</p>}
      <p className="t-dim">{d.note}</p>
    </div>
  )
}
