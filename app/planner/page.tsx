"use client"

import { useState, useEffect, useRef } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Clock, Minus, AlertTriangle, CheckCircle2, XCircle, Moon, Loader2, CalendarDays, Download } from "lucide-react"

type Bias = "Bullish" | "Bearish" | "Neutral"
type Decision = "Trade" | "No Trade" | "Pending"

type ImportedBias = {
  eurusd: { finalBias: string; confidence: number } | null
  gbpusd: { finalBias: string; confidence: number } | null
}

type NewsEvent = {
  time: string
  currency: string
  event: string
  impact: string
  forecast: string | null
  actual: string | null
}

type NewsData = {
  events: NewsEvent[]
  date: string
  source: string
}

// Session times in UTC minutes from midnight
const LONDON_OPEN = 8 * 60          // 08:00 UTC
const NY_OPEN = 13 * 60 + 30        // 13:30 UTC
const MARKET_CLOSE_MINS = 22 * 60   // 22:00 UTC (Friday close / Sunday reopen)

/**
 * Forex market hours:
 *   Opens  → Sunday  22:00 UTC
 *   Closes → Friday  22:00 UTC
 *   Saturday: always closed
 *   Sunday before 22:00: closed
 *   Friday 22:00+: closed
 */
function isMarketOpen(now: Date): boolean {
  const day = now.getUTCDay() // 0=Sun … 5=Fri, 6=Sat
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes()
  if (day === 6) return false                                   // Saturday
  if (day === 0 && mins < MARKET_CLOSE_MINS) return false      // Sunday before 22:00
  if (day === 5 && mins >= MARKET_CLOSE_MINS) return false     // Friday after 22:00
  return true
}

/** Milliseconds until next market open (Sunday 22:00 UTC). */
function msUntilMarketOpen(now: Date): number {
  const day = now.getUTCDay()
  const mins = now.getUTCHours() * 60 + now.getUTCMinutes()
  const secs = now.getUTCSeconds()
  const ms = now.getUTCMilliseconds()
  let daysAdded: number
  if (day === 5) daysAdded = 2       // Fri → Sun
  else if (day === 6) daysAdded = 1  // Sat → Sun
  else daysAdded = 0                 // Sun (before 22:00)
  const diffMins = daysAdded * 24 * 60 + (MARKET_CLOSE_MINS - mins)
  return diffMins * 60000 - secs * 1000 - ms
}

function pad(n: number) {
  return String(n).padStart(2, "0")
}

function getUtcMinutes(now: Date) {
  return now.getUTCHours() * 60 + now.getUTCMinutes()
}

function msUntilUtcMinute(targetMin: number, now: Date): number {
  const currentMin = now.getUTCHours() * 60 + now.getUTCMinutes()
  const currentSec = now.getUTCSeconds()
  let diff = targetMin - currentMin
  if (diff <= 0) diff += 24 * 60
  return diff * 60000 - currentSec * 1000 - now.getUTCMilliseconds()
}

function formatCountdown(ms: number) {
  if (ms <= 0) return "—"
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  if (h >= 24) {
    const d = Math.floor(h / 24)
    return `${d}j ${pad(h % 24)}h ${pad(m)}m`
  }
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`
  return `${pad(m)}m ${pad(s)}s`
}

type SessionStatus = "asia" | "pre-london" | "london" | "pre-ny" | "new-york" | "after-ny"

function getSessionStatus(utcMins: number): SessionStatus {
  if (utcMins >= LONDON_OPEN - 10 && utcMins < LONDON_OPEN) return "pre-london"
  if (utcMins >= LONDON_OPEN && utcMins < NY_OPEN - 10) return "london"
  if (utcMins >= NY_OPEN - 10 && utcMins < NY_OPEN) return "pre-ny"
  if (utcMins >= NY_OPEN && utcMins < 21 * 60) return "new-york"
  if (utcMins >= 21 * 60) return "after-ny"
  return "asia"
}

const SESSION_LABEL: Record<SessionStatus, string> = {
  asia: "Session Asia",
  "pre-london": "Pré-London",
  london: "London Open",
  "pre-ny": "Pré-New York",
  "new-york": "New York Open",
  "after-ny": "Fin session NY",
}

const SESSION_COLOR: Record<SessionStatus, string> = {
  asia: "#6b7280",
  "pre-london": "#f59e0b",
  london: "#22d3ee",
  "pre-ny": "#f59e0b",
  "new-york": "#27e6a3",
  "after-ny": "#6b7280",
}

const STORAGE_KEY = "ttb-planner-v1"

type PlannerState = {
  htfBias: Bias
  hasNewsRisk: boolean
  newsNote: string
  decision: Decision
  notes: string
  date: string
}

function loadState(today: string): PlannerState {
  if (typeof window === "undefined") return defaultState(today)
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState(today)
    const parsed = JSON.parse(raw) as PlannerState
    // Reset if it's a new day
    return parsed.date === today ? parsed : defaultState(today)
  } catch {
    return defaultState(today)
  }
}

function defaultState(date: string): PlannerState {
  return {
    htfBias: "Neutral",
    hasNewsRisk: false,
    newsNote: "",
    decision: "Pending",
    notes: "",
    date,
  }
}

function suggestDecision(state: PlannerState, marketOpen: boolean): Decision {
  if (!marketOpen) return "No Trade"
  if (state.htfBias === "Neutral") return "No Trade"
  if (state.hasNewsRisk) return "No Trade"
  return "Trade"
}

function getBriefingBiasColor(bias: string): string {
  if (bias === "Haussier") return "#27e6a3"
  if (bias === "Baissier") return "#ff4d6d"
  return "#6b7280"
}

function briefingBiasToLocal(bias: string): Bias {
  if (bias === "Haussier") return "Bullish"
  if (bias === "Baissier") return "Bearish"
  return "Neutral"
}

export default function PlannerPage() {
  const [mounted, setMounted] = useState(false)
  const [now, setNow] = useState(new Date())
  const [state, setState] = useState<PlannerState>(() => defaultState(""))
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [newsData, setNewsData] = useState<NewsData | null>(null)
  const [newsLoading, setNewsLoading] = useState(false)
  const newsAutoApplied = useRef(false)
  const [importedBias, setImportedBias] = useState<ImportedBias | null>(null)
  const [biasLoading, setBiasLoading] = useState(false)
  const [biasError, setBiasError] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
    const today = new Date().toISOString().split("T")[0]
    setState(loadState(today))
  }, [])

  useEffect(() => {
    tickRef.current = setInterval(() => setNow(new Date()), 1000)
    return () => { if (tickRef.current) clearInterval(tickRef.current) }
  }, [])

  useEffect(() => {
    if (!mounted || !state.date) return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state, mounted])

  // Auto-fetch today's high-impact economic events
  useEffect(() => {
    if (!mounted) return
    setNewsLoading(true)
    fetch("/api/planner/news")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: NewsData | null) => {
        if (!data) return
        setNewsData(data)
        // Auto-enable risk flag once if events are detected
        if (data.events.length > 0 && !newsAutoApplied.current) {
          newsAutoApplied.current = true
          setState((prev) => (prev.hasNewsRisk ? prev : { ...prev, hasNewsRisk: true }))
        }
      })
      .catch(() => null)
      .finally(() => setNewsLoading(false))
  }, [mounted])

  const utcMins = getUtcMinutes(now)
  const marketOpen = isMarketOpen(now)
  const sessionStatus = getSessionStatus(utcMins)
  const sessionColor = marketOpen ? SESSION_COLOR[sessionStatus] : "#6b7280"

  const londonMs = msUntilUtcMinute(LONDON_OPEN, now)
  const nyMs = msUntilUtcMinute(NY_OPEN, now)
  const openMs = msUntilMarketOpen(now)

  const suggested = suggestDecision(state, marketOpen)
  const decision = state.decision === "Pending" ? suggested : state.decision

  const update = <K extends keyof PlannerState>(key: K, value: PlannerState[K]) =>
    setState((prev) => ({ ...prev, [key]: value }))

  async function handleImportBias() {
    setBiasLoading(true)
    setBiasError(null)
    try {
      const res = await fetch("/api/daily-report")
      if (!res.ok) throw new Error("Réponse invalide")
      const data = await res.json()
      setImportedBias({
        eurusd: data.eurusd?.bias ?? null,
        gbpusd: data.gbpusd?.bias ?? null,
      })
    } catch {
      setBiasError("Impossible de récupérer le biais du briefing.")
    } finally {
      setBiasLoading(false)
    }
  }

  const BiasButton = ({ value, label }: { value: Bias; label: string }) => (
    <button
      onClick={() => update("htfBias", value)}
      className={`flex-1 rounded-lg border py-2 text-sm font-semibold transition-all ${
        state.htfBias === value
          ? value === "Bullish"
            ? "border-[#27e6a3] bg-[#27e6a3]/15 text-[#27e6a3]"
            : value === "Bearish"
            ? "border-[#ff4d6d] bg-[#ff4d6d]/15 text-[#ff4d6d]"
            : "border-muted bg-secondary/50 text-muted-foreground"
          : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Session Planner"
        subtitle="Planification pré-session"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-4">
            {/* Clock + Session Status */}
            <Card className="card-elevated border-border/80">
              <CardContent className="pt-5 pb-4">
                <div className="flex flex-col items-center gap-3">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <span className="text-xs">Heure UTC</span>
                  </div>
                  <p className="font-mono text-5xl font-bold tracking-tight text-foreground tabular-nums">
                    {pad(now.getUTCHours())}:{pad(now.getUTCMinutes())}
                    <span className="text-3xl text-muted-foreground">:{pad(now.getUTCSeconds())}</span>
                  </p>
                  <Badge
                    style={{
                      borderColor: `${sessionColor}50`,
                      backgroundColor: `${sessionColor}15`,
                      color: sessionColor,
                    }}
                    className="text-sm px-3 py-0.5"
                  >
                    {marketOpen ? SESSION_LABEL[sessionStatus] : "Marché fermé"}
                  </Badge>
                </div>
              </CardContent>
            </Card>

            {/* Weekend banner */}
            {!marketOpen && (
              <div className="flex items-center gap-3 rounded-lg border border-[#6b7280]/30 bg-[#6b7280]/10 px-4 py-3">
                <Moon className="h-5 w-5 shrink-0 text-[#9ca3af]" />
                <div>
                  <p className="text-sm font-semibold text-[#9ca3af]">WEEKEND — MARCHÉ FERMÉ</p>
                  <p className="text-xs text-muted-foreground">
                    Le forex est fermé du vendredi 22:00 UTC au dimanche 22:00 UTC.
                  </p>
                </div>
              </div>
            )}

            {/* Countdown timers */}
            {marketOpen ? (
              <div className="grid grid-cols-2 gap-4">
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 pb-4 text-center">
                    <p className="text-xs text-muted-foreground mb-1">London Open</p>
                    <p className="text-xs text-muted-foreground mb-2">08:00 UTC</p>
                    <p
                      className="font-mono text-2xl font-bold tabular-nums"
                      style={{ color: "#22d3ee" }}
                    >
                      {utcMins >= LONDON_OPEN && utcMins < NY_OPEN
                        ? "En cours"
                        : formatCountdown(londonMs)}
                    </p>
                  </CardContent>
                </Card>

                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 pb-4 text-center">
                    <p className="text-xs text-muted-foreground mb-1">New York Open</p>
                    <p className="text-xs text-muted-foreground mb-2">13:30 UTC</p>
                    <p
                      className="font-mono text-2xl font-bold tabular-nums"
                      style={{ color: "#27e6a3" }}
                    >
                      {utcMins >= NY_OPEN && utcMins < 21 * 60
                        ? "En cours"
                        : formatCountdown(nyMs)}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4 pb-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Prochaine ouverture</p>
                  <p className="text-xs text-muted-foreground mb-2">Dimanche 22:00 UTC</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-[#9ca3af]">
                    {formatCountdown(openMs)}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Bias HTF */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                  <span>Biais HTF</span>
                  <button
                    onClick={handleImportBias}
                    disabled={biasLoading}
                    className="flex items-center gap-1.5 rounded-md border border-border/60 bg-secondary/20 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-all hover:border-border hover:text-foreground disabled:opacity-50"
                  >
                    {biasLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Download className="h-3 w-3" />
                    )}
                    Importer biais depuis le Briefing
                  </button>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <BiasButton value="Bullish" label="↑ Bullish" />
                  <BiasButton value="Neutral" label="— Neutre" />
                  <BiasButton value="Bearish" label="↓ Bearish" />
                </div>

                {/* Error state */}
                {biasError && (
                  <p className="text-xs text-[#ff4d6d]">{biasError}</p>
                )}

                {/* Imported bias info panel */}
                {importedBias && (
                  <div className="rounded-lg border border-border/60 bg-secondary/30 p-3 space-y-2">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-2.5">
                      Biais du Briefing
                    </p>

                    {/* EURUSD row */}
                    {importedBias.eurusd ? (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-foreground">EURUSD</span>
                        <div className="flex items-center gap-2">
                          <span
                            className="rounded px-2 py-0.5 text-xs font-bold"
                            style={{
                              color: getBriefingBiasColor(importedBias.eurusd.finalBias),
                              backgroundColor: `${getBriefingBiasColor(importedBias.eurusd.finalBias)}20`,
                              border: `1px solid ${getBriefingBiasColor(importedBias.eurusd.finalBias)}40`,
                            }}
                          >
                            {importedBias.eurusd.finalBias}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {importedBias.eurusd.confidence}%
                          </span>
                          <button
                            onClick={() => update("htfBias", briefingBiasToLocal(importedBias.eurusd!.finalBias))}
                            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                          >
                            Appliquer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-foreground">EURUSD</span>
                        <span className="text-xs text-muted-foreground">—</span>
                      </div>
                    )}

                    {/* GBPUSD row */}
                    {importedBias.gbpusd ? (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-foreground">GBPUSD</span>
                        <div className="flex items-center gap-2">
                          <span
                            className="rounded px-2 py-0.5 text-xs font-bold"
                            style={{
                              color: getBriefingBiasColor(importedBias.gbpusd.finalBias),
                              backgroundColor: `${getBriefingBiasColor(importedBias.gbpusd.finalBias)}20`,
                              border: `1px solid ${getBriefingBiasColor(importedBias.gbpusd.finalBias)}40`,
                            }}
                          >
                            {importedBias.gbpusd.finalBias}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {importedBias.gbpusd.confidence}%
                          </span>
                          <button
                            onClick={() => update("htfBias", briefingBiasToLocal(importedBias.gbpusd!.finalBias))}
                            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                          >
                            Appliquer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-foreground">GBPUSD</span>
                        <span className="text-xs text-muted-foreground">—</span>
                      </div>
                    )}

                    {!importedBias.eurusd && !importedBias.gbpusd && (
                      <p className="text-xs text-muted-foreground pt-1">
                        Aucun biais disponible dans le briefing.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* News Risk */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    News High Impact
                  </span>
                  {newsLoading ? (
                    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" /> Chargement…
                    </span>
                  ) : newsData?.source === "twelvedata" ? (
                    <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      {newsData.events.length > 0
                        ? `${newsData.events.length} événement${newsData.events.length > 1 ? "s" : ""} détecté${newsData.events.length > 1 ? "s" : ""}`
                        : "Aucun événement"}
                    </span>
                  ) : null}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Auto-detected events list */}
                {newsData && newsData.events.length > 0 && (
                  <div className="space-y-1.5 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3">
                    {newsData.events.map((ev, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <span className="font-mono tabular-nums text-muted-foreground w-10 shrink-0">{ev.time}</span>
                        <span className="font-semibold text-amber-400 w-8 shrink-0">{ev.currency}</span>
                        <span className="flex-1 text-foreground/90">{ev.event}</span>
                        {ev.actual != null && ev.actual !== "" ? (
                          <span className="text-[#27e6a3] font-semibold shrink-0">{ev.actual}</span>
                        ) : ev.forecast != null && ev.forecast !== "" ? (
                          <span className="text-muted-foreground shrink-0">prévu: {ev.forecast}</span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}

                {newsData?.source === "twelvedata" && newsData.events.length === 0 && !newsLoading && (
                  <p className="text-xs text-muted-foreground">
                    Aucun événement à fort impact prévu aujourd&#39;hui.
                  </p>
                )}

                {/* Manual toggle */}
                <div className="flex gap-2">
                  <button
                    onClick={() => update("hasNewsRisk", false)}
                    className={`flex-1 rounded-lg border py-2 text-sm font-semibold transition-all ${
                      !state.hasNewsRisk
                        ? "border-[#27e6a3] bg-[#27e6a3]/15 text-[#27e6a3]"
                        : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                    }`}
                  >
                    Pas de risque
                  </button>
                  <button
                    onClick={() => update("hasNewsRisk", true)}
                    className={`flex-1 rounded-lg border py-2 text-sm font-semibold transition-all ${
                      state.hasNewsRisk
                        ? "border-amber-400 bg-amber-400/15 text-amber-400"
                        : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                    }`}
                  >
                    News à risque
                  </button>
                </div>
                {state.hasNewsRisk && (
                  <Textarea
                    value={state.newsNote}
                    onChange={(e) => update("newsNote", e.target.value)}
                    placeholder="ex: CPI USD 14:30, Résultats FED 20:00..."
                    rows={2}
                    className="bg-secondary/50 border-border/80 resize-none text-sm"
                  />
                )}
              </CardContent>
            </Card>

            {/* Notes */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Notes de session
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={state.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  placeholder="Contexte du marché, niveaux clés à surveiller, plan de trade..."
                  rows={3}
                  className="bg-secondary/50 border-border/80 resize-none text-sm"
                />
              </CardContent>
            </Card>

            {/* Decision */}
            <Card
              className="card-elevated border-2 transition-colors"
              style={{
                borderColor: decision === "Trade" ? "#27e6a3" : decision === "No Trade" ? "#ff4d6d" : "#6b7280",
                backgroundColor:
                  decision === "Trade"
                    ? "rgba(39,230,163,0.05)"
                    : decision === "No Trade"
                    ? "rgba(255,77,109,0.05)"
                    : undefined,
              }}
            >
              <CardContent className="pt-5 pb-5">
                <div className="flex flex-col items-center gap-3">
                  {decision === "Trade" ? (
                    <CheckCircle2 className="h-10 w-10 text-[#27e6a3]" />
                  ) : decision === "No Trade" ? (
                    <XCircle className="h-10 w-10 text-[#ff4d6d]" />
                  ) : (
                    <Minus className="h-10 w-10 text-muted-foreground" />
                  )}
                  <p
                    className="text-3xl font-bold tracking-tight"
                    style={{
                      color:
                        decision === "Trade"
                          ? "#27e6a3"
                          : decision === "No Trade"
                          ? "#ff4d6d"
                          : "#6b7280",
                    }}
                  >
                    {decision === "Trade" ? "TRADE" : decision === "No Trade" ? "NO TRADE" : "EN ATTENTE"}
                  </p>
                  {state.decision === "Pending" && (
                    <p className="text-xs text-muted-foreground">
                      {!marketOpen ? "Décision automatique — marché fermé" : "Décision automatique"}
                    </p>
                  )}
                  <div className="flex gap-2 mt-1">
                    {(["Trade", "No Trade", "Pending"] as Decision[]).map((d) => (
                      <Button
                        key={d}
                        variant="outline"
                        size="sm"
                        onClick={() => update("decision", d)}
                        disabled={!marketOpen && d === "Trade"}
                        className={`text-xs border-border/60 ${
                          state.decision === d
                            ? "border-primary bg-primary/10 text-primary"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {d === "Pending" ? "Auto" : d}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <p className="text-center text-xs text-muted-foreground">
              Plan sauvegardé localement · Réinitialisé chaque jour
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
