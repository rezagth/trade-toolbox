"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { GitFork, Loader2, WifiOff } from "lucide-react"

type CorrelationData = {
  pairs: string[]
  matrix: Record<string, Record<string, number | null>>
  dataPoints: Record<string, number>
  lastUpdated: string
}

function correlationColor(r: number | null): { bg: string; text: string } {
  if (r === null) return { bg: "transparent", text: "#6b7280" }
  if (r === 1) return { bg: "#1f2430", text: "#6b7280" }
  if (r >= 0.7) return { bg: "rgba(39,230,163,0.25)", text: "#27e6a3" }
  if (r >= 0.4) return { bg: "rgba(39,230,163,0.10)", text: "#86efac" }
  if (r <= -0.7) return { bg: "rgba(255,77,109,0.25)", text: "#ff4d6d" }
  if (r <= -0.4) return { bg: "rgba(255,77,109,0.10)", text: "#fca5a5" }
  return { bg: "rgba(156,163,175,0.08)", text: "#9ca3af" }
}

function strengthLabel(r: number | null): string {
  if (r === null || r === 1) return ""
  const abs = Math.abs(r)
  if (abs >= 0.7) return "Fort"
  if (abs >= 0.4) return "Modéré"
  return "Faible"
}

const PAIR_SHORT: Record<string, string> = {
  EURUSD: "EUR",
  GBPUSD: "GBP",
  USDJPY: "JPY",
  XAUUSD: "Gold",
  DXY: "DXY",
}

const PERIODS = ["7", "14", "30", "90"] as const
type Period = (typeof PERIODS)[number]

export default function CorrelationPage() {
  const [mounted, setMounted] = useState(false)
  const [period, setPeriod] = useState<Period>("30")
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<CorrelationData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!mounted) return
    setLoading(true)
    setData(null)
    setError(null)
    fetch(`/api/correlation?period=${period}`)
      .then(async (res) => {
        if (res.status === 401) { window.location.href = "/login"; return }
        const json = await res.json()
        if (json.error) { setError(json.error); return }
        setData(json)
      })
      .catch(() => setError("Erreur réseau"))
      .finally(() => setLoading(false))
  }, [mounted, period])

  const lastUpdated = data
    ? new Date(data.lastUpdated).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
    : null

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Corrélation"
        subtitle={`Matrice ${period}j — EUR GBP JPY Gold DXY`}
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">

        {/* Period selector — always visible once mounted */}
        {mounted && (
          <div className="mx-auto max-w-2xl mb-5">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-muted/30 border border-border/50 w-fit">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                    period === p
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p}j
                </button>
              ))}
            </div>
          </div>
        )}

        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2">
            <WifiOff className="h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        ) : data ? (
          <div className="mx-auto max-w-2xl space-y-5">

            {/* Status */}
            <p className="text-xs text-muted-foreground">
              {period} derniers jours · mis à jour à {lastUpdated} · cache 60 min
            </p>

            {/* Matrix */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <GitFork className="h-4 w-4 text-primary" />
                  Matrice de corrélation
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-center text-xs">
                    <thead>
                      <tr>
                        <th className="w-14 pb-2 text-left text-muted-foreground font-normal" />
                        {data.pairs.map((p) => (
                          <th key={p} className="pb-2 font-semibold text-muted-foreground px-1">
                            {PAIR_SHORT[p] ?? p}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.pairs.map((rowPair) => (
                        <tr key={rowPair}>
                          <td className="py-1 pr-2 text-left font-semibold text-muted-foreground">
                            {PAIR_SHORT[rowPair] ?? rowPair}
                          </td>
                          {data.pairs.map((colPair) => {
                            const r = data.matrix[rowPair]?.[colPair] ?? null
                            const { bg, text } = correlationColor(r)
                            const isDiag = rowPair === colPair
                            return (
                              <td
                                key={colPair}
                                className="px-1 py-1"
                              >
                                <div
                                  className="mx-auto flex flex-col items-center justify-center rounded-md"
                                  style={{
                                    backgroundColor: bg,
                                    width: 56,
                                    height: 44,
                                    color: text,
                                  }}
                                >
                                  <span className="font-mono font-bold text-sm tabular-nums">
                                    {isDiag ? "—" : r === null ? "—" : r.toFixed(2)}
                                  </span>
                                  {!isDiag && r !== null && (
                                    <span className="text-[9px] opacity-70 leading-none mt-0.5">
                                      {strengthLabel(r)}
                                    </span>
                                  )}
                                </div>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            {/* Legend */}
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-foreground">Interprétation</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 h-3 w-3 shrink-0 rounded" style={{ backgroundColor: "rgba(39,230,163,0.35)" }} />
                    <span className="text-muted-foreground">
                      <span className="font-semibold text-[#27e6a3]">Fort positif (&gt; 0.70)</span> — Les paires bougent ensemble.
                      Évite une double exposition dans la même direction.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 h-3 w-3 shrink-0 rounded" style={{ backgroundColor: "rgba(255,77,109,0.35)" }} />
                    <span className="text-muted-foreground">
                      <span className="font-semibold text-[#ff4d6d]">Fort négatif (&lt; −0.70)</span> — Les paires bougent en sens inverse.
                      Possible hedge ou opportunité de divergence.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 h-3 w-3 shrink-0 rounded" style={{ backgroundColor: "rgba(39,230,163,0.12)" }} />
                    <span className="text-muted-foreground">
                      <span className="font-semibold">Modéré (0.40–0.70)</span> — Corrélation partielle,
                      prudence sur multi-position.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="mt-0.5 h-3 w-3 shrink-0 rounded" style={{ backgroundColor: "rgba(156,163,175,0.12)" }} />
                    <span className="text-muted-foreground">
                      <span className="font-semibold">Faible (−0.40 à 0.40)</span> — Mouvements indépendants.
                      Pas d&#39;impact significatif entre les deux.
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground/60">
                  Calcul basé sur les closes journaliers des {period} derniers jours (coefficient de Pearson).
                  Une corrélation élevée entre EUR/USD et GBP/USD est attendue (tous deux vs USD).
                </p>
              </CardContent>
            </Card>

          </div>
        ) : null}
      </main>
      </div>
  )
}
