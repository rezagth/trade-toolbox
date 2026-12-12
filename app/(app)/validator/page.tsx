"use client"
import { useEffect, useState } from "react"
import { useStore } from "@/lib/store"
import { SetupModal } from "@/components/smc/setup-modal"
import { ValidatorDashboard } from "@/components/smc/validator-dashboard"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"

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
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-foreground">SMC Validator</h1>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Créer un setup
        </Button>
      </div>
      <main className="flex-1 overflow-y-auto">
        <ValidatorDashboard />
      </main>
      <SetupModal open={modalOpen} onOpenChange={setModalOpen} />
    </div>
  )
}