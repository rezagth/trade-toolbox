// ─────────────────────────────────────────────
//  Pure computation functions — no I/O
// ─────────────────────────────────────────────

export type Bias = "Bullish" | "Bearish" | "Neutral"
export type Direction = "BUY" | "SELL" | "NEUTRAL"
export type NewsRisk = "High" | "Medium" | "Low"

export interface Candle {
  datetime: string
  open: number
  high: number
  low: number
  close: number
}

// ─── EMA ───────────────────────────────────────
export function computeEMA(closes: number[], period: number): number[] {
  if (closes.length < period) return closes.map(() => NaN)
  const k = 2 / (period + 1)
  const result: number[] = new Array(closes.length).fill(NaN)
  // Seed with SMA of first `period` values
  let sum = 0
  for (let i = 0; i < period; i++) sum += closes[i]
  result[period - 1] = sum / period
  for (let i = period; i < closes.length; i++) {
    result[i] = closes[i] * k + result[i - 1] * (1 - k)
  }
  return result
}

// ─── HTF bias from candles ─────────────────────
export function computeHTFBias(candles: Candle[]): Bias {
  if (candles.length < 200) return "Neutral"
  const closes = candles.map((c) => c.close)
  const ema50 = computeEMA(closes, 50)
  const ema200 = computeEMA(closes, 200)
  const last = closes.length - 1
  const price = closes[last]
  const e50 = ema50[last]
  const e200 = ema200[last]
  if (isNaN(e50) || isNaN(e200)) return "Neutral"
  if (price > e50 && e50 > e200) return "Bullish"
  if (price < e50 && e50 < e200) return "Bearish"
  return "Neutral"
}

// ─── Majority vote across timeframes ───────────
export function majorityBias(biases: Bias[]): Bias {
  let bull = 0, bear = 0
  for (const b of biases) {
    if (b === "Bullish") bull++
    else if (b === "Bearish") bear++
  }
  if (bull > bear) return "Bullish"
  if (bear > bull) return "Bearish"
  return "Neutral"
}

// ─── Macro scoring (per PRD) ───────────────────
export interface MacroInputs {
  interestRate: number          // current rate %
  gdpGrowthLatest: number       // latest quarterly %, positive = growing
  cpiValues: number[]           // last 3 months (oldest first)
  unempValues: number[]         // last 3 months (oldest first)
}

export function computeMacroScore(inputs: MacroInputs): number {
  let score = 0
  // Interest rate > 3% = +2
  if (inputs.interestRate > 3) score += 2
  // GDP growth > 0 = +1
  if (inputs.gdpGrowthLatest > 0) score += 1
  // CPI trend declining = +1
  if (inputs.cpiValues.length >= 2) {
    const last = inputs.cpiValues[inputs.cpiValues.length - 1]
    const first = inputs.cpiValues[0]
    if (last < first) score += 1
  }
  // Unemployment trend rising = -1
  if (inputs.unempValues.length >= 2) {
    const last = inputs.unempValues[inputs.unempValues.length - 1]
    const first = inputs.unempValues[0]
    if (last > first) score -= 1
  }
  return score
}

// ─── DXY trend from candles ────────────────────
export function computeDXYAnalysis(candles: Candle[]): {
  trend: Bias
  ema50: number
  ema200: number
  currentPrice: number
  strength: "High" | "Medium" | "Low"
  dailyChange: number
  dailyChangePct: number
} {
  const closes = candles.map((c) => c.close)
  const ema50arr = computeEMA(closes, 50)
  const ema200arr = computeEMA(closes, 200)
  const last = closes.length - 1
  const price = closes[last]
  const e50 = ema50arr[last]
  const e200 = ema200arr[last]

  // Calculate daily change (current vs previous close)
  const previousClose = last > 0 ? closes[last - 1] : price
  const dailyChange = price - previousClose
  const dailyChangePct = previousClose !== 0 ? (dailyChange / previousClose) * 100 : 0

  let trend: Bias = "Neutral"
  if (!isNaN(e50) && !isNaN(e200)) {
    if (price > e50 && e50 > e200) trend = "Bullish"
    else if (price < e50 && e50 < e200) trend = "Bearish"
  }

  // Strength = gap between price and EMA200 relative to EMA200
  const gap = Math.abs(price - e200) / e200
  const strength = gap > 0.02 ? "High" : gap > 0.005 ? "Medium" : "Low"

  return {
    trend,
    ema50: +e50.toFixed(4),
    ema200: +e200.toFixed(4),
    currentPrice: +price.toFixed(4),
    strength,
    dailyChange: +dailyChange.toFixed(4),
    dailyChangePct: +dailyChangePct.toFixed(2)
  }
}

// ─── Bias aggregation (per PRD weights) ────────
// All engine scores from the perspective of the pair (positive = bullish pair, negative = bearish pair)
export function aggregateBias(inputs: {
  macroScore: number   // -1 | 0 | 1
  dxyScore: number     // -1 | 0 | 1   (DXY bullish = pair bearish → -1)
  htfScore: number     // -1 | 0 | 1
  newsRisk: NewsRisk
}): { direction: Direction; confidence: number; rawScore: number } {
  const newsContrib = inputs.newsRisk === "Low" ? 0.1 : inputs.newsRisk === "Medium" ? 0 : -0.1
  const raw =
    inputs.macroScore * 0.4 +
    inputs.dxyScore * 0.25 +
    inputs.htfScore * 0.25 +
    newsContrib * 0.1

  let confidence = Math.round(Math.abs(raw) * 100)
  if (inputs.newsRisk === "High") confidence = Math.max(0, confidence - 15)
  confidence = Math.min(95, confidence)

  const direction: Direction =
    raw > 0.05 ? "BUY" : raw < -0.05 ? "SELL" : "NEUTRAL"

  return { direction, confidence, rawScore: +raw.toFixed(4) }
}

// ─── Convert Bias to pair-perspective score ────
export function biasToScore(bias: Bias, invertForDXY = false): number {
  const score = bias === "Bullish" ? 1 : bias === "Bearish" ? -1 : 0
  return invertForDXY ? -score : score
}
