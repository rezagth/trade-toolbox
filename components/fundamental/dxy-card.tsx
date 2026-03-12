"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Activity, TrendingDown, TrendingUp, Minus } from "lucide-react"
import type { DXYData, FundamentalPair } from "@/lib/fundamental-store"

interface DXYCardProps {
  dxyData: DXYData | null
  pair: FundamentalPair
  loading: boolean
}

function TrendBadge({ trend }: { trend: string }) {
  if (trend === "Bullish")
    return <Badge className="bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30 font-mono">Bullish</Badge>
  if (trend === "Bearish")
    return <Badge className="bg-destructive/15 text-destructive border-destructive/30 font-mono">Bearish</Badge>
  return <Badge variant="outline" className="text-muted-foreground font-mono">Neutral</Badge>
}

export function DXYCard({ dxyData, pair, loading }: DXYCardProps) {
  if (loading) {
    return (
      <Card className="card-elevated">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            DXY Analysis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground text-sm animate-pulse">Chargement...</div>
        </CardContent>
      </Card>
    )
  }

  const implication =
    pair === "EURUSD" ? dxyData?.eurusdImplication : dxyData?.gbpusdImplication

  return (
    <Card className="card-elevated">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            DXY Analysis
          </CardTitle>
          {dxyData && <TrendBadge trend={dxyData.trend} />}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!dxyData ? (
          <div className="text-muted-foreground text-xs text-center py-4">
            Aucune donnée DXY disponible
          </div>
        ) : (
          <>
            {/* Main metric */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/20">
              <div>
                <div className="text-xs text-muted-foreground">DXY Price</div>
                <div className="text-xl font-bold font-mono text-foreground">{dxyData.currentPrice}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Strength</div>
                <Badge
                  variant="outline"
                  className={`font-mono ${
                    dxyData.strength === "High" ? "text-[var(--success)] border-[var(--success)]/30" :
                    dxyData.strength === "Low" ? "text-muted-foreground" : "text-yellow-400 border-yellow-400/30"
                  }`}
                >
                  {dxyData.strength}
                </Badge>
              </div>
            </div>

            {/* EMAs */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-md bg-muted/20">
                <div className="text-[10px] text-muted-foreground">EMA 50</div>
                <div className="text-sm font-mono font-medium text-foreground">{dxyData.ema50}</div>
                <div className="text-[10px] mt-0.5">
                  {dxyData.currentPrice > dxyData.ema50 ? (
                    <span className="text-[var(--success)] flex items-center gap-1">
                      <TrendingUp className="h-2.5 w-2.5" /> Price above
                    </span>
                  ) : (
                    <span className="text-destructive flex items-center gap-1">
                      <TrendingDown className="h-2.5 w-2.5" /> Price below
                    </span>
                  )}
                </div>
              </div>
              <div className="p-2 rounded-md bg-muted/20">
                <div className="text-[10px] text-muted-foreground">EMA 200</div>
                <div className="text-sm font-mono font-medium text-foreground">{dxyData.ema200}</div>
                <div className="text-[10px] mt-0.5">
                  {dxyData.currentPrice > dxyData.ema200 ? (
                    <span className="text-[var(--success)] flex items-center gap-1">
                      <TrendingUp className="h-2.5 w-2.5" /> Price above
                    </span>
                  ) : (
                    <span className="text-destructive flex items-center gap-1">
                      <TrendingDown className="h-2.5 w-2.5" /> Price below
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Pair implication */}
            <div className="flex items-center gap-2 p-2 rounded-md bg-muted/10 border border-border/50 text-xs">
              {dxyData.trend === "Bullish" ? (
                <TrendingUp className="h-3.5 w-3.5 text-[var(--success)] shrink-0" />
              ) : dxyData.trend === "Bearish" ? (
                <TrendingDown className="h-3.5 w-3.5 text-destructive shrink-0" />
              ) : (
                <Minus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              )}
              <span className="text-muted-foreground">
                DXY {dxyData.trend} →{" "}
                <span className={
                  implication === "Bearish" ? "text-destructive" :
                  implication === "Bullish" ? "text-[var(--success)]" : "text-muted-foreground"
                }>
                  {pair} {implication}
                </span>
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
