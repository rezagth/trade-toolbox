/**
 * Marchés suivis par l'app Order flow et, pour chacun, les places gratuites où le flux est réel.
 * Les volumes viennent des contrats perpétuels et du comptant de ces places, jamais du CME : c'est écrit dans l'app.
 */
export type MarcheId = "NAS100" | "US500" | "US30" | "XAUUSD" | "XAGUSD" | "EURUSD" | "GBPUSD" | "USDJPY" | "BTCUSD"
export type Marche = {
  id: MarcheId; nom: string; court: string
  /** Pas de prix d'une ligne de footprint, et pas d'une ligne de heatmap. */
  pas: number; pasHeat: number; dec: number
  /** Noms possibles sur Hyperliquid (marchés HIP-3) ; le bon est choisi par volume et par prix. */
  hl: RegExp
  /** Contrats perpétuels Binance et Bybit à essayer ; `echelle` : le prix n'est pas celui du marché (ETF). */
  perps: { s: string; echelle?: boolean }[]
  /** Comptant : Binance (EURUSDT) et Kraken (EUR/USD). */
  spot?: string; kraken?: string
  /** Volume réel du CME (Yahoo, différé) : clé de symbole côté serveur, et prix inversé pour le yen. */
  cme?: string; cmeNom?: string; inverse?: boolean
  /** Options pour le gamma (clé de l'API options du terminal). */
  options?: string
  /** Fourchette de prix plausible quand aucun prix de référence n'est disponible. */
  plage: [number, number]
  /** Marché lié pour la divergence SMT, et s'il bouge à l'opposé. */
  smt?: MarcheId; smtInverse?: boolean
  /** Coût habituel d'un aller-retour chez un courtier CFD (écart et glissement), en prix : sert aux tests. */
  cout: number
}

export const MARCHES: Marche[] = [
  { id: "NAS100", nom: "Nasdaq 100", court: "NAS100", pas: 1, pasHeat: 2, dec: 1, hl: /^(XYZ100|NDX|NDX100|NAS100|NASDAQ|USTECH|USTEC|US100|USA100|TECH100)$/, perps: [{ s: "QQQUSDT", echelle: true }], cme: "NAS100", cmeNom: "NQ", options: "NAS100", plage: [8000, 80000], smt: "US500", cout: 1.8 },
  { id: "US500", nom: "S&P 500", court: "US500", pas: 0.25, pasHeat: 0.5, dec: 2, hl: /^(SP500|SPX500|US500|USA500|SPX)$/, perps: [{ s: "SPYUSDT", echelle: true }], cme: "US500", cmeNom: "ES", options: "US500", plage: [2500, 20000], smt: "NAS100", cout: 0.6 },
  { id: "US30", nom: "Dow Jones", court: "US30", pas: 2, pasHeat: 4, dec: 0, hl: /^(DJI|DJIA|US30|USA30|DOW|DOW30|DJ30)$/, perps: [], cme: "US30", cmeNom: "YM", options: "US30", plage: [18000, 120000], smt: "US500", cout: 3 },
  { id: "XAUUSD", nom: "Or", court: "XAUUSD", pas: 0.1, pasHeat: 0.2, dec: 2, hl: /^(GOLD|XAU|XAUUSD)$/, perps: [{ s: "XAUUSDT" }, { s: "PAXGUSDT" }], cme: "GC", cmeNom: "GC", options: "XAUUSD", plage: [1200, 15000], smt: "XAGUSD", cout: 0.35 },
  { id: "XAGUSD", nom: "Argent", court: "XAGUSD", pas: 0.005, pasHeat: 0.01, dec: 3, hl: /^(SILVER|XAG|XAGUSD)$/, perps: [{ s: "XAGUSDT" }], cme: "SI", cmeNom: "SI", plage: [12, 400], smt: "XAUUSD", cout: 0.03 },
  { id: "EURUSD", nom: "Euro / dollar", court: "EURUSD", pas: 0.0001, pasHeat: 0.0001, dec: 5, hl: /^(EUR|EURUSD)$/, perps: [], spot: "EURUSDT", kraken: "EUR/USD", cme: "6E", cmeNom: "6E", options: "EURUSD", plage: [0.8, 1.6], smt: "GBPUSD", cout: 0.00009 },
  { id: "GBPUSD", nom: "Livre / dollar", court: "GBPUSD", pas: 0.0001, pasHeat: 0.0001, dec: 5, hl: /^(GBP|GBPUSD)$/, perps: [], kraken: "GBP/USD", cme: "6B", cmeNom: "6B", options: "GBPUSD", plage: [0.95, 2], smt: "EURUSD", cout: 0.00012 },
  { id: "USDJPY", nom: "Dollar / yen", court: "USDJPY", pas: 0.01, pasHeat: 0.02, dec: 3, hl: /^(JPY|USDJPY)$/, perps: [], kraken: "USD/JPY", cme: "6J", cmeNom: "6J", inverse: true, options: "USDJPY", plage: [80, 260], smt: "EURUSD", smtInverse: true, cout: 0.012 },
  { id: "BTCUSD", nom: "Bitcoin", court: "BTC", pas: 5, pasHeat: 10, dec: 0, hl: /^BTC$/, perps: [{ s: "BTCUSDT" }], plage: [5000, 1e6], cout: 25 },
]
export const MARCHE = Object.fromEntries(MARCHES.map((m) => [m.id, m])) as Record<MarcheId, Marche>

export const TEMPS = [[15, "15 s"], [60, "1 min"], [300, "5 min"], [900, "15 min"], [3600, "1 h"], [14400, "4 h"], [86400, "1 j"]] as const
export type Temps = (typeof TEMPS)[number][0]
