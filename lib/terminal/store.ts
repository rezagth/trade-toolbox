"use client"

import { create } from "zustand"
import { persist } from "zustand/middleware"
import type { FnCode } from "./functions"

export type LinkColor = "amber" | "blue" | "green" | "none"
export type Panel = { fn: FnCode; symbol: string; tf: string; link: LinkColor }
export type Layout = 1 | 2 | 3 | 4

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
}

/** Disposition de départ = la routine : tableau du matin, graphique, calendrier, biais. */
const DEFAULT_PANELS: Panel[] = [
  { fn: "POST", symbol: "", tf: "1d", link: "none" },
  { fn: "CAL", symbol: "", tf: "1d", link: "none" },
  { fn: "MKT", symbol: "", tf: "1d", link: "none" },
  { fn: "GP", symbol: "EURUSD", tf: "15m", link: "amber" },
]
export const DEFAULT_FAVORITES: FnCode[] = ["POST", "WEEK", "MKT", "CAL", "BIAS", "FXF", "GP", "JRNL", "PROP", "BOT"]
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
      reset: () => set({ panels: DEFAULT_PANELS, active: 0, layout: 3, maximized: null }),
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
