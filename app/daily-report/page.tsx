"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  TrendingUp, TrendingDown, Minus, RefreshCw,
  CheckCircle, XCircle, Clock, AlertTriangle,
  Zap, Activity, Download, Globe, Target, Shield,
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
  confidenceLabel?: string
  regimeChange?: { changed?: boolean; from?: string | null; to?: string | null }
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: string
  reasons?: string[]
  explanation?: {
    summary?: string
    drivers?: {
      macro?: string
      dxy?: string
      htf?: string
      newsRisk?: string
    }
  }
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

type MarketRiskData = {
  riskLevel: "Low" | "Medium" | "High"
  vixLevel: "Normal" | "Elevated" | "Extreme"
  signals: string[]
  vixValue?: number
}

type GeopoliticalEvent = {
  region: string
  description: string
  impact: "Critical" | "High" | "Medium" | "Low"
  affectedCurrencies: string[]
  probability: "Imminent" | "High" | "Medium" | "Low"
}

type GeopoliticalData = {
  events: GeopoliticalEvent[]
  overallRisk: "Critical" | "High" | "Medium" | "Low"
  tradingImplications: string
}

type MarketScenario = {
  name: string
  probability: number
  conditions: string[]
  targets: Record<string, { eurusd: number; gbpusd: number }>
  volatility: "Low" | "Medium" | "High"
}

type COTPosition = {
  pair: string
  netPosition: number
  change: number
  signal: "Bullish" | "Bearish" | "Neutral"
  extremity: "Record" | "Elevated" | "Neutral" | "Extreme Short"
  interpretation: string
}

type ReportData = {
  date: string
  dateLabel: string
  generatedAt: string
  dataQuality?: {
    macroMethodology?: string
    dxySymbol?: string
    dxyLastUpdated?: string | null
    dxyCandleCount?: number | null
    eurusdRegimeChanged?: boolean
    gbpusdRegimeChanged?: boolean
  }
  modelHealth?: {
    eurusd?: { quality?: number | null; stability?: number | null }
    gbpusd?: { quality?: number | null; stability?: number | null }
  }
  vigilance: "Maximale" | "Élevée" | "Normale"
  sessions: SessionInfo[]
  activeSessions: string[]
  nextSessionEvent: string
  dxy: { price: number; trend: string; ema50: number; ema200: number }
  macro: { USD: number; EUR: number; GBP: number; eurusdBias: string; gbpusdBias: string }
  marketRisk?: MarketRiskData
  geopolitical?: GeopoliticalData
  scenarios?: MarketScenario[]
  positioning?: COTPosition[]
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
            {data.bias?.regimeChange?.changed && (
              <p className="mt-0.5 text-[10px] font-semibold text-amber-400">
                Changement de régime: {data.bias?.regimeChange?.from ?? "—"} → {data.bias?.regimeChange?.to ?? dir}
              </p>
            )}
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

        {/* Pourquoi ce biais */}
        {data.bias?.reasons && data.bias.reasons.length > 0 && (
          <div className="space-y-1.5 rounded-lg bg-secondary/20 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">Pourquoi ce biais</p>
            {data.bias.reasons.slice(0, 4).map((reason, i) => (
              <div key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                <span className="text-primary">▸</span>
                <span>{reason}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function RiskContextCard({ risk }: { risk?: MarketRiskData }) {
  if (!risk) return null
  const color = risk.riskLevel === "High" ? "text-[#ff4d6d]" : risk.riskLevel === "Medium" ? "text-amber-400" : "text-[#27e6a3]"

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <AlertTriangle className="h-4 w-4 text-primary" />
          Risque Marché
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs">
        <p className="text-muted-foreground">Niveau global: <span className={`font-bold ${color}`}>{risk.riskLevel}</span></p>
        <p className="text-muted-foreground">VIX: <span className="text-foreground font-semibold">{risk.vixValue?.toFixed(2) ?? "—"}</span> ({risk.vixLevel})</p>
        {(risk.signals ?? []).slice(0, 2).map((s, i) => (
          <div key={i} className="flex items-start gap-2 text-muted-foreground">
            <span className="text-primary">▸</span>
            <span>{s}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function GeopoliticalCard({ geopolitical }: { geopolitical?: GeopoliticalData }) {
  if (!geopolitical) return null
  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Globe className="h-4 w-4 text-primary" />
          Géopolitique
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs text-muted-foreground">
        <p>Risque global: <span className="font-semibold text-foreground">{geopolitical.overallRisk}</span></p>
        {(geopolitical.events ?? []).slice(0, 2).map((e, i) => (
          <div key={i} className="rounded-lg bg-secondary/20 p-2">
            <p className="font-semibold text-foreground">{e.region} · {e.probability}</p>
            <p>{e.description}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function ScenarioCard({ scenarios }: { scenarios?: MarketScenario[] }) {
  if (!scenarios || scenarios.length === 0) return null
  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Target className="h-4 w-4 text-primary" />
          Scénarios
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs text-muted-foreground">
        {scenarios.slice(0, 2).map((s, i) => (
          <div key={i} className="rounded-lg bg-secondary/20 p-2">
            <p className="font-semibold text-foreground">{s.name} ({s.probability}%)</p>
            <p className="mt-1">EUR/USD cible: {s.targets?.target?.eurusd?.toFixed(4) ?? "—"} · GBP/USD: {s.targets?.target?.gbpusd?.toFixed(4) ?? "—"}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function COTCard({ positioning }: { positioning?: COTPosition[] }) {
  if (!positioning || positioning.length === 0) return null
  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Shield className="h-4 w-4 text-primary" />
          Positionnement COT
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-xs text-muted-foreground">
        {positioning.slice(0, 2).map((p, i) => (
          <div key={i} className="rounded-lg bg-secondary/20 p-2">
            <p className="font-semibold text-foreground">{p.pair} · {p.signal}</p>
            <p>Position: {p.netPosition > 0 ? `+${p.netPosition}` : p.netPosition}K · Δ {p.change > 0 ? `+${p.change}` : p.change}K</p>
          </div>
        ))}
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
  const [exporting, setExporting] = useState(false)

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

  const exportPDF = async () => {
    if (!data) return
    setExporting(true)
    try {
      const { default: jsPDF } = await import("jspdf")
      const { default: autoTable } = await import("jspdf-autotable")

      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
      const pageW = doc.internal.pageSize.getWidth()
      const pageH = doc.internal.pageSize.getHeight()
      const margin = 14

      const palette = {
        ink: [17, 24, 39] as [number, number, number],
        muted: [100, 116, 139] as [number, number, number],
        accent: [14, 165, 233] as [number, number, number],
        deep: [15, 23, 42] as [number, number, number],
        line: [203, 213, 225] as [number, number, number],
      }

      const biasFr = (v?: string) => {
        if (v === "Bullish") return "HAUSSIER"
        if (v === "Bearish") return "BAISSIER"
        return "NEUTRE"
      }

      const biasArrow = (v?: string) => {
        if (v === "Bullish") return "▲"
        if (v === "Bearish") return "▼"
        return "►"
      }

      const sectionHeader = (index: string, title: string, y: number) => {
        doc.setDrawColor(...palette.line)
        doc.setLineWidth(0.3)
        doc.line(margin, y + 2, pageW - margin, y + 2)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.setTextColor(...palette.muted)
        doc.text(`${index}  —  ${title.toUpperCase()}`, margin, y)
      }

      const paragraph = (text: string, x: number, y: number, width: number, maxLines = 10) => {
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.setTextColor(...palette.ink)
        const lines = (doc.splitTextToSize(text, width) as string[]).slice(0, maxLines)
        doc.text(lines, x, y)
        return y + lines.length * 4.8
      }

      const bulletList = (items: string[], x: number, y: number, width: number, maxItems = 6) => {
        let cursor = y
        items.slice(0, maxItems).forEach((item) => {
          const lines = doc.splitTextToSize(item, width - 5) as string[]
          doc.setFont("helvetica", "normal")
          doc.setFontSize(10)
          doc.setTextColor(...palette.ink)
          doc.text("▸", x, cursor)
          doc.text(lines, x + 5, cursor)
          cursor += lines.length * 4.7 + 1.5
        })
        return cursor
      }

      const addFooter = (label = "TRADE TOOLBOX — BRIEFING JOURNALIER") => {
        const pageCount = doc.getNumberOfPages()
        for (let i = 1; i <= pageCount; i++) {
          doc.setPage(i)
          doc.setDrawColor(...palette.line)
          doc.setLineWidth(0.2)
          doc.line(margin, pageH - 12, pageW - margin, pageH - 12)
          doc.setFont("helvetica", "normal")
          doc.setFontSize(8)
          doc.setTextColor(...palette.muted)
          doc.text(label, margin, pageH - 8)
          doc.text(`${i}`, pageW - margin, pageH - 8, { align: "right" })
        }
      }

      const eurConf = Math.round((data.eurusd.bias?.confidence ?? 0) * 100)
      const gbpConf = Math.round((data.gbpusd.bias?.confidence ?? 0) * 100)

      // Page 1: cover
      doc.setFillColor(...palette.deep)
      doc.rect(0, 0, pageW, 38, "F")
      doc.setFillColor(241, 245, 249)
      doc.rect(0, 38, pageW, pageH - 38, "F")
      doc.setDrawColor(...palette.accent)
      doc.setLineWidth(1.3)
      doc.line(margin, 47, pageW - margin, 47)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(17)
      doc.setTextColor(255, 255, 255)
      doc.text("T R A D E   T O O L B O X", margin, 22)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(28)
      doc.setTextColor(...palette.ink)
      doc.text("BRIEFING JOURNALIER", margin, 78)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(14)
      doc.setTextColor(...palette.muted)
      doc.text(data.dateLabel.toUpperCase(), margin, 90)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(11)
      doc.setTextColor(...palette.ink)
      doc.text("ANALYSE FONDAMENTALE INTRADAY", margin, 104)
      doc.text("EUR/USD  ·  GBP/USD  ·  DOLLAR INDEX", margin, 112)

      doc.setFillColor(255, 255, 255)
      doc.setDrawColor(...palette.line)
      doc.roundedRect(margin, 128, pageW - margin * 2, 56, 2, 2, "FD")

      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("SYNTHÈSE API", margin + 4, 136)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(13)
      doc.setTextColor(...palette.ink)
      doc.text(`VIGILANCE: ${data.vigilance.toUpperCase()}`, margin + 4, 146)
      doc.text(`EUR/USD: ${biasFr(data.eurusd.bias?.finalBias)} ${biasArrow(data.eurusd.bias?.finalBias)} (${eurConf}%)`, margin + 4, 154)
      doc.text(`GBP/USD: ${biasFr(data.gbpusd.bias?.finalBias)} ${biasArrow(data.gbpusd.bias?.finalBias)} (${gbpConf}%)`, margin + 4, 162)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(9)
      doc.setTextColor(...palette.muted)
      doc.text(`DXY ${data.dxy?.trend ?? "—"} ${data.dxy?.price?.toFixed(2) ?? "—"} · Events HIGH aujourd'hui: ${data.todayHighCount}`, margin + 4, 172)

      // Page 2: table des matières
      doc.addPage()
      sectionHeader("00", "Table des matières", 24)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(12)
      doc.setTextColor(...palette.ink)
      const toc = [
        "01 Résumé Exécutif",
        "02 Sessions & Vigilance",
        "03 Risque Marché",
        "04 Événements Géopolitiques",
        "05 Scénarios de Marché",
        "06 Positionnement COT",
        "07 Analyse EUR/USD",
        "08 Analyse GBP/USD",
        "09 Calendrier du Jour",
        "10 Tableau Macro Intraday",
      ]
      let tocY = 42
      toc.forEach((line) => {
        doc.text(line, margin, tocY)
        tocY += 13
      })

      // Page 3: résumé
      doc.addPage()
      sectionHeader("01", "Résumé Exécutif", 24)
      const execBullets = [
        `DXY ${data.dxy?.trend ?? "Neutral"} à ${data.dxy?.price?.toFixed(2) ?? "—"} (EMA50 ${data.dxy?.ema50?.toFixed(2) ?? "—"} / EMA200 ${data.dxy?.ema200?.toFixed(2) ?? "—"}).`,
        `EUR/USD ${biasFr(data.eurusd.bias?.finalBias)} ${biasArrow(data.eurusd.bias?.finalBias)} · Confiance API ${eurConf}% · News risk ${data.eurusd.bias?.newsRisk ?? "—"}.`,
        `GBP/USD ${biasFr(data.gbpusd.bias?.finalBias)} ${biasArrow(data.gbpusd.bias?.finalBias)} · Confiance API ${gbpConf}% · News risk ${data.gbpusd.bias?.newsRisk ?? "—"}.`,
        `Vigilance du jour: ${data.vigilance} · ${data.todayHighCount} événements high impact à venir aujourd'hui.`,
        `Qualité: macro ${data.dataQuality?.macroMethodology ?? "—"} · DXY ${data.dataQuality?.dxySymbol ?? "DX-Y.NYB"} (${data.dataQuality?.dxyCandleCount ?? "—"} candles).`,
      ]
      let cursor = bulletList(execBullets, margin, 40, pageW - margin * 2, 6)
      cursor += 6
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Insights API prioritaires", margin, cursor)
      cursor += 7
      const topInsights = [
        ...(data.eurusd.insights ?? []).slice(0, 2),
        ...(data.gbpusd.insights ?? []).slice(0, 2),
      ]
      bulletList(topInsights.length > 0 ? topInsights : ["Aucun insight disponible via API."], margin, cursor, pageW - margin * 2, 4)

      // Page 4: sessions + DXY + macro
      doc.addPage()
      sectionHeader("02", "Sessions & Vigilance", 24)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      doc.text(`Next session event: ${data.nextSessionEvent}`, margin, 36)

      autoTable(doc, {
        startY: 42,
        head: [["Session", "Status", "Open UTC", "Close UTC", "Open in (min)", "Close in (min)"]],
        body: (data.sessions ?? []).map((s) => [
          s.name,
          s.status,
          s.opensAt,
          s.closesAt,
          s.minutesUntilOpen ?? "—",
          s.minutesUntilClose ?? "—",
        ]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })

      let sY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Contexte marché (API)", margin, sY)
      sY += 7
      paragraph(
        `DXY ${data.dxy?.trend ?? "—"} (${data.dxy?.price?.toFixed(2) ?? "—"}) · USD ${data.macro?.USD ?? "—"} · EUR ${data.macro?.EUR ?? "—"} · GBP ${data.macro?.GBP ?? "—"}.`,
        margin,
        sY,
        pageW - margin * 2,
        10,
      )

      // Page 5: risque marche
      doc.addPage()
      sectionHeader("03", "Risque Marché", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(12)
      doc.setTextColor(...palette.ink)
      doc.text(`Niveau global: ${data.marketRisk?.riskLevel ?? "—"}`, margin, 40)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`VIX: ${data.marketRisk?.vixValue?.toFixed(2) ?? "—"} (${data.marketRisk?.vixLevel ?? "—"})`, margin, 48)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Signaux prioritaires", margin, 62)
      bulletList(data.marketRisk?.signals ?? ["Aucun signal de risque disponible."], margin, 70, pageW - margin * 2, 6)

      // Page 6: geopolitique
      doc.addPage()
      sectionHeader("04", "Événements Géopolitiques", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.ink)
      doc.text(`Risque géopolitique: ${data.geopolitical?.overallRisk ?? "—"}`, margin, 40)
      let geoY = 52
      ;(data.geopolitical?.events ?? []).slice(0, 4).forEach((evt) => {
        doc.setFont("helvetica", "bold")
        doc.setFontSize(10)
        doc.setTextColor(...palette.accent)
        doc.text(`${evt.region} — ${evt.probability}`, margin, geoY)
        geoY += 6
        geoY = paragraph(evt.description, margin + 2, geoY, pageW - margin * 2 - 2, 6)
        geoY += 2
      })

      // Page 7: scenarios
      doc.addPage()
      sectionHeader("05", "Scénarios de Marché", 24)
      let scenY = 40
      ;(data.scenarios ?? []).slice(0, 3).forEach((scenario) => {
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.setTextColor(...palette.ink)
        doc.text(`${scenario.name} (${scenario.probability}%)`, margin, scenY)
        scenY += 6
        doc.setFont("helvetica", "normal")
        doc.setFontSize(9)
        doc.setTextColor(...palette.muted)
        doc.text(
          `Targets: EUR/USD ${scenario.targets?.target?.eurusd?.toFixed(4) ?? "—"} · GBP/USD ${scenario.targets?.target?.gbpusd?.toFixed(4) ?? "—"} · Vol: ${scenario.volatility}`,
          margin + 2,
          scenY,
        )
        scenY += 6
        scenY = bulletList(scenario.conditions ?? [], margin + 2, scenY, pageW - margin * 2 - 2, 2)
        scenY += 3
      })

      // Page 8: COT
      doc.addPage()
      sectionHeader("06", "Positionnement COT", 24)
      autoTable(doc, {
        startY: 38,
        head: [["Pair", "Signal", "Net", "Changement", "Extremite"]],
        body: (data.positioning ?? []).map((p) => [
          p.pair,
          p.signal,
          `${p.netPosition > 0 ? "+" : ""}${p.netPosition}K`,
          `${p.change > 0 ? "+" : ""}${p.change}K`,
          p.extremity,
        ]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })

      // Page 9: EURUSD
      doc.addPage()
      sectionHeader("07", "Analyse EUR/USD", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(15)
      doc.setTextColor(...palette.ink)
      doc.text(`BIAIS EUR/USD: ${biasFr(data.eurusd.bias?.finalBias)} ${biasArrow(data.eurusd.bias?.finalBias)}`, margin, 40)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`Confiance API: ${eurConf}% · News risk: ${data.eurusd.bias?.newsRisk ?? "—"}`, margin, 48)
      doc.text(`HTF API: W1 ${data.eurusd.htf?.weekly ?? "—"} · D1 ${data.eurusd.htf?.daily ?? "—"} · H4 ${data.eurusd.htf?.h4 ?? "—"}`, margin, 55)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Checklist EUR/USD", margin, 68)
      autoTable(doc, {
        startY: 72,
        head: [["Critère", "Statut"]],
        body: (data.eurusd.checklist ?? []).map((c) => [c.label, c.ok ? "OK" : "KO"]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })
      const eurY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Insights EUR/USD (API)", margin, eurY)
      const eurInsightsEnd = bulletList(data.eurusd.insights ?? [], margin, eurY + 7, pageW - margin * 2, 4)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("Pourquoi ce biais", margin, eurInsightsEnd + 6)
      bulletList(data.eurusd.bias?.reasons ?? [], margin, eurInsightsEnd + 12, pageW - margin * 2, 3)

      // Page 10: GBPUSD
      doc.addPage()
      sectionHeader("08", "Analyse GBP/USD", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(15)
      doc.setTextColor(...palette.ink)
      doc.text(`BIAIS GBP/USD: ${biasFr(data.gbpusd.bias?.finalBias)} ${biasArrow(data.gbpusd.bias?.finalBias)}`, margin, 40)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`Confiance API: ${gbpConf}% · News risk: ${data.gbpusd.bias?.newsRisk ?? "—"}`, margin, 48)
      doc.text(`HTF API: W1 ${data.gbpusd.htf?.weekly ?? "—"} · D1 ${data.gbpusd.htf?.daily ?? "—"} · H4 ${data.gbpusd.htf?.h4 ?? "—"}`, margin, 55)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Checklist GBP/USD", margin, 68)
      autoTable(doc, {
        startY: 72,
        head: [["Critère", "Statut"]],
        body: (data.gbpusd.checklist ?? []).map((c) => [c.label, c.ok ? "OK" : "KO"]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })
      const gbpY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.muted)
      doc.text("Insights GBP/USD (API)", margin, gbpY)
      const gbpInsightsEnd = bulletList(data.gbpusd.insights ?? [], margin, gbpY + 7, pageW - margin * 2, 4)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("Pourquoi ce biais", margin, gbpInsightsEnd + 6)
      bulletList(data.gbpusd.bias?.reasons ?? [], margin, gbpInsightsEnd + 12, pageW - margin * 2, 3)

      // Page 11: calendrier du jour
      doc.addPage()
      sectionHeader("09", "Calendrier du Jour", 24)
      autoTable(doc, {
        startY: 34,
        head: [["Heure", "Devise", "Événement", "Impact", "Préc.", "Prévu", "Réel"]],
        body: (data.todayEvents ?? []).map((e) => [
          e.time,
          e.currency,
          e.event,
          e.impact,
          e.previous ?? "—",
          e.forecast ?? "—",
          e.actual ?? "—",
        ]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })

      // Page 12: tableau macro intraday
      doc.addPage()
      sectionHeader("10", "Tableau Macro Intraday", 24)
      autoTable(doc, {
        startY: 34,
        head: [["Bloc", "Valeur API"]],
        body: [
          ["DXY Price", data.dxy?.price?.toFixed(2) ?? "—"],
          ["DXY Trend", data.dxy?.trend ?? "—"],
          ["DXY EMA50", data.dxy?.ema50?.toFixed(2) ?? "—"],
          ["DXY EMA200", data.dxy?.ema200?.toFixed(2) ?? "—"],
          ["Macro USD", `${data.macro?.USD ?? "—"}`],
          ["Macro EUR", `${data.macro?.EUR ?? "—"}`],
          ["Macro GBP", `${data.macro?.GBP ?? "—"}`],
          ["Macro Bias EURUSD", data.macro?.eurusdBias ?? "—"],
          ["Macro Bias GBPUSD", data.macro?.gbpusdBias ?? "—"],
          ["Generated At", new Date(data.generatedAt).toLocaleString("fr-FR")],
        ],
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8.5, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 8.5 },
      })

      addFooter()
      doc.save(`briefing-journalier-${data.date}.pdf`)
    } finally {
      setExporting(false)
    }
  }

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
                  <span className="text-xs text-muted-foreground/50">·</span>
                  <span className="text-xs text-muted-foreground">
                    {data.dataQuality?.dxySymbol ?? "DX-Y.NYB"} · {data.dataQuality?.dxyCandleCount ?? "—"} candles
                  </span>
                  <span className="text-xs text-muted-foreground/50">·</span>
                  <span className="text-xs text-muted-foreground">
                    MH EU {data.modelHealth?.eurusd?.quality ?? "—"}/{data.modelHealth?.eurusd?.stability ?? "—"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportPDF}
                  disabled={exporting}
                  className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-2.5 py-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-all disabled:opacity-50"
                >
                  <Download className="h-3 w-3" />
                  {exporting ? "Export…" : "PDF"}
                </button>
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

            {/* ── Résumé exécutif (style rapport) ── */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">Résumé exécutif</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <div className="flex items-start gap-2">
                  <span className="text-primary">▸</span>
                  <p>
                    Vigilance {data.vigilance} · {data.todayHighCount} événements high impact à venir aujourd&apos;hui.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-primary">▸</span>
                  <p>
                    DXY {data.dxy?.trend ?? "Neutral"} à {data.dxy?.price?.toFixed(2) ?? "—"} · EMA50 {data.dxy?.ema50?.toFixed(2) ?? "—"} · EMA200 {data.dxy?.ema200?.toFixed(2) ?? "—"}.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-primary">▸</span>
                  <p>
                    EUR/USD {data.eurusd.bias?.finalBias ?? "Neutral"} ({Math.round((data.eurusd.bias?.confidence ?? 0) * 100)}%) · {data.eurusd.insights?.[0] ?? "Pas d&apos;insight"}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-primary">▸</span>
                  <p>
                    GBP/USD {data.gbpusd.bias?.finalBias ?? "Neutral"} ({Math.round((data.gbpusd.bias?.confidence ?? 0) * 100)}%) · {data.gbpusd.insights?.[0] ?? "Pas d&apos;insight"}
                  </p>
                </div>
              </CardContent>
            </Card>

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

            {/* ── Contexte enrichi (comme hebdo, version compacte) ── */}
            <div className="grid gap-3 lg:grid-cols-2">
              <RiskContextCard risk={data.marketRisk} />
              <GeopoliticalCard geopolitical={data.geopolitical} />
              <ScenarioCard scenarios={data.scenarios} />
              <COTCard positioning={data.positioning} />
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
