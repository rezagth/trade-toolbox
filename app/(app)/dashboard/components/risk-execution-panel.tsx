"use client"

import { RiskData } from "@/lib/dashboard-types"
import { AlertTriangle, Shield, Calculator, Target, ChevronRight, TrendingUp, TrendingDown, Minus, Activity, Zap } from "lucide-react"
import Link from "next/link"

interface RiskExecutionPanelProps {
  risk: RiskData
}

function formatPnl(pct: number): string {
  return `${pct > 0 ? "+" : ""}${pct.toFixed(2)}%`
}

function formatR(r: number): string {
  return `${r > 0 ? "+" : ""}${r.toFixed(1)}R`
}

export function RiskExecutionPanel({ risk }: RiskExecutionPanelProps) {
  const dailyPnl = risk.today.pnlPct
  const weeklyPnl = risk.week.pnlPct
  const isProfit = dailyPnl > 0
  const isLoss = dailyPnl < 0

  const severityConfig = {
    critical: {
      gradient: "from-red-500/20 via-red-500/10 to-transparent",
      border: "border-red-500/50",
      glow: "shadow-[0_0_60px_rgba(255,77,109,0.4)]",
      text: "text-red-400",
      bg: "bg-red-500",
    },
    warning: {
      gradient: "from-amber-500/20 via-amber-500/10 to-transparent",
      border: "border-amber-500/50",
      glow: "shadow-[0_0_40px_rgba(245,158,11,0.3)]",
      text: "text-amber-400",
      bg: "bg-amber-500",
    },
    none: {
      gradient: "from-emerald-500/10 via-transparent to-transparent",
      border: "border-emerald-500/30",
      glow: "",
      text: "text-emerald-400",
      bg: "bg-emerald-500",
    },
  }

  const sev = severityConfig[risk.breaker.severity]

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${sev.border} ${sev.glow} bg-gradient-to-br ${sev.gradient} backdrop-blur-sm`}>
      {/* Background pulse for breaker */}
      {risk.breaker.active && (
        <div className="absolute inset-0 bg-red-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${risk.breaker.active ? "bg-red-500/20 border-2 border-red-500/50" : "bg-emerald-500/20 border-2 border-emerald-500/30"}`}>
              <Shield className={`h-5 w-5 ${risk.breaker.active ? "text-red-400" : "text-emerald-400"}`} />
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">RISK MANAGER</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Contrôle du risque</p>
            </div>
          </div>
          {risk.breaker.active && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/20 border border-red-500/50 animate-pulse">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <span className="text-xs font-black text-red-400">BREAKER</span>
            </div>
          )}
        </div>

        {/* Breaker status - prominent warning */}
        {risk.breaker.active && (
          <div className="mb-4 p-4 rounded-xl bg-red-500/10 border-2 border-red-500/50 animate-pulse">
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center h-12 w-12 rounded-full bg-red-500/20">
                <AlertTriangle className="h-6 w-6 text-red-400" />
              </div>
              <div className="flex-1">
                <p className="text-lg font-black text-red-400">CIRCUIT BREAKER ACTIF</p>
                <p className="text-sm text-red-300/80 mt-1">Trading interdit jusqu'à résolution</p>
                {risk.breaker.reasons.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {risk.breaker.reasons.map((reason, i) => (
                      <li key={i} className="text-xs text-red-300/70 flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                        {reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Giant P&L display */}
        <div className="mb-4 p-4 rounded-xl bg-black/20 border border-white/10">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-2">P&L Aujourd'hui</p>
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2">
              <span
                className="font-mono text-5xl font-black tabular-nums"
                style={{ color: isProfit ? "#27e6a3" : isLoss ? "#ff4d6d" : "#9ca3af" }}
              >
                {dailyPnl > 0 ? "+" : ""}{dailyPnl.toFixed(2)}
              </span>
              <span className="text-2xl font-bold text-white/50">%</span>
            </div>
            <div className="flex flex-col items-center">
              {isProfit && <TrendingUp className="h-10 w-10 text-emerald-400" />}
              {isLoss && <TrendingDown className="h-10 w-10 text-red-400" />}
              {!isProfit && !isLoss && <Minus className="h-10 w-10 text-slate-400" />}
              {risk.today.pnlR !== 0 && (
                <span
                  className="text-sm font-bold mt-1"
                  style={{ color: risk.today.pnlR > 0 ? "#27e6a3" : risk.today.pnlR < 0 ? "#ff4d6d" : "#9ca3af" }}
                >
                  {formatR(risk.today.pnlR)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Limits meters */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {/* Daily limit */}
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Limite Jour</span>
              <span
                className="text-lg font-black tabular-nums"
                style={{
                  color: risk.today.limitUsedPct >= 100 ? "#ff4d6d" : risk.today.limitUsedPct >= 80 ? "#f59e0b" : "#27e6a3"
                }}
              >
                {Math.round(risk.today.limitUsedPct)}%
              </span>
            </div>
            {/* Circular progress */}
            <div className="relative h-16 w-16 mx-auto">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="4" className="text-white/10" />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(100, risk.today.limitUsedPct) * 0.88} 100`}
                  style={{
                    stroke: risk.today.limitUsedPct >= 100 ? "#ff4d6d" : risk.today.limitUsedPct >= 80 ? "#f59e0b" : "#27e6a3"
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <Activity className="h-5 w-5 text-muted-foreground/50" />
              </div>
            </div>
            <div className="mt-2 text-center">
              <span className="text-xs font-mono font-bold text-white/70">
                {risk.today.trades}/{risk.settings.maxTradesPerDay} trades
              </span>
            </div>
          </div>

          {/* Weekly limit */}
          <div className="p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Limite Semaine</span>
              <span
                className="text-lg font-black tabular-nums"
                style={{
                  color: risk.week.limitUsedPct >= 100 ? "#ff4d6d" : risk.week.limitUsedPct >= 80 ? "#f59e0b" : "#27e6a3"
                }}
              >
                {Math.round(risk.week.limitUsedPct)}%
              </span>
            </div>
            {/* Circular progress */}
            <div className="relative h-16 w-16 mx-auto">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="4" className="text-white/10" />
                <circle
                  cx="18"
                  cy="18"
                  r="14"
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(100, risk.week.limitUsedPct) * 0.88} 100`}
                  style={{
                    stroke: risk.week.limitUsedPct >= 100 ? "#ff4d6d" : risk.week.limitUsedPct >= 80 ? "#f59e0b" : "#27e6a3"
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <Activity className="h-5 w-5 text-muted-foreground/50" />
              </div>
            </div>
            <div className="mt-2 text-center">
              <span
                className="text-sm font-mono font-bold"
                style={{ color: weeklyPnl > 0 ? "#27e6a3" : weeklyPnl < 0 ? "#ff4d6d" : "#9ca3af" }}
              >
                {formatPnl(weeklyPnl)}
              </span>
            </div>
          </div>
        </div>

        {/* Consecutive losses warning */}
        {risk.today.maxConsecutiveLosses !== null && risk.today.maxConsecutiveLosses >= 2 && (
          <div className="mb-4 flex items-center gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/40">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
            <div>
              <span className="text-sm font-bold text-amber-400">Attention: {risk.today.maxConsecutiveLosses} pertes consécutives</span>
              <p className="text-xs text-amber-300/60 mt-0.5">Considérez une pause ou une réduction du risque</p>
            </div>
          </div>
        )}

        {/* Position Sizer */}
        <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
          <div className="flex items-center gap-2 mb-3">
            <Calculator className="h-4 w-4 text-cyan-400" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Position Sizer</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="text-center">
              <p className="text-[9px] uppercase text-muted-foreground/50">Risk</p>
              <p className="text-xl font-black text-cyan-400">{risk.settings.riskPerTrade}%</p>
            </div>
            <div className="text-center">
              <p className="text-[9px] uppercase text-muted-foreground/50">Lots</p>
              <p className="text-xl font-black text-white">{risk.positionSizer.suggestedLots.toFixed(2)}</p>
            </div>
            <div className="text-center">
              <p className="text-[9px] uppercase text-muted-foreground/50">Balance</p>
              <p className="text-xl font-black text-emerald-400">${(risk.positionSizer.accountBalance / 1000).toFixed(1)}k</p>
            </div>
          </div>
        </div>

        {/* CTA */}
        <Link
          href="/risk-manager"
          className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 transition-all"
        >
          <Target className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-primary">Ouvrir Risk Manager</span>
          <ChevronRight className="h-4 w-4 text-primary" />
        </Link>
      </div>
    </div>
  )
}
