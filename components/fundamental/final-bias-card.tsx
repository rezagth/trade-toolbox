"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { TrendingDown, TrendingUp, Minus } from "lucide-react"
import type { BiasData, FundamentalPair } from "@/lib/fundamental-store"

interface FinalBiasCardProps {
  biasData: BiasData | null
  pair: FundamentalPair
  loading: boolean
}

const DIRECTION_CONFIG = {
  SELL: {
    label: "SELL",
    color: "text-destructive",
    bg: "bg-destructive/10 border-destructive/30",
    icon: TrendingDown,
  },
  BUY: {
    label: "BUY",
    color: "text-[var(--success)]",
    bg: "bg-[var(--success)]/10 border-[var(--success)]/30",
    icon: TrendingUp,
  },
  NEUTRAL: {
    label: "NEUTRAL",
    color: "text-muted-foreground",
    bg: "bg-muted/20 border-border",
    icon: Minus,
  },
}

const ENGINE_LABELS = {
  macroBias: "Macro",
  dxyBias: "DXY",
  htfBias: "HTF",
} as const

function BiasBadge({ value }: { value: string }) {
  if (value === "Bullish" || value === "BUY")
    return <Badge className="bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30 font-mono text-xs">{value}</Badge>
  if (value === "Bearish" || value === "SELL")
    return <Badge className="bg-destructive/15 text-destructive border-destructive/30 font-mono text-xs">{value}</Badge>
  return <Badge variant="outline" className="text-muted-foreground font-mono text-xs">{value}</Badge>
}

export function FinalBiasCard({ biasData, pair, loading }: FinalBiasCardProps) {
  if (loading) {
    return (
      <Card className="card-elevated">
        <CardContent className="flex items-center justify-center h-48">
          <div className="text-muted-foreground text-sm animate-pulse">Calcul du biais...</div>
        </CardContent>
      </Card>
    )
  }

  if (!biasData) {
    return (
      <Card className="card-elevated">
        <CardContent className="flex flex-col items-center justify-center h-48 gap-2">
          <div className="text-muted-foreground text-sm">Aucune donnée disponible</div>
          <div className="text-xs text-muted-foreground/60">Vérifiez vos clés API dans .env</div>
        </CardContent>
      </Card>
    )
  }

  const config = DIRECTION_CONFIG[biasData.finalBias] ?? DIRECTION_CONFIG.NEUTRAL
  const Icon = config.icon

  return (
    <Card className={`card-elevated border ${config.bg}`}>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Biais Final — {pair}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Icon className={`h-8 w-8 ${config.color}`} />
            <span className={`text-4xl font-bold ${config.color}`}>{config.label}</span>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold text-foreground">{biasData.confidence}%</div>
            <div className="text-xs text-muted-foreground">confiance</div>
          </div>
        </div>

        {/* Confidence bar */}
        <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              biasData.finalBias === "SELL" ? "bg-destructive" :
              biasData.finalBias === "BUY" ? "bg-[var(--success)]" : "bg-muted-foreground"
            }`}
            style={{ width: `${biasData.confidence}%` }}
          />
        </div>

        {/* Breakdown */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {(Object.entries(ENGINE_LABELS) as [keyof typeof ENGINE_LABELS, string][]).map(([key, label]) => (
            <div key={key} className="flex items-center justify-between bg-muted/20 rounded-md px-3 py-2">
              <span className="text-xs text-muted-foreground">{label}</span>
              <BiasBadge value={biasData[key] ?? "Neutral"} />
            </div>
          ))}
          <div className="flex items-center justify-between bg-muted/20 rounded-md px-3 py-2">
            <span className="text-xs text-muted-foreground">News</span>
            <Badge
              variant="outline"
              className={`font-mono text-xs ${
                biasData.newsRisk === "High" ? "text-destructive border-destructive/30" :
                biasData.newsRisk === "Medium" ? "text-yellow-400 border-yellow-400/30" : "text-muted-foreground"
              }`}
            >
              {biasData.newsRisk}
            </Badge>
          </div>
        </div>

        <div className="text-right text-[10px] text-muted-foreground/50">
          Macro 40% • DXY 25% • HTF 25% • News 10%
        </div>
      </CardContent>
    </Card>
  )
}
