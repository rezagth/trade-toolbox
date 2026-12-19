import "server-only"
import { basketPaper, basketSeries, maSignal, paperReturns, type Close } from "./crypto-paper-calc"
import { kvGet, kvPut } from "./kv"
import { memo, yahooDailyRaw } from "./market"

const START_KEY = "cpaper:v1:start"
const COINS = [{ key: "BTC", yahoo: "BTC-USD" }, { key: "ETH", yahoo: "ETH-USD" }]

/** Suivi sur papier de la tendance crypto (moyennes 10/50 jours), sans ordre. Commence au premier calcul. */
export async function getCryptoPaper() {
  return memo("cpaper:v1", 30 * 60_000, async () => {
    const data = await Promise.all(COINS.map(async (k) => {
      const raw = await yahooDailyRaw(k.yahoo)
      // On écarte le jour UTC en cours, pas encore clôturé.
      const today = new Date().toISOString().slice(0, 10)
      const closes: Close[] = raw.map((x) => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), c: x.c })).filter((x) => x.date < today)
      return { ...k, closes }
    }))
    const last = data.map((d) => d.closes[d.closes.length - 1]?.date).filter(Boolean).sort()[0] ?? null
    let start = await kvGet<{ date: string; at: string }>(START_KEY)
    if (!start && last) { start = { date: last, at: new Date().toISOString() }; await kvPut(START_KEY, start).catch(() => {}) }
    const coins = data.map((d) => {
      const c = d.closes.map((x) => x.c), sig = maSignal(c)
      let since = sig.length - 1
      while (since > 0 && sig[since - 1] === sig[sig.length - 1]) since--
      return { key: d.key, close: c[c.length - 1] ?? null, held: sig[sig.length - 1] === 1, since: d.closes[since]?.date ?? null, paper: start ? paperReturns(d.closes, start.date) : [] }
    })
    const basket = basketPaper(coins.map((c) => c.paper))
    // Rendements journaliers du panier depuis le début du suivi (pour mesurer la corrélation avec le compte démo)
    const series = basketSeries(coins.map((c) => c.paper)).slice(-800)
    return { start: start?.date ?? null, asOf: last, coins: coins.map(({ paper, ...c }) => ({ ...c, days: paper.length })), basket, series }
  })
}
