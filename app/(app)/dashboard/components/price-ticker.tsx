"use client"

import { PriceTickerData, LivePrice } from "@/lib/dashboard-types"
import { TrendingUp, TrendingDown, Minus, Activity, DollarSign } from "lucide-react"

interface PriceTickerProps {
  prices: PriceTickerData
}

function PriceCard({ price, label, accent }: { price: LivePrice | null; label: string; accent: string }) {
  if (!price || price.price === 0) {
    return (
      <div className="flex-1 min-w-[200px] rounded-xl border border-border/30 bg-card/50 p-4">
        <div className="flex items-center gap-2 mb-2">
          <Activity className="h-4 w-4 text-muted-foreground/50 animate-pulse" />
          <span className="font-mono text-xs font-bold text-muted-foreground">{label}</span>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-black text-muted-foreground/30">--</span>
        </div>
      </div>
    )
  }

  const isUp = price.change > 0
  const isDown = price.change < 0

  const gradientClass = isUp
    ? "from-emerald-500/10 via-emerald-500/5 to-transparent border-emerald-500/30"
    : isDown
      ? "from-red-500/10 via-red-500/5 to-transparent border-red-500/30"
      : "from-slate-500/10 via-slate-500/5 to-transparent border-border/30"

  const textColor = isUp ? "text-emerald-400" : isDown ? "text-red-400" : "text-foreground"
  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus

  // Format price with proper decimals
  const decimals = label === "DXY" ? 2 : label.includes("XAU") ? 2 : 5
  const priceStr = price.price.toFixed(decimals)
  const [whole, decimal] = priceStr.split(".")

  return (
    <div className={`flex-1 min-w-[180px] rounded-xl border bg-gradient-to-br ${gradientClass} p-4 transition-all hover:scale-[1.02]`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={`h-2 w-2 rounded-full ${isUp ? "bg-emerald-400" : isDown ? "bg-red-400" : "bg-slate-400"} ${isUp || isDown ? "animate-pulse" : ""}`} />
          <span className="font-mono text-xs font-bold text-white/80 tracking-wider">{label}</span>
        </div>
        <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full ${isUp ? "bg-emerald-500/20" : isDown ? "bg-red-500/20" : "bg-slate-500/20"}`}>
          <Icon className={`h-3 w-3 ${textColor}`} />
          <span className={`font-mono text-[10px] font-bold tabular-nums ${textColor}`}>
            {price.changePct >= 0 ? "+" : ""}{price.changePct.toFixed(2)}%
          </span>
        </div>
      </div>

      {/* Big price */}
      <div className="flex items-baseline">
        <span className={`font-mono text-3xl font-black tabular-nums ${textColor}`}>
          {whole}
        </span>
        <span className={`font-mono text-xl font-bold tabular-nums ${textColor}/70`}>
          .{decimal}
        </span>
      </div>

      {/* High/Low bar */}
      <div className="mt-3 flex items-center gap-2">
        <div className="flex-1">
          <div className="flex justify-between text-[9px] font-medium text-muted-foreground/60 mb-1">
            <span>L: {price.low.toFixed(decimals)}</span>
            <span>H: {price.high.toFixed(decimals)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <div
              className={`h-full rounded-full ${isUp ? "bg-emerald-500" : isDown ? "bg-red-500" : "bg-slate-500"}`}
              style={{
                width: price.high !== price.low
                  ? `${((price.price - price.low) / (price.high - price.low)) * 100}%`
                  : "50%",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export function PriceTicker({ prices }: PriceTickerProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <PriceCard price={prices.eurusd} label="EUR/USD" accent="blue" />
      <PriceCard price={prices.gbpusd} label="GBP/USD" accent="purple" />
      <PriceCard price={prices.dxy} label="DXY INDEX" accent="cyan" />
      {prices.gold ? (
        <PriceCard price={prices.gold} label="XAU/USD" accent="yellow" />
      ) : (
        <div className="flex-1 min-w-[180px] rounded-xl border border-dashed border-border/30 bg-card/20 p-4 flex items-center justify-center">
          <span className="text-xs text-muted-foreground/40">Gold N/A</span>
        </div>
      )}
    </div>
  )
}
