"use client"

import { useState, useEffect, useCallback, type ReactNode } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Layers, Plus, Trash2, RefreshCw, Wifi, WifiOff, Loader2, ChevronDown, TrendingDown } from "lucide-react"

type Pair = "EURUSD" | "GBPUSD" | "USDJPY" | "XAUUSD" | "DXY"

type AutoData = {
  pair: string
  dailyOpen: number
  prevHigh: number
  prevLow: number
  asiaHigh: number | null
  asiaLow: number | null
  eqHighs: number[]
  eqLows: number[]
  currentPrice: number | null
  lastUpdated: string
}

type CustomLevel = {
  id: string
  label: string
  price: number
  type: "resistance" | "support" | "neutral"
}

type ComputedLevel = {
  label: string
  price: number
  type: "resistance" | "support" | "neutral"
  isAuto: boolean
}

const CUSTOM_STORAGE_KEY = "ttb-liquidity-custom-v1"

function loadCustom(): { pair: Pair; customLevels: CustomLevel[] } {
  if (typeof window === "undefined") return { pair: "EURUSD", customLevels: [] }
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY)
    return raw ? JSON.parse(raw) : { pair: "EURUSD", customLevels: [] }
  } catch {
    return { pair: "EURUSD", customLevels: [] }
  }
}

function typeColor(type: "resistance" | "support" | "neutral") {
  if (type === "resistance") return "#ff4d6d"
  if (type === "support") return "#27e6a3"
  return "#9ca3af"
}

function pipValue(pair: Pair): number {
  if (pair === "USDJPY" || pair === "DXY") return 0.01
  if (pair === "XAUUSD") return 0.1
  return 0.0001
}

function formatPips(diff: number, pair: Pair): string {
  const pips = diff / pipValue(pair)
  return `${pips.toFixed(pips < 10 ? 1 : 0)} pips`
}

function formatPrice(price: number, pair: Pair): string {
  if (pair === "USDJPY" || pair === "DXY") return price.toFixed(3)
  if (pair === "XAUUSD") return price.toFixed(2)
  return price.toFixed(5)
}

function computeAllLevels(auto: AutoData | null, customLevels: CustomLevel[], pair: Pair): ComputedLevel[] {
  const levels: ComputedLevel[] = []

  if (auto) {
    levels.push({ label: "Daily Open", price: auto.dailyOpen, type: "neutral", isAuto: true })
    levels.push({ label: "Prev High", price: auto.prevHigh, type: "resistance", isAuto: true })
    levels.push({ label: "Prev Low", price: auto.prevLow, type: "support", isAuto: true })
    if (auto.asiaHigh !== null)
      levels.push({ label: "Asia High", price: auto.asiaHigh, type: "resistance", isAuto: true })
    if (auto.asiaLow !== null)
      levels.push({ label: "Asia Low", price: auto.asiaLow, type: "support", isAuto: true })
    auto.eqHighs.forEach((price, i) =>
      levels.push({ label: `EQH ${i + 1}`, price, type: "resistance", isAuto: true })
    )
    auto.eqLows.forEach((price, i) =>
      levels.push({ label: `EQL ${i + 1}`, price, type: "support", isAuto: true })
    )
  }

  for (const c of customLevels) {
    if (c.price > 0) {
      levels.push({ label: c.label || "Custom", price: c.price, type: c.type, isAuto: false })
    }
  }

  return levels.sort((a, b) => b.price - a.price)
}

function LevelRow({
  level,
  pair,
  isLast,
  nextPrice,
}: {
  level: ComputedLevel
  pair: Pair
  isLast: boolean
  nextPrice?: number
}) {
  const color = typeColor(level.type)

  return (
    <div>
      <div className="flex items-center gap-3 py-2">
        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs text-muted-foreground w-20 shrink-0">{level.label}</span>
        <div className="flex-1 h-px opacity-30" style={{ backgroundColor: color }} />
        <span className="font-mono text-sm font-semibold tabular-nums" style={{ color }}>
          {formatPrice(level.price, pair)}
        </span>
        {level.isAuto && (
          <Badge variant="outline" className="text-xs px-1 py-0 h-4 border-primary/30 text-primary/70">
            Live
          </Badge>
        )}
      </div>
      {!isLast && nextPrice !== undefined && (
        <div className="flex justify-end pr-1 pb-1">
          <span className="text-xs text-muted-foreground/50 tabular-nums">
            ← {formatPips(Math.abs(level.price - nextPrice), pair)} →
          </span>
        </div>
      )}
    </div>
  )
}

function AutoLevelCard({
  label,
  price,
  type,
  pair,
  decimals,
}: {
  label: string
  price: number | null
  type: "resistance" | "support" | "neutral"
  pair: Pair
  decimals?: number
}) {
  const color = typeColor(type)
  return (
    <div className="flex items-center justify-between rounded-lg border border-border/50 bg-secondary/20 px-3 py-2">
      <div className="flex items-center gap-2">
        <div className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <span className="font-mono text-sm font-semibold tabular-nums" style={{ color }}>
        {price !== null
          ? decimals !== undefined
            ? price.toFixed(decimals)
            : formatPrice(price, pair)
          : "—"}
      </span>
    </div>
  )
}

function CurrentPriceMarker({ price, pair }: { price: number; pair: Pair }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="w-2 h-2 rounded-full shrink-0 bg-[#f59e0b] animate-pulse" />
      <span className="text-xs font-semibold text-[#f59e0b] w-20 shrink-0">▶ Cours actuel</span>
      <div className="flex-1 border-t border-dashed border-[#f59e0b]/50" />
      <span className="font-mono text-sm font-bold tabular-nums text-[#f59e0b]">
        {formatPrice(price, pair)}
      </span>
    </div>
  )
}

const FIB_LEVELS = [
  { label: "100%",  ratio: 0,     isKey: false },
  { label: "78.6%", ratio: 0.214, isKey: false },
  { label: "61.8%", ratio: 0.382, isKey: true  },
  { label: "50.0%", ratio: 0.5,   isKey: true  },
  { label: "38.2%", ratio: 0.618, isKey: true  },
  { label: "23.6%", ratio: 0.764, isKey: false },
  { label: "0%",    ratio: 1,     isKey: false },
] as const

export default function LiquidityMapPage() {
  const [mounted, setMounted] = useState(false)
  const [pair, setPair] = useState<Pair>("EURUSD")
  const [customLevels, setCustomLevels] = useState<CustomLevel[]>([])
  const [autoData, setAutoData] = useState<AutoData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fibHigh, setFibHigh] = useState<number>(0)
  const [fibLow, setFibLow] = useState<number>(0)
  const [fibOpen, setFibOpen] = useState<boolean>(true)

  // Load persisted custom state
  useEffect(() => {
    setMounted(true)
    const saved = loadCustom()
    setPair(saved.pair)
    setCustomLevels(saved.customLevels)
  }, [])

  // Persist custom state
  useEffect(() => {
    if (!mounted) return
    localStorage.setItem(
      CUSTOM_STORAGE_KEY,
      JSON.stringify({ pair, customLevels })
    )
  }, [pair, customLevels, mounted])

  const fetchLevels = useCallback(
    async (selectedPair: Pair) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/liquidity-map?pair=${selectedPair}`)
        if (res.status === 401) {
          window.location.href = "/login"
          return
        }
        if (!res.ok) {
          const json = await res.json()
          setError(json.error ?? "Erreur lors de la récupération")
          return
        }
        setAutoData(await res.json())
      } catch {
        setError("Erreur réseau")
      } finally {
        setLoading(false)
      }
    },
    []
  )

  // Fetch on mount and pair change
  useEffect(() => {
    if (!mounted) return
    fetchLevels(pair)
  }, [mounted, pair, fetchLevels])

  function handlePairChange(p: Pair) {
    setPair(p)
    setAutoData(null)
  }

  function addCustomLevel() {
    setCustomLevels((prev) => [
      ...prev,
      { id: crypto.randomUUID(), label: "", price: 0, type: "neutral" },
    ])
  }

  function updateCustom(id: string, field: keyof CustomLevel, value: string | number) {
    setCustomLevels((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    )
  }

  function removeCustom(id: string) {
    setCustomLevels((prev) => prev.filter((l) => l.id !== id))
  }

  const levels = computeAllLevels(autoData, customLevels, pair)

  const lastUpdatedStr = autoData
    ? new Date(autoData.lastUpdated).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Liquidity Map"
        subtitle="Niveaux clés — Live"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left panel */}
            <div className="space-y-5">
              {/* Pair + refresh */}
              <div className="flex items-center gap-3">
                <div className="flex flex-1 gap-2">
                  {(["EURUSD", "GBPUSD", "USDJPY", "XAUUSD", "DXY"] as Pair[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => handlePairChange(p)}
                      className={`flex-1 rounded-lg border py-1.5 text-xs font-semibold transition-all ${
                        pair === p
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border/60 bg-secondary/20 text-muted-foreground hover:border-border"
                      }`}
                    >
                      {p === "XAUUSD" ? "Gold" : p === "EURUSD" ? "EUR" : p === "GBPUSD" ? "GBP" : p === "USDJPY" ? "JPY" : "DXY"}
                    </button>
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fetchLevels(pair)}
                  disabled={loading}
                  className="text-muted-foreground hover:text-foreground shrink-0"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {/* Status bar */}
              <div className="flex items-center gap-2">
                {loading ? (
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Chargement des niveaux…
                  </span>
                ) : error ? (
                  <span className="flex items-center gap-1.5 text-xs text-destructive">
                    <WifiOff className="h-3 w-3" /> {error}
                  </span>
                ) : autoData ? (
                  <span className="flex items-center gap-1.5 text-xs text-[#27e6a3]">
                    <Wifi className="h-3 w-3" /> Données live — mis à jour à {lastUpdatedStr} ·{" "}
                    <span className="text-muted-foreground">cache 15 min</span>
                  </span>
                ) : null}
              </div>

              {/* Auto-fetched levels */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Wifi className="h-4 w-4 text-primary" />
                    Niveaux automatiques — {pair}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {loading && !autoData ? (
                    <div className="flex h-32 items-center justify-center">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : !autoData ? (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      {error ?? "Aucune donnée"}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <AutoLevelCard label="Prev High" price={autoData.prevHigh} type="resistance" pair={pair} />
                        <AutoLevelCard label="Prev Low" price={autoData.prevLow} type="support" pair={pair} />
                        <AutoLevelCard label="Daily Open" price={autoData.dailyOpen} type="neutral" pair={pair} />
                        <AutoLevelCard label="Asia High" price={autoData.asiaHigh} type="resistance" pair={pair} />
                        <AutoLevelCard label="Asia Low" price={autoData.asiaLow} type="support" pair={pair} />
                        {autoData.currentPrice != null && (
                          <div className="flex items-center justify-between rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-3 py-2">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-2 rounded-full bg-[#f59e0b] animate-pulse" />
                              <span className="text-xs text-[#f59e0b]/80">Cours actuel</span>
                            </div>
                            <span className="font-mono text-sm font-bold tabular-nums text-[#f59e0b]">
                              {formatPrice(autoData.currentPrice, pair)}
                            </span>
                          </div>
                        )}
                      </div>

                      {(autoData.eqHighs.length > 0 || autoData.eqLows.length > 0) && (
                        <div className="mt-3 space-y-1.5">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Equal Highs / Lows détectés (1h)
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            {autoData.eqHighs.map((price, i) => (
                              <AutoLevelCard
                                key={`eqh-${i}`}
                                label={`EQH ${i + 1}`}
                                price={price}
                                type="resistance"
                                pair={pair}
                              />
                            ))}
                            {autoData.eqLows.map((price, i) => (
                              <AutoLevelCard
                                key={`eql-${i}`}
                                label={`EQL ${i + 1}`}
                                price={price}
                                type="support"
                                pair={pair}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Custom levels */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold text-foreground">
                      Niveaux personnalisés
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={addCustomLevel}
                      className="h-7 text-xs text-primary hover:text-primary/80"
                    >
                      <Plus className="h-3 w-3 mr-1" /> Ajouter
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {customLevels.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      Ajoute des niveaux customs (weekly H/L, FVG, OB…)
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {customLevels.map((level) => (
                        <div key={level.id} className="flex items-center gap-2">
                          <select
                            value={level.type}
                            onChange={(e) => updateCustom(level.id, "type", e.target.value as CustomLevel["type"])}
                            className="h-8 rounded-md border border-border/80 bg-secondary/50 text-xs px-1 text-foreground"
                          >
                            <option value="resistance">Résist.</option>
                            <option value="support">Support</option>
                            <option value="neutral">Neutre</option>
                          </select>
                          <Input
                            value={level.label}
                            onChange={(e) => updateCustom(level.id, "label", e.target.value)}
                            placeholder="Label"
                            className="bg-secondary/50 border-border/80 text-sm h-8 w-24"
                          />
                          <Input
                            value={level.price || ""}
                            onChange={(e) => {
                              const p = parseFloat(e.target.value.replace(",", "."))
                              updateCustom(level.id, "price", isNaN(p) ? 0 : p)
                            }}
                            placeholder="0.00000"
                            className="bg-secondary/50 border-border/80 font-mono text-sm h-8 flex-1"
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeCustom(level.id)}
                            className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Fibonacci Retracement */}
              <Card className="card-elevated border-border/80">
                <CardHeader className="pb-3">
                  <button
                    onClick={() => setFibOpen((v) => !v)}
                    className="flex w-full items-center justify-between"
                  >
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                      <TrendingDown className="h-4 w-4 text-primary" />
                      Fibonacci Retracement
                    </CardTitle>
                    <ChevronDown
                      className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${fibOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                </CardHeader>
                {fibOpen && (
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">High</label>
                        <Input
                          value={fibHigh || ""}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value.replace(",", "."))
                            setFibHigh(isNaN(v) ? 0 : v)
                          }}
                          placeholder="0.00000"
                          className="bg-secondary/50 border-border/80 font-mono text-sm h-8"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Low</label>
                        <Input
                          value={fibLow || ""}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value.replace(",", "."))
                            setFibLow(isNaN(v) ? 0 : v)
                          }}
                          placeholder="0.00000"
                          className="bg-secondary/50 border-border/80 font-mono text-sm h-8"
                        />
                      </div>
                    </div>

                    {fibHigh > 0 && fibLow > 0 && fibHigh > fibLow ? (
                      <div className="rounded-lg border border-border/50 bg-secondary/10 overflow-hidden">
                        {FIB_LEVELS.map(({ label, ratio, isKey }) => {
                          const price = fibHigh - (fibHigh - fibLow) * ratio
                          return (
                            <div
                              key={label}
                              className={`flex items-center gap-2 px-3 py-1.5 border-b border-border/30 last:border-b-0 ${isKey ? "bg-[#f59e0b]/10" : ""}`}
                            >
                              <span
                                className={`tabular-nums text-xs w-12 shrink-0 ${isKey ? "font-bold text-[#f59e0b]" : "text-muted-foreground"}`}
                              >
                                {label}
                              </span>
                              <div
                                className="flex-1 h-px opacity-20"
                                style={{ backgroundColor: isKey ? "#f59e0b" : "#9ca3af" }}
                              />
                              <span
                                className={`font-mono text-sm tabular-nums ${isKey ? "font-bold text-[#f59e0b]" : "text-muted-foreground"}`}
                              >
                                {formatPrice(price, pair)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground text-center py-3">
                        Saisir High &gt; Low pour afficher les retracements
                      </p>
                    )}
                  </CardContent>
                )}
              </Card>
            </div>

            {/* Right panel — visual map */}
            <div>
              <Card className="card-elevated border-border/80 sticky top-4">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Layers className="h-4 w-4 text-primary" />
                    Price Map — {pair}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {levels.length === 0 ? (
                    <div className="flex h-64 flex-col items-center justify-center gap-2 text-center">
                      <Layers className="h-8 w-8 text-muted-foreground/30" />
                      <p className="text-xs text-muted-foreground">
                        {loading ? "Chargement…" : "En attente des données"}
                      </p>
                    </div>
                  ) : (
                    <div>
                      {/* Ordered level list with pip distances */}
                      <div className="divide-y divide-border/30">
                        {(() => {
                          const cp = autoData?.currentPrice ?? null
                          const rows: ReactNode[] = []
                          let cpInserted = false

                          for (let i = 0; i < levels.length; i++) {
                            const level = levels[i]
                            // Levels are sorted descending; insert marker when we fall below cp
                            if (!cpInserted && cp !== null && level.price < cp) {
                              rows.push(<CurrentPriceMarker key="cp-marker" price={cp} pair={pair} />)
                              cpInserted = true
                            }
                            rows.push(
                              <LevelRow
                                key={`${level.label}-${level.price}`}
                                level={level}
                                pair={pair}
                                isLast={i === levels.length - 1 && cpInserted}
                                nextPrice={levels[i + 1]?.price}
                              />
                            )
                          }
                          // cp is below all levels
                          if (!cpInserted && cp !== null) {
                            rows.push(<CurrentPriceMarker key="cp-marker" price={cp} pair={pair} />)
                          }
                          return rows
                        })()}
                      </div>

                      {/* Legend */}
                      <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <div className="h-2 w-2 rounded-full bg-[#ff4d6d]" />
                          Résistance
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="h-2 w-2 rounded-full bg-[#27e6a3]" />
                          Support
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="h-2 w-2 rounded-full bg-[#9ca3af]" />
                          Neutre
                        </div>
                        <div className="flex items-center gap-1 ml-auto">
                          <Badge variant="outline" className="text-xs px-1 py-0 h-4 border-primary/30 text-primary/70">
                            Live
                          </Badge>
                          = Twelve Data
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
