"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent } from "@/components/ui/card"
import { ChevronLeft, ChevronRight, Calendar, RefreshCw } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type CalEvent = {
  id: string
  date: string
  time: string
  event: string
  currency: string
  flag: string
  impact: "high" | "medium" | "low"
  forecast: string | null
  previous: string | null
  actual: string | null
  surpriseDelta: number | null
  surpriseDir: "positive" | "negative" | null
  isFuture: boolean
}

type CalendarData = {
  weekStart: string
  weekEnd: string
  events: CalEvent[]
  summary: {
    total: number
    highImpact: number
    futureHighImpact: number
    newsRisk: "High" | "Medium" | "Low"
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const DAYS_FR = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
const MONTHS_FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"]

function toYMD(d: Date) {
  return d.toISOString().split("T")[0]
}

function getMonday(d: Date): Date {
  const offset = (d.getDay() + 6) % 7
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - offset))
}

function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86400000)
}

function formatDate(ymd: string): string {
  const d = new Date(ymd + "T12:00:00Z")
  return `${d.getUTCDate()} ${MONTHS_FR[d.getUTCMonth()]}`
}

function weekLabel(mondayYMD: string): string {
  const mon = new Date(mondayYMD + "T12:00:00Z")
  const sun = addDays(mon, 6)
  return `${mon.getUTCDate()} – ${sun.getUTCDate()} ${MONTHS_FR[sun.getUTCMonth()]} ${sun.getUTCFullYear()}`
}

const IMPACT_STYLE = {
  high:   { label: "HIGH",   bg: "bg-[#ff4d6d]/15", text: "text-[#ff4d6d]", dot: "bg-[#ff4d6d]" },
  medium: { label: "MED",    bg: "bg-amber-400/15",  text: "text-amber-400",  dot: "bg-amber-400" },
  low:    { label: "LOW",    bg: "bg-border/40",      text: "text-muted-foreground", dot: "bg-border" },
}

const RISK_COLOR = {
  High:   "text-[#ff4d6d] border-[#ff4d6d]/40 bg-[#ff4d6d]/08",
  Medium: "text-amber-400 border-amber-400/40 bg-amber-400/08",
  Low:    "text-[#27e6a3] border-[#27e6a3]/40 bg-[#27e6a3]/08",
}

const CURRENCIES = ["ALL", "USD", "EUR", "GBP", "JPY"] as const
type CurFilter = typeof CURRENCIES[number]
const IMPACTS = ["ALL", "HIGH", "HIGH+MED"] as const
type ImpFilter = typeof IMPACTS[number]

// ─── EventRow ─────────────────────────────────────────────────────────────────

function EventRow({ e }: { e: CalEvent }) {
  const { label, bg, text } = IMPACT_STYLE[e.impact]
  const now = new Date()
  const eventTime = new Date(`${e.date}T${e.time}:00Z`)
  const isNow = Math.abs(eventTime.getTime() - now.getTime()) < 30 * 60 * 1000 && e.isFuture
  const isPast = !e.isFuture

  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-xs transition-all ${
      isNow ? "border border-primary/50 bg-primary/08" :
      isPast ? "bg-secondary/10 opacity-80" : "bg-secondary/20 hover:bg-secondary/30"
    }`}>
      {/* Time */}
      <span className="w-12 shrink-0 font-mono text-muted-foreground">
        {e.time}
        <span className="ml-0.5 text-[9px] text-muted-foreground/50">UTC</span>
      </span>

      {/* Flag + currency */}
      <span className="flex items-center gap-1 w-12 shrink-0">
        <span>{e.flag}</span>
        <span className="font-semibold text-foreground/80">{e.currency}</span>
      </span>

      {/* Impact */}
      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${bg} ${text}`}>{label}</span>

      {/* Event name */}
      <span className={`flex-1 min-w-[120px] font-medium ${isPast ? "text-muted-foreground" : "text-foreground"}`}>
        {e.event}
        {isNow && <span className="ml-2 animate-pulse text-[10px] text-primary">● LIVE</span>}
      </span>

      {/* Data columns */}
      <div className="flex items-center gap-4 ml-auto text-right">
        <div className="flex flex-col items-end">
          <span className="text-[9px] text-muted-foreground/60 uppercase">Préc.</span>
          <span className="text-muted-foreground">{e.previous ?? "—"}</span>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[9px] text-muted-foreground/60 uppercase">Prévu</span>
          <span className={e.forecast ? "text-[#22d3ee]" : "text-muted-foreground"}>{e.forecast ?? "—"}</span>
        </div>
        <div className="flex flex-col items-end min-w-[48px]">
          <span className="text-[9px] text-muted-foreground/60 uppercase">Réel</span>
          {e.actual ? (
            <span className={`font-semibold ${e.surpriseDir === "positive" ? "text-[#27e6a3]" : e.surpriseDir === "negative" ? "text-[#ff4d6d]" : "text-foreground"}`}>
              {e.actual}
              {e.surpriseDir === "positive" && " ↑"}
              {e.surpriseDir === "negative" && " ↓"}
            </span>
          ) : (
            <span className="text-muted-foreground/40">—</span>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── DayGroup ─────────────────────────────────────────────────────────────────

function DayGroup({ ymd, events }: { ymd: string; events: CalEvent[] }) {
  const d = new Date(ymd + "T12:00:00Z")
  const dayName = DAYS_FR[d.getUTCDay() === 0 ? 6 : d.getUTCDay() - 1]
  const highCount = events.filter((e) => e.impact === "high").length
  const today = toYMD(new Date()) === ymd

  return (
    <div className="space-y-1.5">
      {/* Day header */}
      <div className={`flex items-center gap-2 py-1.5 px-1 ${today ? "text-primary" : "text-muted-foreground"}`}>
        <span className={`text-xs font-bold uppercase tracking-wide ${today ? "text-primary" : ""}`}>
          {dayName} {formatDate(ymd)}
          {today && <span className="ml-2 text-[10px] font-normal">(aujourd&apos;hui)</span>}
        </span>
        {highCount > 0 && (
          <span className="rounded-full bg-[#ff4d6d]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#ff4d6d]">
            {highCount} HIGH
          </span>
        )}
      </div>

      {events.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground/40 italic">Aucun événement</p>
      ) : (
        <div className="space-y-1">
          {events.map((e) => <EventRow key={e.id} e={e} />)}
        </div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MacroCalendarPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<CalendarData | null>(null)
  const [mondayYMD, setMondayYMD] = useState<string>(() =>
    toYMD(getMonday(new Date()))
  )
  const [curFilter, setCurFilter] = useState<CurFilter>("ALL")
  const [impFilter, setImpFilter] = useState<ImpFilter>("ALL")

  useEffect(() => setMounted(true), [])

  const load = useCallback((weekStart: string) => {
    setLoading(true)
    fetch(`/api/macro-calendar?weekStart=${weekStart}`)
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (mounted) load(mondayYMD)
  }, [mounted, mondayYMD, load])

  const prevWeek = () => {
    const d = new Date(mondayYMD + "T12:00:00Z")
    setMondayYMD(toYMD(addDays(d, -7)))
  }
  const nextWeek = () => {
    const d = new Date(mondayYMD + "T12:00:00Z")
    setMondayYMD(toYMD(addDays(d, 7)))
  }
  const goToday = () => setMondayYMD(toYMD(getMonday(new Date())))

  // Build week days Mon-Fri (skip weekend if no events)
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mondayYMD + "T12:00:00Z")
    return toYMD(addDays(d, i))
  })

  // Filter events
  const filtered = (data?.events ?? []).filter((e) => {
    if (curFilter !== "ALL" && e.currency !== curFilter) return false
    if (impFilter === "HIGH" && e.impact !== "high") return false
    if (impFilter === "HIGH+MED" && e.impact === "low") return false
    return true
  })

  const isCurrentWeek = mondayYMD === toYMD(getMonday(new Date()))

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Calendrier Macro"
        subtitle="Événements économiques · toutes devises"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="space-y-4 max-w-4xl mx-auto">

          {/* Week navigation */}
          <div className="flex items-center justify-between gap-3">
            <button
              onClick={prevWeek}
              className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Semaine préc.
            </button>

            <div className="flex flex-col items-center gap-1">
              <span className="text-sm font-semibold text-foreground">
                {weekLabel(mondayYMD)}
              </span>
              {!isCurrentWeek && (
                <button
                  onClick={goToday}
                  className="text-[10px] text-primary hover:underline"
                >
                  → Semaine actuelle
                </button>
              )}
            </div>

            <button
              onClick={nextWeek}
              className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all"
            >
              Semaine suiv. <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Summary + filters */}
          {data && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Risk badge */}
              <div className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${RISK_COLOR[data.summary.newsRisk]}`}>
                <Calendar className="h-3.5 w-3.5" />
                Risque news : {data.summary.newsRisk}
                <span className="font-normal opacity-70">· {data.summary.highImpact} HIGH · {data.summary.total} total</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Currency filter */}
                <div className="flex rounded-lg border border-border/50 overflow-hidden">
                  {CURRENCIES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCurFilter(c)}
                      className={`px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        curFilter === c ? "bg-primary text-primary-foreground" : "bg-secondary/20 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {/* Impact filter */}
                <div className="flex rounded-lg border border-border/50 overflow-hidden">
                  {IMPACTS.map((imp) => (
                    <button
                      key={imp}
                      onClick={() => setImpFilter(imp)}
                      className={`px-2.5 py-1 text-[11px] font-semibold transition-all ${
                        impFilter === imp ? "bg-primary text-primary-foreground" : "bg-secondary/20 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {imp}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => load(mondayYMD)}
                  className="flex items-center gap-1 rounded-lg border border-border/50 bg-secondary/20 px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground transition-all"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex items-center gap-4 text-[11px] text-muted-foreground/60">
            <span className="flex items-center gap-1"><span className="text-[#ff4d6d]">↑</span> Surprise positive · <span className="text-[#ff4d6d]">↓</span> Surprise négative</span>
            <span className="text-[#22d3ee]">Cyan = prévision</span>
            <span>Heures en UTC</span>
          </div>

          {/* Content */}
          {!mounted || loading ? (
            <div className="flex h-64 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : !data ? (
            <Card className="card-elevated border-border/80">
              <CardContent className="py-12 text-center">
                <p className="text-sm text-muted-foreground">Erreur de chargement</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-5">
              {weekDays.map((ymd) => {
                const dayEvents = filtered.filter((e) => e.date === ymd)
                // Skip weekend days with no events
                const d = new Date(ymd + "T12:00:00Z")
                const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6
                if (isWeekend && dayEvents.length === 0) return null
                return <DayGroup key={ymd} ymd={ymd} events={dayEvents} />
              })}

              {filtered.length === 0 && (
                <div className="py-16 text-center">
                  <Calendar className="mx-auto mb-3 h-8 w-8 text-muted-foreground/30" />
                  <p className="text-sm text-muted-foreground">
                    Aucun événement pour ces filtres
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
