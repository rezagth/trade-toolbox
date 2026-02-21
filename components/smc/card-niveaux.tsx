"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useStore, getScoreNiveaux, LEVEL_TYPES, type LevelType } from "@/lib/store"
import { Target } from "lucide-react"

const TF_KEYS = ["h1", "h4", "d1"] as const

export function CardNiveaux() {
  const { niveaux, dxyAligned, setNiveauActive, setNiveauType } = useStore()
  const score = getScoreNiveaux(niveaux, dxyAligned)
  const isValid = score >= 3

  return (
    <Card
      className={`transition-all duration-300 card-elevated card-hover ${
        isValid ? "border-success/40 glow-green" : "border-border"
      }`}
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Target className="h-4 w-4 text-primary" />
          Niveaux clés H1/H4/D1
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {TF_KEYS.map((key) => {
            const niveau = niveaux[key]
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <Checkbox
                    checked={niveau.active}
                    onCheckedChange={(v) => setNiveauActive(key, v === true)}
                  />
                  <span className="font-medium">{key.toUpperCase()}</span>
                  {niveau.active && niveau.type !== "Aucun" && (
                    <Badge variant="outline" className="ml-auto text-xs border-primary/30 text-primary">
                      {niveau.type}
                    </Badge>
                  )}
                </label>
                {niveau.active && (
                  <Select
                    value={niveau.type}
                    onValueChange={(v) => setNiveauType(key, v as LevelType)}
                  >
                    <SelectTrigger className="ml-6 h-8 w-auto bg-secondary text-secondary-foreground border-border text-xs">
                      <SelectValue placeholder="Type de niveau" />
                    </SelectTrigger>
                    <SelectContent>
                      {LEVEL_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="text-xs">
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Score :</span>
          <span
            className={`text-sm font-bold ${
              isValid ? "text-success" : "text-destructive"
            }`}
          >
            {score % 1 === 0 ? score : score.toFixed(1)}/3
          </span>
          {!isValid && (
            <span className="text-xs text-muted-foreground">(min 3)</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
