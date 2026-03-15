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
import { BarChart2, Target, TrendingUp, HelpCircle, CalendarDays, Clock, Shield } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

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

type HourData = {
  hour: number
  label: string
  tp: number
  sl: number
  total: number
  winrate: number
}

type MonthData = {
  month: string
  tp: number
  sl: number
  total: number
  winrate: number
  pnlR: number
}

type DisciplineData = {
  avgTradesPerDay: number
  maxTradesInDay: number
  overtradingDays: number
  maxConsecutiveLosses: number
  maxConsecutiveWins: number
  planRespectedRate: number | null
  avgEntryQuality: number | null
  totalWithPostMortem: number
}

type AnalyticsData = {
  total: number
  tp: number
  sl: number
  nonTeste: number
  winrate: number
  avgRR: number
  profitFactor: number | null
  expectancy: number
  startingBalance: number
  byPattern: BreakdownItem[]
  bySession: BreakdownItem[]
  byCassureDr: BreakdownItem[]
  bySmt: BreakdownItem[]
  byPair: BreakdownItem[]
  byRR: BreakdownItem[]
  byTag: BreakdownItem[]
  byPlaybook: BreakdownItem[]
  capitalCurve: Array<{ date: string; equity: number; tradeNum: number }>
  byDate: DayData[]
  byHour: HourData[]
  byMonth: MonthData[]
  discipline: DisciplineData
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function barColor(winrate: number) {
  if (winrate >= 55) return "#27e6a3"
  if (winrate >= 40) return "#22d3ee"
  return "#ff4d6d"
}

// ─── Tooltips ─────────────────────────────────────────────────────────────────

function WinrateTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: BreakdownItem }> }) {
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

function CurveTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { date: string; equity: number; tradeNum: number } }> }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="text-muted-foreground">{d.date}</p>
      <p className="font-bold text-[#22d3ee]">{d.equity.toLocaleString("fr-FR", { maximumFractionDigits: 0 })}</p>
      <p className="text-muted-foreground">Trade #{d.tradeNum}</p>
    </div>
  )
}

function HourTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: HourData }> }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{d.label} UTC</p>
      <p className="text-[#27e6a3]">TP : {d.tp}</p>
      <p className="text-[#ff4d6d]">SL : {d.sl}</p>
      <p className="text-muted-foreground">Total : {d.total}</p>
      {d.total > 0 && <p className="mt-1 font-bold" style={{ color: barColor(d.winrate) }}>Winrate : {d.winrate}%</p>}
    </div>
  )
}

function MonthTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: MonthData }> }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-border bg-card p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-foreground">{d.month}</p>
      <p className="text-[#27e6a3]">TP : {d.tp}</p>
      <p className="text-[#ff4d6d]">SL : {d.sl}</p>
      <p className="text-muted-foreground">Winrate : {d.winrate}%</p>
      <p className="mt-1 font-bold" style={{ color: d.pnlR >= 0 ? "#27e6a3" : "#ff4d6d" }}>
        P&L R : {d.pnlR >= 0 ? "+" : ""}{d.pnlR}R
      </p>
    </div>
  )
}

// ─── WinrateChart ─────────────────────────────────────────────────────────────

function WinrateChart({ title, data }: { title: string; data: BreakdownItem[] }) {
  if (data.length === 0) {
    return (
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle></CardHeader>
        <CardContent><p className="text-xs text-muted-foreground">Données insuffisantes</p></CardContent>
      </Card>
    )
  }
  const sorted = [...data].sort((a, b) => b.winrate - a.winrate)
  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle></CardHeader>
      <CardContent>
        <div style={{ height: Math.max(120, sorted.length * 44) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sorted} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="key" width={110} tick={{ fontSize: 11, fill: "#9ca3af" }} axisLine={false} tickLine={false} />
              <Tooltip content={<WinrateTooltip />} cursor={{ fill: "#1f2430" }} />
              <Bar dataKey="winrate" radius={[0, 4, 4, 0]} label={{ position: "right", fontSize: 11, fill: "#9ca3af", formatter: (v: number) => `${v}%` }}>
                {sorted.map((entry, i) => <Cell key={i} fill={barColor(entry.winrate)} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Calendar ─────────────────────────────────────────────────────────────────

const MONTH_NAMES = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"]
const DAY_LABELS = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"]

function dayColor(d: DayData | undefined) {
  if (!d) return { bg: "transparent", text: "#374151" }
  if (d.sl === 0) return { bg: "rgba(39,230,163,0.28)", text: "#27e6a3" }
  if (d.tp === 0) return { bg: "rgba(255,77,109,0.28)", text: "#ff4d6d" }
  return { bg: "rgba(245,158,11,0.28)", text: "#f59e0b" }
}

function CalendarMonth({ year, month, byDateMap }: { year: number; month: number; byDateMap: Map<string, DayData> }) {
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const cells: (number | null)[] = []
  for (let i = 0; i < offset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)
  const todayStr = new Date().toISOString().split("T")[0]
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">{MONTH_NAMES[month]} {year}</p>
      <div className="grid grid-cols-7 gap-0.5">
        {DAY_LABELS.map((d) => <div key={d} className="py-0.5 text-center text-[10px] text-muted-foreground">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={i} />
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
          const d = byDateMap.get(dateStr)
          const { bg, text } = dayColor(d)
          return (
            <div key={i} className={`flex aspect-square flex-col items-center justify-center rounded text-[10px] font-semibold select-none ${dateStr === todayStr ? "ring-1 ring-primary" : ""}`}
              style={{ backgroundColor: bg, color: d ? text : "#4b5563" }}
              title={d ? `${d.tp} TP · ${d.sl} SL · ${d.winrate}%` : dateStr}>
              {day}
              {d && <span className="text-[8px] leading-none opacity-80">{d.tp}/{d.total}</span>}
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
  const months = Array.from({ length: 3 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (2 - i), 1)
    return { year: d.getFullYear(), month: d.getMonth() }
  })
  const greenDays = byDate.filter((d) => d.tp > 0 && d.sl === 0).length
  const redDays = byDate.filter((d) => d.sl > 0 && d.tp === 0).length
  const mixedDays = byDate.filter((d) => d.tp > 0 && d.sl > 0).length
  return (
    <div className="space-y-5">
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
      {byDate.length === 0 ? (
        <p className="text-center text-xs text-muted-foreground py-8">Aucun trade dans le journal</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {months.map(({ year, month }) => <CalendarMonth key={`${year}-${month}`} year={year} month={month} byDateMap={byDateMap} />)}
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5"><div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(39,230,163,0.28)" }} />Jour vert (TP only)</div>
        <div className="flex items-center gap-1.5"><div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(255,77,109,0.28)" }} />Jour rouge (SL only)</div>
        <div className="flex items-center gap-1.5"><div className="h-3 w-3 rounded" style={{ backgroundColor: "rgba(245,158,11,0.28)" }} />Jour mixte</div>
        <div className="ml-auto text-muted-foreground/60">Chiffre = TP / total trades ce jour</div>
      </div>
    </div>
  )
}

// ─── Heatmap Heure ────────────────────────────────────────────────────────────

// ICT session bands for background highlighting
const SESSION_BANDS = [
  { start: 0,  end: 4,  label: "Asian KZ",      color: "rgba(139,92,246,0.08)" },
  { start: 7,  end: 9,  label: "London KZ",      color: "rgba(34,211,238,0.10)" },
  { start: 7,  end: 17, label: "London",          color: "rgba(34,211,238,0.04)" },
  { start: 12, end: 13, label: "NY Open KZ",      color: "rgba(255,165,0,0.10)" },
  { start: 13, end: 22, label: "New York",         color: "rgba(255,165,0,0.04)" },
  { start: 15, end: 16, label: "London Close KZ", color: "rgba(255,77,109,0.08)" },
]

function HourHeatmap({ byHour }: { byHour: HourData[] }) {
  const maxTotal = Math.max(...byHour.map((h) => h.total), 1)
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">Winrate par heure d&apos;entrée UTC — taille des barres = volume de trades</p>

      {/* Bar chart */}
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Winrate par heure UTC
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byHour} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#6b7280" }} axisLine={false} tickLine={false} interval={1} />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                <Tooltip content={<HourTooltip />} cursor={{ fill: "#1f2430" }} />
                <Bar dataKey="winrate" radius={[3, 3, 0, 0]}>
                  {byHour.map((entry, i) => (
                    <Cell key={i} fill={entry.total === 0 ? "#1f2430" : barColor(entry.winrate)} fillOpacity={entry.total === 0 ? 0.3 : 0.5 + (entry.total / maxTotal) * 0.5} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Grid heatmap */}
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">Grille heatmap (0–23h UTC)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-12 gap-1">
            {byHour.map((h) => {
              const band = SESSION_BANDS.find((b) => h.hour >= b.start && h.hour < b.end)
              return (
                <div key={h.hour} title={h.total > 0 ? `${h.label} · ${h.tp}TP / ${h.sl}SL · ${h.winrate}%` : `${h.label} · aucun trade`}
                  className="flex flex-col items-center justify-center rounded aspect-square text-[9px] font-semibold cursor-default transition-all hover:ring-1 hover:ring-primary/40"
                  style={{
                    backgroundColor: h.total === 0 ? "rgba(31,36,48,0.6)" : `${barColor(h.winrate)}25`,
                    border: `1px solid ${h.total === 0 ? "rgba(55,65,81,0.3)" : barColor(h.winrate) + "50"}`,
                    boxShadow: band && h.total > 0 ? `0 0 6px ${barColor(h.winrate)}30` : undefined,
                  }}>
                  <span className="text-[8px] text-muted-foreground/60">{h.hour}h</span>
                  {h.total > 0 ? (
                    <span style={{ color: barColor(h.winrate) }}>{h.winrate}%</span>
                  ) : (
                    <span className="text-muted-foreground/30">—</span>
                  )}
                  {h.total > 0 && <span className="text-[7px] text-muted-foreground/50">{h.total}T</span>}
                </div>
              )
            })}
          </div>
          {/* Session legend */}
          <div className="mt-3 flex flex-wrap gap-3 text-[10px] text-muted-foreground">
            {[{ label: "Asian KZ", color: "#8b5cf6" }, { label: "London KZ", color: "#22d3ee" }, { label: "NY Open KZ", color: "#ffa500" }, { label: "London Close KZ", color: "#ff4d6d" }].map((s) => (
              <div key={s.label} className="flex items-center gap-1">
                <div className="h-2 w-2 rounded" style={{ backgroundColor: s.color + "40", border: `1px solid ${s.color}50` }} />
                {s.label}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Best / worst hours */}
      {byHour.some((h) => h.total >= 2) && (
        <div className="grid grid-cols-2 gap-3">
          {["best", "worst"].map((type) => {
            const sorted = byHour.filter((h) => h.total >= 2).sort((a, b) => type === "best" ? b.winrate - a.winrate : a.winrate - b.winrate)
            const top3 = sorted.slice(0, 3)
            const isGood = type === "best"
            return (
              <Card key={type} className="card-elevated border-border/80">
                <CardHeader className="pb-1">
                  <CardTitle className="text-xs font-semibold" style={{ color: isGood ? "#27e6a3" : "#ff4d6d" }}>
                    {isGood ? "Meilleures heures" : "Heures à éviter"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  {top3.map((h) => (
                    <div key={h.hour} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-muted-foreground">{h.label} UTC</span>
                      <span className="font-bold" style={{ color: barColor(h.winrate) }}>{h.winrate}% ({h.total}T)</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Performance Mensuelle ────────────────────────────────────────────────────

function MonthlyPerf({ byMonth }: { byMonth: MonthData[] }) {
  const totalPnlR = byMonth.reduce((s, m) => s + m.pnlR, 0)
  const bestMonth = byMonth.length > 0 ? byMonth.reduce((best, m) => m.pnlR > best.pnlR ? m : best) : null
  const worstMonth = byMonth.length > 0 ? byMonth.reduce((worst, m) => m.pnlR < worst.pnlR ? m : worst) : null

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-border/60 bg-secondary/20 px-3 py-2.5 text-center">
          <p className="text-xs text-muted-foreground">P&L total (R)</p>
          <p className="text-2xl font-bold tabular-nums" style={{ color: totalPnlR >= 0 ? "#27e6a3" : "#ff4d6d" }}>
            {totalPnlR >= 0 ? "+" : ""}{totalPnlR.toFixed(2)}R
          </p>
        </div>
        <div className="rounded-lg border border-[#27e6a3]/30 bg-[#27e6a3]/08 px-3 py-2.5 text-center">
          <p className="text-xs text-muted-foreground">Meilleur mois</p>
          <p className="text-sm font-bold text-[#27e6a3]">{bestMonth ? `+${bestMonth.pnlR.toFixed(1)}R` : "—"}</p>
          <p className="text-[10px] text-muted-foreground">{bestMonth?.month ?? ""}</p>
        </div>
        <div className="rounded-lg border border-[#ff4d6d]/30 bg-[#ff4d6d]/08 px-3 py-2.5 text-center">
          <p className="text-xs text-muted-foreground">Pire mois</p>
          <p className="text-sm font-bold text-[#ff4d6d]">{worstMonth ? `${worstMonth.pnlR.toFixed(1)}R` : "—"}</p>
          <p className="text-[10px] text-muted-foreground">{worstMonth?.month ?? ""}</p>
        </div>
      </div>

      {/* P&L mensuel chart */}
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground">P&L mensuel (en R)</CardTitle>
        </CardHeader>
        <CardContent>
          {byMonth.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Données insuffisantes</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMonth} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#6b7280" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}R`} />
                  <Tooltip content={<MonthTooltip />} cursor={{ fill: "#1f2430" }} />
                  <Bar dataKey="pnlR" radius={[4, 4, 0, 0]}>
                    {byMonth.map((m, i) => <Cell key={i} fill={m.pnlR >= 0 ? "#27e6a3" : "#ff4d6d"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Monthly table */}
      {byMonth.length > 0 && (
        <Card className="card-elevated border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-foreground">Détail par mois</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/50 text-muted-foreground">
                    <th className="pb-2 text-left font-medium">Mois</th>
                    <th className="pb-2 text-center font-medium">Trades</th>
                    <th className="pb-2 text-center font-medium">TP</th>
                    <th className="pb-2 text-center font-medium">SL</th>
                    <th className="pb-2 text-center font-medium">Winrate</th>
                    <th className="pb-2 text-right font-medium">P&L (R)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {[...byMonth].reverse().map((m) => (
                    <tr key={m.month} className="hover:bg-secondary/10 transition-colors">
                      <td className="py-1.5 font-mono text-foreground/80">{m.month}</td>
                      <td className="py-1.5 text-center text-muted-foreground">{m.total}</td>
                      <td className="py-1.5 text-center text-[#27e6a3]">{m.tp}</td>
                      <td className="py-1.5 text-center text-[#ff4d6d]">{m.sl}</td>
                      <td className="py-1.5 text-center font-semibold" style={{ color: barColor(m.winrate) }}>{m.winrate}%</td>
                      <td className="py-1.5 text-right font-bold" style={{ color: m.pnlR >= 0 ? "#27e6a3" : "#ff4d6d" }}>
                        {m.pnlR >= 0 ? "+" : ""}{m.pnlR.toFixed(2)}R
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ─── Discipline ───────────────────────────────────────────────────────────────

function DisciplinePanel({ d }: { d: DisciplineData }) {
  const metrics = [
    { label: "Trades / jour (moy.)", value: d.avgTradesPerDay, unit: "T", warn: d.avgTradesPerDay > 3 },
    { label: "Max trades un jour", value: d.maxTradesInDay, unit: "T", warn: d.maxTradesInDay > 4 },
    { label: "Jours sur-tradés (>3T)", value: d.overtradingDays, unit: "j", warn: d.overtradingDays > 0 },
    { label: "Série perte max", value: d.maxConsecutiveLosses, unit: "SL", warn: d.maxConsecutiveLosses >= 3 },
    { label: "Série gagne max", value: d.maxConsecutiveWins, unit: "TP", warn: false },
  ]

  return (
    <div className="space-y-4">
      {/* Core metrics grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map((m) => (
          <div key={m.label} className={`rounded-lg border px-3 py-3 text-center ${m.warn ? "border-[#ff4d6d]/40 bg-[#ff4d6d]/06" : "border-border/60 bg-secondary/20"}`}>
            <p className="text-[10px] text-muted-foreground leading-tight mb-1">{m.label}</p>
            <p className={`text-2xl font-bold tabular-nums ${m.warn ? "text-[#ff4d6d]" : "text-foreground"}`}>
              {m.value}
            </p>
            <p className="text-[10px] text-muted-foreground">{m.unit}</p>
          </div>
        ))}
      </div>

      {/* Post-mortem metrics */}
      <Card className="card-elevated border-border/80">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            Post-mortem & qualité d&apos;entrée
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {d.totalWithPostMortem === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              Aucun post-mortem renseigné — complète tes trades dans le Tracker pour débloquer ces métriques.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Plan respecté</p>
                {d.planRespectedRate !== null ? (
                  <>
                    <div className="flex items-end gap-2">
                      <p className="text-3xl font-bold tabular-nums" style={{ color: d.planRespectedRate >= 70 ? "#27e6a3" : d.planRespectedRate >= 50 ? "#22d3ee" : "#ff4d6d" }}>
                        {d.planRespectedRate}%
                      </p>
                    </div>
                    <div className="h-1.5 rounded-full bg-border/40">
                      <div className="h-full rounded-full transition-all" style={{ width: `${d.planRespectedRate}%`, backgroundColor: d.planRespectedRate >= 70 ? "#27e6a3" : d.planRespectedRate >= 50 ? "#22d3ee" : "#ff4d6d" }} />
                    </div>
                    <p className="text-[10px] text-muted-foreground">{d.totalWithPostMortem} trades analysés</p>
                  </>
                ) : <p className="text-sm text-muted-foreground">—</p>}
              </div>

              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Qualité d&apos;entrée (/ 5)</p>
                {d.avgEntryQuality !== null ? (
                  <>
                    <p className="text-3xl font-bold tabular-nums" style={{ color: d.avgEntryQuality >= 4 ? "#27e6a3" : d.avgEntryQuality >= 3 ? "#22d3ee" : "#ff4d6d" }}>
                      {d.avgEntryQuality.toFixed(1)}
                    </p>
                    <div className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <div key={star} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: star <= Math.round(d.avgEntryQuality ?? 0) ? "#22d3ee" : "#1f2430" }} />
                      ))}
                    </div>
                  </>
                ) : <p className="text-sm text-muted-foreground">—</p>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Warnings */}
      {(d.overtradingDays > 0 || d.maxConsecutiveLosses >= 3) && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/06 p-4 space-y-2">
          <p className="text-xs font-semibold text-amber-400">Points de vigilance</p>
          {d.overtradingDays > 0 && (
            <p className="text-xs text-muted-foreground">
              • {d.overtradingDays} jour{d.overtradingDays > 1 ? "s" : ""} avec plus de 3 trades — risque de sur-trading, considère un circuit breaker journalier.
            </p>
          )}
          {d.maxConsecutiveLosses >= 3 && (
            <p className="text-xs text-muted-foreground">
              • Série de {d.maxConsecutiveLosses} pertes consécutives détectée — règle des 3 SL : pause obligatoire pour reprendre objectivité.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type TabKey = "stats" | "calendar" | "heatmap" | "mensuel" | "discipline"

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "stats",      label: "Statistiques",  icon: <BarChart2 className="h-3.5 w-3.5" /> },
  { key: "calendar",   label: "Calendrier",    icon: <CalendarDays className="h-3.5 w-3.5" /> },
  { key: "heatmap",    label: "Heatmap heure", icon: <Clock className="h-3.5 w-3.5" /> },
  { key: "mensuel",    label: "Mensuel",       icon: <TrendingUp className="h-3.5 w-3.5" /> },
  { key: "discipline", label: "Discipline",    icon: <Shield className="h-3.5 w-3.5" /> },
]

export default function AnalyticsPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [tab, setTab] = useState<TabKey>("stats")

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!mounted) return
    fetch("/api/analytics")
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [mounted])

  const curveColor = (() => {
    if (!data || data.capitalCurve.length < 2) return "#22d3ee"
    return data.capitalCurve[data.capitalCurve.length - 1].equity >= (data.startingBalance ?? 10000) ? "#27e6a3" : "#ff4d6d"
  })()

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header title="Edge Analyzer" subtitle="Performance & statistiques" showBack showNewSetup={false} />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data || data.total === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
            <BarChart2 className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium text-muted-foreground">Aucun trade décidé dans le journal</p>
            <p className="text-xs text-muted-foreground/70">Mets à jour le résultat de tes setups (TP / SL) dans le DR+SMT Tracker</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tab buttons */}
            <div className="flex flex-wrap gap-2">
              {TABS.map(({ key, label, icon }) => (
                <button key={key} onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${tab === key ? "border-primary bg-primary/15 text-primary" : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"}`}>
                  {icon} {label}
                </button>
              ))}
            </div>

            {/* ── Statistiques ── */}
            {tab === "stats" && (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Winrate global</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums" style={{ color: barColor(data.winrate) }}>{data.winrate}%</p>
                    <p className="mt-1 text-xs text-muted-foreground">{data.tp} TP · {data.sl} SL</p>
                  </CardContent></Card>
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Trades décidés</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums text-foreground">{data.total}</p>
                    <p className="mt-1 text-xs text-muted-foreground">+ {data.nonTeste} non testés</p>
                  </CardContent></Card>
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Avg RR (TP)</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums text-[#22d3ee]">{data.avgRR > 0 ? `1:${data.avgRR}` : "—"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">sur les trades gagnants</p>
                  </CardContent></Card>
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Capital curve</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums" style={{ color: curveColor }}>
                      {data.capitalCurve.length > 0 ? `${((data.capitalCurve[data.capitalCurve.length - 1].equity / (data.startingBalance ?? 10000) - 1) * 100).toFixed(1)}%` : "—"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">performance composée</p>
                  </CardContent></Card>
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Profit Factor</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums" style={{ color: data.profitFactor === null ? "#9ca3af" : data.profitFactor > 1.5 ? "#27e6a3" : data.profitFactor >= 1.0 ? "#f59e0b" : "#ff4d6d" }}>
                      {data.profitFactor !== null ? data.profitFactor.toFixed(2) : "—"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">gains totaux / pertes</p>
                  </CardContent></Card>
                  <Card className="card-elevated border-border/80"><CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground">Espérance (R)</p>
                    <p className="mt-1 text-3xl font-bold tabular-nums" style={{ color: data.expectancy >= 0 ? "#27e6a3" : "#ff4d6d" }}>
                      {data.expectancy >= 0 ? "+" : ""}{data.expectancy.toFixed(2)}R
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">par trade en moyenne</p>
                  </CardContent></Card>
                </div>

                {data.capitalCurve.length >= 2 && (
                  <Card className="card-elevated border-border/80">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <TrendingUp className="h-4 w-4 text-primary" /> Courbe de capital composée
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
                            <XAxis dataKey="tradeNum" tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} label={{ value: "Trade #", position: "insideBottomRight", offset: -4, fontSize: 11, fill: "#6b7280" }} />
                            <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} axisLine={false} tickLine={false} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)} />
                            <Tooltip content={<CurveTooltip />} />
                            <Area type="monotone" dataKey="equity" stroke={curveColor} strokeWidth={2} fill="url(#curveGrad)" dot={false} activeDot={{ r: 4, fill: curveColor }} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}

                <div>
                  <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Target className="h-4 w-4 text-primary" /> Winrate par catégorie
                  </h2>
                  <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    <WinrateChart title="Par pattern" data={data.byPattern} />
                    <WinrateChart title="Par session" data={data.bySession} />
                    <WinrateChart title="Par type DR" data={data.byCassureDr} />
                    <WinrateChart title="SMT" data={data.bySmt} />
                    <WinrateChart title="Par paire" data={data.byPair} />
                    <WinrateChart title="Par Risk/Reward" data={data.byRR} />
                    {(data.byTag ?? []).filter((t) => t.key !== "Sans tag").length > 0 && (
                      <WinrateChart title="Par tag" data={(data.byTag ?? []).filter((t) => t.key !== "Sans tag")} />
                    )}
                    {(data.byPlaybook ?? []).length > 0 && (
                      <WinrateChart title="Par playbook" data={data.byPlaybook} />
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-border/50 bg-secondary/20 p-3">
                  <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <p className="text-xs text-muted-foreground">
                    Statistiques excluant les trades &quot;Non testés&quot;. Courbe simulée avec 1% de risque par défaut.{" "}
                    <span style={{ color: "#27e6a3" }}>Vert ≥ 55%</span> ·{" "}
                    <span style={{ color: "#22d3ee" }}>Cyan ≥ 40%</span> ·{" "}
                    <span style={{ color: "#ff4d6d" }}>Rouge &lt; 40%</span>
                  </p>
                </div>
              </>
            )}

            {tab === "calendar" && <PerformanceCalendar byDate={data.byDate ?? []} />}
            {tab === "heatmap" && <HourHeatmap byHour={data.byHour ?? []} />}
            {tab === "mensuel" && <MonthlyPerf byMonth={data.byMonth ?? []} />}
            {tab === "discipline" && <DisciplinePanel d={data.discipline ?? { avgTradesPerDay: 0, maxTradesInDay: 0, overtradingDays: 0, maxConsecutiveLosses: 0, maxConsecutiveWins: 0, planRespectedRate: null, avgEntryQuality: null, totalWithPostMortem: 0 }} />}
          </div>
        )}
      </main>
    </div>
  )
}
