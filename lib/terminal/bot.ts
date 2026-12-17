import "server-only"
import { kvGet, kvList, kvPut } from "./kv"
import { mapLimit, memo, yahooHourlyRaw } from "./market"
import {
  BOT_RULES, MARKETS, RULE_NAMES, applyMonthStop, byGroup, ruleLabel, runRule, sessionEnd, summary, toDaily,
  type Day, type Rule, type Trade,
} from "./bot-calc"

/**
 * Test sans argent (« paper trading ») du robot de swing : les 35 règles tournent chaque soir sur les vrais prix.
 * - Date de départ enregistrée au premier calcul : seuls les trades ouverts depuis comptent dans le test.
 * - Chaque soir, une photo des signaux est figée (kv bot:v1:snap:<date>) : un résultat ne peut pas être réécrit après coup.
 */
const START_KEY = "bot:v1:start"
const SNAP = "bot:v1:snap:"

export type MarketData = { key: string; name: string; days: Day[]; error?: string; approx?: string }

async function loadMarkets(): Promise<MarketData[]> {
  return mapLimit(MARKETS, 3, async (m) => {
    try {
      const days = toDaily(await yahooHourlyRaw(m.yahoo))
      if (days.length < 220) return { key: m.key, name: m.name, days, approx: m.approx, error: `historique trop court (${days.length} jours, il en faut 220 pour la MM200)` }
      return { key: m.key, name: m.name, days, approx: m.approx }
    } catch (e) {
      return { key: m.key, name: m.name, days: [], approx: m.approx, error: e instanceof Error ? e.message : String(e) }
    }
  })
}

export type BotTrade = Trade & { label: string; kind: Rule["kind"]; name: string; exitHint?: string; daysLeft?: number }

function exitHint(r: Rule): string {
  switch (r.kind) {
    case "rsi2": return "sortie quand la clôture repasse au-dessus de la MM5 (sous la MM5 pour une vente), 10 jours max"
    case "ibs": case "down": return "sortie quand la clôture dépasse le plus haut de la veille, 10 jours max"
    case "tom": return `sortie à la clôture du ${r.after}e jour du mois suivant, 15 jours max`
    case "trend": return "stop suiveur seulement (plus haut atteint − 3 ATR20), pas d'objectif"
    case "double7": return `sortie quand la clôture fait un plus haut de ${r.n} jours, 15 jours max`
    case "cumrsi": return "sortie quand le RSI2 dépasse 65, 10 jours max"
    case "tuesday": return "sortie dès que la clôture dépasse l'entrée, 4 jours max"
    case "nr7": return `objectif ${r.rr * r.k} ATR (${r.rr} R), 20 jours max`
  }
}
const MAX_DAYS: Record<Rule["kind"], number> = { rsi2: 10, ibs: 10, down: 10, tom: 15, trend: 9999, double7: 15, cumrsi: 10, tuesday: 4, nr7: 20 }

export function allTrades(data: MarketData[]): BotTrade[] {
  const out: BotTrade[] = []
  for (const br of BOT_RULES) {
    const md = data.find((d) => d.key === br.market)
    const m = MARKETS.find((x) => x.key === br.market)!
    if (!md || md.error) continue
    const label = ruleLabel(br.rule)
    for (const t of runRule(md.days, br.rule, m.sp, m.fin, RULE_NAMES[br.rule.kind], br.market)) {
      out.push({ ...t, label, kind: br.rule.kind, name: m.name, exitHint: t.open ? exitHint(br.rule) : undefined, daysLeft: t.open && br.rule.kind !== "trend" ? Math.max(0, MAX_DAYS[br.rule.kind] - t.nights) : undefined })
    }
  }
  return out.sort((a, b) => a.entryDate.localeCompare(b.entryDate))
}

/**
 * Règles promues depuis le labo (écran LAB) : suivies en test sans argent, à part. Elles ne rejoignent JAMAIS les signaux,
 * les positions ni l'exécution du robot (exec.ts ne lit que `open` et `signals`) ; ajouter une règle au robot reste une
 * décision manuelle, dans le code.
 */
type LabPromoted = { id: string; market: string; rule: Rule; at: string; note: string; jobId: string }
async function labRules(data: MarketData[]) {
  const list = (await kvGet<LabPromoted[]>("lab:promoted").catch(() => null)) ?? []
  return list.map((p) => {
    const md = data.find((d) => d.key === p.market)
    const m = MARKETS.find((x) => x.key === p.market)
    if (!md || md.error || !m) return { ...p, name: m?.name ?? p.market, label: ruleLabel(p.rule), error: md?.error ?? "marché indisponible", open: [], forward: summary([]), replay: summary([]), replayFrom: null as string | null }
    const all = runRule(md.days, p.rule, m.sp, m.fin, RULE_NAMES[p.rule.kind], p.market)
    const since = p.at.slice(0, 10)
    const fwd = all.filter((t) => t.entryDate >= since)
    return { ...p, name: m.name, label: ruleLabel(p.rule), error: null, open: fwd.filter((t) => t.open), forward: summary(fwd), replay: summary(all), replayFrom: all[0]?.entryDate ?? null }
  })
}

/** Valeurs du backtest (2019–2026, 35 règles) pour la comparaison. */
function backtestRef() {
  const trades = BOT_RULES.reduce((s, r) => s + r.trades, 0)
  const totalR = BOT_RULES.reduce((s, r) => s + r.trades * r.exp, 0)
  const months = 94 // février 2019 → novembre 2026
  return { trades, exp: totalR / trades, perMonth: totalR / months, tradesPerMonth: trades / months }
}

/** Calcul complet sans cache (utilisé par l'exécution du soir, qui doit voir la dernière clôture). */
export async function computeBot() {
  return compute()
}

async function compute() {
  const data = await loadMarkets()
  const trades = allTrades(data)
  const lastDate = data.filter((d) => !d.error && d.days.length).map((d) => d.days[d.days.length - 1].date).sort().pop() ?? null

  let start = await kvGet<{ date: string; at: string }>(START_KEY)
  if (!start && lastDate) {
    // Le test commence au premier soir de calcul : les signaux de ce soir-là en font partie.
    start = { date: lastDate, at: new Date().toISOString() }
    await kvPut(START_KEY, start).catch(() => {})
  }

  const forwardRaw = start ? trades.filter((t) => t.entryDate >= start!.date) : []
  const forward = applyMonthStop(forwardRaw)
  const taken = forward.filter((t) => !t.skipped)
  const month = new Date().toISOString().slice(0, 7)
  const monthReal = taken.filter((t) => !t.open && t.exitDate!.slice(0, 7) === month).reduce((s, t) => s + t.r, 0)

  // Rejeu sur l'historique disponible (≈ 18 mois après les 200 jours de la MM200) avec le même code.
  const replay = trades
  const perRule = BOT_RULES.map((br) => {
    const ts = replay.filter((t) => t.market === br.market && t.kind === br.rule.kind && !t.open)
    const s = summary(ts)
    return { market: br.market, name: MARKETS.find((m) => m.key === br.market)!.name, label: ruleLabel(br.rule), n: s.trades, hit: s.hit, exp: s.exp, btExp: br.exp, btTrades: br.trades }
  })
  const replayFrom = replay.length ? replay[0].entryDate : null

  return {
    asOf: lastDate,
    start,
    markets: data.map((d) => ({ key: d.key, name: d.name, lastDate: d.days.at(-1)?.date ?? null, lastClose: d.days.at(-1)?.c ?? null, days: d.days.length, error: d.error ?? null, approx: d.approx ?? null })),
    signals: taken.filter((t) => t.open && t.entryDate === lastDate),
    open: taken.filter((t) => t.open),
    closed: taken.filter((t) => !t.open).reverse(),
    skipped: forward.filter((t) => t.skipped).length,
    month: { month, realizedR: monthReal, paused: monthReal <= -3 },
    forward: summary(taken),
    forwardByGroup: byGroup(taken),
    replay: { from: replayFrom, ...summary(replay), perRule, byGroup: byGroup(replay) },
    backtest: backtestRef(),
    lab: await labRules(data),
    // Entrées des 150 derniers jours (contrôle de la source de prix, voir shadow.ts).
    recentEntries: trades.filter((t) => t.entryDate >= new Date(Date.now() - 150 * 86_400_000).toISOString().slice(0, 10)).map((t) => ({ market: t.market, label: t.label, entryDate: t.entryDate, dir: t.dir, entry: t.entry, stop: t.stop })),
  }
}

export type BotState = Awaited<ReturnType<typeof compute>> & { snapshots: number; mismatches: { date: string; rule: string; market: string }[] }

export async function getBot(): Promise<BotState> {
  return memo("bot:v1", 10 * 60_000, async () => {
    const s = await compute()
    const snaps = await kvList<{ date: string; signals: { market: string; label: string; entryDate: string }[] }>(SNAP)
    // Contrôle d'intégrité : chaque signal figé un soir doit encore exister dans le calcul d'aujourd'hui.
    const all = [...s.open, ...s.closed]
    const mismatches = snaps.flatMap((x) => x.data.signals.filter((g) => !all.some((t) => t.market === g.market && t.label === g.label && t.entryDate === g.entryDate)).map((g) => ({ date: x.data.date, rule: g.label, market: g.market })))
    return { ...s, snapshots: snaps.length, mismatches }
  })
}

/** Appelé par la tâche planifiée : fige les signaux du dernier soir clôturé (une seule fois par jour, 45 min après la clôture de 17 h New York). */
export async function snapshotBot(): Promise<{ recorded: boolean; date: string | null; signals: number }> {
  const s = await getBot()
  if (!s.asOf || Date.now() < sessionEnd(s.asOf) + 45 * 60_000) return { recorded: false, date: s.asOf, signals: 0 }
  const key = `${SNAP}${s.asOf}`
  if (await kvGet(key)) return { recorded: false, date: s.asOf, signals: s.signals.length }
  await kvPut(key, { date: s.asOf, at: new Date().toISOString(), signals: s.signals.map((t) => ({ market: t.market, label: t.label, entryDate: t.entryDate, dir: t.dir, entry: t.entry, stop: t.stop })) })
  return { recorded: true, date: s.asOf, signals: s.signals.length }
}
