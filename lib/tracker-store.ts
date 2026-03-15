import { create } from "zustand"

export type TrackerSession = "London" | "NY"
export type TrackerCassure = "Sweep" | "Vraie" | "Fake"
export type TrackerResultat = "TP" | "SL" | "Non testé"

export type TrackerEntry = {
  id: string
  date_time: string
  session: TrackerSession
  cassure_dr: TrackerCassure
  smt: boolean
  pattern: string
  niveau: string | null
  resultat: TrackerResultat
  commentaire: string | null
  screenshot_base64: string | null
  trade_id: string | null
  playbook_id: string | null
  plan_respected: boolean | null
  entry_quality: number | null
  created_at: string
  updated_at: string
}

export type TrackerRevision = {
  id: string
  tracker_id: string
  version: number
  action: "create" | "update" | "delete"
  snapshot: unknown
  created_at: string
}

export type TrackerStats = {
  total: number
  tp: number
  sl: number
  winrate: number
  byPattern: Array<{ key: string; total: number; wins: number; winrate: number }>
  bySession: Array<{ key: string; total: number; wins: number; winrate: number }>
  bySmt: Array<{ key: string; total: number; wins: number; winrate: number }>
  drDistribution: Array<{ key: string; count: number }>
}

export type TrackerFilters = {
  query: string
  session: string
  pattern: string
  cassure_dr: string
  smt: string
  niveau: string
  resultat: string
  sort_by: string
  sort_dir: "asc" | "desc"
}

export type TrackerPayload = {
  id?: string
  date_time: string
  session: TrackerSession
  cassure_dr: TrackerCassure
  smt: boolean
  pattern: string
  niveau: string | null
  resultat: TrackerResultat
  commentaire: string | null
  screenshot_base64: string | null
  trade_id: string | null
  playbook_id?: string | null
}

type TrackerState = {
  entries: TrackerEntry[]
  stats: TrackerStats | null
  revisions: TrackerRevision[]
  loading: boolean
  filters: TrackerFilters
  setFilter: <K extends keyof TrackerFilters>(key: K, value: TrackerFilters[K]) => void
  resetFilters: () => void
  loadEntries: () => Promise<void>
  loadStats: () => Promise<void>
  loadRevisions: (trackerId: string) => Promise<void>
  addEntry: (payload: TrackerPayload) => Promise<{ ok: boolean; error?: string }>
  updateEntry: (payload: TrackerPayload & { id: string }) => Promise<{ ok: boolean; error?: string }>
  deleteEntry: (id: string) => Promise<void>
}

const DEFAULT_FILTERS: TrackerFilters = {
  query: "",
  session: "all",
  pattern: "all",
  cassure_dr: "all",
  smt: "all",
  niveau: "all",
  resultat: "all",
  sort_by: "date_time",
  sort_dir: "desc",
}

function buildQuery(filters: TrackerFilters, mode?: "stats" | "revisions", trackerId?: string) {
  const params = new URLSearchParams()

  if (mode) params.set("mode", mode)
  if (trackerId) params.set("tracker_id", trackerId)

  const setIf = (key: string, value: string) => {
    if (value && value !== "all") params.set(key, value)
  }

  setIf("query", filters.query.trim())
  setIf("session", filters.session)
  setIf("pattern", filters.pattern)
  setIf("cassure_dr", filters.cassure_dr)
  setIf("smt", filters.smt)
  setIf("niveau", filters.niveau)
  setIf("resultat", filters.resultat)
  setIf("sort_by", filters.sort_by)
  setIf("sort_dir", filters.sort_dir)

  return params.toString()
}

async function parseError(res: Response) {
  const data = (await res.json().catch(() => null)) as { error?: string } | null
  return data?.error ?? "Une erreur est survenue"
}

export const useTrackerStore = create<TrackerState>((set, get) => ({
  entries: [],
  stats: null,
  revisions: [],
  loading: false,
  filters: DEFAULT_FILTERS,

  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),

  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  loadEntries: async () => {
    set({ loading: true })
    const query = buildQuery(get().filters)

    const res = await fetch(`/api/tracker${query ? `?${query}` : ""}`)
    if (res.status === 401) {
      window.location.href = "/login"
      return
    }

    if (!res.ok) {
      set({ loading: false })
      return
    }

    const entries = (await res.json()) as TrackerEntry[]
    set({ entries, loading: false })
  },

  loadStats: async () => {
    const query = buildQuery(get().filters, "stats")
    const res = await fetch(`/api/tracker${query ? `?${query}` : "?mode=stats"}`)

    if (res.status === 401) {
      window.location.href = "/login"
      return
    }

    if (!res.ok) return

    const stats = (await res.json()) as TrackerStats
    set({ stats })
  },

  loadRevisions: async (trackerId) => {
    const query = buildQuery(get().filters, "revisions", trackerId)
    const res = await fetch(`/api/tracker?${query}`)

    if (res.status === 401) {
      window.location.href = "/login"
      return
    }

    if (!res.ok) return

    const revisions = (await res.json()) as TrackerRevision[]
    set({ revisions })
  },

  addEntry: async (payload) => {
    const res = await fetch("/api/tracker", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    if (res.status === 401) {
      window.location.href = "/login"
      return { ok: false, error: "Session expirée" }
    }

    if (!res.ok) {
      return { ok: false, error: await parseError(res) }
    }

    await get().loadEntries()
    await get().loadStats()
    return { ok: true }
  },

  updateEntry: async (payload) => {
    const res = await fetch("/api/tracker", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    if (res.status === 401) {
      window.location.href = "/login"
      return { ok: false, error: "Session expirée" }
    }

    if (!res.ok) {
      return { ok: false, error: await parseError(res) }
    }

    await get().loadEntries()
    await get().loadStats()
    return { ok: true }
  },

  deleteEntry: async (id) => {
    const res = await fetch(`/api/tracker?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    })

    if (res.status === 401) {
      window.location.href = "/login"
      return
    }

    if (!res.ok) return

    await get().loadEntries()
    await get().loadStats()
  },
}))
