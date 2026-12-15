/**
 * Préparation d'un trade (checklist du setup et taille de position), fonctions pures.
 * Valeur d'un mouvement de 1 (unité de prix) pour 1 lot, en dollars, comme sur TradeLocker chez The5ers
 * (mesurée sur les trades du journal : indices 1 $ le point, or 100 $, forex 100 000 unités) ; modifiable dans la fenêtre.
 */

export const PREP_MARKETS = ["US500", "NAS100", "US30", "EURUSD", "GBPUSD", "XAUUSD"] as const
export type PrepMarket = (typeof PREP_MARKETS)[number]

export const POINT_VALUE: Record<PrepMarket, number> = { US500: 1, NAS100: 1, US30: 1, XAUUSD: 100, EURUSD: 100_000, GBPUSD: 100_000 }

export const CRITERIA = [
  ["bias", "Biais Daily dans le sens du trade"],
  ["fvg", "Prix revenu dans un FVG H4"],
  ["crt", "CRT H4 formé (bougie 2 clôturée dans le range)"],
  ["cisd", "CISD M15 clôturé"],
  ["room", "Place pour 2R (pas d'obstacle avant)"],
] as const
export type CriterionKey = (typeof CRITERIA)[number][0]

/** Nom du marché à partir du symbole du courtier (US100, USTEC, SPX500, GOLD, suffixes .r ou _x…). */
export function normMarket(raw: string): PrepMarket | null {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(PRO|ECN|RAW|M|R|X)$/, "")
  if (/^(US500|SPX500|SPX|SP500|US500CASH|ES)/.test(s)) return "US500"
  if (/^(NAS100|US100|USTEC|NDX|NQ|US100CASH)/.test(s)) return "NAS100"
  if (/^(US30|DJ30|DJI|WS30|YM|US30CASH)/.test(s)) return "US30"
  if (/^(XAUUSD|GOLD|XAU)/.test(s)) return "XAUUSD"
  if (s.startsWith("EURUSD")) return "EURUSD"
  if (s.startsWith("GBPUSD")) return "GBPUSD"
  return null
}

/** Lots pour risquer `riskUsd` avec un stop de `stopDist` (en unité de prix), arrondis vers le bas au centième. */
export function lotSize(riskUsd: number, stopDist: number, pointValue: number): number | null {
  if (!(riskUsd > 0) || !(stopDist > 0) || !(pointValue > 0)) return null
  return Math.floor((riskUsd / (stopDist * pointValue)) * 100 + 1e-9) / 100
}

export type PrepWarnInput = {
  /** Symbole du terminal (US500, NAS100…) : avertissement si le backtest y est perdant. */
  market?: string
  checks: Partial<Record<CriterionKey, boolean>>
  minutesToEvent: number | null
  riskUsd: number
  dailyRoom: number | null
  marginToFloor: number | null
  lossesToday: number
  tradesToday: number
  maxTradesPerDay: number
  lots: number | null
  /** Positions déjà prises sur des marchés liés (même pari) et risque combiné. */
  linked?: { labels: string[]; combined: number; alone: number } | null
  /** Libellé du fond quand le trade va contre lui (ex. « baissier fort »). */
  againstFund?: string | null
}

/** Avertissements (rien n'est bloqué) : critère manquant, annonce proche, perte du jour, deux pertes déjà, trop de trades. */
import { backtestWarning } from "./backtest-verdict"
export function prepWarnings(x: PrepWarnInput): string[] {
  const w: string[] = []
  const missing = CRITERIA.filter(([k]) => !x.checks[k]).map(([, l]) => l)
  if (missing.length) w.push(`Critère manquant : ${missing.join(" ; ")}`)
  if (x.minutesToEvent != null && x.minutesToEvent >= -5 && x.minutesToEvent < 15) w.push(x.minutesToEvent < 0 ? "Annonce forte il y a moins de 5 minutes" : `Annonce forte dans ${Math.max(0, Math.round(x.minutesToEvent))} min`)
  if (x.dailyRoom != null && x.riskUsd > x.dailyRoom) w.push(`Ce trade peut dépasser la perte permise aujourd'hui (reste ${x.dailyRoom.toFixed(2)} $)`)
  if (x.marginToFloor != null && x.riskUsd > x.marginToFloor) w.push(`Ce trade peut faire perdre le compte (reste ${x.marginToFloor.toFixed(2)} $ avant la perte max)`)
  if (x.lossesToday >= 2) w.push(`Déjà ${x.lossesToday} pertes aujourd'hui`)
  if (x.tradesToday >= x.maxTradesPerDay) w.push(`Déjà ${x.tradesToday} trades aujourd'hui (limite ${x.maxTradesPerDay})`)
  if (x.lots != null && x.lots < 0.01) w.push("Taille sous 0,01 lot : stop trop large pour ce risque")
  const bt = x.market ? backtestWarning(x.market) : null
  if (bt) w.push(bt)
  if (x.againstFund) w.push(`Trade contre le fond (${x.againstFund}) : envisage une taille réduite ou un objectif plus court`)
  if (x.linked && x.linked.labels.length) w.push(`Même pari que ta position sur ${x.linked.labels.join(", ")} : risque combiné ≈ ${x.linked.combined.toFixed(0)} $ (et non ${x.linked.alone.toFixed(0)} $)`)
  if (x.linked && x.marginToFloor != null && x.linked.combined > x.marginToFloor) w.push("Ensemble, tes positions liées peuvent faire perdre le compte")
  return w
}

/** Contexte enregistré au moment de la checklist (ne se reconstitue pas après coup). */
export type PrepCtx = { fund: "avec" | "contre" | "neutre" | null; vol: "calme" | "normal" | "agité" | null; linked: boolean; session: "Asie" | "Londres" | "New York" | "hors séance"; eventSoon: boolean }
export type Prep = { id: string; at: number; market: PrepMarket; dir: 1 | -1; checks: Partial<Record<CriterionKey, boolean>>; stopDist: number; riskUsd: number; lots: number | null; warnings: string[]; ctx?: PrepCtx }
export type PrepTrade = { id: string; symbol: string; side: string; openTime: string | Date; r: number | null; net?: number | null }

/** Séance (killzones à l'heure de New York : Asie 20 h-24 h, Londres 2 h-5 h, New York 7 h-10 h). */
export function sessionOf(ms: number): PrepCtx["session"] {
  const h = Number(new Date(ms).toLocaleString("en-GB", { timeZone: "America/New_York", hour: "2-digit", hour12: false })) % 24
  return h >= 20 ? "Asie" : h >= 2 && h < 5 ? "Londres" : h >= 7 && h < 10 ? "New York" : "hors séance"
}

type CtxRow = { key: string; n: number; avgR: number | null; nR: number; net: number; wins: number }
/** Résultats des trades reliés à une checklist, par contexte : fond, volatilité, risque lié, séance, annonce proche. */
export function ctxStats(matched: { prep: Prep; trade: PrepTrade | null }[]) {
  const done = matched.filter((m) => m.prep.ctx && m.trade && (m.trade.r != null || m.trade.net != null))
  const dims: [string, (c: PrepCtx) => string][] = [
    ["Fond", (c) => (c.fund == null ? "inconnu" : c.fund === "avec" ? "avec le fond" : c.fund === "contre" ? "contre le fond" : "fond neutre")],
    ["Volatilité", (c) => c.vol ?? "inconnue"],
    ["Risque lié", (c) => (c.linked ? "même pari qu'une autre position" : "position seule")],
    ["Séance", (c) => c.session],
    ["Annonce forte", (c) => (c.eventSoon ? "dans les 30 min" : "aucune proche")],
  ]
  return dims.map(([dim, f]) => {
    const g = new Map<string, CtxRow>()
    for (const m of done) {
      const k = f(m.prep.ctx!), row = g.get(k) ?? { key: k, n: 0, avgR: null, nR: 0, net: 0, wins: 0 }
      row.n++; row.net += m.trade!.net ?? 0
      if ((m.trade!.r ?? m.trade!.net ?? 0) > 0) row.wins++
      if (m.trade!.r != null) { row.avgR = ((row.avgR ?? 0) * row.nR + m.trade!.r) / (row.nR + 1); row.nR++ }
      g.set(k, row)
    }
    return { dim, rows: [...g.values()].sort((a, b) => b.n - a.n) }
  }).filter((d) => d.rows.length)
}

export const isComplete = (p: Prep) => CRITERIA.every(([k]) => p.checks[k])

/** Relie chaque checklist au trade importé du même marché, du même sens, ouvert dans les 45 minutes qui suivent. */
export function matchPreps(preps: Prep[], trades: PrepTrade[], windowMs = 45 * 60_000) {
  const used = new Set<string>()
  const out: { prep: Prep; trade: PrepTrade | null }[] = []
  for (const p of [...preps].sort((a, b) => a.at - b.at)) {
    const t = trades
      .filter((x) => !used.has(x.id) && normMarket(x.symbol) === p.market && (/^b|^l|achat/i.test(x.side) ? 1 : -1) === p.dir)
      .map((x) => ({ x, d: new Date(x.openTime).getTime() - p.at }))
      .filter((c) => c.d >= -5 * 60_000 && c.d <= windowMs)
      .sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0]?.x ?? null
    if (t) used.add(t.id)
    out.push({ prep: p, trade: t })
  }
  return out
}

/** Résultat en R des trades préparés : setups complets contre incomplets. */
export function prepStats(matched: ReturnType<typeof matchPreps>) {
  const agg = (complete: boolean) => {
    const rs = matched.filter((m) => isComplete(m.prep) === complete && m.trade?.r != null).map((m) => m.trade!.r as number)
    const n = rs.length, total = rs.reduce((a, b) => a + b, 0)
    return { n, total: +total.toFixed(2), avg: n ? +(total / n).toFixed(2) : null, wins: rs.filter((r) => r > 0).length }
  }
  return { complete: agg(true), incomplete: agg(false), unmatched: matched.filter((m) => !m.trade).length }
}
