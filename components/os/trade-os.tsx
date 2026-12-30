"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react"
import { Building2, Calculator, ChartCandlestick, Handshake, House, KeyRound, Landmark, Lock, Search, Settings, Sigma, SquareTerminal, TrendingUp, Wallet } from "lucide-react"
import { Accueil } from "./accueil"
import { VUES } from "@/lib/quant/vues"
import { FUNCTIONS } from "@/lib/terminal/functions"
import { fond, POLES, readOsMessage, readWall, WALL_KEY, WALLPAPERS, type OsAppId, type Pole, type WallId } from "@/lib/os/bridge"

// ─── Apps ────────────────────────────────────────────────────────────────────
type AppDef = { id: OsAppId; name: string; url: string | null; hint: string; tile: CSSProperties; fg: string; icon: (s: number) => ReactNode; geo: [number, number, number, number]; pole?: Pole }

/** Registre des apps du bureau : en ajouter une = une entrée ici (et son id dans lib/os/bridge.ts). */
const APPS: AppDef[] = [
  { id: "terminal", name: "Terminal", url: "/terminal", hint: "Analyse fondamentale et technique : dossiers, juste valeur, scénarios, niveaux", tile: { background: "#0b0b0b", border: "1px solid rgba(255,176,0,.35)" }, fg: "#ffb000", icon: (s) => <SquareTerminal size={s} strokeWidth={1.7} />, geo: [110, 52, 1180, 720], pole: "trading" },
  { id: "orderflow", name: "Order Flow", url: "/orderflow", hint: "Footprint, carnet, heatmap, CVD, gamma, absorption, liquidité", tile: { background: "#0b1826", border: "1px solid rgba(90,169,255,.45)" }, fg: "#5aa9ff", icon: (s) => <ChartCandlestick size={s} strokeWidth={1.7} />, geo: [60, 44, 1360, 800], pole: "trading" },
  { id: "quant", name: "Quant", url: "/quant", hint: "Robot, labo, atelier de backtest, portefeuille, risque, statistiques", tile: { background: "#1a1430", border: "1px solid rgba(179,157,255,.45)" }, fg: "#b39dff", icon: (s) => <Sigma size={s} strokeWidth={1.8} />, geo: [80, 48, 1280, 760], pole: "trading" },
  { id: "journal", name: "Journal", url: "/journal", hint: "Trades, analyses, setups, backtests", tile: { background: "#0f2a1e", border: "1px solid rgba(47,212,138,.4)" }, fg: "#2fd48a", icon: (s) => <TrendingUp size={s} strokeWidth={1.8} />, geo: [190, 72, 1220, 740], pole: "trading" },
  { id: "lot", name: "Lot", url: "/lot.html", hint: "Calcul du lot : quantité, stop, taille de position, risque", tile: { background: "#2b2412", border: "1px solid rgba(255,209,102,.45)" }, fg: "#ffd166", icon: (s) => <Calculator size={s} strokeWidth={1.7} />, geo: [240, 60, 460, 720], pole: "trading" },
  { id: "rachat", name: "Rachat", url: "/invest/rachat", hint: "Trouver une entreprise à reprendre, l'évaluer, monter le financement", tile: { background: "#2a1a12", border: "1px solid rgba(239,158,108,.45)" }, fg: "#ef9e6c", icon: (s) => <Handshake size={s} strokeWidth={1.7} />, geo: [120, 40, 1300, 800], pole: "investir" },
  { id: "immobilier", name: "Immobilier", url: "/invest/immobilier", hint: "Prix du quartier, loyer, rendement et prix à proposer", tile: { background: "#2a2210", border: "1px solid rgba(240,195,108,.45)" }, fg: "#f0c36c", icon: (s) => <KeyRound size={s} strokeWidth={1.7} />, geo: [140, 48, 1300, 800], pole: "investir" },
  { id: "patrimoine", name: "Patrimoine", url: "/invest/patrimoine", hint: "Ce que tu as, ce que tu peux investir, et où", tile: { background: "#0f2a22", border: "1px solid rgba(95,220,174,.45)" }, fg: "#5fdcae", icon: (s) => <Wallet size={s} strokeWidth={1.7} />, geo: [160, 56, 1260, 780], pole: "investir" },
  { id: "ville", name: "Ville", url: "/ville.html", hint: "Ton hedge fund en 3D : équipe, salle de marché, bâtiments", tile: { background: "#1b2438", border: "1px solid rgba(110,168,255,.45)" }, fg: "#6ea8ff", icon: (s) => <Building2 size={s} strokeWidth={1.7} />, geo: [150, 60, 1240, 740] },
  { id: "reglages", name: "Réglages", url: null, hint: "Fond d'écran, démarrage, session", tile: { background: "#2a2e36", border: "1px solid rgba(255,255,255,.18)" }, fg: "#dfe3ea", icon: (s) => <Settings size={s} strokeWidth={1.7} />, geo: [420, 130, 560, 460] },
]
const APP = Object.fromEntries(APPS.map((a) => [a.id, a])) as Record<OsAppId, AppDef>

type Win = { id: OsAppId; x: number; y: number; w: number; h: number; z: number; max: boolean; min: boolean; qs?: string }
type Saved = { wins: Win[]; reopen: boolean }
/** Garde une fenêtre dans l'écran, à droite du rail. */
function ajuste(w: Win): Win { const W = window.innerWidth, H = window.innerHeight, l = Math.min(w.w, W - RAIL - 12), h = Math.min(w.h, H - 24); return { ...w, w: l, h, x: Math.max(RAIL, Math.min(w.x, W - l - 12)), y: Math.max(12, Math.min(w.y, H - h - 12)) } }
const STATE_KEY = "tradeos-v1", POLE_KEY = "tradeos-pole"
/** Largeur réservée au rail des apps, à gauche : les fenêtres ne le recouvrent jamais. */
const RAIL = 92
/** Marchés et écrans du journal (adresse #…) proposés par la recherche. */
const MARCHES = ["XAUUSD", "NAS100", "US500", "US30", "GER40", "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "XAGUSD", "USOIL", "BTCUSD", "ETHUSD", "VIX", "DXY"]
const JOURNAL: Record<string, string> = { parcours: "Mon parcours", trades: "Trades", decisions: "Décisions", etsi: "Et si ?", periodes: "Calendrier et périodes", analyse: "Analyse", setups: "Setups", backtests: "Backtests", comptes: "Comptes", psychologie: "Psychologie", revues: "Revues" }
const store = { get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }, set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* stockage indisponible */ } } }

type Trouve = { cle: string; app: AppDef; nom: string; aide: string; suite?: string }

// ─── Bureau ──────────────────────────────────────────────────────────────────
export function TradeOS({ nom }: { nom: string | null }) {
  const [ready, setReady] = useState(false)
  const [wins, setWins] = useState<Win[]>([])
  const [reopen, setReopen] = useState(true)
  const [wall, setWall] = useState<WallId>("montagnes")
  const [now, setNow] = useState(() => Date.now())
  const [drag, setDrag] = useState(false)
  const [spot, setSpot] = useState(false)
  const [q, setQ] = useState("")
  const [sel, setSel] = useState(0)
  const [mobile, setMobile] = useState(false)
  const [pole, setPole] = useState<Pole>("trading")
  const topZ = useRef(10)
  const winsRef = useRef(wins)
  winsRef.current = wins

  // Démarrage : fond d'écran, fenêtres de la dernière visite, taille de l'écran
  useEffect(() => {
    const saved = store.get<Saved>(STATE_KEY, { wins: [], reopen: true })
    setPole(store.get<Pole>(POLE_KEY, "trading") === "investir" ? "investir" : "trading"); setWall(readWall()); setReopen(saved.reopen !== false)
    const valid = (saved.wins ?? []).filter((w) => APP[w.id])
    if (saved.reopen !== false) { setWins(valid.map((w) => ajuste(w))); topZ.current = Math.max(10, ...valid.map((w) => w.z)) }
    const size = () => { setMobile(window.innerWidth < 760) }
    size(); setReady(true)
    window.addEventListener("resize", size)
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => { window.removeEventListener("resize", size); clearInterval(t) }
  }, [])
  useEffect(() => { if (ready) store.set(STATE_KEY, { wins, reopen } satisfies Saved) }, [wins, reopen, ready])
  useEffect(() => { if (ready) store.set(WALL_KEY, wall) }, [wall, ready])
  useEffect(() => { if (ready) store.set(POLE_KEY, pole) }, [pole, ready])

  const focus = useCallback((id: OsAppId) => {
    setWins((ws) => { const cur = ws.find((w) => w.id === id); if (!cur || (cur.z === topZ.current && !cur.min)) return ws; topZ.current += 1; return ws.map((w) => (w.id === id ? { ...w, z: topZ.current, min: false } : w)) })
  }, [])

  const open = useCallback((id: OsAppId, qs?: string) => {
    setSpot(false); setQ(""); if (APP[id].pole) setPole(APP[id].pole)
    if (window.innerWidth < 760) { const u = APP[id].url; if (u) window.location.href = u + (qs ?? ""); return }
    setWins((ws) => {
      topZ.current += 1
      const cur = ws.find((w) => w.id === id)
      if (cur) return ws.map((w) => (w.id === id ? { ...w, z: topZ.current, min: false, ...(qs !== undefined ? { qs } : {}) } : w))
      const [x, y, w, h] = APP[id].geo
      return [...ws, ajuste({ id, x: x + ws.length * 24, y: y + ws.length * 20, w, h, z: topZ.current, max: false, min: false, qs })]
    })
  }, [])

  /** Ouvre une app sur un écran précis. Une ancre (#…) change l'écran sans recharger une app déjà ouverte. */
  const va = useCallback((id: OsAppId, suite?: string) => {
    const f = suite?.startsWith("#") ? document.querySelector<HTMLIFrameElement>(`iframe[data-app="${id}"]`) : null
    if (f?.contentWindow) { try { f.contentWindow.location.hash = suite!; open(id); return } catch { /* page d'erreur : on recharge */ } }
    open(id, suite)
  }, [open])
  const accueil = () => { setSpot(false); setWins((ws) => ws.map((w) => ({ ...w, min: true }))) }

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
      else if (e.key === "Escape") setSpot(false)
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
      if (mode === "move") patch(id, { x: Math.max(RAIL + 80 - o.w, Math.min(W - 80, o.x + dx)), y: Math.max(0, Math.min(H - 60, o.y + dy)) })
      else patch(id, { w: Math.max(440, Math.min(W - o.x - 4, o.w + dx)), h: Math.max(300, Math.min(H - o.y - 4, o.h + dy)) })
    }
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); setDrag(false) }
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up)
  }

  const lock = async () => { await fetch("/api/auth/logout", { method: "POST" }).catch(() => null); window.location.href = "/login" }

  const duPole = APPS.filter((a) => !a.pole || a.pole === pole)
  const visible = wins.filter((w) => !w.min)
  const front = visible.reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null)
  // Apps, puis écrans du journal, de Quant et du terminal, puis symboles
  const results = useMemo<Trouve[]>(() => {
    const net = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), t = net(q.trim()), ok = (x: string) => net(x).includes(t), A = APPS.filter((a) => !t || ok(`${a.name} ${a.hint}`)).map((a): Trouve => ({ cle: a.id, app: a, nom: a.name, aide: a.hint }))
    if (t.length < 2) return A
    const J = Object.entries(JOURNAL).filter(([, n]) => ok(n)).map(([k, n]): Trouve => ({ cle: `j${k}`, app: APP.journal, nom: n, aide: "Journal", suite: `#${k}` })), Q = Object.entries(VUES).filter(([k, n]) => k.includes(".") && ok(n)).map(([k, n]): Trouve => ({ cle: `q${k}`, app: APP.quant, nom: n, aide: "Quant", suite: `?go=${k}` }))
    const S = MARCHES.filter((x) => x.toLowerCase().startsWith(t)).slice(0, 3).map((x): Trouve => ({ cle: `s${x}`, app: APP.terminal, nom: x, aide: "Fiche dans le terminal", suite: `?go=${x}` })), F = FUNCTIONS.filter((f) => !f.hidden && f.code !== "MENU" && (f.code.toLowerCase() === t || ok(f.title))).slice(0, 5).map((f): Trouve => ({ cle: `f${f.code}`, app: APP.terminal, nom: f.title, aide: `Terminal, ${f.code}`, suite: `?go=${f.code}` }))
    return [...S, ...A, ...J, ...Q, ...F].slice(0, 9)
  }, [q])
  const wp = WALLPAPERS[wall]

  // Rendu seulement côté navigateur (heure, fenêtres enregistrées, taille d'écran) : rien à faire correspondre avec le serveur
  if (!ready) return <div className="os" style={{ background: fond("montagnes") }} />
  return (
    <div className="os" data-photo={wp.img ? "1" : "0"} style={{ background: fond(wall) }}>
      {wp.line && <svg className="os-wave" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 640 C180 600 260 690 420 620 S700 470 860 520 S1120 380 1260 420 S1400 330 1440 340" fill="none" stroke={wp.line} strokeWidth="2" />
        <path d="M0 720 C200 700 300 760 480 700 S760 600 920 640 S1180 520 1320 560 S1420 500 1440 505" fill="none" stroke={wp.line} strokeOpacity=".45" strokeWidth="1.5" />
      </svg>}

      <Accueil now={now} nom={nom} mobile={mobile} ouvre={va} cherche={() => { setSpot(true); setQ(""); setSel(0) }} verrouille={lock} pole={pole} changePole={setPole} apps={duPole.filter((a) => a.id !== "reglages" || !mobile).map((a) => ({ id: a.id, nom: a.name, icone: a.icon(27), couleur: a.fg }))} />
      {!mobile && (<>
        {wins.map((w) => {
          const a = APP[w.id]
          const box: CSSProperties = w.max ? { left: RAIL, top: 0, width: `calc(100% - ${RAIL}px)`, height: "100%" } : { left: w.x, top: w.y, width: w.w, height: w.h }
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

        <nav className="os-dock" aria-label="Apps">
          <button aria-label="Accueil" title="Accueil" data-on={front ? "0" : "1"} onClick={accueil}><House size={23} strokeWidth={1.7} /><span className="tip">Accueil</span></button>
          <button aria-label={`Passer au pôle ${POLES[pole === "trading" ? "investir" : "trading"]}`} onClick={() => setPole(pole === "trading" ? "investir" : "trading")} className="pole" data-p={pole}>{pole === "trading" ? <TrendingUp size={19} strokeWidth={1.9} /> : <Landmark size={19} strokeWidth={1.9} />}<span className="tip">Pôle {POLES[pole]} : passer à {POLES[pole === "trading" ? "investir" : "trading"]}</span></button>
          <hr />
          {duPole.map((a) => {
            const running = wins.some((w) => w.id === a.id)
            return <button key={a.id} aria-label={`${running ? "Afficher" : "Ouvrir"} ${a.name}`} data-on={front?.id === a.id ? "1" : "0"} onClick={() => { const w = wins.find((x) => x.id === a.id); if (w && front?.id === a.id && !w.min) patch(a.id, { min: true }); else open(a.id) }} style={{ "--ico": a.fg } as CSSProperties}>{a.icon(23)}<span className="tip">{a.name}</span>{running && <i className="dot" />}</button>
          })}
          <hr />
          <button aria-label="Rechercher (⌘K)" onClick={() => { setSpot(true); setQ(""); setSel(0) }}><Search size={21} strokeWidth={1.8} /><span className="tip">Rechercher (⌘K)</span></button>
          {front && <time>{new Date(now).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</time>}
        </nav>
      </>)}

      {spot && (
        <div className="os-spot" onMouseDown={(e) => { if (e.target === e.currentTarget) setSpot(false) }}>
          <div role="dialog" aria-label="Recherche">
            <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,.08)" }}>
              <Search size={18} color="#a9b0bc" aria-hidden="true" />
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }} placeholder="Journal, calendrier, XAUUSD, inflation…"
                onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) } else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) } else if (e.key === "Enter" && results[sel]) va(results[sel].app.id, results[sel].suite) }}
                style={{ flex: 1, background: "none", border: 0, fontSize: 16 }} aria-label="Rechercher une app" />
            </label>
            <div style={{ padding: 6 }}>
              {results.map((x, i) => (
                <button key={x.cle} className="res" data-on={i === sel ? "1" : "0"} onMouseEnter={() => setSel(i)} onClick={() => va(x.app.id, x.suite)}>
                  <span className="os-tile" style={{ ...x.app.tile, width: 32, height: 32, borderRadius: 10, color: x.app.fg, boxShadow: "none" }}>{x.app.icon(18)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: 14 }}>{x.nom}</b><span style={{ fontSize: 12.5, color: "#c6ccd6" }}>{x.aide}</span></span>
                </button>
              ))}
              {!results.length && <div style={{ padding: 12, color: "#a9b0bc" }}>Rien ne correspond.</div>}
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
              <span style={{ width: 116, height: 70, borderRadius: 10, background: fond(k), border: `2px solid ${wall === k ? "#6ea8ff" : "rgba(255,255,255,.1)"}` }} />{WALLPAPERS[k].name}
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
        <div style={{ color: "#a9b0bc", lineHeight: 1.7 }}>⌘K ou Ctrl+K : rechercher une app · double-clic sur la barre de titre : agrandir · coin bas droit : redimensionner · Alt+T : noter un trade</div>
      </div>
      <div>
        <h3>Session</h3>
        <button className="os-btn" onClick={lock}><Lock size={14} />Verrouiller</button>
      </div>
    </div>
  )
}
