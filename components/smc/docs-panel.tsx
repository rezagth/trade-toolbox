"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { BookOpen, CheckCircle, ShieldCheck } from "lucide-react"

export function DocsPanel() {
  return (
    <Card className="card-elevated">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">
          Guide SMC — Logique de la stratégie
        </CardTitle>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
          <BookOpen className="h-4 w-4 text-primary" />
        </div>
      </CardHeader>
      <CardContent className="space-y-5 text-sm text-muted-foreground">
        <div className="rounded-lg border border-border/70 bg-secondary/40 p-4">
          <p className="font-medium text-foreground">Vue d’ensemble</p>
          <p className="mt-2 text-xs leading-5">
            La stratégie SMC vise à suivre l’intention institutionnelle. On cherche une cassure
            du daily range (H1), une divergence SMT en M5, puis un point d’entrée
            précis via un pattern M5, aligné avec des niveaux clés et l’EURUSD + DXY.
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-secondary/40 p-4">
          <p className="font-medium text-foreground">Étapes de validation</p>
          <ul className="mt-2 space-y-1 text-xs">
            <li>• Cassure du daily range (H1) claire et confirmée.</li>
            <li>• SMT divergence M5 alignée avec la direction H1.</li>
            <li>• Pattern M5 propre (Mitigation / Breaker / Quasimodo).</li>
            <li>• Niveaux validés : H1/H4/D1 + alignement EURUSD + DXY.</li>
            <li>• Risque ≤ 1% et ratio R:R ≥ 2.</li>
          </ul>
        </div>

        <div className="grid gap-3">
          <div className="rounded-lg border border-border/70 bg-secondary/40 p-3">
            <p className="mb-2 flex items-center gap-2 font-medium text-foreground">
              <CheckCircle className="h-4 w-4 text-success" />
              Checklist rapide
            </p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline" className="border-success/30 text-success">Cassure daily range</Badge>
              <Badge variant="outline" className="border-success/30 text-success">SMT Divergence</Badge>
              <Badge variant="outline" className="border-success/30 text-success">Pattern M5</Badge>
              <Badge variant="outline" className="border-success/30 text-success">Niveaux ≥ 3 pts</Badge>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-secondary/40 p-4 text-xs leading-5">
          <p className="text-muted-foreground">
            Points niveaux : H1 = 0,5 pt • H4 = 1 pt • D1 = 1 pt • EURUSD + DXY = 0,5 pt.
            Minimum requis : 3 pts pour entrer en position.
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-secondary/40 p-4 text-xs leading-5">
          <p className="text-muted-foreground">
            Journal : ajoute des tags et des notes pour garder un historique propre et exploitable.
          </p>
        </div>

        <div className="rounded-lg border border-border/70 bg-secondary/40 p-4 text-xs leading-5">
          <p className="font-medium text-foreground">Patience</p>
          <p className="mt-2 text-muted-foreground">
            Ne va pas trop vite : attends la confirmation complète avant d’entrer en position.
            La patience est une vertu.
          </p>
          <p className="mt-2 text-muted-foreground italic">
            « La patience est le compagnon de la sagesse. »
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
