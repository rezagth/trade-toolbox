"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useStore, PATTERN_CATEGORIES, type Pattern } from "@/lib/store"
import { Layers } from "lucide-react"

export function CardPattern() {
  const { patternM5, setPatternM5 } = useStore()

  return (
    <Card
      className={`transition-all duration-300 card-elevated card-hover ${
        patternM5
          ? "border-success/40 glow-green"
          : "border-border"
      }`}
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Layers className="h-4 w-4 text-primary" />
          Pattern M5
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Select
          value={patternM5 ?? ""}
          onValueChange={(v) => setPatternM5(v as Pattern)}
        >
          <SelectTrigger className="w-full bg-secondary text-secondary-foreground border-border">
            <SelectValue placeholder="Sélectionner un pattern" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel className="text-xs text-primary font-semibold">Retournement</SelectLabel>
              {PATTERN_CATEGORIES.Retournement.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectGroup>
            <SelectGroup>
              <SelectLabel className="text-xs text-primary font-semibold">Continuation</SelectLabel>
              {PATTERN_CATEGORIES.Continuation.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <div className="mt-2">
          {patternM5 ? (
            <span className="text-sm font-semibold text-success">{patternM5}</span>
          ) : (
            <span className="text-sm font-semibold text-destructive">Non sélectionné</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
