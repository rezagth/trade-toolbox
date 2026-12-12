"use client"

import { GoNoGoSignal } from "@/lib/dashboard-types"
import { CheckCircle, XCircle, AlertTriangle, Zap } from "lucide-react"

interface GoNoGoWidgetProps {
  signal: GoNoGoSignal
}

export function GoNoGoWidget({ signal }: GoNoGoWidgetProps) {
  const isGo = signal.status === "GO"
  const isNoGo = signal.status === "NO_GO"

  const config = {
    GO: {
      gradient: "from-emerald-500/20 via-emerald-600/10 to-transparent",
      border: "border-emerald-500/50",
      glow: "shadow-[0_0_80px_rgba(16,185,129,0.5)]",
      text: "text-emerald-400",
      bg: "bg-emerald-500",
      icon: CheckCircle,
      label: "GO",
      sublabel: "TRADING AUTORISÉ",
    },
    NO_GO: {
      gradient: "from-red-500/20 via-red-600/10 to-transparent",
      border: "border-red-500/50",
      glow: "shadow-[0_0_80px_rgba(239,68,68,0.5)]",
      text: "text-red-400",
      bg: "bg-red-500",
      icon: XCircle,
      label: "NO GO",
      sublabel: "NE PAS TRADER",
    },
    CAUTION: {
      gradient: "from-amber-500/20 via-amber-600/10 to-transparent",
      border: "border-amber-500/50",
      glow: "shadow-[0_0_80px_rgba(245,158,11,0.4)]",
      text: "text-amber-400",
      bg: "bg-amber-500",
      icon: AlertTriangle,
      label: "CAUTION",
      sublabel: "PRUDENCE REQUISE",
    },
  }

  const c = config[signal.status]
  const Icon = c.icon

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${c.border} ${c.glow} bg-gradient-to-r ${c.gradient} backdrop-blur-sm`}>
      {/* Animated glow effect */}
      {isGo && (
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/5 via-emerald-400/10 to-emerald-500/5 animate-pulse" />
      )}
      {isNoGo && (
        <div className="absolute inset-0 bg-gradient-to-r from-red-500/10 via-red-400/5 to-red-500/10 animate-pulse" />
      )}

      <div className="relative p-5 lg:p-6">
        <div className="flex items-center gap-5 lg:gap-8">
          {/* Giant status icon with ring */}
          <div className="relative flex-shrink-0">
            <div className={`relative flex items-center justify-center h-20 w-20 lg:h-28 lg:w-28 rounded-full ${c.bg}/10 border-4 ${c.border}`}>
              <Icon className={`h-10 w-10 lg:h-14 lg:w-14 ${c.text}`} />
            </div>
            {isGo && (
              <>
                <div className="absolute inset-0 rounded-full border-4 border-emerald-400/50 animate-ping" />
                <Zap className="absolute -top-1 -right-1 h-6 w-6 text-emerald-400 animate-bounce" />
              </>
            )}
          </div>

          {/* Main label & score */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-3 flex-wrap">
              <h2 className={`text-4xl lg:text-5xl font-black tracking-tight ${c.text}`}>
                {c.label}
              </h2>
              <div className={`flex items-center gap-1 px-4 py-2 rounded-full ${c.bg}/20 border-2 ${c.border}`}>
                <span className={`text-3xl lg:text-4xl font-black tabular-nums ${c.text}`}>
                  {signal.score}
                </span>
                <span className={`text-lg ${c.text}/60`}>%</span>
              </div>
            </div>
            <p className={`text-base lg:text-lg font-bold mt-1 ${c.text}/80 tracking-wide`}>
              {c.sublabel}
            </p>
          </div>

          {/* Visual speedometer gauge */}
          <div className="hidden lg:flex flex-col items-center">
            <div className="relative h-24 w-48">
              <svg viewBox="0 0 120 60" className="h-full w-full">
                {/* Background arc */}
                <path
                  d="M 10 55 A 50 50 0 0 1 110 55"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  className="text-white/5"
                />
                {/* Red zone */}
                <path
                  d="M 10 55 A 50 50 0 0 1 43 15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  className="text-red-500/30"
                />
                {/* Yellow zone */}
                <path
                  d="M 43 15 A 50 50 0 0 1 77 15"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  className="text-amber-500/30"
                />
                {/* Green zone */}
                <path
                  d="M 77 15 A 50 50 0 0 1 110 55"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  className="text-emerald-500/30"
                />
                {/* Score indicator */}
                <path
                  d="M 10 55 A 50 50 0 0 1 110 55"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${signal.score * 1.57} 157`}
                  className={c.text}
                />
                {/* Center score */}
                <text x="60" y="50" textAnchor="middle" className={`text-2xl font-black fill-current ${c.text}`}>
                  {signal.score}%
                </text>
              </svg>
            </div>
            <div className="flex justify-between w-full px-2 text-[10px] font-bold">
              <span className="text-red-400">DANGER</span>
              <span className="text-amber-400">PRUDENCE</span>
              <span className="text-emerald-400">OPTIMAL</span>
            </div>
          </div>
        </div>

        {/* Factors as visual pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {signal.factors.map((factor, i) => {
            const factorConfig = {
              pass: { bg: "bg-emerald-500/20", border: "border-emerald-500/40", text: "text-emerald-400", icon: CheckCircle },
              warning: { bg: "bg-amber-500/20", border: "border-amber-500/40", text: "text-amber-400", icon: AlertTriangle },
              fail: { bg: "bg-red-500/20", border: "border-red-500/40", text: "text-red-400", icon: XCircle },
            }
            const fc = factorConfig[factor.status]
            const FactorIcon = fc.icon

            return (
              <div key={i} className={`flex items-center gap-2 px-3 py-2 rounded-xl border ${fc.bg} ${fc.border}`}>
                <FactorIcon className={`h-4 w-4 ${fc.text}`} />
                <span className={`text-sm font-bold ${fc.text}`}>{factor.name}</span>
              </div>
            )
          })}
        </div>

        {/* Bottom recommendation banner */}
        <div className={`mt-4 p-3 rounded-xl ${c.bg}/10 border ${c.border} text-center`}>
          <p className={`text-sm lg:text-base font-bold ${c.text}`}>
            {signal.recommendation}
          </p>
        </div>
      </div>
    </div>
  )
}
