"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { LineChart } from "lucide-react"
import type { HTFData, FundamentalPair } from "@/lib/fundamental-store"

interface HTFCardProps {
  htfData: HTFData | null
  pair: FundamentalPair
  loading: boolean
}

function BiasBadge({ bias }: { bias: string }) {
  if (bias === "Bullish")
    return <Badge className="bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30 font-mono text-xs w-20 justify-center">Bullish</Badge>
  if (bias === "Bearish")
    return <Badge className="bg-destructive/15 text-destructive border-destructive/30 font-mono text-xs w-20 justify-center">Bearish</Badge>
  return <Badge variant="outline" className="text-muted-foreground font-mono text-xs w-20 justify-center">Neutral</Badge>
}

const TIMEFRAME_ORDER = ["Weekly", "Daily", "H4"]

export function HTFCard({ htfData, pair, loading }: HTFCardProps) {
  if (loading) {
    return (
      <Card className="card-elevated">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <LineChart className="h-4 w-4 text-primary" />
            HTF Bias — {pair}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground text-sm animate-pulse">Chargement...</div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="card-elevated">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <LineChart className="h-4 w-4 text-primary" />
            HTF Bias — {pair}
          </CardTitle>
          {htfData?.finalBias && <BiasBadge bias={htfData.finalBias} />}
        </div>
        <p className="text-[10px] text-muted-foreground">
          Analyse EMA 50/200 • Vote majoritaire
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {!htfData ? (
          <div className="text-muted-foreground text-xs text-center py-4">
            Aucune donnée HTF disponible
          </div>
        ) : (
          <>
            {TIMEFRAME_ORDER.map((tf) => {
              const bias = htfData.timeframes?.[tf]
              if (!bias) return null
              return (
                <div
                  key={tf}
                  className="flex items-center justify-between p-2.5 rounded-md bg-muted/20"
                >
                  <div>
                    <span className="text-sm font-medium text-foreground">{tf}</span>
                    <span className="text-xs text-muted-foreground ml-2">
                      {tf === "Weekly" ? "1W" : tf === "Daily" ? "1D" : "4H"}
                    </span>
                  </div>
                  <BiasBadge bias={bias} />
                </div>
              )
            })}

            {/* Final bias highlight */}
            <div
              className={`flex items-center justify-between p-3 rounded-lg border mt-2 ${
                htfData.finalBias === "Bullish"
                  ? "bg-[var(--success)]/10 border-[var(--success)]/30"
                  : htfData.finalBias === "Bearish"
                  ? "bg-destructive/10 border-destructive/30"
                  : "bg-muted/20 border-border"
              }`}
            >
              <span className="text-sm font-semibold text-foreground">HTF Final</span>
              <BiasBadge bias={htfData.finalBias} />
            </div>

            <div className="text-[10px] text-muted-foreground/50 text-right">
              {htfData.lastUpdated ? new Date(htfData.lastUpdated).toLocaleTimeString("fr-FR") : ""}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
