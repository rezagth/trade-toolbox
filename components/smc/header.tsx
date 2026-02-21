"use client"

import { Button } from "@/components/ui/button"
import Link from "next/link"
import { ArrowLeft, LogOut, Plus, TrendingUp, Wrench } from "lucide-react"

interface HeaderProps {
  onNewSetup?: () => void
  showNewSetup?: boolean
  showBack?: boolean
  title?: string
  subtitle?: string
  variant?: "tool" | "toolbox"
}

export function Header({
  onNewSetup,
  showNewSetup = true,
  showBack = true,
  title = "SMC Setup Lab",
  subtitle = "Validation Smart Money Concept",
  variant = "tool",
}: HeaderProps) {
  const Icon = variant === "toolbox" ? Wrench : TrendingUp

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/login"
  }

  return (
    <header className="flex items-center justify-between border-b border-border/70 bg-card/80 px-4 py-3 backdrop-blur lg:px-6">
      <div className="flex items-center gap-3">
        {showBack && (
          <Link
            href="/"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary/70 text-muted-foreground hover:text-foreground"
            aria-label="Retour à la toolbox"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <h1 className="text-lg font-bold tracking-tight text-foreground lg:text-xl">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden text-sm text-muted-foreground md:block">
          {subtitle}
        </span>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          className="text-muted-foreground hover:text-foreground"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Déconnexion</span>
        </Button>

        {showNewSetup && onNewSetup && (
          <Button
            onClick={onNewSetup}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Créer un setup</span>
            <span className="sm:hidden">Créer</span>
          </Button>
        )}
      </div>
    </header>
  )
}
