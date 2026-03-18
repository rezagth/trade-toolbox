import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { LiveWidget } from "@/components/smc/live-widget"
import {
  BookOpen,
  TrendingUp,
  LineChart,
  Globe,
  BarChart2,
  BookMarked,
  Clock,
  Layers,
  Dices,
  Calculator,
  GitFork,
  Newspaper,
  CalendarDays,
  FileText,
  Sun,
  Shield,
  BookText,
} from "lucide-react"

type Tool = {
  title: string
  description: string
  href: string
  icon: React.ElementType
}

function ToolCard({ title, description, href, icon: Icon }: Tool) {
  return (
    <Card className="card-elevated card-hover">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary/70">
          <Icon className="h-4 w-4 text-primary" />
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>{description}</p>
        <Button asChild className="bg-primary text-primary-foreground hover:bg-primary/90">
          <Link href={href}>Ouvrir</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

const SECTIONS: Array<{ label: string; tools: Tool[] }> = [
  {
    label: "Analyse & Contexte",
    tools: [
      {
        title: "Fundamental Engine",
        description: "Analyse macro, DXY et biais HTF pour EURUSD, GBPUSD, USDJPY et XAUUSD.",
        href: "/fundamental",
        icon: Globe,
      },
      {
        title: "Calendrier Macro",
        description: "Calendrier économique complet multi-semaine : CPI, NFP, FOMC, ECB, BoE — filtres devise et impact.",
        href: "/macro-calendar",
        icon: CalendarDays,
      },
      {
        title: "Briefing Journalier",
        description: "Briefing du matin : sessions actives, biais EURUSD & GBPUSD, checklist trade, news du jour.",
        href: "/daily-report",
        icon: Sun,
      },
      {
        title: "Rapport Hebdomadaire",
        description: "Rapport macro fondamental complet : biais EURUSD & GBPUSD, scores USD/EUR/GBP, DXY, calendrier semaine prochaine. Export PDF.",
        href: "/weekly-report",
        icon: FileText,
      },
      {
        title: "Corrélation",
        description: "Matrice de corrélation 30j entre EUR, GBP, JPY, Gold et DXY. Évite la sur-exposition.",
        href: "/correlation",
        icon: GitFork,
      },
      {
        title: "Multi-Pair Cockpit",
        description: "Vue d'ensemble EURUSD + GBPUSD : biais HTF, scores macro, checklist et news du jour en un coup d'œil.",
        href: "/cockpit",
        icon: Layers,
      },
    ],
  },
  {
    label: "Exécution & Validation",
    tools: [
      {
        title: "Position Size",
        description: "Calcule le lot size optimal selon le capital, le risque % et la distance SL.",
        href: "/position-size",
        icon: Calculator,
      },
      {
        title: "SMC Validator",
        description: "Valide un setup SMC et journalise automatiquement. Alerte news HIGH impact en temps réel.",
        href: "/validator",
        icon: TrendingUp,
      },
      {
        title: "DR + SMT Tracker",
        description: "Ajoute, filtre et analyse tes setups backtestés avec statistiques DR/SMT. Post-mortem par trade.",
        href: "/dr-smt-tracker",
        icon: LineChart,
      },
    ],
  },
  {
    label: "Discipline & Gestion du risque",
    tools: [
      {
        title: "War Room",
        description: "Fiche de préparation pré-session : biais du jour, niveaux clés, état mental, règles de trading et décision finale.",
        href: "/war-room",
        icon: Shield,
      },
      {
        title: "Risk Manager",
        description: "Circuit breaker automatique : suivi P&L journalier/hebdomadaire, limits de perte, alertes série de SL.",
        href: "/risk-manager",
        icon: Shield,
      },
      {
        title: "Journal de Trading",
        description: "Notes quotidiennes avec mood, analyse post-session et leçons. Calendrier visuel des jours tradés.",
        href: "/daily-journal",
        icon: BookText,
      },
    ],
  },
  {
    label: "Apprentissage",
    tools: [
      {
        title: "Anti-Sèche ICT/SMC",
        description: "Consulte les règles, critères et illustrations de chaque pattern ICT/SMC.",
        href: "/cheatsheet",
        icon: BookOpen,
      },
    ],
  },
  {
    label: "Optimisation",
    tools: [
      {
        title: "Edge Analyzer",
        description: "Winrate par pattern, session, RR, paire, heure UTC. Performance mensuelle, discipline et courbe de capital.",
        href: "/analytics",
        icon: BarChart2,
      },
      {
        title: "News Impact",
        description: "Corrèle tes trades avec les événements macro. Identifie si trader pendant les news est profitable ou destructeur.",
        href: "/news-impact",
        icon: Newspaper,
      },
      {
        title: "Playbook Builder",
        description: "Standardise tes meilleurs setups avec conditions, entry, SL et TP.",
        href: "/playbooks",
        icon: BookMarked,
      },
      {
        title: "Session Planner",
        description: "Countdown London/NY, biais HTF, news à risque et décision de trading.",
        href: "/planner",
        icon: Clock,
      },
      {
        title: "Liquidity Map",
        description: "Carte des niveaux clés du jour : Asia H/L, Daily Open, Prev H/L, EQH/EQL.",
        href: "/liquidity-map",
        icon: Layers,
      },
      {
        title: "Risk Simulator",
        description: "Monte Carlo : simule l'évolution du capital sur 100–2000 trades.",
        href: "/risk-simulator",
        icon: Dices,
      },
      {
        title: "Drawdown Recovery",
        description: "Calcule le nombre de trades nécessaires pour récupérer un drawdown selon ton winrate et ton RR.",
        href: "/drawdown-recovery",
        icon: TrendingUp,
      },
    ],
  },
]

export default function Home() {
  return (
    <div className="w-full h-full">
      <div className="h-full overflow-y-auto">
        <div className="p-4 md:p-6 lg:p-8 max-w-7xl mx-auto space-y-12">
          {/* Hero Section */}
          <div className="space-y-3 pt-2 pb-4">
            <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
              Trading Operating System
            </h1>
            <p className="text-base md:text-lg text-muted-foreground max-w-2xl">
              Analyse → Setup → Validation → Execution → Review → Optimisation
            </p>
          </div>

          {/* Live Widget */}
          <div className="mt-8 mb-8">
            <LiveWidget />
          </div>

          {/* Tools Sections */}
          <div className="space-y-16 pb-12">
            {SECTIONS.map(({ label, tools }) => {
              const sectionIcons: Record<string, React.ReactNode> = {
                "Analyse & Contexte": <Globe className="h-5 w-5" />,
                "Exécution & Validation": <TrendingUp className="h-5 w-5" />,
                "Discipline & Gestion du risque": <Shield className="h-5 w-5" />,
                "Apprentissage": <BookOpen className="h-5 w-5" />,
                "Optimisation": <BarChart2 className="h-5 w-5" />,
              }

              return (
                <section key={label} className="space-y-6">
                  {/* Section Header */}
                  <div className="flex items-center gap-3 pb-2 border-b border-border/50">
                    <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-primary/10">
                      <span className="text-primary">
                        {sectionIcons[label]}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-lg font-semibold text-foreground tracking-tight">
                        {label}
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {tools.length} {tools.length === 1 ? "outil" : "outils"}
                      </p>
                    </div>
                  </div>

                  {/* Tools Grid */}
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {tools.map((tool) => (
                      <div key={tool.href}>
                        <ToolCard {...tool} />
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
