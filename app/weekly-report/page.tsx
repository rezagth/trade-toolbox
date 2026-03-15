"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  TrendingUp, TrendingDown, Minus, RefreshCw,
  AlertTriangle, CheckCircle, ChevronDown, ChevronUp,
  FileText, Zap, Globe, Calendar, Download,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type MacroIndicator = { score: number; interestRate: number; gdp: number; cpi: number; unemployment: number }
type HTFSide = { weekly: string; daily: string; h4: string; final: string }
type BiasData = { finalBias: string; confidence: number; macroBias: string; dxyBias: string; htfBias: string; newsRisk: string }
type CalEvent = { date: string; time: string; event: string; currency: string; flag: string; impact: string; isFuture: boolean; actual: string | null; forecast: string | null; surpriseDir: string | null }
type PairSection = { htf: HTFSide; bias: BiasData; recommendation: string; recommendationDetail: string; insights: string[] }
type ReportData = {
  weekLabel: string
  generatedAt: string
  macro: { USD: MacroIndicator; EUR: MacroIndicator; GBP: MacroIndicator; eurusdBias: string; gbpusdBias: string }
  dxy: { price: number; trend: string; ema50: number; ema200: number; strength: number; eurusdImplication: string; gbpusdImplication: string }
  eurusd: PairSection
  gbpusd: PairSection
  thisWeek: { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; highImpact: number }; surprises: string[] }
  nextWeek: { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; futureHighImpact: number; highImpact: number } }
}

// ─── Helpers  ─────────────────────────────────────────────────────────────────

function biasColor(b: string): string {
  if (b === "Bullish") return "#27e6a3"
  if (b === "Bearish") return "#ff4d6d"
  return "#9ca3af"
}

function biasIcon(b: string, size = "h-4 w-4") {
  if (b === "Bullish") return <TrendingUp className={`${size} text-[#27e6a3]`} />
  if (b === "Bearish") return <TrendingDown className={`${size} text-[#ff4d6d]`} />
  return <Minus className={`${size} text-muted-foreground`} />
}

function recoStyle(reco: string): { border: string; bg: string; text: string } {
  if (reco.includes("LONG")) return { border: "border-[#27e6a3]/40", bg: "bg-[#27e6a3]/08", text: "text-[#27e6a3]" }
  if (reco.includes("SHORT")) return { border: "border-[#ff4d6d]/40", bg: "bg-[#ff4d6d]/08", text: "text-[#ff4d6d]" }
  return { border: "border-border/50", bg: "bg-secondary/20", text: "text-muted-foreground" }
}

const RISK_COLOR: Record<string, string> = {
  High:   "text-[#ff4d6d] bg-[#ff4d6d]/10 border-[#ff4d6d]/30",
  Medium: "text-amber-400 bg-amber-400/10 border-amber-400/30",
  Low:    "text-[#27e6a3] bg-[#27e6a3]/10 border-[#27e6a3]/30",
}

const IMPACT_COLOR: Record<string, string> = {
  high:   "text-[#ff4d6d] bg-[#ff4d6d]/10",
  medium: "text-amber-400 bg-amber-400/10",
  low:    "text-muted-foreground bg-border/20",
}

function ScoreBar({ score, currency }: { score: number; currency: string }) {
  const pct = Math.min(100, Math.max(0, score))
  const color = score >= 60 ? "#27e6a3" : score >= 40 ? "#22d3ee" : "#ff4d6d"
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{currency}</span>
        <span className="text-xs font-bold tabular-nums" style={{ color }}>{score ?? "—"}</span>
      </div>
      <div className="h-1.5 rounded-full bg-secondary/40">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

function HTFBadge({ label, bias }: { label: string; bias: string }) {
  const color = biasColor(bias)
  return (
    <div className="flex items-center justify-between rounded-lg bg-secondary/20 px-3 py-2">
      <span className="text-xs text-muted-foreground font-mono">{label}</span>
      <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color }}>
        {bias === "Bullish" ? <TrendingUp className="h-3 w-3" /> : bias === "Bearish" ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
        {bias}
      </span>
    </div>
  )
}

function ConfidenceRing({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100)
  const color = pct >= 65 ? "#27e6a3" : pct >= 40 ? "#f59e0b" : "#ff4d6d"
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-16 w-16">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#1f2430" strokeWidth="3" />
          <circle
            cx="18" cy="18" r="15.5" fill="none"
            stroke={color} strokeWidth="3"
            strokeDasharray={`${pct} 100`}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums" style={{ color }}>
          {pct}%
        </span>
      </div>
      <span className="text-[10px] text-muted-foreground">Confiance</span>
    </div>
  )
}

function PairCard({ pair, data }: { pair: string; data: PairSection }) {
  const rStyle = recoStyle(data.recommendation)
  const bias = data.bias?.finalBias ?? "Neutral"

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base font-bold text-foreground">
          <div className="flex items-center gap-2">
            {biasIcon(bias, "h-5 w-5")}
            <span className="font-mono">{pair}</span>
          </div>
          <span className="text-xs font-normal text-muted-foreground">{data.bias?.newsRisk} news risk</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Reco + confiance */}
        <div className={`flex items-center justify-between rounded-xl border px-4 py-3 ${rStyle.border} ${rStyle.bg}`}>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Recommandation</p>
            <p className={`text-lg font-bold ${rStyle.text}`}>{data.recommendation}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[220px]">{data.recommendationDetail}</p>
          </div>
          <ConfidenceRing confidence={data.bias?.confidence ?? 0} />
        </div>

        {/* HTF breakdown */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wide">Structure HTF</p>
          <HTFBadge label="Weekly (W1)" bias={data.htf?.weekly ?? "Neutral"} />
          <HTFBadge label="Daily (D1)"  bias={data.htf?.daily ?? "Neutral"} />
          <HTFBadge label="H4"          bias={data.htf?.h4 ?? "Neutral"} />
        </div>

        {/* Insights */}
        <div className="space-y-2">
          <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wide">Analyse</p>
          {data.insights.map((ins, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <Zap className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
              <span>{ins}</span>
            </div>
          ))}
        </div>

        {/* Bias sources */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {[
            { label: "Macro", val: data.bias?.macroBias },
            { label: "DXY",   val: data.bias?.dxyBias },
            { label: "HTF",   val: data.bias?.htfBias },
          ].map(({ label, val }) => (
            <div key={label} className="rounded-lg bg-secondary/20 px-2 py-1.5 text-center">
              <p className="text-[9px] text-muted-foreground uppercase">{label}</p>
              <p className="text-xs font-semibold" style={{ color: biasColor(val ?? "Neutral") }}>{val ?? "—"}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function EventMiniRow({ e }: { e: CalEvent }) {
  const ic = IMPACT_COLOR[e.impact] ?? IMPACT_COLOR.low
  return (
    <div className="flex items-center gap-2 py-1.5 text-xs border-b border-border/20 last:border-0">
      <span className="w-10 text-muted-foreground font-mono">{e.time}</span>
      <span>{e.flag}</span>
      <span className={`rounded px-1 py-0.5 text-[10px] font-bold ${ic}`}>{e.impact.toUpperCase().slice(0,1)}</span>
      <span className="flex-1 truncate text-foreground">{e.event}</span>
      {e.actual && (
        <span className={`font-semibold ${e.surpriseDir === "positive" ? "text-[#27e6a3]" : e.surpriseDir === "negative" ? "text-[#ff4d6d]" : "text-foreground"}`}>
          {e.actual}
        </span>
      )}
      {e.isFuture && e.forecast && (
        <span className="text-[#22d3ee]">{e.forecast}</span>
      )}
    </div>
  )
}

function WeekEvents({ events, title, showAll = false }: { events: CalEvent[]; title: string; showAll?: boolean }) {
  const [expanded, setExpanded] = useState(showAll)
  const high = events.filter((e) => e.impact === "high")
  const visible = expanded ? events : high

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {expanded ? <><ChevronUp className="h-3 w-3" /> Moins</> : <><ChevronDown className="h-3 w-3" /> Tout voir ({events.length})</>}
        </button>
      </div>
      {visible.length === 0 ? (
        <p className="text-xs text-muted-foreground/50 italic">Aucun événement high impact</p>
      ) : (
        <div>{visible.map((e, i) => <EventMiniRow key={i} e={e} />)}</div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function WeeklyReportPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<ReportData | null>(null)
  const [exporting, setExporting] = useState(false)

  const load = () => {
    setLoading(true)
    fetch("/api/weekly-report")
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }

  useEffect(() => setMounted(true), [])
  useEffect(() => { if (mounted) load() }, [mounted])

  const exportPDF = async () => {
    if (!data) return
    setExporting(true)
    const { default: jsPDF } = await import("jspdf")
    const { default: autoTable } = await import("jspdf-autotable")

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
    const pageW = doc.internal.pageSize.getWidth()
    let y = 15

    const addSection = (title: string) => {
      if (y > 250) { doc.addPage(); y = 15 }
      doc.setFontSize(10)
      doc.setTextColor(100, 100, 120)
      doc.setFont("helvetica", "bold")
      doc.text(title.toUpperCase(), 14, y)
      y += 7
      doc.setFont("helvetica", "normal")
    }

    const addText = (text: string, indent = 14) => {
      if (y > 270) { doc.addPage(); y = 15 }
      doc.setFontSize(9)
      doc.setTextColor(40, 40, 50)
      const lines = doc.splitTextToSize(text, pageW - indent - 14)
      doc.text(lines, indent, y)
      y += lines.length * 5 + 1
    }

    // Title
    doc.setFontSize(18)
    doc.setTextColor(0, 229, 255)
    doc.setFont("helvetica", "bold")
    doc.text("Rapport Macro Hebdomadaire", 14, y)
    y += 8
    doc.setFontSize(10)
    doc.setTextColor(100, 100, 120)
    doc.setFont("helvetica", "normal")
    doc.text(data.weekLabel, 14, y)
    y += 5
    doc.text(`Généré le ${new Date(data.generatedAt).toLocaleString("fr-FR")}`, 14, y)
    y += 12

    // Macro scores
    addSection("Scores Macro")
    if (data.macro) {
      autoTable(doc, {
        startY: y,
        head: [["Devise", "Score macro", "Taux", "PIB", "CPI", "Chômage"]],
        body: [
          ["USD", data.macro.USD?.score ?? "—", `${data.macro.USD?.interestRate ?? "—"}%`, `${data.macro.USD?.gdp ?? "—"}%`, `${data.macro.USD?.cpi ?? "—"}%`, `${data.macro.USD?.unemployment ?? "—"}%`],
          ["EUR", data.macro.EUR?.score ?? "—", `${data.macro.EUR?.interestRate ?? "—"}%`, `${data.macro.EUR?.gdp ?? "—"}%`, `${data.macro.EUR?.cpi ?? "—"}%`, `${data.macro.EUR?.unemployment ?? "—"}%`],
          ["GBP", data.macro.GBP?.score ?? "—", `${data.macro.GBP?.interestRate ?? "—"}%`, `${data.macro.GBP?.gdp ?? "—"}%`, `${data.macro.GBP?.cpi ?? "—"}%`, `${data.macro.GBP?.unemployment ?? "—"}%`],
        ],
        theme: "striped",
        headStyles: { fillColor: [30, 35, 60], textColor: [180, 180, 200], fontSize: 8 },
        bodyStyles: { fontSize: 8, textColor: [50, 50, 70] },
        alternateRowStyles: { fillColor: [245, 245, 252] },
        margin: { left: 14, right: 14 },
      })
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
    }

    // DXY
    addSection("DXY")
    addText(`Prix: ${data.dxy?.price?.toFixed(2) ?? "—"} | Tendance: ${data.dxy?.trend ?? "—"} | EMA50: ${data.dxy?.ema50?.toFixed(2) ?? "—"} | EMA200: ${data.dxy?.ema200?.toFixed(2) ?? "—"}`)
    addText(`Implication EURUSD: ${data.dxy?.eurusdImplication ?? "—"} | Implication GBPUSD: ${data.dxy?.gbpusdImplication ?? "—"}`)
    y += 4

    // EURUSD
    addSection("EURUSD")
    addText(`Biais final: ${data.eurusd.bias?.finalBias ?? "—"} (${Math.round((data.eurusd.bias?.confidence ?? 0) * 100)}%)`)
    addText(`Recommandation: ${data.eurusd.recommendation}`)
    addText(`HTF: W1=${data.eurusd.htf?.weekly ?? "—"} | D1=${data.eurusd.htf?.daily ?? "—"} | H4=${data.eurusd.htf?.h4 ?? "—"}`)
    addText("Insights :")
    data.eurusd.insights.forEach((ins) => addText(`• ${ins}`, 18))
    y += 4

    // GBPUSD
    addSection("GBPUSD")
    addText(`Biais final: ${data.gbpusd.bias?.finalBias ?? "—"} (${Math.round((data.gbpusd.bias?.confidence ?? 0) * 100)}%)`)
    addText(`Recommandation: ${data.gbpusd.recommendation}`)
    addText(`HTF: W1=${data.gbpusd.htf?.weekly ?? "—"} | D1=${data.gbpusd.htf?.daily ?? "—"} | H4=${data.gbpusd.htf?.h4 ?? "—"}`)
    addText("Insights :")
    data.gbpusd.insights.forEach((ins) => addText(`• ${ins}`, 18))
    y += 4

    // Events next week (high only)
    const nextHighEvents = data.nextWeek?.events?.filter((e) => e.impact === "high") ?? []
    if (nextHighEvents.length > 0) {
      addSection("Événements HIGH Impact — Semaine prochaine")
      autoTable(doc, {
        startY: y,
        head: [["Date", "Heure UTC", "Devise", "Événement", "Prévu"]],
        body: nextHighEvents.slice(0, 20).map((e) => [e.date, e.time, e.currency, e.event, e.forecast ?? "—"]),
        theme: "striped",
        headStyles: { fillColor: [80, 20, 30], textColor: [255, 180, 180], fontSize: 8 },
        bodyStyles: { fontSize: 8 },
        margin: { left: 14, right: 14 },
      })
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
    }

    // Footer
    const pageCount = doc.getNumberOfPages()
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i)
      doc.setFontSize(7)
      doc.setTextColor(150, 150, 180)
      doc.text(`Trade Toolbox · Rapport Macro · Page ${i}/${pageCount}`, pageW / 2, 290, { align: "center" })
    }

    doc.save(`rapport-macro-${data.weekLabel.replace(/\s+/g, "-")}.pdf`)
    setExporting(false)
  }

  const genTime = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : null

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Rapport Hebdomadaire"
        subtitle="Macro · Fondamental · Biais EURUSD & GBPUSD"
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
            <FileText className="h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">Impossible de générer le rapport</p>
          </div>
        ) : (
          <div className="space-y-6 max-w-5xl mx-auto">

            {/* Header du rapport */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-foreground">{data.weekLabel}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Généré à {genTime} · Mis en cache 15 min
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportPDF}
                  disabled={exporting}
                  className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-all disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> {exporting ? "Export…" : "PDF"}
                </button>
                <button
                  onClick={load}
                  className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-all"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Actualiser
                </button>
              </div>
            </div>

            {/* ── Section 1 : Contexte macro global ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Globe className="h-4 w-4 text-primary" />
                Contexte macro global
              </h2>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {/* USD */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇺🇸 USD</p>
                    <ScoreBar score={data.macro?.USD?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.USD?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.USD?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.USD?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.USD?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* EUR */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇪🇺 EUR</p>
                    <ScoreBar score={data.macro?.EUR?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.EUR?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.EUR?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.EUR?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.EUR?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* GBP */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇬🇧 GBP</p>
                    <ScoreBar score={data.macro?.GBP?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.GBP?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.GBP?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.GBP?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.GBP?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* DXY */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">📊 DXY</p>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-bold tabular-nums" style={{ color: biasColor(data.dxy?.trend ?? "Neutral") }}>
                        {data.dxy?.price?.toFixed(2) ?? "—"}
                      </span>
                      <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: biasColor(data.dxy?.trend ?? "Neutral") }}>
                        {biasIcon(data.dxy?.trend ?? "Neutral", "h-4 w-4")}
                        {data.dxy?.trend ?? "—"}
                      </div>
                    </div>
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>EMA 50</span><span className="text-foreground">{data.dxy?.ema50?.toFixed(2) ?? "—"}</span></div>
                      <div className="flex justify-between"><span>EMA 200</span><span className="text-foreground">{data.dxy?.ema200?.toFixed(2) ?? "—"}</span></div>
                      <div className="flex justify-between"><span>vs EMA 200</span>
                        <span style={{ color: (data.dxy?.price ?? 0) > (data.dxy?.ema200 ?? 0) ? "#27e6a3" : "#ff4d6d" }}>
                          {(data.dxy?.price ?? 0) > (data.dxy?.ema200 ?? 0) ? "Au-dessus ↑" : "En dessous ↓"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* ── Section 2 : Biais par paire ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <TrendingUp className="h-4 w-4 text-primary" />
                Biais par paire
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {data.eurusd && <PairCard pair="EURUSD" data={data.eurusd} />}
                {data.gbpusd && <PairCard pair="GBPUSD" data={data.gbpusd} />}
              </div>
            </section>

            {/* ── Section 3 : Calendriers ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                Calendrier macro
              </h2>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Cette semaine */}
                <Card className="card-elevated border-border/80">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Cette semaine</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_COLOR[data.thisWeek?.summary?.newsRisk ?? "Low"]}`}>
                        {data.thisWeek?.summary?.newsRisk ?? "Low"}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Surprises */}
                    {data.thisWeek?.surprises?.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase">Surprises de la semaine</p>
                        {data.thisWeek.surprises.map((s, i) => (
                          <div key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                            <CheckCircle className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                            <span>{s}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <WeekEvents
                      events={data.thisWeek?.events ?? []}
                      title={`Événements (${data.thisWeek?.summary?.highImpact ?? 0} HIGH)`}
                    />
                  </CardContent>
                </Card>

                {/* Semaine prochaine */}
                <Card className="card-elevated border-border/80">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Semaine prochaine</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_COLOR[data.nextWeek?.summary?.newsRisk ?? "Low"]}`}>
                        {data.nextWeek?.summary?.newsRisk ?? "Low"}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Risk alert */}
                    {(data.nextWeek?.summary?.futureHighImpact ?? 0) >= 3 && (
                      <div className="flex items-center gap-2 rounded-lg border border-[#ff4d6d]/30 bg-[#ff4d6d]/07 px-3 py-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#ff4d6d]" />
                        <p className="text-xs text-[#ff4d6d]">
                          {data.nextWeek.summary.futureHighImpact} événements High Impact — réduire l&apos;exposition si nécessaire
                        </p>
                      </div>
                    )}
                    <WeekEvents
                      events={data.nextWeek?.events ?? []}
                      title={`Événements à venir (${data.nextWeek?.summary?.futureHighImpact ?? 0} HIGH)`}
                      showAll
                    />
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* Footer note */}
            <div className="flex items-start gap-2 rounded-lg border border-border/40 bg-secondary/15 p-3 text-xs text-muted-foreground">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Rapport basé sur FRED (macro), Yahoo Finance (DXY), Twelve Data (HTF candles).
                Les biais HTF utilisent EMA50/200 sur W1, D1, H4.
                Pondération : Macro 40% · DXY 25% · HTF 25% · News 10%.
                Ce rapport est un outil d&apos;aide à la décision, pas un signal de trading.
              </span>
            </div>

          </div>
        )}
      </main>
    </div>
  )
}
