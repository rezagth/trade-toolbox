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
  setActive: (i: number) => void
  setLayout: (l: Layout) => void
  toggleMax: (i: number) => void
  /** Change un panneau ; le symbole se propage aux panneaux liés de la même couleur. */
  update: (i: number, p: Partial<Panel>) => void
  pushHistory: (cmd: string) => void
  reset: () => void
}

const DEFAULT_PANELS: Panel[] = [
  { fn: "GP", symbol: "EURUSD", tf: "15m", link: "amber" },
  { fn: "TA", symbol: "EURUSD", tf: "1d", link: "amber" },
  { fn: "WEI", symbol: "", tf: "1d", link: "none" },
  { fn: "PSY", symbol: "", tf: "1d", link: "none" },
]

export const useTerminal = create<State>()(
  persist(
    (set) => ({
      panels: DEFAULT_PANELS,
      active: 0,
      layout: 4,
      maximized: null,
      history: [],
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
      reset: () => set({ panels: DEFAULT_PANELS, active: 0, layout: 4, maximized: null }),
    }),
    { name: "ttb-terminal-v1" },
  ),
)
