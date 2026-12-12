"use client"

import { DXYInfo, MacroScores } from "@/lib/dashboard-types"
import { TrendingUp, TrendingDown, Minus, DollarSign, Zap, Activity } from "lucide-react"

interface DxyMacroWidgetProps {
  dxy: DXYInfo
  macroScores: MacroScores
}

export function DxyMacroWidget({ dxy, macroScores }: DxyMacroWidgetProps) {
  const isBullish = dxy.trend === "Bullish" || dxy.trend === "Haussier"
  const isBearish = dxy.trend === "Bearish" || dxy.trend === "Baissier"
  const isTransitionUp = !isBullish && !isBearish && dxy.positionVsEma === "above"
  const isTransitionDown = !isBullish && !isBearish && dxy.positionVsEma === "below"

  const trendColor =
    isBullish ? "#27e6a3" :
    isBearish ? "#ff4d6d" :
    isTransitionUp ? "#22d3ee" :
    isTransitionDown ? "#f59e0b" :
    "#9ca3af"

  const TrendIcon =
    isBullish || isTransitionUp ? TrendingUp :
    isBearish || isTransitionDown ? TrendingDown :
    Minus

  const trendLabel =
    isBullish ? "HAUSSIER" :
    isBearish ? "BAISSIER" :
    isTransitionUp ? "TRANSITION HAUSSIERE" :
    isTransitionDown ? "TRANSITION BAISSIERE" :
    "NEUTRE"

  const glowClass = isBullish
    ? "shadow-[0_0_40px_rgba(39,230,163,0.25)]"
    : isBearish
      ? "shadow-[0_0_40px_rgba(255,77,109,0.25)]"
      : isTransitionUp
        ? "shadow-[0_0_36px_rgba(34,211,238,0.22)]"
        : isTransitionDown
          ? "shadow-[0_0_36px_rgba(245,158,11,0.2)]"
      : ""

  const gradientClass = isBullish
    ? "from-emerald-500/10 via-transparent to-transparent"
    : isBearish
      ? "from-red-500/10 via-transparent to-transparent"
      : isTransitionUp
        ? "from-cyan-500/10 via-transparent to-transparent"
        : isTransitionDown
          ? "from-amber-500/10 via-transparent to-transparent"
      : "from-slate-500/5 via-transparent to-transparent"

  // Calculate relative strengths for visual bars
  const maxScore = Math.max(
    Math.abs(macroScores.USD ?? 0),
    Math.abs(macroScores.EUR ?? 0),
    Math.abs(macroScores.GBP ?? 0),
    5
  )

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${isBullish ? "border-emerald-500/40" : isBearish ? "border-red-500/40" : isTransitionUp ? "border-cyan-500/40" : isTransitionDown ? "border-amber-500/40" : "border-border/40"} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm`}>
      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className={`flex items-center justify-center h-10 w-10 rounded-full ${isBullish ? "bg-emerald-500/20" : isBearish ? "bg-red-500/20" : "bg-slate-500/20"}`}>
            <DollarSign className={`h-5 w-5 ${isBullish ? "text-emerald-400" : isBearish ? "text-red-400" : "text-slate-400"}`} />
          </div>
          <div>
            <h3 className="font-mono text-lg font-black text-white">DXY INDEX</h3>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Dollar Américain</p>
          </div>
        </div>

        {/* Giant DXY price display */}
        <div className="mb-5 p-4 rounded-xl bg-black/20 border border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Prix Actuel</p>
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-5xl font-black text-white tabular-nums">
                  {dxy.currentPrice?.toFixed(2).split(".")[0] ?? "--"}
                </span>
                <span className="font-mono text-2xl font-bold text-white/60 tabular-nums">
                  .{dxy.currentPrice?.toFixed(2).split(".")[1] ?? "00"}
                </span>
              </div>
            </div>

            {/* Trend indicator with visual punch */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`relative flex items-center justify-center h-14 w-14 rounded-full border-2`}
                style={{
                  borderColor: `${trendColor}80`,
                  background: `linear-gradient(135deg, ${trendColor}20 0%, transparent 100%)`
                }}
              >
                <TrendIcon className="h-7 w-7" style={{ color: trendColor }} />
                {(isBullish || isBearish) && (
                  <div className="absolute inset-0 rounded-full animate-ping" style={{ borderWidth: 2, borderColor: `${trendColor}40` }} />
                )}
              </div>
              <div className="px-3 py-1 rounded-full text-xs font-black" style={{ backgroundColor: `${trendColor}20`, color: trendColor }}>
                {trendLabel}
              </div>
            </div>
          </div>

          {/* EMA position indicator */}
          <div className="mt-4 flex items-center gap-3">
            <Activity className="h-4 w-4 text-muted-foreground/50" />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-medium text-muted-foreground/60">Position vs EMA200</span>
                <span
                  className="text-xs font-bold"
                  style={{ color: dxy.positionVsEma === "above" ? "#27e6a3" : dxy.positionVsEma === "below" ? "#ff4d6d" : "#9ca3af" }}
                >
                  {dxy.positionVsEma === "above" ? "▲ AU-DESSUS" : dxy.positionVsEma === "below" ? "▼ EN-DESSOUS" : "— ZONE NEUTRE"}
                </span>
              </div>
              {/* Visual position bar */}
              <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden flex">
                <div className="flex-1 flex justify-end">
                  {dxy.positionVsEma === "below" && (
                    <div className="h-full w-1/2 bg-gradient-to-l from-red-500 to-red-500/20 rounded-l-full" />
                  )}
                </div>
                <div className="w-0.5 h-full bg-white/30" />
                <div className="flex-1">
                  {dxy.positionVsEma === "above" && (
                    <div className="h-full w-1/2 bg-gradient-to-r from-emerald-500 to-emerald-500/20 rounded-r-full" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* EMAs */}
          {(dxy.ema50 || dxy.ema200) && (
            <div className="mt-3 flex gap-4 text-[10px]">
              {dxy.ema50 && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  <span className="text-muted-foreground/60">EMA50:</span>
                  <span className="font-mono font-bold text-cyan-400">{dxy.ema50.toFixed(2)}</span>
                </div>
              )}
              {dxy.ema200 && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span className="text-muted-foreground/60">EMA200:</span>
                  <span className="font-mono font-bold text-amber-400">{dxy.ema200.toFixed(2)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Macro Scores with giant visual bars */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Zap className="h-4 w-4 text-amber-400" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Force Macro</span>
          </div>

          <div className="space-y-3">
            {[
              { label: "USD", value: macroScores.USD, color: "#22d3ee", emoji: "🇺🇸" },
              { label: "EUR", value: macroScores.EUR, color: "#27e6a3", emoji: "🇪🇺" },
              { label: "GBP", value: macroScores.GBP, color: "#f59e0b", emoji: "🇬🇧" },
            ].map(({ label, value, color, emoji }) => {
              const pct = value !== null ? Math.abs(value) / maxScore * 50 : 0
              const isPositive = (value ?? 0) > 0
              const isNegative = (value ?? 0) < 0

              return (
                <div key={label} className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">{emoji}</span>
                      <span className="text-xs font-bold" style={{ color }}>{label}</span>
                    </div>
                    <span
                      className="text-lg font-black tabular-nums"
                      style={{ color: isPositive ? "#27e6a3" : isNegative ? "#ff4d6d" : "#9ca3af" }}
                    >
                      {value === null ? "—" : `${isPositive ? "+" : ""}${value.toFixed(1)}`}
                    </span>
                  </div>

                  {/* Bi-directional strength bar */}
                  <div className="h-3 w-full bg-white/5 rounded-full overflow-hidden flex border border-white/10">
                    <div className="flex-1 flex justify-end">
                      {isNegative && (
                        <div
                          className="h-full rounded-l-full"
                          style={{
                            width: `${pct}%`,
                            background: `linear-gradient(270deg, #ff4d6d 0%, transparent 100%)`
                          }}
                        />
                      )}
                    </div>
                    <div className="w-0.5 h-full bg-white/20" />
                    <div className="flex-1">
                      {isPositive && (
                        <div
                          className="h-full rounded-r-full"
                          style={{
                            width: `${pct}%`,
                            background: `linear-gradient(90deg, #27e6a3 0%, transparent 100%)`
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Pair implications banner */}
        <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10">
          <p className="text-[9px] uppercase tracking-wider text-muted-foreground/50 mb-2">Implications Paires</p>
          <div className="flex gap-2">
            <div
              className="flex-1 flex items-center justify-between px-3 py-2 rounded-lg border"
              style={{
                borderColor: isBullish ? "#ff4d6d40" : isBearish ? "#27e6a340" : "#9ca3af40",
                background: isBullish ? "#ff4d6d10" : isBearish ? "#27e6a310" : "#9ca3af10"
              }}
            >
              <span className="text-[10px] font-bold text-white/70">EUR/USD</span>
              <span className="text-sm font-black" style={{ color: isBullish || isTransitionUp ? "#ff4d6d" : isBearish || isTransitionDown ? "#27e6a3" : "#9ca3af" }}>
                {isBullish || isTransitionUp ? "▼" : isBearish || isTransitionDown ? "▲" : "—"}
              </span>
            </div>
            <div
              className="flex-1 flex items-center justify-between px-3 py-2 rounded-lg border"
              style={{
                borderColor: isBullish ? "#ff4d6d40" : isBearish ? "#27e6a340" : "#9ca3af40",
                background: isBullish ? "#ff4d6d10" : isBearish ? "#27e6a310" : "#9ca3af10"
              }}
            >
              <span className="text-[10px] font-bold text-white/70">GBP/USD</span>
              <span className="text-sm font-black" style={{ color: isBullish || isTransitionUp ? "#ff4d6d" : isBearish || isTransitionDown ? "#27e6a3" : "#9ca3af" }}>
                {isBullish || isTransitionUp ? "▼" : isBearish || isTransitionDown ? "▲" : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
