"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Download, Plus, X, Save, CheckCircle2 } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type Session = "London" | "NY"
type Bias = "Haussier" | "Baissier" | "Neutre" | ""
type Decision = "green" | "yellow" | "red" | ""

type Rule = {
  id: string
  text: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function computeRecommendation(
  sleep: number,
  stress: number,
  focus: number,
  eurusd: Bias,
  gbpusd: Bias,
): Decision {
  if (sleep < 2 || stress < 2) return "red"
  if (sleep >= 4 && stress >= 4 && focus >= 4 && eurusd !== "" && gbpusd !== "") return "green"
  return "yellow"
}

// ─── Score labels ─────────────────────────────────────────────────────────────

const SCORE_LABELS: Record<number, string> = {
  1: "Très mauvais",
  2: "Mauvais",
  3: "Moyen",
  4: "Bon",
  5: "Excellent",
}

// ─── ScorePicker ──────────────────────────────────────────────────────────────

function ScorePicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          onClick={() => onChange(n)}
          title={SCORE_LABELS[n]}
          className={`rounded-full h-8 w-8 flex items-center justify-center text-sm font-bold transition-all ${
            value === n
              ? "bg-primary text-primary-foreground"
              : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

// ─── Bias options ─────────────────────────────────────────────────────────────

const BIAS_OPTIONS: { key: "Haussier" | "Baissier" | "Neutre"; label: string; color: string; bg: string }[] = [
  { key: "Haussier", label: "Haussier", color: "#27e6a3", bg: "#27e6a315" },
  { key: "Neutre",   label: "Neutre",   color: "#9ca3af", bg: "#9ca3af15" },
  { key: "Baissier", label: "Baissier", color: "#ff4d6d", bg: "#ff4d6d15" },
]

// ─── BiasRow ──────────────────────────────────────────────────────────────────

function BiasRow({ value, onChange }: { value: Bias; onChange: (b: Bias) => void }) {
  return (
    <div className="flex gap-2 flex-wrap">
      {BIAS_OPTIONS.map((opt) => (
        <button
          key={opt.key}
          onClick={() => onChange(value === opt.key ? "" : opt.key)}
          className="rounded-lg px-3 py-1.5 text-sm font-medium border transition-all"
          style={
            value === opt.key
              ? { borderColor: opt.color, backgroundColor: opt.bg, color: opt.color }
              : { borderColor: "rgba(255,255,255,0.1)", backgroundColor: "transparent", color: "#9ca3af" }
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// ─── Decision config ──────────────────────────────────────────────────────────

const DECISION_OPTIONS: {
  key: "green" | "yellow" | "red"
  emoji: string
  label: string
  sub: string
  color: string
  bg: string
}[] = [
  { key: "green",  emoji: "🟢", label: "Feu Vert",      sub: "Je trade",             color: "#27e6a3", bg: "#27e6a312" },
  { key: "yellow", emoji: "🟡", label: "Réduire risque", sub: "50% du risque normal", color: "#f59e0b", bg: "#f59e0b12" },
  { key: "red",    emoji: "🔴", label: "Feu Rouge",      sub: "Je ne trade pas",      color: "#ff4d6d", bg: "#ff4d6d12" },
]

const RECOMMENDATION_LABEL: Record<string, string> = {
  green:  "Conditions optimales — vous pouvez trader normalement",
  yellow: "Conditions acceptables — restez prudent",
  red:    "Conditions déconseillées — évitez de trader",
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function WarRoomPage() {
  const [mounted, setMounted] = useState(false)
  const [session, setSession] = useState<Session>("London")
  const [date, setDate] = useState("")
  const [eurusdBias, setEurusdBias] = useState<Bias>("")
  const [gbpusdBias, setGbpusdBias] = useState<Bias>("")
  const [keyLevels, setKeyLevels] = useState("")
  const [rules, setRules] = useState<Rule[]>([])
  const [checkedRules, setCheckedRules] = useState<string[]>([])
  const [sleepScore, setSleepScore] = useState<number>(3)
  const [focusScore, setFocusScore] = useState<number>(3)
  const [stressScore, setStressScore] = useState<number>(3)
  const [decision, setDecision] = useState<Decision>("")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  // Rules management
  const [showRuleInput, setShowRuleInput] = useState(false)
  const [newRuleText, setNewRuleText] = useState("")

  // ── Data loaders ────────────────────────────────────────────────────────────

  const loadRules = useCallback(() => {
    fetch("/api/trading-rules")
      .then(async (r) => {
        if (r.status === 401) { window.location.href = "/login"; return }
        if (!r.ok) return null
        return r.json()
      })
      .then((data) => data && setRules(data))
      .catch(() => {})
  }, [])

  const loadWarRoom = useCallback((d: string, s: Session) => {
    if (!d) return
    fetch(`/api/war-room?date=${d}&session=${s}`)
      .then(async (r) => {
        if (r.status === 401) { window.location.href = "/login"; return }
        if (r.status === 404 || !r.ok) return null
        return r.json()
      })
      .then((data) => {
        if (!data) return
        if (data.eurusdBias)             setEurusdBias(data.eurusdBias)
        if (data.gbpusdBias)             setGbpusdBias(data.gbpusdBias)
        if (data.keyLevels   !== undefined) setKeyLevels(data.keyLevels)
        if (data.checkedRules)           setCheckedRules(data.checkedRules)
        if (data.sleepScore  !== undefined) setSleepScore(data.sleepScore)
        if (data.focusScore  !== undefined) setFocusScore(data.focusScore)
        if (data.stressScore !== undefined) setStressScore(data.stressScore)
        if (data.decision)               setDecision(data.decision)
        if (data.notes       !== undefined) setNotes(data.notes)
      })
      .catch(() => {})
  }, [])

  // ── Effects ─────────────────────────────────────────────────────────────────

  // Mount: set date and load rules once
  useEffect(() => {
    setMounted(true)
    setDate(todayLocal())
  }, [])

  useEffect(() => {
    if (!mounted) return
    loadRules()
  }, [mounted, loadRules])

  // Re-fetch war room whenever date or session changes (also covers initial load once date is set)
  useEffect(() => {
    if (!mounted || !date) return
    loadWarRoom(date, session)
  }, [mounted, date, session, loadWarRoom])

  // ── Import bias from daily report ────────────────────────────────────────────

  const importBias = () => {
    fetch("/api/daily-report")
      .then(async (r) => {
        if (!r.ok) return null
        return r.json()
      })
      .then((data) => {
        if (!data) return
        const eu = data?.eurusd?.bias?.finalBias
        const gb = data?.gbpusd?.bias?.finalBias
        if (eu) setEurusdBias(eu)
        if (gb) setGbpusdBias(gb)
      })
      .catch(() => {})
  }

  // ── Rule helpers ─────────────────────────────────────────────────────────────

  const toggleRule = (id: string) => {
    setCheckedRules((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id],
    )
  }

  const addRule = async () => {
    const text = newRuleText.trim()
    if (!text) return
    await fetch("/api/trading-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    })
    setNewRuleText("")
    setShowRuleInput(false)
    loadRules()
  }

  const deleteRule = async (id: string) => {
    await fetch(`/api/trading-rules?id=${id}`, { method: "DELETE" })
    setRules((prev) => prev.filter((r) => r.id !== id))
    setCheckedRules((prev) => prev.filter((r) => r !== id))
  }

  // ── Save ─────────────────────────────────────────────────────────────────────

  const save = async () => {
    setSaving(true)
    await fetch("/api/war-room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        session,
        eurusdBias,
        gbpusdBias,
        keyLevels,
        checkedRules,
        sleepScore,
        focusScore,
        stressScore,
        decision: decision || recommendation,
        notes,
      }),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  // ── Auto recommendation ──────────────────────────────────────────────────────

  const recommendation = computeRecommendation(sleepScore, stressScore, focusScore, eurusdBias, gbpusdBias)
  const recommendationConfig = DECISION_OPTIONS.find((o) => o.key === recommendation)

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={true}
        variant="toolbox"
        title="War Room"
        subtitle="Préparation pré-session"
      />

      <main className="flex-1 overflow-y-auto p-4 pb-24 lg:p-6 lg:pb-28">
        {!mounted ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="max-w-5xl mx-auto space-y-5">

            {/* ── Top bar ── */}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-sm text-foreground outline-none focus:border-primary/50 transition-all"
              />

              {/* Session toggle */}
              <div className="flex rounded-lg border border-border/60 overflow-hidden">
                {(["London", "NY"] as Session[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSession(s)}
                    className={`px-4 py-1.5 text-sm font-medium transition-all ${
                      session === s
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary/20 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* Import bias */}
              <button
                onClick={importBias}
                className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all"
              >
                <Download className="h-3.5 w-3.5" />
                Importer le biais
              </button>
            </div>

            {/* ── Two-column grid ── */}
            <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">

              {/* ═══ LEFT COLUMN ═══ */}
              <div className="space-y-4">

                {/* Bias du jour */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bias du jour</p>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <span className="text-xs font-mono text-muted-foreground">EURUSD</span>
                      <BiasRow value={eurusdBias} onChange={setEurusdBias} />
                    </div>
                    <div className="h-px bg-border/40" />
                    <div className="space-y-1.5">
                      <span className="text-xs font-mono text-muted-foreground">GBPUSD</span>
                      <BiasRow value={gbpusdBias} onChange={setGbpusdBias} />
                    </div>
                  </div>
                </div>

                {/* Niveaux clés */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Niveaux clés</p>
                  <textarea
                    value={keyLevels}
                    onChange={(e) => setKeyLevels(e.target.value)}
                    placeholder={"Support / Résistance majeurs\nOB non mitigés\nEQH / EQL\nAsia H/L\nPrev Day H/L…"}
                    className="w-full min-h-[130px] resize-y rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 focus:bg-secondary/20 transition-all font-mono leading-relaxed"
                  />
                </div>

                {/* Notes libres */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Notes libres</p>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contexte macro, catalyseurs du jour, scénarios alternatifs, points d'attention…"
                    className="w-full min-h-[100px] resize-y rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 focus:bg-secondary/20 transition-all font-mono leading-relaxed"
                  />
                </div>
              </div>

              {/* ═══ RIGHT COLUMN ═══ */}
              <div className="space-y-4">

                {/* État mental */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">État mental</p>
                  <div className="space-y-4">

                    {/* Sommeil */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">Sommeil</p>
                        <p className="text-xs text-muted-foreground">{SCORE_LABELS[sleepScore]}</p>
                      </div>
                      <ScorePicker value={sleepScore} onChange={setSleepScore} />
                    </div>

                    <div className="h-px bg-border/40" />

                    {/* Focus */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">Focus</p>
                        <p className="text-xs text-muted-foreground">{SCORE_LABELS[focusScore]}</p>
                      </div>
                      <ScorePicker value={focusScore} onChange={setFocusScore} />
                    </div>

                    <div className="h-px bg-border/40" />

                    {/* Calme (stress inversé) */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">Calme</p>
                        <p className="text-xs text-muted-foreground">
                          {stressScore <= 2 ? "Trop stressé" : SCORE_LABELS[stressScore]}
                        </p>
                      </div>
                      <ScorePicker value={stressScore} onChange={setStressScore} />
                    </div>
                  </div>
                </div>

                {/* Mes règles */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Mes règles</p>
                    {rules.length > 0 && (
                      <span
                        className="text-xs font-semibold tabular-nums"
                        style={{ color: checkedRules.length === rules.length ? "#27e6a3" : "#9ca3af" }}
                      >
                        {checkedRules.length}/{rules.length} validées
                      </span>
                    )}
                  </div>

                  {rules.length === 0 && !showRuleInput && (
                    <p className="text-xs text-muted-foreground/60 italic">
                      Aucune règle définie. Ajoutez vos règles personnelles de trading.
                    </p>
                  )}

                  <div className="space-y-1">
                    {rules.map((rule) => (
                      <div
                        key={rule.id}
                        className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-secondary/30 transition-all group"
                      >
                        <input
                          type="checkbox"
                          id={`rule-${rule.id}`}
                          checked={checkedRules.includes(rule.id)}
                          onChange={() => toggleRule(rule.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary cursor-pointer"
                        />
                        <label
                          htmlFor={`rule-${rule.id}`}
                          className="flex-1 text-sm text-foreground cursor-pointer leading-snug"
                        >
                          {rule.text}
                        </label>
                        <button
                          onClick={() => deleteRule(rule.id)}
                          className="shrink-0 rounded p-0.5 text-muted-foreground/30 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                          title="Supprimer cette règle"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {showRuleInput ? (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newRuleText}
                        onChange={(e) => setNewRuleText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addRule()
                          if (e.key === "Escape") { setShowRuleInput(false); setNewRuleText("") }
                        }}
                        placeholder="Ex : Ne pas trader contre le biais HTF…"
                        autoFocus
                        className="flex-1 rounded-lg border border-border/60 bg-secondary/10 px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 transition-all"
                      />
                      <button
                        onClick={addRule}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-all"
                      >
                        Ajouter
                      </button>
                      <button
                        onClick={() => { setShowRuleInput(false); setNewRuleText("") }}
                        className="rounded-lg border border-border/60 px-2 py-1.5 text-muted-foreground hover:text-foreground transition-all"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowRuleInput(true)}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors pt-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter une règle
                    </button>
                  )}
                </div>

                {/* Décision finale */}
                <div className="rounded-xl border border-border/60 bg-secondary/20 p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Décision finale</p>

                  <div className="grid grid-cols-3 gap-2">
                    {DECISION_OPTIONS.map((opt) => {
                      const active = decision === opt.key
                      return (
                        <button
                          key={opt.key}
                          onClick={() => setDecision(decision === opt.key ? "" : opt.key)}
                          className="rounded-xl border-2 p-3 text-center transition-all"
                          style={
                            active
                              ? { borderColor: opt.color, backgroundColor: opt.bg }
                              : { borderColor: "rgba(255,255,255,0.08)", backgroundColor: "transparent" }
                          }
                        >
                          <div className="text-xl mb-1">{opt.emoji}</div>
                          <p
                            className="text-xs font-bold leading-tight"
                            style={{ color: active ? opt.color : "#9ca3af" }}
                          >
                            {opt.label}
                          </p>
                          <p
                            className="text-[10px] mt-0.5 leading-tight"
                            style={{ color: active ? opt.color + "bb" : "#6b7280" }}
                          >
                            {opt.sub}
                          </p>
                        </button>
                      )
                    })}
                  </div>

                  {/* Auto recommendation badge */}
                  <div className="flex items-center gap-2.5 rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5">
                    <span className="text-lg shrink-0">{recommendationConfig?.emoji}</span>
                    <div>
                      <p className="text-xs font-semibold text-foreground">Recommandation automatique</p>
                      <p className="text-[11px] text-muted-foreground leading-snug">
                        {RECOMMENDATION_LABEL[recommendation]}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ── Sticky save bar ── */}
      {mounted && (
        <div className="fixed bottom-0 left-0 right-0 border-t border-border/60 bg-card/90 backdrop-blur px-4 py-3 lg:px-6">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground hidden sm:block">
              Session <span className="font-semibold text-foreground">{session}</span>
              {date && (
                <> · <span className="font-mono">{date}</span></>
              )}
            </p>
            <button
              onClick={save}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-all ml-auto"
            >
              {saved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Sauvegardé
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {saving ? "Sauvegarde…" : "Sauvegarder la session"}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
