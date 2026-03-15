"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts"
import {
  Newspaper,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  BarChart2,
  WifiOff,
  ShieldAlert,
  Zap,
} from "lucide-react"
import type { StatsGroup } from "@/lib/news-correlation"

type NewsAnalyticsResult = {
  totalTrades: number
  totalAnalyzed: number
  newsDataAvailable: boolean
  byTiming: StatsGroup[]
  byEventType: StatsGroup[]
  byImpact: StatsGroup[]
  byCurrency: StatsGroup[]
  _debug?: Record<string, unknown>
}

// ─── Helpers couleur ──────────────────────────────────────────────────────────

function winrateColor(wr: number): string {
  if (wr >= 55) return "#27e6a3"
  if (wr >= 40) return "#22d3ee"
  return "#ff4d6d"
}

function avgRColor(r: number): string {
  if (r > 0.2) return "#27e6a3"
  if (r >= -0.2) return "#f59e0b"
  return "#ff4d6d"
}

function pfColor(pf: number): string {
  if (pf >= 1.5) return "#27e6a3"
  if (pf >= 1) return "#f59e0b"
  return "#ff4d6d"
}

// ─── Tooltip bar chart ────────────────────────────────────────────────────────

function TimingTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: StatsGroup }>
}) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{d.label}</p>
      <p style={{ color: "#27e6a3" }}>TP : {d.wins}</p>
      <p style={{ color: "#ff4d6d" }}>SL : {d.losses}</p>
      <p className="text-muted-foreground">Trades : {d.trades}</p>
      <p className="mt-1 font-bold text-foreground">Winrate : {d.winrate}%</p>
      <p style={{ color: avgRColor(d.avgR) }}>Avg R : {d.avgR > 0 ? "+" : ""}{d.avgR}</p>
    </div>
  )
}

// ─── Tableau stats ────────────────────────────────────────────────────────────

function StatsTable({ rows, showEvent = false }: { rows: StatsGroup[]; showEvent?: boolean }) {
  const [sortKey, setSortKey] = useState<keyof StatsGroup>("trades")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")

  function toggle(key: keyof StatsGroup) {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"))
    else { setSortKey(key); setSortDir("desc") }
  }

  const sorted = [...rows].sort((a, b) => {
    const av = a[sortKey] as number
    const bv = b[sortKey] as number
    return sortDir === "desc" ? bv - av : av - bv
  })

  const ColHead = ({ k, label }: { k: keyof StatsGroup; label: string }) => (
    <th
      className="cursor-pointer select-none px-3 py-2 text-right text-xs font-semibold text-muted-foreground hover:text-foreground"
      onClick={() => toggle(k)}
    >
      {label}{sortKey === k ? (sortDir === "desc" ? " ↓" : " ↑") : ""}
    </th>
  )

  if (sorted.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-muted-foreground">
        Données insuffisantes
      </p>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border/50">
            <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
              {showEvent ? "Événement" : "Contexte"}
            </th>
            <ColHead k="trades" label="Trades" />
            <ColHead k="winrate" label="Winrate" />
            <ColHead k="avgR" label="Avg R" />
            <ColHead k="totalR" label="Total R" />
            <ColHead k="profitFactor" label="PF" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr
              key={row.label}
              className="border-b border-border/30 hover:bg-secondary/20"
            >
              <td className="max-w-[180px] truncate px-3 py-2 font-medium text-foreground">
                {row.label}
              </td>
              <td className="px-3 py-2 text-right text-muted-foreground">
                {row.trades > 0 ? row.trades : <span className="text-border">—</span>}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums" style={{ color: row.trades > 0 ? winrateColor(row.winrate) : "#4b5563" }}>
                {row.trades > 0 ? `${row.winrate}%` : "—"}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums" style={{ color: row.trades > 0 ? avgRColor(row.avgR) : "#4b5563" }}>
                {row.trades > 0 ? `${row.avgR > 0 ? "+" : ""}${row.avgR}R` : "—"}
              </td>
              <td className="px-3 py-2 text-right tabular-nums" style={{ color: row.trades > 0 ? avgRColor(row.totalR) : "#4b5563" }}>
                {row.trades > 0 ? `${row.totalR > 0 ? "+" : ""}${row.totalR}R` : "—"}
              </td>
              <td className="px-3 py-2 text-right tabular-nums" style={{ color: row.trades > 0 ? pfColor(row.profitFactor) : "#4b5563" }}>
                {row.trades > 0 ? (row.profitFactor === 99 ? "∞" : row.profitFactor) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label,
  value,
  sub,
  color,
}: {
  label: string
  value: string
  sub: string
  color?: string
}) {
  return (
    <Card className="card-elevated border-border/80">
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className="mt-1 text-3xl font-bold tabular-nums"
          style={{ color: color ?? "#f3f4f6" }}
        >
          {value}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  )
}

// ─── Timing bar chart ─────────────────────────────────────────────────────────

const TIMING_SHORT: Record<string, string> = {
  "Sans news": "Sans news",
  "Pré-news (0–30 min avant)": "Pré-news",
  "Pendant (±15 min)": "Pendant",
  "Post-news (15–60 min après)": "Post-news",
}

function TimingChart({ data }: { data: StatsGroup[] }) {
  const chartData = data.map((d) => ({
    ...d,
    name: TIMING_SHORT[d.label] ?? d.label,
  }))

  return (
    <div className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#9ca3af" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
            tick={{ fontSize: 11, fill: "#6b7280" }}
            axisLine={false}
            tickLine={false}
            width={38}
          />
          <Tooltip content={<TimingTooltip />} cursor={{ fill: "#1f2430" }} />
          <Bar dataKey="winrate" radius={[4, 4, 0, 0]} maxBarSize={72}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={winrateColor(entry.winrate)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ─── Avg R chart (timing) ─────────────────────────────────────────────────────

function AvgRChart({ data }: { data: StatsGroup[] }) {
  const chartData = data.map((d) => ({
    ...d,
    name: TIMING_SHORT[d.label] ?? d.label,
    avgRDisplay: d.trades > 0 ? d.avgR : null,
  }))

  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "#9ca3af" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#6b7280" }}
            axisLine={false}
            tickLine={false}
            width={38}
            tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}R`}
          />
          <Tooltip
            formatter={(v: number) => [`${v > 0 ? "+" : ""}${v}R`, "Avg R"]}
            contentStyle={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              fontSize: 12,
            }}
            cursor={{ fill: "#1f2430" }}
          />
          <Bar dataKey="avgRDisplay" radius={[4, 4, 0, 0]} maxBarSize={72}>
            {chartData.map((entry, i) => (
              <Cell
                key={i}
                fill={entry.avgRDisplay !== null ? avgRColor(entry.avgRDisplay) : "#374151"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ─── Impact cards ─────────────────────────────────────────────────────────────

function ImpactCards({ data }: { data: StatsGroup[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {data.map((row) => (
        <Card
          key={row.label}
          className={`card-elevated border-border/80 ${row.trades === 0 ? "opacity-50" : ""}`}
        >
          <CardContent className="pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">{row.label}</p>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
                style={{
                  background:
                    row.label === "High Impact"
                      ? "rgba(255,77,109,0.15)"
                      : row.label === "Medium Impact"
                      ? "rgba(245,158,11,0.15)"
                      : "rgba(39,230,163,0.12)",
                  color:
                    row.label === "High Impact"
                      ? "#ff4d6d"
                      : row.label === "Medium Impact"
                      ? "#f59e0b"
                      : "#27e6a3",
                }}
              >
                {row.label.split(" ")[0]}
              </span>
            </div>

            {row.trades === 0 ? (
              <p className="text-xs text-muted-foreground">Aucun trade</p>
            ) : (
              <>
                <div className="flex gap-4">
                  <div>
                    <p className="text-[10px] text-muted-foreground">Winrate</p>
                    <p
                      className="text-2xl font-bold tabular-nums"
                      style={{ color: winrateColor(row.winrate) }}
                    >
                      {row.winrate}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-muted-foreground">Avg R</p>
                    <p
                      className="text-2xl font-bold tabular-nums"
                      style={{ color: avgRColor(row.avgR) }}
                    >
                      {row.avgR > 0 ? "+" : ""}
                      {row.avgR}R
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="text-center">
                    <p className="text-[10px] text-muted-foreground">Trades</p>
                    <p className="text-sm font-semibold text-foreground">{row.trades}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] text-muted-foreground">Total R</p>
                    <p
                      className="text-sm font-semibold tabular-nums"
                      style={{ color: avgRColor(row.totalR) }}
                    >
                      {row.totalR > 0 ? "+" : ""}
                      {row.totalR}R
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] text-muted-foreground">PF</p>
                    <p
                      className="text-sm font-semibold tabular-nums"
                      style={{ color: pfColor(row.profitFactor) }}
                    >
                      {row.profitFactor === 99 ? "∞" : row.profitFactor}
                    </p>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ─── Danger / Opportunity lists ───────────────────────────────────────────────

function DangerOpportunity({ events }: { events: StatsGroup[] }) {
  const decided = events.filter((e) => e.trades >= 3)
  const danger = [...decided].sort((a, b) => a.avgR - b.avgR).slice(0, 3)
  const opportunity = [...decided].sort((a, b) => b.avgR - a.avgR).slice(0, 3)

  if (decided.length === 0) return null

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* Danger */}
      <Card className="card-elevated border-[#ff4d6d]/30">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm text-[#ff4d6d]">
            <ShieldAlert className="h-4 w-4" />
            Événements dangereux
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {danger.map((e, i) => (
            <div
              key={e.label}
              className="flex items-center justify-between rounded-lg bg-[#ff4d6d]/08 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#ff4d6d]">#{i + 1}</span>
                <span className="text-xs font-medium text-foreground truncate max-w-[130px]">{e.label}</span>
              </div>
              <div className="flex gap-3 text-right">
                <span className="text-xs text-muted-foreground">{e.winrate}%</span>
                <span className="text-xs font-semibold text-[#ff4d6d]">
                  {e.avgR > 0 ? "+" : ""}{e.avgR}R
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Opportunity */}
      <Card className="card-elevated border-[#27e6a3]/30">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm text-[#27e6a3]">
            <Zap className="h-4 w-4" />
            Contextes favorables
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {opportunity.map((e, i) => (
            <div
              key={e.label}
              className="flex items-center justify-between rounded-lg bg-[#27e6a3]/08 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#27e6a3]">#{i + 1}</span>
                <span className="text-xs font-medium text-foreground truncate max-w-[130px]">{e.label}</span>
              </div>
              <div className="flex gap-3 text-right">
                <span className="text-xs text-muted-foreground">{e.winrate}%</span>
                <span className="text-xs font-semibold text-[#27e6a3]">
                  +{e.avgR}R
                </span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type Tab = "timing" | "events" | "impact"

export default function NewsImpactPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<NewsAnalyticsResult | null>(null)
  const [tab, setTab] = useState<Tab>("timing")

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!mounted) return
    fetch("/api/news-impact")
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login"
          return
        }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [mounted])

  // ── KPI dérivés ──
  const noNewsStats = data?.byTiming.find((t) => t.label === "Sans news")
  const duringStats = data?.byTiming.find((t) => t.label === "Pendant (±15 min)")
  const worstEvent = data?.byEventType
    .filter((e) => e.trades >= 3)
    .sort((a, b) => a.avgR - b.avgR)[0]

  const TABS: Array<{ key: Tab; label: string }> = [
    { key: "timing", label: "Timing" },
    { key: "events", label: "Par événement" },
    { key: "impact", label: "Par impact" },
  ]

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="News Impact"
        subtitle="Corrélation macro × performance"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data || data.totalTrades === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
            <Newspaper className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium text-muted-foreground">
              Aucun trade dans le journal
            </p>
            <p className="text-xs text-muted-foreground/70">
              Ajoute des trades dans le DR+SMT Tracker pour activer l&apos;analyse
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Banner état news */}
            {!data.newsDataAvailable ? (
              <div className="flex items-center gap-3 rounded-lg border border-amber-400/30 bg-amber-400/08 px-4 py-3">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
                <p className="text-xs text-amber-300">
                  Données news indisponibles. Vérifie que{" "}
                  <code className="rounded bg-amber-400/15 px-1">TWELVEDATA_API_KEY</code> et{" "}
                  <code className="rounded bg-amber-400/15 px-1">FRED_API_KEY</code>{" "}
                  sont bien configurées.
                </p>
              </div>
            ) : data._debug?.tdErrors && (data._debug.tdErrors as string[]).length > 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-border/40 bg-secondary/20 px-4 py-2.5">
                <Newspaper className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  Sources actives : FRED + réunions banques centrales.
                  Twelve Data n&apos;est pas disponible pour les dates historiques sur ce plan.{" "}
                  <span className="text-foreground">{data._debug.totalUniqueEvents as number} événements chargés.</span>
                </p>
              </div>
            ) : data._debug ? (
              <div className="flex items-center gap-3 rounded-lg border border-[#27e6a3]/20 bg-[#27e6a3]/05 px-4 py-2.5">
                <Newspaper className="h-3.5 w-3.5 shrink-0 text-[#27e6a3]" />
                <p className="text-xs text-muted-foreground">
                  <span className="text-[#27e6a3] font-medium">{data._debug.totalUniqueEvents as number} événements</span>
                  {" "}chargés · FRED + Twelve Data + réunions banques centrales
                </p>
              </div>
            ) : null}

            {/* KPI row */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <KpiCard
                label="Trades analysés"
                value={String(data.totalAnalyzed)}
                sub={`sur ${data.totalTrades} au total`}
              />
              <KpiCard
                label="Winrate sans news"
                value={noNewsStats?.trades ? `${noNewsStats.winrate}%` : "—"}
                sub={noNewsStats?.trades ? `${noNewsStats.trades} trades` : "Pas de données"}
                color={noNewsStats?.trades ? winrateColor(noNewsStats.winrate) : undefined}
              />
              <KpiCard
                label="Winrate pendant news"
                value={duringStats?.trades ? `${duringStats.winrate}%` : "—"}
                sub={duringStats?.trades ? `${duringStats.trades} trades` : "Pas de données"}
                color={duringStats?.trades ? winrateColor(duringStats.winrate) : undefined}
              />
              <KpiCard
                label="Événement le plus risqué"
                value={worstEvent ? `${worstEvent.avgR > 0 ? "+" : ""}${worstEvent.avgR}R` : "—"}
                sub={worstEvent ? worstEvent.label : "≥ 3 trades requis"}
                color={worstEvent ? avgRColor(worstEvent.avgR) : undefined}
              />
            </div>

            {/* Tabs */}
            <div className="flex gap-2 flex-wrap">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                    tab === t.key
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                  }`}
                >
                  {t.key === "timing" && <BarChart2 className="h-3.5 w-3.5" />}
                  {t.key === "events" && <Newspaper className="h-3.5 w-3.5" />}
                  {t.key === "impact" && <AlertTriangle className="h-3.5 w-3.5" />}
                  {t.label}
                </button>
              ))}
            </div>

            {/* ── Tab: Timing ── */}
            {tab === "timing" && (
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card className="card-elevated border-border/80">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        Winrate par contexte temporel
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <TimingChart data={data.byTiming} />
                    </CardContent>
                  </Card>

                  <Card className="card-elevated border-border/80">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <TrendingDown className="h-4 w-4 text-primary" />
                        Avg R par contexte temporel
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <AvgRChart data={data.byTiming} />
                    </CardContent>
                  </Card>
                </div>

                <Card className="card-elevated border-border/80">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold text-foreground">
                      Détail complet — Timing
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <StatsTable rows={data.byTiming} />
                  </CardContent>
                </Card>

                {/* Note intro */}
                <div className="rounded-lg border border-border/50 bg-secondary/20 p-3 text-xs text-muted-foreground">
                  <strong className="text-foreground">Classification :</strong> Pré-news = entrée 0–30 min avant · Pendant = ±15 min autour de l&apos;event · Post-news = 15–60 min après. Un trade est classé dans la catégorie la plus prioritaire (Pendant &gt; Pré &gt; Post &gt; Sans news).
                </div>
              </div>
            )}

            {/* ── Tab: Events ── */}
            {tab === "events" && (
              <div className="space-y-4">
                {data.byEventType.length === 0 ? (
                  <Card className="card-elevated border-border/80">
                    <CardContent className="py-12 text-center">
                      <Newspaper className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        Aucun événement corrélé aux trades
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground/70">
                        Configure TWELVEDATA_API_KEY pour activer cette section
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <Card className="card-elevated border-border/80">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold text-foreground">
                          Performance par type d&apos;événement
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            (clic sur colonne pour trier)
                          </span>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <StatsTable rows={data.byEventType} showEvent />
                      </CardContent>
                    </Card>

                    <DangerOpportunity events={data.byEventType} />

                    {/* Currency breakdown */}
                    {data.byCurrency.length > 0 && (
                      <Card className="card-elevated border-border/80">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm font-semibold text-foreground">
                            Par devise impactée
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <StatsTable rows={data.byCurrency} />
                        </CardContent>
                      </Card>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── Tab: Impact ── */}
            {tab === "impact" && (
              <div className="space-y-4">
                {data.byImpact.every((r) => r.trades === 0) ? (
                  <Card className="card-elevated border-border/80">
                    <CardContent className="py-12 text-center">
                      <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        Aucun événement corrélé aux trades
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <ImpactCards data={data.byImpact} />

                    <Card className="card-elevated border-border/80">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold text-foreground">
                          Détail par niveau d&apos;impact
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <StatsTable rows={data.byImpact.filter((r) => r.trades > 0)} />
                      </CardContent>
                    </Card>

                    <div className="rounded-lg border border-border/50 bg-secondary/20 p-3 text-xs text-muted-foreground">
                      <strong className="text-foreground">Note :</strong> Seuls les trades ayant un événement dans la fenêtre ±60 min sont comptabilisés ici. Les trades &quot;Sans news&quot; sont exclus.
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
