"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { FnCode } from "./functions"

export type LinkColor = "amber" | "blue" | "green" | "none"
export type Panel = { fn: FnCode; symbol: string; tf: string; link: LinkColor }
export type Layout = 1 | 2 | 3 | 4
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
  { fn: "POST", symbol: "", tf: "1d", link: "none" },
  { fn: "CAL", symbol: "", tf: "1d", link: "none" },
  { fn: "MKT", symbol: "", tf: "1d", link: "none" },
  { fn: "GP", symbol: "EURUSD", tf: "15m", link: "amber" },
]
export const DEFAULT_FAVORITES: FnCode[] = ["POST", "WEEK", "MKT", "CAL", "BIAS", "FXF", "GP", "JRNL", "PROP", "BOT"]
const P = (fn: FnCode, symbol = "", tf = "1d", link: LinkColor = "none"): Panel => ({ fn, symbol, tf, link })
export const DEFAULT_WORKSPACES: Workspace[] = [
  { name: "Matin", layout: 4, panels: [P("MKT"), P("WEEK"), P("CAL"), P("DRV")] },
  { name: "Séance", layout: 3, panels: [P("POST"), P("GP", "NAS100", "15m", "amber"), P("CAL"), P("GP", "NAS100", "4h", "amber")] },
  { name: "Revue", layout: 2, panels: [P("PROP"), P("JRNL"), P("PSY"), P("CAL")] },
]
export const DEFAULT_MARKETS = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"]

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
          panels[i] = { ...panels[i], ...p }
          const link = panels[i].link
          if (p.symbol && link !== "none") panels.forEach((x, j) => { if (j !== i && x.link === link) x.symbol = p.symbol! })
          return { panels }
        }),
      pushHistory: (cmd) => set((s) => ({ history: [cmd, ...s.history.filter((h) => h !== cmd)].slice(0, 30) })),
      reset: () => set({ panels: DEFAULT_PANELS, active: 0, layout: 3, maximized: null, workspace: null }),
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
        const w: Workspace = { name, panels: s.panels.map((x) => ({ ...x })), layout: s.layout }
        return { workspaces: [...s.workspaces.filter((x) => x.name !== name), w], workspace: name }
      }),
      deleteWorkspace: (name) => set((s) => ({ workspaces: s.workspaces.filter((x) => x.name !== name), workspace: s.workspace === name ? null : s.workspace })),
    }),
    {
      name: "ttb-terminal-v1",
      version: 4,
      // Passage à la v2 : une seule fois, la disposition de départ devient la routine ; l'historique est gardé.
      migrate: (old, v) => {
        const o = (old ?? {}) as Partial<State>
        if (v < 2) return { ...o, panels: DEFAULT_PANELS, active: 0, layout: 4, maximized: null, favorites: DEFAULT_FAVORITES, myMarkets: DEFAULT_MARKETS } as State
        // v3 : le poste de séance devient le premier panneau et le premier favori
        if (v < 3) {
          const panels = [...(o.panels ?? DEFAULT_PANELS)]
          if (!panels.some((x) => x.fn === "POST")) panels.unshift({ fn: "POST", symbol: "", tf: "1d", link: "none" })
          const favs = o.favorites ?? DEFAULT_FAVORITES
          o.panels = panels; o.layout = 3; o.active = 0; o.maximized = null
          o.favorites = favs.includes("POST") ? favs : ["POST", ...favs]
        }
        // v4 : « Mes marchés » passe aux 6 marchés tradés (sauf si la liste a été personnalisée)
        const old4 = ["EURUSD", "GBPUSD", "XAUUSD", "NAS100"]
        if (v < 4 && (!o.myMarkets || o.myMarkets.join() === old4.join())) o.myMarkets = DEFAULT_MARKETS
        return o as State
      },
    },
  ),
)
