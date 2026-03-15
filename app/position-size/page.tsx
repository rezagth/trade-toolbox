"use client"

import { useState, useMemo, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Calculator, AlertCircle, Zap } from "lucide-react"

type Pair = "EURUSD" | "GBPUSD" | "USDJPY" | "XAUUSD"

type PairConfig = {
  label: string
  pipSize: number
  pipValuePerLot: (entryPrice: number) => number
  priceDecimals: number
  entryPlaceholder: string
  slPlaceholder: string
}

const PAIRS: Record<Pair, PairConfig> = {
  EURUSD: {
    label: "EUR/USD",
    pipSize: 0.0001,
    pipValuePerLot: () => 10,
    priceDecimals: 5,
    entryPlaceholder: "1.08500",
    slPlaceholder: "1.08000",
  },
  GBPUSD: {
    label: "GBP/USD",
    pipSize: 0.0001,
    pipValuePerLot: () => 10,
    priceDecimals: 5,
    entryPlaceholder: "1.26500",
    slPlaceholder: "1.26000",
  },
  USDJPY: {
    label: "USD/JPY",
    pipSize: 0.01,
    // pip value = (pip_size × lot_size_units) / rate = (0.01 × 100,000) / rate = 1000 / rate USD
    pipValuePerLot: (price) => (price > 0 ? 1000 / price : 7),
    priceDecimals: 3,
    entryPlaceholder: "149.500",
    slPlaceholder: "148.500",
  },
  XAUUSD: {
    label: "XAU/USD",
    // 1 lot = 100 oz, 1 pip = $0.01 → pip value per lot = 100 × 0.01 = $1
    pipSize: 0.01,
    pipValuePerLot: () => 1,
    priceDecimals: 2,
    entryPlaceholder: "2000.00",
    slPlaceholder: "1990.00",
  },
}

const RISK_PRESETS = [0.5, 1, 1.5, 2, 2.5, 3]

function parseNum(val: string): number {
  return parseFloat(val.replace(",", ".")) || 0
}

function ResultCard({
  label,
  value,
  sub,
  highlight,
  color = "#22d3ee",
}: {
  label: string
  value: string
  sub: string
  highlight?: boolean
  color?: string
}) {
  return (
    <div className="rounded-lg border border-border/50 bg-secondary/20 px-3 py-2.5 text-center">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`mt-0.5 font-mono font-bold tabular-nums ${highlight ? "text-2xl" : "text-lg text-foreground"}`}
        style={highlight ? { color } : {}}
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground">{sub}</p>
    </div>
  )
}

export default function PositionSizePage() {
  const [pair, setPair] = useState<Pair>("EURUSD")
  const [balance, setBalance] = useState("10000")
  const [riskPct, setRiskPct] = useState("1")
  const [entry, setEntry] = useState("")
  const [sl, setSl] = useState("")
  const [autoFilled, setAutoFilled] = useState(false)

  // Auto-fill balance and risk% from saved RiskSettings
  useEffect(() => {
    fetch("/api/risk-manager")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!data?.settings) return
        setBalance(String(data.settings.accountBalance))
        setRiskPct(String(data.settings.riskPerTrade))
        setAutoFilled(true)
      })
      .catch(() => {})
  }, [])

  const config = PAIRS[pair]

  const result = useMemo(() => {
    const bal = parseNum(balance)
    const risk = parseNum(riskPct)
    const entryPrice = parseNum(entry)
    const slPrice = parseNum(sl)

    if (bal <= 0 || risk <= 0 || entryPrice <= 0 || slPrice <= 0 || entryPrice === slPrice) {
      return null
    }

    const dollarRisk = (bal * risk) / 100
    const slDistance = Math.abs(entryPrice - slPrice)
    const pipsAtRisk = slDistance / config.pipSize
    const pipVal = config.pipValuePerLot(entryPrice)
    const lotSize = dollarRisk / (pipsAtRisk * pipVal)
    const direction = entryPrice > slPrice ? "BUY" : "SELL"

    return {
      dollarRisk,
      pipsAtRisk,
      pipValuePerLot: pipVal,
      lotSize,
      miniLots: lotSize * 10,
      microLots: lotSize * 100,
      direction,
    }
  }, [pair, balance, riskPct, entry, sl, config])

  const directionColor = result?.direction === "BUY" ? "#27e6a3" : "#ff4d6d"

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Position Size"
        subtitle="Calculateur de lot size"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="mx-auto max-w-xl space-y-4">

          {/* Pair selector */}
          <div className="flex gap-2">
            {(Object.keys(PAIRS) as Pair[]).map((p) => (
              <button
                key={p}
                onClick={() => { setPair(p); setEntry(""); setSl("") }}
                className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-all ${
                  pair === p
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                }`}
              >
                {p === "EURUSD" ? "EUR" : p === "GBPUSD" ? "GBP" : p === "USDJPY" ? "JPY" : "Gold"}
              </button>
            ))}
          </div>

          {/* Inputs */}
          <Card className="card-elevated border-border/80">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                <span className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-primary" />
                  Paramètres — {config.label}
                </span>
                {autoFilled && (
                  <span className="flex items-center gap-1 text-[10px] font-normal text-[#27e6a3]">
                    <Zap className="h-3 w-3" /> Auto-rempli depuis Risk Manager
                  </span>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">

              {/* Balance */}
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Capital (USD)</label>
                <Input
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  placeholder="10000"
                  inputMode="decimal"
                  className="bg-secondary/50 border-border/80 font-mono"
                />
              </div>

              {/* Risk % */}
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Risque (%)</label>
                <div className="flex gap-1.5">
                  {RISK_PRESETS.map((r) => (
                    <button
                      key={r}
                      onClick={() => setRiskPct(String(r))}
                      className={`flex-1 rounded-md border py-1 text-xs font-semibold transition-all ${
                        riskPct === String(r)
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                      }`}
                    >
                      {r}%
                    </button>
                  ))}
                </div>
                <Input
                  value={riskPct}
                  onChange={(e) => setRiskPct(e.target.value)}
                  placeholder="1"
                  inputMode="decimal"
                  className="bg-secondary/50 border-border/80 font-mono"
                />
              </div>

              {/* Entry + SL */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">Entry</label>
                  <Input
                    value={entry}
                    onChange={(e) => setEntry(e.target.value)}
                    placeholder={config.entryPlaceholder}
                    inputMode="decimal"
                    className="bg-secondary/50 border-border/80 font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">Stop Loss</label>
                  <Input
                    value={sl}
                    onChange={(e) => setSl(e.target.value)}
                    placeholder={config.slPlaceholder}
                    inputMode="decimal"
                    className="bg-secondary/50 border-border/80 font-mono"
                  />
                </div>
              </div>

            </CardContent>
          </Card>

          {/* Results */}
          {result ? (
            <Card
              className="card-elevated border-2 transition-colors"
              style={{
                borderColor: `${directionColor}60`,
                backgroundColor: `${directionColor}08`,
              }}
            >
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                  <span>Résultats</span>
                  <span className="text-base font-bold" style={{ color: directionColor }}>
                    {result.direction}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  <ResultCard
                    label="Lot size"
                    value={result.lotSize.toFixed(2)}
                    sub="lots standard"
                    highlight
                    color={directionColor}
                  />
                  <ResultCard
                    label="Risque $"
                    value={`$${result.dollarRisk.toFixed(2)}`}
                    sub={`${riskPct}% du capital`}
                    highlight
                    color={directionColor}
                  />
                  <ResultCard
                    label="SL en pips"
                    value={result.pipsAtRisk >= 10000
                      ? result.pipsAtRisk.toFixed(0)
                      : result.pipsAtRisk < 10
                      ? result.pipsAtRisk.toFixed(1)
                      : result.pipsAtRisk.toFixed(0)}
                    sub={pair === "XAUUSD" ? "pips ($0.01)" : "pips"}
                  />
                  <ResultCard
                    label="Pip value/lot"
                    value={`$${result.pipValuePerLot.toFixed(2)}`}
                    sub="par lot standard"
                  />
                  <ResultCard
                    label="Mini lots"
                    value={result.miniLots.toFixed(1)}
                    sub="× 0.1 lot"
                  />
                  <ResultCard
                    label="Micro lots"
                    value={result.microLots.toFixed(0)}
                    sub="× 0.01 lot"
                  />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="card-elevated border-border/80">
              <CardContent className="flex h-32 flex-col items-center justify-center gap-2 text-center">
                <AlertCircle className="h-6 w-6 text-muted-foreground/40" />
                <p className="text-xs text-muted-foreground">
                  Remplis le capital, le risque, l&apos;entry et le stop loss
                </p>
              </CardContent>
            </Card>
          )}

          <p className="text-center text-xs text-muted-foreground">
            Compte USD · 1 lot standard = 100 000 unités (Gold = 100 oz)
          </p>
        </div>
      </main>
    </div>
  )
}
