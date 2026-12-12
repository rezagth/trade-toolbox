"use client"

import { PairFundamental } from "@/lib/dashboard-types"
import { TrendingUp, TrendingDown, Minus, CheckCircle, XCircle, ChevronRight, Target, Zap, AlertTriangle } from "lucide-react"
import Link from "next/link"

interface PairPanelProps {
  data: PairFundamental
  compact?: boolean
}

function biasColor(b: string): string {
  if (b === "BUY") return "#27e6a3"
  if (b === "SELL") return "#ff4d6d"
  return "#9ca3af"
}

function biasFrLabel(b: string): string {
  if (b === "BUY") return "HAUSSIER"
  if (b === "SELL") return "BAISSIER"
  return "NEUTRE"
}

function htfColor(val: string): string {
  const v = val?.toLowerCase() ?? ""
  if (v.includes("bull") || v.includes("hauss")) return "#27e6a3"
  if (v.includes("bear") || v.includes("baiss")) return "#ff4d6d"
  return "#9ca3af"
}

function htfShort(val: string): string {
  const v = val?.toLowerCase() ?? ""
  if (v.includes("bull") || v.includes("hauss")) return "▲"
  if (v.includes("bear") || v.includes("baiss")) return "▼"
  return "—"
}

export function PairPanel({ data, compact = false }: PairPanelProps) {
  const finalBias = biasFrLabel(data.bias.finalBias)
  const confidence = data.bias.confidence
  const color = biasColor(data.bias.finalBias)
  const isBuy = data.bias.finalBias === "BUY"
  const isSell = data.bias.finalBias === "SELL"

  const checklistPassed = data.checklist.filter((c) => c.ok).length
  const checklistTotal = data.checklist.length
  const checklistPct = checklistTotal > 0 ? Math.round((checklistPassed / checklistTotal) * 100) : 0

  // Determine glow and gradient based on bias
  const glowClass = isBuy
    ? "shadow-[0_0_40px_rgba(39,230,163,0.3)]"
    : isSell
      ? "shadow-[0_0_40px_rgba(255,77,109,0.3)]"
      : ""
  const gradientClass = isBuy
    ? "from-emerald-500/10 via-emerald-500/5 to-transparent"
    : isSell
      ? "from-red-500/10 via-red-500/5 to-transparent"
      : "from-slate-500/5 via-transparent to-transparent"

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${isBuy ? "border-emerald-500/40" : isSell ? "border-red-500/40" : "border-border/40"} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm transition-all hover:scale-[1.01]`}>
      {/* Animated pulse for strong signals */}
      {confidence >= 70 && (isBuy || isSell) && (
        <div className={`absolute inset-0 ${isBuy ? "bg-emerald-500/5" : "bg-red-500/5"} animate-pulse`} />
      )}

      <div className="relative p-4">
        {/* Header with pair name and news alert */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            {/* Direction indicator orb */}
            <div className={`relative flex items-center justify-center h-12 w-12 rounded-full ${isBuy ? "bg-emerald-500/20 border-2 border-emerald-500/50" : isSell ? "bg-red-500/20 border-2 border-red-500/50" : "bg-slate-500/20 border-2 border-slate-500/50"}`}>
              {isBuy && <TrendingUp className="h-6 w-6 text-emerald-400" />}
              {isSell && <TrendingDown className="h-6 w-6 text-red-400" />}
              {!isBuy && !isSell && <Minus className="h-6 w-6 text-slate-400" />}
              {confidence >= 70 && (isBuy || isSell) && (
                <div className={`absolute inset-0 rounded-full border-2 ${isBuy ? "border-emerald-400/50" : "border-red-400/50"} animate-ping`} />
              )}
            </div>
            <div>
              <h3 className="font-mono text-xl font-black text-white tracking-wider">{data.pair}</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Paire Forex</p>
            </div>
          </div>
          {data.nextHighImpactInMin !== null && (
            <div className="flex items-center gap-1.5 rounded-full bg-red-500/20 border border-red-500/40 px-3 py-1.5 animate-pulse">
              <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
              <span className="text-xs font-bold text-red-400">NEWS {data.nextHighImpactInMin}m</span>
            </div>
          )}
        </div>

        {/* Main bias display with giant confidence gauge */}
        <div className="flex items-center gap-4 mb-4">
          <div className="flex-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1">Biais Final</p>
            <div className="flex items-center gap-2">
              <span className="text-4xl font-black tracking-tight" style={{ color }}>
                {finalBias}
              </span>
              {confidence >= 70 && <Zap className={`h-6 w-6 ${isBuy ? "text-emerald-400" : "text-red-400"} animate-bounce`} />}
            </div>
          </div>

          {/* Semi-circular confidence gauge */}
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 42 24" className="h-full w-full">
              {/* Background arc */}
              <path
                d="M 3 21 A 18 18 0 0 1 39 21"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                className="text-white/10"
              />
              {/* Confidence arc */}
              <path
                d="M 3 21 A 18 18 0 0 1 39 21"
                fill="none"
                stroke={color}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${confidence * 0.565} 100`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
              <span className="text-2xl font-black tabular-nums" style={{ color }}>{confidence}</span>
              <span className="text-[8px] font-bold text-muted-foreground/60">CONFIANCE</span>
            </div>
          </div>
        </div>

        {/* HTF Structure as visual blocks */}
        <div className="mb-4">
          <p className="text-[9px] uppercase tracking-wider text-muted-foreground/50 mb-2">Structure HTF</p>
          <div className="flex gap-1">
            {[
              { label: "W1", value: data.htf.weekly },
              { label: "D1", value: data.htf.daily },
              { label: "H4", value: data.htf.h4 },
              { label: "H1", value: data.htf.h1 || "Neutral" },
            ].map(({ label, value }) => {
              const c = htfColor(value)
              const short = htfShort(value)
              return (
                <div
                  key={label}
                  className="flex-1 flex flex-col items-center rounded-lg border p-2 transition-all"
                  style={{
                    borderColor: `${c}40`,
                    background: `linear-gradient(135deg, ${c}15 0%, transparent 100%)`
                  }}
                >
                  <span className="text-[9px] font-bold text-muted-foreground/60">{label}</span>
                  <span className="text-lg font-black" style={{ color: c }}>{short}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Sub-biases as colored pills */}
        <div className="flex gap-2 mb-4">
          {[
            { label: "MACRO", value: data.subBiases.macro },
            { label: "DXY", value: data.subBiases.dxy },
            { label: "HTF", value: data.subBiases.htf },
          ].map(({ label, value }) => {
            const c = htfColor(value)
            const short = htfShort(value)
            return (
              <div
                key={label}
                className="flex-1 flex items-center justify-between rounded-lg border px-3 py-2"
                style={{ borderColor: `${c}40`, background: `${c}10` }}
              >
                <span className="text-[9px] font-bold text-muted-foreground/60">{label}</span>
                <span className="text-sm font-black" style={{ color: c }}>{short}</span>
              </div>
            )
          })}
        </div>

        {/* Checklist progress with visual bar */}
        {checklistTotal > 0 && (
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Target className="h-3.5 w-3.5 text-muted-foreground/60" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Checklist</span>
              </div>
              <span
                className="text-sm font-black tabular-nums"
                style={{ color: checklistPct >= 80 ? "#27e6a3" : checklistPct >= 50 ? "#f59e0b" : "#ff4d6d" }}
              >
                {checklistPassed}/{checklistTotal}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/5 border border-white/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${checklistPct}%`,
                  background: checklistPct >= 80
                    ? "linear-gradient(90deg, #27e6a3 0%, #10b981 100%)"
                    : checklistPct >= 50
                      ? "linear-gradient(90deg, #f59e0b 0%, #d97706 100%)"
                      : "linear-gradient(90deg, #ff4d6d 0%, #ef4444 100%)",
                }}
              />
            </div>
            {/* Checklist items */}
            <div className="mt-2 grid grid-cols-1 gap-1">
              {data.checklist.slice(0, 3).map((item, i) => (
                <div key={i} className={`flex items-center gap-2 px-2 py-1 rounded-md ${item.ok ? "bg-emerald-500/10" : "bg-red-500/10"}`}>
                  {item.ok ? (
                    <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                  )}
                  <span className={`text-[10px] font-medium ${item.ok ? "text-emerald-300/80" : "text-red-300/80"}`}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Insights */}
        {data.insights.length > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
            <p className="text-[9px] uppercase tracking-wider text-muted-foreground/50 mb-2">Insights</p>
            <div className="space-y-1">
              {data.insights.slice(0, 2).map((insight, i) => (
                <p key={i} className="text-[11px] text-white/70 leading-tight">
                  → {insight}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* CTA Button */}
        <Link
          href={`/fundamental?pair=${data.pair}`}
          className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 transition-all"
        >
          <span className="text-sm font-bold text-primary">Analyse Complète</span>
          <ChevronRight className="h-4 w-4 text-primary" />
        </Link>
      </div>
    </div>
  )
}
