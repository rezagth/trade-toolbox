"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent } from "@/components/ui/card"
import { ChevronLeft, ChevronRight, BookOpen, Lightbulb, Save, Search } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type Mood = "great" | "good" | "neutral" | "bad" | "terrible"

type DailyNote = {
  date: string
  content: string
  mood: Mood | null
  lessons: string | null
  updatedAt?: string
}

type NotePreview = {
  date: string
  mood: Mood | null
  content: string
  lessons?: string | null
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MOODS: { key: Mood; emoji: string; label: string; color: string }[] = [
  { key: "great",    emoji: "🔥", label: "Excellent",  color: "#27e6a3" },
  { key: "good",     emoji: "✅", label: "Bon",        color: "#22d3ee" },
  { key: "neutral",  emoji: "😐", label: "Neutre",     color: "#9ca3af" },
  { key: "bad",      emoji: "😞", label: "Difficile",  color: "#f59e0b" },
  { key: "terrible", emoji: "💀", label: "Très mauvais", color: "#ff4d6d" },
]

const MONTHS_FR = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"]

function toYMD(d: Date) { return d.toISOString().split("T")[0] }

function formatDateFR(ymd: string) {
  const d = new Date(ymd + "T12:00:00Z")
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
}

function moodColor(mood: Mood | null): string {
  return MOODS.find((m) => m.key === mood)?.color ?? "#374151"
}

// ─── MoodPicker ───────────────────────────────────────────────────────────────

function MoodPicker({ value, onChange }: { value: Mood | null; onChange: (m: Mood) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {MOODS.map((m) => (
        <button key={m.key} onClick={() => onChange(m.key)}
          className={`flex flex-col items-center gap-0.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
            value === m.key
              ? "border-2 scale-105"
              : "border-border/50 bg-secondary/20 text-muted-foreground hover:border-border"
          }`}
          style={value === m.key ? { borderColor: m.color, backgroundColor: m.color + "15", color: m.color } : {}}>
          <span className="text-xl">{m.emoji}</span>
          <span>{m.label}</span>
        </button>
      ))}
    </div>
  )
}

// ─── Mini calendar ────────────────────────────────────────────────────────────

function MiniCalendar({ notes, selectedDate, onSelect }: { notes: NotePreview[]; selectedDate: string; onSelect: (d: string) => void }) {
  const noteMap = new Map(notes.map((n) => [n.date, n]))
  const today = new Date()
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const offset = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7
  const cells: (number | null)[] = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  const prev = () => { if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11) } else setViewMonth(m => m - 1) }
  const next = () => { if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0) } else setViewMonth(m => m + 1) }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button onClick={prev} className="rounded p-1 hover:bg-secondary/40"><ChevronLeft className="h-4 w-4 text-muted-foreground" /></button>
        <span className="text-xs font-semibold text-foreground">{MONTHS_FR[viewMonth]} {viewYear}</span>
        <button onClick={next} className="rounded p-1 hover:bg-secondary/40"><ChevronRight className="h-4 w-4 text-muted-foreground" /></button>
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {["L","M","M","J","V","S","D"].map((d, i) => (
          <div key={i} className="text-center text-[9px] text-muted-foreground py-0.5">{d}</div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={i} />
          const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
          const note = noteMap.get(dateStr)
          const isSelected = dateStr === selectedDate
          const isToday = dateStr === toYMD(today)
          return (
            <button key={i} onClick={() => onSelect(dateStr)}
              className={`flex aspect-square items-center justify-center rounded text-[10px] font-medium transition-all ${isSelected ? "ring-2 ring-primary" : ""} ${isToday ? "font-bold" : ""}`}
              style={{
                backgroundColor: note ? moodColor(note.mood) + "25" : isToday ? "rgba(34,211,238,0.08)" : "transparent",
                color: note ? moodColor(note.mood) : isToday ? "#22d3ee" : "#6b7280",
              }}>
              {day}
            </button>
          )
        })}
      </div>
      {/* Legend */}
      <div className="flex flex-wrap gap-2 pt-1">
        {MOODS.map((m) => (
          <div key={m.key} className="flex items-center gap-1 text-[9px] text-muted-foreground">
            <div className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color + "60" }} />
            {m.emoji}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DailyJournalPage() {
  const [mounted, setMounted] = useState(false)
  const [selectedDate, setSelectedDate] = useState(() => toYMD(new Date()))
  const [note, setNote] = useState<DailyNote>({ date: "", content: "", mood: null, lessons: null })
  const [previews, setPreviews] = useState<NotePreview[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [loadingNote, setLoadingNote] = useState(false)
  const autoSaveRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => { setMounted(true) }, [])

  // Load calendar previews
  useEffect(() => {
    if (!mounted) return
    fetch("/api/daily-journal")
      .then(async (r) => { if (r.status === 401) { window.location.href = "/login"; return }; return r.json() })
      .then((data) => data && setPreviews(data))
      .catch(() => {})
  }, [mounted])

  // Load note for selected date
  const loadNote = useCallback((date: string) => {
    setLoadingNote(true)
    fetch(`/api/daily-journal?date=${date}`)
      .then((r) => r.json())
      .then((data) => {
        setNote(data ?? { date, content: "", mood: null, lessons: null })
        setSavedAt(data?.updatedAt ?? null)
      })
      .catch(() => {})
      .finally(() => setLoadingNote(false))
  }, [])

  useEffect(() => {
    if (mounted) loadNote(selectedDate)
  }, [mounted, selectedDate, loadNote])

  const save = useCallback(async (noteData: DailyNote) => {
    setSaving(true)
    const res = await fetch("/api/daily-journal", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: selectedDate, content: noteData.content, mood: noteData.mood, lessons: noteData.lessons }),
    })
    if (res.ok) {
      const saved = await res.json()
      setSavedAt(saved.updatedAt)
      // Update previews
      setPreviews((prev) => {
        const existing = prev.findIndex((p) => p.date === selectedDate)
        const item = { date: selectedDate, mood: noteData.mood, content: noteData.content }
        if (existing >= 0) { const n = [...prev]; n[existing] = item; return n }
        return [item, ...prev]
      })
    }
    setSaving(false)
  }, [selectedDate])

  const updateNote = (changes: Partial<DailyNote>) => {
    const updated = { ...note, ...changes }
    setNote(updated)
    // Debounced auto-save
    if (autoSaveRef.current) clearTimeout(autoSaveRef.current)
    autoSaveRef.current = setTimeout(() => save(updated), 1500)
  }

  const q = searchQuery.trim().toLowerCase()
  const filteredPreviews = q
    ? previews.filter(
        (p) =>
          p.date.includes(q) ||
          p.content.toLowerCase().includes(q) ||
          (p.lessons ?? "").toLowerCase().includes(q)
      )
    : previews

  const prevDay = () => {
    const d = new Date(selectedDate + "T12:00:00Z")
    setSelectedDate(toYMD(new Date(d.getTime() - 86400000)))
  }
  const nextDay = () => {
    const d = new Date(selectedDate + "T12:00:00Z")
    const next = new Date(d.getTime() + 86400000)
    if (toYMD(next) <= toYMD(new Date())) setSelectedDate(toYMD(next))
  }
  const goToday = () => setSelectedDate(toYMD(new Date()))

  const isToday = selectedDate === toYMD(new Date())

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header title="Journal de Trading" subtitle="Notes quotidiennes · mindset · leçons" showBack showNewSetup={false} />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid gap-5 lg:grid-cols-[240px_1fr]">

            {/* Sidebar: calendar */}
            <div className="space-y-4">
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4">
                  <MiniCalendar notes={previews} selectedDate={selectedDate} onSelect={(d) => setSelectedDate(d)} />
                </CardContent>
              </Card>

              {/* Recent notes */}
              {previews.length > 0 && (
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Récents</p>
                    {/* Search */}
                    <div className="relative mb-3">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground/50 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Rechercher..."
                        className="w-full rounded-lg border border-border/40 bg-secondary/10 py-1.5 pl-7 pr-3 text-xs text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 focus:bg-secondary/20 transition-all"
                      />
                    </div>
                    {filteredPreviews.length === 0 && q ? (
                      <p className="py-2 text-center text-xs text-muted-foreground/50">Aucun résultat</p>
                    ) : (
                      (q ? filteredPreviews : filteredPreviews.slice(0, 7)).map((p) => (
                        <button key={p.date} onClick={() => setSelectedDate(p.date)}
                          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-all hover:bg-secondary/30 ${selectedDate === p.date ? "bg-secondary/30" : ""}`}>
                          <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: moodColor(p.mood) }} />
                          <span className="font-mono text-muted-foreground">{p.date}</span>
                          <span className="truncate text-muted-foreground/60">{p.content.slice(0, 30) || "…"}</span>
                        </button>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Main editor */}
            <div className="space-y-4">
              {/* Date navigation */}
              <div className="flex items-center justify-between gap-3">
                <button onClick={prevDay} className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all">
                  <ChevronLeft className="h-3.5 w-3.5" /> Hier
                </button>
                <div className="text-center">
                  <p className="text-sm font-semibold text-foreground capitalize">{formatDateFR(selectedDate)}</p>
                  {!isToday && (
                    <button onClick={goToday} className="text-[10px] text-primary hover:underline">→ Aujourd&apos;hui</button>
                  )}
                </div>
                <button onClick={nextDay} disabled={isToday}
                  className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all disabled:opacity-40">
                  Demain <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {loadingNote ? (
                <div className="flex h-40 items-center justify-center">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              ) : (
                <>
                  {/* Mood */}
                  <Card className="card-elevated border-border/80">
                    <CardContent className="pt-4 space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Comment s&apos;est passée ta journée ?</p>
                      <MoodPicker value={note.mood ?? null} onChange={(m) => updateNote({ mood: m })} />
                    </CardContent>
                  </Card>

                  {/* Main content */}
                  <Card className="card-elevated border-border/80">
                    <CardContent className="pt-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-primary" />
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Notes de trading</p>
                      </div>
                      <textarea
                        value={note.content ?? ""}
                        onChange={(e) => updateNote({ content: e.target.value })}
                        placeholder="Décris ta journée de trading : contexte de marché que tu as observé, setups pris, émotions ressenties, erreurs, discipline…"
                        className="w-full min-h-[200px] resize-y rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 focus:bg-secondary/20 transition-all font-mono leading-relaxed"
                      />
                    </CardContent>
                  </Card>

                  {/* Lessons */}
                  <Card className="card-elevated border-border/80">
                    <CardContent className="pt-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <Lightbulb className="h-4 w-4 text-amber-400" />
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Leçons & améliorations</p>
                      </div>
                      <textarea
                        value={note.lessons ?? ""}
                        onChange={(e) => updateNote({ lessons: e.target.value })}
                        placeholder="Qu'est-ce que tu retiens de cette journée ? Que ferais-tu différemment ?"
                        className="w-full min-h-[100px] resize-y rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-amber-400/50 focus:bg-secondary/20 transition-all font-mono leading-relaxed"
                      />
                    </CardContent>
                  </Card>

                  {/* Save status */}
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      {saving ? "Sauvegarde automatique…" : savedAt ? `Dernière sauvegarde · ${new Date(savedAt).toLocaleTimeString("fr-FR")}` : "Non sauvegardé"}
                    </p>
                    <button onClick={() => save(note)} disabled={saving}
                      className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-all">
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Sauvegarde…" : "Sauvegarder"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
