"use client"

/** Habillage moderne du terminal : barre latérale, bandeau de prix, espaces de travail et palette de commandes (⌘K). */
import NumberFlow from "@number-flow/react"
import { Command } from "cmdk"
import { ArrowLeftRight, Building2, CandlestickChart, ChartNoAxesColumn, CircleHelp, Compass, Fuel, Globe2, Home, Landmark, LogOut, Newspaper, PanelLeft, Palette, Percent, Plus, RotateCcw, Search, Sigma, SquareArrowOutUpRight, TrendingUp, Wallet, X, type LucideIcon } from "lucide-react"
import { motion } from "motion/react"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { suggereQuant } from "@/lib/quant/vues"
import { FN, FUNCTIONS, parseCommand, SECTORS, type FnCode } from "@/lib/terminal/functions"
import type { Quote } from "@/lib/terminal/market"
import { useTerminal, type Layout } from "@/lib/terminal/store"
import { resolveSymbol, TICKER_STRIP } from "@/lib/terminal/symbols"
import { inOs, openApp } from "@/lib/os/bridge"
import { BoutonTrade } from "@/components/decision/trade"
import { KNOWN_SYMBOLS, SourcesDot } from "./chrome"
import { useApi } from "./ui"

const ICONES: Record<string, LucideIcon> = { GO: Home, FOND: Landmark, TECH: CandlestickChart, BIAS: Compass, FX: ArrowLeftRight, IDX: ChartNoAxesColumn, EQ: Building2, CMD: Fuel, GOVT: Percent, ECO: Globe2, N: Newspaper, PORT: Wallet }
type Run = (cmd: string) => void
const deconnexion = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login" }

// ─── Barre latérale ──────────────────────────────────────────────────────────
function Lateral({ run, theme }: { run: Run; theme: () => void }) {
  const update = useTerminal((s) => s.update), cur = useTerminal((s) => s.panels[s.active]), favoris = useTerminal((s) => s.favorites), setFavoris = useTerminal((s) => s.setFavorites), replie = useTerminal((s) => s.replie), setReplie = useTerminal((s) => s.setReplie)
  const app = (id: "journal" | "quant") => { if (inOs()) openApp(id, `/${id}`); else window.open(`/${id}`, "_blank", "noopener") }
  const bas: [string, LucideIcon, () => void][] = [["Journal de trading", TrendingUp, () => app("journal")], ["App Quant", Sigma, () => app("quant")], ["Questions", CircleHelp, () => run("QA")], ["Se déconnecter", LogOut, () => void deconnexion()]]
  return (
    <aside className="m-lat" data-replie={replie ? "1" : "0"}>
      <div className="m-lat-h"><span className="m-logo"><CandlestickChart size={16} /></span><b>Terminal</b><button className="m-ico" aria-label={replie ? "Déplier la barre" : "Replier la barre"} title={replie ? "Déplier la barre" : "Replier la barre"} onClick={() => setReplie(!replie)}><PanelLeft size={15} /></button></div>
      <nav aria-label="Classes d'actifs">
        {SECTORS.map((k) => { const I = ICONES[k.key] ?? Home, on = cur?.fn === "MENU" ? cur.arg === k.group : FN[cur?.fn]?.group === k.group; return (
          <button key={k.key} data-on={on ? "1" : "0"} title={k.label} onClick={() => update(useTerminal.getState().active, { fn: "MENU", arg: k.group })}>
            {on && <motion.i layoutId="m-lat-on" className="m-lat-on" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}<I size={16} strokeWidth={1.8} /><span>{k.label}</span>
          </button>
        ) })}
      </nav>
      <div className="m-fav">
        <h4>Favoris{cur && cur.fn !== "MENU" && !favoris.includes(cur.fn) && <button aria-label={`Ajouter ${FN[cur.fn].title} aux favoris`} title={`Ajouter ${FN[cur.fn].title}`} onClick={() => setFavoris([...favoris, cur.fn])}><Plus size={13} /></button>}</h4>
        {favoris.filter((f) => FN[f]).map((f) => <div key={f} data-on={cur?.fn === f ? "1" : "0"}><button onClick={() => run(f)} title={FN[f].help}>{FN[f].title}<em>{f}</em></button><button className="m-fav-x" aria-label={`Retirer ${FN[f].title} des favoris`} onClick={() => setFavoris(favoris.filter((x) => x !== f))}><X size={12} /></button></div>)}
      </div>
      <div className="m-lat-b">
        <button title="Revenir au style Bloomberg" onClick={theme}><Palette size={16} strokeWidth={1.8} /><span>Style Bloomberg</span></button>
        <div>{bas.map(([n, I, f]) => <button key={n} className="m-ico" aria-label={n} title={n} onClick={f}><I size={16} strokeWidth={1.8} /></button>)}</div>
      </div>
    </aside>
  )
}

// ─── Barre du haut ───────────────────────────────────────────────────────────
const GRILLES: Record<Layout, string[]> = { 1: ["1 1 14 10"], 2: ["1 1 8 10", "10 1 5 10"], 3: ["1 1 8 10", "10 1 5 4.5", "10 6.5 5 4.5"], 4: ["1 1 6.5 4.5", "8.5 1 6.5 4.5", "1 6.5 6.5 4.5", "8.5 6.5 6.5 4.5"] }
function Haut({ ouvrir }: { ouvrir: () => void }) {
  const { workspaces, workspace, loadWorkspace, saveWorkspace, deleteWorkspace, layout, maximized, setLayout, reset } = useTerminal(), sym = useTerminal((s) => s.panels[s.active]?.symbol), [mac, setMac] = useState(true)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  return (
    <header className="m-haut">
      <button className="m-cherche" onClick={ouvrir}><Search size={14} /><span>Chercher un marché, un écran…</span><kbd>{mac ? "⌘" : "Ctrl"} K</kbd></button>
      <div className="m-espaces" role="tablist" aria-label="Espaces de travail">
        {workspaces.map((w) => <button key={w.name} role="tab" aria-selected={workspace === w.name} data-on={workspace === w.name ? "1" : "0"} title="Clic droit : supprimer cet espace" onClick={() => loadWorkspace(w.name)} onContextMenu={(e) => { e.preventDefault(); if (confirm(`Supprimer l'espace « ${w.name} » ?`)) deleteWorkspace(w.name) }}>{workspace === w.name && <motion.i layoutId="m-esp" className="m-pastille" transition={{ type: "spring", stiffness: 480, damping: 40 }} />}<span>{w.name}</span></button>)}
        <button className="m-ico" aria-label="Enregistrer cette disposition" title="Enregistrer cette disposition" onClick={() => { const n = prompt("Nom de l'espace (un nom existant est remplacé) :", workspace ?? "")?.trim(); if (n) saveWorkspace(n.slice(0, 20)) }}><Plus size={15} /></button>
      </div>
      <div className="m-grilles">
        {([1, 2, 3, 4] as const).map((l) => <button key={l} className="m-ico" data-on={layout === l && maximized == null ? "1" : "0"} aria-label={`${l} panneau${l > 1 ? "x" : ""}`} title={`${l} panneau${l > 1 ? "x" : ""}`} onClick={() => setLayout(l)}><svg width="16" height="12" viewBox="0 0 16 12">{GRILLES[l].map((r) => { const [x, y, w, h] = r.split(" "); return <rect key={r} x={x} y={y} width={w} height={h} rx="1.4" fill="currentColor" /> })}</svg></button>)}
        <button className="m-ico" aria-label="Disposition par défaut" title="Disposition par défaut" onClick={() => { if (confirm("Remettre la disposition par défaut ?")) reset() }}><RotateCcw size={14} /></button>
      </div>
      <BoutonTrade className="m-trade" sym={sym || undefined}><Plus size={14} />Trade</BoutonTrade>
    </header>
  )
}

// ─── Bandeau de prix ─────────────────────────────────────────────────────────
function Prix({ choisir }: { choisir: (s: string) => void }) {
  const { data } = useApi<Quote[]>(`/api/terminal/data/quotes?s=${TICKER_STRIP.join(",")}`, 30_000), actif = useTerminal((s) => s.panels[s.active]?.symbol)
  return (
    <div className="m-prix" aria-label="Cours">
      {(data ?? []).map((q) => { const p = q.changePct ?? 0, d = q.decimals ?? 2; return (
        <button key={q.symbol} data-on={actif === q.symbol ? "1" : "0"} onClick={() => choisir(q.symbol)} title={q.name}>
          <span>{q.symbol}{q.source === "demo" && <em>simulé</em>}</span>
          <b>{q.price == null ? "–" : <NumberFlow value={q.price} locales="fr-FR" format={{ minimumFractionDigits: d, maximumFractionDigits: d }} />}</b>
          <small className={p > 0 ? "t-up" : p < 0 ? "t-down" : "t-muted"}>{q.changePct == null ? "–" : <NumberFlow value={p / 100} locales="fr-FR" format={{ style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }} />}</small>
        </button>
      ) })}
    </div>
  )
}

// ─── Pied ────────────────────────────────────────────────────────────────────
const SEANCES: [string, string, number, number][] = [["Tokyo", "Asia/Tokyo", 540, 900], ["Londres", "Europe/London", 480, 990], ["New York", "America/New_York", 570, 960]]
function Pied({ run }: { run: Run }) {
  const [t, setT] = useState<Date | null>(null)
  useEffect(() => { setT(new Date()); const i = setInterval(() => setT(new Date()), 15_000); return () => clearInterval(i) }, [])
  if (!t) return <footer className="m-pied" />
  const h = (tz: string) => t.toLocaleTimeString("fr-FR", { timeZone: tz, hour: "2-digit", minute: "2-digit" })
  const pct = (tz: string, a: number, z: number) => { const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t), g = (k: string) => p.find((x) => x.type === k)?.value ?? "", m = +g("hour") * 60 + +g("minute"); return ["Sat", "Sun"].includes(g("weekday")) || m < a || m >= z ? null : (m - a) / (z - a) }
  return (
    <footer className="m-pied">
      <span>Paris <b>{h("Europe/Paris")}</b></span>
      {SEANCES.map(([n, tz, a, z]) => { const p = pct(tz, a, z); return <span key={n} className="m-seance" data-on={p != null ? "1" : "0"} title={p == null ? `${n} : fermé` : `${n} : ouvert, ${Math.round(p * 100)} % de la séance passée`}>{n} <b>{h(tz)}</b><i><u style={{ width: `${(p ?? 0) * 100}%` }} /></i></span> })}
      <span style={{ flex: 1 }} />
      <SourcesDot onOpen={() => run("STAT")} />
    </footer>
  )
}

/** Le texte cherché est-il le début d'un mot ? */
const debut = (texte: string, q: string) => texte.startsWith(q) || [" ", "'", "(", "-"].some((c) => texte.includes(c + q))

// ─── Palette de commandes ────────────────────────────────────────────────────
/** Recherche : exact, puis début, puis mots contenus. Les symboles tapés seuls passent avant les écrans du même nom. */
export function PaletteCommandes({ ouvert, fermer, run, theme }: { ouvert: boolean; fermer: () => void; run: Run; theme: () => void }) {
  const [q, setQ] = useState(""), cur = useTerminal((s) => s.panels[s.active]), favoris = useTerminal((s) => s.favorites), workspaces = useTerminal((s) => s.workspaces), historique = useTerminal((s) => s.history), loadWorkspace = useTerminal((s) => s.loadWorkspace)
  useEffect(() => { if (ouvert) setQ("") }, [ouvert])
  const t = q.trim().toUpperCase(), net = (s: string) => s.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), tn = net(t)
  const go = (c: string) => { fermer(); run(c) }
  const R = useMemo(() => {
    const mots = t.split(/\s+/), s0 = mots.length > 1 ? resolveSymbol(mots[0]) : null, connu = s0 && KNOWN_SYMBOLS.includes(s0.symbol) ? s0.symbol : null, reste = connu ? net(mots.slice(1).join(" ")) : tn
    const rang = (c: string, titre: string, aide: string) => (c === reste ? 0 : c.startsWith(reste) ? 1 : debut(net(titre), reste) ? 2 : debut(net(aide), reste) ? 3 : 9)
    const rangM = (x: { s: string; n: string }) => (x.s === t || net(x.n) === tn ? 0 : x.s.startsWith(t) ? 1 : 2)
    const ecrans = FUNCTIONS.filter((f) => !f.hidden && f.code !== "MENU" && (!connu || f.symbol)).map((f) => ({ f, r: rang(f.code, f.title, f.help) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r).slice(0, t ? 9 : 0)
    const marches = t && !connu ? KNOWN_SYMBOLS.map((s) => ({ s, n: resolveSymbol(s)?.name ?? "" })).filter((x) => x.s.startsWith(t) || debut(net(x.n), tn)).sort((a, b) => rangM(a) - rangM(b)).slice(0, 6) : []
    return { ecrans, marches, connu, quant: t ? suggereQuant(t) : [] }
  }, [t, tn])
  if (!ouvert) return null
  const prefixe = R.connu ?? (cur?.symbol || "")
  const libre = t && !!parseCommand(t) && !R.quant.length && !R.marches.length && !R.ecrans.length
  return (
    <div className="m-voile" onMouseDown={(e) => { if (e.target === e.currentTarget) fermer() }}>
      <Command className="m-palette" shouldFilter={false} loop label="Palette de commandes" onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); fermer() } }}>
        <div className="m-palette-h"><Search size={16} /><Command.Input autoFocus value={q} onValueChange={setQ} placeholder="or, inflation, NAS100, XAUUSD DOSS…" /><kbd>Échap</kbd></div>
        <Command.List>
          <Command.Empty>Rien ne correspond. Essaie un symbole (NAS100) ou un mot (inflation, pétrole).</Command.Empty>
          {libre && <Command.Item value="libre" onSelect={() => go(t)}><span>Ouvrir {t}</span></Command.Item>}
          {!t && <Command.Group heading="Favoris">{favoris.filter((f) => FN[f]).slice(0, 7).map((f) => <Command.Item key={f} value={`fav-${f}`} onSelect={() => go(f)}><span>{FN[f].title}</span><em>{f}</em></Command.Item>)}</Command.Group>}
          {R.marches.length > 0 && <Command.Group heading="Marchés">{R.marches.map((m) => <Command.Item key={m.s} value={`m-${m.s}`} onSelect={() => go(m.s)}><b>{m.s}</b><span>{m.n}</span></Command.Item>)}</Command.Group>}
          {R.ecrans.length > 0 && <Command.Group heading={R.connu ? `Écrans pour ${R.connu}` : "Écrans"}>{R.ecrans.map(({ f }) => <Command.Item key={f.code} value={`e-${f.code}`} onSelect={() => go(f.symbol && prefixe ? `${prefixe} ${f.code}` : f.code)}><span>{f.title}<small>{f.help}</small></span>{f.symbol && prefixe && <i>{prefixe}</i>}<em>{f.code}</em></Command.Item>)}</Command.Group>}
          {R.quant.length > 0 && <Command.Group heading="App Quant">{R.quant.map((x) => <Command.Item key={x.value} value={`q-${x.value}`} onSelect={() => go(x.value)}><span>{x.hint.replace("app Quant : ", "")}</span><SquareArrowOutUpRight size={13} /></Command.Item>)}</Command.Group>}
          {!t && <Command.Group heading="Espaces de travail">{workspaces.map((w) => <Command.Item key={w.name} value={`w-${w.name}`} onSelect={() => { fermer(); loadWorkspace(w.name) }}><span>{w.name}</span><i>{w.panels.slice(0, w.layout).map((p: { fn: FnCode }) => p.fn).join(" · ")}</i></Command.Item>)}</Command.Group>}
          {!t && historique.length > 0 && <Command.Group heading="Récents">{historique.slice(0, 4).map((h) => <Command.Item key={h} value={`h-${h}`} onSelect={() => go(h)}><span>{h}</span></Command.Item>)}</Command.Group>}
          {(!t || net("thème style bloomberg trade").includes(tn)) && <Command.Group heading="Actions"><Command.Item value="trade" onSelect={() => { fermer(); window.dispatchEvent(new Event("ttb-trade")) }}><Plus size={14} /><span>Noter un trade pris ou refusé</span></Command.Item><Command.Item value="theme" onSelect={() => { fermer(); theme() }}><Palette size={14} /><span>Passer au style Bloomberg</span></Command.Item></Command.Group>}
        </Command.List>
      </Command>
    </div>
  )
}

export function Moderne({ run, choisir, theme, children }: { run: Run; choisir: (s: string) => void; theme: () => void; children: ReactNode }) {
  const [pal, setPal] = useState(false)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const tag = (e.target as HTMLElement)?.tagName, saisie = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"; if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !saisie)) { e.preventDefault(); setPal((o) => !o) } }
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k)
  }, [])
  return (
    <>
      <Lateral run={run} theme={theme} />
      <div className="m-corps"><Haut ouvrir={() => setPal(true)} /><Prix choisir={choisir} />{children}<Pied run={run} /></div>
      <PaletteCommandes ouvert={pal} fermer={() => setPal(false)} run={run} theme={theme} />
    </>
  )
}
