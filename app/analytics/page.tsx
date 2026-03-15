"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts"
import { BarChart2, Target, TrendingUp, HelpCircle, CalendarDays } from "lucide-react"

type BreakdownItem = {
  key: string
  total: number
  wins: number
  losses: number
  winrate: number
}

type DayData = {
  date: string
  tp: number
  sl: number
  total: number
  winrate: number
}

type AnalyticsData = {
  total: number
  tp: number
  sl: number
  nonTeste: number
  winrate: number
  avgRR: number
  byPattern: BreakdownItem[]
  bySession: BreakdownItem[]
  byCassureDr: BreakdownItem[]
  bySmt: BreakdownItem[]
  byPair: BreakdownItem[]
  byRR: BreakdownItem[]
  capitalCurve: Array<{ date: string; equity: number; tradeNum: number }>
  byDate: DayData[]
}

function barColor(winrate: number) {
  if (winrate >= 55) return "#27e6a3"
  if (winrate >= 40) return "#22d3ee"
  return "#ff4d6d"
}

function WinrateTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: BreakdownItem }>
}) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{d.key}</p>
      <p className="text-[#27e6a3]">TP : {d.wins}</p>
      <p className="text-[#ff4d6d]">SL : {d.losses}</p>
      <p className="text-muted-foreground">Total : {d.total}</p>
      <p className="mt-1 font-bold text-foreground">Winrate : {d.winrate}%</p>
    </div>
  )
}

function CurveTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: { date: string; equity: number; tradeNum: number } }>
}) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="text-muted-foreground">{d.date}</p>
      <p className="font-bold text-[#22d3ee]">
        {d.equity.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}
      </p>
      <p className="text-muted-foreground">Trade #{d.tradeNum}</p>
    </div>
  )
}

function WinrateChart({ title, data }: { title: string; data: BreakdownItem[] }) {
  if (data.length === 0) {
    return (
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground">Données insuffisantes</p>
        </CardContent>
      </Card>
    )
  }

  const sorted = [...data].sort((a, b) => b.winrate - a.winrate)

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div style={{ height: Math.max(120, sorted.length * 44) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sorted}
              layout="vertical"
              margin={{ top: 0, right: 40, left: 8, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: "#6b7280" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="key"
                width={110}
                tick={{ fontSize: 11, fill: "#9ca3af" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<WinrateTooltip />} cursor={{ fill: "#1f2430" }} />
              <Bar dataKey="winrate" radius={[0, 4, 4, 0]} label={{ position: "right", fontSize: 11, fill: "#9ca3af", formatter: (v: number) => `${v}%` }}>
                {sorted.map((entry, i) => (
                  <Cell key={i} fill={barColor(entry.winrate)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

const MONTH_NAMES = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"]
const DAY_LABELS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"]

function dayColor(d: DayData | undefined): { bg: string; text: string } {
  if (!d) return { bg: "transparent", text: "#374151" }
  if (d.sl === 0) return { bg: "rgba(39,230,163,0.28)", text: "#27e6a3" }
  if (d.tp === 0) return { bg: "rgba(255,77,109,0.28)", text: "#ff4d6d" }
  return { bg: "rgba(245,158,11,0.28)", text: "#f59e0b" }
}

function CalendarMonth({
  year,
  month,
  byDateMap,
}: {
  year: number
  month: number
  byDateMap: Map<string, DayData>
}) {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const firstDayRaw = new Date(year, month, 1).getDay() // 0=Sun
  const offset = (firstDayRaw + 6) % 7 // Monday-first offset

  const cells: (number | null)[] = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  const todayStr = new Date().toISOString().split("T")[0]

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">
        {MONTH_NAMES[month]} {year}
      </p>
      <div className="grid grid-cols-7 gap-0.5">
        {DAY_LABELS.map((d) => (
          <div key={d} className="py-0.5 text-center text-[10px] text-muted-foreground">
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (!day) return <div key={i} />
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
          const d = byDateMap.get(dateStr)
          const { bg, text } = dayColor(d)
          const isToday = dateStr === todayStr

          return (
            <div
              key={i}
              className={`flex aspect-square flex-col items-center justify-center rounded text-[10px] font-semibold select-none ${
                isToday ? "ring-1 ring-primary" : ""
              }`}
              style={{ backgroundColor: bg, color: d ? text : "#4b5563" }}
              title={d ? `${d.tp} TP · ${d.sl} SL · ${d.winrate}%` : dateStr}
            >
              {day}
              {d && (
                <span className="text-[8px] leading-none opacity-80">
                  {d.tp}/{d.total}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PerformanceCalendar({ byDate }: { byDate: DayData[] }) {
  const byDateMap = new Map(byDate.map((d) => [d.date, d]))

  const today = new Date()
  // Show last 3 months including current
  const months: { year: number; month: number }[] = []
  for (let offset = 2; offset >= 0; offset--) {
    const d = new Date(today.getFullYear(), today.getMonth() - offset, 1)
    months.push({ year: d.getFullYear(), month: d.getMonth() })
  }

  const totalDays = byDate.length
  const greenDays = byDate.filter((d) => d.tp > 0 && d.sl === 0).length
  const redDays = byDate.filter((d) => d.sl > 0 && d.tp === 0).length
  const mixedDays = byDate.filter((d) => d.tp > 0 && d.sl > 0).length

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-[#27e6a3]/30 bg-[#27e6a3]/08 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Jours verts</p>
          <p className="text-2xl font-bold text-[#27e6a3]">{greenDays}</p>
          <p className="text-xs text-muted-foreground">100% TP</p>
        </div>
        <div className="rounded-lg border border-[#ff4d6d]/30 bg-[#ff4d6d]/08 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Jours rouges</p>
          <p className="text-2xl font-bold text-[#ff4d6d]">{redDays}</p>
          <p className="text-xs text-muted-foreground">100% SL</p>
        </div>
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/08 px-3 py-2 text-center">
          <p className="text-xs text-muted-foreground">Jours mixtes</p>
          <p className="text-2xl font-bold text-amber-400">{mixedDays}</p>
          <p className="text-xs text-muted-foreground">TP + SL</p>
        </div>
      </div>

      {totalDays === 0 ? (
        <p className="text-center text-xs text-muted-foreground py-8">
          Aucun trade dans le journal
        </p>
      ) : (
        /* 3-month calendar grid */
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {months.map(({ year, month }) => (
            <CalendarMonth
              key={`${year}-${month}`}
              year={year}
              month={month}
              byDateMap={byDateMap}
            />
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(39,230,163,0.28)" }} />
          Jour vert (TP only)
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(255,77,109,0.28)" }} />
          Jour rouge (SL only)
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(245,158,11,0.28)" }} />
          Jour mixte
        </div>
        <div className="ml-auto text-muted-foreground/60">
          Chiffre = TP / total trades ce jour
        </div>
      </div>
    </div>
  )
}

export default function AnalyticsPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [tab, setTab] = useState<"stats" | "calendar">("stats")

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted) return
    fetch("/api/analytics")
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login"
          return
        }
        const json = await res.json()
        setData(json)
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [mounted])

  const curveColor = (() => {
    if (!data || data.capitalCurve.length < 2) return "#22d3ee"
    const last = data.capitalCurve[data.capitalCurve.length - 1].equity
    return last >= 10000 ? "#27e6a3" : "#ff4d6d"
  })()

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Edge Analyzer"
        subtitle="Performance & statistiques"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data || data.total === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
            <BarChart2 className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium text-muted-foreground">
              Aucun trade décidé dans le journal
            </p>
            <p className="text-xs text-muted-foreground/70">
              Mets à jour le résultat de tes setups (TP / SL) dans le DR+SMT Tracker
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tab buttons */}
            <div className="flex gap-2">
              {(["stats", "calendar"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                    tab === t
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                  }`}
                >
                  {t === "stats" ? (
                    <><BarChart2 className="h-3.5 w-3.5" /> Statistiques</>
                  ) : (
                    <><CalendarDays className="h-3.5 w-3.5" /> Calendrier</>
                  )}
                </button>
              ))}
            </div>

            {tab === "calendar" ? (
              <PerformanceCalendar byDate={data.byDate ?? []} />
            ) : (
            <>
            {/* KPI row */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4">
                  <p className="text-xs text-muted-foreground">Winrate global</p>
                  <p
                    className="mt-1 text-3xl font-bold tabular-nums"
                    style={{ color: barColor(data.winrate) }}
                  >
                    {data.winrate}%
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {data.tp} TP · {data.sl} SL
                  </p>
                </CardContent>
              </Card>

              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4">
                  <p className="text-xs text-muted-foreground">Trades décidés</p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">
                    {data.total}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    + {data.nonTeste} non testés
                  </p>
                </CardContent>
              </Card>

              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4">
                  <p className="text-xs text-muted-foreground">Avg RR (TP)</p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-[#22d3ee]">
                    {data.avgRR > 0 ? `1:${data.avgRR}` : "—"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">sur les trades gagnants</p>
                </CardContent>
              </Card>

              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4">
                  <p className="text-xs text-muted-foreground">Capital curve</p>
                  <p
                    className="mt-1 text-3xl font-bold tabular-nums"
                    style={{ color: curveColor }}
                  >
                    {data.capitalCurve.length > 0
                      ? `${((data.capitalCurve[data.capitalCurve.length - 1].equity / 10000 - 1) * 100).toFixed(1)}%`
                      : "—"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">performance composée</p>
                </CardContent>
              </Card>
            </div>

            {/* Capital curve chart */}
            {data.capitalCurve.length >= 2 && (
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <TrendingUp className="h-4 w-4 text-primary" />
                    Courbe de capital composée
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.capitalCurve} margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="curveGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={curveColor} stopOpacity={0.25} />
                            <stop offset="95%" stopColor={curveColor} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
                        <XAxis
                          dataKey="tradeNum"
                          tick={{ fontSize: 11, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          label={{ value: "Trade #", position: "insideBottomRight", offset: -4, fontSize: 11, fill: "#6b7280" }}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) =>
                            v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                          }
                        />
                        <Tooltip content={<CurveTooltip />} />
                        <Area
                          type="monotone"
                          dataKey="equity"
                          stroke={curveColor}
                          strokeWidth={2}
                          fill="url(#curveGrad)"
                          dot={false}
                          activeDot={{ r: 4, fill: curveColor }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Breakdown charts */}
            <div>
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Target className="h-4 w-4 text-primary" />
                Winrate par catégorie
              </h2>
              <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                <WinrateChart title="Par pattern" data={data.byPattern} />
                <WinrateChart title="Par session" data={data.bySession} />
                <WinrateChart title="Par type DR" data={data.byCassureDr} />
                <WinrateChart title="SMT" data={data.bySmt} />
                <WinrateChart title="Par paire" data={data.byPair} />
                <WinrateChart title="Par Risk/Reward" data={data.byRR} />
              </div>
            </div>

            {/* Legend note */}
            <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-secondary/20 p-3">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                Les statistiques excluent les trades &quot;Non testés&quot;. La courbe de capital
                est simulée avec 1% de risque par défaut si non renseigné dans le validator.{" "}
                <span style={{ color: "#27e6a3" }}>Vert ≥ 55%</span> ·{" "}
                <span style={{ color: "#22d3ee" }}>Cyan ≥ 40%</span> ·{" "}
                <span style={{ color: "#ff4d6d" }}>Rouge &lt; 40%</span>
              </p>
            </div>
            </>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
