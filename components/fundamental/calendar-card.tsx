"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Clock, Calendar } from "lucide-react"
import type { CalendarEvent, NewsRisk } from "@/lib/fundamental-store"

interface CalendarCardProps {
  calendarData: { events: CalendarEvent[]; newsRisk: NewsRisk } | null
  loading: boolean
}

const IMPACT_CONFIG = {
  High: "text-destructive border-destructive/30 bg-destructive/10",
  Medium: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  Low: "text-muted-foreground border-border bg-muted/20",
}

const CURRENCY_FLAGS: Record<string, string> = {
  USD: "🇺🇸",
  EUR: "🇪🇺",
  GBP: "🇬🇧",
}

function formatCountdown(minutes: number): string {
  if (minutes < 0) return "Passé"
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h${m}m` : `${h}h`
}

export function CalendarCard({ calendarData, loading }: CalendarCardProps) {
  if (loading) {
    return (
      <Card className="card-elevated">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            Calendrier Économique
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground text-sm animate-pulse">Chargement...</div>
        </CardContent>
      </Card>
    )
  }

  const events = calendarData?.events ?? []
  const newsRisk = calendarData?.newsRisk ?? "Low"
  const highImpactSoon = events.find(
    (e) => e.impact === "High" && e.countdownMinutes >= 0 && e.countdownMinutes <= 60
  )
  const upcomingEvents = events.filter((e) => e.countdownMinutes >= -60).slice(0, 8)

  return (
    <Card className="card-elevated">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            Calendrier Économique
          </CardTitle>
          <Badge
            variant="outline"
            className={`text-xs font-mono ${
              newsRisk === "High" ? "text-destructive border-destructive/30 bg-destructive/10" :
              newsRisk === "Medium" ? "text-yellow-400 border-yellow-400/30 bg-yellow-400/10" :
              "text-muted-foreground"
            }`}
          >
            News Risk: {newsRisk}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {/* 60-min warning */}
        {highImpactSoon && (
          <div className="flex items-center gap-2 p-2 rounded-md bg-destructive/10 border border-destructive/30 text-destructive text-xs">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>{highImpactSoon.name}</strong> dans {formatCountdown(highImpactSoon.countdownMinutes)} — trading déconseillé
            </span>
          </div>
        )}

        {upcomingEvents.length === 0 ? (
          <div className="text-muted-foreground text-xs py-4 text-center">
            Aucun événement majeur cette semaine
          </div>
        ) : (
          <div className="space-y-1">
            {upcomingEvents.map((event, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 text-xs p-2 rounded-md bg-muted/20 hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base shrink-0">{CURRENCY_FLAGS[event.currency] ?? ""}</span>
                  <div className="min-w-0">
                    <div className="text-foreground truncate font-medium">{event.name}</div>
                    <div className="text-muted-foreground/70 flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" />
                      {event.date} {event.time}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {event.forecast != null && (
                    <span className="text-muted-foreground hidden sm:block">
                      Prev: {event.previous} → Est: {event.forecast}
                    </span>
                  )}
                  <Badge variant="outline" className={`text-[10px] ${IMPACT_CONFIG[event.impact]}`}>
                    {event.impact}
                  </Badge>
                  <span className={`font-mono ${event.countdownMinutes < 0 ? "text-muted-foreground/50" : "text-primary"}`}>
                    {formatCountdown(event.countdownMinutes)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
