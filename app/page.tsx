import Link from "next/link"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { BookOpen, TrendingUp, LineChart, Globe } from "lucide-react"

export default function Home() {
  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={false}
        variant="toolbox"
        title="Trading Toolbox"
        subtitle="Choisis un outil"
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-foreground">Toolbox de trading</h2>
            <p className="text-sm text-muted-foreground">
              Validator, Tracker, Anti-Sèche, et maintenant l’analyse macro. Choisis un outil.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="card-elevated">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">
                  SMC Validator
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
                  <TrendingUp className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>Valide un setup SMC et journalise automatiquement.</p>
                <Button asChild className="bg-primary text-primary-foreground">
                  <Link href="/validator">Ouvrir</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="card-elevated">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">
                  DR + SMT Tracker
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
                  <LineChart className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>Ajoute, filtre et analyse tes setups backtestés avec statistiques DR/SMT.</p>
                <Button asChild className="bg-primary text-primary-foreground">
                  <Link href="/dr-smt-tracker">Ouvrir</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="card-elevated">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Anti-Sèche ICT/SMC
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
                  <BookOpen className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>Consulte les règles, critères et illustrations de chaque pattern ICT/SMC.</p>
                <Button asChild className="bg-primary text-primary-foreground">
                  <Link href="/cheatsheet">Ouvrir</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="card-elevated">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Fundamental Engine
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
                  <Globe className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>Analyse macro, DXY et biais HTF pour EURUSD et GBPUSD.</p>
                <Button asChild className="bg-primary text-primary-foreground">
                  <Link href="/fundamental">Ouvrir</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </div>
  )
}
