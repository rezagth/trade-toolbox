import Link from "next/link"
import { ArrowLeft, AlertTriangle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Checklist } from "@/components/cheatsheet/checklist"
import { cn } from "@/lib/utils"

export interface ConceptPageProps {
  title: string
  shortTitle: string
  color: string
  bgColor: string
  borderColor: string
  definition: string
  logic: string
  rules: { title: string; items: string[] }[]
  checklist: { label: string; note?: string }[]
  mistakes: string[]
  diagrams: React.ReactNode
  placeholderImages?: { label: string; src?: string }[]
}

export function ConceptLayout({
  title,
  shortTitle,
  color,
  bgColor,
  borderColor,
  definition,
  logic,
  rules,
  checklist,
  mistakes,
  diagrams,
  placeholderImages,
}: ConceptPageProps) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Back nav */}
      <div className="flex items-center gap-2">
        <Link
          href="/cheatsheet"
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tous les concepts
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-sm text-foreground">{title}</span>
      </div>

      {/* Title block */}
      <div className={cn("rounded-xl border p-5", bgColor, borderColor)}>
        <div className="flex items-start gap-3">
          <span className={cn("font-mono text-3xl font-black", color)}>{shortTitle}</span>
          <div>
            <h1 className="text-2xl font-bold text-foreground">{title}</h1>
            <p className="mt-1 text-base text-muted-foreground">{definition}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        {/* Main content */}
        <div className="space-y-6">
          {/* Logic */}
          <section className="rounded-xl border border-border/60 bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Logique & Rôle
            </h2>
            <p className="text-sm leading-relaxed text-foreground">{logic}</p>
          </section>

          {/* Rules */}
          {rules.map((rule, i) => (
            <section key={i} className="rounded-xl border border-border/60 bg-card p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                {rule.title}
              </h2>
              <ul className="space-y-2">
                {rule.items.map((item, j) => (
                  <li key={j} className="flex items-start gap-2 text-sm">
                    <span className={cn("mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full", color.replace("text-", "bg-"))} />
                    <span className="text-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {/* Diagrams */}
          <section className="rounded-xl border border-border/60 bg-card p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Illustrations schématiques
            </h2>
            {diagrams}
          </section>

          {/* Placeholder images */}
          {placeholderImages && placeholderImages.length > 0 && (
            <section className="rounded-xl border border-border/60 bg-card p-5">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Exemples réels annotés
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {placeholderImages.map((img, i) => (
                  <div key={i} className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{img.label}</p>
                    {img.src ? (
                      <img
                        src={img.src}
                        alt={img.label}
                        className="w-full rounded-lg border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-border/60 bg-secondary/30">
                        <p className="text-xs text-muted-foreground">
                          📸 Ajoute ton screenshot ici
                          <br />
                          <span className="font-mono opacity-60">
                            public/cheatsheet/{title.toLowerCase().replace(/\s+/g, "-")}/{i + 1}.png
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Mistakes */}
          <section className="rounded-xl border border-destructive/20 bg-destructive/5 p-5">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <h2 className="text-sm font-semibold text-destructive">
                Erreurs fréquentes & pièges
              </h2>
            </div>
            <ul className="space-y-2">
              {mistakes.map((m, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-destructive" />
                  <span className="text-foreground">{m}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Sidebar checklist */}
        <div className="space-y-4">
          <Checklist items={checklist} className="lg:sticky lg:top-4" />
        </div>
      </div>
    </div>
  )
}
