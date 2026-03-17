"use client"

import { DashboardAlert } from "@/lib/dashboard-types"
import { AlertCircle, AlertTriangle, Info, X, Bell, BellOff, Shield, Zap } from "lucide-react"
import { useState } from "react"

interface AlertsCenterProps {
  alerts: DashboardAlert[]
}

function getAlertIcon(level: "critical" | "warning" | "info") {
  if (level === "critical") return AlertTriangle
  if (level === "warning") return AlertCircle
  return Info
}

function getAlertEmoji(level: "critical" | "warning" | "info") {
  if (level === "critical") return "🚨"
  if (level === "warning") return "⚠️"
  return "ℹ️"
}

export function AlertsCenter({ alerts }: AlertsCenterProps) {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())

  const activeAlerts = alerts.filter((a) => !dismissedIds.has(a.id))
  const criticalCount = activeAlerts.filter((a) => a.level === "critical").length
  const warningCount = activeAlerts.filter((a) => a.level === "warning").length
  const infoCount = activeAlerts.filter((a) => a.level === "info").length

  const handleDismiss = (alert: DashboardAlert) => {
    if (alert.dismissable !== false) {
      setDismissedIds((prev) => new Set([...prev, alert.id]))
    }
  }

  const hasCritical = criticalCount > 0
  const hasWarnings = warningCount > 0
  const allClear = activeAlerts.length === 0

  const glowClass = hasCritical
    ? "shadow-[0_0_50px_rgba(255,77,109,0.35)]"
    : hasWarnings
      ? "shadow-[0_0_30px_rgba(245,158,11,0.25)]"
      : allClear
        ? "shadow-[0_0_20px_rgba(39,230,163,0.15)]"
        : ""
  const gradientClass = hasCritical
    ? "from-red-500/20 via-red-500/10 to-transparent"
    : hasWarnings
      ? "from-amber-500/15 via-amber-500/5 to-transparent"
      : allClear
        ? "from-emerald-500/10 via-transparent to-transparent"
        : "from-blue-500/5 via-transparent to-transparent"
  const borderClass = hasCritical
    ? "border-red-500/50"
    : hasWarnings
      ? "border-amber-500/40"
      : allClear
        ? "border-emerald-500/30"
        : "border-blue-500/30"

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${borderClass} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm`}>
      {/* Critical alerts pulse */}
      {hasCritical && (
        <div className="absolute inset-0 bg-red-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${hasCritical ? "bg-red-500/20 border-2 border-red-500/50" : hasWarnings ? "bg-amber-500/20 border-2 border-amber-500/40" : allClear ? "bg-emerald-500/20 border-2 border-emerald-500/30" : "bg-blue-500/20 border-2 border-blue-500/30"}`}>
              {allClear ? (
                <Shield className="h-5 w-5 text-emerald-400" />
              ) : (
                <Bell className={`h-5 w-5 ${hasCritical ? "text-red-400" : hasWarnings ? "text-amber-400" : "text-blue-400"}`} />
              )}
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">ALERTS CENTER</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">
                {allClear ? "Système sécurisé" : "Notifications actives"}
              </p>
            </div>
          </div>

          {/* Alert counts */}
          {!allClear && (
            <div className="flex items-center gap-2">
              {criticalCount > 0 && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/20 border border-red-500/40 animate-pulse">
                  <Zap className="h-3.5 w-3.5 text-red-400" />
                  <span className="text-sm font-black text-red-400">{criticalCount}</span>
                </div>
              )}
              {warningCount > 0 && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-sm font-black text-amber-400">{warningCount}</span>
                </div>
              )}
            </div>
          )}

          {allClear && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/30">
              <Shield className="h-4 w-4 text-emerald-400" />
              <span className="text-sm font-black text-emerald-400">ALL CLEAR</span>
            </div>
          )}
        </div>

        {/* Content */}
        {allClear ? (
          <div className="py-8 text-center rounded-xl bg-emerald-500/5 border border-emerald-500/20">
            <div className="mb-4">
              <Shield className="h-16 w-16 text-emerald-400/50 mx-auto" />
            </div>
            <h4 className="text-xl font-black text-emerald-400 mb-2">Système Nominal</h4>
            <p className="text-sm text-emerald-300/60">Aucune alerte active</p>
            <p className="text-xs text-emerald-300/40 mt-1">Tous les systèmes fonctionnent correctement</p>
          </div>
        ) : (
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {/* High priority alerts first */}
            {[...activeAlerts]
              .sort((a, b) => {
                const priority = { critical: 3, warning: 2, info: 1 }
                return priority[b.level] - priority[a.level]
              })
              .map((alert) => {
                const Icon = getAlertIcon(alert.level)
                const emoji = getAlertEmoji(alert.level)
                const isCritical = alert.level === "critical"
                const isWarning = alert.level === "warning"
                const canDismiss = alert.dismissable !== false

                return (
                  <div
                    key={alert.id}
                    className={`group relative p-3 rounded-xl border transition-all ${
                      isCritical
                        ? "border-red-500/40 bg-red-500/10 animate-pulse"
                        : isWarning
                          ? "border-amber-500/30 bg-amber-500/10"
                          : "border-blue-500/20 bg-blue-500/5"
                    }`}
                  >
                    {/* Alert content */}
                    <div className="flex items-start gap-3">
                      <div className={`flex items-center justify-center h-8 w-8 rounded-lg shrink-0 ${
                        isCritical ? "bg-red-500/20" : isWarning ? "bg-amber-500/20" : "bg-blue-500/20"
                      }`}>
                        <span className="text-lg">{emoji}</span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h5 className={`text-sm font-bold ${
                              isCritical ? "text-red-400" : isWarning ? "text-amber-400" : "text-blue-400"
                            }`}>
                              {alert.title}
                            </h5>
                            {alert.message && (
                              <p className={`text-xs mt-1 leading-relaxed ${
                                isCritical ? "text-red-300/70" : isWarning ? "text-amber-300/70" : "text-blue-300/70"
                              }`}>
                                {alert.message}
                              </p>
                            )}
                            {alert.actionHref && (
                              <a
                                href={alert.actionHref}
                                className={`inline-flex items-center gap-1 mt-2 text-xs font-medium underline transition-colors ${
                                  isCritical
                                    ? "text-red-400/80 hover:text-red-400"
                                    : isWarning
                                      ? "text-amber-400/80 hover:text-amber-400"
                                      : "text-blue-400/80 hover:text-blue-400"
                                }`}
                              >
                                <span>Voir détails</span>
                                <span>→</span>
                              </a>
                            )}
                          </div>

                          {/* Dismiss button */}
                          {canDismiss && (
                            <button
                              onClick={() => handleDismiss(alert)}
                              className={`shrink-0 opacity-0 group-hover:opacity-100 transition-all p-1.5 rounded-lg hover:bg-white/10 ${
                                isCritical ? "text-red-400" : isWarning ? "text-amber-400" : "text-blue-400"
                              }`}
                              title="Dismiss"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
          </div>
        )}

        {/* Dismissed alerts summary */}
        {dismissedIds.size > 0 && (
          <div className="mt-4 p-2 rounded-lg bg-white/5 border border-white/10">
            <button
              onClick={() => setDismissedIds(new Set())}
              className="w-full text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors text-left"
            >
              📋 {dismissedIds.size} alertes masquées • Cliquer pour restaurer
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
