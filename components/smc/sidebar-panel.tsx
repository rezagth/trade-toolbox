"use client"

import { useStore } from "@/lib/store"
import { CheckCircle2, TrendingUp } from "lucide-react"

export function SidebarPanel() {
  const { setups } = useStore()

  const today = new Date().toISOString().split("T")[0]
  const todayCount = setups.filter((s) => s.date === today).length
  const totalCount = setups.length

  return (
    <aside className="flex flex-row gap-4 border-b border-border/70 bg-card/80 p-4 backdrop-blur lg:flex-col lg:border-r lg:border-b-0 lg:w-56 lg:shrink-0">
      <div className="flex items-center gap-2 rounded-lg bg-secondary/70 px-3 py-2">
        <TrendingUp className="h-4 w-4 text-primary" />
        <div>
          <p className="text-xs text-muted-foreground">Total</p>
          <p className="text-lg font-bold text-foreground">{totalCount}</p>
          <p className="text-[10px] text-muted-foreground">Setups validés</p>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-lg bg-secondary/70 px-3 py-2">
        <CheckCircle2 className="h-4 w-4 text-success" />
        <div>
          <p className="text-xs text-muted-foreground">Aujourd'hui</p>
          <p className="text-lg font-bold text-success">{todayCount}</p>
          <p className="text-[10px] text-muted-foreground">Setups validés</p>
        </div>
      </div>
    </aside>
  )
}
