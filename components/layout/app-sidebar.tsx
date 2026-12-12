'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BookOpen,
  Gauge,
  Terminal,
  Globe,
  CheckCircle2,
  Shield,
  TrendingUp,
  LogOut,
  Settings,
  ChevronRight,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Button } from '@/components/ui/button'

// Navigation items structure
const navigationItems = [
  {
    title: 'Terminal',
    url: '/terminal',
    icon: Terminal,
  },
  {
    title: 'Dashboard',
    url: '/dashboard',
    icon: Gauge,
    items: [],
  },
  {
    title: 'Analyse & Contexte',
    icon: Globe,
    items: [
      {
        title: 'Fundamental Engine',
        url: '/fundamental',
      },
      {
        title: 'Macro Calendar',
        url: '/macro-calendar',
      },
      {
        title: 'Daily Report',
        url: '/daily-report',
      },
      {
        title: 'Weekly Report',
        url: '/weekly-report',
      },
      {
        title: 'Correlation',
        url: '/correlation',
      },
      {
        title: 'Multi-Pair Cockpit',
        url: '/cockpit',
      },
    ],
  },
  {
    title: 'Exécution & Validation',
    icon: CheckCircle2,
    items: [
      {
        title: 'Position Size',
        url: '/position-size',
      },
      {
        title: 'SMC Validator',
        url: '/validator',
      },
      {
        title: 'DR + SMT Tracker',
        url: '/dr-smt-tracker',
      },
    ],
  },
  {
    title: 'Discipline & Risque',
    icon: Shield,
    items: [
      {
        title: 'War Room',
        url: '/war-room',
      },
      {
        title: 'Risk Manager',
        url: '/risk-manager',
      },
      {
        title: 'Daily Journal',
        url: '/daily-journal',
      },
    ],
  },
  {
    title: 'Apprentissage',
    url: '/cheatsheet',
    icon: BookOpen,
    items: [],
  },
  {
    title: 'Optimisation',
    icon: TrendingUp,
    items: [
      {
        title: 'Edge Analyzer',
        url: '/analytics',
      },
      {
        title: 'News Impact',
        url: '/news-impact',
      },
      {
        title: 'Playbook Builder',
        url: '/playbooks',
      },
      {
        title: 'Session Planner',
        url: '/planner',
      },
      {
        title: 'Liquidity Map',
        url: '/liquidity-map',
      },
      {
        title: 'Risk Simulator',
        url: '/risk-simulator',
      },
      {
        title: 'Drawdown Recovery',
        url: '/drawdown-recovery',
      },
    ],
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const { setOpen } = useSidebar()

  // Check if a menu item or its children are active
  const isItemActive = (item: any): boolean => {
    if (item.url && pathname === item.url) return true
    if (item.items?.length > 0) {
      return item.items.some((subItem: any) => pathname === subItem.url)
    }
    return false
  }

  const handleNavClick = () => {
    // Close mobile sidebar after navigation
    if (window.innerWidth < 1024) {
      setOpen(false)
    }
  }

  return (
    <Sidebar className="border-r border-border/70 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      {/* Header */}
      <SidebarHeader className="border-b border-border/70 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary/20 to-primary/10 group-hover:from-primary/30 group-hover:to-primary/20 transition-all duration-200">
            <Gauge className="h-4 w-4 text-primary" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-foreground leading-tight">
              Trading OS
            </span>
            <span className="text-xs text-muted-foreground leading-tight">
              SMC Toolbox
            </span>
          </div>
        </Link>
      </SidebarHeader>

      {/* Navigation Content */}
      <SidebarContent className="px-1 py-3">
        <SidebarMenu className="gap-1">
          {navigationItems.map((item, index) => {
            const Icon = item.icon
            const isActive = isItemActive(item)
            const hasSubItems = item.items && item.items.length > 0

            if (!hasSubItems && item.url) {
              // Direct link item (no children)
              return (
                <SidebarMenuItem key={index}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive}
                    onClick={handleNavClick}
                    className={cn(
                      'mx-2 h-9 rounded-md border border-transparent transition-all duration-200',
                      isActive && 'bg-primary/10 text-primary shadow-sm'
                    )}
                  >
                    <Link href={item.url} className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-sm font-medium">{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            }

            // Collapsible group items
            return (
              <SidebarMenuItem key={index}>
                <Collapsible defaultOpen={isActive} className="group/collapsible">
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      className={cn(
                        'mx-2 h-9 rounded-md border border-transparent transition-all duration-200',
                        isActive && 'bg-primary/10 text-primary'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-sm font-medium">{item.title}</span>
                      <ChevronRight className="ml-auto h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub className="ml-6 mt-1 border-l border-border/40 pl-0">
                      {item.items?.map((subItem, subIndex) => {
                        const subIsActive = pathname === subItem.url
                        return (
                          <SidebarMenuSubItem key={subIndex}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={subIsActive}
                              onClick={handleNavClick}
                              className={cn(
                                'rounded-md border border-transparent transition-all duration-200',
                                subIsActive &&
                                  'bg-primary/10 text-primary font-medium pl-3'
                              )}
                            >
                              <Link href={subItem.url} className="px-0 text-xs">
                                {subItem.title}
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        )
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t border-border/70 px-2 py-3">
        <div className="flex flex-col gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 justify-start gap-2 rounded-md border border-transparent text-xs text-muted-foreground hover:border-border/50 hover:text-foreground"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 justify-start gap-2 rounded-md border border-transparent text-xs text-muted-foreground hover:border-destructive/20 hover:text-destructive"
            asChild
          >
            <a href="/api/auth/logout">
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </a>
          </Button>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
