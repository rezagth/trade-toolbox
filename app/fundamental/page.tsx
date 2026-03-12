"use client"

import { useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Button } from "@/components/ui/button"
import { RefreshCw } from "lucide-react"
import { useFundamentalStore, type FundamentalPair } from "@/lib/fundamental-store"
import { FinalBiasCard } from "@/components/fundamental/final-bias-card"
import { CalendarCard } from "@/components/fundamental/calendar-card"
import { MacroCard } from "@/components/fundamental/macro-card"
import { DXYCard } from "@/components/fundamental/dxy-card"
import { HTFCard } from "@/components/fundamental/htf-card"

const PAIRS: FundamentalPair[] = ["EURUSD", "GBPUSD"]

export default function FundamentalPage() {
  const { pair, setPair, loadAll, loading, lastRefresh, calendarData, macroData, dxyData, htfData, biasData } =
    useFundamentalStore()

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Fundamental Engine"
        subtitle="Macro · DXY · HTF · Biais marché"
        showBack
        showNewSetup={false}
        variant="tool"
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-4">
          {/* Controls */}
          <div className="flex items-center justify-between gap-3">
            {/* Pair selector */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-muted/30 border border-border/50">
              {PAIRS.map((p) => (
                <button
                  key={p}
                  onClick={() => setPair(p)}
                  className={`px-4 py-1.5 rounded-md text-sm font-mono font-medium transition-all ${
                    pair === p
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {/* Refresh */}
            <div className="flex items-center gap-3">
              {lastRefresh && (
                <span className="text-xs text-muted-foreground hidden sm:block">
                  Mis à jour : {lastRefresh.toLocaleTimeString("fr-FR")}
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadAll()}
                disabled={loading}
                className="gap-2"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Actualiser
              </Button>
            </div>
          </div>

          {/* Final Bias — prominent top */}
          <FinalBiasCard biasData={biasData} pair={pair} loading={loading} />

          {/* Engine grid */}
          <div className="grid gap-4 lg:grid-cols-2">
            <CalendarCard calendarData={calendarData} loading={loading} />
            <MacroCard macroData={macroData} pair={pair} loading={loading} />
            <DXYCard dxyData={dxyData} pair={pair} loading={loading} />
            <HTFCard htfData={htfData} pair={pair} loading={loading} />
          </div>

          {/* Workflow reminder */}
          <div className="flex items-center gap-2 text-xs text-muted-foreground/60 justify-center pb-4 flex-wrap">
            <span>Macro Context</span>
            <span>→</span>
            <span>Dollar Strength</span>
            <span>→</span>
            <span>HTF Direction</span>
            <span>→</span>
            <span>News Risk</span>
            <span>→</span>
            <span className="text-primary font-medium">SMC Entry</span>
          </div>
        </main>
      </div>
    </div>
  )
}
