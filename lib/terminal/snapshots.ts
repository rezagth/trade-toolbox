import "server-only"
import { kvGet, kvPut } from "./kv"

/**
 * Données Yahoo relayées par GitHub Actions (job « market-snapshot ») : Yahoo refuse les serveurs Vercel,
 * le job les télécharge avec yfinance et les envoie ici. Le terminal s'en sert d'abord, puis tente l'accès direct.
 */
export const DEFAULT_OPTION_TICKERS = ["^SPX", "^NDX", "^RUT", "SPY", "QQQ", "IWM", "DIA", "EEM", "TLT", "HYG", "GLD", "SLV", "USO", "UNG", "CPER", "FXE", "FXY", "FXB", "FXA", "FXC", "UUP", "IBIT", "ETHA", "EWG", "EWJ", "^VIX", "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"]
export const DEFAULT_CONSENSUS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "JPM", "BRK-B", "V", "MA", "UNH", "XOM", "LLY", "JNJ", "PG", "HD", "COST", "NFLX", "AMD", "CRM", "ORCL", "ADBE", "KO", "PEP", "WMT", "BAC", "CVX", "MRK", "ABBV", "TSM", "ASML", "INTC", "QCOM", "TXN", "DIS", "NKE", "BA", "CAT"]

export type Snap<T> = { at: number; data: T }
const optKey = (t: string) => `ysnap:opt:${t}`
const estKey = (s: string) => `ysnap:est:${s}`
const WANT_OPT = "ysnap:want:opt", WANT_EST = "ysnap:want:est"

export const getOptionSnap = <T,>(t: string) => kvGet<Snap<T>>(optKey(t)).catch(() => null)
export const getConsensusSnap = <T,>(s: string) => kvGet<Snap<T>>(estKey(s)).catch(() => null)
export const putOptionSnap = (t: string, data: unknown) => kvPut(optKey(t), { at: Date.now(), data })
export const putConsensusSnap = (s: string, data: unknown) => kvPut(estKey(s), { at: Date.now(), data })

/** Un ticker demandé dans le terminal rejoint la liste du prochain passage du job. */
export async function wantSnapshot(kind: "opt" | "est", t: string) {
  const defaults = kind === "opt" ? DEFAULT_OPTION_TICKERS : DEFAULT_CONSENSUS
  if (defaults.includes(t)) return
  const k = kind === "opt" ? WANT_OPT : WANT_EST
  const list = (await kvGet<string[]>(k).catch(() => null)) ?? []
  if (list[0] === t) return
  await kvPut(k, [t, ...list.filter((x) => x !== t)].slice(0, 30)).catch(() => {})
}

export async function snapshotLists() {
  const [o, e] = await Promise.all([kvGet<string[]>(WANT_OPT).catch(() => null), kvGet<string[]>(WANT_EST).catch(() => null)])
  return { options: [...new Set([...DEFAULT_OPTION_TICKERS, ...(o ?? [])])], consensus: [...new Set([...DEFAULT_CONSENSUS, ...(e ?? [])])] }
}

const eiaKey = (id: string) => `ysnap:eia:${id}`
export const getEiaSnap = (id: string) => kvGet<Snap<{ period: string; value: number }[]>>(eiaKey(id)).catch(() => null)
export const putEiaSnap = (id: string, data: unknown) => kvPut(eiaKey(id), { at: Date.now(), data })
