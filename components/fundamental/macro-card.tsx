"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BarChart2, TrendingDown, TrendingUp, Minus } from "lucide-react"
import type { MacroData, FundamentalPair } from "@/lib/fundamental-store"

interface MacroCardProps {
  macroData: MacroData | null
  pair: FundamentalPair
  loading: boolean
}

const CURRENCIES = ["USD", "EUR", "GBP"]
const CURRENCY_FLAGS: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧" }

const MAX_SCORE = 4 // +2 rate, +1 gdp, +1 cpi, max possible = 4

function ScoreBar({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, ((score + 1) / (MAX_SCORE + 1)) * 100))
  return (
    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${score >= 2 ? "bg-[var(--success)]" : score >= 0 ? "bg-primary" : "bg-destructive"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

function TrendIcon({ trend }: { trend: string }) {
  if (trend === "up" || trend === "High") return <TrendingUp className="h-3 w-3 text-[var(--success)]" />
  if (trend === "down" || trend === "Low") return <TrendingDown className="h-3 w-3 text-destructive" />
  return <Minus className="h-3 w-3 text-muted-foreground" />
}

function BiasBadge({ bias }: { bias: string }) {
  if (bias === "Bullish")
    return <Badge className="bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30 text-[10px]">Bullish</Badge>
  if (bias === "Bearish")
    return <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[10px]">Bearish</Badge>
  return <Badge variant="outline" className="text-muted-foreground text-[10px]">Neutral</Badge>
}

export function MacroCard({ macroData, pair, loading }: MacroCardProps) {
  if (loading) {
    return (
      <Card className="card-elevated">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-primary" />
            Macro Fundamentals
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground text-sm animate-pulse">Chargement...</div>
        </CardContent>
      </Card>
    )
  }

  const pairBias = pair === "EURUSD" ? macroData?.eurusdBias : macroData?.gbpusdBias
  const scoreDiff = pair === "EURUSD" ? macroData?.scoreDiff?.eurusd : macroData?.scoreDiff?.gbpusd

  return (
    <Card className="card-elevated">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-primary" />
            Macro Fundamentals
          </CardTitle>
          {pairBias && <BiasBadge bias={pairBias} />}
        </div>
        {scoreDiff !== undefined && (
          <p className="text-[10px] text-muted-foreground">
            {pair}: USD {scoreDiff > 0 ? "+" : ""}{scoreDiff?.toFixed(0)} vs. contrepartie
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!macroData ? (
          <div className="text-muted-foreground text-xs text-center py-4">
            Aucune donnée FRED disponible
          </div>
        ) : (
          CURRENCIES.map((currency) => {
            const data = macroData.scores[currency]
            if (!data) return null
            return (
              <div key={currency} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {CURRENCY_FLAGS[currency]} {currency}
                  </span>
                  <span className="font-mono text-primary">{data.score > 0 ? "+" : ""}{data.score}</span>
                </div>
                <ScoreBar score={data.score} />
                <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 pt-0.5">
                  {data.indicators.map((ind) => (
                    <div key={ind.name} className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <TrendIcon trend={ind.trend} />
                      <span>{ind.name}</span>
                      <span className="font-mono ml-auto">{ind.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
