"use client"

import { DashboardStats } from "@/components/smc/dashboard-stats"
import { DocsPanel } from "@/components/smc/docs-panel"
import { SetupChart } from "@/components/smc/setup-chart"
import { HistoryTable } from "@/components/smc/history-table"

export function ValidatorDashboard() {
  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <DashboardStats />
        <DocsPanel />
      </div>

      <div>
        <SetupChart />
      </div>

      <div className="pb-6">
        <h2 className="mb-3 text-sm font-semibold text-foreground">
          Historique des setups
        </h2>
        <HistoryTable />
      </div>
    </div>
  )
}
