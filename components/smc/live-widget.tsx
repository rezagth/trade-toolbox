"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, CheckCircle, Shield, XCircle, Zap } from "lucide-react"

// ─── Session helpers ──────────────────────────────────────────────────────────

type SessionStatus = { name: string; active: boolean; killzone: boolean }

function getActiveSessions(): SessionStatus[] {
  const now = new Date()
  const h = now.getUTCHours()
  const m = now.getUTCMinutes()
  const t = h * 60 + m // minutes since UTC midnight

  const sessions: SessionStatus[] = [
    { name: "London",   active: t >= 420 && t < 1020,  killzone: t >= 420 && t < 540 },
    { name: "New York", active: t >= 810 && t < 1320,  killzone: t >= 720 && t < 780 },
    { name: "Asia",     active: t >= 0   && t < 240,   killzone: t >= 0   && t < 240 },
  ]

  return sessions.filter((s) => s.active)
}

// ─── Types ────────────────────────────────────────────────────────────────────

type RiskData = {
  circuitBreaker: boolean
  dailyPnlPct: number
  weeklyPnlPct: number
  tradesToday: number
  settings: {
    maxTradesDay: number
    dailyLimitPct: number
    weeklyLimitPct: number
  }
}

type VigilanceLevel = "Maximale" | "Elevee" | "Normale"

// ─── LiveWidget ───────────────────────────────────────────────────────────────

export function LiveWidget() {
  const [risk, setRisk] = useState<RiskData | null>(null)
  const [vigilance, setVigilance] = useState<VigilanceLevel | null>(null)
  const [sessions, setSessions] = useState<SessionStatus[]>([])
  const [tick, setTick] = useState(0)

  // Refresh session every minute
  useEffect(() => {
    setSessions(getActiveSessions())
    const interval = setInterval(() => {
      setSessions(getActiveSessions())
      setTick((t) => t + 1)
    }, 60_000)
    return () => clearInterval(interval)
  }, [])

  // Fetch risk manager data
  useEffect(() => {
    fetch("/api/risk-manager")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return
        setRisk({
          circuitBreaker: data.breaker?.active ?? false,
          dailyPnlPct: data.today?.pnlPct ?? 0,
          weeklyPnlPct: data.week?.pnlPct ?? 0,
          tradesToday: data.today?.trades ?? 0,
          settings: {
            maxTradesDay: data.settings?.maxTradesDay ?? 3,
            dailyLimitPct: data.settings?.dailyLimitPct ?? 2,
            weeklyLimitPct: data.settings?.weeklyLimitPct ?? 5,
          },
        })
      })
      .catch(() => {})
  }, [tick])

  // Fetch vigilance from daily report
  useEffect(() => {
    fetch("/api/daily-report")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.vigilance) setVigilance(data.vigilance as VigilanceLevel)
      })
      .catch(() => {})
  }, [])

  const vigilanceColor: Record<VigilanceLevel, string> = {
    Normale: "#27e6a3",
    Elevee: "#f59e0b",
    Maximale: "#ff4d6d",
  }

  const pnlColor = (v: number) => (v > 0 ? "#27e6a3" : v < 0 ? "#ff4d6d" : "#9ca3af")

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {/* Sessions */}
      <div className="rounded-xl border border-border/60 bg-secondary/20 px-4 py-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Sessions actives
        </p>
        <div className="flex flex-wrap gap-1.5">
          {sessions.length > 0 ? (
            sessions.map((s) => (
              <span
                key={s.name}
                className="rounded-md px-2 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: s.killzone ? "#22d3ee20" : "#27e6a320",
                  color: s.killzone ? "#22d3ee" : "#27e6a3",
                  border: `1px solid ${s.killzone ? "#22d3ee40" : "#27e6a340"}`,
                }}
              >
                {s.name} {s.killzone ? "KZ" : ""}
              </span>
            ))
          ) : (
            <span className="text-xs text-muted-foreground">Hors session</span>
          )}
        </div>
      </div>

      {/* Vigilance */}
      <div className="rounded-xl border border-border/60 bg-secondary/20 px-4 py-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Vigilance news
        </p>
        {vigilance ? (
          <div className="flex items-center gap-2">
            {vigilance === "Maximale" ? (
              <AlertTriangle className="h-4 w-4" style={{ color: vigilanceColor[vigilance] }} />
            ) : vigilance === "Elevee" ? (
              <Zap className="h-4 w-4" style={{ color: vigilanceColor[vigilance] }} />
            ) : (
              <CheckCircle className="h-4 w-4" style={{ color: vigilanceColor[vigilance] }} />
            )}
            <span className="text-sm font-semibold" style={{ color: vigilanceColor[vigilance] }}>
              {vigilance}
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </div>

      {/* P&L */}
      <div className="rounded-xl border border-border/60 bg-secondary/20 px-4 py-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          P&L jour / semaine
        </p>
        {risk ? (
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold font-mono tabular-nums" style={{ color: pnlColor(risk.dailyPnlPct) }}>
              {risk.dailyPnlPct > 0 ? "+" : ""}
              {risk.dailyPnlPct.toFixed(2)}%
            </span>
            <span className="text-xs text-muted-foreground">/</span>
            <span className="text-xs font-mono tabular-nums" style={{ color: pnlColor(risk.weeklyPnlPct) }}>
              {risk.weeklyPnlPct > 0 ? "+" : ""}
              {risk.weeklyPnlPct.toFixed(2)}%
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </div>

      {/* Circuit breaker */}
      <div
        className="rounded-xl border px-4 py-3"
        style={{
          borderColor: risk?.circuitBreaker ? "#ff4d6d60" : "#27e6a340",
          backgroundColor: risk?.circuitBreaker ? "#ff4d6d08" : "#27e6a308",
        }}
      >
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Circuit breaker
        </p>
        {risk ? (
          <div className="flex items-center gap-2">
            {risk.circuitBreaker ? (
              <>
                <XCircle className="h-4 w-4 text-[#ff4d6d]" />
                <span className="text-sm font-semibold text-[#ff4d6d]">ARRÊT — limite atteinte</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4 text-[#27e6a3]" />
                <span className="text-xs text-muted-foreground">
                  {risk.tradesToday}/{risk.settings.maxTradesDay} trades · {Math.abs(risk.dailyPnlPct).toFixed(2)}% / {risk.settings.dailyLimitPct}% limite
                </span>
              </>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </div>
    </div>
  )
}
