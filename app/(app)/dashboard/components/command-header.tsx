"use client"

import { HeaderData } from "@/lib/dashboard-types"
import { RefreshCw, AlertTriangle, CheckCircle, Clock, Zap } from "lucide-react"
import { useEffect, useState } from "react"

interface CommandHeaderProps {
  header: HeaderData
  onRefresh: () => void
  lastRefresh: Date | null
  isRefreshing: boolean
}

export function CommandHeader({
  header,
  onRefresh,
  lastRefresh,
  isRefreshing,
}: CommandHeaderProps) {
  const [currentTime, setCurrentTime] = useState(new Date())

  // Live clock
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  const activeSessions = header.activeSessions ?? []
  const hasKillzone = activeSessions.some(
    (s) => s.toLowerCase().includes("killzone") || s.toLowerCase().includes("kz")
  )

  const vigilanceConfig = {
    Maximale: { bg: "bg-[#ff4d6d]/10", border: "border-[#ff4d6d]/30", text: "text-[#ff4d6d]" },
    Élevée: { bg: "bg-amber-500/10", border: "border-amber-500/30", text: "text-amber-500" },
    Normale: { bg: "bg-[#27e6a3]/10", border: "border-[#27e6a3]/30", text: "text-[#27e6a3]" },
  }

  const vigConfig = vigilanceConfig[header.vigilance] || vigilanceConfig.Normale

  const refreshTimeAgo = lastRefresh
    ? (() => {
        const seconds = Math.floor((Date.now() - lastRefresh.getTime()) / 1000)
        if (seconds < 60) return `${seconds}s`
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
        return `${Math.floor(seconds / 3600)}h`
      })()
    : "—"

  return (
    <div className="rounded-xl border border-border/60 bg-card/50 backdrop-blur-sm p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: UTC Clock */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <div>
              <p className="text-[9px] uppercase tracking-wider text-muted-foreground/60">UTC</p>
              <p className="font-mono text-xl font-black text-foreground tabular-nums leading-none">
                {currentTime.toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                  hour12: false,
                  timeZone: "UTC",
                })}
              </p>
            </div>
          </div>

          {/* Date */}
          <div className="pl-3 border-l border-border/30">
            <p className="text-xs font-medium text-foreground">
              {currentTime.toLocaleDateString("fr-FR", {
                weekday: "short",
                day: "numeric",
                month: "short",
              })}
            </p>
          </div>
        </div>

        {/* Center: Active sessions + Killzone indicator */}
        <div className="flex items-center gap-2">
          {hasKillzone && (
            <div className="flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1 animate-pulse">
              <Zap className="h-3 w-3 text-primary" />
              <span className="text-xs font-bold text-primary">KILLZONE</span>
            </div>
          )}
          {activeSessions.length > 0 && (
            <div className="flex gap-1">
              {activeSessions.slice(0, 3).map((session, i) => (
                <span
                  key={i}
                  className="rounded-full bg-secondary/50 px-2 py-0.5 text-[10px] font-medium text-foreground"
                >
                  {session.replace(" Killzone", "").replace(" KZ", "").replace(" Open", "")}
                </span>
              ))}
              {activeSessions.length > 3 && (
                <span className="rounded-full bg-secondary/30 px-2 py-0.5 text-[10px] text-muted-foreground">
                  +{activeSessions.length - 3}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Vigilance + Breaker + Refresh */}
        <div className="flex items-center gap-2">
          {/* Vigilance badge */}
          <div
            className={`rounded-lg border px-2.5 py-1 flex items-center gap-1.5 ${vigConfig.bg} ${vigConfig.border}`}
          >
            {header.vigilance === "Normale" ? (
              <CheckCircle className={`h-3 w-3 ${vigConfig.text}`} />
            ) : (
              <AlertTriangle className={`h-3 w-3 ${vigConfig.text}`} />
            )}
            <span className={`text-[10px] font-bold uppercase tracking-wide ${vigConfig.text}`}>
              {header.vigilance}
            </span>
          </div>

          {/* Breaker status */}
          {header.breaker.active && (
            <div className="flex items-center gap-1.5 rounded-lg border border-[#ff4d6d]/30 bg-[#ff4d6d]/10 px-2.5 py-1">
              <div className="h-2 w-2 rounded-full bg-[#ff4d6d] animate-pulse" />
              <span className="text-[10px] font-bold text-[#ff4d6d]">BREAKER</span>
            </div>
          )}

          {/* Refresh */}
          <div className="flex items-center gap-1.5 border-l border-border/30 pl-2">
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              className="p-1.5 rounded-lg hover:bg-secondary/50 disabled:opacity-50 transition-colors"
              title="Refresh"
            >
              <RefreshCw
                className={`h-4 w-4 text-muted-foreground ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
            <span className="text-[10px] font-mono text-muted-foreground/60 tabular-nums">
              {refreshTimeAgo}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
