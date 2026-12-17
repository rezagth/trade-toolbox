/**
 * Labo de backtest : catalogue des stratégies et des univers proposés à l'écran LAB (fichier partagé client et serveur).
 * Les définitions sont celles du moteur Python (lab/run.py → research_v12) ; les règles marquées `bot` sont identiques
 * à celles du robot (lib/terminal/bot-calc.ts) et peuvent être suivies en test sans argent depuis BOT.
 */
import type { Rule } from "../bot-calc"

export type ParamDef =
  | { key: string; label: string; type: "int" | "float"; min: number; max: number; step: number; defaults: number[] }
  | { key: string; label: string; type: "choice"; options: { value: string; label: string }[]; defaults: string[] }
  | { key: string; label: string; type: "bool"; defaults: boolean[] }

export type StrategyDef = { id: string; family: string; name: string; help: string; params: ParamDef[]; bot: boolean }

const K = (defaults = [2, 3]): ParamDef => ({ key: "k", label: "Stop (× ATR 10 j)", type: "float", min: 0.5, max: 6, step: 0.5, defaults })

export const STRATEGIES: StrategyDef[] = [
  { id: "rsi2", family: "Retour à la moyenne", name: "RSI2", bot: true, help: "Achat quand le RSI 2 jours passe sous le seuil au-dessus de la MM200 (vente symétrique en option) ; sortie au-dessus de la MM5, 10 jours au plus.",
    params: [{ key: "th", label: "Seuil RSI2", type: "int", min: 2, max: 30, step: 1, defaults: [5, 10, 20] }, { key: "sides", label: "Sens", type: "choice", options: [{ value: "long", label: "achat seul" }, { value: "both", label: "achat et vente" }], defaults: ["long"] }, K()] },
  { id: "ibs", family: "Retour à la moyenne", name: "IBS", bot: true, help: "Achat quand la clôture est dans le bas de la bougie (IBS sous le seuil) ; sortie au-dessus du plus haut de la veille, 10 jours au plus.",
    params: [{ key: "th", label: "Seuil IBS", type: "float", min: 0.05, max: 0.4, step: 0.05, defaults: [0.1, 0.2] }, { key: "trend", label: "Filtre MM200", type: "bool", defaults: [false, true] }, K([2])] },
  { id: "double7", family: "Retour à la moyenne", name: "Plus bas de N jours", bot: true, help: "Achat sur un plus bas de N jours au-dessus de la MM200 ; sortie sur un plus haut de N jours, 15 jours au plus.",
    params: [{ key: "n", label: "N jours", type: "int", min: 3, max: 30, step: 1, defaults: [7, 10] }, K()] },
  { id: "down", family: "Retour à la moyenne", name: "N baisses d'affilée", bot: true, help: "Achat après N clôtures en baisse au-dessus de la MM200 ; sortie au-dessus du plus haut de la veille, 10 jours au plus.",
    params: [{ key: "n", label: "Baisses d'affilée", type: "int", min: 2, max: 7, step: 1, defaults: [2, 3, 4] }, K()] },
  { id: "cumrsi", family: "Retour à la moyenne", name: "RSI2 cumulé", bot: true, help: "Achat quand la somme du RSI2 sur 2 jours passe sous le seuil au-dessus de la MM200 ; sortie quand le RSI2 dépasse 65.",
    params: [{ key: "th", label: "Seuil (somme sur 2 jours)", type: "int", min: 5, max: 80, step: 5, defaults: [20, 35] }, K([2])] },
  { id: "tuesday", family: "Retour à la moyenne", name: "Mardi de rebond", bot: true, help: "Achat le lundi après une baisse ; sortie dès que la clôture dépasse l'entrée, 4 jours au plus.",
    params: [K()] },
  { id: "donchian", family: "Tendance", name: "Cassure de Donchian", bot: false, help: "Cassure du plus haut (plus bas) de N jours dans le sens de la MM200 ; stop suiveur en ATR 20 j, sans objectif.",
    params: [{ key: "N", label: "N jours", type: "int", min: 10, max: 120, step: 5, defaults: [20, 55] }, { key: "k", label: "Stop suiveur (× ATR 20 j)", type: "float", min: 1, max: 8, step: 0.5, defaults: [3, 5] }] },
  { id: "nr7", family: "Cassure", name: "NR7", bot: true, help: "Après la séance la plus étroite de 7, cassure du plus haut ou du plus bas de la veille ; objectif en R, 20 jours au plus.",
    params: [{ key: "k", label: "Stop (× ATR 10 j)", type: "float", min: 0.5, max: 4, step: 0.5, defaults: [1, 2] }, { key: "rr", label: "Objectif (R)", type: "float", min: 1, max: 8, step: 0.5, defaults: [3, 5] }, { key: "filt", label: "Filtre MM200", type: "bool", defaults: [false, true] }] },
  { id: "squeeze", family: "Cassure", name: "Cassure après compression", bot: false, help: "Bandes de Bollinger au plus étroit depuis L jours, puis clôture hors des bandes ; objectif 3 R.",
    params: [{ key: "L", label: "Compression sur L jours", type: "int", min: 20, max: 250, step: 10, defaults: [60, 120] }, K()] },
  { id: "tom", family: "Saisonnalité", name: "Fin de mois", bot: true, help: "Achat avant la fin du mois, sortie quelques jours après le début du suivant ; stop 2 ATR.",
    params: [{ key: "before", label: "Entrée (jours avant la fin, 0 = dernier jour)", type: "int", min: 0, max: 5, step: 1, defaults: [0, 1, 2, 3] }, { key: "after", label: "Sortie (jour du mois suivant)", type: "int", min: 1, max: 8, step: 1, defaults: [1, 3, 5] }] },
  { id: "prehol", family: "Saisonnalité", name: "Veille de férié", bot: false, help: "Achat avant un jour férié américain, sortie le jour même ou le lendemain.",
    params: [{ key: "off", label: "Entrée (jours avant)", type: "int", min: 1, max: 3, step: 1, defaults: [1, 2] }, { key: "hold", label: "Sortie (0 = veille, 1 = lendemain)", type: "int", min: 0, max: 1, step: 1, defaults: [0, 1] }] },
  { id: "fomc", family: "Saisonnalité", name: "Avant la Fed (FOMC)", bot: false, help: "Achat avant une décision de la Fed, sortie le jour même ou le lendemain.",
    params: [{ key: "ent", label: "Entrée (jours avant)", type: "int", min: 1, max: 3, step: 1, defaults: [1, 2] }, { key: "hold", label: "Sortie (0 = jour J, 1 = lendemain)", type: "int", min: 0, max: 1, step: 1, defaults: [0, 1] }] },
]

export const UNIVERSES: { id: string; label: string; help: string }[] = [
  { id: "robot", label: "Marchés du robot (14)", help: "Mêmes barres (HistData, 17 h New York), spreads et financement que le robot : résultats directement comparables" },
  { id: "fx", label: "Forex (15 paires)", help: "Barres HistData, portage payé ou reçu" },
  { id: "indices", label: "Indices (18)", help: "ETF et indices mondiaux" },
  { id: "us_idx", label: "Indices US (SPY, QQQ, IWM, DIA)", help: "ETF des indices américains" },
  { id: "commos", label: "Matières premières (ETF)", help: "ETF de matières premières (coût de roulement compris)" },
  { id: "bonds", label: "Obligations (ETF)", help: "ETF obligataires, coupons compris" },
  { id: "sectors", label: "Secteurs US (11 ETF)", help: "ETF sectoriels SPDR" },
  { id: "stocks", label: "Actions US (99 grosses)", help: "Grosses valeurs américaines (biais du survivant possible)" },
  { id: "crypto", label: "Crypto (BTC, ETH)", help: "Au comptant, financement 20 %/an" },
]

export const ROBOT_MARKETS = ["XAUUSD", "NSXUSD", "SPXUSD", "GBPUSD", "EURUSD", "UKXGBP", "JPXJPY", "XAGUSD", "BCOUSD", "USDJPY", "EURJPY", "GBPJPY", "CHFJPY", "EURGBP"]
export const MAX_GRID = 48

export type Params = Record<string, number | string | boolean>
export type LabRequest = { strategy: string; universe: string; markets?: string[]; grid: Params[]; mode: "is" | "oos" }

export const strategyOf = (id: string) => STRATEGIES.find((s) => s.id === id)

/** Toutes les combinaisons des valeurs choisies pour chaque paramètre (produit cartésien). */
export function cartesian(choices: Record<string, (number | string | boolean)[]>): Params[] {
  return Object.entries(choices).reduce<Params[]>((acc, [k, vs]) => acc.flatMap((p) => vs.map((v) => ({ ...p, [k]: v }))), [{}])
}

/** Vérifie une demande de test ; renvoie un message d'erreur ou null. */
export function validateRequest(q: LabRequest): string | null {
  const s = strategyOf(q.strategy)
  if (!s) return "Stratégie inconnue"
  if (!UNIVERSES.some((u) => u.id === q.universe)) return "Univers inconnu"
  if (q.markets?.length) {
    if (q.universe !== "robot") return "Le choix marché par marché n'existe que pour les marchés du robot"
    if (q.markets.some((m) => !ROBOT_MARKETS.includes(m))) return "Marché inconnu"
  }
  if (!Array.isArray(q.grid) || !q.grid.length) return "Aucun réglage"
  if (q.grid.length > MAX_GRID) return `${MAX_GRID} réglages au plus par test`
  if (q.mode === "oos" && q.grid.length !== 1) return "La période 2018-2026 ne s'ouvre que pour un réglage figé"
  for (const p of q.grid) {
    if (Object.keys(p).length !== s.params.length) return "Réglage incomplet"
    for (const d of s.params) {
      const v = p[d.key]
      if (d.type === "bool" ? typeof v !== "boolean" : d.type === "choice" ? !d.options.some((o) => o.value === v) : typeof v !== "number" || v < d.min || v > d.max || !Number.isFinite(v)) return `Valeur invalide pour « ${d.label} »`
      if ((d.type === "int" || d.type === "float") && Math.abs(Math.round(((v as number) - d.min) / d.step) * d.step + d.min - (v as number)) > 1e-9) return `« ${d.label} » : pas de ${d.step}`
    }
  }
  return null
}

/** Clé d'une configuration figée (stratégie, univers, marchés, réglage) : sert au verrou de la période 2018-2026. */
export function configKey(strategy: string, universe: string, markets: string[] | undefined, p: Params): string {
  const sorted = Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join(",")
  return `${strategy}|${universe}|${(markets ?? []).slice().sort().join("+") || "tous"}|${sorted}`
}

/** Règle équivalente du robot (mêmes définitions), ou null si la stratégie n'existe pas dans le robot. */
export function toBotRule(strategy: string, p: Params): Rule | null {
  const n = (k: string) => Number(p[k])
  switch (strategy) {
    case "rsi2": return { kind: "rsi2", th: n("th"), sides: p.sides === "both" ? "both" : "long", k: n("k") }
    case "ibs": return { kind: "ibs", th: n("th"), trend: !!p.trend, k: n("k") }
    case "double7": return { kind: "double7", n: n("n"), k: n("k") }
    case "down": return { kind: "down", n: n("n"), k: n("k") }
    case "cumrsi": return { kind: "cumrsi", th: n("th"), k: n("k") }
    case "tuesday": return { kind: "tuesday", k: n("k") }
    case "nr7": return { kind: "nr7", k: n("k"), rr: n("rr"), filt: !!p.filt }
    case "tom": return { kind: "tom", before: n("before"), after: n("after"), k: 2 }
    default: return null
  }
}

/** Description courte d'un réglage. */
export function paramsLabel(strategy: string, p: Params): string {
  const s = strategyOf(strategy)
  if (!s) return JSON.stringify(p)
  return s.params.map((d) => {
    const v = p[d.key]
    const txt = d.type === "bool" ? (v ? "oui" : "non") : d.type === "choice" ? d.options.find((o) => o.value === v)?.label ?? String(v) : String(v).replace(".", ",")
    return `${d.label.split(" (")[0]} ${txt}`
  }).join(" · ")
}
