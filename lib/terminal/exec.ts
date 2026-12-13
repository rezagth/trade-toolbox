import "server-only"
import { prisma } from "@/lib/prisma"
import { computeBot, getBot } from "./bot"
import { sessionEnd } from "./bot-calc"
import { account, brokerConfig, closePosition, market, openPosition, positions, searchEpics, updateStop, type CapMarket } from "./broker-capital"
import { CAPITAL_EPICS, cfdStopDistance, inWindow, planExecution, positionSize, RISK_PCT, slippageR, tradeKey, type Deal, type HeldPos, type RobotPos } from "./exec-calc"
import { kvGet, kvPut } from "./kv"
import { getQuotes } from "./market"

/**
 * Exécution du robot sur le compte démo Capital.com, une fois par soir de séance, après la clôture de New York.
 * Garde-fous : compte démo seulement, arrêt d'urgence, un seul passage par soir (verrou en base), aucune entrée en retard,
 * stop toujours posé chez le courtier. Les règles du robot ne changent pas : il exécute ce que le test sans argent calcule.
 */
const K = { deals: "exec:v1:deals", known: "exec:v1:known", paused: "exec:v1:paused", log: "exec:v1:log", run: "exec:v1:run:", lock: "exec:v1:lock:" }

export type ExecEvent = { at: string; kind: "open" | "close" | "gone" | "missed" | "skip" | "trail" | "error" | "info"; market?: string; label?: string; epic?: string; size?: number; fill?: number | null; slipR?: number | null; riskAcct?: number; text: string }

async function pushLog(events: ExecEvent[]) {
  if (!events.length) return
  const old = (await kvGet<ExecEvent[]>(K.log)) ?? []
  await kvPut(K.log, [...events.reverse(), ...old].slice(0, 300))
}

/** Change d'une devise vers une autre à partir des cours du terminal (1 si même devise). */
async function fxRate(from: string, to: string): Promise<number | null> {
  if (!from || !to || from === to) return 1
  const [direct, inverse] = await getQuotes([`${from}${to}`, `${to}${from}`]).catch(() => [])
  if (direct?.price) return direct.price
  if (inverse?.price) return 1 / inverse.price
  return null
}

const mid = (m: CapMarket) => (m.snapshot.bid + m.snapshot.offer) / 2

/** Passage du soir. `force` ne contourne que la fenêtre horaire (jamais le verrou ni l'arrêt d'urgence) : réservé aux essais. */
export async function runExecution(opts: { force?: boolean } = {}) {
  const cfg = brokerConfig()
  if (!cfg.configured) return { ran: false, reason: cfg.refusedEnv ? "CAPITAL_ENV doit valoir demo" : `non configuré (${cfg.missing.join(", ")})` }
  if ((await kvGet<{ paused: boolean }>(K.paused))?.paused) return { ran: false, reason: "arrêt d'urgence actif" }
  // Contrôle de la fenêtre sur le calcul en cache (léger) ; le calcul complet n'est relancé que dans la fenêtre.
  const peek = await getBot()
  if (!peek.asOf) return { ran: false, reason: "pas de données du robot" }
  const w = inWindow(sessionEnd(peek.asOf), peek.asOf, Date.now())
  if (!w.ok && !opts.force) return { ran: false, reason: `hors fenêtre (soir du ${peek.asOf} : ${new Date(w.from).toISOString()} → ${new Date(w.to).toISOString()})` }
  const bot = await computeBot()
  if (!bot.asOf) return { ran: false, reason: "pas de données du robot" }
  if (bot.asOf !== peek.asOf && !inWindow(sessionEnd(bot.asOf), bot.asOf, Date.now()).ok && !opts.force) return { ran: false, reason: `hors fenêtre (soir du ${bot.asOf})` }
  // Verrou : la clé est unique en base, un second passage (GitHub et Vercel en même temps) échoue ici.
  try {
    await prisma.cacheEntry.create({ data: { key: `${K.lock}${bot.asOf}`, data: { at: new Date().toISOString() }, expiresAt: new Date("2100-01-01T00:00:00Z") } })
  } catch {
    return { ran: false, reason: `soir du ${bot.asOf} déjà traité` }
  }

  const events: ExecEvent[] = []
  const at = () => new Date().toISOString()
  let deals = (await kvGet<Deal[]>(K.deals)) ?? []
  const known = new Set((await kvGet<string[]>(K.known)) ?? [])
  try {
    const [acct, held0] = await Promise.all([account(), positions()])
    const held: HeldPos[] = held0.map((p) => ({ dealId: p.position.dealId, epic: p.market.epic, dir: p.position.direction === "BUY" ? 1 : -1, size: p.position.size, level: p.position.level, stopLevel: p.position.stopLevel ?? null }))
    const robot: RobotPos[] = bot.open.map((t) => ({ key: tradeKey(t), market: t.market, label: t.label, kind: t.kind, dir: t.dir, entryDate: t.entryDate, entry: t.entry, stop: t.stop }))
    const plan = planExecution(bot.asOf, robot, deals, held, known)
    const modelClose = Object.fromEntries(bot.markets.map((m) => [m.key, m.lastClose ?? 0]))

    for (const { deal, reason } of plan.close) {
      try {
        const r = await closePosition(deal.dealId)
        events.push({ at: at(), kind: "close", market: deal.key.split("|")[0], label: deal.key.split("|")[1], epic: deal.epic, size: deal.size, fill: r.level, text: `fermée (${reason})` })
        deals = deals.filter((d) => d.dealId !== deal.dealId)
      } catch (e) { events.push({ at: at(), kind: "error", epic: deal.epic, text: `fermeture impossible : ${(e as Error).message}` }) }
    }
    for (const { deal, robotStillOpen } of plan.gone) {
      events.push({ at: at(), kind: "gone", market: deal.key.split("|")[0], label: deal.key.split("|")[1], epic: deal.epic, text: robotStillOpen ? "stop touché chez le courtier alors que le robot garde la position (écart de prix entre CFD et modèle)" : "fermée chez le courtier (stop)" })
      deals = deals.filter((d) => d.dealId !== deal.dealId)
    }
    for (const r of plan.missed) {
      known.add(r.key)
      events.push({ at: at(), kind: "missed", market: r.market, label: r.label, text: `entrée du ${r.entryDate} non passée à temps : pas d'entrée en retard` })
    }
    const mkts = new Map<string, CapMarket>()
    const getMarket = async (epic: string) => { if (!mkts.has(epic)) mkts.set(epic, await market(epic)); return mkts.get(epic)! }
    for (const r of plan.open) {
      known.add(r.key)
      const epic = CAPITAL_EPICS[r.market]
      try {
        if (!epic) throw new Error("marché sans correspondance chez Capital.com")
        const m = await getMarket(epic)
        if (m.snapshot.marketStatus && m.snapshot.marketStatus !== "TRADEABLE") { events.push({ at: at(), kind: "skip", market: r.market, label: r.label, epic, text: `marché fermé (${m.snapshot.marketStatus})` }); continue }
        const cfd = mid(m), ratio = modelClose[r.market] > 0 ? cfd / modelClose[r.market] : 1
        let stopDist = cfdStopDistance(r.entry, r.stop, modelClose[r.market], cfd)
        const minDist = m.dealingRules?.minStopOrProfitDistance
        if (minDist?.value && (!minDist.unit || minDist.unit === "POINTS") && stopDist < minDist.value) stopDist = minDist.value
        const fx = await fxRate(m.instrument.currency ?? "", acct.currency)
        if (fx == null) throw new Error(`change ${m.instrument.currency}/${acct.currency} introuvable`)
        const sz = positionSize({ balance: acct.balance.balance, riskPct: RISK_PCT, stopDist, lotSize: m.instrument.lotSize, fx, minSize: m.dealingRules?.minDealSize?.value ?? 0.01 })
        if (!sz || sz.tooSmall) { events.push({ at: at(), kind: "skip", market: r.market, label: r.label, epic, text: `taille minimale trop risquée (${sz ? sz.minRisk.toFixed(2) : "?"} ${acct.currency} au stop)` }); continue }
        const o = await openPosition(epic, r.dir === 1 ? "BUY" : "SELL", sz.size, +stopDist.toPrecision(6))
        const slip = o.level != null ? slippageR(r.dir, o.level, r.entry, Math.abs(r.entry - r.stop), ratio) : null
        deals.push({ key: r.key, dealId: o.dealId, epic, dir: r.dir, size: sz.size, fill: o.level, stopDist, entryModel: r.entry, openedAt: at(), kind: r.kind })
        events.push({ at: at(), kind: "open", market: r.market, label: r.label, epic, size: sz.size, fill: o.level, slipR: slip, riskAcct: sz.riskAcct, text: `${r.dir === 1 ? "achat" : "vente"} ouvert, stop à ${stopDist.toPrecision(5)} points` })
      } catch (e) { events.push({ at: at(), kind: "error", market: r.market, label: r.label, epic, text: `ouverture impossible : ${(e as Error).message}` }) }
    }
    for (const { deal, robot: r } of plan.trail) {
      try {
        const m = await getMarket(deal.epic)
        const ratio = modelClose[r.market] > 0 ? mid(m) / modelClose[r.market] : 1
        const level = +(r.stop * ratio).toPrecision(6)
        const cur = held.find((h) => h.dealId === deal.dealId)?.stopLevel
        if (cur != null && (deal.dir === 1 ? level <= cur : level >= cur)) continue
        await updateStop(deal.dealId, level)
        events.push({ at: at(), kind: "trail", market: r.market, label: r.label, epic: deal.epic, text: `stop suiveur remonté à ${level}` })
      } catch (e) { events.push({ at: at(), kind: "error", epic: deal.epic, text: `stop suiveur non mis à jour : ${(e as Error).message}` }) }
    }
    if (!events.length) events.push({ at: at(), kind: "info", text: `soir du ${bot.asOf} : rien à faire` })
  } catch (e) {
    events.push({ at: at(), kind: "error", text: (e as Error).message })
  }
  await kvPut(K.deals, deals)
  await kvPut(K.known, [...known].slice(-3000))
  await kvPut(`${K.run}${bot.asOf}`, { asOf: bot.asOf, at: new Date().toISOString(), events })
  await pushLog(events)
  return { ran: true, asOf: bot.asOf, events: events.length, errors: events.filter((e) => e.kind === "error").length }
}

/** État pour l'écran BOT : configuration, arrêt d'urgence, compte démo, positions du robot et du courtier, journal. */
export async function getExecStatus() {
  const cfg = brokerConfig()
  const [paused, deals, log] = await Promise.all([kvGet<{ paused: boolean; at: string }>(K.paused), kvGet<Deal[]>(K.deals), kvGet<ExecEvent[]>(K.log)])
  let broker: { balance: number; available: number; currency: string; positions: { dealId: string; epic: string; dir: 1 | -1; size: number; level: number; upl: number | null; robot: boolean }[] } | null = null
  let brokerError: string | null = null
  if (cfg.configured) {
    try {
      const [a, p] = await Promise.all([account(), positions()])
      const ids = new Set((deals ?? []).map((d) => d.dealId))
      broker = { balance: a.balance.balance, available: a.balance.available, currency: a.currency, positions: p.map((x) => ({ dealId: x.position.dealId, epic: x.market.epic, dir: x.position.direction === "BUY" ? 1 : -1, size: x.position.size, level: x.position.level, upl: x.position.upl ?? null, robot: ids.has(x.position.dealId) })) }
    } catch (e) { brokerError = (e as Error).message }
  }
  const opens = (log ?? []).filter((e) => e.kind === "open" && e.slipR != null)
  const slip = opens.length ? opens.reduce((s, e) => s + e.slipR!, 0) / opens.length : null
  return { config: cfg, paused: !!paused?.paused, pausedAt: paused?.at ?? null, riskPct: RISK_PCT, deals: deals ?? [], broker, brokerError, log: (log ?? []).slice(0, 60), slippage: { avgR: slip, n: opens.length }, epics: CAPITAL_EPICS }
}

export async function setPaused(paused: boolean) {
  await kvPut(K.paused, { paused, at: new Date().toISOString() })
  await pushLog([{ at: new Date().toISOString(), kind: "info", text: paused ? "arrêt d'urgence activé" : "exécution réactivée" }])
}

/** Vérifie la connexion et la correspondance des 14 marchés chez Capital.com, sans passer d'ordre. */
export async function checkBroker() {
  const a = await account()
  const list = await searchEpics(Object.values(CAPITAL_EPICS))
  const found = new Map(list.map((m) => [m.instrument.epic, m]))
  return {
    account: { currency: a.currency, balance: a.balance.balance },
    markets: Object.entries(CAPITAL_EPICS).map(([key, epic]) => {
      const m = found.get(epic)
      return { key, epic, found: !!m, name: m?.instrument.name ?? null, currency: m?.instrument.currency ?? null, lotSize: m?.instrument.lotSize ?? null, minSize: m?.dealingRules?.minDealSize?.value ?? null, status: m?.snapshot.marketStatus ?? null }
    }),
  }
}

/** Ferme toutes les positions ouvertes par le robot (pas les autres) et active l'arrêt d'urgence. */
export async function closeAllRobot() {
  await setPaused(true)
  const deals = (await kvGet<Deal[]>(K.deals)) ?? []
  const events: ExecEvent[] = []
  const left: Deal[] = []
  for (const d of deals) {
    try { const r = await closePosition(d.dealId); events.push({ at: new Date().toISOString(), kind: "close", epic: d.epic, size: d.size, fill: r.level, market: d.key.split("|")[0], label: d.key.split("|")[1], text: "fermée (tout fermer)" }) } catch (e) { left.push(d); events.push({ at: new Date().toISOString(), kind: "error", epic: d.epic, text: `fermeture impossible : ${(e as Error).message}` }) }
  }
  await kvPut(K.deals, left)
  await pushLog(events)
  return { closed: deals.length - left.length, left: left.length }
}
