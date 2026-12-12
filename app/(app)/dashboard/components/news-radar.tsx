"use client"

import { NewsRadarData, NewsEvent } from "@/lib/dashboard-types"
import { AlertTriangle, Clock, Shield, Flame, Radio, Zap } from "lucide-react"
import { useEffect, useState } from "react"

interface NewsRadarProps {
  news: NewsRadarData
}

function currencyColor(currency: string): string {
  const curr = currency?.toUpperCase() ?? ""
  if (curr === "USD") return "#22d3ee"
  if (curr === "EUR") return "#27e6a3"
  if (curr === "GBP") return "#f59e0b"
  return "#9ca3af"
}

export function NewsRadar({ news }: NewsRadarProps) {
  const [tick, setTick] = useState(0)

  // Update countdown every minute
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60000)
    return () => clearInterval(interval)
  }, [])

  const futureEvents = news.today.filter((e) => e.isFuture)
  const highImpactEvents = futureEvents.filter((e) => e.impact === "high")
  const pastEvents = news.today.filter((e) => !e.isFuture)

  const isDanger = news.riskLevel === "danger"
  const isCaution = news.riskLevel === "caution"
  const isSafe = news.riskLevel === "safe"

  const riskConfig = {
    danger: {
      gradient: "from-red-500/20 via-red-500/10 to-transparent",
      border: "border-red-500/50",
      glow: "shadow-[0_0_50px_rgba(255,77,109,0.35)]",
      text: "text-red-400",
      bg: "bg-red-500",
      icon: Flame,
      label: "DANGER",
    },
    caution: {
      gradient: "from-amber-500/15 via-amber-500/5 to-transparent",
      border: "border-amber-500/40",
      glow: "shadow-[0_0_30px_rgba(245,158,11,0.25)]",
      text: "text-amber-400",
      bg: "bg-amber-500",
      icon: AlertTriangle,
      label: "ATTENTION",
    },
    safe: {
      gradient: "from-emerald-500/10 via-transparent to-transparent",
      border: "border-emerald-500/30",
      glow: "",
      text: "text-emerald-400",
      bg: "bg-emerald-500",
      icon: Shield,
      label: "CLAIR",
    },
  }

  const risk = riskConfig[news.riskLevel]
  const RiskIcon = risk.icon

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${risk.border} ${risk.glow} bg-gradient-to-br ${risk.gradient} backdrop-blur-sm`}>
      {/* Danger pulse */}
      {isDanger && (
        <div className="absolute inset-0 bg-red-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${isDanger ? "bg-red-500/20 border-2 border-red-500/50" : isCaution ? "bg-amber-500/20 border-2 border-amber-500/40" : "bg-emerald-500/20 border-2 border-emerald-500/30"}`}>
              <Radio className={`h-5 w-5 ${risk.text}`} />
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">NEWS RADAR</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Événements économiques</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            {highImpactEvents.length > 0 && (
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-red-500/20 border border-red-500/40 animate-pulse">
                <Zap className="h-3 w-3 text-red-400" />
                <span className="text-xs font-black text-red-400">{highImpactEvents.length} HIGH</span>
              </div>
            )}
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full ${risk.bg}/20 border ${risk.border}`}>
              <RiskIcon className={`h-3.5 w-3.5 ${risk.text}`} />
              <span className={`text-xs font-black ${risk.text}`}>{risk.label}</span>
            </div>
          </div>
        </div>

        {/* Next HIGH countdown - GIANT display */}
        {news.nextHighImpactInMin !== null && news.nextHighImpactEvent && (
          <div className={`mb-4 p-4 rounded-xl ${risk.bg}/10 border-2 ${risk.border} ${isDanger ? "animate-pulse" : ""}`}>
            <div className="flex items-center gap-4">
              {/* Giant countdown */}
              <div className="text-center">
                <div className={`text-5xl font-black tabular-nums ${risk.text}`}>
                  {news.nextHighImpactInMin}
                </div>
                <div className={`text-xs font-bold ${risk.text}/60`}>MINUTES</div>
              </div>

              {/* Event info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="px-2 py-0.5 rounded text-xs font-black"
                    style={{
                      backgroundColor: `${currencyColor(news.nextHighImpactEvent.currency)}20`,
                      color: currencyColor(news.nextHighImpactEvent.currency),
                    }}
                  >
                    {news.nextHighImpactEvent.currency}
                  </span>
                  <span className="font-mono text-xs text-muted-foreground/60">
                    {news.nextHighImpactEvent.time} UTC
                  </span>
                </div>
                <p className={`text-sm font-bold ${risk.text}`}>
                  {news.nextHighImpactEvent.event}
                </p>
              </div>

              {/* Warning icon */}
              <div className={`flex items-center justify-center h-12 w-12 rounded-full ${risk.bg}/20`}>
                <Clock className={`h-6 w-6 ${risk.text}`} />
              </div>
            </div>
          </div>
        )}

        {/* Future events timeline */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/50">
              À Venir
            </span>
            <span className="text-[10px] font-bold text-muted-foreground/40">
              {futureEvents.length} événements
            </span>
          </div>

          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {futureEvents.length === 0 ? (
              <div className="py-4 text-center">
                <Shield className="h-8 w-8 mx-auto text-emerald-400/40 mb-2" />
                <p className="text-xs text-muted-foreground/50">Pas d'événements à venir</p>
              </div>
            ) : (
              futureEvents.slice(0, 5).map((event, i) => {
                const color = currencyColor(event.currency)
                const isHigh = event.impact === "high"

                return (
                  <div
                    key={i}
                    className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                      isHigh
                        ? "border-red-500/30 bg-red-500/10"
                        : "border-white/10 bg-white/5"
                    }`}
                  >
                    {/* Time */}
                    <span className="shrink-0 font-mono text-xs font-bold text-white/60 w-12">
                      {event.time.substring(0, 5)}
                    </span>

                    {/* Currency badge */}
                    <span
                      className="shrink-0 w-8 text-center rounded px-1.5 py-0.5 text-[10px] font-black"
                      style={{ backgroundColor: `${color}20`, color }}
                    >
                      {event.currency}
                    </span>

                    {/* Event name */}
                    <p className="flex-1 min-w-0 truncate text-xs font-medium text-white/80">
                      {event.event}
                    </p>

                    {/* Impact indicator */}
                    <div className="flex gap-0.5">
                      {[1, 2, 3].map((level) => (
                        <div
                          key={level}
                          className={`w-1.5 h-3 rounded-sm ${
                            event.impact === "high" && level <= 3
                              ? "bg-red-400"
                              : event.impact === "medium" && level <= 2
                                ? "bg-amber-400"
                                : level <= 1
                                  ? "bg-blue-400"
                                  : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {futureEvents.length > 5 && (
            <p className="text-center text-[10px] text-muted-foreground/40">
              +{futureEvents.length - 5} autres événements
            </p>
          )}
        </div>

        {/* Past events (collapsed) */}
        {pastEvents.length > 0 && (
          <details className="group mt-3">
            <summary className="text-[10px] cursor-pointer text-muted-foreground/50 hover:text-muted-foreground/70 transition-colors">
              Événements passés ({pastEvents.length})
            </summary>
            <div className="mt-2 space-y-1 opacity-50">
              {pastEvents.slice(-3).map((event, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 px-2 py-1 rounded border border-white/5 bg-white/5 text-[10px]"
                >
                  <span className="font-mono text-muted-foreground/50 w-10">{event.time.substring(0, 5)}</span>
                  <span className="text-muted-foreground/50">{event.currency}</span>
                  <span className="truncate flex-1 text-muted-foreground/50">{event.event}</span>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
