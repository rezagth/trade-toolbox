import "server-only"
import { prisma } from "@/lib/prisma"
import { account, brokerConfig, closePosition, GUARANTEED_STOP, market, openPosition, positions, searchEpics, type CapMarket } from "./broker-capital"
import type { Day } from "./bot-calc"
import { fxRate, K as ROBOT_K, mid, pushLog, toHeld, type ExecEvent } from "./exec"
import { dealRiskPct, minStopDistance, positionSize, riskCheck, US_EQUITY_MARKETS, type Deal } from "./exec-calc"
import { liveR, priceCheck, type ClosedDeal } from "./exec-guard"
import { entrySignal, exitDue, inStockWindow, keyParts, liveDays, STOCK_EXEC_RISK_PCT, STOCK_KIND, STOCK_LABEL, STOCK_MAX_OVER, stockEpic, stockKey, stockSize } from "./exec-stocks-calc"
import { kvGet, kvPut } from "./kv"
import { getBars, mapLimit } from "./market"
import { STOCKS } from "./stocks-paper-calc"

/**
 * Exécution de la stratégie actions (test n° 2, IBS < 0,1 sur 99 actions US) sur le compte démo Capital.com.
 * Un passage par jour de séance, juste avant la clôture de New York (15 h 30 → 15 h 58) : sorties dues, puis entrées.
 * Mêmes garde-fous que le robot : compte démo seulement, arrêt d'urgence et arrêt automatique partagés, verrou par jour,
 * contrôle des prix, stop posé chez le courtier, aucune entrée en retard. Une seule position à la fois par action.
 */
const KS = { deals: "exec:stk:v1:deals", lock: "exec:stk:v1:lock:", run: "exec:stk:v1:run:", closed: "exec:stk:v1:closed", last: "exec:stk:v1:last" }

async function loadLive(symbols: string[]): Promise<Map<string, Day[]>> {
  const res = await mapLimit(symbols, 4, async (s) => {
    try { return [s, liveDays((await getBars(s, "1d")).bars)] as const } catch { return [s, [] as Day[]] as const }
  })
  return new Map(res)
}

export async function runStocksExecution(opts: { force?: boolean } = {}) {
  const cfg = brokerConfig()
  if (!cfg.configured) return { ran: false, reason: cfg.refusedEnv ? "CAPITAL_ENV doit valoir demo" : `non configuré (${cfg.missing.join(", ")})` }
  if ((await kvGet<{ paused: boolean }>(ROBOT_K.paused))?.paused) return { ran: false, reason: "arrêt d'urgence actif" }
  const w = inStockWindow(Date.now())
  if (!w.ok && !opts.force) return { ran: false, reason: "hors fenêtre (15 h 30 → 15 h 58 à New York, jours de semaine)" }
  try {
    await prisma.cacheEntry.create({ data: { key: `${KS.lock}${w.date}`, data: { at: new Date().toISOString() }, expiresAt: new Date("2100-01-01T00:00:00Z") } })
  } catch {
    return { ran: false, reason: `séance du ${w.date} déjà traitée` }
  }

  const events: ExecEvent[] = []
  const at = () => new Date().toISOString()
  let deals = (await kvGet<Deal[]>(KS.deals)) ?? []
  const closedNow: ClosedDeal[] = []
  const record = (d: Deal, exit: number | null, reason: string, estimated: boolean) =>
    closedNow.push({ key: d.key, epic: d.epic, dir: d.dir, size: d.size, fill: d.fill, exit, stopDist: d.stopDist, openedAt: d.openedAt, closedAt: at(), reason, estimated, liveR: liveR(d.dir, d.fill, exit, d.stopDist), modelR: null })
  try {
    const [acct, held0] = await Promise.all([account(), positions()])
    const heldIds = new Set(held0.map(toHeld).map((h) => h.dealId))
    // 1. Positions fermées chez le courtier depuis le dernier passage (stop touché)
    for (const d of deals.filter((x) => !heldIds.has(x.dealId))) {
      const { symbol } = keyParts(d.key)
      events.push({ at: at(), kind: "gone", market: symbol, label: STOCK_LABEL, epic: d.epic, text: "fermée chez le courtier (stop)" })
      record(d, d.fill != null ? d.fill - d.dir * d.stopDist : null, "stop courtier", true)
    }
    deals = deals.filter((x) => heldIds.has(x.dealId))

    const live = await loadLive(STOCKS)
    const loaded = [...live.values()].filter((d) => d.at(-1)?.date === w.date).length
    if (loaded < STOCKS.length / 2) {
      events.push({ at: at(), kind: "error", text: `actions : bougie du jour disponible pour ${loaded} actions sur ${STOCKS.length} seulement, passage annulé` })
      throw new Error("données insuffisantes")
    }

    // 2. Sorties dues aujourd'hui (règle du modèle ou 10 séances)
    for (const d of [...deals]) {
      const { symbol, entryDate } = keyParts(d.key)
      const reason = exitDue(live.get(symbol) ?? [], entryDate, w.date)
      if (!reason) continue
      try {
        const r = await closePosition(d.dealId)
        events.push({ at: at(), kind: "close", market: symbol, label: STOCK_LABEL, epic: d.epic, size: d.size, fill: r.level, text: `fermée avant la clôture (${reason === "règle" ? "cours au-dessus du plus haut de la veille" : "10 séances"})` })
        record(d, r.level, reason, false)
        deals = deals.filter((x) => x.dealId !== d.dealId)
      } catch (e) { events.push({ at: at(), kind: "error", market: symbol, label: STOCK_LABEL, epic: d.epic, text: `fermeture impossible : ${(e as Error).message}` }) }
    }

    // 3. Entrées du jour (pas pendant l'arrêt automatique ; une seule position à la fois par action)
    const halted = (await kvGet<{ active: boolean }>(ROBOT_K.halt))?.active
    const holding = new Set(deals.map((d) => keyParts(d.key).symbol))
    const signals = STOCKS.flatMap((s) => { const g = entrySignal(live.get(s) ?? [], w.date); return g && !holding.has(s) ? [{ symbol: s, ...g }] : [] })
    // Plafonds de risque partagés avec le robot (voir exec-calc : 10 % au total, 7 % sur les actions américaines)
    const bal = acct.balance.balance
    const robotDeals = ((await kvGet<Deal[]>(ROBOT_K.deals)) ?? []).filter((d) => heldIds.has(d.dealId))
    const openRisk = [
      ...robotDeals.map((d) => ({ riskPct: dealRiskPct(d.riskAcct, bal), us: US_EQUITY_MARKETS.has(d.key.split("|")[0]) })),
      ...deals.map((d) => ({ riskPct: dealRiskPct(d.riskAcct, bal), us: true })),
    ]
    for (const g of signals) {
      if (halted) { events.push({ at: at(), kind: "skip", market: g.symbol, label: STOCK_LABEL, text: "non ouverte : arrêt automatique actif" }); continue }
      const epic = stockEpic(g.symbol)
      try {
        const m: CapMarket = await market(epic)
        if (m.snapshot.marketStatus && m.snapshot.marketStatus !== "TRADEABLE") { events.push({ at: at(), kind: "skip", market: g.symbol, label: STOCK_LABEL, epic, text: `marché fermé (${m.snapshot.marketStatus})` }); continue }
        const cfd = mid(m)
        const bad = priceCheck(g.entry, cfd)
        if (bad) { events.push({ at: at(), kind: "error", market: g.symbol, label: STOCK_LABEL, epic, text: `ordre bloqué par le contrôle des prix : ${bad}` }); continue }
        let stopDist = g.stopDist * (cfd / g.entry)
        const minDist = minStopDistance(m.dealingRules, cfd, GUARANTEED_STOP)
        const widened = stopDist < minDist
        if (widened) stopDist = minDist
        const fx = await fxRate(m.instrument.currency ?? "", acct.currency)
        if (fx == null) throw new Error(`change ${m.instrument.currency}/${acct.currency} introuvable`)
        const minSize = m.dealingRules?.minDealSize?.value ?? 1
        const raw = positionSize({ balance: acct.balance.balance, riskPct: STOCK_EXEC_RISK_PCT, stopDist, lotSize: m.instrument.lotSize, fx, minSize, step: m.dealingRules?.minSizeIncrement?.value })
        const sz = stockSize(raw, minSize)
        const rc = sz ? riskCheck(openRisk, { riskPct: (sz.riskAcct / bal) * 100, us: true }) : null
        if (rc && !rc.ok) { events.push({ at: at(), kind: "skip", market: g.symbol, label: STOCK_LABEL, epic, text: `non ouverte : ${rc.reason}` }); continue }
        if (!sz) { events.push({ at: at(), kind: "skip", market: g.symbol, label: STOCK_LABEL, epic, text: `taille minimale trop risquée (${raw ? raw.minRisk.toFixed(2) : "?"} ${acct.currency} au stop, plus de ${STOCK_MAX_OVER} fois les ${((acct.balance.balance * STOCK_EXEC_RISK_PCT) / 100).toFixed(2)} visés)` }); continue }
        const o = await openPosition(epic, "BUY", sz.size, +stopDist.toPrecision(6))
        const size = o.size && o.size > 0 ? o.size : sz.size
        const riskAcct = sz.riskAcct * (size / sz.size) // taille réellement ouverte par le courtier
        deals.push({ key: stockKey(g.symbol, w.date), dealId: o.dealId, epic, dir: 1, size, fill: o.level, stopDist, entryModel: g.entry, openedAt: at(), kind: STOCK_KIND, riskAcct })
        openRisk.push({ riskPct: (riskAcct / bal) * 100, us: true })
        const notes = [GUARANTEED_STOP && "stop garanti", widened && "élargi au minimum de Capital.com", sz.atMin && `taille minimale : ${riskAcct.toFixed(2)} ${acct.currency} risqués au lieu de ${((acct.balance.balance * STOCK_EXEC_RISK_PCT) / 100).toFixed(2)}`].filter(Boolean).join(", ")
        events.push({ at: at(), kind: "open", market: g.symbol, label: STOCK_LABEL, epic, size, fill: o.level, riskAcct, text: `achat ouvert (IBS ${g.ibs.toFixed(2)}), stop à ${stopDist.toPrecision(5)}${notes ? ` (${notes})` : ""}` })
      } catch (e) { events.push({ at: at(), kind: "error", market: g.symbol, label: STOCK_LABEL, epic, text: `ouverture impossible : ${(e as Error).message}` }) }
    }
    if (!events.length) events.push({ at: at(), kind: "info", label: STOCK_LABEL, text: `actions, séance du ${w.date} : rien à faire` })
  } catch (e) {
    if ((e as Error).message !== "données insuffisantes") events.push({ at: at(), kind: "error", label: STOCK_LABEL, text: (e as Error).message })
  }
  await kvPut(KS.deals, deals)
  if (closedNow.length) await kvPut(KS.closed, [...closedNow.reverse(), ...((await kvGet<ClosedDeal[]>(KS.closed)) ?? [])].slice(0, 3000))
  const summary = { date: w.date, at: at(), opened: events.filter((e) => e.kind === "open").length, closed: events.filter((e) => e.kind === "close").length, skipped: events.filter((e) => e.kind === "skip").length, errors: events.filter((e) => e.kind === "error").length }
  await kvPut(`${KS.run}${w.date}`, { ...summary, events })
  await kvPut(KS.last, summary)
  await pushLog(events)
  return { ran: true, ...summary }
}

/** État pour l'écran BOT. */
export async function getStocksExec() {
  const [deals, closed, last] = await Promise.all([kvGet<Deal[]>(KS.deals), kvGet<ClosedDeal[]>(KS.closed), kvGet<{ date: string; at: string; opened: number; closed: number; skipped: number; errors: number }>(KS.last)])
  const c = closed ?? []
  const withR = c.filter((x) => x.liveR != null)
  return {
    riskPct: STOCK_EXEC_RISK_PCT,
    maxOver: STOCK_MAX_OVER,
    deals: deals ?? [],
    last: last ?? null,
    closed: c.slice(0, 30),
    live: { trades: withR.length, totalR: withR.reduce((s, x) => s + x.liveR!, 0), exp: withR.length ? withR.reduce((s, x) => s + x.liveR!, 0) / withR.length : null },
  }
}

/** Contrôle sans ordre : les 99 actions existent-elles chez Capital.com, et la taille minimale tient-elle dans le risque visé ? */
export async function checkStocks() {
  const acct = await account()
  const target = (acct.balance.balance * STOCK_EXEC_RISK_PCT) / 100
  const epics = STOCKS.map(stockEpic)
  const found = new Map<string, CapMarket>()
  for (let i = 0; i < epics.length; i += 40) for (const m of await searchEpics(epics.slice(i, i + 40)).catch(() => [])) found.set(m.instrument.epic, m)
  const live = await loadLive(STOCKS)
  const fxCache = new Map<string, number | null>()
  const rows = await mapLimit(STOCKS, 4, async (s) => {
    const m = found.get(stockEpic(s))
    const days = live.get(s) ?? []
    const last = days.at(-1)
    if (!m) return { symbol: s, epic: stockEpic(s), found: false, name: null as string | null, minSize: null as number | null, riskAtMin: null as number | null, tradable: false, atMin: false }
    const cur = m.instrument.currency ?? ""
    if (!fxCache.has(cur)) fxCache.set(cur, await fxRate(cur, acct.currency))
    const fx = fxCache.get(cur)
    const atrDays = days.slice(-11)
    const atr = atrDays.length > 1 ? atrDays.slice(1).reduce((t, d, i) => t + Math.max(d.h - d.l, Math.abs(d.h - atrDays[i].c), Math.abs(d.l - atrDays[i].c)), 0) / (atrDays.length - 1) : null
    const minSize = m.dealingRules?.minDealSize?.value ?? 1
    const lot = m.instrument.lotSize && m.instrument.lotSize > 0 ? m.instrument.lotSize : 1
    const riskAtMin = atr != null && fx != null && last ? minSize * lot * 2 * atr * (mid(m) / last.c) * fx : null
    return { symbol: s, epic: stockEpic(s), found: true, name: m.instrument.name ?? null, minSize, riskAtMin, tradable: riskAtMin != null && riskAtMin <= target * STOCK_MAX_OVER, atMin: riskAtMin != null && riskAtMin > target && riskAtMin <= target * STOCK_MAX_OVER }
  })
  return { account: { currency: acct.currency, balance: acct.balance.balance }, riskPct: STOCK_EXEC_RISK_PCT, target, maxOver: STOCK_MAX_OVER, atMin: rows.filter((r) => r.atMin).length, found: rows.filter((r) => r.found).length, tradable: rows.filter((r) => r.tradable).length, rows }
}

/** Fermeture de toutes les positions actions (bouton « tout fermer » de l'écran BOT). */
export async function closeAllStocks() {
  const deals = (await kvGet<Deal[]>(KS.deals)) ?? []
  const events: ExecEvent[] = []
  const left: Deal[] = []
  for (const d of deals) {
    const { symbol } = keyParts(d.key)
    try { const r = await closePosition(d.dealId); events.push({ at: new Date().toISOString(), kind: "close", market: symbol, label: STOCK_LABEL, epic: d.epic, size: d.size, fill: r.level, text: "fermée (tout fermer)" }) } catch (e) { left.push(d); events.push({ at: new Date().toISOString(), kind: "error", market: symbol, label: STOCK_LABEL, epic: d.epic, text: `fermeture impossible : ${(e as Error).message}` }) }
  }
  await kvPut(KS.deals, left)
  await pushLog(events)
  return { closed: deals.length - left.length, left: left.length }
}
