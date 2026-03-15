"use client"

import { useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import {
  useStore,
  getScoreNiveaux,
  getRiskPercent,
  getRRRatio,
  isSetupValid,
  getValidationErrors,
  type SetupInput,
  type Pattern,
} from "@/lib/store"
import { CheckCircle } from "lucide-react"
import { NewsAlert } from "@/components/smc/news-alert"

export function ValidateButton() {
  const store = useStore()
  const [shaking, setShaking] = useState(false)
  const [success, setSuccess] = useState(false)

  const entryNum = parseFloat(store.entry) || 0
  const slNum = parseFloat(store.sl) || 0
  const tpNum = parseFloat(store.tp) || 0

  const scoreNiveaux = getScoreNiveaux(store.niveaux, store.dxyAligned)
  const riskPercent = getRiskPercent(entryNum, slNum)
  const rrRatio = getRRRatio(entryNum, slNum, tpNum)

  const validState = {
    cassureH1: store.cassureH1,
    smtM5: store.smtM5,
    patternM5: store.patternM5,
    scoreNiveaux,
    riskPercent,
    rrRatio,
  }

  const valid = isSetupValid(validState)
  const errors = getValidationErrors(validState)

  const handleValidate = useCallback(() => {
    if (!valid) {
      setShaking(true)
      setTimeout(() => setShaking(false), 500)
      return
    }

    const setup: SetupInput = {
      date: new Date().toISOString().split("T")[0],
      session: store.session,
      paire: store.paire,
      cassureH1: true,
      smtM5: true,
      patternM5: store.patternM5 as Pattern,
      niveaux: { ...store.niveaux },
      scoreNiveaux,
      dxyAligned: store.dxyAligned,
      tags: store.tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: store.notes.trim(),
      entry: entryNum,
      sl: slNum,
      tp: tpNum,
      riskPercent: parseFloat(riskPercent.toFixed(2)),
      rrRatio: parseFloat(rrRatio.toFixed(2)),
      status: "Valide",
    }

    store.addSetup(setup)
    store.resetForm()

    setSuccess(true)
    setTimeout(() => setSuccess(false), 2000)

    // Confetti
    import("canvas-confetti").then((mod) => {
      const confetti = mod.default
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.7 },
        colors: ["#00e5ff", "#00ff88", "#ffffff"],
      })
    })
  }, [valid, store, scoreNiveaux, entryNum, slNum, tpNum, riskPercent, rrRatio])

  return (
    <div className="flex flex-col items-center gap-2">
      <NewsAlert />
      <Button
        onClick={handleValidate}
        disabled={false}
        className={`w-full py-6 text-base font-bold transition-all duration-300 ${
          shaking ? "shake" : ""
        } ${
          valid
            ? "bg-primary text-primary-foreground glow-cyan hover:bg-primary/90"
            : "bg-muted text-muted-foreground cursor-not-allowed hover:bg-muted"
        }`}
      >
        <CheckCircle className="mr-2 h-5 w-5" />
        {success ? "Setup validé" : "Valider le setup"}
      </Button>

      {!valid && errors.length > 0 && (
        <div className="w-full rounded-lg bg-destructive/10 px-3 py-2">
          {errors.map((err) => (
            <p key={err} className="text-xs text-destructive">
              {err}
            </p>
          ))}
        </div>
      )}

      {success && (
        <div className="w-full rounded-lg bg-success/10 px-3 py-2 text-center">
          <p className="text-xs font-medium text-success">
            Setup enregistré avec succès.
          </p>
        </div>
      )}
    </div>
  )
}
