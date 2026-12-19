import "server-only"
import { prisma } from "@/lib/prisma"
import { computeBot, getBot } from "./bot"
import { sessionEnd } from "./bot-calc"
import { account, brokerConfig, closePosition, GUARANTEED_STOP, market, openPosition, positions, searchEpics, transactions, updateStop, type CapAccount, type CapMarket, type CapPosition, type CapTransaction } from "./broker-capital"
import { CAPITAL_EPICS, dealRiskPct, isPaperOnly, riskCheck, US_EQUITY_MARKETS, cfdStopDistance, clampStopLevel, decisionFor, drawdownR, feeBreakdown, HALT_R, inWindow, minStopDistance, planExecution, positionSize, retryCandidates, RISK_PCT, slippageR, tradeKey, type Deal, type HeldPos, type RobotPos } from "./exec-calc"
import { backfillInitialRisk, exposureByCurrency, initialRiskExposure, liveR, liveVsModel, monthlyReport, priceCheck, reconcile, type ClosedDeal, type Issue } from "./exec-guard"
import { kvGet, kvPut } from "./kv"
import { sendTelegram } from "./notify"
import { getQuotes } from "./market"

/**
 * Exécution du robot sur le compte démo Capital.com, une fois par soir de séance, après la clôture de New York.
 * Garde-fous : compte démo seulement, arrêt d'urgence, un seul passage par soir (verrou en base), aucune entrée en retard,
 * stop toujours posé chez le courtier. Les règles du robot ne changent pas : il exécute ce que le test sans argent calcule.
 */
export const K = { deals: "exec:v1:deals", known: "exec:v1:known", paused: "exec:v1:paused", log: "exec:v1:log", run: "exec:v1:run:", lock: "exec:v1:lock:", peak: "exec:v1:peak", halt: "exec:v1:halt", closed: "exec:v1:closed", recon: "exec:v1:recon" }

type Halt = { active: boolean; at: string; ddR: number; peak: number; equity: number }
const equityOf = (a: CapAccount) => a.balance.balance + (a.balance.profitLoss ?? 0)

export type ExecEvent = { at: string; kind: "open" | "close" | "gone" | "missed" | "skip" | "trail" | "error" | "info"; market?: string; label?: string; epic?: string; size?: number; fill?: number | null; slipR?: number | null; riskAcct?: number; text: string }

export async function pushLog(events: ExecEvent[]) {
  if (!events.length) return
  const old = (await kvGet<ExecEvent[]>(K.log)) ?? []
  await kvPut(K.log, [...events.reverse(), ...old].slice(0, 300))
}

/** Change d'une devise vers une autre à partir des cours du terminal (1 si même devise). */
export async function fxRate(from: string, to: string): Promise<number | null> {
  if (!from || !to || from === to) return 1
  const [direct, inverse] = await getQuotes([`${from}${to}`, `${to}${from}`]).catch(() => [])
  if (direct?.price) return direct.price
  if (inverse?.price) return 1 / inverse.price
  return null
}

export const toHeld = (p: CapPosition): HeldPos => ({ dealId: p.position.dealId, epic: p.market.epic, dir: p.position.direction === "BUY" ? 1 : -1, size: p.position.size, level: p.position.level, stopLevel: p.position.stopLevel ?? null })
export const mid = (m: CapMarket) => (m.snapshot.bid + m.snapshot.offer) / 2

type OpenCtx = { acct: CapAccount; getMarket: (epic: string) => Promise<CapMarket>; modelClose: Record<string, number>; at: () => string }

/**
 * Ouvre une position du robot chez le courtier, au risque de RISK_PCT % du solde, stop garanti posé.
 * - normal (`late` faux) : même distance de stop que le modèle, transposée au prix du CFD ;
 * - rattrapage (`late` vrai) : même NIVEAU de stop que le modèle (la sortie du robot reste la même), distance mesurée
 *   depuis le prix actuel ; ignorée si le prix a déjà dépassé ce stop.
 * Un stop plus serré que le minimum de Capital.com est élargi à ce minimum (la taille est calculée dessus : le risque en
 * euros ne change pas) et c'est écrit dans le journal.
 */
async function openRobotPos(r: RobotPos, ctx: OpenCtx, late: boolean): Promise<{ deal?: Deal; event: ExecEvent }> {
  const { acct, getMarket, modelClose, at } = ctx
  const epic = CAPITAL_EPICS[r.market]
  try {
    if (!epic) throw new Error("marché sans correspondance chez Capital.com")
    const m = await getMarket(epic)
    if (m.snapshot.marketStatus && m.snapshot.marketStatus !== "TRADEABLE") return { event: { at: at(), kind: "skip", market: r.market, label: r.label, epic, text: `marché fermé (${m.snapshot.marketStatus})` } }
    const cfd = mid(m), ratio = modelClose[r.market] > 0 ? cfd / modelClose[r.market] : 1
    const bad = priceCheck(modelClose[r.market], cfd)
    if (bad) return { event: { at: at(), kind: "error", market: r.market, label: r.label, epic, text: `ordre bloqué par le contrôle des prix : ${bad}` } }
    let stopDist: number
    if (late) {
      const level = r.stop * ratio
      if (r.dir === 1 ? cfd <= level : cfd >= level) return { event: { at: at(), kind: "skip", market: r.market, label: r.label, epic, text: "rattrapage : le prix a déjà dépassé le stop du modèle" } }
      stopDist = Math.abs(cfd - level)
    } else stopDist = cfdStopDistance(r.entry, r.stop, modelClose[r.market], cfd)
    const minDist = minStopDistance(m.dealingRules, cfd, GUARANTEED_STOP)
    const widened = stopDist < minDist
    if (widened) stopDist = minDist
    const fx = await fxRate(m.instrument.currency ?? "", acct.currency)
    if (fx == null) throw new Error(`change ${m.instrument.currency}/${acct.currency} introuvable`)
    const sz = positionSize({ balance: acct.balance.balance, riskPct: RISK_PCT, stopDist, lotSize: m.instrument.lotSize, fx, minSize: m.dealingRules?.minDealSize?.value ?? 0.01, step: m.dealingRules?.minSizeIncrement?.value })
    if (!sz || sz.tooSmall) return { event: { at: at(), kind: "skip", market: r.market, label: r.label, epic, text: `taille minimale trop risquée (${sz ? sz.minRisk.toFixed(2) : "?"} ${acct.currency} au stop)` } }
    const o = await openPosition(epic, r.dir === 1 ? "BUY" : "SELL", sz.size, +stopDist.toPrecision(6))
    const slip = o.level != null ? slippageR(r.dir, o.level, r.entry, Math.abs(r.entry - r.stop), ratio) : null
    const size = o.size && o.size > 0 ? o.size : sz.size // taille réellement ouverte par le courtier
    const riskAcct = sz.riskAcct * (size / sz.size)
    const deal: Deal = { key: r.key, dealId: o.dealId, epic, dir: r.dir, size, fill: o.level, stopDist, entryModel: r.entry, openedAt: at(), kind: r.kind, riskAcct }
    const notes = [GUARANTEED_STOP && "stop garanti", widened && "élargi au minimum de Capital.com", late && `rattrapage de l'entrée du ${r.entryDate}`].filter(Boolean).join(", ")
    return { deal, event: { at: at(), kind: "open", market: r.market, label: r.label, epic, size, fill: o.level, slipR: late ? null : slip, riskAcct, text: `${r.dir === 1 ? "achat" : "vente"} ouvert, stop à ${stopDist.toPrecision(5)} points${notes ? ` (${notes})` : ""}` } }
  } catch (e) { return { event: { at: at(), kind: "error", market: r.market, label: r.label, epic, text: `ouverture impossible : ${(e as Error).message}` } } }
}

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
  const closedNow: ClosedDeal[] = []
  const modelR = new Map(bot.closed.map((t) => [tradeKey(t), t.r]))
  const record = (deal: Deal, exit: number | null, reason: string, estimated: boolean) =>
    closedNow.push({ key: deal.key, epic: deal.epic, dir: deal.dir, size: deal.size, fill: deal.fill, exit, stopDist: deal.stopDist, openedAt: deal.openedAt, closedAt: at(), reason, estimated, liveR: liveR(deal.dir, deal.fill, exit, deal.stopDist), modelR: modelR.get(deal.key) ?? null })
  try {
    const [acct, held0] = await Promise.all([account(), positions()])
    const held: HeldPos[] = held0.map(toHeld)
    const robot: RobotPos[] = bot.open.map((t) => ({ key: tradeKey(t), market: t.market, label: t.label, kind: t.kind, dir: t.dir, entryDate: t.entryDate, entry: t.entry, stop: t.stop }))
    const plan = planExecution(bot.asOf, robot, deals, held, known)
    const modelClose = Object.fromEntries(bot.markets.map((m) => [m.key, m.lastClose ?? 0]))

    for (const { deal, reason } of plan.close) {
      try {
        const r = await closePosition(deal.dealId)
        events.push({ at: at(), kind: "close", market: deal.key.split("|")[0], label: deal.key.split("|")[1], epic: deal.epic, size: deal.size, fill: r.level, text: `fermée (${reason})` })
        record(deal, r.level, reason, false)
        deals = deals.filter((d) => d.dealId !== deal.dealId)
      } catch (e) { events.push({ at: at(), kind: "error", epic: deal.epic, text: `fermeture impossible : ${(e as Error).message}` }) }
    }
    for (const { deal, robotStillOpen } of plan.gone) {
      events.push({ at: at(), kind: "gone", market: deal.key.split("|")[0], label: deal.key.split("|")[1], epic: deal.epic, text: robotStillOpen ? "stop touché chez le courtier alors que le robot garde la position (écart de prix entre CFD et modèle)" : "fermée chez le courtier (stop)" })
      // Prix de sortie inconnu ici : estimé au stop posé à l'ouverture (exact pour un stop garanti non déplacé).
      record(deal, deal.fill != null ? deal.fill - deal.dir * deal.stopDist : null, robotStillOpen ? "stop courtier (modèle encore en position)" : "stop courtier", true)
      deals = deals.filter((d) => d.dealId !== deal.dealId)
    }
    for (const r of plan.missed) {
      known.add(r.key)
      events.push({ at: at(), kind: "missed", market: r.market, label: r.label, text: `entrée du ${r.entryDate} non passée à temps : pas d'entrée en retard` })
    }
    // Arrêt automatique : si le compte a baissé de HALT_R depuis son plus haut, plus aucune nouvelle position.
    // Les positions déjà ouvertes restent gérées (sorties par règle, stop suiveur) et gardent leur stop garanti.
    const equity = equityOf(acct)
    const peak0 = (await kvGet<{ equity: number; at: string }>(K.peak))?.equity ?? 0
    if (equity > peak0) await kvPut(K.peak, { equity, at: at() })
    let halt = await kvGet<Halt>(K.halt)
    const dd = drawdownR(Math.max(peak0, equity), equity)
    if (!halt?.active && dd >= HALT_R) {
      halt = { active: true, at: at(), ddR: dd, peak: Math.max(peak0, equity), equity }
      await kvPut(K.halt, halt)
      const text = `arrêt automatique : le compte démo a baissé de ${dd.toFixed(1)} R depuis son plus haut (seuil ${HALT_R} R). Plus aucune nouvelle position ; les positions ouvertes restent gérées.`
      events.push({ at: at(), kind: "info", text })
      await sendTelegram(`Robot Capital.com (démo) — ${text}`).catch(() => {})
    }
    const mkts = new Map<string, CapMarket>()
    const getMarket = async (epic: string) => { if (!mkts.has(epic)) mkts.set(epic, await market(epic)); return mkts.get(epic)! }
    // Plafonds de risque : positions du robot encore ouvertes + positions de la stratégie actions (toutes « actions US »)
    const stockDeals = (await kvGet<Deal[]>("exec:stk:v1:deals")) ?? []
    const bal = acct.balance.balance
    const openRisk = [
      ...deals.filter((d) => held.some((h) => h.dealId === d.dealId)).map((d) => ({ riskPct: dealRiskPct(d.riskAcct, bal), us: US_EQUITY_MARKETS.has(d.key.split("|")[0]) })),
      ...stockDeals.map((d) => ({ riskPct: dealRiskPct(d.riskAcct, bal), us: true })),
    ]
    for (const r of plan.open) {
      known.add(r.key)
      if (isPaperOnly(r.market)) { events.push({ at: at(), kind: "skip", market: r.market, label: r.label, text: "règle forex : suivie sans argent, aucun ordre (décision du 19/12/2026)" }); continue }
      if (halt?.active) { events.push({ at: at(), kind: "skip", market: r.market, label: r.label, text: "non ouverte : arrêt automatique actif" }); continue }
      const add = { riskPct: RISK_PCT, us: US_EQUITY_MARKETS.has(r.market) }
      const rc = riskCheck(openRisk, add)
      if (!rc.ok) { events.push({ at: at(), kind: "skip", market: r.market, label: r.label, text: `non ouverte : ${rc.reason}` }); continue }
      const res = await openRobotPos(r, { acct, getMarket, modelClose, at }, false)
      if (res.deal) { deals.push(res.deal); openRisk.push({ riskPct: dealRiskPct(res.deal.riskAcct, bal), us: add.us }) }
      events.push(res.event)
    }
    for (const { deal, robot: r } of plan.trail) {
      try {
        const m = await getMarket(deal.epic)
        const ratio = modelClose[r.market] > 0 ? mid(m) / modelClose[r.market] : 1
        const level = +clampStopLevel(deal.dir, r.stop * ratio, deal.dir === 1 ? m.snapshot.bid : m.snapshot.offer, minStopDistance(m.dealingRules, mid(m), GUARANTEED_STOP)).toPrecision(6)
        const cur = held.find((h) => h.dealId === deal.dealId)?.stopLevel
        if (cur != null && (deal.dir === 1 ? level <= cur : level >= cur)) continue
        await updateStop(deal.dealId, level)
        events.push({ at: at(), kind: "trail", market: r.market, label: r.label, epic: deal.epic, text: `stop suiveur remonté à ${level}` })
      } catch (e) { events.push({ at: at(), kind: "error", epic: deal.epic, text: `stop suiveur non mis à jour : ${(e as Error).message}` }) }
    }
    if (!events.length) events.push({ at: at(), kind: "info", text: `soir du ${bot.asOf} : rien à faire` })
    // Rapprochement après les ordres : ce qui est ouvert chez le courtier doit correspondre au modèle.
    try {
      const after = (await positions()).map(toHeld)
      const issues = reconcile(deals, after, new Set(robot.map((x) => x.key)), new Set(Object.values(CAPITAL_EPICS)))
      for (const i of issues) {
        // Taille : le courtier fait foi ; le robot corrige son enregistrement (ex. taille arrondie au pas du marché).
        const sz = i.text.match(/^taille ([\d.]+) chez le courtier/)
        if (sz && i.key) { deals = deals.map((d) => (d.key === i.key ? { ...d, size: Number(sz[1]), riskAcct: d.riskAcct == null || !(d.size > 0) ? d.riskAcct : d.riskAcct * Number(sz[1]) / d.size } : d)); events.push({ at: at(), kind: "info", epic: i.epic, text: `contrôle : taille enregistrée alignée sur celle du courtier (${sz[1]})` }); continue }
        if (i.fix) {
          try { await updateStop(i.fix.dealId, i.fix.stopLevel); events.push({ at: at(), kind: "trail", epic: i.epic, text: `contrôle : stop manquant reposé à ${i.fix.stopLevel}` }); continue }
          catch (e) { events.push({ at: at(), kind: "error", epic: i.epic, text: `contrôle : ${i.text}, et le stop n'a pas pu être reposé (${(e as Error).message})` }); continue }
        }
        events.push({ at: at(), kind: i.level === "error" ? "error" : "info", epic: i.epic, text: `contrôle : ${i.text}` })
      }
      await kvPut(K.recon, { at: at(), asOf: bot.asOf, issues: issues.filter((i) => !i.fix && !i.text.startsWith("taille ")) })
    } catch (e) { events.push({ at: at(), kind: "error", text: `contrôle modèle / courtier impossible : ${(e as Error).message}` }) }
  } catch (e) {
    events.push({ at: at(), kind: "error", text: (e as Error).message })
  }
  await kvPut(K.deals, deals)
  await kvPut(K.known, [...known].slice(-3000))
  if (closedNow.length) await kvPut(K.closed, [...closedNow.reverse(), ...((await kvGet<ClosedDeal[]>(K.closed)) ?? [])].slice(0, 2000))
  await kvPut(`${K.run}${bot.asOf}`, { asOf: bot.asOf, at: new Date().toISOString(), events })
  await pushLog(events)
  return { ran: true, asOf: bot.asOf, events: events.length, errors: events.filter((e) => e.kind === "error").length }
}

/**
 * Rattrapage, déclenché à la main depuis l'écran BOT : rouvre les positions que le robot tient encore et dont l'ouverture
 * a été refusée par Capital.com le soir de leur entrée (par exemple stop garanti manquant). Entrée en retard assumée et
 * écrite dans le journal ; même niveau de stop que le modèle et même risque par trade. Rien n'est ouvert deux fois.
 */
export async function retryFailed() {
  const cfg = brokerConfig()
  if (!cfg.configured) throw new Error("exécution non configurée")
  if ((await kvGet<{ paused: boolean }>(K.paused))?.paused) throw new Error("arrêt d'urgence actif : réactive l'exécution d'abord")
  if ((await kvGet<Halt>(K.halt))?.active) throw new Error("arrêt automatique actif : réarme-le d'abord")
  const bot = await computeBot()
  let deals = (await kvGet<Deal[]>(K.deals)) ?? []
  const robot: RobotPos[] = bot.open.map((t) => ({ key: tradeKey(t), market: t.market, label: t.label, kind: t.kind, dir: t.dir, entryDate: t.entryDate, entry: t.entry, stop: t.stop }))
  const failed = new Set<string>()
  for (const date of new Set(robot.map((r) => r.entryDate))) {
    const run = await kvGet<{ events: ExecEvent[] }>(`${K.run}${date}`)
    for (const e of run?.events ?? []) if (e.kind === "error" && e.market && e.label && e.text.startsWith("ouverture impossible")) failed.add(tradeKey({ market: e.market, label: e.label, entryDate: date }))
  }
  const todo = retryCandidates(robot, deals, failed).filter((r) => !isPaperOnly(r.market))
  const events: ExecEvent[] = []
  const at = () => new Date().toISOString()
  if (todo.length) {
    const acct = await account()
    const mkts = new Map<string, CapMarket>()
    const getMarket = async (epic: string) => { if (!mkts.has(epic)) mkts.set(epic, await market(epic)); return mkts.get(epic)! }
    const modelClose = Object.fromEntries(bot.markets.map((m) => [m.key, m.lastClose ?? 0]))
    for (const r of todo) {
      const res = await openRobotPos(r, { acct, getMarket, modelClose, at }, true)
      if (res.deal) { deals = [...deals, res.deal]; await kvPut(K.deals, deals) }
      events.push(res.event)
    }
  } else events.push({ at: at(), kind: "info", text: "rattrapage : aucune position refusée que le robot tienne encore" })
  await pushLog(events)
  return { candidates: todo.length, opened: events.filter((e) => e.kind === "open").length, events }
}

/** État pour l'écran BOT : configuration, arrêt d'urgence, compte démo, positions du robot et du courtier, journal. */
export async function getExecStatus() {
  const cfg = brokerConfig()
  const bot = await getBot().catch(() => null)
  const [paused, deals, log, halt, peakRec, closed, lastRun] = await Promise.all([kvGet<{ paused: boolean; at: string }>(K.paused), kvGet<Deal[]>(K.deals), kvGet<ExecEvent[]>(K.log), kvGet<Halt>(K.halt), kvGet<{ equity: number; at: string }>(K.peak), kvGet<ClosedDeal[]>(K.closed), bot?.asOf ? kvGet<{ at: string }>(`${K.run}${bot.asOf}`) : Promise.resolve(null)])
  let issues: Issue[] | null = null
  let broker: { balance: number; available: number; currency: string; positions: { dealId: string; epic: string; dir: 1 | -1; size: number; level: number; stopLevel: number | null; guaranteed: boolean | null; upl: number | null; robot: boolean }[] } | null = null
  let brokerError: string | null = null
  let ddR: number | null = null
  if (cfg.configured) {
    try {
      const [a, p] = await Promise.all([account(), positions()])
      const eq = equityOf(a)
      ddR = drawdownR(Math.max(peakRec?.equity ?? 0, eq), eq)
      if (bot) issues = reconcile(deals ?? [], p.map(toHeld), new Set(bot.open.map((t) => tradeKey(t))), new Set(Object.values(CAPITAL_EPICS)))
      // Positions ouvertes par la stratégie actions (exec-stocks.ts) : comptées comme positions gérées, pas manuelles.
      const ids = new Set([...(deals ?? []), ...((await kvGet<Deal[]>("exec:stk:v1:deals")) ?? [])].map((d) => d.dealId))
      broker = { balance: a.balance.balance, available: a.balance.available, currency: a.currency, positions: p.map((x) => ({ dealId: x.position.dealId, epic: x.market.epic, dir: x.position.direction === "BUY" ? 1 : -1, size: x.position.size, level: x.position.level, stopLevel: x.position.stopLevel ?? null, guaranteed: x.position.guaranteedStop ?? null, upl: x.position.upl ?? null, robot: ids.has(x.position.dealId) })) }
    } catch (e) { brokerError = (e as Error).message }
  }
  // Frais réels depuis la première ouverture du robot (lecture seule ; une erreur ici n'empêche pas l'affichage)
  let fees: (ReturnType<typeof feeBreakdown> & { from: string }) | null = null
  let feesError: string | null = null
  const first = (log ?? []).filter((e) => e.kind === "open").map((e) => e.at).sort()[0]
  if (cfg.configured && first) {
    try { fees = { from: first, ...feeBreakdown(await transactions(new Date(Date.parse(first) - 3_600_000).toISOString(), new Date().toISOString())) } } catch (e) { feesError = (e as Error).message }
  }
  const opens = (log ?? []).filter((e) => e.kind === "open" && e.slipR != null)
  const slip = opens.length ? opens.reduce((s, e) => s + e.slipR!, 0) / opens.length : null
  const openRisk = initialRiskExposure(backfillInitialRisk(deals ?? [], log ?? []))
  return { config: cfg, paused: !!paused?.paused, pausedAt: paused?.at ?? null, riskPct: RISK_PCT, deals: deals ?? [], broker, brokerError, log: (log ?? []).slice(0, 60), slippage: { avgR: slip, n: opens.length }, epics: CAPITAL_EPICS, fees, feesError, issues, heartbeat: heartbeat(bot?.asOf ?? null, lastRun, !!paused?.paused), openRisk, exposure: exposureByCurrency((deals ?? []).map((d) => ({ market: d.key.split("|")[0], dir: d.dir }))), live: { ...liveVsModel(closed ?? []), recent: (closed ?? []).slice(0, 20) }, halt: halt?.active ? halt : null, haltR: HALT_R, ddR, peak: peakRec?.equity ?? null }
}

/** Rapport mensuel du test démo (résultats modèle et réels, frais, écart d'exécution) et verdict de la règle de décision. */
export async function getMonthlyReport() {
  const [bot, closed, log] = await Promise.all([getBot(), kvGet<ClosedDeal[]>(K.closed), kvGet<ExecEvent[]>(K.log)])
  const opens = (log ?? []).filter((e) => e.kind === "open")
  const first = opens.map((e) => e.at).sort()[0]
  let tx: CapTransaction[] = []
  let txError: string | null = null
  if (brokerConfig().configured && first) {
    try { tx = await transactions(new Date(Date.parse(first) - 3_600_000).toISOString(), new Date().toISOString()) } catch (e) { txError = (e as Error).message }
  }
  const model = bot.closed.map((t) => ({ exitDate: t.exitDate, r: t.r }))
  const rows = monthlyReport(model, closed ?? [], opens, tx, (t) => feeBreakdown(t))
  return { start: bot.start?.date ?? null, asOf: bot.asOf, rows, total: { trades: bot.forward.trades, exp: bot.forward.exp, total: bot.forward.total }, decision: decisionFor(bot.forward.trades, bot.forward.exp), live: liveVsModel(closed ?? []), txError }
}

/** Passage du soir : fait, attendu, ou manqué (fenêtre close sans trace de passage). */
function heartbeat(asOf: string | null, run: { at: string } | null, paused: boolean): { state: "ok" | "attente" | "manqué" | "arrêt"; asOf: string | null; at: string | null } {
  if (!asOf) return { state: "attente", asOf, at: null }
  if (run) return { state: "ok", asOf, at: run.at }
  if (paused) return { state: "arrêt", asOf, at: null }
  const w = inWindow(sessionEnd(asOf), asOf, Date.now())
  return { state: Date.now() > w.to ? "manqué" : "attente", asOf, at: null }
}

/** Réarme l'arrêt automatique (décision de l'utilisateur) : le plus haut repart du niveau actuel du compte. */
export async function rearmHalt() {
  const a = await account()
  await kvPut(K.peak, { equity: equityOf(a), at: new Date().toISOString() })
  await kvPut(K.halt, { active: false, at: new Date().toISOString(), ddR: 0, peak: equityOf(a), equity: equityOf(a) })
  await pushLog([{ at: new Date().toISOString(), kind: "info", text: "arrêt automatique réarmé : le plus haut repart du solde actuel" }])
  return { ok: true }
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
