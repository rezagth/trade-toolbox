"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useStore, getRiskPercent, getRRRatio } from "@/lib/store"
import { ShieldCheck } from "lucide-react"

export function CardRisk() {
  const { entry, sl, tp, setEntry, setSl, setTp } = useStore()

  const entryNum = parseFloat(entry) || 0
  const slNum = parseFloat(sl) || 0
  const tpNum = parseFloat(tp) || 0

  const riskPercent = getRiskPercent(entryNum, slNum)
  const rrRatio = getRRRatio(entryNum, slNum, tpNum)

  const isRiskOk = riskPercent > 0 && riskPercent <= 1
  const isRROk = rrRatio >= 2
  const isValid = isRiskOk && isRROk

  return (
    <Card
      className={`transition-all duration-300 card-elevated card-hover ${
        isValid
          ? "border-success/40 glow-green"
          : "border-border"
      }`}
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Gestion du risque
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2">
          <div>
            <label className="text-xs text-muted-foreground">Entrée</label>
            <Input
              type="number"
              step="any"
              placeholder="1.08500"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
              className="mt-1 bg-secondary text-secondary-foreground border-border"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Stop Loss</label>
            <Input
              type="number"
              step="any"
              placeholder="1.08400"
              value={sl}
              onChange={(e) => setSl(e.target.value)}
              className="mt-1 bg-secondary text-secondary-foreground border-border"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Take profit</label>
            <Input
              type="number"
              step="any"
              placeholder="1.08700"
              value={tp}
              onChange={(e) => setTp(e.target.value)}
              className="mt-1 bg-secondary text-secondary-foreground border-border"
            />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-4 text-xs">
          <div>
            <span className="text-muted-foreground">Risque : </span>
            <span
              className={`font-bold ${
                isRiskOk ? "text-success" : "text-destructive"
              }`}
            >
              {riskPercent.toFixed(2)}%
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Ratio R:R : </span>
            <span
              className={`font-bold ${
                isRROk ? "text-success" : "text-destructive"
              }`}
            >
              {rrRatio.toFixed(2)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
