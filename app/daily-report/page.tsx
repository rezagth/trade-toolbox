"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  TrendingUp, TrendingDown, Minus, RefreshCw,
  CheckCircle, XCircle, Clock, AlertTriangle,
  Zap, Activity,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type SessionInfo = {
  name: string
  status: "inactive" | "active" | "killzone"
  opensAt: string
  closesAt: string
  minutesUntilOpen: number | null
  minutesUntilClose: number | null
}

type BiasData = {
  finalBias: string
  confidence: number
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: string
}

type CalEvent = {
  date: string
  time: string
  event: string
  currency: string
  flag: string
  impact: string
  isFuture: boolean
  forecast: string | null
  previous: string | null
  actual: string | null
  surpriseDir: string | null
}

type CheckItem = { label: string; ok: boolean }

type PairData = {
  bias: BiasData
  htf: { weekly: string; daily: string; h4: string }
  insights: string[]
  checklist: CheckItem[]
}

type ReportData = {
  date: string
  dateLabel: string
  generatedAt: string
  vigilance: "Maximale" | "Élevée" | "Normale"
  sessions: SessionInfo[]
  activeSessions: string[]
  nextSessionEvent: string
  dxy: { price: number; trend: string; ema50: number; ema200: number }
  macro: { USD: number; EUR: number; GBP: number; eurusdBias: string; gbpusdBias: string }
  eurusd: PairData
  gbpusd: PairData
  todayEvents: CalEvent[]
  todayHighCount: number
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function biasColor(b: string) {
  if (b === "Bullish") return "#27e6a3"
  if (b === "Bearish") return "#ff4d6d"
  return "#9ca3af"
}

function biasIcon(b: string, cls = "h-4 w-4") {
  if (b === "Bullish") return <TrendingUp className={`${cls} text-[#27e6a3]`} />
  if (b === "Bearish") return <TrendingDown className={`${cls} text-[#ff4d6d]`} />
  return <Minus className={`${cls} text-muted-foreground`} />
}

const VIGIL_STYLE: Record<string, { border: string; bg: string; text: string; dot: string }> = {
  Maximale: { border: "border-[#ff4d6d]/40", bg: "bg-[#ff4d6d]/08", text: "text-[#ff4d6d]", dot: "bg-[#ff4d6d]" },
  Élevée:   { border: "border-amber-400/40", bg: "bg-amber-400/08", text: "text-amber-400",  dot: "bg-amber-400"  },
  Normale:  { border: "border-[#27e6a3]/40", bg: "bg-[#27e6a3]/08", text: "text-[#27e6a3]", dot: "bg-[#27e6a3]" },
}

const IMPACT_COLOR: Record<string, string> = {
  high:   "bg-[#ff4d6d]/15 text-[#ff4d6d]",
  medium: "bg-amber-400/15 text-amber-400",
  low:    "bg-border/30 text-muted-foreground",
}

// ─── Live UTC clock ───────────────────────────────────────────────────────────

function UtcClock() {
  const [time, setTime] = useState("")
  useEffect(() => {
    const tick = () => setTime(new Date().toUTCString().slice(17, 25))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="font-mono text-xs text-muted-foreground">{time} UTC</span>
}

// ─── Session bar ──────────────────────────────────────────────────────────────

function SessionBar({ sessions }: { sessions: SessionInfo[] }) {
  const main = sessions.filter((s) => ["London", "New York", "Asian Killzone"].includes(s.name))

  return (
    <div className="flex flex-wrap gap-2">
      {main.map((s) => (
        <div
          key={s.name}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
            s.status === "active"   ? "border-[#27e6a3]/40 bg-[#27e6a3]/10 text-[#27e6a3]" :
            s.status === "killzone" ? "border-amber-400/40 bg-amber-400/10 text-amber-400 animate-pulse" :
                                     "border-border/40 bg-secondary/20 text-muted-foreground"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${
            s.status === "active" ? "bg-[#27e6a3]" : s.status === "killzone" ? "bg-amber-400" : "bg-border"
          }`} />
          {s.name}
          {s.status !== "inactive" && s.minutesUntilClose !== null && (
            <span className="opacity-70">· ferme {s.minutesUntilClose}m</span>
          )}
          {s.status === "inactive" && s.minutesUntilOpen !== null && s.minutesUntilOpen < 120 && (
            <span className="opacity-70">· dans {s.minutesUntilOpen}m</span>
          )}
        </div>
      ))}

      {/* Killzones actives */}
      {sessions
        .filter((s) => s.status === "killzone" && !main.find((m) => m.name === s.name))
        .map((s) => (
          <div key={s.name} className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-400 animate-pulse">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            {s.name}
          </div>
        ))}
    </div>
  )
}

// ─── HTF compact ─────────────────────────────────────────────────────────────

function HTFRow({ htf }: { htf: { weekly: string; daily: string; h4: string } }) {
  const frames = [
    { label: "W1", bias: htf.weekly },
    { label: "D1", bias: htf.daily },
    { label: "H4", bias: htf.h4 },
  ]
  return (
    <div className="flex gap-2">
      {frames.map(({ label, bias }) => (
        <div
          key={label}
          className="flex flex-1 flex-col items-center gap-0.5 rounded-lg bg-secondary/20 px-2 py-2"
        >
          <span className="text-[10px] font-mono text-muted-foreground">{label}</span>
          <span className="text-[10px] font-bold" style={{ color: biasColor(bias ?? "Neutral") }}>
            {bias === "Bullish" ? "▲" : bias === "Bearish" ? "▼" : "—"}
          </span>
        </div>
      ))}
    </div>
  )
}

// ─── Trade checklist ──────────────────────────────────────────────────────────

function TradeChecklist({ items, pair }: { items: CheckItem[]; pair: string }) {
  const score = items.filter((i) => i.ok).length
  const total = items.length
  const canTrade = score >= 4
  const borderColor = canTrade ? "border-[#27e6a3]/40" : score >= 3 ? "border-amber-400/40" : "border-[#ff4d6d]/40"
  const bgColor    = canTrade ? "bg-[#27e6a3]/08"      : score >= 3 ? "bg-amber-400/08"      : "bg-[#ff4d6d]/08"
  const textColor  = canTrade ? "text-[#27e6a3]"        : score >= 3 ? "text-amber-400"        : "text-[#ff4d6d]"

  return (
    <div className={`rounded-xl border ${borderColor} ${bgColor} p-3 space-y-2`}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase text-muted-foreground/70 tracking-wide">Checklist {pair}</span>
        <span className={`text-sm font-bold ${textColor}`}>
          {canTrade ? "✓ TRADE OK" : score >= 3 ? "⚡ CONDITIONNEL" : "✗ ATTENDRE"}
        </span>
      </div>
      <div className="space-y-1">
        {items.map((item, i) => (
          <div key={i} className="flex items-center gap-2 text-[11px]">
            {item.ok
              ? <CheckCircle className="h-3 w-3 shrink-0 text-[#27e6a3]" />
              : <XCircle className="h-3 w-3 shrink-0 text-[#ff4d6d]" />
            }
            <span className={item.ok ? "text-foreground" : "text-muted-foreground"}>{item.label}</span>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <span className="text-[10px] text-muted-foreground">{score}/{total} critères validés</span>
      </div>
    </div>
  )
}

// ─── Pair card ────────────────────────────────────────────────────────────────

function PairCard({ pair, data }: { pair: string; data: PairData }) {
  const dir = data.bias?.finalBias ?? "Neutral"
  const conf = Math.round((data.bias?.confidence ?? 0) * 100)
  const color = biasColor(dir)

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {biasIcon(dir, "h-5 w-5")}
            <span className="font-mono text-base font-bold text-foreground">{pair}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-normal text-muted-foreground">News risk :</span>
            <span className={`text-xs font-semibold ${
              data.bias?.newsRisk === "High" ? "text-[#ff4d6d]" :
              data.bias?.newsRisk === "Medium" ? "text-amber-400" : "text-[#27e6a3]"
            }`}>{data.bias?.newsRisk ?? "—"}</span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Biais principal */}
        <div className="flex items-center justify-between rounded-xl bg-secondary/20 px-4 py-3">
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Biais du jour</p>
            <p className="text-2xl font-black" style={{ color }}>{dir}</p>
            <div className="mt-0.5 flex gap-3 text-[11px] text-muted-foreground">
              <span>Macro: <span style={{ color: biasColor(data.bias?.macroBias) }}>{data.bias?.macroBias?.slice(0, 4)}</span></span>
              <span>DXY: <span style={{ color: biasColor(data.bias?.dxyBias) }}>{data.bias?.dxyBias?.slice(0, 4)}</span></span>
              <span>HTF: <span style={{ color: biasColor(data.bias?.htfBias) }}>{data.bias?.htfBias?.slice(0, 4)}</span></span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="relative h-14 w-14">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#1f2430" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3"
                  strokeDasharray={`${conf} 100`} strokeLinecap="round" />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums" style={{ color }}>
                {conf}%
              </span>
            </div>
          </div>
        </div>

        {/* HTF */}
        <HTFRow htf={data.htf} />

        {/* Checklist */}
        <TradeChecklist items={data.checklist} pair={pair} />

        {/* Insights */}
        <div className="space-y-1.5">
          {data.insights.map((ins, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
              <Zap className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
              <span>{ins}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Event du jour ────────────────────────────────────────────────────────────

function EventRow({ e }: { e: CalEvent }) {
  const ic = IMPACT_COLOR[e.impact] ?? IMPACT_COLOR.low
  const isPast = !e.isFuture
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs ${
      isPast ? "bg-secondary/10 opacity-60" : e.impact === "high" ? "bg-[#ff4d6d]/05 border border-[#ff4d6d]/20" : "bg-secondary/20"
    }`}>
      <span className="w-10 font-mono text-muted-foreground">{e.time}</span>
      <span>{e.flag}</span>
      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${ic}`}>{e.impact.toUpperCase().slice(0,1)}</span>
      <span className={`flex-1 ${isPast ? "text-muted-foreground" : "font-medium text-foreground"}`}>{e.event}</span>
      <div className="flex gap-3 text-right text-[11px]">
        {e.previous  && <span className="text-muted-foreground">Préc: {e.previous}</span>}
        {e.forecast  && <span className="text-[#22d3ee]">Prévu: {e.forecast}</span>}
        {e.actual && (
          <span className={`font-semibold ${e.surpriseDir === "positive" ? "text-[#27e6a3]" : e.surpriseDir === "negative" ? "text-[#ff4d6d]" : "text-foreground"}`}>
            Réel: {e.actual}{e.surpriseDir === "positive" ? " ↑" : e.surpriseDir === "negative" ? " ↓" : ""}
          </span>
        )}
        {e.isFuture && !e.actual && <span className="text-muted-foreground/50 italic">à venir</span>}
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DailyReportPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<ReportData | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    fetch("/api/daily-report")
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => setMounted(true), [])
  useEffect(() => { if (mounted) load() }, [mounted, load])

  // Auto-refresh toutes les 5 min
  useEffect(() => {
    if (!mounted) return
    const id = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [mounted, load])

  const vigilStyle = data ? VIGIL_STYLE[data.vigilance] : VIGIL_STYLE.Normale

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Briefing Journalier"
        subtitle="Analyse du jour · Sessions · Biais · Checklist"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3">
            <Activity className="h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">Impossible de générer le briefing</p>
          </div>
        ) : (
          <div className="space-y-5 max-w-5xl mx-auto">

            {/* ── Header briefing ── */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold capitalize text-foreground">{data.dateLabel}</h1>
                <div className="mt-0.5 flex items-center gap-3">
                  <UtcClock />
                  <span className="text-xs text-muted-foreground/50">·</span>
                  <span className="text-xs text-muted-foreground">{data.nextSessionEvent}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* Vigilance badge */}
                <div className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${vigilStyle.border} ${vigilStyle.bg} ${vigilStyle.text}`}>
                  <span className={`h-2 w-2 rounded-full animate-pulse ${vigilStyle.dot}`} />
                  Vigilance {data.vigilance}
                  {data.todayHighCount > 0 && ` · ${data.todayHighCount} HIGH aujourd'hui`}
                </div>
                <button
                  onClick={load}
                  className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-2.5 py-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-all"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* ── Sessions ── */}
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/60 flex items-center gap-1.5">
                <Clock className="h-3 w-3" /> Sessions actives
              </p>
              <SessionBar sessions={data.sessions} />
            </div>

            {/* ── DXY + macro strip ── */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-3 pb-3">
                  <p className="text-[10px] text-muted-foreground">📊 DXY</p>
                  <p className="text-xl font-bold tabular-nums" style={{ color: biasColor(data.dxy?.trend) }}>
                    {data.dxy?.price?.toFixed(2) ?? "—"}
                  </p>
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    {biasIcon(data.dxy?.trend, "h-2.5 w-2.5")}
                    {data.dxy?.trend}
                  </div>
                </CardContent>
              </Card>
              {[
                { label: "🇺🇸 USD", score: data.macro.USD },
                { label: "🇪🇺 EUR", score: data.macro.EUR },
                { label: "🇬🇧 GBP", score: data.macro.GBP },
              ].map(({ label, score }) => {
                const c = score >= 60 ? "#27e6a3" : score >= 40 ? "#22d3ee" : "#ff4d6d"
                return (
                  <Card key={label} className="card-elevated border-border/80">
                    <CardContent className="pt-3 pb-3">
                      <p className="text-[10px] text-muted-foreground">{label}</p>
                      <p className="text-xl font-bold tabular-nums" style={{ color: c }}>{score ?? "—"}</p>
                      <div className="mt-1 h-1 rounded-full bg-secondary/40">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, score ?? 0)}%`, background: c }} />
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            {/* ── Paires ── */}
            <div className="grid gap-4 lg:grid-cols-2">
              {data.eurusd && <PairCard pair="EURUSD" data={data.eurusd} />}
              {data.gbpusd && <PairCard pair="GBPUSD" data={data.gbpusd} />}
            </div>

            {/* ── Calendrier du jour ── */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className={`h-4 w-4 ${data.todayHighCount > 0 ? "text-[#ff4d6d]" : "text-muted-foreground"}`} />
                    Événements aujourd&apos;hui
                  </div>
                  {data.todayHighCount > 0 && (
                    <span className="rounded-full bg-[#ff4d6d]/15 px-2 py-0.5 text-[10px] font-bold text-[#ff4d6d]">
                      {data.todayHighCount} HIGH à venir
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {data.todayEvents.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground/50 italic">
                    Aucun événement macro aujourd&apos;hui
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {data.todayEvents.map((e, i) => <EventRow key={i} e={e} />)}
                  </div>
                )}
              </CardContent>
            </Card>

          </div>
        )}
      </main>
    </div>
  )
}
