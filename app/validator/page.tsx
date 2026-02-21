"use client"

import { useEffect, useState } from "react"
import { useStore } from "@/lib/store"
import { Header } from "@/components/smc/header"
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
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        onNewSetup={() => setModalOpen(true)}
        variant="tool"
        title="SMC Setup Lab"
        subtitle="Validation Smart Money Concept"
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <ValidatorDashboard />
        </main>
      </div>

      <SetupModal open={modalOpen} onOpenChange={setModalOpen} />
    </div>
  )
}
