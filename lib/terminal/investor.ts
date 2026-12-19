import "server-only"
import { account, brokerConfig } from "./broker-capital"
import { getCryptoPaper } from "./crypto-paper"
import { K, type ExecEvent } from "./exec"
import { RISK_PCT } from "./exec-calc"
import { liveVsModel, type ClosedDeal } from "./exec-guard"
import { correlation, equityStats, monthsBetween, stageLights, tradeStats, type EqPoint } from "./investor-calc"
import { kvGet, kvList, kvPut } from "./kv"
import { sendTelegram } from "./notify"

/**
 * Fiche investisseur du compte démo : valeur du compte relevée une fois par jour (tâche planifiée), trades réellement fermés
 * (robot et stratégie actions), feux d'étape du plan, et bilan mensuel envoyé sur Telegram. Ne passe et ne change aucun ordre.
 */
const EQ = "inv:v1:eq:", REVIEW = "inv:v1:review:"
const today = () => new Date().toISOString().slice(0, 10)

/** Relevé quotidien de la valeur du compte (solde + résultat latent), une fois par jour UTC. */
export async function snapshotEquity(): Promise<{ recorded: boolean; date: string; equity?: number; reason?: string }> {
  const d = today()
  if (!brokerConfig().configured) return { recorded: false, date: d, reason: "exécution non configurée" }
  if (await kvGet(`${EQ}${d}`)) return { recorded: false, date: d }
  const a = await account()
  const equity = a.balance.balance + (a.balance.profitLoss ?? 0)
  await kvPut(`${EQ}${d}`, { date: d, equity, balance: a.balance.balance, currency: a.currency, at: new Date().toISOString() })
  return { recorded: true, date: d, equity }
}

export async function getInvestorSheet() {
  const [eqRows, robotClosed, stockClosed, log, crypto] = await Promise.all([
    kvList<EqPoint & { balance: number; currency: string }>(EQ),
    kvGet<ClosedDeal[]>(K.closed), kvGet<ClosedDeal[]>("exec:stk:v1:closed"), kvGet<ExecEvent[]>(K.log),
    getCryptoPaper().catch(() => null),
  ])
  const points = eqRows.map((r) => r.data)
  const eq = equityStats(points)
  const robot = robotClosed ?? [], stocks = stockClosed ?? []
  const firstOpen = (log ?? []).filter((e) => e.kind === "open").map((e) => e.at).sort()[0] ?? null
  const lvm = liveVsModel(robot)
  const tRobot = tradeStats(robot), tStocks = tradeStats(stocks), tAll = tradeStats([...robot, ...stocks])
  // Corrélation : rendements journaliers du compte contre ceux du panier crypto (test sans argent)
  const p = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const eqRets = p.slice(1).map((x, i) => ({ date: x.date, r: x.equity / p[i].equity - 1 }))
  const corr = crypto?.series ? correlation(eqRets, crypto.series) : { corr: null, days: 0 }
  const monthsLive = firstOpen ? monthsBetween(firstOpen, new Date().toISOString()) : null
  const lights = stageLights({
    monthsLive, trades: tRobot.n, exp: tRobot.exp, gap: lvm.gap, compared: lvm.compared,
    sharpe: eq.sharpe, maxDD: eq.maxDD, calmar: eq.calmar, monthsPositive: eq.monthsPositive, monthsCount: eq.months.length, cryptoCorr: corr.corr,
  })
  return {
    asOf: new Date().toISOString(), currency: eqRows.at(-1)?.data.currency ?? "EUR", riskPct: RISK_PCT, firstOpen, monthsLive,
    equity: { ...eq, first: p[0]?.equity ?? null, last: p.at(-1)?.equity ?? null, points: p.length },
    trades: { robot: tRobot, stocks: tStocks, all: tAll }, liveVsModel: lvm, crypto: { corr: corr.corr, days: corr.days, start: crypto?.start ?? null },
    lights,
  }
}
export type InvestorSheet = Awaited<ReturnType<typeof getInvestorSheet>>

const pc = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2).replace(".", ",")} %`)

/**
 * Bilan mensuel (tâche planifiée) : au premier passage d'un nouveau mois, envoie sur Telegram le résultat du mois écoulé,
 * les ratios et les feux d'étape. Une seule fois par mois. Ne change aucun réglage : les décisions restent à l'utilisateur.
 */
export async function monthlyReview(): Promise<{ sent: boolean; month?: string; reason?: string }> {
  const now = new Date()
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).toISOString().slice(0, 7)
  const key = `${REVIEW}${prev}`
  if (await kvGet(key)) return { sent: false, month: prev, reason: "déjà envoyé" }
  const s = await getInvestorSheet()
  const m = s.equity.months.find((x) => x.month === prev)
  if (!m) { await kvPut(key, { at: now.toISOString(), skipped: "aucun relevé du compte ce mois-là" }); return { sent: false, month: prev, reason: "aucun relevé" } }
  const red = [...s.lights.stage1, ...s.lights.stage2].filter((l) => l.state === "rouge").map((l) => `${l.label} : ${l.value}`)
  const text = [
    `Bilan du mois ${prev} — compte démo Capital.com`,
    `Résultat du mois : ${pc(m.r)} ; depuis le début : ${pc(s.equity.total)} ; pire baisse : ${s.equity.maxDD == null ? "—" : `${(s.equity.maxDD * 100).toFixed(1).replace(".", ",")} %`}.`,
    `Trades réels fermés : ${s.trades.robot.n} (robot), ${s.trades.stocks.n} (actions) ; espérance du robot : ${s.trades.robot.exp == null ? "—" : s.trades.robot.exp.toFixed(3).replace(".", ",")} R ; écart réel − modèle : ${s.liveVsModel.gap == null ? "—" : s.liveVsModel.gap.toFixed(3).replace(".", ",")} R.`,
    `Plan : ${s.lights.verdict.text}`,
    red.length ? `Feux rouges : ${red.join(" ; ")}.` : "Aucun feu rouge.",
    "Rien n'a été modifié automatiquement : le détail est dans l'écran BOT, fiche investisseur.",
  ].join("\n")
  const r = await sendTelegram(text)
  await kvPut(key, { at: now.toISOString(), sent: r.sent, text })
  return { sent: r.sent, month: prev, reason: r.reason }
}
