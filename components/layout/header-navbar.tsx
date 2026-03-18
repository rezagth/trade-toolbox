'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  RotateCw,
  LogOut,
  Home,
  Settings,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { SidebarTrigger } from '@/components/ui/sidebar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Separator } from '@/components/ui/separator'

// mapping of routes to breadcrumb labels
const routeLabels: Record<string, { label: string; parent?: string }> = {
  '/dashboard': { label: 'Dashboard', parent: '' },
  '/fundamental': { label: 'Fundamental Engine', parent: 'Analyse' },
  '/macro-calendar': { label: 'Macro Calendar', parent: 'Analyse' },
  '/daily-report': { label: 'Daily Report', parent: 'Analyse' },
  '/weekly-report': { label: 'Weekly Report', parent: 'Analyse' },
  '/correlation': { label: 'Correlation', parent: 'Analyse' },
  '/cockpit': { label: 'Multi-Pair Cockpit', parent: 'Analyse' },
  '/position-size': { label: 'Position Size', parent: 'Exécution' },
  '/validator': { label: 'SMC Validator', parent: 'Exécution' },
  '/dr-smt-tracker': { label: 'DR + SMT Tracker', parent: 'Exécution' },
  '/war-room': { label: 'War Room', parent: 'Discipline' },
  '/risk-manager': { label: 'Risk Manager', parent: 'Discipline' },
  '/daily-journal': { label: 'Daily Journal', parent: 'Discipline' },
  '/cheatsheet': { label: 'Apprentissage', parent: '' },
  '/analytics': { label: 'Edge Analyzer', parent: 'Optimisation' },
  '/news-impact': { label: 'News Impact', parent: 'Optimisation' },
  '/playbooks': { label: 'Playbook Builder', parent: 'Optimisation' },
  '/planner': { label: 'Session Planner', parent: 'Optimisation' },
  '/liquidity-map': { label: 'Liquidity Map', parent: 'Optimisation' },
  '/risk-simulator': { label: 'Risk Simulator', parent: 'Optimisation' },
  '/drawdown-recovery': { label: 'Drawdown Recovery', parent: 'Optimisation' },
}

export function HeaderNavbar() {
  const pathname = usePathname()
  const route = routeLabels[pathname] || {
    label: pathname.charAt(1).toUpperCase() + pathname.slice(2),
  }

  const handleRefresh = () => {
    window.location.reload()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex items-center justify-between h-14 px-4 gap-4">
        {/* Left: Sidebar trigger + Logo area */}
        <div className="flex items-center gap-2 min-w-0">
          <SidebarTrigger className="h-8 w-8" title="Masquer / afficher la sidebar" />
          <Separator orientation="vertical" className="h-6" />

          <Breadcrumb className="hidden md:flex">
            <BreadcrumbList>
              <BreadcrumbItem>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-auto px-2 text-xs gap-1"
                  asChild
                >
                  <Link href="/">
                    <Home className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Home</span>
                  </Link>
                </Button>
              </BreadcrumbItem>
              {route.parent && (
                <>
                  <BreadcrumbSeparator className="mx-1" />
                  <BreadcrumbItem>
                    <span className="text-xs text-muted-foreground">
                      {route.parent}
                    </span>
                  </BreadcrumbItem>
                </>
              )}
              <BreadcrumbSeparator className="mx-1" />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-xs font-medium">
                  {route.label}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </div>

        {/* Right: Action buttons */}
        <div className="flex items-center gap-2 ml-auto">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8"
            onClick={handleRefresh}
            title="Refresh page"
          >
            <RotateCw className="h-4 w-4" />
          </Button>

          <Separator orientation="vertical" className="h-5" />

          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8"
            asChild
            title="Settings"
          >
            <Link href="/settings">
              <Settings className="h-4 w-4" />
            </Link>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8"
            asChild
            title="Logout"
          >
            <a href="/api/auth/logout">
              <LogOut className="h-4 w-4" />
            </a>
          </Button>
        </div>
      </div>
    </header>
  )
}
