"use client"

import { useState, useMemo } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TrendingDown, TrendingUp, AlertTriangle, Calculator } from "lucide-react"

// ─── Preset drawdowns shown in the impact table ────────────────────────────
const PRESET_DRAWDOWNS = [5, 10, 15, 20, 25, 30]

// ─── Helper: recovery % needed from a given drawdown % ─────────────────────
function calcRecoveryNeeded(dd: number): number {
  if (dd >= 100) return Infinity
  return (1 / (1 - dd / 100) - 1) * 100
}

// ─── Helper: expected trades needed to recover ─────────────────────────────
function calcTradesNeeded(
  dd: number,
  riskPerTrade: number,
  rrRatio: number,
  winrate: number
): number | "edge" {
  const gainPerWin = (riskPerTrade * rrRatio) / 100
  const lossPerTrade = riskPerTrade / 100
  const wr = winrate / 100
  const expectedGainPerTrade = wr * gainPerWin - (1 - wr) * lossPerTrade

  if (expectedGainPerTrade <= 0) return "edge"
  if (dd >= 100) return Infinity

  return Math.ceil(
    Math.log(1 / (1 - dd / 100)) / Math.log(1 + expectedGainPerTrade)
  )
}

// ─── Stat card ──────────────────────────────────────────────────────────────
function StatCard({
  label,
  value,
  sub,
  color,
  icon: Icon,
}: {
  label: string
  value: string
  sub: string
  color: string
  icon: React.ElementType
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-secondary/20 p-4">
      <div className="mb-2 flex items-center gap-2">
        <div
          className="flex h-7 w-7 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${color}18` }}
        >
          <Icon className="h-3.5 w-3.5" style={{ color }} />
        </div>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className="font-mono text-2xl font-bold tabular-nums" style={{ color }}>
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  )
}

// ─── Input field ────────────────────────────────────────────────────────────
function InputField({
  label,
  unit,
  value,
  onChange,
  placeholder,
  hint,
}: {
  label: string
  unit?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  hint?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">
        {label}
        {unit && (
          <span className="ml-1 text-muted-foreground/60">{unit}</span>
        )}
      </Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode="decimal"
        className="bg-secondary/50 border-border/80 font-mono"
      />
      {hint && <p className="text-xs text-muted-foreground/60">{hint}</p>}
    </div>
  )
}

// ─── Page ───────────────────────────────────────────────────────────────────
export default function DrawdownRecoveryPage() {
  const [drawdownPct, setDrawdownPct] = useState("10")
  const [riskPerTrade, setRiskPerTrade] = useState("1")
  const [rrRatio, setRrRatio] = useState("2")
  const [winrate, setWinrate] = useState("55")
  const [startingCapital, setStartingCapital] = useState("10000")

  // ── Parse inputs ──────────────────────────────────────────────────────────
  const dd = useMemo(() => Math.max(0, Math.min(99.9, parseFloat(drawdownPct) || 0)), [drawdownPct])
  const risk = useMemo(() => Math.max(0, parseFloat(riskPerTrade) || 0), [riskPerTrade])
  const rr = useMemo(() => Math.max(0, parseFloat(rrRatio) || 0), [rrRatio])
  const wr = useMemo(() => Math.max(0, Math.min(100, parseFloat(winrate) || 0)), [winrate])
  const capital = useMemo(() => Math.max(0, parseFloat(startingCapital) || 10000), [startingCapital])

  // ── Core calculations ─────────────────────────────────────────────────────
  const recoveryNeeded = useMemo(() => calcRecoveryNeeded(dd), [dd])
  const tradesNeeded = useMemo(
    () => (risk > 0 && rr > 0 && wr > 0 ? calcTradesNeeded(dd, risk, rr, wr) : null),
    [dd, risk, rr, wr]
  )

  const capitalAfterDD = capital * (1 - dd / 100)
  const hasNegativeEdge = tradesNeeded === "edge"

  // ── Expected value per trade ───────────────────────────────────────────────
  const expectedEV = useMemo(() => {
    if (risk <= 0 || rr <= 0 || wr <= 0) return null
    const gainPerWin = (risk * rr) / 100
    const lossPerTrade = risk / 100
    const w = wr / 100
    return (w * gainPerWin - (1 - w) * lossPerTrade) * 100
  }, [risk, rr, wr])

  // ── Impact table rows ─────────────────────────────────────────────────────
  const tableRows = useMemo(
    () =>
      PRESET_DRAWDOWNS.map((preset) => ({
        dd: preset,
        recovery: calcRecoveryNeeded(preset),
        trades:
          risk > 0 && rr > 0 && wr > 0
            ? calcTradesNeeded(preset, risk, rr, wr)
            : null,
      })),
    [risk, rr, wr]
  )

  // ── Recovery progress milestones ──────────────────────────────────────────
  const milestones = useMemo(() => {
    if (dd <= 0) return []
    const target = capital
    const start = capitalAfterDD
    const totalGain = target - start
    return [0, 25, 50, 75, 100].map((pct) => ({
      pct,
      capital: start + totalGain * (pct / 100),
      label: pct === 0 ? "Creux" : pct === 100 ? "Objectif" : `${pct}%`,
    }))
  }, [dd, capital, capitalAfterDD])

  // ── Formatting ────────────────────────────────────────────────────────────
  const fmt = (n: number) =>
    n >= 1_000_000
      ? `${(n / 1_000_000).toFixed(2)}M`
      : n >= 1_000
      ? `${(n / 1_000).toFixed(1)}k`
      : n.toFixed(0)

  const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`
  const fmtDollars = (n: number) => `$${fmt(n)}`

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        showNewSetup={false}
        showBack={true}
        variant="toolbox"
        title="Drawdown Recovery"
        subtitle="Calcul de récupération"
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="space-y-6">

          {/* ── Top layout: inputs left / key stats right ── */}
          <div className="grid gap-6 lg:grid-cols-[380px_1fr]">

            {/* Inputs */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Calculator className="h-4 w-4 text-primary" />
                  Paramètres
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <InputField
                  label="Drawdown subi"
                  unit="%"
                  value={drawdownPct}
                  onChange={setDrawdownPct}
                  placeholder="10"
                  hint="Ex: 10 pour un drawdown de -10%"
                />
                <InputField
                  label="Risque par trade"
                  unit="%"
                  value={riskPerTrade}
                  onChange={setRiskPerTrade}
                  placeholder="1"
                  hint="% du capital risqué par trade"
                />
                <InputField
                  label="Ratio Reward:Risk"
                  value={rrRatio}
                  onChange={setRrRatio}
                  placeholder="2"
                  hint="Ex: 2 pour un R:R de 1:2"
                />
                <InputField
                  label="Winrate"
                  unit="%"
                  value={winrate}
                  onChange={setWinrate}
                  placeholder="55"
                  hint="Ex: 55 pour 55% de trades gagnants"
                />
                <InputField
                  label="Capital de départ"
                  unit="$"
                  value={startingCapital}
                  onChange={setStartingCapital}
                  placeholder="10000"
                />

                {/* Edge indicator */}
                {expectedEV !== null && (
                  <div
                    className="flex items-center gap-2 rounded-lg border px-3 py-2"
                    style={{
                      borderColor: expectedEV > 0 ? "#27e6a318" : "#ff4d6d18",
                      backgroundColor: expectedEV > 0 ? "#27e6a30a" : "#ff4d6d0a",
                    }}
                  >
                    {expectedEV > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 shrink-0" style={{ color: "#27e6a3" }} />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: "#ff4d6d" }} />
                    )}
                    <div className="min-w-0">
                      <p
                        className="text-xs font-semibold"
                        style={{ color: expectedEV > 0 ? "#27e6a3" : "#ff4d6d" }}
                      >
                        {expectedEV > 0 ? "Edge positif" : "Edge négatif"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        EV par trade :{" "}
                        <span className="font-mono font-semibold" style={{ color: expectedEV > 0 ? "#27e6a3" : "#ff4d6d" }}>
                          {fmtPct(expectedEV)} du capital
                        </span>
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right: Key stats */}
            <div className="space-y-4">
              {/* Stat cards grid */}
              <div className="grid grid-cols-2 gap-4">
                <StatCard
                  label="Drawdown subi"
                  value={dd > 0 ? `-${dd.toFixed(1)}%` : "—"}
                  sub={dd > 0 ? `Capital réduit à ${fmtDollars(capitalAfterDD)}` : "Saisir un drawdown"}
                  color="#ff4d6d"
                  icon={TrendingDown}
                />
                <StatCard
                  label="Récupération nécessaire"
                  value={
                    dd > 0
                      ? isFinite(recoveryNeeded)
                        ? `+${recoveryNeeded.toFixed(2)}%`
                        : "∞"
                      : "—"
                  }
                  sub={dd > 0 ? `Pour revenir à ${fmtDollars(capital)}` : "Aucun drawdown"}
                  color="#27e6a3"
                  icon={TrendingUp}
                />
                <StatCard
                  label="Trades théoriques"
                  value={
                    hasNegativeEdge
                      ? "∞"
                      : tradesNeeded === null
                      ? "—"
                      : typeof tradesNeeded === "number"
                      ? tradesNeeded.toLocaleString()
                      : "—"
                  }
                  sub={
                    hasNegativeEdge
                      ? "Edge négatif — récupération impossible"
                      : tradesNeeded === null
                      ? "Remplis les paramètres"
                      : "Pour récupérer (compound)"
                  }
                  color={hasNegativeEdge ? "#ff4d6d" : "#f59e0b"}
                  icon={hasNegativeEdge ? AlertTriangle : Calculator}
                />
                <StatCard
                  label="Perte en capital"
                  value={dd > 0 ? `-${fmtDollars(capital - capitalAfterDD)}` : "—"}
                  sub={
                    dd > 0
                      ? `De ${fmtDollars(capital)} à ${fmtDollars(capitalAfterDD)}`
                      : "Saisir un drawdown"
                  }
                  color="#f59e0b"
                  icon={AlertTriangle}
                />
              </div>

              {/* Asymmetry callout */}
              {dd > 0 && (
                <div className="rounded-xl border border-border/60 bg-secondary/20 px-4 py-3">
                  <p className="mb-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Asymétrie Perte / Récupération
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-lg font-bold" style={{ color: "#ff4d6d" }}>
                        -{dd.toFixed(1)}%
                      </span>
                      <span className="text-xs text-muted-foreground">subi</span>
                    </div>
                    <div className="h-px flex-1 border-t border-dashed border-border/60" />
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">nécessite</span>
                      <span className="font-mono text-lg font-bold" style={{ color: "#27e6a3" }}>
                        {isFinite(recoveryNeeded) ? `+${recoveryNeeded.toFixed(2)}%` : "∞"}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Les pertes sont asymétriques — plus le drawdown est profond, plus la
                    récupération exige une performance disproportionnée.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* ── Capital recovery visualization ── */}
          {dd > 0 && (
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  Visualisation de la récupération du capital
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">

                {/* Progress bar with gradient fill */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Creux — {fmtDollars(capitalAfterDD)}</span>
                    <span>Objectif — {fmtDollars(capital)}</span>
                  </div>

                  {/* Track */}
                  <div className="relative h-8 w-full overflow-hidden rounded-lg border border-border/60 bg-secondary/40">
                    {/* Loss zone (red) - from 0 to capitalAfterDD/capital */}
                    <div
                      className="absolute inset-y-0 left-0 flex items-center justify-center"
                      style={{
                        width: `${(capitalAfterDD / capital) * 100}%`,
                        background: "linear-gradient(90deg, #ff4d6d22, #ff4d6d44)",
                        borderRight: "2px solid #ff4d6d",
                      }}
                    >
                      <span className="text-xs font-semibold" style={{ color: "#ff4d6d" }}>
                        {(capitalAfterDD / capital * 100).toFixed(1)}%
                      </span>
                    </div>

                    {/* Recovery zone (green, dashed) */}
                    <div
                      className="absolute inset-y-0 right-0 flex items-center justify-center"
                      style={{
                        width: `${((capital - capitalAfterDD) / capital) * 100}%`,
                        background: "linear-gradient(90deg, #27e6a30a, #27e6a322)",
                        borderLeft: "2px dashed #27e6a344",
                      }}
                    >
                      <span className="text-xs font-semibold" style={{ color: "#27e6a3" }}>
                        +{recoveryNeeded.toFixed(2)}%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Milestone dots */}
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Jalons de récupération</p>
                  <div className="grid grid-cols-5 gap-2">
                    {milestones.map(({ pct, capital: cap, label }) => {
                      const isStart = pct === 0
                      const isEnd = pct === 100
                      const color = isStart
                        ? "#ff4d6d"
                        : isEnd
                        ? "#27e6a3"
                        : "#f59e0b"

                      return (
                        <div
                          key={pct}
                          className="flex flex-col items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-2 py-2.5 text-center"
                        >
                          {/* Dot */}
                          <div
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}80` }}
                          />
                          <p className="text-xs font-semibold" style={{ color }}>
                            {label}
                          </p>
                          <p className="font-mono text-xs font-bold text-foreground">
                            {fmtDollars(cap)}
                          </p>
                          {!isStart && !isEnd && (
                            <p className="text-xs text-muted-foreground">
                              {(((cap - capitalAfterDD) / (capital - capitalAfterDD)) * recoveryNeeded).toFixed(2)}% gagné
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── Drawdown impact table ── */}
          <Card className="card-elevated border-border/80">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <TrendingDown className="h-4 w-4 text-primary" />
                Table d&apos;impact des drawdowns
                {(risk <= 0 || rr <= 0 || wr <= 0) && (
                  <span className="ml-auto text-xs font-normal text-muted-foreground">
                    Remplis les paramètres pour voir les trades nécessaires
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/60">
                      <th className="pb-2 text-left text-xs font-semibold text-muted-foreground">
                        Drawdown
                      </th>
                      <th className="pb-2 text-right text-xs font-semibold text-muted-foreground">
                        Capital restant
                      </th>
                      <th className="pb-2 text-right text-xs font-semibold text-muted-foreground">
                        Récupération nécessaire
                      </th>
                      <th className="pb-2 text-right text-xs font-semibold text-muted-foreground">
                        Trades (compound)
                      </th>
                      <th className="pb-2 text-right text-xs font-semibold text-muted-foreground">
                        Difficulté
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {tableRows.map(({ dd: preset, recovery, trades }) => {
                      const isActive = Math.abs(preset - dd) < 0.01
                      const difficulty =
                        preset <= 10
                          ? { label: "Faible", color: "#27e6a3" }
                          : preset <= 20
                          ? { label: "Modéré", color: "#f59e0b" }
                          : { label: "Sévère", color: "#ff4d6d" }

                      return (
                        <tr
                          key={preset}
                          className="transition-colors"
                          style={
                            isActive
                              ? {
                                  backgroundColor: "#22d3ee0a",
                                  outline: "1px solid #22d3ee22",
                                }
                              : {}
                          }
                        >
                          <td className="py-2.5 pr-4">
                            <div className="flex items-center gap-2">
                              {isActive && (
                                <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                              )}
                              <span
                                className="font-mono font-semibold"
                                style={{ color: "#ff4d6d" }}
                              >
                                -{preset}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono text-xs text-foreground">
                            {((100 - preset)).toFixed(0)}%
                          </td>
                          <td className="py-2.5 text-right">
                            <span
                              className="font-mono font-semibold"
                              style={{ color: "#27e6a3" }}
                            >
                              +{recovery.toFixed(2)}%
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-mono text-xs">
                            {trades === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : trades === "edge" ? (
                              <span style={{ color: "#ff4d6d" }}>Edge négatif</span>
                            ) : (
                              <span style={{ color: "#f59e0b" }}>
                                {(trades as number).toLocaleString()} trades
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            <span
                              className="rounded-md px-2 py-0.5 text-xs font-semibold"
                              style={{
                                color: difficulty.color,
                                backgroundColor: `${difficulty.color}18`,
                              }}
                            >
                              {difficulty.label}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                Les trades nécessaires sont calculés en croissance composée avec tes paramètres actuels (risque {risk || "—"}%, R:R {rr || "—"}, winrate {wr || "—"}%).
              </p>
            </CardContent>
          </Card>

          {/* ── Empty state hint ── */}
          {dd <= 0 && (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary/40">
                <TrendingDown className="h-7 w-7 text-muted-foreground/30" />
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">
                  Saisis un drawdown pour démarrer
                </p>
                <p className="mt-1 text-xs text-muted-foreground/60">
                  Ex: 10 pour un drawdown de -10% sur ton capital
                </p>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  )
}
