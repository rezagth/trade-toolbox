import { create } from "zustand"

export type Session = "London" | "NY"
export type Paire = "EURUSD" | "GBPUSD" | "USDJPY" | "XAUUSD"
export type Pattern = "Mitigation Block" | "Breaker Block" | "Quasimodo"
export type PatternCategory = "Retournement" | "Continuation"
export type LevelType = "Order Block" | "FVG" | "Rejection Block" | "Order Block Externe" | "FVG Externe" | "Aucun"

export const PATTERN_CATEGORIES: Record<PatternCategory, Pattern[]> = {
  Retournement: ["Mitigation Block", "Breaker Block"],
  Continuation: ["Quasimodo"],
}

export const LEVEL_TYPES: LevelType[] = ["Order Block", "FVG", "Rejection Block", "Order Block Externe", "FVG Externe"]

export interface NiveauEntry {
  active: boolean
  type: LevelType
}

export interface Niveaux {
  h1: NiveauEntry
  h4: NiveauEntry
  d1: NiveauEntry
}

export interface Setup {
  id: string
  date: string
  session: Session
  paire: Paire
  cassureH1: boolean
  smtM5: boolean
  patternM5: Pattern
  niveaux: Niveaux
  scoreNiveaux: number
  dxyAligned: boolean
  tags: string[]
  notes: string
  entry: number
  sl: number
  tp: number
  riskPercent: number
  rrRatio: number
  status: "Valide"
  linkedTrackerId?: string | null
}

export type SetupInput = Omit<Setup, "id" | "linkedTrackerId">

interface SMCState {
  session: Session
  paire: Paire
  cassureH1: boolean
  smtM5: boolean
  patternM5: Pattern | null
  niveaux: Niveaux
  dxyAligned: boolean
  tagsInput: string
  notes: string
  entry: string
  sl: string
  tp: string
  setups: Setup[]
  setSession: (s: Session) => void
  setPaire: (p: Paire) => void
  setCassureH1: (v: boolean) => void
  setSmtM5: (v: boolean) => void
  setPatternM5: (p: Pattern | null) => void
  setNiveauActive: (key: "h1" | "h4" | "d1", v: boolean) => void
  setNiveauType: (key: "h1" | "h4" | "d1", t: LevelType) => void
  setDxyAligned: (v: boolean) => void
  setTagsInput: (v: string) => void
  setNotes: (v: string) => void
  setEntry: (v: string) => void
  setSl: (v: string) => void
  setTp: (v: string) => void
  addSetup: (setup: SetupInput) => Promise<void>
  removeSetup: (id: string) => Promise<void>
  clearSetups: () => Promise<void>
  resetForm: () => void
  loadFromStorage: () => Promise<void>
}

const DEFAULT_NIVEAUX: Niveaux = {
  h1: { active: false, type: "Aucun" },
  h4: { active: false, type: "Aucun" },
  d1: { active: false, type: "Aucun" },
}

const defaultFormState = {
  cassureH1: false,
  smtM5: false,
  patternM5: null as Pattern | null,
  niveaux: { ...DEFAULT_NIVEAUX },
  dxyAligned: false,
  tagsInput: "",
  notes: "",
  entry: "",
  sl: "",
  tp: "",
}

export const useStore = create<SMCState>((set) => ({
  session: "London",
  paire: "EURUSD",
  ...defaultFormState,
  setups: [],

  setSession: (s) => set({ session: s }),
  setPaire: (p) => set({ paire: p }),
  setCassureH1: (v) => set({ cassureH1: v }),
  setSmtM5: (v) => set({ smtM5: v }),
  setPatternM5: (p) => set({ patternM5: p }),
  setNiveauActive: (key, v) =>
    set((state) => ({
      niveaux: {
        ...state.niveaux,
        [key]: { active: v, type: v ? state.niveaux[key].type : "Aucun" },
      },
    })),
  setNiveauType: (key, t) =>
    set((state) => ({
      niveaux: {
        ...state.niveaux,
        [key]: { ...state.niveaux[key], type: t },
      },
    })),
  setDxyAligned: (v) => set({ dxyAligned: v }),
  setTagsInput: (v) => set({ tagsInput: v }),
  setNotes: (v) => set({ notes: v }),
  setEntry: (v) => set({ entry: v }),
  setSl: (v) => set({ sl: v }),
  setTp: (v) => set({ tp: v }),

  addSetup: async (setup) => {
    const res = await fetch("/api/setups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(setup),
    })

    if (res.status === 401) {
      window.location.href = "/login"
      return
    }

    if (!res.ok) return

    const created: Setup = await res.json()
    set((state) => ({ setups: [created, ...state.setups] }))
  },

  removeSetup: async (id) => {
    set((state) => ({ setups: state.setups.filter((s) => s.id !== id) }))
    const res = await fetch(`/api/setups?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    })

    if (res.status === 401) {
      window.location.href = "/login"
    }
  },

  clearSetups: async () => {
    set(() => ({ setups: [] }))
    const res = await fetch("/api/setups", { method: "DELETE" })
    if (res.status === 401) {
      window.location.href = "/login"
    }
  },

  resetForm: () =>
    set({
      cassureH1: false,
      smtM5: false,
      patternM5: null,
      niveaux: {
        h1: { active: false, type: "Aucun" },
        h4: { active: false, type: "Aucun" },
        d1: { active: false, type: "Aucun" },
      },
      dxyAligned: false,
      tagsInput: "",
      notes: "",
      entry: "",
      sl: "",
      tp: "",
    }),

  loadFromStorage: async () => {
    const res = await fetch("/api/setups")
    if (res.status === 401) {
      window.location.href = "/login"
      return
    }
    if (!res.ok) return
    const setups: Setup[] = await res.json()
    set({ setups })
  },
}))

// Derived helpers
export function getScoreNiveaux(niveaux: Niveaux, dxyAligned = false) {
  return (
    (niveaux.h1.active ? 0.5 : 0) +
    (niveaux.h4.active ? 1 : 0) +
    (niveaux.d1.active ? 1 : 0) +
    (dxyAligned ? 0.5 : 0)
  )
}

export function getNiveauxSummary(niveaux: Niveaux): string {
  const parts: string[] = []
  for (const [key, val] of Object.entries(niveaux) as [string, NiveauEntry][]) {
    if (val.active && val.type !== "Aucun") {
      parts.push(`${key.toUpperCase()}: ${val.type}`)
    }
  }
  return parts.length > 0 ? parts.join(", ") : "-"
}

export function getRiskPercent(entry: number, sl: number) {
  if (entry === 0) return 0
  return Math.abs(((entry - sl) / entry) * 100)
}

export function getRRRatio(entry: number, sl: number, tp: number) {
  const risk = Math.abs(entry - sl)
  if (risk === 0) return 0
  return Math.abs(tp - entry) / risk
}

export function isSetupValid(state: {
  cassureH1: boolean
  smtM5: boolean
  patternM5: Pattern | null
  scoreNiveaux: number
  riskPercent: number
  rrRatio: number
}) {
  return (
    state.cassureH1 &&
    state.smtM5 &&
    state.patternM5 !== null &&
    state.scoreNiveaux >= 3
  )
}

export function getValidationErrors(state: {
  cassureH1: boolean
  smtM5: boolean
  patternM5: Pattern | null
  scoreNiveaux: number
  riskPercent: number
  rrRatio: number
}) {
  const errors: string[] = []
  if (!state.cassureH1) errors.push("Cassure daily range non confirmée")
  if (!state.smtM5) errors.push("SMT divergence non confirmée")
  if (!state.patternM5) errors.push("Pattern M5 non sélectionné")
  if (state.scoreNiveaux < 3) errors.push("Score insuffisant (min. 3 pts)")
  return errors
}
