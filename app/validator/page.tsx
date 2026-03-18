"use client"

import { useEffect, useState } from "react"
import { useStore } from "@/lib/store"
import { SetupModal } from "@/components/smc/setup-modal"
import { ValidatorDashboard } from "@/components/smc/validator-dashboard"

export default function ValidatorPage() {
  const loadFromStorage = useStore((s) => s.loadFromStorage)
  const [modalOpen, setModalOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    loadFromStorage()
    setMounted(true)
  }, [loadFromStorage])

  if (!mounted) {
    return (
      <div className="flex h-full items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-background p-4 lg:p-6">
      <main className="flex-1 overflow-y-auto">
        <ValidatorDashboard />
      </main>

      <SetupModal open={modalOpen} onOpenChange={setModalOpen} />
    </div>
  )
}
