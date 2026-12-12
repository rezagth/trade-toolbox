import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Layers, Zap, BarChart2, Shield, GitMerge, TrendingUp, ChevronRight, Maximize2, Activity, AlignCenter, Droplets, Crosshair, ListOrdered, Clock, Triangle, GitCompare } from "lucide-react"

const concepts = [
  {
    slug: "order-block",
    title: "Order Block",
    shortTitle: "OB",
    description: "Zone où les institutions ont placé des ordres avant une impulsion forte.",
    icon: Layers,
    color: "text-red-400",
    bg: "bg-red-400/10",
    border: "hover:border-red-400/40",
    tags: ["BOS", "CHoCH", "Impulsion"],
  },
  {
    slug: "fvg",
    title: "Fair Value Gap",
    shortTitle: "FVG",
    description: "Zone sans chevauchement après une impulsion — déséquilibre de prix.",
    icon: Zap,
    color: "text-primary",
    bg: "bg-primary/10",
    border: "hover:border-primary/40",
    tags: ["3 bougies", "Déséquilibre", "Comblé/Non"],
  },
  {
    slug: "premium-discount",
    title: "Premium / Discount",
    shortTitle: "PD",
    description: "Zones chères ou bon marché pour des entrées optimales (OTE 61.8–78.6%).",
    icon: BarChart2,
    color: "text-success",
    bg: "bg-success/10",
    border: "hover:border-success/40",
    tags: ["OTE", "Midpoint", "Fibonacci"],
  },
  {
    slug: "breaker-block",
    title: "Breaker Block",
    shortTitle: "BB",
    description: "Ancien Order Block devenu support/résistance après cassure de structure.",
    icon: Shield,
    color: "text-orange-400",
    bg: "bg-orange-400/10",
    border: "hover:border-orange-400/40",
    tags: ["Flip", "Support/Résistance", "Cassure"],
  },
  {
    slug: "mitigation-block",
    title: "Mitigation Block",
    shortTitle: "MB",
    description: "OB ou FVG partiellement comblé, revisité avec réaction nette.",
    icon: GitMerge,
    color: "text-purple-400",
    bg: "bg-purple-400/10",
    border: "hover:border-purple-400/40",
    tags: ["Partiellement comblé", "Réaction", "Validité"],
  },
  {
    slug: "market-structure",
    title: "Market Structure",
    shortTitle: "MS",
    description: "BOS et CHoCH définissent la direction et le contexte multi-timeframe.",
    icon: TrendingUp,
    color: "text-yellow-400",
    bg: "bg-yellow-400/10",
    border: "hover:border-yellow-400/40",
    tags: ["BOS", "CHoCH", "Multi-TF"],
  },
  {
    slug: "external-ob",
    title: "OB Externe",
    shortTitle: "EOB",
    description: "Order Block qui se forme lors d'une cassure de structure externe (swing majeur).",
    icon: Maximize2,
    color: "text-rose-400",
    bg: "bg-rose-400/10",
    border: "hover:border-rose-400/40",
    tags: ["Structure externe", "Displacement", "HTF"],
  },
  {
    slug: "external-fvg",
    title: "FVG Externe",
    shortTitle: "EFVG",
    description: "Fair Value Gap créé lors du displacement qui casse la structure externe.",
    icon: Activity,
    color: "text-teal-400",
    bg: "bg-teal-400/10",
    border: "hover:border-teal-400/40",
    tags: ["Displacement", "Liquidity grab", "Haute probabilité"],
  },
  {
    slug: "equal-highs-lows",
    title: "Equal Highs / Equal Lows",
    shortTitle: "EQH/EQL",
    description: "Niveaux de liquidité visibles où les stops sont concentrés — cibles institutionnelles.",
    icon: AlignCenter,
    color: "text-amber-400",
    bg: "bg-amber-400/10",
    border: "hover:border-amber-400/40",
    tags: ["BSL", "SSL", "Liquidity"],
  },
  {
    slug: "liquidity",
    title: "Liquidité BSL/SSL",
    shortTitle: "LIQ",
    description: "Buy-Side et Sell-Side Liquidity — où les institutions chassent les stops.",
    icon: Droplets,
    color: "text-sky-400",
    bg: "bg-sky-400/10",
    border: "hover:border-sky-400/40",
    tags: ["BSL", "SSL", "Stop Hunt"],
  },
  {
    slug: "inducement",
    title: "Inducement",
    shortTitle: "IDM",
    description: "Faux mouvement de liquidité qui précède le vrai setup — piège à traders.",
    icon: Crosshair,
    color: "text-pink-400",
    bg: "bg-pink-400/10",
    border: "hover:border-pink-400/40",
    tags: ["Faux BOS", "Piège", "IDM"],
  },
  {
    slug: "pd-array",
    title: "PD Array Hierarchy",
    shortTitle: "PDA",
    description: "Ordre de priorité des zones institutionnelles — quelle zone choisir.",
    icon: ListOrdered,
    color: "text-indigo-400",
    bg: "bg-indigo-400/10",
    border: "hover:border-indigo-400/40",
    tags: ["Priorité", "Confluence", "Zones"],
  },
  {
    slug: "sessions",
    title: "Sessions & Killzones",
    shortTitle: "KZ",
    description: "Heures de trading ICT — quand le marché est actionnable.",
    icon: Clock,
    color: "text-lime-400",
    bg: "bg-lime-400/10",
    border: "hover:border-lime-400/40",
    tags: ["London", "New York", "Horaires"],
  },
  {
    slug: "power-of-3",
    title: "Power of 3",
    shortTitle: "AMD",
    description: "Accumulation → Manipulation → Distribution : modèle de delivery journalier ICT.",
    icon: Triangle,
    color: "text-violet-400",
    bg: "bg-violet-400/10",
    border: "hover:border-violet-400/40",
    tags: ["AMD", "Manipulation", "Open/Close"],
  },
  {
    slug: "smt-divergence",
    title: "SMT Divergence",
    shortTitle: "SMT",
    description: "Divergence entre paires corrélées — signal d'invalidation du mouvement en cours.",
    icon: GitCompare,
    color: "text-fuchsia-400",
    bg: "bg-fuchsia-400/10",
    border: "hover:border-fuchsia-400/40",
    tags: ["DXY", "Corrélation", "Confirmation"],
  },
]

export default function CheatsheetPage() {
  return (
    <div>
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-foreground">Patterns ICT / SMC</h2>
        <p className="text-sm text-muted-foreground">
          Clique sur un concept pour voir les règles, illustrations et checklist.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {concepts.map((concept) => {
          const Icon = concept.icon
          return (
            <Card
              key={concept.slug}
              className={`card-elevated card-hover border-border transition-colors ${concept.border}`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${concept.bg}`}>
                    <Icon className={`h-4 w-4 ${concept.color}`} />
                  </div>
                  <div>
                    <CardTitle className="text-sm font-semibold text-foreground">
                      {concept.title}
                    </CardTitle>
                    <span className={`text-xs font-mono font-bold ${concept.color}`}>
                      {concept.shortTitle}
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{concept.description}</p>
                <div className="flex flex-wrap gap-1">
                  {concept.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
                <Button asChild size="sm" variant="outline" className="w-full gap-1">
                  <Link href={`/cheatsheet/${concept.slug}`}>
                    Consulter
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
