"use client"

import { PerformanceData } from "@/lib/dashboard-types"
import { TrendingUp, TrendingDown, AlertTriangle, Flame, Snowflake, BarChart3, ChevronRight, Target, Zap } from "lucide-react"
import Link from "next/link"

interface PerformancePulseProps {
  performance: PerformanceData
}

export function PerformancePulse({ performance }: PerformancePulseProps) {
  const winrate = performance.dayStats.winrate ?? 0
  const expectancy = performance.dayStats.expectancy ?? 0
  const totalTrades = performance.dayStats.tp + performance.dayStats.sl + performance.dayStats.be
  const hasWinstreak = performance.streak.type === "win" && performance.streak.current > 0
  const hasLossStreak = performance.streak.type === "loss" && performance.streak.current > 0

  const isProfit = winrate >= 50
  const glowClass = hasWinstreak
    ? "shadow-[0_0_40px_rgba(39,230,163,0.25)]"
    : hasLossStreak
      ? "shadow-[0_0_40px_rgba(255,77,109,0.25)]"
      : ""
  const gradientClass = hasWinstreak
    ? "from-emerald-500/10 via-transparent to-transparent"
    : hasLossStreak
      ? "from-red-500/10 via-transparent to-transparent"
      : "from-cyan-500/5 via-transparent to-transparent"
  const borderClass = hasWinstreak
    ? "border-emerald-500/40"
    : hasLossStreak
      ? "border-red-500/40"
      : "border-cyan-500/30"

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${borderClass} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm`}>
      {/* Streak glow effect */}
      {hasWinstreak && (
        <div className="absolute inset-0 bg-emerald-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${hasWinstreak ? "bg-emerald-500/20 border-2 border-emerald-500/50" : hasLossStreak ? "bg-red-500/20 border-2 border-red-500/50" : "bg-cyan-500/20 border-2 border-cyan-500/30"}`}>
              <BarChart3 className={`h-5 w-5 ${hasWinstreak ? "text-emerald-400" : hasLossStreak ? "text-red-400" : "text-cyan-400"}`} />
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">PERFORMANCE</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Stats de trading</p>
            </div>
          </div>
          {/* Streak indicator */}
          {(hasWinstreak || hasLossStreak) && (
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full ${hasWinstreak ? "bg-emerald-500/20 border border-emerald-500/40" : "bg-red-500/20 border border-red-500/40"}`}>
              {hasWinstreak ? <Flame className="h-4 w-4 text-emerald-400" /> : <Snowflake className="h-4 w-4 text-red-400" />}
              <span className={`text-sm font-black ${hasWinstreak ? "text-emerald-400" : "text-red-400"}`}>
                {performance.streak.current}
              </span>
            </div>
          )}
        </div>

        {/* Giant winrate display */}
        <div className="mb-4 p-4 rounded-xl bg-black/20 border border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Winrate Aujourd'hui</p>
              <div className="flex items-baseline gap-1">
                <span
                  className="font-mono text-5xl font-black tabular-nums"
                  style={{ color: isProfit ? "#27e6a3" : winrate > 0 ? "#ff4d6d" : "#9ca3af" }}
                >
                  {winrate > 0 ? Math.round(winrate) : "—"}
                </span>
                {winrate > 0 && (
                  <span className="text-2xl font-bold text-white/50">%</span>
                )}
              </div>
            </div>

            {/* Expectancy */}
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Expectancy</p>
              <span
                className="text-2xl font-black"
                style={{ color: expectancy > 0 ? "#27e6a3" : expectancy < 0 ? "#ff4d6d" : "#9ca3af" }}
              >
                {expectancy !== 0 ? `${expectancy > 0 ? "+" : ""}${(expectancy * 100).toFixed(0)}R` : "—"}
              </span>
            </div>
          </div>

          {/* Visual progress to 50% target */}
          <div className="mt-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] text-muted-foreground/50">Objectif 50%</span>
              <span className="text-[9px] text-muted-foreground/50">100%</span>
            </div>
            <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden border border-white/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, winrate)}%`,
                  background: isProfit
                    ? "linear-gradient(90deg, #27e6a3 0%, #10b981 100%)"
                    : "linear-gradient(90deg, #ff4d6d 0%, #ef4444 100%)"
                }}
              />
            </div>
          </div>
        </div>

        {/* Trade counts with visual blocks */}
        <div className="grid grid-cols-4 gap-2 mb-4">
          <div className="flex flex-col items-center p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
            <span className="text-2xl font-black text-emerald-400">{performance.dayStats.tp}</span>
            <span className="text-[9px] font-bold text-emerald-400/60">TP</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-xl bg-red-500/10 border border-red-500/30">
            <span className="text-2xl font-black text-red-400">{performance.dayStats.sl}</span>
            <span className="text-[9px] font-bold text-red-400/60">SL</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <span className="text-2xl font-black text-amber-400">{performance.dayStats.be}</span>
            <span className="text-[9px] font-bold text-amber-400/60">BE</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-xl bg-white/5 border border-white/10">
            <span className="text-2xl font-black text-white">{totalTrades}</span>
            <span className="text-[9px] font-bold text-white/50">TOTAL</span>
          </div>
        </div>

        {/* Session heat map */}
        {(performance.sessionHeat.bestSession || performance.sessionHeat.worstSession) && (
          <div className="grid grid-cols-2 gap-2 mb-4">
            {performance.sessionHeat.bestSession && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <TrendingUp className="h-5 w-5 text-emerald-400" />
                <div>
                  <p className="text-[9px] text-emerald-400/60 uppercase">Meilleure</p>
                  <p className="text-sm font-black text-emerald-400">{performance.sessionHeat.bestSession}</p>
                </div>
              </div>
            )}
            {performance.sessionHeat.worstSession && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30">
                <TrendingDown className="h-5 w-5 text-red-400" />
                <div>
                  <p className="text-[9px] text-red-400/60 uppercase">Pire</p>
                  <p className="text-sm font-black text-red-400">{performance.sessionHeat.worstSession}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Plan respected with visual gauge */}
        {performance.planRespectedRate !== null && (
          <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Target className="h-4 w-4 text-cyan-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Plan Respecté</span>
              <span
                className="ml-auto text-lg font-black"
                style={{ color: performance.planRespectedRate >= 80 ? "#27e6a3" : "#f59e0b" }}
              >
                {Math.round(performance.planRespectedRate)}%
              </span>
            </div>
            <div className="h-2.5 w-full bg-white/5 rounded-full overflow-hidden border border-white/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${performance.planRespectedRate}%`,
                  background: performance.planRespectedRate >= 80
                    ? "linear-gradient(90deg, #27e6a3 0%, #10b981 100%)"
                    : "linear-gradient(90deg, #f59e0b 0%, #d97706 100%)"
                }}
              />
            </div>
          </div>
        )}

        {/* Behavior drift warning */}
        {performance.behaviorDrift && (
          <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border-2 border-amber-500/40">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              <div>
                <p className="text-sm font-bold text-amber-400">Déviation Comportementale</p>
                <p className="text-xs text-amber-300/60 mt-0.5">Écart détecté par rapport au plan de trading</p>
              </div>
            </div>
          </div>
        )}

        {/* CTA */}
        <Link
          href="/analytics"
          className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 transition-all"
        >
          <BarChart3 className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-primary">Voir Analytics</span>
          <ChevronRight className="h-4 w-4 text-primary" />
        </Link>
      </div>
    </div>
  )
}
