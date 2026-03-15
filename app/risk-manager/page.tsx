"use client"

import { useState, useEffect, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Shield, AlertTriangle, CheckCircle, Settings2, RefreshCw } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type RiskSettings = {
  accountBalance: number
  riskPerTrade: number
  dailyLimitPct: number
  weeklyLimitPct: number
  maxTradesDay: number
}

type PeriodStats = {
  date?: string
  weekStart?: string
  trades: number
  pnlR: number
  pnlPct: number
  limitUsedPct: number
  limitHit: boolean
  consecLosses?: number
}

type BreakerState = {
  active: boolean
  reasons: string[]
}

type RiskData = {
  settings: RiskSettings
  today: PeriodStats
  week: PeriodStats
  breaker: BreakerState
}

// ─── GaugeBar ─────────────────────────────────────────────────────────────────

function GaugeBar({ used, label, hit }: { used: number; label: string; hit: boolean }) {
  const color = hit ? "#ff4d6d" : used >= 70 ? "#f59e0b" : used >= 40 ? "#22d3ee" : "#27e6a3"
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold" style={{ color }}>{used.toFixed(0)}% utilisé</span>
      </div>
      <div className="h-2.5 rounded-full bg-border/30 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(used, 100)}%`, backgroundColor: color }} />
      </div>
    </div>
  )
}

// ─── SettingsForm ─────────────────────────────────────────────────────────────

function SettingsForm({ initial, onSave }: { initial: RiskSettings; onSave: (s: RiskSettings) => void }) {
  const [form, setForm] = useState<RiskSettings>(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const update = (k: keyof RiskSettings, v: string) => setForm((f) => ({ ...f, [k]: parseFloat(v) || 0 }))

  const save = async () => {
    setSaving(true)
    await fetch("/api/risk-manager", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
    setSaving(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
    onSave(form)
  }

  const fields: { key: keyof RiskSettings; label: string; unit: string; step: string }[] = [
    { key: "accountBalance",  label: "Balance compte",       unit: "$",  step: "100" },
    { key: "riskPerTrade",    label: "Risque par trade",     unit: "%",  step: "0.1" },
    { key: "dailyLimitPct",   label: "Limite perte / jour",  unit: "%",  step: "0.1" },
    { key: "weeklyLimitPct",  label: "Limite perte / sem.",  unit: "%",  step: "0.5" },
    { key: "maxTradesDay",    label: "Max trades / jour",    unit: "T",  step: "1" },
  ]

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Settings2 className="h-4 w-4 text-primary" /> Paramètres de risque
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {fields.map(({ key, label, unit, step }) => (
            <div key={key} className="space-y-1">
              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{label}</label>
              <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-secondary/20 px-2 py-1.5">
                <input
                  type="number"
                  step={step}
                  min="0"
                  value={form[key]}
                  onChange={(e) => update(key, e.target.value)}
                  className="w-full bg-transparent text-xs text-foreground outline-none tabular-nums"
                />
                <span className="shrink-0 text-[10px] text-muted-foreground">{unit}</span>
              </div>
            </div>
          ))}
        </div>
        <button onClick={save} disabled={saving}
          className="rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-all">
          {saved ? "Enregistré ✓" : saving ? "Sauvegarde…" : "Sauvegarder"}
        </button>
      </CardContent>
    </Card>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RiskManagerPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<RiskData | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    fetch("/api/risk-manager")
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { setMounted(true) }, [])
  useEffect(() => { if (mounted) load() }, [mounted, load])

  const isRed = data?.breaker.active ?? false

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header title="Risk Manager" subtitle="Circuit breaker & limites de risque" showBack showNewSetup={false} />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data ? (
          <p className="text-center text-sm text-muted-foreground py-16">Erreur de chargement</p>
        ) : (
          <div className="space-y-5 max-w-4xl mx-auto">

            {/* Circuit Breaker Banner */}
            <div className={`rounded-xl border-2 p-5 flex items-start gap-4 transition-all ${isRed ? "border-[#ff4d6d]/60 bg-[#ff4d6d]/06" : "border-[#27e6a3]/40 bg-[#27e6a3]/04"}`}>
              <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${isRed ? "bg-[#ff4d6d]/20" : "bg-[#27e6a3]/20"}`}>
                {isRed
                  ? <AlertTriangle className="h-5 w-5 text-[#ff4d6d]" />
                  : <CheckCircle className="h-5 w-5 text-[#27e6a3]" />}
              </div>
              <div className="flex-1">
                <p className={`text-base font-bold ${isRed ? "text-[#ff4d6d]" : "text-[#27e6a3]"}`}>
                  Circuit Breaker : {isRed ? "ACTIF — Stop de trading" : "OK — Trading autorisé"}
                </p>
                {isRed ? (
                  <div className="mt-2 space-y-1">
                    {data.breaker.reasons.map((r, i) => (
                      <p key={i} className="text-sm text-[#ff4d6d]/80">• {r}</p>
                    ))}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Ferme ta plateforme, fais une pause. Reviens demain avec l&apos;esprit clair.
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground mt-1">
                    Aucune limite franchie — continue à trader selon ton plan.
                  </p>
                )}
              </div>
              <button onClick={load} className="shrink-0 rounded-lg border border-border/50 bg-secondary/20 p-2 hover:bg-secondary/40 transition-all">
                <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>

            {/* Daily & Weekly cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Today */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Shield className="h-4 w-4 text-primary" />
                    Aujourd&apos;hui · {data.today.date}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Trades</p>
                      <p className={`text-2xl font-bold ${data.today.trades >= data.settings.maxTradesDay ? "text-[#ff4d6d]" : "text-foreground"}`}>{data.today.trades}</p>
                      <p className="text-[10px] text-muted-foreground">/ {data.settings.maxTradesDay}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">P&L (R)</p>
                      <p className={`text-2xl font-bold ${data.today.pnlR >= 0 ? "text-[#27e6a3]" : "text-[#ff4d6d]"}`}>
                        {data.today.pnlR >= 0 ? "+" : ""}{data.today.pnlR}R
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">P&L (%)</p>
                      <p className={`text-2xl font-bold ${data.today.pnlPct >= 0 ? "text-[#27e6a3]" : "text-[#ff4d6d]"}`}>
                        {data.today.pnlPct >= 0 ? "+" : ""}{data.today.pnlPct}%
                      </p>
                    </div>
                  </div>

                  <GaugeBar used={data.today.limitUsedPct} label={`Limite jour : -${data.settings.dailyLimitPct}%`} hit={data.today.limitHit} />

                  {(data.today.consecLosses ?? 0) > 0 && (
                    <div className={`rounded-lg px-3 py-2 text-xs ${(data.today.consecLosses ?? 0) >= 3 ? "bg-[#ff4d6d]/10 text-[#ff4d6d]" : "bg-amber-400/10 text-amber-400"}`}>
                      {data.today.consecLosses} SL consécutif{(data.today.consecLosses ?? 0) > 1 ? "s" : ""} — {(data.today.consecLosses ?? 0) >= 3 ? "pause obligatoire" : "vigilance accrue"}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* This week */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Shield className="h-4 w-4 text-primary" />
                    Semaine · depuis {data.week.weekStart}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Trades</p>
                      <p className="text-2xl font-bold text-foreground">{data.week.trades}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">P&L (R)</p>
                      <p className={`text-2xl font-bold ${data.week.pnlR >= 0 ? "text-[#27e6a3]" : "text-[#ff4d6d]"}`}>
                        {data.week.pnlR >= 0 ? "+" : ""}{data.week.pnlR}R
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">P&L (%)</p>
                      <p className={`text-2xl font-bold ${data.week.pnlPct >= 0 ? "text-[#27e6a3]" : "text-[#ff4d6d]"}`}>
                        {data.week.pnlPct >= 0 ? "+" : ""}{data.week.pnlPct}%
                      </p>
                    </div>
                  </div>

                  <GaugeBar used={data.week.limitUsedPct} label={`Limite semaine : -${data.settings.weeklyLimitPct}%`} hit={data.week.limitHit} />
                </CardContent>
              </Card>
            </div>

            {/* Settings form */}
            <SettingsForm
              initial={data.settings}
              onSave={(s) => setData((prev) => prev ? { ...prev, settings: s } : prev)}
            />

            {/* Rules reminder */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">Règles de discipline</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {[
                  `Limite journalière : arrêt si P&L atteint -${data.settings.dailyLimitPct}% du compte`,
                  `Limite hebdomadaire : arrêt si P&L atteint -${data.settings.weeklyLimitPct}% sur la semaine`,
                  `Max ${data.settings.maxTradesDay} trades par jour — au-delà, risque de sur-trading`,
                  `3 SL consécutifs → pause obligatoire (biais émotionnel probable)`,
                  `Risque par trade : ${data.settings.riskPerTrade}% · Balance : $${data.settings.accountBalance.toLocaleString("fr-FR")}`,
                ].map((rule, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <span className="mt-0.5 text-primary">•</span>
                    <span>{rule}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  )
}
