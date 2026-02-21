"use client"

import { useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useStore } from "@/lib/store"
import { TrendingUp, Activity } from "lucide-react"

function formatNumber(value: number, decimals = 2) {
  if (Number.isNaN(value)) return "0"
  return value.toFixed(decimals)
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string
  value: string
  subtitle?: string
  icon: React.ComponentType<{ className?: string }>
}) {
  return (
    <Card className="card-elevated">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
          <Icon className="h-4 w-4 text-primary" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold text-foreground">{value}</p>
        {subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}
      </CardContent>
    </Card>
  )
}

export function DashboardStats() {
  const { setups } = useStore()

  const stats = useMemo(() => {
    const total = setups.length
    const today = new Date().toISOString().split("T")[0]

    const todayCount = setups.filter((s) => s.date === today).length
    const lastDaysCount = (days: number) => {
      const now = new Date()
      const cutoff = new Date(now)
      cutoff.setDate(now.getDate() - (days - 1))
      const cutoffStr = cutoff.toISOString().split("T")[0]
      return setups.filter((s) => s.date >= cutoffStr).length
    }

    const avgPerDay7 = lastDaysCount(7) / 7
    const avgScore = total
      ? setups.reduce((acc, s) => acc + s.scoreNiveaux, 0) / total
      : 0

    return {
      total,
      todayCount,
      last7: lastDaysCount(7),
      last14: lastDaysCount(14),
      avgPerDay7,
      avgScore,
    }
  }, [setups])

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard
        title="Setups validés"
        value={`${stats.total}`}
        subtitle="Total enregistré"
        icon={TrendingUp}
      />
      <StatCard
        title="Aujourd'hui"
        value={`${stats.todayCount}`}
        subtitle="Setups validés"
        icon={Activity}
      />
      <StatCard
        title="7 derniers jours"
        value={`${stats.last7}`}
        subtitle="Activité récente"
        icon={Activity}
      />
      <StatCard
        title="14 derniers jours"
        value={`${stats.last14}`}
        subtitle="Tendance globale"
        icon={Activity}
      />
      <StatCard
        title="Moyenne / jour"
        value={formatNumber(stats.avgPerDay7, 1)}
        subtitle="Sur 7 jours"
        icon={TrendingUp}
      />
      <StatCard
        title="Score moyen"
        value={formatNumber(stats.avgScore, 1)}
        subtitle="Sur 3 pts"
        icon={TrendingUp}
      />
    </div>
  )
}
