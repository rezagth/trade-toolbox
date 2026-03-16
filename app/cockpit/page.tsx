"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle,
  XCircle,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type NewsItem = {
  time: string
  event: string
  currency: string
  impact: "HIGH" | "MEDIUM" | "LOW"
}

type ChecklistItem = {
  label: string
  ok: boolean
}

type Checklist = {
  passed: number
  total: number
  items: ChecklistItem[]
}

type PairBias = {
  finalBias: "Haussier" | "Baissier" | "Neutre"
  confidence: number
}

type SubBiases = {
  macro: string
  dxy: string
  htf: string
}

type PairData = {
  bias: PairBias
  subBiases: SubBiases
  checklist: Checklist
}

type CockpitData = {
  vigilance: "Normale" | "Elevee" | "Maximale"
  eurusd: PairData
  gbpusd: PairData
  newsToday: NewsItem[]
}

type DailyReportShape = {
  vigilance?: "Normale" | "Élevée" | "Elevee" | "Maximale"
  eurusd?: {
    bias?: { finalBias?: string; confidence?: number; macroBias?: string; dxyBias?: string; htfBias?: string }
    checklist?: Array<{ label: string; ok: boolean }>
  }
  gbpusd?: {
    bias?: { finalBias?: string; confidence?: number; macroBias?: string; dxyBias?: string; htfBias?: string }
    checklist?: Array<{ label: string; ok: boolean }>
  }
  newsToday?: NewsItem[]
  todayEvents?: Array<{ time: string; event: string; currency: string; impact: string }>
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function biasColor(b: string): string {
  if (b === "Haussier") return "#27e6a3"
  if (b === "Baissier") return "#ff4d6d"
  return "#9ca3af"
}

function subBiasColor(val: string): string {
  const v = val?.toLowerCase() ?? ""
  if (v.includes("hauss") || v.includes("bull") || v.includes("positif") || v.includes("fort")) return "#27e6a3"
  if (v.includes("baiss") || v.includes("bear") || v.includes("négatif") || v.includes("faible")) return "#ff4d6d"
  return "#9ca3af"
}

function BiasIcon({ bias, cls = "h-4 w-4" }: { bias: string; cls?: string }) {
  if (bias === "Haussier") return <TrendingUp className={`${cls} text-[#27e6a3]`} />
  if (bias === "Baissier") return <TrendingDown className={`${cls} text-[#ff4d6d]`} />
  return <Minus className={`${cls} text-muted-foreground`} />
}

function toFrenchBias(bias: string | undefined): PairBias["finalBias"] {
  if (bias === "Bullish" || bias === "Haussier") return "Haussier"
  if (bias === "Bearish" || bias === "Baissier") return "Baissier"
  return "Neutre"
}

function normalizePairData(pair?: DailyReportShape["eurusd"]): PairData {
  const confidenceRaw = pair?.bias?.confidence ?? 0
  const confidence = confidenceRaw <= 1 ? Math.round(confidenceRaw * 100) : Math.round(confidenceRaw)
  const items = (pair?.checklist ?? []).map((item) => ({ label: item.label, ok: item.ok }))
  const passed = items.filter((item) => item.ok).length

  return {
    bias: {
      finalBias: toFrenchBias(pair?.bias?.finalBias),
      confidence,
    },
    subBiases: {
      macro: pair?.bias?.macroBias ?? "Neutre",
      dxy: pair?.bias?.dxyBias ?? "Neutre",
      htf: pair?.bias?.htfBias ?? "Neutre",
    },
    checklist: {
      passed,
      total: items.length,
      items,
    },
  }
}

function normalizeCockpitData(raw: DailyReportShape): CockpitData {
  const vigilance = raw.vigilance === "Élevée" ? "Elevee" : raw.vigilance ?? "Normale"

  const events = raw.newsToday ??
    (raw.todayEvents ?? []).map((e) => ({
      time: e.time,
      event: e.event,
      currency: e.currency,
      impact: (e.impact ?? "LOW").toUpperCase() as NewsItem["impact"],
    }))

  return {
    vigilance,
    eurusd: normalizePairData(raw.eurusd),
    gbpusd: normalizePairData(raw.gbpusd),
    newsToday: events,
  }
}

// ─── Vigilance banner ─────────────────────────────────────────────────────────

function VigilanceBanner({ vigilance }: { vigilance: string }) {
  if (vigilance === "Maximale") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#ff4d6d]/40 bg-[#ff4d6d]/10 px-4 py-3 text-sm font-semibold text-[#ff4d6d]">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        Vigilance Maximale — news critique
      </div>
    )
  }
  if (vigilance === "Elevee") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-400">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        News à impact élevé
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#27e6a3]/40 bg-[#27e6a3]/10 px-4 py-3 text-sm font-semibold text-[#27e6a3]">
      <CheckCircle className="h-4 w-4 shrink-0" />
      Journée calme
    </div>
  )
}

// ─── Pair card ────────────────────────────────────────────────────────────────

function PairCard({
  pairLabel,
  data,
  highNews,
}: {
  pairLabel: string
  data: PairData
  highNews: NewsItem[]
}) {
  const finalBias = data?.bias?.finalBias ?? "Neutre"
  const confidence = data?.bias?.confidence ?? 0
  const color = biasColor(finalBias)
  const checklist = data?.checklist
  const passed = checklist?.passed ?? 0
  const total = checklist?.total ?? 0
  const progressPct = total > 0 ? Math.round((passed / total) * 100) : 0
  const progressColor =
    passed >= total ? "#27e6a3" : passed >= Math.ceil(total / 2) ? "#f59e0b" : "#ff4d6d"

  const subBiases = data?.subBiases ?? {}
  const subRows: { label: string; key: keyof SubBiases }[] = [
    { label: "Macro", key: "macro" },
    { label: "DXY", key: "dxy" },
    { label: "HTF", key: "htf" },
  ]

  return (
    <Card className="card-elevated border-border/60 rounded-xl">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <BiasIcon bias={finalBias} cls="h-5 w-5" />
          <span className="font-mono text-base font-bold text-foreground">{pairLabel}</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Bias badge + confidence */}
        <div className="flex items-center justify-between rounded-xl bg-secondary/20 px-4 py-3">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Biais final</p>
            <p className="mt-0.5 text-2xl font-black" style={{ color }}>
              {finalBias}
            </p>
          </div>
          <div className="relative h-14 w-14 shrink-0">
            <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#1f2430" strokeWidth="3" />
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeDasharray={`${Math.min(100, confidence)} 100`}
                strokeLinecap="round"
              />
            </svg>
            <span
              className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums"
              style={{ color }}
            >
              {confidence}%
            </span>
          </div>
        </div>

        {/* Sub-biases table */}
        <div className="overflow-hidden rounded-xl border border-border/60">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/40 bg-secondary/20">
                <th className="px-3 py-2 text-left font-semibold uppercase tracking-wide text-muted-foreground/70">
                  Filtre
                </th>
                <th className="px-3 py-2 text-left font-semibold uppercase tracking-wide text-muted-foreground/70">
                  Valeur
                </th>
                <th className="px-3 py-2 text-center font-semibold uppercase tracking-wide text-muted-foreground/70">
                  Signal
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30">
              {subRows.map(({ label, key }) => {
                const val = subBiases[key] ?? "—"
                const dotColor = subBiasColor(val)
                return (
                  <tr key={key} className="bg-background/20">
                    <td className="px-3 py-2 font-medium text-muted-foreground">{label}</td>
                    <td className="px-3 py-2 text-foreground">{val}</td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ background: dotColor }}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Checklist */}
        <div className="space-y-2 rounded-xl border border-border/60 bg-secondary/10 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">
              Checklist
            </span>
            <span className="text-xs font-bold" style={{ color: progressColor }}>
              {passed}/{total} critères validés
            </span>
          </div>
          {/* Progress bar */}
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/40">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progressPct}%`, background: progressColor }}
            />
          </div>
          {/* Items */}
          {checklist?.items && checklist.items.length > 0 && (
            <div className="mt-1 space-y-1">
              {checklist.items.map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-[11px]">
                  {item.ok ? (
                    <CheckCircle className="h-3 w-3 shrink-0 text-[#27e6a3]" />
                  ) : (
                    <XCircle className="h-3 w-3 shrink-0 text-[#ff4d6d]" />
                  )}
                  <span className={item.ok ? "text-foreground" : "text-muted-foreground"}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* HIGH news for this pair */}
        {highNews.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/70">
              News HIGH aujourd&apos;hui
            </p>
            {highNews.map((n, i) => (
              <div
                key={i}
                className="flex items-center gap-2 rounded-lg border border-[#ff4d6d]/20 bg-[#ff4d6d]/05 px-3 py-2 text-xs"
              >
                <span className="w-12 shrink-0 font-mono text-muted-foreground">{n.time}</span>
                <span className="flex-1 font-medium text-foreground">{n.event}</span>
                <span className="shrink-0 rounded bg-[#ff4d6d]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#ff4d6d]">
                  HIGH
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CockpitPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<CockpitData | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    fetch("/api/daily-report")
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login"
          return
        }
        const json = (await res.json()) as DailyReportShape
        setData(normalizeCockpitData(json))
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (mounted) load()
  }, [mounted, load])

  // Auto-refresh every 5 minutes
  useEffect(() => {
    if (!mounted) return
    const id = setInterval(load, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [mounted, load])

  const allHighNews: NewsItem[] = data?.newsToday?.filter((n) => n.impact === "HIGH") ?? []
  const eurHighNews = allHighNews.filter(
    (n) => n.currency?.toUpperCase() === "EUR" || n.currency?.toUpperCase() === "EURUSD",
  )
  const gbpHighNews = allHighNews.filter(
    (n) => n.currency?.toUpperCase() === "GBP" || n.currency?.toUpperCase() === "GBPUSD",
  )

  const CURRENCY_COLOR: Record<string, string> = {
    USD: "bg-[#22d3ee]/15 text-[#22d3ee]",
    EUR: "bg-[#27e6a3]/15 text-[#27e6a3]",
    GBP: "bg-amber-400/15 text-amber-400",
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={true}
        variant="toolbox"
        title="Multi-Pair Cockpit"
        subtitle="EURUSD · GBPUSD"
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <span className="ml-3 text-sm text-muted-foreground">Chargement...</span>
          </div>
        ) : !data ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3">
            <AlertTriangle className="h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">Impossible de charger le cockpit</p>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-5">
            {/* Vigilance banner */}
            <VigilanceBanner vigilance={data.vigilance} />

            {/* Pair cards side-by-side */}
            <div className="grid gap-4 lg:grid-cols-2">
              {data.eurusd && (
                <PairCard pairLabel="EURUSD" data={data.eurusd} highNews={eurHighNews} />
              )}
              {data.gbpusd && (
                <PairCard pairLabel="GBPUSD" data={data.gbpusd} highNews={gbpHighNews} />
              )}
            </div>

            {/* All HIGH impact news */}
            <Card className="card-elevated border-border/60 rounded-xl">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <AlertTriangle
                    className={`h-4 w-4 ${allHighNews.length > 0 ? "text-[#ff4d6d]" : "text-muted-foreground"}`}
                  />
                  News HIGH impact aujourd&apos;hui
                  {allHighNews.length > 0 && (
                    <span className="ml-auto rounded-full bg-[#ff4d6d]/15 px-2 py-0.5 text-[10px] font-bold text-[#ff4d6d]">
                      {allHighNews.length} événement{allHighNews.length > 1 ? "s" : ""}
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {allHighNews.length === 0 ? (
                  <p className="py-4 text-center text-xs italic text-muted-foreground/50">
                    Aucune news HIGH impact aujourd&apos;hui
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {allHighNews.map((n, i) => {
                      const currencyKey = n.currency?.toUpperCase() ?? ""
                      const currencyClass =
                        CURRENCY_COLOR[currencyKey] ?? "bg-border/30 text-muted-foreground"
                      return (
                        <div
                          key={i}
                          className="flex flex-wrap items-center gap-2 rounded-lg border border-[#ff4d6d]/20 bg-[#ff4d6d]/05 px-3 py-2.5 text-xs"
                        >
                          <span className="w-12 shrink-0 font-mono text-muted-foreground">
                            {n.time}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${currencyClass}`}
                          >
                            {n.currency}
                          </span>
                          <span className="flex-1 font-medium text-foreground">{n.event}</span>
                          <span className="shrink-0 rounded bg-[#ff4d6d]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#ff4d6d]">
                            HIGH
                          </span>
                        </div>
                      )
                    })}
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
