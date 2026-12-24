"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react"
import { Building2, ChartCandlestick, Lock, Plus, Search, Settings, Sigma, SquareTerminal, TrendingUp } from "lucide-react"
import { enrich, summarize, type JTrade } from "@/lib/journal/analytics"
import { BoutonTrade } from "@/components/decision/trade"
import { readOsMessage, readWall, WALL_KEY, WALLPAPERS, type OsAppId, type WallId } from "@/lib/os/bridge"

// ─── Apps ────────────────────────────────────────────────────────────────────
type AppDef = { id: OsAppId; name: string; url: string | null; hint: string; tile: CSSProperties; fg: string; icon: (s: number) => ReactNode; geo: [number, number, number, number] }

/** Registre des apps du bureau : en ajouter une = une entrée ici (et son id dans lib/os/bridge.ts). */
const APPS: AppDef[] = [
  { id: "terminal", name: "Terminal", url: "/terminal", hint: "Analyse fondamentale et technique : dossiers, juste valeur, scénarios, niveaux", tile: { background: "#0b0b0b", border: "1px solid rgba(255,176,0,.35)" }, fg: "#ffb000", icon: (s) => <SquareTerminal size={s} strokeWidth={1.7} />, geo: [110, 52, 1180, 720] },
  { id: "orderflow", name: "Order Flow", url: "/orderflow", hint: "Footprint, carnet, heatmap, CVD, gamma, absorption, liquidité", tile: { background: "#0b1826", border: "1px solid rgba(90,169,255,.45)" }, fg: "#5aa9ff", icon: (s) => <ChartCandlestick size={s} strokeWidth={1.7} />, geo: [60, 44, 1360, 800] },
  { id: "quant", name: "Quant", url: "/quant", hint: "Robot, labo, atelier de backtest, portefeuille, risque, statistiques", tile: { background: "#1a1430", border: "1px solid rgba(179,157,255,.45)" }, fg: "#b39dff", icon: (s) => <Sigma size={s} strokeWidth={1.8} />, geo: [80, 48, 1280, 760] },
  { id: "journal", name: "Journal", url: "/journal", hint: "Trades, analyses, setups, backtests", tile: { background: "#0f2a1e", border: "1px solid rgba(47,212,138,.4)" }, fg: "#2fd48a", icon: (s) => <TrendingUp size={s} strokeWidth={1.8} />, geo: [190, 72, 1220, 740] },
  { id: "ville", name: "Ville", url: "/ville.html", hint: "Ton hedge fund en 3D : équipe, salle de marché, bâtiments", tile: { background: "#1b2438", border: "1px solid rgba(110,168,255,.45)" }, fg: "#6ea8ff", icon: (s) => <Building2 size={s} strokeWidth={1.7} />, geo: [150, 60, 1240, 740] },
  { id: "reglages", name: "Réglages", url: null, hint: "Fond d'écran, démarrage, session", tile: { background: "#2a2e36", border: "1px solid rgba(255,255,255,.18)" }, fg: "#dfe3ea", icon: (s) => <Settings size={s} strokeWidth={1.7} />, geo: [420, 130, 560, 460] },
]
const APP = Object.fromEntries(APPS.map((a) => [a.id, a])) as Record<OsAppId, AppDef>

type Win = { id: OsAppId; x: number; y: number; w: number; h: number; z: number; max: boolean; min: boolean; qs?: string }
type Saved = { wins: Win[]; reopen: boolean }
const STATE_KEY = "tradeos-v1"
const BAR = 30, DOCK = 88
const store = { get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }, set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage indisponible */ } } }

// ─── Sessions de marché (heure réelle de chaque place) ───────────────────────
const SESSIONS: [string, string, number, number][] = [["Tokyo", "Asia/Tokyo", 540, 900], ["Londres", "Europe/London", 480, 990], ["New York", "America/New_York", 570, 960]]
function sessionState(now: number) {
  return SESSIONS.map(([name, tz, o, c]) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(new Date(now))
    const g = (k: string) => p.find((x) => x.type === k)?.value ?? ""
    const m = +g("hour") * 60 + +g("minute"), weekend = g("weekday") === "Sat" || g("weekday") === "Sun", on = !weekend && m >= o && m < c
    return { name, on, label: weekend ? "week-end" : on ? "ouvert" : "fermé", pct: on ? ((m - o) / (c - o)) * 100 : 0 }
  })
}

type CalItem = { id: string; at: number; event: string; currency: string; impact: "high" | "medium" | "low" }
type Today = { n: number; wins: number; net: number; r: number | null; useR: boolean; nets: number[] } | null

// ─── Bureau ──────────────────────────────────────────────────────────────────
export function TradeOS() {
  const [ready, setReady] = useState(false)
  const [wins, setWins] = useState<Win[]>([])
  const [reopen, setReopen] = useState(true)
  const [wall, setWall] = useState<WallId>("nuit")
  const [now, setNow] = useState(() => Date.now())
  const [drag, setDrag] = useState(false)
  const [spot, setSpot] = useState(false)
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const [menu, setMenu] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [vp, setVp] = useState({ w: 1440, h: 900 })
  const [today, setToday] = useState<Today | "err">(null)
  const [events, setEvents] = useState<CalItem[] | "err" | null>(null)
  const topZ = useRef(10)
  const winsRef = useRef(wins)
  winsRef.current = wins

  // Démarrage : fond d'écran, fenêtres de la dernière visite, taille de l'écran
  useEffect(() => {
    const saved = store.get<Saved>(STATE_KEY, { wins: [], reopen: true })
    setWall(readWall()); setReopen(saved.reopen !== false)
    const valid = (saved.wins ?? []).filter((w) => APP[w.id])
    if (saved.reopen !== false) { setWins(valid); topZ.current = Math.max(10, ...valid.map((w) => w.z)) }
    const size = () => { setVp({ w: window.innerWidth, h: window.innerHeight }); setMobile(window.innerWidth < 760) }
    size(); setReady(true)
    window.addEventListener("resize", size)
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => { window.removeEventListener("resize", size); clearInterval(t) }
  }, [])
  useEffect(() => { if (ready) store.set(STATE_KEY, { wins, reopen } satisfies Saved) }, [wins, reopen, ready])
  useEffect(() => { if (ready) store.set(WALL_KEY, wall) }, [wall, ready])

  // Widgets : résultat du jour (journal) et prochaines annonces (calendrier du terminal)
  useEffect(() => {
    let stop = false
    const load = async () => {
      try {
        const r = await fetch("/api/journal", { cache: "no-store" })
        if (!r.ok) throw new Error()
        const d = (await r.json()) as { trades: JTrade[]; accounts: { id: string; archived: boolean }[] }
        const ids = new Set(d.accounts.filter((a) => !a.archived).map((a) => a.id))
        const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })
        const rows = enrich(d.trades.filter((t) => ids.has(t.accountId))).filter((x) => x.date === day)
        const s = summarize(rows)
        if (!stop) setToday({ n: s.n, wins: s.wins, net: s.net, r: s.totalR, useR: s.useR, nets: rows.map((x) => (s.useR ? x.r ?? 0 : x.net)) })
      } catch { if (!stop) setToday("err") }
      try {
        const r = await fetch("/api/terminal/data/calendar")
        if (!r.ok) throw new Error()
        const d = (await r.json()) as { items: CalItem[] }
        const t = Date.now()
        if (!stop) setEvents(d.items.filter((e) => e.at > t - 15 * 60000 && e.impact !== "low").sort((a, b) => a.at - b.at).slice(0, 5))
      } catch { if (!stop) setEvents("err") }
    }
    load()
    const t = setInterval(load, 5 * 60000)
    return () => { stop = true; clearInterval(t) }
  }, [])

  const fit = useCallback((w: Win): Win => {
    const W = window.innerWidth, H = window.innerHeight
    const ww = Math.min(w.w, W - 16), hh = Math.min(w.h, H - BAR - DOCK - 8)
    return { ...w, w: ww, h: hh, x: Math.max(8, Math.min(w.x, W - ww - 8)), y: Math.max(BAR + 6, Math.min(w.y, H - DOCK - hh)) }
  }, [])

  const focus = useCallback((id: OsAppId) => {
    setWins((ws) => { const cur = ws.find((w) => w.id === id); if (!cur || (cur.z === topZ.current && !cur.min)) return ws; topZ.current += 1; return ws.map((w) => (w.id === id ? { ...w, z: topZ.current, min: false } : w)) })
  }, [])

  const open = useCallback((id: OsAppId, qs?: string) => {
    setSpot(false); setQ(""); setMenu(false)
    if (window.innerWidth < 760) { const u = APP[id].url; if (u) window.location.href = u + (qs ?? ""); return }
    setWins((ws) => {
      topZ.current += 1
      const cur = ws.find((w) => w.id === id)
      if (cur) return ws.map((w) => (w.id === id ? { ...w, z: topZ.current, min: false, ...(qs !== undefined ? { qs } : {}) } : w))
      const [x, y, w, h] = APP[id].geo
      return [...ws, fit({ id, x: x + ws.length * 24, y: y + ws.length * 20, w, h, z: topZ.current, max: false, min: false, qs })]
    })
  }, [fit])

  const patch = (id: OsAppId, p: Partial<Win>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w)))
  const close = (id: OsAppId) => setWins((ws) => ws.filter((w) => w.id !== id))

  // Une app (terminal, journal) demande au bureau d'en ouvrir une autre
  useEffect(() => {
    const h = (e: MessageEvent) => { const m = readOsMessage(e, window.location.origin); if (m) open(m.app, m.qs) }
    window.addEventListener("message", h)
    return () => window.removeEventListener("message", h)
  }, [open])

  // Un clic dans une app (iframe) ne remonte pas jusqu'ici : on suit le focus pour passer sa fenêtre devant
  useEffect(() => {
    const h = () => setTimeout(() => { const el = document.activeElement; if (el instanceof HTMLIFrameElement && el.dataset.app) focus(el.dataset.app as OsAppId) }, 0)
    window.addEventListener("blur", h)
    return () => window.removeEventListener("blur", h)
  }, [focus])

  // ⌘K / Ctrl+K : recherche ; Échap : fermer
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSpot((s) => !s); setQ(""); setSel(0) }
      else if (e.key === "Escape") { setSpot(false); setMenu(false) }
    }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [])

  // Déplacer (barre de titre) et redimensionner (coin bas droit)
  const startDrag = (e: RPointerEvent, id: OsAppId, mode: "move" | "resize") => {
    const w = winsRef.current.find((x) => x.id === id)
    if (!w || e.button !== 0 || (w.max && mode === "move")) return
    if ((e.target as HTMLElement).closest("button")) return
    e.preventDefault(); focus(id); setDrag(true)
    const sx = e.clientX, sy = e.clientY, o = { ...w }
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy, W = window.innerWidth, H = window.innerHeight
      if (mode === "move") patch(id, { x: Math.max(80 - o.w, Math.min(W - 80, o.x + dx)), y: Math.max(BAR, Math.min(H - 60, o.y + dy)) })
      else patch(id, { w: Math.max(440, Math.min(W - o.x - 4, o.w + dx)), h: Math.max(300, Math.min(H - o.y - 4, o.h + dy)) })
    }
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); setDrag(false) }
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up)
  }

  const lock = async () => { setMenu(false); await fetch("/api/auth/logout", { method: "POST" }).catch(() => null); window.location.href = "/login" }

  const sessions = sessionState(now)
  const openNow = sessions.filter((s) => s.on).map((s) => s.name)
  const visible = wins.filter((w) => !w.min)
  const front = visible.reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null)
  const results = useMemo(() => APPS.filter((a) => !q.trim() || `${a.name} ${a.hint} ${a.url ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())), [q])
  const d = new Date(now)
  const clock = `${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" }).replace(/\./g, "")} ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}`
  const wp = WALLPAPERS[wall]

  // Rendu seulement côté navigateur (heure, fenêtres enregistrées, taille d'écran) : rien à faire correspondre avec le serveur
  if (!ready) return <div className="os" style={{ background: WALLPAPERS.nuit.bg }} />
  return (
    <div className="os" style={{ background: wp.bg }}>
      <svg className="os-wave" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 640 C180 600 260 690 420 620 S700 470 860 520 S1120 380 1260 420 S1400 330 1440 340" fill="none" stroke={wp.line} strokeWidth="2" />
        <path d="M0 720 C200 700 300 760 480 700 S760 600 920 640 S1180 520 1320 560 S1420 500 1440 505" fill="none" stroke={wp.line} strokeOpacity=".45" strokeWidth="1.5" />
      </svg>

      <header className="os-bar">
        <div className="grp">
          <button className="item" data-on={menu ? "1" : "0"} onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu" style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 700, color: "#fff" }}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="4" fill="none" stroke="#2fd48a" strokeWidth="1.5" /><path d="M4 10.5l2.6-3 2 1.8L12 5" fill="none" stroke="#2fd48a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Trade OS
          </button>
          {!mobile && <b>{front ? APP[front.id].name : "Bureau"}</b>}
        </div>
        <div className="grp" style={{ gap: 12 }}>
          {!mobile && <span className="os-pill mo" style={{ background: openNow.length ? "rgba(47,212,138,.12)" : "rgba(255,255,255,.08)", color: openNow.length ? "#5ff0ac" : "#c6ccd6" }}><span style={{ width: 6, height: 6, borderRadius: 6, background: openNow.length ? "#2fd48a" : "#8e95a1" }} />{openNow.length ? `${openNow.join(" · ")} ouvert${openNow.length > 1 ? "s" : ""}` : "Marchés fermés"}</span>}
          <BoutonTrade className="item os-trade"><Plus size={14} />Trade</BoutonTrade>
          <button className="item" aria-label="Rechercher (⌘K)" title="Rechercher (⌘K)" onClick={() => { setSpot(true); setQ(""); setSel(0) }} style={{ display: "flex" }}><Search size={15} /></button>
          <span className="mo" style={{ fontSize: 12.5 }}>{clock}</span>
        </div>
        {menu && (
          <div className="os-menu" role="menu" style={{ left: 8 }}>
            <button role="menuitem" onClick={() => open("reglages")}>Réglages…</button>
            <hr />
            {APPS.filter((a) => a.url).map((a) => <a key={a.id} role="menuitem" href={a.url!} target="_blank" rel="noopener">Ouvrir {a.name} dans un onglet</a>)}
            <hr />
            <button role="menuitem" onClick={lock} style={{ display: "flex", alignItems: "center", gap: 8 }}><Lock size={14} />Verrouiller</button>
          </div>
        )}
      </header>
      {menu && <button aria-label="Fermer le menu" onClick={() => setMenu(false)} style={{ position: "absolute", inset: 0, zIndex: 8999, cursor: "default" }} />}

      {mobile ? (
        <nav className="os-mobile" aria-label="Apps">
          {APPS.filter((a) => a.url).map((a) => (
            <a key={a.id} href={a.url!}><span className="os-tile" style={{ ...a.tile, width: 62, height: 62, color: a.fg }}>{a.icon(32)}</span>{a.name}</a>
          ))}
          <button onClick={lock}><span className="os-tile" style={{ background: "#2a2e36", width: 62, height: 62 }}><Lock size={28} /></span>Verrouiller</button>
        </nav>
      ) : (<>
        <nav className="os-desk" aria-label="Apps du bureau">
          {APPS.map((a) => <button key={a.id} onClick={() => open(a.id)}><span className="os-tile" style={{ ...a.tile, width: 58, height: 58, color: a.fg }}>{a.icon(30)}</span>{a.name}</button>)}
        </nav>

        <aside className="os-widgets" aria-label="Widgets" style={{ display: vp.w < 1100 ? "none" : undefined }}>
          <section className="os-widget">
            <div className="os-lb">Sessions de marché</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 9, marginTop: 10 }}>
              {sessions.map((s) => (
                <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
                  <span style={{ width: 76 }}>{s.name}</span>
                  <span style={{ flex: 1, height: 6, borderRadius: 6, background: "rgba(255,255,255,.08)", overflow: "hidden" }}><span style={{ display: "block", height: 6, width: `${s.pct}%`, background: "#2fd48a", borderRadius: 6 }} /></span>
                  <span className="mo" style={{ width: 62, textAlign: "right", fontSize: 11.5, color: s.on ? "#5ff0ac" : "#9aa1ad" }}>{s.label}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="os-widget">
            <div style={{ display: "flex", justifyContent: "space-between" }}><span className="os-lb">Aujourd&apos;hui · journal</span><button onClick={() => open("journal")} style={{ fontSize: 11.5, color: "#a9b0bc" }}>ouvrir →</button></div>
            {today === null ? <div style={{ marginTop: 10, color: "#a9b0bc" }}>Chargement…</div> : today === "err" ? <div style={{ marginTop: 10, color: "#a9b0bc" }}>Journal indisponible</div> : today.n === 0 ? <div style={{ marginTop: 10, color: "#c6ccd6" }}>Aucun trade fermé aujourd&apos;hui</div> : (<>
              <div className="mo" style={{ fontSize: 28, fontWeight: 600, marginTop: 8, color: (today.useR ? today.r ?? 0 : today.net) >= 0 ? "#5ff0ac" : "#ff8a91" }}>{today.useR && today.r != null ? `${today.r >= 0 ? "+" : "−"}${Math.abs(today.r).toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} R` : `${today.net >= 0 ? "+" : "−"}${Math.abs(Math.round(today.net)).toLocaleString("fr-FR")} $`}</div>
              <div className="mo" style={{ fontSize: 12, color: "#b8bfca", marginTop: 2 }}>{today.net >= 0 ? "+" : "−"}{Math.abs(Math.round(today.net)).toLocaleString("fr-FR")} $ · {today.n} trade{today.n > 1 ? "s" : ""} · {today.wins} gagnant{today.wins > 1 ? "s" : ""}</div>
              <div style={{ display: "flex", gap: 4, marginTop: 12, height: 34, alignItems: "flex-end" }}>
                {today.nets.map((v, i) => { const mx = Math.max(1e-9, ...today.nets.map(Math.abs)); return <span key={i} style={{ flex: 1, height: `${Math.max(12, (Math.abs(v) / mx) * 100)}%`, background: v >= 0 ? "#2fd48a" : "#ff6b73", borderRadius: 3 }} /> })}
              </div>
            </>)}
          </section>
          <section className="os-widget">
            <div style={{ display: "flex", justifyContent: "space-between" }}><span className="os-lb">Prochaines annonces</span><span className="mo" style={{ fontSize: 10.5, color: "#8e95a1" }}>heure de Paris</span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 13 }}>
              {events === null ? <span style={{ color: "#a9b0bc" }}>Chargement…</span> : events === "err" ? <span style={{ color: "#a9b0bc" }}>Calendrier indisponible</span> : !events.length ? <span style={{ color: "#a9b0bc" }}>Rien d&apos;important à venir</span> : events.map((e) => (
                <div key={e.id} style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
                  <span className="mo" style={{ color: "#ffb86b", width: 82, flex: "none", fontSize: 12, whiteSpace: "nowrap" }}>{new Date(e.at).toLocaleString("fr-FR", { weekday: new Date(e.at).toDateString() === new Date(now).toDateString() ? undefined : "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><b className="mo" style={{ fontSize: 11, color: "#c6ccd6", marginRight: 6 }}>{e.currency}</b>{e.event}</span>
                  <span style={{ color: e.impact === "high" ? "#ff6b73" : "#ffb86b", fontSize: 10 }} aria-label={e.impact === "high" ? "impact fort" : "impact moyen"}>{e.impact === "high" ? "●●●" : "●●"}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>

        {wins.map((w) => {
          const a = APP[w.id]
          const box: CSSProperties = w.max ? { left: 0, top: BAR, width: "100%", height: `calc(100% - ${BAR + DOCK}px)` } : { left: w.x, top: w.y, width: w.w, height: w.h }
          return (
            <section key={w.id} className="os-win" role="dialog" aria-label={a.name} data-max={w.max ? "1" : "0"} data-front={front?.id === w.id ? "1" : "0"} onPointerDown={() => focus(w.id)} style={{ ...box, zIndex: w.z, display: w.min ? "none" : "flex" }}>
              <div className="os-title" onPointerDown={(e) => startDrag(e, w.id, "move")} onDoubleClick={() => patch(w.id, { max: !w.max })}>
                <button className="os-tl" style={{ background: "#ff5f57" }} aria-label={`Fermer ${a.name}`} onClick={() => close(w.id)}><svg width="7" height="7" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 1l6 6M7 1L1 7" stroke="#4d0000" strokeWidth="1.4" /></svg></button>
                <button className="os-tl" style={{ background: "#febc2e" }} aria-label={`Réduire ${a.name}`} onClick={() => patch(w.id, { min: true })}><svg width="7" height="7" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 4h6" stroke="#5a3a00" strokeWidth="1.4" /></svg></button>
                <button className="os-tl" style={{ background: "#28c840" }} aria-label={w.max ? `Restaurer ${a.name}` : `Agrandir ${a.name}`} onClick={() => patch(w.id, { max: !w.max })}><svg width="7" height="7" viewBox="0 0 8 8" aria-hidden="true"><path d="M2 2h4v4H2z" fill="#0b4d10" /></svg></button>
                <span className="name">{a.name}</span>
                {a.url && <a href={a.url} target="_blank" rel="noopener" className="mo" title="Ouvrir dans un onglet" style={{ marginLeft: "auto", fontSize: 11, color: "#8e95a1", textDecoration: "none" }}>{a.url} ↗</a>}
              </div>
              {a.url ? <iframe data-app={w.id} src={a.url + (w.qs ?? "")} title={a.name} style={{ pointerEvents: drag ? "none" : "auto" }} /> : <SettingsApp wall={wall} setWall={setWall} reopen={reopen} setReopen={setReopen} lock={lock} />}
              {!w.max && <div className="os-resize" onPointerDown={(e) => startDrag(e, w.id, "resize")} aria-hidden="true" />}
            </section>
          )
        })}

        <nav className="os-dock" aria-label="Dock">
          {APPS.map((a) => {
            const running = wins.some((w) => w.id === a.id)
            return (
              <button key={a.id} aria-label={`${running ? "Afficher" : "Ouvrir"} ${a.name}`} onClick={() => { const w = wins.find((x) => x.id === a.id); if (w && front?.id === a.id && !w.min) patch(a.id, { min: true }); else open(a.id) }}>
                <span className="tip">{a.name}</span>
                <span className="os-tile" style={{ ...a.tile, width: 54, height: 54, borderRadius: 14, color: a.fg }}>{a.icon(28)}</span>
                <span className="dot" style={{ background: running ? "#e8eaee" : "transparent" }} />
              </button>
            )
          })}
          <span style={{ width: 1, alignSelf: "stretch", margin: "4px 2px 10px", background: "rgba(255,255,255,.14)" }} />
          <button aria-label="Rechercher une app" onClick={() => { setSpot(true); setQ(""); setSel(0) }}>
            <span className="tip">Rechercher (⌘K)</span>
            <span className="os-tile" style={{ width: 54, height: 54, borderRadius: 14, border: "1.5px dashed rgba(255,255,255,.3)", color: "#c6ccd6", boxShadow: "none" }}><Plus size={24} /></span>
            <span className="dot" />
          </button>
        </nav>
      </>)}

      {spot && (
        <div className="os-spot" onMouseDown={(e) => { if (e.target === e.currentTarget) setSpot(false) }}>
          <div role="dialog" aria-label="Recherche">
            <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
              <Search size={18} color="#a9b0bc" aria-hidden="true" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }} placeholder="Rechercher une app"
                onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) } else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) } else if (e.key === "Enter" && results[sel]) open(results[sel].id) }}
                style={{ flex: 1, background: "none", border: 0, fontSize: 16 }} aria-label="Rechercher une app" />
            </label>
            <div style={{ padding: 6 }}>
              {results.map((a, i) => (
                <button key={a.id} className="res" data-on={i === sel ? "1" : "0"} onMouseEnter={() => setSel(i)} onClick={() => open(a.id)}>
                  <span className="os-tile" style={{ ...a.tile, width: 32, height: 32, borderRadius: 8, color: a.fg, boxShadow: "none" }}>{a.icon(18)}</span>
                  <span style={{ flex: 1 }}><b style={{ display: "block", fontSize: 14 }}>{a.name}</b><span style={{ fontSize: 12, color: "#c6ccd6" }}>{a.hint}</span></span>
                  <span className="mo" style={{ fontSize: 11, color: "#c6ccd6" }}>{a.url ?? ""}</span>
                </button>
              ))}
              {!results.length && <div style={{ padding: 12, color: "#a9b0bc" }}>Aucune app ne correspond.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function SettingsApp({ wall, setWall, reopen, setReopen, lock }: { wall: WallId; setWall: (w: WallId) => void; reopen: boolean; setReopen: (v: boolean) => void; lock: () => void }) {
  return (
    <div className="os-settings">
      <div>
        <h3>Fond d&apos;écran</h3>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {(Object.keys(WALLPAPERS) as WallId[]).map((k) => (
            <button key={k} onClick={() => setWall(k)} aria-pressed={wall === k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, fontSize: 12, color: "#c6ccd6" }}>
              <span style={{ width: 116, height: 70, borderRadius: 10, background: WALLPAPERS[k].bg, border: `2px solid ${wall === k ? "#6ea8ff" : "rgba(255,255,255,.1)"}` }} />{WALLPAPERS[k].name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3>Au démarrage</h3>
        <label style={{ display: "flex", gap: 8, alignItems: "center", color: "#c6ccd6" }}><input type="checkbox" checked={reopen} onChange={(e) => setReopen(e.target.checked)} />Rouvrir les fenêtres de ma dernière visite</label>
      </div>
      <div>
        <h3>Raccourcis</h3>
        <div style={{ color: "#a9b0bc", lineHeight: 1.7 }}>⌘K ou Ctrl+K : rechercher une app · double-clic sur la barre de titre : agrandir · coin bas droit : redimensionner</div>
      </div>
      <div>
        <h3>Session</h3>
        <button className="os-btn" onClick={lock}><Lock size={14} />Verrouiller</button>
      </div>
    </div>
  )
}
