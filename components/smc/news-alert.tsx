"use client"

import { useState, useEffect } from "react"
import { AlertTriangle } from "lucide-react"

type NewsAlertEvent = {
  event: string
  currency: string
  time: string
  minutesUntil: number
}

export function NewsAlert() {
  const [alerts, setAlerts] = useState<NewsAlertEvent[]>([])

  useEffect(() => {
    function check() {
      const now = new Date()
      const todayYMD = now.toISOString().split("T")[0]
      const dayOffset = (now.getDay() + 6) % 7
      const monday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getUTCDate() - dayOffset))
      const mondayStr = monday.toISOString().split("T")[0]

      fetch(`/api/macro-calendar?weekStart=${mondayStr}`)
        .then((r) => r.ok ? r.json() : null)
        .then((data) => {
          if (!data?.events) return
          const nowMs = now.getTime()
          const upcoming: NewsAlertEvent[] = []
          for (const e of data.events) {
            if (e.date !== todayYMD) continue
            if (e.impact !== "high") continue
            if (!e.isFuture) continue
            const eventMs = new Date(`${e.date}T${e.time}:00Z`).getTime()
            const diffMin = Math.round((eventMs - nowMs) / 60000)
            if (diffMin >= 0 && diffMin <= 30) {
              upcoming.push({ event: e.event, currency: e.currency, time: e.time, minutesUntil: diffMin })
            }
          }
          setAlerts(upcoming)
        })
        .catch(() => {})
    }

    check()
    const id = setInterval(check, 60 * 1000) // re-check every minute
    return () => clearInterval(id)
  }, [])

  if (alerts.length === 0) return null

  return (
    <div className="rounded-lg border border-amber-400/50 bg-amber-400/08 px-3 py-2.5 space-y-1 animate-pulse-once">
      <div className="flex items-center gap-2 mb-1">
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
        <span className="text-xs font-bold text-amber-400">
          NEWS HIGH IMPACT — Évite de passer un trade maintenant
        </span>
      </div>
      {alerts.map((a, i) => (
        <p key={i} className="text-xs text-amber-300/80 pl-6">
          {a.event} ({a.currency}) dans{" "}
          <span className="font-bold text-amber-400">{a.minutesUntil} min</span>
          {" "}· {a.time} UTC
        </p>
      ))}
    </div>
  )
}
