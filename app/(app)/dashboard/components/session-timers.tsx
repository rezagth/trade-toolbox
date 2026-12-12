"use client"

import { SessionInfo } from "@/lib/dashboard-types"
import { Clock, Zap, Timer, ChevronRight } from "lucide-react"
import { useEffect, useState } from "react"

interface SessionTimersProps {
  sessions: SessionInfo[]
  activeSessions: string[]
  nextSessionEvent: string
}

function formatCountdown(minutes: number | null): string {
  if (minutes === null) return "--"
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h${m > 0 ? ` ${m}m` : ""}`
}

export function SessionTimers({ sessions, activeSessions, nextSessionEvent }: SessionTimersProps) {
  const [tick, setTick] = useState(0)

  // Update every minute
  useEffect(() => {
    const interval = setInterval(() => setTick((t) => t + 1), 60000)
    return () => clearInterval(interval)
  }, [])

  // Define main sessions to display
  const mainSessions = [
    { key: "Asian Killzone", short: "Asia KZ", color: "#8b5cf6", emoji: "🌏" },
    { key: "London Open KZ", short: "LDN KZ", color: "#22d3ee", emoji: "⚡" },
    { key: "London", short: "London", color: "#3b82f6", emoji: "🇬🇧" },
    { key: "NY Open KZ", short: "NY KZ", color: "#f59e0b", emoji: "🔥" },
    { key: "New York", short: "New York", color: "#ef4444", emoji: "🇺🇸" },
    { key: "London Close KZ", short: "LDN Close", color: "#ec4899", emoji: "🌜" },
  ]

  const hasActiveKillzones = sessions.some((s) => s.status === "killzone")
  const glowClass = hasActiveKillzones
    ? "shadow-[0_0_40px_rgba(34,211,238,0.3)]"
    : activeSessions.length > 0
      ? "shadow-[0_0_30px_rgba(39,230,163,0.2)]"
      : ""
  const gradientClass = hasActiveKillzones
    ? "from-cyan-500/15 via-cyan-500/5 to-transparent"
    : activeSessions.length > 0
      ? "from-emerald-500/10 via-transparent to-transparent"
      : "from-slate-500/5 via-transparent to-transparent"
  const borderClass = hasActiveKillzones
    ? "border-cyan-500/50"
    : activeSessions.length > 0
      ? "border-emerald-500/40"
      : "border-border/40"

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${borderClass} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm`}>
      {/* Background pulse for active sessions */}
      {hasActiveKillzones && (
        <div className="absolute inset-0 bg-cyan-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${hasActiveKillzones ? "bg-cyan-500/20 border-2 border-cyan-500/50" : activeSessions.length > 0 ? "bg-emerald-500/20 border-2 border-emerald-500/30" : "bg-slate-500/20 border-2 border-slate-500/30"}`}>
              <Clock className={`h-5 w-5 ${hasActiveKillzones ? "text-cyan-400" : activeSessions.length > 0 ? "text-emerald-400" : "text-slate-400"}`} />
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">SESSIONS</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Horaires de marché</p>
            </div>
          </div>
          {activeSessions.length > 0 && (
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full ${hasActiveKillzones ? "bg-cyan-500/20 border border-cyan-500/40" : "bg-emerald-500/20 border border-emerald-500/40"}`}>
              <Zap className={`h-4 w-4 ${hasActiveKillzones ? "text-cyan-400" : "text-emerald-400"}`} />
              <span className={`text-sm font-black ${hasActiveKillzones ? "text-cyan-400" : "text-emerald-400"}`}>
                {activeSessions.length}
              </span>
            </div>
          )}
        </div>

        {/* Sessions timeline */}
        <div className="space-y-2.5">
          {mainSessions.map(({ key, short, color, emoji }) => {
            const session = sessions.find((s) => s.name === key)
            if (!session) return null

            const isActive = session.status !== "inactive"
            const isKillzone = session.status === "killzone"
            const isUpcoming = session.minutesUntilOpen !== null && session.minutesUntilOpen < 180

            return (
              <div
                key={key}
                className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                  isKillzone
                    ? "border-cyan-500/40 bg-cyan-500/10 shadow-lg"
                    : isActive
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : isUpcoming
                        ? "border-amber-500/20 bg-amber-500/5"
                        : "border-white/10 bg-white/5"
                }`}
              >
                {/* Session emoji and indicator */}
                <div className="flex items-center gap-2">
                  <span className="text-lg">{emoji}</span>
                  <div className="flex flex-col items-center">
                    <div
                      className={`h-3 w-3 rounded-full ${
                        isKillzone ? "animate-pulse shadow-lg" : isActive ? "animate-pulse" : "opacity-40"
                      }`}
                      style={{
                        backgroundColor: color,
                        boxShadow: isKillzone ? `0 0 10px ${color}50` : "none"
                      }}
                    />
                    {isKillzone && (
                      <div
                        className="mt-1 h-1 w-8 rounded-full animate-pulse"
                        style={{ backgroundColor: `${color}60` }}
                      />
                    )}
                  </div>
                </div>

                {/* Session info */}
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-sm font-bold ${
                        isActive ? "text-white" : "text-white/60"
                      }`}
                    >
                      {short}
                    </span>
                    <span className="text-xs font-mono text-muted-foreground/60">
                      {session.opensAt} - {session.closesAt}
                    </span>
                  </div>

                  {/* Status display */}
                  <div className="mt-1 flex items-center justify-between">
                    {isActive ? (
                      <div className="flex items-center gap-2">
                        {isKillzone && <Timer className="h-3.5 w-3.5 text-cyan-400 animate-spin" />}
                        <span
                          className="px-2 py-0.5 rounded-full text-xs font-black"
                          style={{
                            backgroundColor: `${color}30`,
                            color: color,
                          }}
                        >
                          {isKillzone ? "🔥 KILLZONE" : "✅ ACTIVE"}
                        </span>
                        {session.minutesUntilClose !== null && (
                          <span className="text-xs font-mono text-white/50">
                            ferme dans {formatCountdown(session.minutesUntilClose)}
                          </span>
                        )}
                      </div>
                    ) : isUpcoming ? (
                      <span
                        className="text-xs font-medium px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400"
                      >
                        🕐 dans {formatCountdown(session.minutesUntilOpen)}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground/40">💤 Fermé</span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Next session event */}
        {nextSessionEvent && (
          <div className="mt-4 p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-cyan-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Prochain Événement</span>
            </div>
            <p className="text-sm text-white/80 mt-1">{nextSessionEvent}</p>
          </div>
        )}
      </div>
    </div>
  )
}
