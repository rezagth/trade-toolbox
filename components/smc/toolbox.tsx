"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardStats } from "@/components/smc/dashboard-stats"
import { DocsPanel } from "@/components/smc/docs-panel"
import { SetupChart } from "@/components/smc/setup-chart"
import { HistoryTable } from "@/components/smc/history-table"
import { Wrench } from "lucide-react"

const TOOLS = [
  {
    id: "validator",
    title: "SMC Validator",
    description: "Valider un setup SMC et journaliser.",
  },
  {
    id: "journal",
    title: "Journal (bientôt)",
    description: "Analyse avancée et récapitulatif des trades.",
  },
]

export function Toolbox() {
  const [activeTool, setActiveTool] = useState("validator")

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TOOLS.map((tool) => (
          <Button
            key={tool.id}
            variant={activeTool === tool.id ? "default" : "ghost"}
            onClick={() => setActiveTool(tool.id)}
            className={
              activeTool === tool.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground"
            }
          >
            {tool.title}
          </Button>
        ))}
      </div>

      {activeTool === "validator" && (
        <div className="space-y-4">
          <DashboardStats />
          <DocsPanel />
          <SetupChart />
          <div className="mt-6 pb-6">
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Historique des setups
            </h2>
            <HistoryTable />
          </div>
        </div>
      )}

      {activeTool === "journal" && (
        <Card className="card-elevated">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-semibold text-foreground">
              Outil à venir
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
              <Wrench className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Ajoute un nouvel outil dans la toolbox en créant un composant et en l’ajoutant
            dans la liste `TOOLS` de ce fichier.
          </CardContent>
        </Card>
      )}
    </div>
  )
}
