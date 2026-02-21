"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useStore } from "@/lib/store"
import { Zap } from "lucide-react"

export function CardSMT() {
  const { smtM5, setSmtM5 } = useStore()

  return (
    <Card
      className={`transition-all duration-300 card-elevated card-hover ${
        smtM5
          ? "border-success/40 glow-green"
          : "border-border"
      }`}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Zap className="h-4 w-4 text-primary" />
          SMT Divergence
        </CardTitle>
        <Switch
          checked={smtM5}
          onCheckedChange={setSmtM5}
          className="data-[state=checked]:bg-success"
        />
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">
          Confirmation de la divergence SMT en M5.
        </p>
        <div className="mt-2">
          {smtM5 ? (
            <span className="text-sm font-semibold text-success">Confirmé</span>
          ) : (
            <span className="text-sm font-semibold text-destructive">Non confirmé</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
