"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { FnCode } from "./functions"

export type LinkColor = "amber" | "blue" | "green" | "none"
/** Écran affiché par un panneau (ce que l'historique retient). */
export type View = { fn: FnCode; symbol: string; tf: string; arg?: string }
export type Panel = View & { link: LinkColor; /** écrans précédents et suivants (touche BACK) */ back?: View[]; fwd?: View[] }
/** Tailles de la grille : part de la colonne de gauche et de la rangée du haut (0,2 à 0,8). */
export type Split = { col: number; row: number }
export type Layout = 1 | 2 | 3 | 4
/** Habillage du terminal : le style Bloomberg d'origine, ou le style moderne. */
export type ThemeId = "bloomberg" | "moderne"
export type Workspace = { name: string; panels: Panel[]; layout: Layout }

type State = {
  panels: Panel[]
  active: number
  layout: Layout
  maximized: number | null
  history: string[]
  /** Barre de favoris : les écrans de la routine, en un clic. */
  favorites: FnCode[]
  /** Marchés suivis dans le tableau du matin. */
  myMarkets: string[]
  setFavorites: (f: FnCode[]) => void
  setMyMarkets: (m: string[]) => void
  setActive: (i: number) => void
  setLayout: (l: Layout) => void
  toggleMax: (i: number) => void
  /** Change un panneau ; le symbole se propage aux panneaux liés de la même couleur. */
  update: (i: number, p: Partial<Panel>) => void
  /** Écran précédent / suivant du panneau. */
  goBack: (i: number) => void
  goForward: (i: number) => void
  theme: ThemeId
  setTheme: (t: ThemeId) => void
  /** Barre latérale du thème moderne repliée sur ses icônes. */
  replie: boolean
  setReplie: (r: boolean) => void
  split: Split
  setSplit: (s: Partial<Split>) => void
  pushHistory: (cmd: string) => void
  reset: () => void
  /** Écart prix CFD du courtier − contrat à terme Yahoo, par marché, saisi par l'utilisateur. */
  cfd: Record<string, { off: number; at: number }>
  setCfd: (symbol: string, off: number | null) => void
  /** Mots-clés de l'actualité qui déclenchent une alerte. */
  newsKeywords: string[]
  setNewsKeywords: (k: string[]) => void
  /** Espaces de travail nommés (dispositions enregistrées), chargés en un clic. */
  workspaces: Workspace[]
  workspace: string | null
  loadWorkspace: (name: string) => void
  saveWorkspace: (name: string) => void
  deleteWorkspace: (name: string) => void
}

/** Disposition de départ = la routine : tableau du matin, graphique, calendrier, biais. */
const DEFAULT_PANELS: Panel[] = [
  { fn: "OV", symbol: "EURUSD", tf: "1d", link: "amber" },
  { fn: "GP", symbol: "EURUSD", tf: "1h", link: "amber" },
  { fn: "MKT", symbol: "", tf: "1d", link: "none" },
  { fn: "CAL", symbol: "", tf: "1d", link: "none" },
]
export const DEFAULT_FAVORITES: FnCode[] = ["MKT", "CAL", "DOSS", "JV", "SCEN", "BIAS", "WIRP", "FXF", "GP", "NIV", "VIGI"]
const P = (fn: FnCode, symbol = "", tf = "1d", link: LinkColor = "none"): Panel => ({ fn, symbol, tf, link })
export const DEFAULT_WORKSPACES: Workspace[] = [
  { name: "Matin", layout: 4, panels: [P("MKT"), P("WEEK"), P("CAL"), P("DRV")] },
  { name: "Macro", layout: 4, panels: [P("WB"), P("WIRP"), P("CB"), P("ECOW")] },
  { name: "Analyse", layout: 4, panels: [P("OV", "NAS100", "1d", "amber"), P("GP", "NAS100", "4h", "amber"), P("THES", "NAS100", "1d", "amber"), P("GP", "NAS100", "15m", "amber")] },
  { name: "Dossier", layout: 4, panels: [P("DOSS", "XAUUSD", "1d", "blue"), P("GP", "XAUUSD", "4h", "blue"), P("NIV", "XAUUSD", "1d", "blue"), P("JV", "XAUUSD", "1d", "blue")] },
  { name: "Technique", layout: 4, panels: [P("GP", "NAS100", "4h", "green"), P("NIV", "NAS100", "1d", "green"), P("GP", "NAS100", "15m", "green"), P("MTF", "NAS100", "1d", "green")] },
  { name: "Géopolitique", layout: 4, panels: [P("GEOR"), P("CHOK"), P("GEO"), P("GPR")] },
  { name: "Veille", layout: 3, panels: [P("VIGI"), P("PRED"), P("PAYS")] },
  { name: "Bourses", layout: 4, panels: [P("WEI"), P("NEWS"), { ...P("VIGI"), arg: "bourses" }, P("WIRP")] },
  { name: "Vue complète", layout: 1, panels: [P("VUE", "NAS100")] },
  { name: "Fondamental", layout: 4, panels: [P("CHER"), P("CYCL"), P("MODL", "AAPL"), P("OBLI")] },
  { name: "Risque", layout: 3, panels: [P("STRS"), P("XACP"), P("ECNM")] },
  { name: "Volatilité", layout: 4, panels: [P("VOLX"), P("OPT", "SPX", "1d", "green"), P("SENT"), P("MTF", "SPX", "1d", "green")] },
]
export const DEFAULT_MARKETS = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"]

const viewOf = (p: Panel): View => ({ fn: p.fn, symbol: p.symbol, tf: p.tf, ...(p.arg ? { arg: p.arg } : {}) })
const clamp = (v: number) => Math.max(0.2, Math.min(0.8, Number.isFinite(v) ? v : 0.5))

export const useTerminal = create<State>()(
  persist(
    (set) => ({
      panels: DEFAULT_PANELS,
      active: 0,
      layout: 3,
      maximized: null,
      history: [],
      favorites: DEFAULT_FAVORITES,
      myMarkets: DEFAULT_MARKETS,
      setFavorites: (favorites) => set({ favorites }),
      setMyMarkets: (myMarkets) => set({ myMarkets }),
      setActive: (active) => set({ active }),
      setLayout: (layout) => set({ layout, maximized: null }),
      toggleMax: (i) => set((s) => ({ maximized: s.maximized === i ? null : i })),
      update: (i, p) =>
        set((s) => {
          const panels = s.panels.map((x) => ({ ...x }))
          const cur = panels[i]
          // Un changement d'écran ou de symbole entre dans l'historique du panneau (30 écrans au plus)
          const moved = (p.fn && p.fn !== cur.fn) || (p.symbol && p.symbol !== cur.symbol) || (p.arg !== undefined && p.arg !== cur.arg)
          if (moved) { p = { ...p, back: [...(cur.back ?? []), viewOf(cur)].slice(-30), fwd: [] } }
          panels[i] = { ...cur, ...p }
          const link = panels[i].link
          if (p.symbol && link !== "none") panels.forEach((x, j) => { if (j !== i && x.link === link) x.symbol = p.symbol! })
          return { panels }
        }),
      goBack: (i) => set((s) => {
        const cur = s.panels[i], prev = cur?.back?.at(-1)
        if (!prev) return {}
        const panels = s.panels.map((x) => ({ ...x }))
        panels[i] = { ...cur, ...prev, back: cur.back!.slice(0, -1), fwd: [viewOf(cur), ...(cur.fwd ?? [])].slice(0, 30) }
        return { panels }
      }),
      goForward: (i) => set((s) => {
        const cur = s.panels[i], next = cur?.fwd?.[0]
        if (!next) return {}
        const panels = s.panels.map((x) => ({ ...x }))
        panels[i] = { ...cur, ...next, back: [...(cur.back ?? []), viewOf(cur)].slice(-30), fwd: cur.fwd!.slice(1) }
        return { panels }
      }),
      theme: "bloomberg",
      setTheme: (theme) => set({ theme }),
      replie: false,
      setReplie: (replie) => set({ replie }),
      split: { col: 0.6, row: 0.5 },
      setSplit: (p) => set((s) => ({ split: { col: clamp(p.col ?? s.split.col), row: clamp(p.row ?? s.split.row) } })),
      pushHistory: (cmd) => set((s) => ({ history: [cmd, ...s.history.filter((h) => h !== cmd)].slice(0, 30) })),
      reset: () => set({ panels: DEFAULT_PANELS, active: 0, layout: 3, maximized: null, workspace: null, split: { col: 0.6, row: 0.5 } }),
      cfd: {},
      setCfd: (symbol, off) => set((s) => {
        const cfd = { ...s.cfd }
        if (off == null) delete cfd[symbol]; else cfd[symbol] = { off, at: Date.now() }
        return { cfd }
      }),
      newsKeywords: ["Powell", "Lagarde", "Bailey", "tariff", "rate cut", "rate hike", "ceasefire"],
      setNewsKeywords: (newsKeywords) => set({ newsKeywords }),
      workspaces: DEFAULT_WORKSPACES,
      workspace: null,
      loadWorkspace: (name) => set((s) => {
        const w = s.workspaces.find((x) => x.name === name)
        return w ? { panels: w.panels.map((x) => ({ ...x })), layout: w.layout, active: 0, maximized: null, workspace: name } : {}
      }),
      saveWorkspace: (name) => set((s) => {
        const w: Workspace = { name, panels: s.panels.map((x) => ({ ...viewOf(x), link: x.link })), layout: s.layout }
        return { workspaces: [...s.workspaces.filter((x) => x.name !== name), w], workspace: name }
      }),
      deleteWorkspace: (name) => set((s) => ({ workspaces: s.workspaces.filter((x) => x.name !== name), workspace: s.workspace === name ? null : s.workspace })),
    }),
    {
      name: "ttb-terminal-v1",
      version: 12,
      // Passage à la v2 : une seule fois, la disposition de départ devient la routine ; l'historique est gardé.
      migrate: (old, v) => {
        const o = (old ?? {}) as Partial<State>
        if (v < 2) return { ...o, panels: DEFAULT_PANELS, active: 0, layout: 4, maximized: null, favorites: DEFAULT_FAVORITES, myMarkets: DEFAULT_MARKETS } as State
        // v3 : disposition remise à plat (l'ancien poste de séance, retiré en v5, n'est plus ajouté)
        if (v < 3) { o.layout = 3; o.active = 0; o.maximized = null }
        // v4 : « Mes marchés » passe aux 6 marchés tradés (sauf si la liste a été personnalisée)
        const old4 = ["EURUSD", "GBPUSD", "XAUUSD", "NAS100"]
        if (v < 4 && (!o.myMarkets || o.myMarkets.join() === old4.join())) o.myMarkets = DEFAULT_MARKETS
        // v5 : refonte (classes d'actifs, plus de poste de signaux) : les anciens écrans sont renommés ou remplacés
        if (v < 5) {
          const map: Record<string, FnCode> = { POST: "OV", ECO: "USEC", SURP: "ESI" }
          const fix = (p: Panel): Panel => { const fn = map[p.fn as string] ?? p.fn; return { ...p, fn, symbol: fn === "OV" && !p.symbol ? "EURUSD" : p.symbol } }
          o.panels = (o.panels ?? DEFAULT_PANELS).map(fix)
          o.favorites = [...new Set((o.favorites ?? DEFAULT_FAVORITES).map((f) => map[f as string] ?? f).filter((f) => f !== "OV"))]
          if (!o.favorites.includes("WB")) o.favorites.push("WB")
          const names = new Set((o.workspaces ?? []).map((w) => w.name))
          o.workspaces = [...(o.workspaces ?? []).filter((w) => w.name !== "Séance").map((w) => ({ ...w, panels: w.panels.map(fix) })), ...DEFAULT_WORKSPACES.filter((w) => !names.has(w.name))]
          if (o.workspace === "Séance") o.workspace = null
        }
        // v6 : espaces de travail Géopolitique et Volatilité ajoutés (sans toucher à ceux de l'utilisateur)
        if (v < 6) {
          const names = new Set((o.workspaces ?? []).map((w) => w.name))
          o.workspaces = [...(o.workspaces ?? []), ...DEFAULT_WORKSPACES.filter((w) => !names.has(w.name) && (w.name === "Géopolitique" || w.name === "Volatilité"))]
        }
        // v7 : le journal (JRNL, PROP, PSY, REV, SETP) quitte le terminal pour l'application /journal
        if (v < 7) {
          const gone = new Set(["JRNL", "PROP", "PSY", "REV", "SETP"])
          const fix = (p: Panel): Panel => (gone.has(p.fn as string) ? { ...p, fn: "MKT", symbol: "", arg: undefined, back: [], fwd: [] } : { ...p, back: (p.back ?? []).filter((b) => !gone.has(b.fn as string)), fwd: (p.fwd ?? []).filter((b) => !gone.has(b.fn as string)) })
          if (o.panels) o.panels = o.panels.map(fix)
          if (o.favorites) o.favorites = o.favorites.filter((f) => !gone.has(f as string))
          if (o.workspaces) o.workspaces = o.workspaces.filter((w) => w.name !== "Revue").map((w) => ({ ...w, panels: w.panels.map(fix) }))
          if (o.workspace === "Revue") o.workspace = null
        }
        // v8 : robot, labo et statistiques quant partent dans l'app Quant ; dossier, juste valeur, scénarios et niveaux arrivent
        if (v < 8) {
          const map: Record<string, FnCode> = { QNT: "DOSS", HRA: "JV", BOT: "SCEN", LAB: "SCEN", BTST: "SCEN", RSIM: "SCEN", CORR: "DRV", FACT: "DRV", PAIR: "DRV" }
          const fix = (p: Panel): Panel => {
            const parti = (f: string) => f in map || (f === "MENU"), garde = (l?: View[]) => (l ?? []).filter((b) => !parti(b.fn as string))
            const fn = map[p.fn as string] ?? (p.fn === "MENU" && p.arg === "Quant et algo" ? "SCEN" : p.fn)
            return { ...p, fn, ...(fn !== p.fn ? { arg: undefined } : {}), symbol: (fn === "DOSS" || fn === "JV") && !p.symbol ? "XAUUSD" : p.symbol, back: garde(p.back), fwd: garde(p.fwd) }
          }
          if (o.panels) o.panels = o.panels.map(fix)
          const f = (o.favorites ?? []).filter((x) => !(x in map))
          o.favorites = [...f, ...(["DOSS", "JV", "SCEN", "NIV"] as FnCode[]).filter((x) => !f.includes(x))]
          const names = new Set((o.workspaces ?? []).map((w) => w.name))
          o.workspaces = [...(o.workspaces ?? []).filter((w) => w.name !== "Quant").map((w) => ({ ...w, panels: w.panels.map(fix) })), ...DEFAULT_WORKSPACES.filter((w) => !names.has(w.name) && (w.name === "Dossier" || w.name === "Technique"))]
          if (o.workspace === "Quant") o.workspace = null
        }
        // v9 et v10 : salle de veille, risque pays, prédictions, bourses mondiales (sans toucher aux espaces de l'utilisateur)
        if (v < 10) {
          const names = new Set((o.workspaces ?? []).map((w) => w.name))
          o.workspaces = [...(o.workspaces ?? []), ...DEFAULT_WORKSPACES.filter((w) => !names.has(w.name) && (w.name === "Veille" || w.name === "Bourses"))]
          if (o.favorites && !o.favorites.includes("VIGI")) o.favorites = [...o.favorites, "VIGI"]
        }
        // v11 : espaces Fondamental et Risque
        if (v < 11) {
          const names = new Set((o.workspaces ?? []).map((w) => w.name))
          o.workspaces = [...(o.workspaces ?? []), ...DEFAULT_WORKSPACES.filter((w) => !names.has(w.name) && (w.name === "Fondamental" || w.name === "Risque"))]
        }
        // v12 : vue complète, reliée à Order Flow
        if (v < 12) {
          if (!(o.workspaces ?? []).some((w) => w.name === "Vue complète")) o.workspaces = [...(o.workspaces ?? []), ...DEFAULT_WORKSPACES.filter((w) => w.name === "Vue complète")]
          if (o.favorites && !o.favorites.includes("VUE")) o.favorites = [...o.favorites, "VUE"]
        }
        return o as State
      },
    },
  ),
)
