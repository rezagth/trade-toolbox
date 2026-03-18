"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  getMacroIndicators,
  assessMarketRisk,
  generateGeopoliticalAssessment,
  generateScenarios,
  generateCOTData,
  generateExecutiveNarrative,
  generateDXYNarrative,
  generatePairNarrative,
  generateRiskSummary,
} from "@/lib/fred-engine"
import {
  TrendingUp, TrendingDown, Minus, RefreshCw,
  AlertTriangle, CheckCircle, ChevronDown, ChevronUp,
  FileText, Zap, Globe, Calendar, Download,
  AlertCircle, Target, BarChart3, Flame, Shield,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type MacroIndicator = { score: number; interestRate: number; gdp: number; cpi: number; unemployment: number }
type HTFSide = { weekly: string; daily: string; h4: string; final: string }
type BiasData = {
  finalBias: string
  confidence: number
  confidenceLabel?: string
  regimeChange?: { changed?: boolean; from?: string | null; to?: string | null }
  macroBias: string
  dxyBias: string
  htfBias: string
  newsRisk: string
  reasons?: string[]
  explanation?: {
    summary?: string
    drivers?: {
      macro?: string
      dxy?: string
      htf?: string
      newsRisk?: string
    }
  }
}
type CalEvent = { date: string; time: string; event: string; currency: string; flag: string; impact: string; isFuture: boolean; actual: string | null; forecast: string | null; surpriseDir: string | null }
type PairSection = { htf: HTFSide; bias: BiasData; recommendation: string; recommendationDetail: string; insights: string[] }

// New types for enriched data
type MarketRiskData = { riskLevel: "Low" | "Medium" | "High"; vixLevel: "Normal" | "Elevated" | "Extreme"; signals: string[]; vixValue: number }
type GeopoliticalEvent = { region: string; description: string; impact: "Critical" | "High" | "Medium" | "Low"; affectedCurrencies: string[]; probability: "Imminent" | "High" | "Medium" | "Low" }
type GeopoliticalData = { events: GeopoliticalEvent[]; overallRisk: "Critical" | "High" | "Medium" | "Low"; tradingImplications: string }
type MacroIndicatorsDetail = { us: { gdpGrowth?: number; corePce?: number; cpiHeadline?: number; nfp?: number; unemployment?: number; industrialProduction?: number; consumerConfidence?: number; pmi?: number }; ez: { hicp?: number; pmiEz?: number; germanyIfo?: number; euUnemployment?: number }; uk: { cpiUk?: number; pmiUk?: number; retailSalesUk?: number; unemploymentUk?: number } }
type MarketScenario = { name: string; probability: number; conditions: string[]; targets: Record<string, { eurusd: number; gbpusd: number }>; volatility: "Low" | "Medium" | "High" }
type COTPosition = { pair: string; netPosition: number; change: number; signal: "Bullish" | "Bearish" | "Neutral"; extremity: "Record" | "Elevated" | "Neutral" | "Extreme Short"; interpretation: string }

type ReportData = {
  weekLabel: string
  generatedAt: string
  dataQuality?: {
    macroMethodology?: string
    dxySymbol?: string
    dxyLastUpdated?: string | null
    dxyCandleCount?: number | null
    eurusdRegimeChanged?: boolean
    gbpusdRegimeChanged?: boolean
  }
  modelHealth?: {
    eurusd?: { quality?: number | null; stability?: number | null }
    gbpusd?: { quality?: number | null; stability?: number | null }
  }
  marketRisk?: MarketRiskData
  geopolitical?: GeopoliticalData
  macroIndicators?: MacroIndicatorsDetail
  scenarios?: MarketScenario[]
  positioning?: COTPosition[]
  macro: { USD: MacroIndicator; EUR: MacroIndicator; GBP: MacroIndicator; eurusdBias: string; gbpusdBias: string }
  dxy: { price: number; trend: string; ema50: number; ema200: number; strength: number; eurusdImplication: string; gbpusdImplication: string }
  eurusd: PairSection
  gbpusd: PairSection
  thisWeek: { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; highImpact: number }; surprises: string[] }
  nextWeek: { weekStart: string; weekEnd: string; events: CalEvent[]; summary: { newsRisk: string; futureHighImpact: number; highImpact: number } }
}

// ─── Helpers  ─────────────────────────────────────────────────────────────────

function biasColor(b: string): string {
  if (b === "Bullish") return "#27e6a3"
  if (b === "Bearish") return "#ff4d6d"
  return "#9ca3af"
}

function biasFr(b: string): string {
  if (b === "Bullish") return "Haussier"
  if (b === "Bearish") return "Baissier"
  return "Neutre"
}

function biasIcon(b: string, size = "h-4 w-4") {
  if (b === "Bullish") return <TrendingUp className={`${size} text-[#27e6a3]`} />
  if (b === "Bearish") return <TrendingDown className={`${size} text-[#ff4d6d]`} />
  return <Minus className={`${size} text-muted-foreground`} />
}

function recoStyle(reco: string): { border: string; bg: string; text: string } {
  if (reco.includes("LONG")) return { border: "border-[#27e6a3]/40", bg: "bg-[#27e6a3]/08", text: "text-[#27e6a3]" }
  if (reco.includes("SHORT")) return { border: "border-[#ff4d6d]/40", bg: "bg-[#ff4d6d]/08", text: "text-[#ff4d6d]" }
  return { border: "border-border/50", bg: "bg-secondary/20", text: "text-muted-foreground" }
}

const RISK_COLOR: Record<string, string> = {
  High:   "text-[#ff4d6d] bg-[#ff4d6d]/10 border-[#ff4d6d]/30",
  Medium: "text-amber-400 bg-amber-400/10 border-amber-400/30",
  Low:    "text-[#27e6a3] bg-[#27e6a3]/10 border-[#27e6a3]/30",
}

const IMPACT_COLOR: Record<string, string> = {
  high:   "text-[#ff4d6d] bg-[#ff4d6d]/10",
  medium: "text-amber-400 bg-amber-400/10",
  low:    "text-muted-foreground bg-border/20",
}

function ScoreBar({ score, currency }: { score: number; currency: string }) {
  const pct = Math.min(100, Math.max(0, score))
  const color = score >= 60 ? "#27e6a3" : score >= 40 ? "#22d3ee" : "#ff4d6d"
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground">{currency}</span>
        <span className="text-xs font-bold tabular-nums" style={{ color }}>{score ?? "—"}</span>
      </div>
      <div className="h-1.5 rounded-full bg-secondary/40">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

function HTFBadge({ label, bias }: { label: string; bias: string }) {
  const color = biasColor(bias)
  return (
    <div className="flex items-center justify-between rounded-lg bg-secondary/20 px-3 py-2">
      <span className="text-xs text-muted-foreground font-mono">{label}</span>
      <span className="flex items-center gap-1.5 text-xs font-semibold" style={{ color }}>
        {bias === "Bullish" ? <TrendingUp className="h-3 w-3" /> : bias === "Bearish" ? <TrendingDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
        {bias}
      </span>
    </div>
  )
}

function ConfidenceRing({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100)
  const color = pct >= 65 ? "#27e6a3" : pct >= 40 ? "#f59e0b" : "#ff4d6d"
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-16 w-16">
        <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#1f2430" strokeWidth="3" />
          <circle
            cx="18" cy="18" r="15.5" fill="none"
            stroke={color} strokeWidth="3"
            strokeDasharray={`${pct} 100`}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums" style={{ color }}>
          {pct}%
        </span>
      </div>
      <span className="text-[10px] text-muted-foreground">Confiance</span>
    </div>
  )
}

function PairCard({ pair, data }: { pair: string; data: PairSection }) {
  const rStyle = recoStyle(data.recommendation)
  const bias = data.bias?.finalBias ?? "Neutral"

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between text-base font-bold text-foreground">
          <div className="flex items-center gap-2">
            {biasIcon(bias, "h-5 w-5")}
            <span className="font-mono">{pair}</span>
          </div>
          <span className="text-xs font-normal text-muted-foreground">{data.bias?.newsRisk} news risk</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Reco + confiance */}
        <div className={`flex items-center justify-between rounded-xl border px-4 py-3 ${rStyle.border} ${rStyle.bg}`}>
          <div>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Recommandation</p>
            <p className={`text-lg font-bold ${rStyle.text}`}>{data.recommendation}</p>
            {data.bias?.regimeChange?.changed && (
              <p className="text-[10px] font-semibold text-amber-400 mt-0.5">
                Changement de régime: {data.bias?.regimeChange?.from ?? "—"} → {data.bias?.regimeChange?.to ?? data.bias?.finalBias}
              </p>
            )}
            <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[220px]">{data.recommendationDetail}</p>
          </div>
          <ConfidenceRing confidence={data.bias?.confidence ?? 0} />
        </div>

        {/* HTF breakdown */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wide">Structure HTF</p>
          <HTFBadge label="Weekly (W1)" bias={data.htf?.weekly ?? "Neutral"} />
          <HTFBadge label="Daily (D1)"  bias={data.htf?.daily ?? "Neutral"} />
          <HTFBadge label="H4"          bias={data.htf?.h4 ?? "Neutral"} />
        </div>

        {/* Insights */}
        <div className="space-y-2">
          <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wide">Analyse</p>
          {data.insights.map((ins, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <Zap className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
              <span>{ins}</span>
            </div>
          ))}
        </div>

        {data.bias?.reasons && data.bias.reasons.length > 0 && (
          <div className="space-y-2 rounded-lg bg-secondary/20 px-3 py-2">
            <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase tracking-wide">Pourquoi Ce Biais</p>
            {data.bias.reasons.slice(0, 4).map((reason, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="text-primary">▸</span>
                <span>{reason}</span>
              </div>
            ))}
          </div>
        )}

        {/* Bias sources */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {[
            { label: "Macro", val: data.bias?.macroBias },
            { label: "DXY",   val: data.bias?.dxyBias },
            { label: "HTF",   val: data.bias?.htfBias },
          ].map(({ label, val }) => (
            <div key={label} className="rounded-lg bg-secondary/20 px-2 py-1.5 text-center">
              <p className="text-[9px] text-muted-foreground uppercase">{label}</p>
              <p className="text-xs font-semibold" style={{ color: biasColor(val ?? "Neutral") }}>{val ?? "—"}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ── Helper Components for New Sections ──

function MarketRiskCard({ marketRisk }: { marketRisk?: MarketRiskData }) {
  if (!marketRisk) return null
  
  const riskColors = {
    Low: "text-[#27e6a3] bg-[#27e6a3]/10 border-[#27e6a3]/30",
    Medium: "text-amber-400 bg-amber-400/10 border-amber-400/30",
    High: "text-[#ff4d6d] bg-[#ff4d6d]/10 border-[#ff4d6d]/30",
  }
  
  const vixColors = {
    Normal: "text-[#27e6a3]",
    Elevated: "text-amber-400",
    Extreme: "text-[#ff4d6d]",
  }

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <AlertCircle className="h-4 w-4 text-primary" />
        Sentiment de marché et risques
      </h2>
      <Card className="card-elevated border-border/80">
        <CardContent className="pt-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">Niveau de risque global</p>
              <p className={`text-lg font-bold ${riskColors[marketRisk.riskLevel]}`}>{marketRisk.riskLevel}</p>
            </div>
            <div className="space-y-1 text-right">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">VIX Index</p>
              <p className={`text-2xl font-bold tabular-nums ${vixColors[marketRisk.vixLevel]}`}>{marketRisk.vixValue?.toFixed(1) ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{marketRisk.vixLevel}</p>
            </div>
          </div>
          
          {marketRisk.signals && marketRisk.signals.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Signaux de risque:</p>
              {marketRisk.signals.map((sig, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground rounded-lg bg-secondary/20 p-2">
                  <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5 text-amber-400" />
                  <span>{sig}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function GeopoliticalCard({ geo }: { geo?: GeopoliticalData }) {
  if (!geo) return null
  
  const impactColors = {
    Critical: "text-[#ff4d6d] bg-[#ff4d6d]/10 border-[#ff4d6d]/30",
    High: "text-[#ff8800] bg-[#ff8800]/10 border-[#ff8800]/30",
    Medium: "text-amber-400 bg-amber-400/10 border-amber-400/30",
    Low: "text-[#27e6a3] bg-[#27e6a3]/10 border-[#27e6a3]/30",
  }

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Flame className="h-4 w-4 text-primary" />
        Événements géopolitiques
      </h2>
      <Card className="card-elevated border-border/80">
        <CardContent className="pt-4 space-y-4">
          <div className="space-y-2">
            {geo.events?.map((evt, i) => (
              <div key={i} className={`rounded-lg border p-3 space-y-2 ${impactColors[evt.impact] || impactColors.Low}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{evt.region}</p>
                  <span className="text-xs font-bold">{evt.probability}</span>
                </div>
                <p className="text-xs text-muted-foreground">{evt.description}</p>
                {evt.affectedCurrencies?.length > 0 && (
                  <p className="text-xs text-muted-foreground">Devise(s): <span className="text-foreground">{evt.affectedCurrencies.join(", ")}</span></p>
                )}
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-secondary/20 p-3">
            <p className="text-xs font-semibold text-foreground mb-1">Implication commerciale:</p>
            <p className="text-xs text-muted-foreground">{geo.tradingImplications}</p>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}

function MacroIndicatorsCard({ macroInd }: { macroInd?: MacroIndicatorsDetail }) {
  if (!macroInd) return null

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <BarChart3 className="h-4 w-4 text-primary" />
        Tableau de bord macro détaillé
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* US */}
        <Card className="card-elevated border-border/80">
          <CardContent className="pt-4 space-y-2 text-xs">
            <p className="font-semibold text-foreground">🇺🇸 États-Unis</p>
            <div className="space-y-1 text-muted-foreground">
              <div className="flex justify-between"><span>PIB Q4</span><span className="text-foreground">{macroInd.us?.gdpGrowth?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>Core PCE</span><span className="text-foreground">{macroInd.us?.corePce?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{macroInd.us?.cpiHeadline?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{macroInd.us?.unemployment?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>PMI Manu.</span><span className="text-foreground">{macroInd.us?.pmi?.toFixed(1)}</span></div>
            </div>
          </CardContent>
        </Card>

        {/* EZ */}
        <Card className="card-elevated border-border/80">
          <CardContent className="pt-4 space-y-2 text-xs">
            <p className="font-semibold text-foreground">🇪🇺 Zone Euro</p>
            <div className="space-y-1 text-muted-foreground">
              <div className="flex justify-between"><span>HICP</span><span className="text-foreground">{macroInd.ez?.hicp?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>PMI EZ</span><span className="text-foreground">{macroInd.ez?.pmiEz?.toFixed(1)}</span></div>
              <div className="flex justify-between"><span>Ifo Germany</span><span className="text-foreground">{macroInd.ez?.germanyIfo?.toFixed(1)}</span></div>
              <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{macroInd.ez?.euUnemployment?.toFixed(1)}%</span></div>
            </div>
          </CardContent>
        </Card>

        {/* UK */}
        <Card className="card-elevated border-border/80">
          <CardContent className="pt-4 space-y-2 text-xs">
            <p className="font-semibold text-foreground">🇬🇧 Royaume-Uni</p>
            <div className="space-y-1 text-muted-foreground">
              <div className="flex justify-between"><span>CPI UK</span><span className="text-foreground">{macroInd.uk?.cpiUk?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>PMI UK</span><span className="text-foreground">{macroInd.uk?.pmiUk?.toFixed(1)}</span></div>
              <div className="flex justify-between"><span>Retail Sales</span><span className="text-foreground">{macroInd.uk?.retailSalesUk?.toFixed(1)}%</span></div>
              <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{macroInd.uk?.unemploymentUk?.toFixed(1)}%</span></div>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

function ScenariosCard({ scenarios }: { scenarios?: MarketScenario[] }) {
  if (!scenarios || scenarios.length === 0) return null

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Target className="h-4 w-4 text-primary" />
        Scénarios de marché
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {scenarios.map((scenario, i) => (
          <Card key={i} className="card-elevated border-border/80">
            <CardContent className="pt-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-foreground">{scenario.name}</p>
                <p className="text-xs text-muted-foreground">Probabilité: <span className="text-primary font-bold">{scenario.probability}%</span></p>
              </div>
              
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-foreground">Conditions:</p>
                {scenario.conditions?.map((cond, j) => (
                  <div key={j} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                    <span className="text-primary">•</span>
                    <span>{cond}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 bg-secondary/20 rounded p-2">
                <p className="text-[10px] font-semibold text-foreground uppercase">Cibles</p>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>EUR/USD</span>
                    <span className="text-foreground font-semibold">{scenario.targets?.target?.eurusd?.toFixed(4)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>GBP/USD</span>
                    <span className="text-foreground font-semibold">{scenario.targets?.target?.gbpusd?.toFixed(4)}</span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-muted-foreground"><span className="font-semibold">Volatilité:</span> {scenario.volatility}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}

function COTCard({ positioning }: { positioning?: COTPosition[] }) {
  if (!positioning || positioning.length === 0) return null

  const signalColors = {
    Bullish: "text-[#27e6a3] bg-[#27e6a3]/10 border-[#27e6a3]/30",
    Bearish: "text-[#ff4d6d] bg-[#ff4d6d]/10 border-[#ff4d6d]/30",
    Neutral: "text-muted-foreground bg-secondary/20 border-border/30",
  }

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Shield className="h-4 w-4 text-primary" />
        Positionnement COT et smart money
      </h2>
      <div className="space-y-3">
        {positioning.map((pos, i) => (
          <Card key={i} className={`card-elevated border ${signalColors[pos.signal]}`}>
            <CardContent className="pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-foreground">{pos.pair}</p>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold`}>{pos.signal}</span>
                  <span className="text-xs text-muted-foreground">({pos.extremity})</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                <div>
                  <p className="text-[10px] uppercase">Position</p>
                  <p className="text-foreground font-semibold">{pos.netPosition > 0 ? "+"+pos.netPosition : pos.netPosition}K</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase">Changement</p>
                  <p className={`font-semibold ${pos.change > 0 ? "text-[#27e6a3]" : "text-[#ff4d6d]"}`}>{pos.change > 0 ? "+" : ""}{pos.change}K</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase">Signal</p>
                  <p className="text-foreground font-semibold">{pos.signal}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">{pos.interpretation}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  )
}

function EventMiniRow({ e }: { e: CalEvent }) {
  const ic = IMPACT_COLOR[e.impact] ?? IMPACT_COLOR.low
  return (
    <div className="flex items-center gap-2 py-1.5 text-xs border-b border-border/20 last:border-0">
      <span className="w-10 text-muted-foreground font-mono">{e.time}</span>
      <span>{e.flag}</span>
      <span className={`rounded px-1 py-0.5 text-[10px] font-bold ${ic}`}>{e.impact.toUpperCase().slice(0,1)}</span>
      <span className="flex-1 truncate text-foreground">{e.event}</span>
      {e.actual && (
        <span className={`font-semibold ${e.surpriseDir === "positive" ? "text-[#27e6a3]" : e.surpriseDir === "negative" ? "text-[#ff4d6d]" : "text-foreground"}`}>
          {e.actual}
        </span>
      )}
      {e.isFuture && e.forecast && (
        <span className="text-[#22d3ee]">{e.forecast}</span>
      )}
    </div>
  )
}

function WeekEvents({ events, title, showAll = false }: { events: CalEvent[]; title: string; showAll?: boolean }) {
  const [expanded, setExpanded] = useState(showAll)
  const high = events.filter((e) => e.impact === "high")
  const visible = expanded ? events : high

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-foreground">{title}</p>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {expanded ? <><ChevronUp className="h-3 w-3" /> Moins</> : <><ChevronDown className="h-3 w-3" /> Tout voir ({events.length})</>}
        </button>
      </div>
      {visible.length === 0 ? (
        <p className="text-xs text-muted-foreground/50 italic">Aucun événement high impact</p>
      ) : (
        <div>{visible.map((e, i) => <EventMiniRow key={i} e={e} />)}</div>
      )}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function WeeklyReportPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<ReportData | null>(null)
  const [exporting, setExporting] = useState(false)

  const load = () => {
    setLoading(true)
    fetch("/api/weekly-report")
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        setData(await res.json())
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }

  useEffect(() => setMounted(true), [])
  useEffect(() => { if (mounted) load() }, [mounted])

  const exportPDF = async () => {
    if (!data) return
    setExporting(true)
    try {
      const { default: jsPDF } = await import("jspdf")
      const { default: autoTable } = await import("jspdf-autotable")

      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
      const pageW = doc.internal.pageSize.getWidth()
      const pageH = doc.internal.pageSize.getHeight()
      const margin = 14

      // Enhanced color palette
      const palette = {
        ink: [15, 23, 42] as [number, number, number],
        muted: [100, 116, 139] as [number, number, number],
        light: [226, 232, 240] as [number, number, number],
        accent: [59, 130, 246] as [number, number, number], // blue
        bullish: [34, 197, 94] as [number, number, number], // green
        bearish: [239, 68, 68] as [number, number, number], // red
        warning: [249, 115, 22] as [number, number, number], // orange
        deep: [15, 23, 42] as [number, number, number],
        line: [203, 213, 225] as [number, number, number],
      }

      const biasFr = (v?: string) => {
        if (v === "Bullish") return "HAUSSIER"
        if (v === "Bearish") return "BAISSIER"
        return "NEUTRE"
      }

      const biasArrow = (v?: string) => {
        if (v === "Bullish") return "▲"
        if (v === "Bearish") return "▼"
        return "►"
      }

      const paragraph = (text: string, x: number, y: number, width: number, lineHeight = 4.8, maxLines = 10) => {
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.setTextColor(...palette.ink)
        const allLines = doc.splitTextToSize(text, width) as string[]
        const lines = allLines.slice(0, maxLines)
        doc.text(lines, x, y)
        return y + lines.length * lineHeight
      }

      const bulletList = (items: string[], x: number, y: number, width: number, maxItems = 5) => {
        let cursor = y
        items.slice(0, maxItems).forEach((item) => {
          doc.setFont("helvetica", "normal")
          doc.setFontSize(10)
          doc.setTextColor(...palette.ink)
          const lines = doc.splitTextToSize(item, width - 5) as string[]
          doc.text("▸", x, cursor)
          doc.text(lines, x + 5, cursor)
          cursor += lines.length * 4.7 + 1.5
        })
        return cursor
      }

      const sectionHeader = (index: string, title: string, y: number) => {
        doc.setDrawColor(...palette.line)
        doc.setLineWidth(0.3)
        doc.line(margin, y + 2, pageW - margin, y + 2)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.setTextColor(...palette.muted)
        doc.text(`${index}  —  ${title.toUpperCase()}`, margin, y)
      }

      const addFooter = (label = "TRADE TOOLBOX — ANALYSE FONDAMENTALE") => {
        const pageCount = doc.getNumberOfPages()
        for (let i = 1; i <= pageCount; i++) {
          doc.setPage(i)
          doc.setDrawColor(...palette.line)
          doc.setLineWidth(0.2)
          doc.line(margin, pageH - 12, pageW - margin, pageH - 12)
          doc.setFont("helvetica", "normal")
          doc.setFontSize(8)
          doc.setTextColor(...palette.muted)
          doc.text(label, margin, pageH - 8)
          doc.text(`${i}`, pageW - margin, pageH - 8, { align: "right" })
        }
      }

      const weekFrom = data.thisWeek?.weekStart ?? data.generatedAt.slice(0, 10)
      const weekTo = data.thisWeek?.weekEnd ?? data.generatedAt.slice(0, 10)

      // Page 1: cover
      doc.setFillColor(...palette.deep)
      doc.rect(0, 0, pageW, 38, "F")
      doc.setFillColor(241, 245, 249)
      doc.rect(0, 38, pageW, pageH - 38, "F")
      doc.setDrawColor(...palette.accent)
      doc.setLineWidth(1.3)
      doc.line(margin, 47, pageW - margin, 47)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(17)
      doc.setTextColor(255, 255, 255)
      doc.text("T R A D E   T O O L B O X", margin, 22)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(30)
      doc.setTextColor(...palette.ink)
      doc.text("RAPPORT HEBDOMADAIRE", margin, 78)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(14)
      doc.setTextColor(...palette.muted)
      doc.text(data.weekLabel.toUpperCase(), margin, 90)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(11)
      doc.setTextColor(...palette.ink)
      doc.text("ANALYSE FONDAMENTALE", margin, 104)
      doc.text("EUR/USD  ·  GBP/USD  ·  DOLLAR INDEX", margin, 112)

      doc.setFillColor(255, 255, 255)
      doc.setDrawColor(...palette.line)
      doc.roundedRect(margin, 128, pageW - margin * 2, 52, 2, 2, "FD")
      const ctEu = Math.round((data.eurusd.bias?.confidence ?? 0) * 100)
      const ctGb = Math.round((data.gbpusd.bias?.confidence ?? 0) * 100)
      const dxyStrength = data.dxy?.strength

      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("SYNTHÈSE DES BIAIS", margin + 4, 136)

      doc.setFont("helvetica", "bold")
      doc.setFontSize(13)
      doc.setTextColor(...palette.ink)
      doc.text(`DOLLAR INDEX : ${biasFr(data.dxy?.trend)} ${biasArrow(data.dxy?.trend)}`, margin + 4, 146)
      doc.text(`EUR/USD : ${biasFr(data.eurusd.bias?.finalBias)} ${biasArrow(data.eurusd.bias?.finalBias)}`, margin + 4, 154)
      doc.text(`GBP/USD : ${biasFr(data.gbpusd.bias?.finalBias)} ${biasArrow(data.gbpusd.bias?.finalBias)}`, margin + 4, 162)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(9)
      doc.setTextColor(...palette.muted)
      doc.text(`Confiance EUR/USD ${ctEu}%  ·  Confiance GBP/USD ${ctGb}%  ·  Force DXY ${dxyStrength ?? "—"}`, margin + 4, 172)

      // Page 2: table of contents
      doc.addPage()
      doc.setFillColor(...palette.light)
      doc.rect(0, 0, pageW, 12, "F")
      doc.setFont("helvetica", "bold")
      doc.setFontSize(12)
      doc.setTextColor(...palette.deep)
      doc.text("TABLE DES MATIÈRES", margin, 8)
      
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      const toc = [
        "01 Résumé Exécutif enrichi",
        "02 Sentiment de Marché & Risques",
        "03 Événements Géopolitiques",
        "04 Scénarios de Marché",
        "05 Positionnement COT & Smart Money",
        "06 Analyse Dollar Index",
        "07 Analyse EUR/USD",
        "08 Analyse GBP/USD",
        "09 Tableau de Bord Macro Détaillé",
        "10 Calendar Économique",
        "11 Surprises & High Impact",
        "12 Disclaimer",
      ]
      let tocY = 28
      toc.forEach((line) => {
        doc.text(line, margin + 2, tocY)
        tocY += 11
      })

      // Page 3: executive summary — RICH NARRATIVE
      doc.addPage()
      sectionHeader("01", "Résumé Exécutif Stratégique", 24)
      
      // Generate rich narrative from macro context
      const execNarrative = generateExecutiveNarrative(data.macroIndicators?.us || {}, data.dxy, data.geopolitical)
      const riskSummary = generateRiskSummary(data.marketRisk, data.geopolitical)
      
      let cursor = 40
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.warning)
      doc.text("Contexte Stratégique", margin, cursor)
      cursor += 6
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      cursor = paragraph(execNarrative, margin, cursor, pageW - margin * 2, 4.5, 8)
      cursor += 4
      
      if (riskSummary) {
        doc.setFont("helvetica", "bold")
        doc.setFontSize(10)
        doc.setTextColor(...palette.bearish)
        doc.text("Alerte Globale", margin, cursor)
        cursor += 6
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.setTextColor(...palette.ink)
        cursor = paragraph(riskSummary, margin, cursor, pageW - margin * 2, 4.5, 6)
        cursor += 4
      }
      
      cursor += 3
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Recommandations Core", margin, cursor)
      cursor += 7
      
      const corerecs = [
        `DOLLAR INDEX ${biasFr(data.dxy?.trend)} — ${data.dxy?.trend === "Bullish" ? "Support recherché" : "Cassure baissière possible"}.`,
        `EUR/USD ${biasFr(data.eurusd.bias?.finalBias)} (${ctEu}%) → ${data.eurusd.recommendation}`,
        `GBP/USD ${biasFr(data.gbpusd.bias?.finalBias)} (${ctGb}%) → ${data.gbpusd.recommendation}`,
        `Risque news prochain: ${data.nextWeek?.summary?.newsRisk} (${data.nextWeek?.summary?.futureHighImpact} high-impact).`,
        `Qualité data: macro ${data.dataQuality?.macroMethodology ?? "—"} · DXY ${data.dataQuality?.dxySymbol ?? "DX-Y.NYB"} (${data.dataQuality?.dxyCandleCount ?? "—"} candles).`,
      ]
      cursor = bulletList(corerecs, margin, cursor, pageW - margin * 2, 5)
      cursor += 6
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("Analyse Détaillée par Pair", margin, cursor)
      cursor += 6
      doc.setFont("helvetica", "italic")
      doc.setFontSize(9)
      doc.setTextColor(...palette.muted)
      doc.text("(Voir pages 7-8 pour analyse technofondamentale complète)", margin, cursor)

      // Page 4: Market Risk & Sentiment
      doc.addPage()
      sectionHeader("02", "Sentiment de Marché & Risques", 24)
      if (data.marketRisk) {
        doc.setFont("helvetica", "bold")
        doc.setFontSize(14)
        const riskColor = data.marketRisk.riskLevel === "High" ? palette.bearish : data.marketRisk.riskLevel === "Medium" ? palette.warning : palette.bullish
        doc.setTextColor(...riskColor)
        doc.text(`Niveau de risque global: ${data.marketRisk.riskLevel.toUpperCase()}`, margin, 40)
        
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.setTextColor(...palette.ink)
        doc.text(`VIX Index: ${data.marketRisk.vixValue?.toFixed(2) ?? "—"} (${data.marketRisk.vixLevel})`, margin, 50)
        
        if (data.marketRisk.signals?.length > 0) {
          doc.setFont("helvetica", "bold")
          doc.setFontSize(11)
          doc.setTextColor(...palette.warning)
          doc.text("Signaux de risque:", margin, 62)
          let signY = 70
          data.marketRisk.signals.slice(0, 6).forEach((sig) => {
            doc.setFont("helvetica", "normal")
            doc.setFontSize(9)
            doc.setTextColor(...palette.ink)
            const lines = doc.splitTextToSize(sig, pageW - margin * 2) as string[]
            doc.text("⚠", margin, signY)
            doc.text(lines, margin + 5, signY)
            signY += lines.length * 4.5 + 2
          })
        }
      } else {
        doc.setFont("helvetica", "normal")
        doc.setFontSize(10)
        doc.setTextColor(...palette.muted)
        doc.text("Données d'analyse de risque indisponibles", margin, 40)
      }

      // Page 5: Geopolitical Events
      doc.addPage()
      sectionHeader("03", "Événements Géopolitiques", 24)
      if (data.geopolitical?.events && data.geopolitical.events.length > 0) {
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.setTextColor(...palette.warning)
        doc.text(`Risque global: ${data.geopolitical.overallRisk}`, margin, 40)
        
        let geoY = 52
        data.geopolitical.events.slice(0, 4).forEach((evt) => {
          doc.setFont("helvetica", "bold")
          doc.setFontSize(10)
          doc.setTextColor(...palette.accent)
          doc.text(`${evt.region} — ${evt.probability}`, margin, geoY)
          geoY += 6
          
          doc.setFont("helvetica", "normal")
          doc.setFontSize(9)
          doc.setTextColor(...palette.ink)
          const lines = doc.splitTextToSize(evt.description, pageW - margin * 2 - 4) as string[]
          doc.text(lines, margin + 2, geoY)
          geoY += lines.length * 4 + 2
          
          if (evt.affectedCurrencies?.length > 0) {
            doc.setFont("helvetica", "italic")
            doc.setFontSize(8)
            doc.setTextColor(...palette.muted)
            doc.text(`Devises: ${evt.affectedCurrencies.join(", ")}`, margin + 2, geoY)
            geoY += 4
          }
          geoY += 3
        })
        
        geoY += 5
        doc.setFont("helvetica", "bold")
        doc.setFontSize(10)
        doc.setTextColor(...palette.ink)
        doc.text("Implications commerciales:", margin, geoY)
        geoY += 6
        doc.setFont("helvetica", "normal")
        doc.setFontSize(9)
        doc.setTextColor(...palette.muted)
        const impLines = doc.splitTextToSize(data.geopolitical.tradingImplications, pageW - margin * 2) as string[]
        doc.text(impLines, margin, geoY)
      }

      // Page 6: Scenarios
      doc.addPage()
      sectionHeader("04", "Scénarios de Marché", 24)
      if (data.scenarios && data.scenarios.length > 0) {
        let scenY = 40
        data.scenarios.forEach((scenario, idx) => {
          const color = scenario.probability >= 50 ? palette.bullish : scenario.probability >= 30 ? palette.warning : palette.bearish
          doc.setFont("helvetica", "bold")
          doc.setFontSize(11)
          doc.setTextColor(...color)
          doc.text(`${scenario.name} — Probabilité: ${scenario.probability}%`, margin, scenY)
          scenY += 7
          
          doc.setFont("helvetica", "normal")
          doc.setFontSize(9)
          doc.setTextColor(...palette.ink)
          doc.text("Conditions:", margin + 2, scenY)
          scenY += 5
          scenario.conditions?.slice(0, 3).forEach((cond) => {
            const lines = doc.splitTextToSize(cond, pageW - margin * 2 - 6) as string[]
            doc.text("•", margin + 2, scenY)
            doc.text(lines, margin + 6, scenY)
            scenY += lines.length * 3.5 + 1
          })
          
          doc.setFont("helvetica", "bold")
          doc.setFontSize(9)
          doc.setTextColor(...color)
          doc.text(`Cibles: EUR/USD ${scenario.targets?.target?.eurusd?.toFixed(4)} | GBP/USD ${scenario.targets?.target?.gbpusd?.toFixed(4)}`, margin + 2, scenY)
          scenY += 6
          
          doc.setFont("helvetica", "italic")
          doc.setFontSize(8)
          doc.setTextColor(...palette.muted)
          doc.text(`Volatilité: ${scenario.volatility}`, margin + 2, scenY)
          scenY += 8
          
          if (idx < (data.scenarios?.length ?? 0) - 1) {
            doc.setDrawColor(...palette.line)
            doc.setLineWidth(0.2)
            doc.line(margin, scenY - 2, pageW - margin, scenY - 2)
            scenY += 2
          }
        })
      }

      // Page 7: COT Positioning
      doc.addPage()
      sectionHeader("05", "Positionnement COT & Smart Money", 24)
      if (data.positioning && data.positioning.length > 0) {
        let cotY = 40
        data.positioning.forEach((pos) => {
          const sigColor = pos.signal === "Bullish" ? palette.bullish : pos.signal === "Bearish" ? palette.bearish : palette.muted
          doc.setFont("helvetica", "bold")
          doc.setFontSize(12)
          doc.setTextColor(...sigColor)
          doc.text(`${pos.pair}`, margin, cotY)
          
          doc.setFont("helvetica", "normal")
          doc.setFontSize(9)
          doc.setTextColor(...palette.ink)
          cotY += 8
          doc.text(`Position: ${pos.netPosition > 0 ? "+" : ""}${pos.netPosition}K | Changement: ${pos.change > 0 ? "+" : ""}${pos.change}K`, margin + 2, cotY)
          cotY += 5
          doc.text(`Signal: ${pos.signal} | Extremité: ${pos.extremity}`, margin + 2, cotY)
          cotY += 6
          
          doc.setFont("helvetica", "italic")
          doc.setFontSize(8)
          doc.setTextColor(...palette.muted)
          const lines = doc.splitTextToSize(pos.interpretation, pageW - margin * 2 - 4) as string[]
          doc.text(lines, margin + 2, cotY)
          cotY += lines.length * 3.5 + 6
          
          if (cotY > pageH - 30) {
            doc.addPage()
            cotY = 30
          }
        })
      }

      // Page 8: DXY — RICH NARRATIVE WITH MACRO CONTEXT
      doc.addPage()
      sectionHeader("06", "Analyse Dollar Index Stratégique", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(15)
      const dxyColor = data.dxy?.trend === "Bullish" ? palette.bullish : data.dxy?.trend === "Bearish" ? palette.bearish : palette.muted
      doc.setTextColor(...dxyColor)
      doc.text(`BIAIS DOLLAR INDEX`, margin, 40)
      doc.setFontSize(13)
      doc.text(`${biasFr(data.dxy?.trend)} ${biasArrow(data.dxy?.trend)}`, margin, 49)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`Prix: ${data.dxy?.price?.toFixed(2) ?? "—"}  ·  EMA50: ${data.dxy?.ema50?.toFixed(2) ?? "—"}  ·  EMA200: ${data.dxy?.ema200?.toFixed(2) ?? "—"}`, margin, 57)

      let dxyY = 70
      
      // Generate rich narrative
      const dxyNarrative = generateDXYNarrative(data.dxy, data.macroIndicators?.us || {}, data.geopolitical)
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Vue d'ensemble Structurelle", margin, dxyY)
      dxyY += 6
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      dxyY = paragraph(dxyNarrative.overview, margin, dxyY, pageW - margin * 2, 4.5, 8)
      
      dxyY += 4
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Contexte Technique", margin, dxyY)
      dxyY += 6
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      dxyY = paragraph(dxyNarrative.technicalContext, margin, dxyY, pageW - margin * 2, 4.5, 6)
      
      dxyY += 4
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Implications Paires", margin, dxyY)
      dxyY += 6
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      dxyY = paragraph(dxyNarrative.implications, margin, dxyY, pageW - margin * 2, 4.5, 5)
      
      dxyY += 4
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.warning)
      doc.text("Géopolitique & Risques", margin, dxyY)
      dxyY += 6
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      const geoImpact = data.geopolitical?.overallRisk === "High" || data.geopolitical?.overallRisk === "Critical" 
        ? `Tensions géopolitiques (${data.geopolitical?.overallRisk}) créent potentiel flight-to-safety USD short-terme malgré fondamentaux baissiers structurels.`
        : "Contexte géopolitique stable, analyses structurelles dominent."
      dxyY = paragraph(geoImpact, margin, dxyY, pageW - margin * 2, 4.5, 4)

      // Page 9: EURUSD — RICH MACRO + GEO INTEGRATED NARRATIVE
      doc.addPage()
      sectionHeader("07", "Analyse EUR/USD", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(15)
      const euColor = data.eurusd.bias?.finalBias === "Bullish" ? palette.bullish : data.eurusd.bias?.finalBias === "Bearish" ? palette.bearish : palette.muted
      doc.setTextColor(...euColor)
      doc.text(`BIAIS EUR/USD`, margin, 40)
      doc.setFontSize(13)
      doc.text(`${biasFr(data.eurusd.bias?.finalBias)} ${biasArrow(data.eurusd.bias?.finalBias)}`, margin, 49)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`Confiance: ${ctEu}%  |  Recommandation: ${data.eurusd.recommendation}`, margin, 57)
      doc.text(`HTF: W1 ${data.eurusd.htf?.weekly ?? "—"} · D1 ${data.eurusd.htf?.daily ?? "—"} · H4 ${data.eurusd.htf?.h4 ?? "—"}`, margin, 64)

      let euY = 76
      
      // Generate rich pair narrative
      const euNarrative = generatePairNarrative("EURUSD", data.eurusd.bias || {}, data.eurusd.htf || {}, data.macroIndicators, data.geopolitical)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      euY = paragraph(euNarrative, margin, euY, pageW - margin * 2, 4.5, 12)
      euY += 4
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Points Clés Technofondamentaux", margin, euY)
      euY += 7
      const eurEnd = bulletList(data.eurusd.insights, margin, euY, pageW - margin * 2, 3)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("Pourquoi ce biais", margin, eurEnd + 6)
      bulletList(data.eurusd.bias?.reasons ?? [], margin, eurEnd + 12, pageW - margin * 2, 3)

      // Page 10: GBPUSD — RICH MACRO + GEO INTEGRATED NARRATIVE
      doc.addPage()
      sectionHeader("08", "Analyse GBP/USD", 24)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(15)
      const gbColor = data.gbpusd.bias?.finalBias === "Bullish" ? palette.bullish : data.gbpusd.bias?.finalBias === "Bearish" ? palette.bearish : palette.muted
      doc.setTextColor(...gbColor)
      doc.text(`BIAIS GBP/USD`, margin, 40)
      doc.setFontSize(13)
      doc.text(`${biasFr(data.gbpusd.bias?.finalBias)} ${biasArrow(data.gbpusd.bias?.finalBias)}`, margin, 49)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text(`Confiance: ${ctGb}%  |  Recommandation: ${data.gbpusd.recommendation}`, margin, 57)
      doc.text(`HTF: W1 ${data.gbpusd.htf?.weekly ?? "—"} · D1 ${data.gbpusd.htf?.daily ?? "—"} · H4 ${data.gbpusd.htf?.h4 ?? "—"}`, margin, 64)

      let gbY = 76
      
      // Generate rich pair narrative
      const gbNarrative = generatePairNarrative("GBPUSD", data.gbpusd.bias || {}, data.gbpusd.htf || {}, data.macroIndicators, data.geopolitical)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      gbY = paragraph(gbNarrative, margin, gbY, pageW - margin * 2, 4.5, 12)
      gbY += 4
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.accent)
      doc.text("Points Clés Technofondamentaux", margin, gbY)
      gbY += 7
      const gbpEnd = bulletList(data.gbpusd.insights, margin, gbY, pageW - margin * 2, 3)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.muted)
      doc.text("Pourquoi ce biais", margin, gbpEnd + 6)
      bulletList(data.gbpusd.bias?.reasons ?? [], margin, gbpEnd + 12, pageW - margin * 2, 3)

      // Page 11: Macro Dashboard Détaillé
      doc.addPage()
      sectionHeader("09", "Tableau de Bord Macro Détaillé", 24)
      
      // Detailed macro table
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.ink)
      doc.text("Indicateurs clés par zone", margin, 40)
      
      const macroBodyDetailed = [
        ["USA", 
          `${data.macroIndicators?.us?.gdpGrowth?.toFixed(2) || data.macro?.USD?.gdp?.toFixed(1) || "—"}%`,
          `${data.macroIndicators?.us?.corePce?.toFixed(2) || "—"}%`,
          `${data.macroIndicators?.us?.unemployment?.toFixed(2) || data.macro?.USD?.unemployment?.toFixed(1) || "—"}%`,
          `${data.macroIndicators?.us?.pmi?.toFixed(1) || "—"}`,
          `${data.macro?.USD?.score || "—"}`
        ],
        ["Zone Euro",
          `${data.macroIndicators?.ez?.hicp?.toFixed(2) || "—"}%`,
          `${data.macroIndicators?.ez?.pmiEz?.toFixed(1) || "—"}`,
          `${data.macroIndicators?.ez?.germanyIfo?.toFixed(1) || "—"}`,
          `${data.macroIndicators?.ez?.euUnemployment?.toFixed(2) || data.macro?.EUR?.unemployment?.toFixed(1) || "—"}%`,
          `${data.macro?.EUR?.score || "—"}`
        ],
        ["UK",
          `${data.macroIndicators?.uk?.cpiUk?.toFixed(2) || "—"}%`,
          `${data.macroIndicators?.uk?.pmiUk?.toFixed(1) || "—"}`,
          `${data.macroIndicators?.uk?.retailSalesUk?.toFixed(2) || "—"}%`,
          `${data.macroIndicators?.uk?.unemploymentUk?.toFixed(2) || data.macro?.GBP?.unemployment?.toFixed(1) || "—"}%`,
          `${data.macro?.GBP?.score || "—"}`
        ]
      ]
      
      autoTable(doc, {
        startY: 46,
        head: [["Zone", "PIB/HICP", "PMI/Core", "Ifo/Retail", "Chômage", "Score"]],
        body: macroBodyDetailed,
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 9, cellPadding: 2.5, textColor: palette.ink },
        headStyles: { fillColor: palette.deep, textColor: [255, 255, 255], fontSize: 9.5, fontStyle: "bold" },
      })

      // Page 12: Calendar
      doc.addPage()
      sectionHeader("10", "Calendrier Économique — Semaine à Venir", 24)
      const nextEvents = (data.nextWeek?.events ?? []).slice(0, 14)
      autoTable(doc, {
        startY: 42,
        head: [["Jour", "Heure", "Événement", "Devise", "Consensus", "Impact"]],
        body: nextEvents.map((e) => [
          e.date.slice(5),
          e.time,
          e.event.length > 25 ? e.event.slice(0, 22) + "..." : e.event,
          e.currency,
          e.forecast ?? "—",
          e.impact === "high" ? "🔴 ÉLEVÉ" : e.impact === "medium" ? "🟡 MODÉRÉ" : "🟢 FAIBLE",
        ]),
        theme: "grid",
        margin: { left: margin, right: margin },
        styles: { fontSize: 8, cellPadding: 1.8, textColor: palette.ink },
        headStyles: { fillColor: palette.accent, textColor: [255, 255, 255], fontSize: 8.5, fontStyle: "bold" },
      })

      // Page 13: Surprises & High Impact
      doc.addPage()
      sectionHeader("11", "Surprises & Événements High Impact", 24)
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(12)
      doc.setTextColor(...palette.bullish)
      doc.text("✓ Surprises de cette semaine", margin, 40)
      
      const surprises = (data.thisWeek?.surprises ?? []).slice(0, 8)
      let surprY = 48
      if (surprises.length > 0) {
        surprises.forEach((s) => {
          doc.setFont("helvetica", "normal")
          doc.setFontSize(9)
          doc.setTextColor(...palette.ink)
          const lines = doc.splitTextToSize(s, pageW - margin * 2 - 4) as string[]
          doc.text("▸", margin, surprY)
          doc.text(lines, margin + 5, surprY)
          surprY += lines.length * 4 + 1.5
        })
      } else {
        doc.text("Aucune surprise disponible.", margin, surprY)
      }
      
      surprY += 6
      doc.setFont("helvetica", "bold")
      doc.setFontSize(12)
      doc.setTextColor(...palette.bearish)
      doc.text("⚠ High Impact à venir", margin, surprY)
      surprY += 8
      
      const upcomingHigh = (data.nextWeek?.events ?? [])
        .filter((e) => e.impact === "high")
        .slice(0, 5)
      if (upcomingHigh.length > 0) {
        upcomingHigh.forEach((e) => {
          doc.setFont("helvetica", "normal")
          doc.setFontSize(9)
          doc.setTextColor(...palette.ink)
          const label = `${e.date.slice(5)} ${e.time} — ${e.currency}`
          doc.text("●", margin, surprY)
          doc.text(label, margin + 5, surprY)
          surprY += 5
          doc.text(`${e.event}`, margin + 7, surprY)
          surprY += 4
          if (e.forecast) {
            doc.setTextColor(...palette.muted)
            doc.text(`Consensus: ${e.forecast}`, margin + 7, surprY)
            surprY += 4
          }
          surprY += 1
        })
      } else {
        doc.text("Aucun événement high impact détecté.", margin, surprY)
      }

      // Page 14: Disclaimer & Metadata
      doc.addPage()
      doc.setFillColor(...palette.light)
      doc.rect(0, 0, pageW, 10, "F")
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(...palette.deep)
      doc.text("Disclaimer & Informations", margin, 7)
      
      let discY = 25
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      doc.text("Conditions d'utilisation", margin, discY)
      discY += 8
      
      doc.setFont("helvetica", "normal")
      doc.setFontSize(9)
      doc.setTextColor(...palette.ink)
      const disclaimer = "Ce rapport est généré automatiquement à titre informatif uniquement. Il ne constitue pas un conseil en investissement,une recommandation d'achat ou de vente, ni une offre de service financier. Les analyses et projections présentées reposent exclusivement sur des données publiques et APIs intégrées. Les opinions exprimées reflètent l'état du marché au moment de la génération et peuvent évoluer rapidement. Toute décision d'investissement doit être prise en indépendance et sous la responsabilité de l'utilisateur. Les données macro-économiques utilisées sont sourcing via FRED,APIs publiques et données de marché standards."
      const lines = doc.splitTextToSize(disclaimer, pageW - margin * 2) as string[]
      doc.text(lines, margin, discY)
      discY += lines.length * 4.2 + 6
      
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      doc.text("Sources de données", margin, discY)
      discY += 8
      
      doc.setFont("helvetica", "normal")
      doc.setFontSize(9)
      doc.setTextColor(...palette.muted)
      const sources = [
        "• Macro-économique: FRED API (Federal Reserve Economic Data)",
        "• Biais de prix & HTF: APIs internes fondamentales",
        "• Calendrier événementiel: Calendar APIs standards",
        "• Positionnement COT: Smart money positioning data",
        "• Sentiment VIX: Volatility market indicators"
      ]
      sources.forEach((src) => {
        doc.text(src, margin + 2, discY)
        discY += 5
      })
      
      discY += 4
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(...palette.ink)
      doc.text("Métadonnées du rapport", margin, discY)
      discY += 8
      
      doc.setFont("helvetica", "normal")
      doc.setFontSize(9)
      doc.setTextColor(...palette.muted)
      doc.text(`Généré le: ${new Date(data.generatedAt).toLocaleString("fr-FR")}`, margin, discY)
      discY += 5
      doc.text(`Période: ${data.weekLabel}`, margin, discY)
      discY += 5
      doc.text(`Version schéma: API v4 | Cache: 15 min (weekly)`, margin, discY)
      discY += 5
      doc.text(`Pages totales: ${doc.getNumberOfPages()}`, margin, discY)

      addFooter()
      doc.save(`rapport-hebdo-${(data.thisWeek?.weekStart ?? data.generatedAt.slice(0, 10)).replace(/\//g, "-")}.pdf`)
    } finally {
      setExporting(false)
    }
  }

  const genTime = data?.generatedAt
    ? new Date(data.generatedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : null

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Rapport Hebdomadaire"
        subtitle="Macro · Fondamental · Biais EURUSD & GBPUSD"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : !data ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3">
            <FileText className="h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">Impossible de générer le rapport</p>
          </div>
        ) : (
          <div className="space-y-6 max-w-5xl mx-auto">

            {/* Header du rapport */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-foreground">{data.weekLabel}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Généré à {genTime} · Mis en cache 15 min · {data.dataQuality?.dxySymbol ?? "DX-Y.NYB"} ({data.dataQuality?.dxyCandleCount ?? "—"} candles)
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Model health · EURUSD {data.modelHealth?.eurusd?.quality ?? "—"}/{data.modelHealth?.eurusd?.stability ?? "—"} · GBPUSD {data.modelHealth?.gbpusd?.quality ?? "—"}/{data.modelHealth?.gbpusd?.stability ?? "—"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportPDF}
                  disabled={exporting}
                  className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-all disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> {exporting ? "Export…" : "PDF"}
                </button>
                <button
                  onClick={load}
                  className="flex items-center gap-1.5 rounded-lg border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-all"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Actualiser
                </button>
              </div>
            </div>

            {/* ── Section 0 : Résumé exécutif (style rapport) ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <FileText className="h-4 w-4 text-primary" />
                Résumé exécutif
              </h2>
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4 space-y-3 text-sm text-muted-foreground">
                  <div className="flex items-start gap-2">
                    <span className="text-primary">▸</span>
                    <p>
                      Dollar Index: {biasFr(data.dxy?.trend ?? "Neutral")} ({data.dxy?.price?.toFixed(2) ?? "—"}) ·
                      EMA50 {data.dxy?.ema50?.toFixed(2) ?? "—"} · EMA200 {data.dxy?.ema200?.toFixed(2) ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary">▸</span>
                    <p>
                      EUR/USD: {biasFr(data.eurusd.bias?.finalBias ?? "Neutral")} ({Math.round((data.eurusd.bias?.confidence ?? 0) * 100)}%) · {data.eurusd.recommendation}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary">▸</span>
                    <p>
                      GBP/USD: {biasFr(data.gbpusd.bias?.finalBias ?? "Neutral")} ({Math.round((data.gbpusd.bias?.confidence ?? 0) * 100)}%) · {data.gbpusd.recommendation}
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-primary">▸</span>
                    <p>
                      Semaine prochaine: {data.nextWeek?.summary?.futureHighImpact ?? 0} événements high impact · risque news {data.nextWeek?.summary?.newsRisk ?? "Low"}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* ── Section 0B : Analyse Dollar Index (style rapport) ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <TrendingDown className="h-4 w-4 text-primary" />
                Analyse Dollar Index
              </h2>
              <Card className="card-elevated border-border/80">
                <CardContent className="pt-4 space-y-2 text-sm text-muted-foreground">
                  <p>
                    Le DXY est actuellement {data.dxy?.trend ?? "Neutral"} à {data.dxy?.price?.toFixed(2) ?? "—"}, avec EMA50 à {data.dxy?.ema50?.toFixed(2) ?? "—"}
                    et EMA200 à {data.dxy?.ema200?.toFixed(2) ?? "—"}.
                  </p>
                  <p>
                    Implication API: EUR/USD {data.dxy?.eurusdImplication ?? "Neutral"} · GBP/USD {data.dxy?.gbpusdImplication ?? "Neutral"}.
                  </p>
                  <p>
                    Force DXY API: {data.dxy?.strength ?? "—"} · cette lecture doit être croisée avec les événements macro de la semaine.
                  </p>
                </CardContent>
              </Card>
            </section>

            {/* ── Section 1 : Contexte macro global ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Globe className="h-4 w-4 text-primary" />
                Contexte macro global
              </h2>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {/* USD */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇺🇸 USD</p>
                    <ScoreBar score={data.macro?.USD?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.USD?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.USD?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.USD?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.USD?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* EUR */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇪🇺 EUR</p>
                    <ScoreBar score={data.macro?.EUR?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.EUR?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.EUR?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.EUR?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.EUR?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* GBP */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">🇬🇧 GBP</p>
                    <ScoreBar score={data.macro?.GBP?.score ?? 0} currency="Score macro" />
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>Taux</span><span className="text-foreground">{data.macro?.GBP?.interestRate?.toFixed(2) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>CPI</span><span className="text-foreground">{data.macro?.GBP?.cpi?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>GDP</span><span className="text-foreground">{data.macro?.GBP?.gdp?.toFixed(1) ?? "—"}%</span></div>
                      <div className="flex justify-between"><span>Chômage</span><span className="text-foreground">{data.macro?.GBP?.unemployment?.toFixed(1) ?? "—"}%</span></div>
                    </div>
                  </CardContent>
                </Card>

                {/* DXY */}
                <Card className="card-elevated border-border/80">
                  <CardContent className="pt-4 space-y-3">
                    <p className="text-xs font-semibold text-foreground">📊 DXY</p>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-bold tabular-nums" style={{ color: biasColor(data.dxy?.trend ?? "Neutral") }}>
                        {data.dxy?.price?.toFixed(2) ?? "—"}
                      </span>
                      <div className="flex items-center gap-1 text-xs font-semibold" style={{ color: biasColor(data.dxy?.trend ?? "Neutral") }}>
                        {biasIcon(data.dxy?.trend ?? "Neutral", "h-4 w-4")}
                        {data.dxy?.trend ?? "—"}
                      </div>
                    </div>
                    <div className="space-y-1 text-[11px] text-muted-foreground">
                      <div className="flex justify-between"><span>EMA 50</span><span className="text-foreground">{data.dxy?.ema50?.toFixed(2) ?? "—"}</span></div>
                      <div className="flex justify-between"><span>EMA 200</span><span className="text-foreground">{data.dxy?.ema200?.toFixed(2) ?? "—"}</span></div>
                      <div className="flex justify-between"><span>vs EMA 200</span>
                        <span style={{ color: (data.dxy?.price ?? 0) > (data.dxy?.ema200 ?? 0) ? "#27e6a3" : "#ff4d6d" }}>
                          {(data.dxy?.price ?? 0) > (data.dxy?.ema200 ?? 0) ? "Au-dessus ↑" : "En dessous ↓"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* ── Section 2 : Biais par paire ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <TrendingUp className="h-4 w-4 text-primary" />
                Biais par paire
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {data.eurusd && <PairCard pair="EURUSD" data={data.eurusd} />}
                {data.gbpusd && <PairCard pair="GBPUSD" data={data.gbpusd} />}
              </div>
            </section>

            {/* ── NEW SECTIONS: Market Risk, Geopolitical, Macro, Scenarios, COT ── */}
            <MarketRiskCard marketRisk={data.marketRisk} />
            <GeopoliticalCard geo={data.geopolitical} />
            <MacroIndicatorsCard macroInd={data.macroIndicators} />
            <ScenariosCard scenarios={data.scenarios} />
            <COTCard positioning={data.positioning} />

            {/* ── Section 3 : Calendriers ── */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Calendar className="h-4 w-4 text-primary" />
                Calendrier macro
              </h2>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Cette semaine */}
                <Card className="card-elevated border-border/80">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Cette semaine</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_COLOR[data.thisWeek?.summary?.newsRisk ?? "Low"]}`}>
                        {data.thisWeek?.summary?.newsRisk ?? "Low"}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Surprises */}
                    {data.thisWeek?.surprises?.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-semibold text-muted-foreground/70 uppercase">Surprises de la semaine</p>
                        {data.thisWeek.surprises.map((s, i) => (
                          <div key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                            <CheckCircle className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                            <span>{s}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <WeekEvents
                      events={data.thisWeek?.events ?? []}
                      title={`Événements (${data.thisWeek?.summary?.highImpact ?? 0} HIGH)`}
                    />
                  </CardContent>
                </Card>

                {/* Semaine prochaine */}
                <Card className="card-elevated border-border/80">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center justify-between text-sm font-semibold text-foreground">
                      <span>Semaine prochaine</span>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RISK_COLOR[data.nextWeek?.summary?.newsRisk ?? "Low"]}`}>
                        {data.nextWeek?.summary?.newsRisk ?? "Low"}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Risk alert */}
                    {(data.nextWeek?.summary?.futureHighImpact ?? 0) >= 3 && (
                      <div className="flex items-center gap-2 rounded-lg border border-[#ff4d6d]/30 bg-[#ff4d6d]/07 px-3 py-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#ff4d6d]" />
                        <p className="text-xs text-[#ff4d6d]">
                          {data.nextWeek.summary.futureHighImpact} événements High Impact — réduire l&apos;exposition si nécessaire
                        </p>
                      </div>
                    )}
                    <WeekEvents
                      events={data.nextWeek?.events ?? []}
                      title={`Événements à venir (${data.nextWeek?.summary?.futureHighImpact ?? 0} HIGH)`}
                      showAll
                    />
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* Footer note */}
            <div className="flex items-start gap-2 rounded-lg border border-border/40 bg-secondary/15 p-3 text-xs text-muted-foreground">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Rapport basé sur FRED (macro), Yahoo Finance (DXY), Twelve Data (HTF candles).
                Les biais HTF utilisent EMA50/200 sur W1, D1, H4.
                Pondération : Macro 40% · DXY 25% · HTF 25% · News 10%.
                Ce rapport est un outil d&apos;aide à la décision, pas un signal de trading.
              </span>
            </div>

          </div>
        )}
      </main>
    </div>
  )
}
