"use client"

import { ValidatorData } from "@/lib/dashboard-types"
import { CheckCircle, AlertCircle, Plus, FileCheck, Target, ChevronRight, Zap, TrendingUp, TrendingDown } from "lucide-react"
import Link from "next/link"

interface ValidatorHubProps {
  validator: ValidatorData
}

export function ValidatorHub({ validator }: ValidatorHubProps) {
  const hasBlockers = validator.blockers.length > 0
  const passRate = validator.checklistPassRate ?? 0
  const validSetups = validator.validSetups
  const todaySetups = validator.todaySetups

  const isHighPerformance = passRate >= 80
  const hasActivity = todaySetups > 0
  const glowClass = hasBlockers
    ? "shadow-[0_0_40px_rgba(255,77,109,0.25)]"
    : isHighPerformance
      ? "shadow-[0_0_30px_rgba(39,230,163,0.2)]"
      : ""
  const gradientClass = hasBlockers
    ? "from-red-500/15 via-red-500/5 to-transparent"
    : isHighPerformance
      ? "from-emerald-500/10 via-transparent to-transparent"
      : "from-blue-500/5 via-transparent to-transparent"
  const borderClass = hasBlockers
    ? "border-red-500/50"
    : isHighPerformance
      ? "border-emerald-500/40"
      : "border-blue-500/30"

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${borderClass} ${glowClass} bg-gradient-to-br ${gradientClass} backdrop-blur-sm`}>
      {/* Background pulse for issues */}
      {hasBlockers && (
        <div className="absolute inset-0 bg-red-500/5 animate-pulse" />
      )}

      <div className="relative p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className={`flex items-center justify-center h-10 w-10 rounded-full ${hasBlockers ? "bg-red-500/20 border-2 border-red-500/50" : isHighPerformance ? "bg-emerald-500/20 border-2 border-emerald-500/30" : "bg-blue-500/20 border-2 border-blue-500/30"}`}>
              <FileCheck className={`h-5 w-5 ${hasBlockers ? "text-red-400" : isHighPerformance ? "text-emerald-400" : "text-blue-400"}`} />
            </div>
            <div>
              <h3 className="font-mono text-lg font-black text-white">VALIDATOR</h3>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground/60">Validation des setups</p>
            </div>
          </div>
          <Link
            href="/validator?new=true"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/20 border border-primary/40 hover:bg-primary/30 transition-all"
          >
            <Plus className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-bold text-primary">NEW</span>
          </Link>
        </div>

        {/* Giant stats display */}
        <div className="mb-4 p-4 rounded-xl bg-black/20 border border-white/10">
          <div className="flex items-center justify-between">
            <div className="text-center">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Setups Aujourd'hui</p>
              <span className="font-mono text-4xl font-black text-white tabular-nums">{todaySetups}</span>
            </div>

            <div className="text-center">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Valides</p>
              <span className="font-mono text-4xl font-black text-emerald-400 tabular-nums">{validSetups}</span>
            </div>

            <div className="text-center">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-1">Pass Rate</p>
              <span
                className="font-mono text-2xl font-black tabular-nums"
                style={{ color: passRate >= 80 ? "#27e6a3" : passRate >= 50 ? "#f59e0b" : "#ff4d6d" }}
              >
                {passRate > 0 ? Math.round(passRate) : "—"}%
              </span>
            </div>
          </div>
        </div>

        {/* Pass rate gauge */}
        {passRate > 0 && (
          <div className="mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Target className="h-4 w-4 text-cyan-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">Taux de Validation</span>
            </div>
            <div className="h-3 w-full bg-white/5 rounded-full overflow-hidden border border-white/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${passRate}%`,
                  background: passRate >= 80
                    ? "linear-gradient(90deg, #27e6a3 0%, #10b981 100%)"
                    : passRate >= 50
                      ? "linear-gradient(90deg, #f59e0b 0%, #d97706 100%)"
                      : "linear-gradient(90deg, #ff4d6d 0%, #ef4444 100%)"
                }}
              />
            </div>
          </div>
        )}

        {/* Latest setups */}
        {validator.latestSetups.length > 0 && (
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="h-4 w-4 text-amber-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60">
                Setups Récents
              </span>
            </div>
            <div className="space-y-2">
              {validator.latestSetups.slice(0, 3).map((setup) => {
                const isValid = setup.status === "valid"
                const isInvalid = setup.status === "invalid"
                const isLong = setup.direction === "long"

                return (
                  <div
                    key={setup.id}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                      isValid
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : isInvalid
                          ? "border-red-500/30 bg-red-500/10"
                          : "border-white/10 bg-white/5"
                    }`}
                  >
                    {/* Direction indicator */}
                    <div className={`flex items-center justify-center h-8 w-8 rounded-lg ${isLong ? "bg-emerald-500/20" : "bg-red-500/20"}`}>
                      {isLong ? (
                        <TrendingUp className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-red-400" />
                      )}
                    </div>

                    {/* Setup info */}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-white">{setup.pair}</span>
                        <span
                          className="px-2 py-0.5 rounded-full text-xs font-black"
                          style={{
                            backgroundColor: isValid ? "#27e6a330" : isInvalid ? "#ff4d6d30" : "#9ca3af30",
                            color: isValid ? "#27e6a3" : isInvalid ? "#ff4d6d" : "#9ca3af"
                          }}
                        >
                          {setup.score}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className={`text-xs font-bold ${isLong ? "text-emerald-400" : "text-red-400"}`}>
                          {setup.direction.toUpperCase()}
                        </span>
                        {isValid && <CheckCircle className="h-3.5 w-3.5 text-emerald-400" />}
                        {isInvalid && <AlertCircle className="h-3.5 w-3.5 text-red-400" />}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Blockers warning */}
        {hasBlockers && (
          <div className="mb-4 p-4 rounded-xl bg-red-500/10 border-2 border-red-500/50 animate-pulse">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-6 w-6 text-red-400 shrink-0" />
              <div className="flex-1">
                <p className="text-lg font-black text-red-400">BLOCKERS DÉTECTÉS</p>
                <p className="text-sm text-red-300/80 mt-1">{validator.blockers.length} problèmes à résoudre</p>
                <ul className="mt-2 space-y-1">
                  {validator.blockers.slice(0, 2).map((blocker, i) => (
                    <li key={i} className="text-xs text-red-300/70 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                      {blocker}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Empty state */}
        {todaySetups === 0 && validator.latestSetups.length === 0 && (
          <div className="mb-4 py-6 text-center rounded-xl bg-white/5 border border-white/10">
            <Target className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground/50">Aucun setup aujourd'hui</p>
            <p className="text-xs text-muted-foreground/30 mt-1">Créez votre premier setup</p>
          </div>
        )}

        {/* CTA */}
        <Link
          href="/validator"
          className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl border border-primary/40 bg-primary/10 hover:bg-primary/20 transition-all"
        >
          <FileCheck className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-primary">Ouvrir Validator</span>
          <ChevronRight className="h-4 w-4 text-primary" />
        </Link>
      </div>
    </div>
  )
}
