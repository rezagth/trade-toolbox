"use client"

import { FusionPanel } from "./panels-fusion"
import { EconometricsPanel, FactorsPanel, ModelPanel, StressPanel } from "./panels-modele"
import { BondPanel, CryptoPanel, CurrencyValuePanel, CyclePanel, FuturesPanel, ReferencePanel, SearchPanel, VintagePanel } from "./panels-moteur"
import { inOs, openApp } from "@/lib/os/bridge"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { FN, FUNCTIONS, groupsInOrder, parseCommand, SECTORS, suggest, type FnCode } from "@/lib/terminal/functions"
import { suggereQuant, versQuant } from "@/lib/quant/vues"
import { useTerminal, type LinkColor, type Panel } from "@/lib/terminal/store"
import { isEquity, resolveSymbol, TICKER_STRIP } from "@/lib/terminal/symbols"
import type { Quote } from "@/lib/terminal/market"
import { PriceChart } from "./chart"
import { AiPanel, AlertsPanel, HelpPanel } from "./panels-ai"
import { CnPanel, DesPanel, FaPanel, InsPanel, RvPanel, ScreenerPanel, SectorPanel } from "./panels-equity"
import { ToolFrame } from "./panels-tools"
import { CotPanel, CurvePanel } from "./panels-macro"
import { CentralBanksPanel, StatusPanel, WorldEcoPanel } from "./panels-world"
import { CalendarPanel, CommoditiesPanel, ElectionsPanel, FxFundPanel, GeoPanel, NewsPanel, StrengthPanel } from "./panels-fxgeo"
import { DividendPanel, EarningsPanel, FundScreenerPanel, HoldersPanel, QualityPanel, ShortPanel, ValuationPanel } from "./panels-fund"
import { EventStudyPanel, HeatmapPanel, MarketBriefPanel, SeasonalityPanel } from "./panels-synth"
import { CurrencyPanel, RatePricingPanel, RateSpreadPanel } from "./panels-fxfund"
import { BiasHub, ThesisJournal, ThesisPanel } from "./panels-bias"
import { HourPanel, ScanPanel } from "./panels-tech"
import { MarketSentimentPanel, SurprisesPanel, UsEconomyPanel, UsFinancePanel } from "./panels-us"
import { MenuPanel, OverviewPanel } from "./panels-overview"
import { WorldBondsPanel } from "./panels-bonds"
import { DossierPanel, FairValuePanel, LevelsPanel, ScenarioPanel } from "./panels-expert"
import { WeekPanel } from "./panels-week"
import { DriversPanel } from "./panels-drivers"
import { GprPanel, RegimePanel } from "./panels-macroadv"
import { IntradayPanel, SizePanel, TechPanel, WatchPanel } from "./panels-market"
import { Flash, Pct, PanelMetaCtx, prefetchApi, useApi, type PanelMeta } from "./ui"
import { ChokepointsPanel, ConsensusPanel, CountryRiskPanel, MtfPanel, NowcastPanel, OptionsPanel, QuestionsPanel, RelStrengthPanel, VolBoardPanel } from "./panels-pro"
import { CountryScorePanel, DataPanel, PredictionsPanel, ResearchPanel, WatchRoomPanel, WorldMarketsPanel } from "./panels-intel"
import { useGlossaryHover } from "./glossary"
import { ChevronLeft, ChevronRight, Maximize2, Minimize2 } from "lucide-react"
import { MotionConfig } from "motion/react"
import { flushSync } from "react-dom"
import { Moderne } from "./moderne"
import { BoutonTrade } from "@/components/decision/trade"
import { ThemeCtx, useModerne } from "./theme"
import { FnPicker, gridTemplate, KNOWN_SYMBOLS, PanelBoundary, SourcesDot, Splitters, SymbolInput } from "./chrome"

const KNOWN = KNOWN_SYMBOLS
const LINKS: LinkColor[] = ["amber", "blue", "green", "none"]

function PanelBody({ p, i, go, run }: { p: Panel; i: number; go: (s: string, fn?: string) => void; run: (cmd: string) => void }) {
  const update = useTerminal((s) => s.update)
  const s = p.symbol
  switch (p.fn) {
    case "GP": return <PriceChart symbol={s} tf={p.tf || "1d"} onTf={(tf) => update(i, { tf })} decimals={resolveSymbol(s)?.decimals ?? 2} />
    case "TA": return <TechPanel symbol={s} />
    case "DAY": return <IntradayPanel symbol={s} />
    case "SIZE": return <SizePanel symbol={s} />
    case "DES": return <DesPanel symbol={s} go={go} />
    case "FA": return <FaPanel symbol={s} />
    case "RV": return <RvPanel symbol={s} go={go} />
    case "INS": return <InsPanel symbol={s} />
    case "CN": return <CnPanel symbol={s} />
    case "EQS": return <ScreenerPanel go={go} />
    case "SECT": return <SectorPanel go={go} />
    case "WEI": return <WorldMarketsPanel go={go} />
    case "W": return <WatchPanel go={go} current={s} />
    case "GC": return <CurvePanel />
    case "COT": return <CotPanel go={go} />
    case "RISK": return <MarketSentimentPanel initial="risk" />
    case "CAL": return <CalendarPanel />
    case "OV": return <OverviewPanel symbol={s} go={go} />
    case "MENU": return <MenuPanel group={p.arg ?? "Vue d'ensemble"} run={run} go={go} />
    case "WB": return <WorldBondsPanel go={go} />
    case "DOSS": return <DossierPanel symbol={s} go={go} />
    case "JV": return <FairValuePanel symbol={s} go={go} />
    case "SCEN": return <ScenarioPanel go={go} />
    case "NIV": return <LevelsPanel symbol={s} go={go} />
    case "WEEK": return <WeekPanel />
    case "DRV": return <DriversPanel />
    case "MKT": return <MarketBriefPanel go={go} />
    case "IMAP": return <HeatmapPanel go={go} />
    case "EVTS": return <EventStudyPanel symbol={s} go={go} />
    case "SEAS": return <SeasonalityPanel symbol={s} />
    case "ECOW": return <WorldEcoPanel go={go} />
    case "CB": return <CentralBanksPanel />
    case "USEC": return <UsEconomyPanel />
    case "USFIN": return <UsFinancePanel />
    case "INFL": return <UsEconomyPanel initial="inflation" />
    case "EMPL": return <UsEconomyPanel initial="labor" />
    case "GROW": return <UsEconomyPanel initial="growth" />
    case "HOUS": return <UsEconomyPanel initial="housing" />
    case "CRED": return <UsFinancePanel initial="credit" />
    case "LIQ": return <UsFinancePanel initial="liq" />
    case "REC": return <UsFinancePanel initial="rec" />
    case "VOL": return <MarketSentimentPanel initial="vol" />
    case "SENT": return <MarketSentimentPanel />
    case "BRDT": return <MarketSentimentPanel initial="breadth" />
    case "FXF": return <FxFundPanel symbol={s} />
    case "CCY": return <CurrencyPanel symbol={s} go={go} />
    case "WIRP": return <RatePricingPanel go={go} />
    case "SPRD": return <RateSpreadPanel symbol={s} go={go} />
    case "BIAS": return <BiasHub go={go} />
    case "THES": return <ThesisPanel symbol={s} go={go} />
    case "THJ": return <ThesisJournal go={go} />
    case "SCAN": return <ScanPanel go={go} />
    case "HOUR": return <HourPanel symbol={s} />
    case "ESI": return <SurprisesPanel go={go} />
    case "GLIQ": return <UsFinancePanel initial="gliq" />
    case "REGM": return <RegimePanel go={go} />
    case "GPR": return <GprPanel go={go} />
    case "CSM": return <StrengthPanel go={go} />
    case "CMDT": return <CommoditiesPanel />
    case "GEO": return <GeoPanel go={go} />
    case "NEWS": return <NewsPanel symbol={s} go={go} />
    case "ELEC": return <ElectionsPanel />
    case "VAL": return <ValuationPanel symbol={s} />
    case "QUAL": return <QualityPanel symbol={s} />
    case "ERN": return <EarningsPanel symbol={s} />
    case "HDS": return <HoldersPanel symbol={s} />
    case "SI": return <ShortPanel symbol={s} />
    case "DVD": return <DividendPanel symbol={s} />
    case "FSCR": return <FundScreenerPanel go={go} />
    case "STAT": return <StatusPanel />
    case "SMT": return <ToolFrame src="/dr-smt-tracker" title="Tracker SMT" />
    case "LIQM": return <ToolFrame src="/liquidity-map" title="Carte de liquidité" />
    case "ICT": return <ToolFrame src="/cheatsheet" title="Antisèche ICT/SMC" />
    case "AI": return <AiPanel symbol={s} />
    case "ALRT": return <AlertsPanel symbol={s} />
    case "OPT": return <OptionsPanel symbol={s} />
    case "VOLX": return <VolBoardPanel go={go} />
    case "MTF": return <MtfPanel symbol={s} go={go} />
    case "RS": return <RelStrengthPanel symbol={s} />
    case "NOWC": return <NowcastPanel />
    case "EST": return <ConsensusPanel symbol={s} />
    case "GEOR": return <CountryRiskPanel go={go} />
    case "CHOK": return <ChokepointsPanel go={go} />
    case "VIGI": return <WatchRoomPanel go={go} run={run} mode={p.arg} />
    case "PAYS": return <CountryScorePanel go={go} />
    case "PRED": return <PredictionsPanel />
    case "RSCH": return <ResearchPanel />
    case "DATA": return <DataPanel />
    case "VUE": return <FusionPanel symbol={s} go={go} />
    case "OBLI": return <BondPanel />
    case "REER": return <CurrencyValuePanel go={go} />
    case "FUT": return <FuturesPanel go={go} />
    case "CRYP": return <CryptoPanel />
    case "CYCL": return <CyclePanel />
    case "MODL": return <ModelPanel symbol={s} />
    case "ECNM": return <EconometricsPanel />
    case "XACP": return <FactorsPanel go={go} />
    case "STRS": return <StressPanel />
    case "VINT": return <VintagePanel />
    case "REFI": return <ReferencePanel symbol={s} />
    case "CHER": return <SearchPanel run={run} />
    case "QA": return <QuestionsPanel run={run} />
    default: return <HelpPanel run={run} />
  }
}

function PanelView({ i, run }: { i: number; run: (cmd: string) => void }) {
  const p = useTerminal((s) => s.panels[i])
  const active = useTerminal((s) => s.active === i)
  const moderne = useModerne(), grand = useTerminal((s) => s.maximized === i)
  const { setActive, update, toggleMax, goBack, goForward } = useTerminal.getState()
  const def = FN[p.fn] ?? FN.HELP
  const go = useCallback((s: string, fn?: string) => {
    const f = (fn && FN[fn as FnCode] ? fn : p.fn) as FnCode
    update(i, { symbol: s, fn: FN[f].symbol ? f : "OV" })
  }, [i, p.fn, update])
  const nextLink = LINKS[(LINKS.indexOf(p.link) + 1) % LINKS.length]
  const [meta, setMeta] = useState<PanelMeta | null>(null)
  const report = useCallback((m: PanelMeta) => setMeta((o) => (o && o.at > m.at - 1000 && o.source && !m.source ? o : m)), [])
  useEffect(() => setMeta(null), [p.fn, p.symbol])
  const title = p.fn === "MENU" ? `Menu · ${p.arg ?? ""}` : def.title
  return (
    <section className="t-panel" data-active={active ? "1" : "0"} onMouseDown={() => setActive(i)}>
      <header className="t-ph">
        <FnPicker value={p.fn} onPick={(fn) => update(i, { fn, ...(FN[fn].symbol && !p.symbol ? { symbol: "EURUSD" } : {}) })} />
        <button className="t-link" data-c={p.link} title={`Lien : ${p.link === "none" ? "aucun" : p.link} (clic pour changer) · les panneaux de même couleur suivent le même symbole`} onClick={() => update(i, { link: nextLink })} />
        {def.symbol && <SymbolInput value={p.symbol} onCommit={(s) => update(i, { symbol: s })} />}
        <span className="t-title" title={def.help}>{title}{def.equityOnly && p.symbol && !isEquity(resolveSymbol(p.symbol)) ? " · actions US uniquement" : ""}</span>
        {meta && <span className="t-meta t-hide-sm" title="Dernière mise à jour des données de ce panneau">{new Date(meta.at).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })}{meta.source ? ` · ${meta.source}` : ""}</span>}
        <button className="t-ico" title="Écran précédent (Alt+←)" disabled={!p.back?.length} onClick={() => goBack(i)}>{moderne ? <ChevronLeft size={15} /> : "◀"}</button>
        <button className="t-ico" title="Écran suivant (Alt+→)" disabled={!p.fwd?.length} onClick={() => goForward(i)}>{moderne ? <ChevronRight size={15} /> : "▶"}</button>
        <button className="t-ico" title="Agrandir (Alt+M)" onClick={() => toggleMax(i)}>{moderne ? (grand ? <Minimize2 size={14} /> : <Maximize2 size={14} />) : "⤢"}</button>
      </header>
      <div className="t-pb">
        <PanelMetaCtx.Provider value={report}>
          <PanelBoundary key={`${p.fn}:${p.symbol}:${p.arg ?? ""}`} label={p.fn}><PanelBody p={p} i={i} go={go} run={run} /></PanelBoundary>
        </PanelMetaCtx.Provider>
      </div>
    </section>
  )
}

function TickerStrip({ onPick }: { onPick: (s: string) => void }) {
  const { data } = useApi<Quote[]>(`/api/terminal/data/quotes?s=${TICKER_STRIP.join(",")}`, 30_000)
  if (!data) return <div className="t-strip" />
  return (
    <div className="t-strip">
      <div className="t-strip-in">
        {[...data, ...data].map((q, k) => (
          <button key={k} onClick={() => onPick(q.symbol)}>
            <span className="t-amber">{q.symbol}</span> <Flash v={q.price} d={q.decimals} /> <Pct v={q.changePct} />{q.source === "demo" ? <span className="t-down"> (simulé)</span> : null}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Barre de navigation unique : touches de secteur (comme les touches jaunes d'un clavier Bloomberg) puis favoris.
 * Secteur : ouvre le menu de la classe d'actifs. Favori : clic = ouvrir, clic droit = retirer, ＋ = ajouter l'écran actif.
 */
const JOURNAL_CMDS = new Set(["JOURNAL", "J", "JRNL", "PROP", "PSY", "REV", "SETP", "SETUP", "SETUPS", "PLAYBOOK", "ATLAS"])

function NavBar({ run }: { run: (cmd: string) => void }) {
  const update = useTerminal((s) => s.update)
  const cur = useTerminal((s) => s.panels[s.active])
  const favorites = useTerminal((s) => s.favorites)
  const setFavorites = useTerminal((s) => s.setFavorites)
  return (
    <nav className="t-nav" aria-label="Classes d'actifs et favoris">
      <div className="t-sectors">
        {SECTORS.map((k) => (
          <button key={k.key} className="t-key" data-on={cur?.fn === "MENU" && cur.arg === k.group ? "1" : "0"} title={`Menu ${k.group}`}
            onClick={() => update(useTerminal.getState().active, { fn: "MENU", arg: k.group })}>
            <b>{k.key}</b><span className="t-hide-sm">{k.label}</span>
          </button>
        ))}
      </div>
      <div className="t-favs" aria-label="Favoris">
        {favorites.filter((f) => FN[f]).map((f) => (
          <button key={f} className="t-btn" data-on={f === cur?.fn ? "1" : "0"} title={`${FN[f].title} · clic droit : retirer des favoris`} onClick={() => run(f)} onContextMenu={(e) => { e.preventDefault(); setFavorites(favorites.filter((x) => x !== f)) }}>
            <b>{f}</b>
          </button>
        ))}
        <a className="t-btn" href="/journal" target="_blank" rel="noopener" title="Journal de trading (application à part)" onClick={(e) => { if (inOs()) { e.preventDefault(); openApp("journal", "/journal") } }}><b>JOURNAL</b> ↗</a>
        <a className="t-btn" href="/quant" target="_blank" rel="noopener" title="Robot, labo, atelier et statistiques (application à part)" onClick={(e) => { if (inOs()) { e.preventDefault(); openApp("quant", "/quant") } }}><b>QUANT</b> ↗</a>
        {cur && cur.fn !== "MENU" && !favorites.includes(cur.fn) && <button className="t-btn t-fav-add" title="Ajouter l'écran du panneau actif aux favoris" onClick={() => setFavorites([...favorites, cur.fn])}>＋ {cur.fn}</button>}
      </div>
    </nav>
  )
}

const SESSIONS: { name: string; tz: string; open: number; close: number }[] = [
  { name: "Tokyo", tz: "Asia/Tokyo", open: 9 * 60, close: 15 * 60 },
  { name: "Londres", tz: "Europe/London", open: 8 * 60, close: 16 * 60 + 30 },
  { name: "New York", tz: "America/New_York", open: 9 * 60 + 30, close: 16 * 60 },
]

function StatusBar({ run }: { run: (cmd: string) => void }) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 15_000); return () => clearInterval(t) }, [])
  if (!now) return <div className="t-status" />
  const t = (tz: string) => now.toLocaleTimeString("fr-FR", { timeZone: tz, hour: "2-digit", minute: "2-digit" })
  const isOpen = (s: (typeof SESSIONS)[number]) => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: s.tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now)
    const g = (k: string) => parts.find((p) => p.type === k)?.value ?? ""
    const m = +g("hour") * 60 + +g("minute")
    return !["Sat", "Sun"].includes(g("weekday")) && m >= s.open && m < s.close
  }
  return (
    <footer className="t-status">
      <span>Paris <b>{t("Europe/Paris")}</b></span>
      {SESSIONS.map((s) => <span key={s.name} className="t-hide-sm"><span className="t-dot" data-on={isOpen(s) ? "1" : "0"} />{s.name} <b>{t(s.tz)}</b></span>)}
      <SourcesDot onOpen={() => run("STAT")} />
      <span style={{ marginLeft: "auto" }} className="t-hide-sm">/ commande · Alt+1-4 panneau · Alt+← → historique · Alt+M agrandir · HELP aide</span>
    </footer>
  )
}

type AlerteVue = { id: string; symbol: string; kind: string; value: number; lastValue: number | null; note: string | null; active?: boolean; triggeredAt?: string | null; createdAt?: string }
/**
 * Alertes de cours. La base gratuite ne s'endort que si on la laisse tranquille : elle n'est relue que toutes les 10 minutes
 * (30 sans alerte, jamais si l'onglet est caché et sans alerte). Entre deux, les niveaux sont comparés ici, chaque minute,
 * aux bougies de cinq minutes, qui ne passent pas par la base ; un niveau touché déclenche aussitôt le vrai contrôle.
 */
function useAlertWatcher(push: (m: string) => void) {
  useEffect(() => {
    let stop = false, dernier = 0, actives: AlerteVue[] = []
    const tick = async () => {
      dernier = Date.now()
      try {
        const r = await fetch("/api/terminal/alerts?check=1", { cache: "no-store" })
        if (!r.ok) return
        const j = (await r.json()) as { fired: string[]; alerts: AlerteVue[]; kinds: Record<string, string> }
        actives = j.alerts.filter((x) => x.active !== false && !x.triggeredAt)
        for (const id of j.fired) {
          const a = j.alerts.find((x) => x.id === id)
          if (!a || stop) continue
          const msg = `${a.symbol} : ${j.kinds[a.kind] ?? a.kind} ${a.value} (valeur ${a.lastValue?.toFixed(4)})${a.note ? ` · ${a.note}` : ""}`
          push(`Alerte · ${msg}`)
          if ("Notification" in window && Notification.permission === "granted") new Notification("Alerte terminal", { body: msg })
        }
        if (!stop) window.dispatchEvent(new Event("ttb-alertes-lues"))
      } catch { /* hors ligne : nouvel essai au prochain contrôle */ }
    }
    const touche = async () => {
      const P = actives.filter((a) => a.kind === "above" || a.kind === "below")
      for (const s of [...new Set(P.map((a) => a.symbol))].slice(0, 8)) {
        const b = await fetch(`/api/terminal/data/bars?s=${encodeURIComponent(s)}&tf=5m`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { source?: string; bars?: { t: number; h: number; l: number }[] } | null
        if (!b?.bars?.length || b.source === "demo") continue
        const depuis = Date.now() / 1000 - 900, l = b.bars.filter((x) => x.t > depuis)
        if (P.some((a) => a.symbol === s && l.some((x) => x.t * 1000 >= Date.parse(a.createdAt ?? "") - 300_000 && (a.kind === "above" ? x.h >= a.value : x.l <= a.value)))) return true
      }
      return false
    }
    const passe = async () => {
      const age = Date.now() - dernier
      if (!actives.length && document.visibilityState !== "visible") return
      if (age >= (actives.length ? 10 : 30) * 60_000 - 5000 || (age >= 110_000 && (await touche()))) await tick()
    }
    const neuve = () => void tick()
    void tick(); window.addEventListener("ttb-alerte-creee", neuve)
    const t = setInterval(() => void passe(), 60_000)
    return () => { stop = true; clearInterval(t); window.removeEventListener("ttb-alerte-creee", neuve) }
  }, [push])
}

/** Change d'habillage, avec un fondu quand le navigateur sait le faire. */
function changerTheme() {
  const st = useTerminal.getState(), suite = () => flushSync(() => st.setTheme(st.theme === "moderne" ? "bloomberg" : "moderne"))
  const d = document as Document & { startViewTransition?: (f: () => void) => unknown }
  if (d.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) d.startViewTransition(suite); else suite()
}

/** Bip court (deux notes) pour les alertes du setup ; le navigateur n'autorise le son qu'après un premier clic. */
let audio: AudioContext | null = null
function beep(kind: string) {
  try {
    audio ??= new AudioContext()
    if (audio.state === "suspended") void audio.resume()
    const notes = kind === "cisd" ? [880, 1320] : kind === "event" ? [660, 440] : [660, 880]
    notes.forEach((hz, k) => {
      const o = audio!.createOscillator(), g = audio!.createGain()
      o.frequency.value = hz
      g.gain.setValueAtTime(0.0001, audio!.currentTime + k * 0.18)
      g.gain.exponentialRampToValueAtTime(0.25, audio!.currentTime + k * 0.18 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, audio!.currentTime + k * 0.18 + 0.16)
      o.connect(g).connect(audio!.destination)
      o.start(audio!.currentTime + k * 0.18)
      o.stop(audio!.currentTime + k * 0.18 + 0.17)
    })
  } catch { /* pas de son disponible */ }
}

/**
 * Alertes du setup (CRT dans un FVG, CISD clôturé, annonce forte) : vérifiées tant que le terminal est ouvert,
 * notification du navigateur et son. Une alerte n'est montrée qu'une fois ; celles de plus de 30 minutes sont ignorées.
 */
const SEEN_KEY = "ttb-setup-alerts-seen"
function useSetupWatcher(push: (m: string) => void) {
  useEffect(() => {
    const unlock = () => { try { audio ??= new AudioContext(); void audio.resume() } catch { /* rien */ } }
    window.addEventListener("pointerdown", unlock, { once: true })
    let stop = false
    let file = Promise.resolve()
    const passe = async (alertes: boolean) => {
      try {
        // Les alertes déclenchées viennent de la base : lues seulement juste après un contrôle (useAlertWatcher), quand elle est déjà réveillée
        const r = alertes ? await fetch("/api/terminal/data/sigalerts", { cache: "no-store" }) : null
        if (r && !r.ok) return
        const j = (r ? await r.json() : { now: Date.now(), alerts: [] }) as { now: number; alerts: { key: string; kind: string; title: string; body: string; at: number }[] }
        let seen: Record<string, number> = {}
        try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") } catch { seen = {} }
        for (const a of j.alerts) {
          if (seen[a.key] || stop) continue
          seen[a.key] = j.now
          if (a.kind !== "event" && j.now - a.at > 30 * 60_000) continue
          push(`${a.title} · ${a.body}`)
          beep(a.kind)
          if ("Notification" in window && Notification.permission === "granted") new Notification(a.title, { body: a.body, tag: a.key })
        }
        // Actualités : toutes les 5 minutes, alerte sur un mot-clé ou une nouvelle à fort impact de moins de 30 min
        if (!alertes) {
          const st = useTerminal.getState()
          const nr = await fetch(`/api/terminal/data/newswatch?m=${encodeURIComponent(st.myMarkets.join(","))}&k=${encodeURIComponent(st.newsKeywords.join(","))}`, { cache: "no-store" }).catch(() => null)
          const nj = nr?.ok ? ((await nr.json()) as { now: number; items: { title: string; url: string; impact: string; keywords: string[]; markets: string[]; at: number | null }[] }) : null
          for (const it of nj?.items ?? []) {
            const key = `news:${it.url}`
            if (seen[key] || stop || !(it.keywords.length || it.impact === "high") || it.at == null || nj!.now - it.at > 30 * 60_000) continue
            seen[key] = j.now
            const title = `📰 ${it.keywords.length ? it.keywords.join(", ") : "Fort impact"}${it.markets.length ? ` · ${it.markets.join(", ")}` : ""}`
            push(`${title} · ${it.title}`)
            beep("event")
            if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body: it.title, tag: key })
          }
        }
        for (const [k, t] of Object.entries(seen)) if (j.now - t > 10 * 86_400_000) delete seen[k]
        localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
      } catch { /* hors ligne : nouvel essai à la minute suivante */ }
    }
    const enfile = (a: boolean) => { file = file.then(() => passe(a)) }, lues = () => enfile(true)
    enfile(false); window.addEventListener("ttb-alertes-lues", lues)
    const t = setInterval(() => enfile(false), 5 * 60_000)
    return () => { stop = true; clearInterval(t); window.removeEventListener("ttb-alertes-lues", lues); window.removeEventListener("pointerdown", unlock) }
  }, [push])
}

/**
 * Préchargement pendant les temps morts : les écrans lents les plus utilisés sont demandés un par un après l'ouverture,
 * pour qu'ils s'affichent sans attente (le serveur garde aussi le résultat en cache).
 */
const PREFETCH = ["mkt", "scen", "calendar", "wb", "wirp", "cb", "csm", "bias", "fxf?s=EURUSD", "ov?s=EURUSD", "ov?s=NAS100", "ov?s=XAUUSD"]
function usePrefetch() {
  useEffect(() => {
    let stop = false
    const idle = (fn: () => void) => ("requestIdleCallback" in window ? (window as Window & { requestIdleCallback: (f: () => void) => void }).requestIdleCallback(fn) : setTimeout(fn, 1500))
    const t = setTimeout(() => idle(async () => {
      const st = useTerminal.getState()
      const mine = st.panels.filter((p) => p.symbol).map((p) => `ov?s=${p.symbol}`)
      for (const u of [...new Set([...PREFETCH, ...mine])]) { if (stop) return; await prefetchApi(`/api/terminal/data/${u}`) }
    }), 4000)
    return () => { stop = true; clearTimeout(t) }
  }, [])
}

export function TerminalApp() {
  const { panels, active, layout, maximized, history, split, theme } = useTerminal()
  const gridRef = useRef<HTMLElement>(null)
  const { update, setActive, setLayout, toggleMax, pushHistory, reset } = useTerminal.getState()
  const [hydrated, setHydrated] = useState(false)
  const [cmd, setCmd] = useState("")
  const [sel, setSel] = useState(-1)
  const [focus, setFocus] = useState(false)
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => setHydrated(true), [])

  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000)
  }, [])
  useAlertWatcher(push)
  useGlossaryHover()
  usePrefetch()
  useSetupWatcher(push)

  const run = useCallback((raw: string) => {
    // Le journal de trading vit dans son application : les anciennes commandes l'ouvrent dans un nouvel onglet
    if (JOURNAL_CMDS.has(raw.trim().toUpperCase())) { openApp("journal", "/journal", true); return }
    // Robot, labo et statistiques quant : application à part (/quant)
    if (/^(THEME|THÈME|STYLE|SKIN)$/i.test(raw.trim())) { changerTheme(); return }
    if (/^(TRADE|DECISION|DÉCISION)$/i.test(raw.trim())) { window.dispatchEvent(new Event("ttb-trade")); return }
    const quant = versQuant(raw)
    if (quant) { openApp("quant", quant, true); return }
    const c = parseCommand(raw)
    if (!c) { push(`Commande non reconnue : ${raw}. Tape HELP.`); return }
    const st = useTerminal.getState()
    const p = st.panels[st.active]
    let fn = c.fn ?? p.fn
    // Un symbole seul garde l'écran du panneau s'il s'applique à un symbole, sinon ouvre la fiche instrument (ticker <GO>)
    if (!c.fn && c.symbol && !FN[p.fn].symbol) fn = "OV"
    if (c.symbol && FN[fn].equityOnly && !isEquity(resolveSymbol(c.symbol))) push(`${FN[fn].code} : réservé aux actions US.`)
    update(st.active, { fn, ...(c.symbol ? { symbol: c.symbol } : FN[fn].symbol && !p.symbol ? { symbol: "EURUSD" } : {}), ...(c.tf ? { tf: c.tf } : {}) })
    pushHistory(raw.trim().toUpperCase())
  }, [push, update, pushHistory])

  const sugg = useMemo(() => (cmd ? [...suggest(cmd, KNOWN), ...suggereQuant(cmd)].slice(0, 12) : history.slice(0, 8).map((h) => ({ label: h, value: h, hint: "récent" }))), [cmd, history])

  // Lien direct : /terminal?go=CAL ou ?go=XAUUSD%20OPT ouvre l'écran dans le panneau actif ; ?ws=Volatilité ouvre un espace de travail.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const go = q.get("go"), ws = q.get("ws")
    if (!go && !ws) return
    const st = useTerminal.getState()
    if (ws && st.workspaces.some((w) => w.name === ws)) st.loadWorkspace(ws)
    if (go) run(go.slice(0, 40))
    window.history.replaceState(null, "", window.location.pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
      if (inputRef.current && ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing))) { e.preventDefault(); inputRef.current?.focus(); return }
      if (e.altKey && /^Digit[1-4]$/.test(e.code)) { e.preventDefault(); setActive(+e.code.slice(5) - 1); return }
      if (e.altKey && e.code === "KeyM") { e.preventDefault(); toggleMax(useTerminal.getState().active) }
      if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight") && !typing) { e.preventDefault(); const st = useTerminal.getState(); (e.key === "ArrowLeft" ? st.goBack : st.goForward)(st.active) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [setActive, toggleMax])

  const count = maximized != null ? 1 : layout
  const shown = maximized != null ? [maximized] : Array.from({ length: count }, (_, k) => k)
  if (!hydrated) return <div className="t-root" />
  const choisir = (s: string) => update(useTerminal.getState().active, { symbol: s, fn: FN[panels[active].fn].symbol ? panels[active].fn : "OV" })
  const grille = (
    <main ref={gridRef} className="t-grid" data-l={count} style={{ ["--t-gt" as string]: gridTemplate(count, split) }}>
      {shown.map((i) => <PanelView key={i} i={i} run={run} />)}
      {maximized == null && <Splitters layout={count} gridRef={gridRef} />}
    </main>
  )
  if (theme === "moderne") return (
    <ThemeCtx.Provider value="moderne"><MotionConfig reducedMotion="user">
      <div className="t-root" data-theme="moderne">
        <Moderne run={run} choisir={choisir} theme={changerTheme}>{grille}</Moderne>
        <div className="t-toast">{toasts.map((t) => <div key={t.id}>{t.text}</div>)}</div>
      </div>
    </MotionConfig></ThemeCtx.Provider>
  )
  return (
    <div className="t-root">
      <div className="t-top">
        <div className="t-brand">TTB ▸ TERMINAL</div>
        <div className="t-cmd">
          <input
            ref={inputRef}
            value={cmd}
            placeholder={`Panneau ${active + 1} : un symbole (NAS100) ouvre sa fiche · XAUUSD DOSS · NAS100 NIV · EURUSD JV · SCEN · HELP`}
            onChange={(e) => { setCmd(e.target.value.replace(/^\/+/, "")); setSel(-1) }}
            onFocus={() => setFocus(true)}
            onBlur={() => setTimeout(() => setFocus(false), 150)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(sugg.length - 1, s + 1)) }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(-1, s - 1)) }
              else if (e.key === "Tab" && sugg.length) { e.preventDefault(); setCmd(sugg[Math.max(0, sel)].value + " ") }
              else if (e.key === "Escape") { setCmd(""); inputRef.current?.blur() }
              else if (e.key === "Enter") {
                const v = sel >= 0 && sugg[sel] ? sugg[sel].value : cmd
                if (v.trim()) run(v)
                setCmd(""); setSel(-1)
              }
            }}
            spellCheck={false}
            autoComplete="off"
            aria-label="Ligne de commande du terminal"
          />
          {focus && sugg.length > 0 && (
            <div className="t-sugg">
              {sugg.map((s, k) => (
                <button key={s.value + k} data-on={k === sel ? "1" : "0"} onMouseDown={(e) => { e.preventDefault(); run(s.value); setCmd("") }}>
                  <span className="t-amber">{s.label}</span><span className="t-muted">{s.hint}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="t-top-right">
          <WorkspaceBar />
          {([1, 2, 3, 4] as const).map((l) => <button key={l} className="t-btn" data-on={layout === l && maximized == null ? "1" : "0"} onClick={() => setLayout(l)} title={`${l} panneau${l > 1 ? "x" : ""}`}>{l}</button>)}
          <button className="t-btn" onClick={() => { if (confirm("Remettre la disposition par défaut ?")) reset() }} title="Disposition par défaut">↺</button>
          <BoutonTrade className="t-btn" sym={panels[active]?.symbol || undefined}><b className="t-amber">＋</b> Trade</BoutonTrade>
          <button className="t-btn" onClick={changerTheme} title="Changer l'habillage du terminal (commande THEME)">◐ Style moderne</button>
          <button className="t-btn" onClick={() => run("QA")} title="Pose ta question : le terminal ouvre les bons écrans (QA)"><b className="t-amber">?</b> Questions</button>
          <button className="t-btn" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.href = "/login" }} title="Se déconnecter">Déconnexion</button>
        </div>
      </div>
      <TickerStrip onPick={choisir} />
      <NavBar run={run} />
      {grille}
      <StatusBar run={run} />
      <div className="t-toast">{toasts.map((t) => <div key={t.id}>{t.text}</div>)}</div>
    </div>
  )
}

/** Espaces de travail : Matin, Séance, Revue (modifiables), enregistrer la disposition actuelle sous un nom. */
function WorkspaceBar() {
  const { workspaces, workspace, loadWorkspace, saveWorkspace, deleteWorkspace } = useTerminal()
  return (
    <span style={{ display: "inline-flex", gap: 2, marginRight: 8, alignItems: "center" }}>
      {workspaces.map((w) => (
        <button key={w.name} className="t-btn" data-on={workspace === w.name ? "1" : "0"} onClick={() => loadWorkspace(w.name)}
          onContextMenu={(e) => { e.preventDefault(); if (confirm(`Supprimer l'espace « ${w.name} » ?`)) deleteWorkspace(w.name) }}
          title={`Espace « ${w.name} » : ${w.panels.slice(0, w.layout === 3 ? 3 : w.layout).map((p) => p.fn).join(", ")} · clic droit : supprimer`}>{w.name}</button>
      ))}
      <button className="t-btn" title="Enregistrer la disposition actuelle comme espace de travail" onClick={() => {
        const name = prompt("Nom de l'espace (un nom existant est remplacé) :", workspace ?? "")?.trim()
        if (name) saveWorkspace(name.slice(0, 20))
      }}>＋</button>
    </span>
  )
}
