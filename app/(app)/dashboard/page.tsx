"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Header } from "@/components/smc/header"
import { DashboardResponse } from "@/lib/dashboard-types"
import { AlertTriangle, RefreshCw, Wifi, WifiOff } from "lucide-react"

// Dashboard components
import { CommandHeader } from "./components/command-header"
import { PriceTicker } from "./components/price-ticker"
import { GoNoGoWidget } from "./components/go-no-go-widget"
import { PairPanel } from "./components/pair-panel"
import { DxyMacroWidget } from "./components/dxy-macro-widget"
import { SessionTimers } from "./components/session-timers"
import { NewsRadar } from "./components/news-radar"
import { ValidatorHub } from "./components/validator-hub"
import { RiskExecutionPanel } from "./components/risk-execution-panel"
import { PerformancePulse } from "./components/performance-pulse"
import { AlertsCenter } from "./components/alerts-center"

// ─── Types ────────────────────────────────────────────────────────────

type LoadingState = "idle" | "loading" | "error"

// ─── Main Dashboard Page ──────────────────────────────────────────────

export default function DashboardPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState<LoadingState>("idle")
  const [data, setData] = useState<DashboardResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [isOnline, setIsOnline] = useState(true)
  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Load data from dashboard API
  const loadDashboard = useCallback(async () => {
    setLoading("loading")
    setError(null)
    try {
      const res = await fetch("/api/dashboard")
      if (res.status === 401) {
        window.location.href = "/login"
        return
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const json = await res.json()
      setData(json)
      setLastRefresh(new Date())
      setLoading("idle")
      setIsOnline(true)
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Unknown error"
      setError(errorMsg)
      setLoading("error")
      setIsOnline(false)
    }
  }, [])

  // Mount and initial load
  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (mounted) {
      loadDashboard()
    }
  }, [mounted, loadDashboard])

  // Auto-refresh every 60 seconds for critical data
  useEffect(() => {
    if (!mounted) return

    const scheduleRefresh = () => {
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current)
      refreshIntervalRef.current = setInterval(loadDashboard, 60 * 1000)
    }

    scheduleRefresh()
    return () => {
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current)
    }
  }, [mounted, loadDashboard])

  // Manual refresh handler
  const handleRefresh = useCallback(async () => {
    await loadDashboard()
  }, [loadDashboard])

  // Loading state
  if (!mounted || (loading === "loading" && !data)) {
    return (
      <div className="flex h-screen flex-col bg-background">
        <Header
          showNewSetup={false}
          showBack={true}
          variant="toolbox"
          title="Trader Cockpit"
          subtitle="Command Center"
        />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              <div className="h-16 w-16 rounded-full border-4 border-primary/20" />
              <div className="absolute inset-0 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold text-foreground">Initializing Cockpit</p>
              <p className="text-sm text-muted-foreground">Loading trading data...</p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // Data & error states
  const isPartialFailure = data?.health?.partial ?? false
  const failedSources = data?.health?.failedSources ?? []

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={true}
        variant="toolbox"
        title="Trader Cockpit"
        subtitle="Command Center"
      />

      <main className="flex-1 overflow-y-auto relative">
        {/* Ambient background effects */}
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute top-20 left-10 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl animate-pulse" />
          <div className="absolute top-40 right-20 w-80 h-80 bg-cyan-500/5 rounded-full blur-3xl animate-pulse delay-1000" />
          <div className="absolute bottom-20 left-1/3 w-72 h-72 bg-purple-500/5 rounded-full blur-3xl animate-pulse delay-2000" />
        </div>

        <div className="relative mx-auto max-w-[1800px] space-y-4 p-4 lg:p-6">

          {/* Connection status */}
          {!isOnline && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#ff4d6d]/40 bg-[#ff4d6d]/10 p-4 backdrop-blur-sm">
              <WifiOff className="h-5 w-5 text-[#ff4d6d]" />
              <span className="text-sm font-medium text-[#ff4d6d]">Connection lost - Retrying...</span>
              <button
                onClick={handleRefresh}
                className="ml-auto text-xs text-[#ff4d6d] underline hover:no-underline transition-all"
              >
                Retry now
              </button>
            </div>
          )}

          {/* Error state */}
          {error && !data && (
            <div className="flex flex-col items-center justify-center gap-6 rounded-2xl border-2 border-destructive/40 bg-destructive/10 p-12 backdrop-blur-sm">
              <div className="relative">
                <AlertTriangle className="h-16 w-16 text-destructive" />
                <div className="absolute inset-0 h-16 w-16 text-destructive/20 animate-ping">
                  <AlertTriangle className="h-16 w-16" />
                </div>
              </div>
              <div className="text-center">
                <h3 className="text-2xl font-black text-destructive mb-2">Failed to Load Dashboard</h3>
                <p className="text-sm text-destructive/70">{error}</p>
              </div>
              <button
                onClick={handleRefresh}
                className="px-8 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90 transition-all flex items-center gap-2 hover:scale-105"
              >
                <RefreshCw className="h-5 w-5" />
                Retry
              </button>
            </div>
          )}

          {/* Dashboard content */}
          {data && (
            <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-700">
              {/* Row 0: Command Header + Live Prices */}
              <div className="space-y-4">
                <CommandHeader
                  header={data.header}
                  onRefresh={handleRefresh}
                  lastRefresh={lastRefresh}
                  isRefreshing={loading === "loading"}
                />
                <PriceTicker prices={data.prices} />
              </div>

              {/* Row 1: Go/No-Go Signal (full width, prominent) */}
              <div className="animate-in slide-in-from-left-4 duration-700 delay-100">
                <GoNoGoWidget signal={data.goNoGo} />
              </div>

              {/* Row 2: Both Pairs + DXY/Macro */}
              <div className="grid gap-4 lg:grid-cols-3 animate-in slide-in-from-right-4 duration-700 delay-200">
                <div className="transition-all hover:scale-[1.02] duration-300">
                  <PairPanel data={data.fundamental.eurusd} />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-75">
                  <PairPanel data={data.fundamental.gbpusd} />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-150">
                  <DxyMacroWidget dxy={data.fundamental.dxy} macroScores={data.fundamental.macroScores} />
                </div>
              </div>

              {/* Row 3: Sessions + News + Risk */}
              <div className="grid gap-4 lg:grid-cols-3 animate-in slide-in-from-left-4 duration-700 delay-300">
                <div className="transition-all hover:scale-[1.02] duration-300">
                  <SessionTimers
                    sessions={data.header.sessions}
                    activeSessions={data.header.activeSessions}
                    nextSessionEvent={data.header.nextSessionEvent}
                  />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-75">
                  <NewsRadar news={data.news} />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-150">
                  <RiskExecutionPanel risk={data.risk} />
                </div>
              </div>

              {/* Row 4: Validator + Performance + Alerts */}
              <div className="grid gap-4 lg:grid-cols-3 animate-in slide-in-from-right-4 duration-700 delay-400">
                <div className="transition-all hover:scale-[1.02] duration-300">
                  <ValidatorHub validator={data.validator} />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-75">
                  <PerformancePulse performance={data.performance} />
                </div>
                <div className="transition-all hover:scale-[1.02] duration-300 delay-150">
                  <AlertsCenter alerts={data.alerts} />
                </div>
              </div>

              {/* Health warning (if any issues) */}
              {isPartialFailure && failedSources.length > 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 backdrop-blur-sm">
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                  <span className="text-sm text-amber-400">
                    Partial data: {failedSources.join(", ")}
                  </span>
                </div>
              )}

              {/* Enhanced Footer */}
              <div className="flex items-center justify-between mt-8 py-4 px-6 rounded-2xl bg-black/20 border border-white/10 backdrop-blur-sm">
                <div className="flex items-center gap-3">
                  <div className={`relative h-3 w-3 rounded-full ${isOnline ? "bg-emerald-400" : "bg-red-400"}`}>
                    {isOnline && (
                      <div className="absolute inset-0 h-3 w-3 rounded-full bg-emerald-400/50 animate-ping" />
                    )}
                  </div>
                  <span className="text-sm font-medium text-white/70">
                    {isOnline ? "🟢 Connected" : "🔴 Offline"}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-white/50">
                  <span>Generated: {new Date(data.generatedAt).toLocaleTimeString("fr-FR")}</span>
                  <span>•</span>
                  <span>Auto-refresh: 60s</span>
                  <span>•</span>
                  <span className="font-mono">v2.0</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
