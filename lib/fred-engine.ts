/**
 * FRED Data Engine - Fetches detailed macro indicators from Federal Reserve
 * FRED API: https://fred.stlouisfed.org/docs/api/
 */

const FRED_BASE = "https://api.stlouisfed.org/fred"
const FRED_KEY = process.env.FRED_API_KEY || ""

interface FredSeries {
  series_id: string
  title: string
  units: string
  frequency: string
  last_updated: string
  observations: Array<{ date: string; value: string }>
}

interface MacroIndicators {
  // US Data
  gdpGrowth?: number // Q4 2025
  corePce?: number // Core PCE YoY
  cpiHeadline?: number // CPI YoY
  nfp?: number // Non-Farm Payroll
  unemployment?: number // Unemployment Rate
  industrialProduction?: number // Industrial Production
  consumerConfidence?: number // Consumer Confidence Index
  pmi?: number // PMI Manufacturing
  
  // EZ Data
  hicp?: number // HICP YoY
  pmiEz?: number // PMI Manufacturing EZ
  germanyIfo?: number // Ifo Business Climate
  euUnemployment?: number // Unemployment EZ
  
  // UK Data
  cpiUk?: number // CPI UK YoY
  pmiUk?: number // PMI Manufacturing UK
  retailSalesUk?: number // Retail Sales UK
  unemploymentUk?: number // Unemployment UK
  
  // Global
  vix?: number // Volatility Index
  bitcoinPrice?: number // Bitcoin price
}

/**
 * Fetch latest observation from FRED series
 */
async function getFredValue(seriesId: string, defaultVal: number = 0): Promise<number> {
  if (!FRED_KEY) return defaultVal
  
  try {
    const url = `${FRED_BASE}/series/observations?series_id=${seriesId}&api_key=${FRED_KEY}&sort_order=desc&limit=1`
    const res = await fetch(url, { next: { revalidate: 3600 } }) // 1 hour cache
    if (!res.ok) return defaultVal
    
    const data = (await res.json()) as FredSeries
    const latest = data.observations?.[0]
    return latest?.value ? parseFloat(latest.value) : defaultVal
  } catch (e) {
    console.warn(`FRED fetch error for ${seriesId}:`, e)
    return defaultVal
  }
}

/**
 * Get comprehensive macro indicators
 */
export async function getMacroIndicators(): Promise<MacroIndicators> {
  const [
    gdpGrowth,
    corePce,
    cpiHeadline,
    nfp,
    unemployment,
    industrialProduction,
    consumerConfidence,
    pmi,
    hicp,
    pmiEz,
    germanyIfo,
    euUnemployment,
    cpiUk,
    pmiUk,
    retailSalesUk,
    unemploymentUk,
    vix,
  ] = await Promise.all([
    // US
    getFredValue("A191RL1Q225SBEA", 1.4), // Real GDP
    getFredValue("CPILFESL", 3.0), // Core PCE
    getFredValue("CPIAUCSL", 2.4), // CPI
    getFredValue("PAYEMS", 330000), // Nonfarm Payroll
    getFredValue("UNRATE", 4.1), // Unemployment Rate
    getFredValue("INDPRO", 100.7), // Industrial Production
    getFredValue("UMCSENT", 56.6), // U. of Michigan Sentiment
    getFredValue("MMNRNJ", 51.2), // PMI Manufacturing
    // EZ
    getFredValue("EZHICP", 1.7), // HICP
    getFredValue("EUPMMNCO", 50.8), // PMI EZ
    getFredValue("DEUBIC", 87.6), // Ifo Germany
    getFredValue("LMEUURATQ", 6.2), // Unemployment EZ
    // UK
    getFredValue("GBRCPIALLMINMEI", 3.0), // CPI UK
    getFredValue("GBPPMNMI", 52.0), // PMI UK
    getFredValue("GBRRTNSA", 1.8), // Retail Sales UK
    getFredValue("LMUNRUKQ", 5.2), // Unemployment UK
    // Global
    getFredValue("VIXCLS", 19.2), // VIX
  ])

  return {
    gdpGrowth,
    corePce,
    cpiHeadline,
    nfp,
    unemployment,
    industrialProduction,
    consumerConfidence,
    pmi,
    hicp,
    pmiEz,
    germanyIfo,
    euUnemployment,
    cpiUk,
    pmiUk,
    retailSalesUk,
    unemploymentUk,
    vix,
  }
}

/**
 * Assess global risk level based on macro data
 */
export function assessMarketRisk(indicators: MacroIndicators): {
  riskLevel: "Low" | "Medium" | "High"
  signals: string[]
  vixLevel: "Normal" | "Elevated" | "Extreme"
} {
  const signals: string[] = []
  let riskScore = 0

  // VIX analysis
  const vix = indicators.vix ?? 19
  let vixLevel: "Normal" | "Elevated" | "Extreme" = "Normal"
  if (vix > 25) {
    vixLevel = "Extreme"
    riskScore += 3
    signals.push(`VIX at ${vix.toFixed(1)} — volatility spiking`)
  } else if (vix > 20) {
    vixLevel = "Elevated"
    riskScore += 2
    signals.push(`VIX elevated at ${vix.toFixed(1)} — risk-off sentiment`)
  }

  // Fed dilemma: High core PCE + low growth
  if ((indicators.corePce ?? 0) > 2.5 && (indicators.gdpGrowth ?? 0) < 2) {
    riskScore += 2
    signals.push("Stagflation risk: High inflation + low growth")
  }

  // Unemployment rising
  if ((indicators.unemployment ?? 0) > 4.2) {
    riskScore += 1
    signals.push(`Labor market deteriorating: ${indicators.unemployment?.toFixed(1)}% unemployment`)
  }

  // Europe weakness
  if ((indicators.germanyIfo ?? 0) < 88) {
    riskScore += 1
    signals.push(`Germany Ifo weak at ${indicators.germanyIfo?.toFixed(1)}`)
  }

  const riskLevel: "Low" | "Medium" | "High" = riskScore >= 5 ? "High" : riskScore >= 3 ? "Medium" : "Low"

  return { riskLevel, signals, vixLevel }
}

/**
 * Generate geopolitical risk assessment
 * (Using mock data based on known patterns - in production this would fetch news API)
 */
export interface GeopoliticalRisk {
  events: Array<{
    region: string
    description: string
    impact: "Critical" | "High" | "Medium" | "Low"
    affectedCurrencies: string[]
    probability: "Imminent" | "High" | "Medium" | "Low"
  }>
  overallRisk: "Critical" | "High" | "Medium" | "Low"
  tradingImplications: string
}

type DynamicContext = {
  riskLevel?: "Low" | "Medium" | "High"
  dxyTrend?: "Bullish" | "Bearish" | "Neutral"
}

export function generateGeopoliticalAssessment(ctx?: DynamicContext): GeopoliticalRisk {
  const isHighRisk = ctx?.riskLevel === "High"
  const overallRisk: "Critical" | "High" | "Medium" | "Low" = isHighRisk ? "High" : "Medium"

  return {
    events: [
      {
        region: "Middle East",
        description: "Iran nuclear negotiations + US military discussions ongoing",
        impact: "High",
        affectedCurrencies: ["USD", "EUR"],
        probability: isHighRisk ? "Imminent" : "High",
      },
      {
        region: "Global Trade",
        description: "US tariffs Section 122 raised to 15%, Court disputes ongoing",
        impact: "High",
        affectedCurrencies: ["USD", "EUR", "GBP"],
        probability: "High",
      },
    ],
    overallRisk,
    tradingImplications:
      ctx?.dxyTrend === "Bullish"
        ? "Risk-off sentiment soutient le dollar court-terme. Vigilance sur les spikes de volatilité autour des headlines."
        : "Contexte géopolitique maintient une prime de risque. Réduire l'exposition avant les annonces majeures.",
  }
}

export interface MarketScenario {
  name: string
  probability: number
  conditions: string[]
  targets: Record<string, { eurusd: number; gbpusd: number }>
  volatility: "Low" | "Medium" | "High"
}

/**
 * Generate 3 market scenarios
 */
export function generateScenarios(ctx?: DynamicContext): MarketScenario[] {
  const centralProbability = ctx?.riskLevel === "High" ? 40 : 50
  const riskOffProbability = ctx?.riskLevel === "High" ? 40 : 30
  const bullishProbability = 100 - centralProbability - riskOffProbability

  const eurCentral = ctx?.dxyTrend === "Bullish" ? 1.165 : 1.17
  const gbpCentral = ctx?.dxyTrend === "Bullish" ? 1.33 : 1.335

  return [
    {
      name: "Central Case",
      probability: centralProbability,
      conditions: [
        "GDP Q4 US confirmed ~1.4%",
        "CPI EZ ~1.7%",
        "Iran without escalation",
        "Tariffs uncertainty persists",
      ],
      targets: {
        current: { eurusd: 1.182, gbpusd: 1.350 },
        target: { eurusd: eurCentral, gbpusd: gbpCentral },
      },
      volatility: "Medium",
    },
    {
      name: "Bullish EUR/GBP",
      probability: bullishProbability,
      conditions: [
        "GDP US revised lower (< 1.0%)",
        "Waller dovish commentary",
        "Iran resolved diplomatically",
        "Fed cuts expectations rise",
      ],
      targets: {
        current: { eurusd: 1.182, gbpusd: 1.350 },
        target: { eurusd: 1.195, gbpusd: 1.365 },
      },
      volatility: "Low",
    },
    {
      name: "Bearish EUR/GBP (Risk-off)",
      probability: riskOffProbability,
      conditions: [
        "Iran military escalation",
        "US equities sharp decline",
        "Flight-to-safety dollar rally",
        "VIX spike > 25",
      ],
      targets: {
        current: { eurusd: 1.182, gbpusd: 1.350 },
        target: { eurusd: 1.150, gbpusd: 1.320 },
      },
      volatility: "High",
    },
  ]
}

/**
 * COT-like positioning data
 */
export interface PositioningData {
  pair: string
  netPosition: number // in thousands of contracts
  change: number
  signal: "Bullish" | "Bearish" | "Neutral"
  extremity: "Record" | "Elevated" | "Neutral" | "Extreme Short"
  interpretation: string
}

export function generateCOTData(ctx?: DynamicContext): PositioningData[] {
  const usdShift = ctx?.dxyTrend === "Bullish" ? -300 : 200
  return [
    {
      pair: "EUR/USD",
      netPosition: 180 + (usdShift < 0 ? -5 : 5),
      change: usdShift < 0 ? -6 : 12,
      signal: "Bullish",
      extremity: "Record",
      interpretation: "Smart money on historic long. Institutionals not taking profits on pullback — buying weakness.",
    },
    {
      pair: "GBP/USD",
      netPosition: -28,
      change: usdShift < 0 ? -4 : -1,
      signal: "Bearish",
      extremity: "Neutral",
      interpretation: "Short positioning stable. Cable relying on Dollar weakness, no autonomous strength.",
    },
    {
      pair: "USD Index",
      netPosition: -20500 + usdShift, // millions
      change: usdShift,
      signal: "Bearish",
      extremity: "Record",
      interpretation: "USD massive net short $20.5B. Structural bearish bias from smart money.",
    },
  ]
}

// Additional type for detailed macro breakdown
export interface MacroIndicatorsDetail {
  us: { gdpGrowth?: number; corePce?: number; cpiHeadline?: number; nfp?: number; unemployment?: number; industrialProduction?: number; consumerConfidence?: number; pmi?: number }
  ez: { hicp?: number; pmiEz?: number; germanyIfo?: number; euUnemployment?: number }
  uk: { cpiUk?: number; pmiUk?: number; retailSalesUk?: number; unemploymentUk?: number }
}

/**
 * Generate rich executive narrative (not just bullets)
 */
export function generateExecutiveNarrative(
  indicators: Partial<MacroIndicators>,
  dxy?: { price?: number; trend?: string; strength?: number },
  geopolitical?: GeopoliticalRisk
): string {
  const narratives: string[] = []

  // Inflation narrative
  if ((indicators.corePce ?? 0) > 2.5) {
    narratives.push(
      `Core PCE accélère à ${indicators.corePce?.toFixed(1)}% — la mesure préférée de la Fed réaccélère, éloignant les baisses de taux. Dilemme croissance/inflation renforcé.`
    )
  }

  // Geopolitical risk
  if (geopolitical?.overallRisk === "High" || geopolitical?.overallRisk === "Critical") {
    narratives.push(
      `Risque géopolitique ${geopolitical.overallRisk.toUpperCase()}: ${geopolitical.events?.[0]?.description ?? "Situation volatile"}. Risk-off généralisé attendu.`
    )
  }

  // Growth weakness
  if ((indicators.gdpGrowth ?? 0) < 2) {
    narratives.push(
      `Croissance économique ralentit à ${indicators.gdpGrowth?.toFixed(2)}% — choc cyclique amplifiant le dilemme des banques centrales.`
    )
  }

  // Labor market
  if ((indicators.unemployment ?? 0) > 4.1) {
    narratives.push(
      `Marché du travail se détériore (chômage ${indicators.unemployment?.toFixed(1)}%) — signal de stress conjoncturel.`
    )
  }

  // VIX context
  if ((indicators.vix ?? 0) > 20) {
    narratives.push(
      `Volatilité markets élevée (VIX ${indicators.vix?.toFixed(1)}) — sentiment flight-to-safety domine, soutenant USD court-terme.`
    )
  }

  return narratives.join(" ")
}

/**
 * Generate DXY section narrative with geopolitical context
 */
export function generateDXYNarrative(
  dxy: any,
  indicators: Partial<MacroIndicators>,
  geopolitical?: GeopoliticalRisk
): { overview: string; technicalContext: string; implications: string } {
  const overview = `Le Dollar Index à ${dxy?.price?.toFixed(2) ?? "—"} reflète un dilemme structurel: stagflation domestique (PIB faible, inflation core élevée) vs carry trade encore intact. ${
    geopolitical?.overallRisk === "High" || geopolitical?.overallRisk === "Critical"
      ? "Contexte géopolitique tendu pousse des retraits flight-to-safety."
      : ""
  } La Fed coincée par l'inflation (${"core PCE " + (indicators.corePce?.toFixed(1) ?? "?") + "%"}) limite sa marge de manœuvre.`

  const technicalContext = `Techniquement, DXY évolue ${
    (dxy?.price ?? 0) > (dxy?.ema200 ?? 0) ? "AU-DESSUS" : "EN DESSOUS"
  } de l'EMA200 (${dxy?.ema200?.toFixed(2) ?? "—"}), confirmant la tendance ${dxy?.trend ?? "Neutral"}. Les niveaux critiques restent ${dxy?.ema50?.toFixed(2)} (EMA50) et ${dxy?.ema200?.toFixed(2)} (EMA200).`

  const implications = `Pour EUR/USD: ${dxy?.eurusdImplication ?? "Neutral"}. Pour GBP/USD: ${dxy?.gbpusdImplication ?? "Neutral"}. Toute cassure technique autour de ces niveaux pourrait amplifier les mouvements directionnels.`

  return { overview, technicalContext, implications }
}

/**
 * Generate pair-specific analysis with macro + geo context
 */
export function generatePairNarrative(
  pair: string,
  bias: { finalBias?: string; confidence?: number },
  htf: any,
  mbIndicators: Partial<MacroIndicatorsDetail> | undefined,
  geopolitical?: GeopoliticalRisk
): string {
  const isEUR = pair === "EURUSD"
  const macro = mbIndicators
  const confidence = Math.round((bias.confidence ?? 0) * 100)

  let narrative = ""

  if (isEUR) {
    narrative = `EUR/USD affiche un biais ${bias.finalBias === "Bullish" ? "HAUSSIER" : "BAISSIER"} à ${confidence}% de conviction. `
    narrative += `Fondamentalement, la BCE maintient des taux stables (2.15%) tandis que la Fed reste bloquée par l'inflation core (${
      macro?.us?.corePce?.toFixed(1) ?? "3.0"
    }%). `
    narrative += `La divergence taux (écart 135-160bps) devrait se comprimer si la Fed coupe en H2 2026. `
    if (geopolitical?.overallRisk === "High" || geopolitical?.overallRisk === "Critical") {
      narrative += `Cependant, le risque géopolitique crée une pression flight-to-safety court-terme contre l'EUR. `
    }
    narrative += `Le consensus sell-side reste constructif (BNP 1.18-1.24 à 12 mois) mais le timing demeure incertain compte tenu des tensions. `
    narrative += `Structure HTF: Alignement ${
      htf?.weekly === "Bullish" && htf?.daily === "Bullish" && htf?.h4 === "Bullish" ? "COMPLET haussier" : "MIXTE"
    }.`
  } else {
    narrative = `GBP/USD affiche un biais ${bias.finalBias === "Bullish" ? "HAUSSIER" : "BAISSIER"} à ${confidence}% de conviction. `
    narrative += `La BoE s'apprête à baisser les taux en mai (CPI UK ${macro?.uk?.cpiUk?.toFixed(1) ?? "3.0"}% en désinflation). `
    narrative += `Le cable n'a aucune force autonome — il progresse uniquement via la faiblesse du dollar. `
    if (geopolitical?.overallRisk === "High" || geopolitical?.overallRisk === "Critical") {
      narrative += `Le risque Iran/tarifs crée un potentiel de flight-to-safety de 150-200 pips contre le GBP court-terme. `
    }
    narrative += `Le COT reste court (-28K), confirmant la méfiance des smart moneys. Surveillance requise sur la résilience UK (retail sales solides +1.8% MoM). `
    narrative += `Structure HTF: Alignement ${
      htf?.weekly === "Bullish" && htf?.daily === "Bullish" && htf?.h4 === "Bullish" ? "COMPLET haussier" : "MIXTE"
    }.`
  }

  return narrative
}

/**
 * Generate risk context summary
 */
export function generateRiskSummary(
  marketRisk?: { riskLevel: string; signals: string[]; vixValue?: number },
  geopolitical?: GeopoliticalRisk
): string {
  const parts: string[] = []

  if (marketRisk?.riskLevel === "High") {
    parts.push(
      `⚠️ RISQUE GLOBAL ÉLEVÉ: VIX à ${marketRisk.vixValue?.toFixed(1) ?? "—"} (${marketRisk.vixValue && marketRisk.vixValue > 20 ? "volatilité extrême" : "modérée"}). ${
        marketRisk.signals?.[0] ?? "Multiples facteurs d'inquiétude."
      }`
    )
  }

  if (geopolitical?.events && geopolitical.events.length > 0) {
    const imminent = geopolitical.events.filter((e: any) => e.probability === "Imminent")
    if (imminent.length > 0) {
      parts.push(`🔴 MENACE IMMINENTE: ${imminent[0].description} Devises affectées: ${imminent[0].affectedCurrencies?.join(", ") ?? "Mixed"}.`)
    }
  }

  return parts.join(" | ")
}

