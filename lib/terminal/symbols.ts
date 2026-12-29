/**
 * Symboles du terminal : une écriture unique côté utilisateur (AAPL, EURUSD, XAUUSD, SPX, NAS100, US10Y…),
 * traduite pour chaque fournisseur de données. Fichier partagé client et serveur, sans dépendance.
 */

export type AssetClass = "action" | "forex" | "indice" | "matiere" | "crypto" | "taux" | "etf"

export type SymbolInfo = {
  symbol: string
  name: string
  cls: AssetClass
  yahoo: string
  twelve?: string
  /** prix de départ réaliste pour le mode démonstration */
  base: number
  decimals: number
}

const FX = ["EUR", "USD", "GBP", "JPY", "CHF", "AUD", "NZD", "CAD", "SEK", "NOK"]

const KNOWN: Record<string, Omit<SymbolInfo, "symbol">> = {
  SPX: { name: "S&P 500", cls: "indice", yahoo: "^GSPC", twelve: "SPX", base: 6100, decimals: 2 },
  // Contrats à terme (cotés presque 24 h sur 24 comme les CFD des courtiers), et non l'indice au comptant figé hors séance
  NAS100: { name: "Nasdaq 100 (à terme)", cls: "indice", yahoo: "NQ=F", twelve: "NDX", base: 21500, decimals: 2 },
  US30: { name: "Dow Jones (à terme)", cls: "indice", yahoo: "YM=F", twelve: "DJI", base: 44000, decimals: 2 },
  US500: { name: "S&P 500 (à terme)", cls: "indice", yahoo: "ES=F", twelve: "SPX", base: 6100, decimals: 2 },
  RUT: { name: "Russell 2000", cls: "indice", yahoo: "^RUT", twelve: "RUT", base: 2300, decimals: 2 },
  GER40: { name: "DAX", cls: "indice", yahoo: "^GDAXI", base: 20000, decimals: 2 },
  FRA40: { name: "CAC 40", cls: "indice", yahoo: "^FCHI", base: 7500, decimals: 2 },
  UK100: { name: "FTSE 100", cls: "indice", yahoo: "^FTSE", base: 8300, decimals: 2 },
  JP225: { name: "Nikkei 225", cls: "indice", yahoo: "^N225", base: 39000, decimals: 2 },
  VIX: { name: "Volatilité S&P 500 (VIX)", cls: "indice", yahoo: "^VIX", twelve: "VIX", base: 16, decimals: 2 },
  DXY: { name: "Indice dollar (DXY)", cls: "indice", yahoo: "DX-Y.NYB", twelve: "DXY", base: 104, decimals: 3 },
  US10Y: { name: "Taux US 10 ans", cls: "taux", yahoo: "^TNX", base: 4.3, decimals: 3 },
  US5Y: { name: "Taux US 5 ans", cls: "taux", yahoo: "^FVX", base: 4.1, decimals: 3 },
  US30Y: { name: "Taux US 30 ans", cls: "taux", yahoo: "^TYX", base: 4.6, decimals: 3 },
  US3M: { name: "Taux US 3 mois", cls: "taux", yahoo: "^IRX", base: 4.4, decimals: 3 },
  STOXX50: { name: "Euro Stoxx 50", cls: "indice", yahoo: "^STOXX50E", base: 5000, decimals: 2 },
  CH20: { name: "SMI (Suisse)", cls: "indice", yahoo: "^SSMI", base: 12000, decimals: 2 },
  HK50: { name: "Hang Seng", cls: "indice", yahoo: "^HSI", base: 20000, decimals: 2 },
  AUS200: { name: "ASX 200", cls: "indice", yahoo: "^AXJO", base: 8200, decimals: 2 },
  US2Y: { name: "Taux US 2 ans (contrat sur rendement)", cls: "taux", yahoo: "2YY=F", base: 4.2, decimals: 3 },
  ZT: { name: "T-Note 2 ans (à terme)", cls: "taux", yahoo: "ZT=F", base: 103, decimals: 4 },
  ZF: { name: "T-Note 5 ans (à terme)", cls: "taux", yahoo: "ZF=F", base: 107, decimals: 4 },
  ZN: { name: "T-Note 10 ans (à terme)", cls: "taux", yahoo: "ZN=F", base: 110, decimals: 4 },
  ZB: { name: "T-Bond 30 ans (à terme)", cls: "taux", yahoo: "ZB=F", base: 117, decimals: 4 },
  XAUUSD: { name: "Or", cls: "matiere", yahoo: "GC=F", twelve: "XAU/USD", base: 2650, decimals: 2 },
  XAGUSD: { name: "Argent", cls: "matiere", yahoo: "SI=F", twelve: "XAG/USD", base: 31, decimals: 3 },
  USOIL: { name: "Pétrole WTI", cls: "matiere", yahoo: "CL=F", twelve: "WTI/USD", base: 70, decimals: 2 },
  UKOIL: { name: "Pétrole Brent", cls: "matiere", yahoo: "BZ=F", base: 74, decimals: 2 },
  NATGAS: { name: "Gaz naturel", cls: "matiere", yahoo: "NG=F", base: 3.2, decimals: 3 },
  COPPER: { name: "Cuivre", cls: "matiere", yahoo: "HG=F", base: 4.2, decimals: 4 },
  PLATINUM: { name: "Platine", cls: "matiere", yahoo: "PL=F", base: 950, decimals: 2 },
  PALLADIUM: { name: "Palladium", cls: "matiere", yahoo: "PA=F", base: 1000, decimals: 2 },
  WHEAT: { name: "Blé (Chicago)", cls: "matiere", yahoo: "ZW=F", base: 550, decimals: 2 },
  CORN: { name: "Maïs", cls: "matiere", yahoo: "ZC=F", base: 430, decimals: 2 },
  SOYBEAN: { name: "Soja", cls: "matiere", yahoo: "ZS=F", base: 1000, decimals: 2 },
  COFFEE: { name: "Café arabica", cls: "matiere", yahoo: "KC=F", base: 300, decimals: 2 },
  SUGAR: { name: "Sucre n° 11", cls: "matiere", yahoo: "SB=F", base: 20, decimals: 2 },
  COCOA: { name: "Cacao", cls: "matiere", yahoo: "CC=F", base: 8000, decimals: 0 },
  // Contrats à terme du CME, pour leur volume réel (app Order flow)
  GC: { name: "Or à terme (CME)", cls: "matiere", yahoo: "GC=F", base: 2650, decimals: 2 },
  SI: { name: "Argent à terme (CME)", cls: "matiere", yahoo: "SI=F", base: 31, decimals: 3 },
  "6E": { name: "Euro à terme (CME)", cls: "matiere", yahoo: "6E=F", base: 1.05, decimals: 5 },
  "6B": { name: "Livre à terme (CME)", cls: "matiere", yahoo: "6B=F", base: 1.27, decimals: 5 },
  "6J": { name: "Yen à terme (CME)", cls: "matiere", yahoo: "6J=F", base: 0.0065, decimals: 7 },
  // Indices et devises de l'écran des bourses mondiales
  DJIA: { name: "Dow Jones", cls: "indice", yahoo: "^DJI", base: 44000, decimals: 2 },
  COMP: { name: "Nasdaq Composite", cls: "indice", yahoo: "^IXIC", base: 19500, decimals: 2 },
  TSX: { name: "S&P/TSX (Canada)", cls: "indice", yahoo: "^GSPTSE", base: 25000, decimals: 2 },
  IPC: { name: "IPC (Mexique)", cls: "indice", yahoo: "^MXX", base: 50000, decimals: 2 },
  IBOV: { name: "Bovespa (Brésil)", cls: "indice", yahoo: "^BVSP", base: 125000, decimals: 2 },
  IBEX35: { name: "IBEX 35 (Espagne)", cls: "indice", yahoo: "^IBEX", base: 11700, decimals: 2 },
  MIB40: { name: "FTSE MIB (Italie)", cls: "indice", yahoo: "FTSEMIB.MI", base: 34500, decimals: 2 },
  AEX25: { name: "AEX (Pays-Bas)", cls: "indice", yahoo: "^AEX", base: 880, decimals: 2 },
  BEL20: { name: "BEL 20 (Belgique)", cls: "indice", yahoo: "^BFX", base: 4250, decimals: 2 },
  OMXS30: { name: "OMX Stockholm 30", cls: "indice", yahoo: "^OMX", base: 2500, decimals: 2 },
  SSEC: { name: "Shanghai Composite", cls: "indice", yahoo: "000001.SS", base: 3300, decimals: 2 },
  KOSPI: { name: "KOSPI (Corée du Sud)", cls: "indice", yahoo: "^KS11", base: 2500, decimals: 2 },
  TAIEX: { name: "TAIEX (Taïwan)", cls: "indice", yahoo: "^TWII", base: 23000, decimals: 2 },
  NIFTY50: { name: "Nifty 50 (Inde)", cls: "indice", yahoo: "^NSEI", base: 24000, decimals: 2 },
  USDMXN: { name: "USD/MXN", cls: "forex", yahoo: "MXN=X", base: 20, decimals: 4 },
  USDBRL: { name: "USD/BRL", cls: "forex", yahoo: "BRL=X", base: 6, decimals: 4 },
  USDHKD: { name: "USD/HKD", cls: "forex", yahoo: "HKD=X", base: 7.8, decimals: 4 },
  USDCNY: { name: "USD/CNY", cls: "forex", yahoo: "CNY=X", base: 7.3, decimals: 4 },
  USDKRW: { name: "USD/KRW", cls: "forex", yahoo: "KRW=X", base: 1450, decimals: 2 },
  USDTWD: { name: "USD/TWD", cls: "forex", yahoo: "TWD=X", base: 32.7, decimals: 3 },
  USDINR: { name: "USD/INR", cls: "forex", yahoo: "INR=X", base: 85, decimals: 3 },
  BTCUSD: { name: "Bitcoin", cls: "crypto", yahoo: "BTC-USD", twelve: "BTC/USD", base: 98000, decimals: 2 },
  ETHUSD: { name: "Ether", cls: "crypto", yahoo: "ETH-USD", twelve: "ETH/USD", base: 3600, decimals: 2 },
  SOLUSD: { name: "Solana", cls: "crypto", yahoo: "SOL-USD", twelve: "SOL/USD", base: 210, decimals: 2 },
}

/** ETF sectoriels SPDR : rotation sectorielle et secteur de référence d'une action. */
export const SECTOR_ETFS: { symbol: string; name: string }[] = [
  { symbol: "XLK", name: "Technologie" },
  { symbol: "XLC", name: "Communication" },
  { symbol: "XLY", name: "Conso. discrétionnaire" },
  { symbol: "XLP", name: "Conso. de base" },
  { symbol: "XLF", name: "Finance" },
  { symbol: "XLV", name: "Santé" },
  { symbol: "XLI", name: "Industrie" },
  { symbol: "XLE", name: "Énergie" },
  { symbol: "XLB", name: "Matériaux" },
  { symbol: "XLU", name: "Services publics" },
  { symbol: "XLRE", name: "Immobilier" },
]

/** Univers du screener : grandes valeurs US liquides, rangées par secteur (ETF de référence). */
export const UNIVERSE: Record<string, string[]> = {
  XLK: ["AAPL", "MSFT", "NVDA", "AVGO", "AMD", "ORCL", "CRM", "ADBE", "INTC", "QCOM", "MU", "PLTR"],
  XLC: ["GOOGL", "META", "NFLX", "DIS", "TMUS"],
  XLY: ["AMZN", "TSLA", "HD", "MCD", "NKE", "SBUX", "BKNG"],
  XLP: ["WMT", "COST", "PG", "KO", "PEP"],
  XLF: ["JPM", "BAC", "GS", "MS", "V", "MA", "BRK.B"],
  XLV: ["LLY", "UNH", "JNJ", "ABBV", "MRK", "PFE"],
  XLI: ["CAT", "GE", "BA", "UBER", "HON"],
  XLE: ["XOM", "CVX", "COP"],
  XLB: ["LIN", "FCX"],
  XLU: ["NEE"],
  XLRE: ["PLD"],
}

export const ETF_EXTRA = ["SPY", "QQQ", "IWM", "DIA", "TLT", "GLD", "HYG", "EEM", "ARKK"]

export function sectorOf(symbol: string): string | null {
  for (const [etf, list] of Object.entries(UNIVERSE)) if (list.includes(symbol)) return etf
  return null
}

const ALIASES: Record<string, string> = {
  SP500: "SPX", GSPC: "SPX", NDX: "NAS100", NQ: "NAS100", USTEC: "NAS100", DJI: "US30", DOW: "US30",
  DAX: "GER40", DE40: "GER40", CAC: "FRA40", CAC40: "FRA40", FTSE: "UK100", NIKKEI: "JP225", GOLD: "XAUUSD", OR: "XAUUSD",
  SILVER: "XAGUSD", WTI: "USOIL", OIL: "USOIL", BRENT: "UKOIL", BTC: "BTCUSD", ETH: "ETHUSD", SOL: "SOLUSD", TNX: "US10Y", SX5E: "STOXX50", ESTX50: "STOXX50", SMI: "CH20", HSI: "HK50", ASX: "AUS200", XPTUSD: "PLATINUM", XPDUSD: "PALLADIUM", BLE: "WHEAT", MAIS: "CORN", SOJA: "SOYBEAN", CAFE: "COFFEE", SUCRE: "SUGAR", CACAO: "COCOA",
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const FX_BASE: Record<string, number> = { EUR: 1.08, GBP: 1.29, AUD: 0.65, NZD: 0.59, USD: 1, CHF: 1.13, CAD: 0.72, JPY: 0.0066, SEK: 0.094, NOK: 0.091 }

/** Nettoie et reconnaît un symbole saisi. Renvoie null si la saisie n'a pas la forme d'un symbole. */
export function resolveSymbol(input: string): SymbolInfo | null {
  let s = String(input || "").trim().toUpperCase().replace(/\s+/g, "")
  s = s.replace(/^\$/, "").replace(/[/_-](?=[A-Z]{3}$)/, "")
  if (!s || !/^[A-Z0-9.^=]{1,12}$/.test(s)) return null
  s = ALIASES[s] ?? s
  const k = KNOWN[s]
  if (k) return { symbol: s, ...k }
  if (s.length === 6 && FX.includes(s.slice(0, 3)) && FX.includes(s.slice(3)) && s.slice(0, 3) !== s.slice(3)) {
    const a = s.slice(0, 3), b = s.slice(3)
    const base = +(FX_BASE[a] / FX_BASE[b]).toPrecision(5)
    return { symbol: s, name: `${a}/${b}`, cls: "forex", yahoo: `${s}=X`, twelve: `${a}/${b}`, base, decimals: b === "JPY" ? 3 : 5 }
  }
  if (!/^[A-Z][A-Z0-9]{0,5}(\.[A-Z])?$/.test(s)) return null
  const isEtf = ETF_EXTRA.includes(s) || SECTOR_ETFS.some((e) => e.symbol === s)
  return {
    symbol: s,
    name: s,
    cls: isEtf ? "etf" : "action",
    yahoo: s.replace(".", "-"),
    twelve: s,
    base: 20 + (hash(s) % 480),
    decimals: 2,
  }
}

export const isEquity = (i: SymbolInfo | null) => !!i && (i.cls === "action" || i.cls === "etf")

/** Tableau croisé façon WEI : ce que le bandeau et le tableau multi-actifs affichent. */
export const BOARD: { group: string; symbols: string[] }[] = [
  { group: "Indices", symbols: ["SPX", "NAS100", "US30", "RUT", "GER40", "FRA40", "UK100", "STOXX50", "JP225", "HK50"] },
  { group: "Forex", symbols: ["DXY", "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "AUDUSD", "USDCAD", "EURGBP"] },
  { group: "Taux et volatilité", symbols: ["US3M", "US2Y", "US5Y", "US10Y", "US30Y", "VIX"] },
  { group: "Matières premières", symbols: ["XAUUSD", "XAGUSD", "PLATINUM", "USOIL", "UKOIL", "NATGAS", "COPPER", "WHEAT", "CORN", "COFFEE"] },
  { group: "Crypto", symbols: ["BTCUSD", "ETHUSD", "SOLUSD"] },
]

export const TICKER_STRIP = ["US500", "NAS100", "US30", "XAUUSD", "EURUSD", "GBPUSD", "DXY", "VIX", "US10Y", "USDJPY", "GER40", "USOIL", "BTCUSD"]
