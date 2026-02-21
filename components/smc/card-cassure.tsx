"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useStore } from "@/lib/store"
import { ArrowUpDown } from "lucide-react"

export function CardCassure() {
  const { cassureH1, setCassureH1 } = useStore()

  return (
    <Card
      className={`transition-all duration-300 card-elevated card-hover ${
        cassureH1
          ? "border-success/40 glow-green"
          : "border-border"
      }`}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
          <ArrowUpDown className="h-4 w-4 text-primary" />
          Cassure H1
        </CardTitle>
        <Switch
          checked={cassureH1}
          onCheckedChange={setCassureH1}
          className="data-[state=checked]:bg-success"
        />
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          Validation de la cassure de structure en H1.
        </p>
        <div className="mt-2">
          {cassureH1 ? (
            <span className="text-sm font-semibold text-success">Confirmée</span>
          ) : (
            <span className="text-sm font-semibold text-destructive">Non confirmée</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
