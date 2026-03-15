"use client"

import { useState, useCallback } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from "recharts"
import { Dices, Play } from "lucide-react"

type SimParams = {
  startCapital: string
  winrate: string
  rr: string
  risk: string
  numTrades: string
  numSimulations: string
}

type SimResults = {
  // Fan chart data: [{trade, s0, s1, ..., s29}] (subsampled)
  fanData: Array<Record<string, number>>
  displaySims: number
  // Stats
  median: number
  p10: number
  p90: number
  avgMaxDrawdown: number
  ruinProbability: number
  // Histogram data
  histData: Array<{ bucket: string; count: number; pct: number }>
  startCapital: number
}

function percentile(arr: number[], p: number): number {
  const sorted = [...arr].sort((a, b) => a - b)
  const idx = (p / 100) * (sorted.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

function runMonteCarlo(params: SimParams): SimResults | null {
  const startCapital = parseFloat(params.startCapital)
  const winrate = parseFloat(params.winrate) / 100
  const rr = parseFloat(params.rr)
  const risk = parseFloat(params.risk) / 100
  const numTrades = Math.min(parseInt(params.numTrades), 2000)
  const numSimulations = Math.min(parseInt(params.numSimulations), 500)

  if (
    isNaN(startCapital) || isNaN(winrate) || isNaN(rr) || isNaN(risk) ||
    isNaN(numTrades) || isNaN(numSimulations) ||
    startCapital <= 0 || winrate <= 0 || winrate >= 1 || rr <= 0 ||
    risk <= 0 || numTrades < 1 || numSimulations < 1
  ) {
    return null
  }

  // Run simulations
  const allCurves: number[][] = []
  const maxDrawdowns: number[] = []
  let ruinCount = 0

  for (let s = 0; s < numSimulations; s++) {
    let equity = startCapital
    let peak = equity
    let maxDD = 0
    const curve: number[] = [equity]

    for (let t = 0; t < numTrades; t++) {
      const win = Math.random() < winrate
      if (win) {
        equity = equity * (1 + risk * rr)
      } else {
        equity = equity * (1 - risk)
      }
      if (equity > peak) peak = equity
      const dd = (peak - equity) / peak
      if (dd > maxDD) maxDD = dd
      curve.push(equity)
    }

    allCurves.push(curve)
    maxDrawdowns.push(maxDD)
    if (equity < startCapital * 0.5) ruinCount++
  }

  // Compute stats at final trade
  const finalEquities = allCurves.map((c) => c[c.length - 1])
  const med = percentile(finalEquities, 50)
  const p10 = percentile(finalEquities, 10)
  const p90 = percentile(finalEquities, 90)
  const avgMaxDD = maxDrawdowns.reduce((a, b) => a + b, 0) / maxDrawdowns.length

  // Subsample for fan chart
  const MAX_FAN_SIMS = 30
  const MAX_FAN_POINTS = 150
  const simStep = Math.max(1, Math.floor(numSimulations / MAX_FAN_SIMS))
  const tradeStep = Math.max(1, Math.ceil(numTrades / MAX_FAN_POINTS))

  const displayIndices: number[] = []
  for (let s = 0; s < numSimulations; s += simStep) {
    displayIndices.push(s)
    if (displayIndices.length >= MAX_FAN_SIMS) break
  }

  const fanData: Array<Record<string, number>> = []
  for (let t = 0; t <= numTrades; t += tradeStep) {
    const point: Record<string, number> = { trade: t }
    for (let i = 0; i < displayIndices.length; i++) {
      const simIdx = displayIndices[i]
      point[`s${i}`] = allCurves[simIdx][t]
    }
    fanData.push(point)
  }

  // Histogram of final equities
  const histBuckets = 10
  const minFinal = Math.min(...finalEquities)
  const maxFinal = Math.max(...finalEquities)
  const bucketWidth = (maxFinal - minFinal) / histBuckets || 1

  const counts = new Array(histBuckets).fill(0)
  for (const eq of finalEquities) {
    const idx = Math.min(
      histBuckets - 1,
      Math.floor((eq - minFinal) / bucketWidth)
    )
    counts[idx]++
  }

  const histData = counts.map((count, i) => {
    const low = minFinal + i * bucketWidth
    const high = low + bucketWidth
    const fmt = (v: number) =>
      v >= 1000000
        ? `${(v / 1000000).toFixed(1)}M`
        : v >= 1000
        ? `${(v / 1000).toFixed(0)}k`
        : v.toFixed(0)
    return {
      bucket: `${fmt(low)}–${fmt(high)}`,
      count,
      pct: Number(((count / numSimulations) * 100).toFixed(1)),
    }
  })

  return {
    fanData,
    displaySims: displayIndices.length,
    median: med,
    p10,
    p90,
    avgMaxDrawdown: avgMaxDD * 100,
    ruinProbability: (ruinCount / numSimulations) * 100,
    histData,
    startCapital,
  }
}

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`
  return v.toFixed(0)
}

function fmtPct(v: number): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`
}

export default function RiskSimulatorPage() {
  const [params, setParams] = useState<SimParams>({
    startCapital: "10000",
    winrate: "55",
    rr: "2",
    risk: "1",
    numTrades: "500",
    numSimulations: "200",
  })
  const [results, setResults] = useState<SimResults | null>(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const update = (k: keyof SimParams, v: string) =>
    setParams((p) => ({ ...p, [k]: v }))

  const handleRun = useCallback(() => {
    setRunning(true)
    setError(null)
    // Defer to allow spinner render
    setTimeout(() => {
      const res = runMonteCarlo(params)
      if (!res) {
        setError("Paramètres invalides. Vérifie les valeurs saisies.")
      } else {
        setResults(res)
      }
      setRunning(false)
    }, 50)
  }, [params])

  const pnlColor = (v: number) =>
    v >= 0 ? "#27e6a3" : "#ff4d6d"

  const kellyP = parseFloat(params.winrate) / 100
  const kellyRR = parseFloat(params.rr)
  const kellyF =
    !isNaN(kellyP) && !isNaN(kellyRR) && kellyRR > 0 && kellyP > 0 && kellyP < 1
      ? (kellyP * kellyRR - (1 - kellyP)) / kellyRR
      : null

  const InputField = ({
    label,
    field,
    unit,
    hint,
  }: {
    label: string
    field: keyof SimParams
    unit?: string
    hint?: string
  }) => (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">
        {label}
        {unit && <span className="ml-1 text-muted-foreground/60">{unit}</span>}
      </Label>
      <Input
        value={params[field]}
        onChange={(e) => update(field, e.target.value)}
        className="bg-secondary/50 border-border/80 font-mono"
      />
      {hint && <p className="text-xs text-muted-foreground/60">{hint}</p>}
    </div>
  )

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Risk Simulator"
        subtitle="Monte Carlo"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="space-y-6">
          {/* Params */}
          <Card className="card-elevated border-border/80">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Dices className="h-4 w-4 text-primary" />
                Paramètres de simulation
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 mb-4">
                <InputField label="Capital" field="startCapital" unit="$" />
                <InputField label="Winrate" field="winrate" unit="%" hint="Ex: 55" />
                <InputField label="Risk/Reward" field="rr" hint="Ex: 2 pour 1:2" />
                <InputField label="Risque / trade" field="risk" unit="%" hint="Ex: 1" />
                <InputField label="Trades" field="numTrades" hint="Max 2000" />
                <InputField label="Simulations" field="numSimulations" hint="Max 500" />
              </div>

              {error && <p className="text-xs text-destructive mb-3">{error}</p>}

              <Button
                onClick={handleRun}
                disabled={running}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                {running ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    Simulation en cours…
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Lancer la simulation
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* Kelly Criterion */}
          {kellyF !== null && (
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-foreground">
                  Kelly Criterion
                </CardTitle>
              </CardHeader>
              <CardContent>
                {kellyF <= 0 ? (
                  <p className="text-sm font-medium" style={{ color: "#ff4d6d" }}>
                    Edge négatif — ne pas trader ce setup
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-4 mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Full Kelly</p>
                      <p className="mt-1 text-2xl font-bold tabular-nums text-primary">
                        {(kellyF * 100).toFixed(1)}%
                      </p>
                      <p className="text-xs text-muted-foreground">taille optimale théorique</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Half Kelly{" "}
                        <span className="text-muted-foreground/60">(recommandé)</span>
                      </p>
                      <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: "#27e6a3" }}>
                        {((kellyF / 2) * 100).toFixed(1)}%
                      </p>
                      <p className="text-xs text-muted-foreground">plus conservateur, recommandé en pratique</p>
                    </div>
                  </div>
                )}
                <p className="text-xs text-muted-foreground/70 mt-2">
                  Le Kelly Criterion indique la taille optimale du risque pour maximiser la croissance du capital.
                </p>
              </CardContent>
            </Card>
          )}

          {results && (
            <>
              {/* Stats */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
                {[
                  {
                    label: "Capital médian",
                    value: `$${fmtMoney(results.median)}`,
                    sub: fmtPct(((results.median - results.startCapital) / results.startCapital) * 100),
                    color: pnlColor(results.median - results.startCapital),
                  },
                  {
                    label: "P10 (pire cas)",
                    value: `$${fmtMoney(results.p10)}`,
                    sub: fmtPct(((results.p10 - results.startCapital) / results.startCapital) * 100),
                    color: pnlColor(results.p10 - results.startCapital),
                  },
                  {
                    label: "P90 (meilleur cas)",
                    value: `$${fmtMoney(results.p90)}`,
                    sub: fmtPct(((results.p90 - results.startCapital) / results.startCapital) * 100),
                    color: pnlColor(results.p90 - results.startCapital),
                  },
                  {
                    label: "Drawdown moyen",
                    value: `${results.avgMaxDrawdown.toFixed(1)}%`,
                    sub: "max drawdown",
                    color: "#f59e0b",
                  },
                  {
                    label: "Probabilité de ruine",
                    value: `${results.ruinProbability.toFixed(1)}%`,
                    sub: "capital < 50%",
                    color: results.ruinProbability < 5 ? "#27e6a3" : results.ruinProbability < 20 ? "#f59e0b" : "#ff4d6d",
                  },
                ].map(({ label, value, sub, color }) => (
                  <Card key={label} className="card-elevated border-border/80">
                    <CardContent className="pt-4 pb-3">
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <p
                        className="mt-1 text-2xl font-bold tabular-nums"
                        style={{ color }}
                      >
                        {value}
                      </p>
                      <p className="text-xs text-muted-foreground">{sub}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Fan chart */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Courbes de capital — {results.displaySims} simulations
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={results.fanData}
                        margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
                        <XAxis
                          dataKey="trade"
                          tick={{ fontSize: 11, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          label={{ value: "Trade #", position: "insideBottomRight", offset: -4, fontSize: 11, fill: "#6b7280" }}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `$${fmtMoney(v)}`}
                        />
                        <ReferenceLine
                          y={results.startCapital}
                          stroke="#6b7280"
                          strokeDasharray="4 4"
                          strokeOpacity={0.5}
                        />
                        {Array.from({ length: results.displaySims }, (_, i) => (
                          <Line
                            key={i}
                            type="monotone"
                            dataKey={`s${i}`}
                            stroke={
                              results.fanData[results.fanData.length - 1]?.[`s${i}`] >=
                              results.startCapital
                                ? "#22d3ee"
                                : "#ff4d6d"
                            }
                            strokeWidth={1}
                            dot={false}
                            opacity={0.25}
                            isAnimationActive={false}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Histogram */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Distribution des capitaux finaux
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={results.histData}
                        margin={{ top: 4, right: 8, left: 8, bottom: 40 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2430" />
                        <XAxis
                          dataKey="bucket"
                          tick={{ fontSize: 9, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          angle={-35}
                          textAnchor="end"
                          interval={0}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: "#6b7280" }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `${v}%`}
                          dataKey="pct"
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null
                            const d = payload[0].payload
                            return (
                              <div className="rounded-lg border border-border bg-card p-2 text-xs shadow-lg">
                                <p className="text-foreground">{d.bucket}</p>
                                <p className="text-[#22d3ee]">{d.count} simulations ({d.pct}%)</p>
                              </div>
                            )
                          }}
                          cursor={{ fill: "#1f2430" }}
                        />
                        <Bar dataKey="pct" radius={[3, 3, 0, 0]}>
                          {results.histData.map((entry, i) => {
                            const bucketLow = parseFloat(
                              entry.bucket.split("–")[0].replace("k", "000").replace("M", "000000")
                            )
                            return (
                              <Cell
                                key={i}
                                fill={bucketLow >= results.startCapital ? "#27e6a3" : "#ff4d6d"}
                                fillOpacity={0.8}
                              />
                            )
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {!results && !running && (
            <div className="flex h-48 flex-col items-center justify-center gap-3 text-center">
              <Dices className="h-10 w-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">
                Configure les paramètres et lance la simulation
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
