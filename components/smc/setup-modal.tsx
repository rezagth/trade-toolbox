"use client"

import { useState, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  useStore,
  getScoreNiveaux,
  getRiskPercent,
  getRRRatio,
  isSetupValid,
  PATTERN_CATEGORIES,
  LEVEL_TYPES,
  type Pattern,
  type LevelType,
  type SetupInput,
  type Session,
  type Paire,
} from "@/lib/store"
import {
  ArrowUpDown,
  Zap,
  Layers,
  Target,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
} from "lucide-react"

const STEPS = [
  { title: "Contexte", icon: Layers },
  { title: "Cassure daily range", icon: ArrowUpDown },
  { title: "SMT Divergence", icon: Zap },
  { title: "Pattern M5", icon: Layers },
  { title: "Niveaux", icon: Target },
]

const sessions: Session[] = ["London", "NY"]
const paires: Paire[] = ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"]

const TF_KEYS = ["h1", "h4", "d1"] as const

interface SetupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SetupModal({ open, onOpenChange }: SetupModalProps) {
  const store = useStore()
  const [step, setStep] = useState(0)
  const [success, setSuccess] = useState(false)

  const entryNum = parseFloat(store.entry) || 0
  const slNum = parseFloat(store.sl) || 0
  const tpNum = parseFloat(store.tp) || 0
  const scoreNiveaux = getScoreNiveaux(store.niveaux, store.dxyAligned)
  const riskPercent = getRiskPercent(entryNum, slNum)
  const rrRatio = getRRRatio(entryNum, slNum, tpNum)

  const canProceed = [
    true,
    store.cassureH1,
    store.smtM5,
    store.patternM5 !== null,
    scoreNiveaux >= 3,
  ]

  const allValid = isSetupValid({
    cassureH1: store.cassureH1,
    smtM5: store.smtM5,
    patternM5: store.patternM5,
    scoreNiveaux,
    riskPercent,
    rrRatio,
  })

  const handleValidate = useCallback(() => {
    if (!allValid) return

    const setup: SetupInput = {
      date: new Date().toISOString().split("T")[0],
      session: store.session,
      paire: store.paire,
      cassureH1: true,
      smtM5: true,
      patternM5: store.patternM5 as Pattern,
      niveaux: {
        h1: { ...store.niveaux.h1 },
        h4: { ...store.niveaux.h4 },
        d1: { ...store.niveaux.d1 },
      },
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

    import("canvas-confetti").then((mod) => {
      mod.default({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ["#00e5ff", "#00ff88", "#ffffff"],
      })
    })

    setTimeout(() => {
      setSuccess(false)
      setStep(0)
      onOpenChange(false)
    }, 1500)
  }, [allValid, store, scoreNiveaux, entryNum, slNum, tpNum, riskPercent, rrRatio, onOpenChange])

  const handleClose = (v: boolean) => {
    if (!v) {
      setStep(0)
      store.resetForm()
    }
    onOpenChange(v)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg panel-surface subtle-ring text-card-foreground">
        <DialogHeader>
          <DialogTitle className="text-foreground">
            Nouveau setup — Étape {step + 1}/5
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Complétez chaque étape pour valider un setup SMC conforme.
          </DialogDescription>
        </DialogHeader>

        <Progress
          value={((step + 1) / 5) * 100}
          className="h-1.5 bg-secondary [&>div]:bg-primary"
        />

        <div className="flex gap-2 my-2">
          {STEPS.map((s, i) => {
            const Icon = s.icon
            return (
              <div
                key={s.title}
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs transition-colors ${
                  i === step
                    ? "bg-primary text-primary-foreground"
                    : i < step
                    ? "bg-success/20 text-success"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
            )
          })}
        </div>

        {success ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/20">
              <CheckCircle className="h-8 w-8 text-success" />
            </div>
            <p className="text-lg font-bold text-success">Setup validé</p>
          </div>
        ) : (
          <div className="min-h-[180px]">
            {step === 0 && (
              <div className="flex flex-col gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Sélectionnez la session et la paire pour ce trade.
                </p>
                <div className="grid gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground">Session</label>
                    <Select
                      value={store.session}
                      onValueChange={(v) => store.setSession(v as Session)}
                    >
                      <SelectTrigger className="mt-1 w-full bg-secondary text-secondary-foreground border-border">
                        <SelectValue placeholder="Choisir une session" />
                      </SelectTrigger>
                      <SelectContent>
                        {sessions.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s === "NY" ? "New York" : s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Paire</label>
                    <Select
                      value={store.paire}
                      onValueChange={(v) => store.setPaire(v as Paire)}
                    >
                      <SelectTrigger className="mt-1 w-full bg-secondary text-secondary-foreground border-border">
                        <SelectValue placeholder="Choisir une paire" />
                      </SelectTrigger>
                      <SelectContent>
                        {paires.map((p) => (
                          <SelectItem key={p} value={p}>
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Tags (séparés par des virgules)</label>
                    <Input
                      value={store.tagsInput}
                      onChange={(e) => store.setTagsInput(e.target.value)}
                      placeholder="ex: news, london, tendance"
                      className="mt-1 bg-secondary text-secondary-foreground border-border"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">Notes</label>
                    <Textarea
                      value={store.notes}
                      onChange={(e) => store.setNotes(e.target.value)}
                      placeholder="Contexte, biais, raison de l'entrée..."
                      className="mt-1 min-h-[90px] bg-secondary text-secondary-foreground border-border"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Confirmez la cassure du daily range.
                </p>
                <div className="flex items-center justify-between rounded-lg bg-secondary p-4">
                  <span className="text-sm font-medium text-foreground">
                    Cassure daily range confirmée
                  </span>
                  <Switch
                    checked={store.cassureH1}
                    onCheckedChange={store.setCassureH1}
                    className="data-[state=checked]:bg-success"
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-col gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Confirmez la divergence SMT en M5.
                </p>
                <div className="flex items-center justify-between rounded-lg bg-secondary p-4">
                  <span className="text-sm font-medium text-foreground">
                    SMT divergence confirmée
                  </span>
                  <Switch
                    checked={store.smtM5}
                    onCheckedChange={store.setSmtM5}
                    className="data-[state=checked]:bg-success"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Sélectionnez le pattern M5 (retournement ou continuation).
                </p>
                <Select
                  value={store.patternM5 ?? ""}
                  onValueChange={(v) => store.setPatternM5(v as Pattern)}
                >
                  <SelectTrigger className="w-full bg-secondary text-secondary-foreground border-border">
                    <SelectValue placeholder="Sélectionner un pattern" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel className="text-xs text-primary font-semibold">
                        Retournement
                      </SelectLabel>
                      {PATTERN_CATEGORIES.Retournement.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                    <SelectGroup>
                      <SelectLabel className="text-xs text-primary font-semibold">
                        Continuation
                      </SelectLabel>
                      {PATTERN_CATEGORIES.Continuation.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            )}

            {step === 4 && (
              <div className="flex flex-col gap-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Sélectionnez les timeframes et le type de niveau associé.
                </p>
                <div className="flex flex-col gap-3 rounded-lg bg-secondary p-4">
                  {TF_KEYS.map((key) => {
                    const niveau = store.niveaux[key]
                    return (
                      <div key={key} className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                          <Checkbox
                            checked={niveau.active}
                            onCheckedChange={(v) =>
                              store.setNiveauActive(key, v === true)
                            }
                          />
                          <span className="font-medium">{key.toUpperCase()}</span>
                          {niveau.active && niveau.type !== "Aucun" && (
                            <Badge
                              variant="outline"
                              className="ml-auto text-xs border-primary/30 text-primary"
                            >
                              {niveau.type}
                            </Badge>
                          )}
                        </label>
                        {niveau.active && (
                          <Select
                            value={niveau.type === "Aucun" ? "" : niveau.type}
                            onValueChange={(v) =>
                              store.setNiveauType(key, v as LevelType)
                            }
                          >
                            <SelectTrigger className="ml-6 h-8 w-auto bg-card text-card-foreground border-border text-xs">
                              <SelectValue placeholder="Type de niveau" />
                            </SelectTrigger>
                            <SelectContent>
                              {LEVEL_TYPES.map((t) => (
                                <SelectItem key={t} value={t} className="text-xs">
                                  {t}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    )
                  })}
                  <label className="mt-1 flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <Checkbox
                      checked={store.dxyAligned}
                      onCheckedChange={(v) => store.setDxyAligned(v === true)}
                    />
                    <span className="font-medium">Alignement EURUSD + DXY</span>
                    {store.dxyAligned && (
                      <Badge
                        variant="outline"
                        className="ml-auto text-xs border-primary/30 text-primary"
                      >
                        +0.5 pt
                      </Badge>
                    )}
                  </label>
                </div>
                <p className="text-sm">
                  Score :{" "}
                  <span
                    className={`font-bold ${
                      scoreNiveaux >= 3 ? "text-success" : "text-destructive"
                    }`}
                  >
                    {scoreNiveaux % 1 === 0 ? scoreNiveaux : scoreNiveaux.toFixed(1)}/3
                  </span>
                </p>
              </div>
            )}

          </div>
        )}

        {!success && (
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="ghost"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              className="text-muted-foreground"
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Retour
            </Button>

            {step < 4 ? (
              <Button
                onClick={() => setStep((s) => s + 1)}
                disabled={!canProceed[step]}
                className="bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground"
              >
                Suivant
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={handleValidate}
                disabled={!allValid}
                className={`font-bold ${
                  allValid
                    ? "bg-primary text-primary-foreground glow-cyan hover:bg-primary/90"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                <CheckCircle className="mr-1 h-4 w-4" />
                Valider le setup
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
