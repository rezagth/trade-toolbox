import "server-only"
import * as XLSX from "xlsx"
import { cached } from "./sources"
import { getBars, mapLimit } from "./market"
import { gprSpikes, parseGprRows, percentileOf, reactionAfter, type GprRow } from "./gpr-calc"

const UA = "Mozilla/5.0 (compatible; TradeToolbox/1.0; terminal personnel)"
const URL_DAILY = "https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls"
const ASSETS = [
  { symbol: "XAUUSD", why: "valeur refuge" }, { symbol: "USOIL", why: "risque sur l'offre" }, { symbol: "USDJPY", why: "le yen sert de refuge" },
  { symbol: "USDCHF", why: "le franc sert de refuge" }, { symbol: "SPX", why: "aversion au risque" }, { symbol: "BTCUSD", why: "actif risqué ou refuge ?" },
]

export async function gprRows(): Promise<GprRow[]> {
  return cached("gpr", "daily", 12 * 3_600_000, async () => {
    const res = await fetch(URL_DAILY, { headers: { "User-Agent": UA }, cache: "no-store", signal: AbortSignal.timeout(45000) })
    if (!res.ok) throw new Error(`Indice GPR : HTTP ${res.status}`)
    const wb = XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array" })
    const rows = parseGprRows(XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { raw: true }))
    // On ne garde que 6 ans (calcul des pics sur 3 ans glissants) pour limiter le cache.
    const from = new Date(Date.now() - 6 * 365 * 86_400_000).toISOString().slice(0, 10)
    return rows.filter((r) => r.date >= from)
  }, { valid: (v) => v.length > 500 })
}

export async function getGpr() {
  const rows = await gprRows()
  const last = rows.at(-1)!
  const y3 = rows.filter((r) => r.date >= new Date(Date.now() - 3 * 365 * 86_400_000).toISOString().slice(0, 10)).map((r) => r.gpr)
  const ma = (n: number, k: keyof GprRow = "gpr") => { const s = rows.slice(-n).map((r) => r[k] as number).filter(Number.isFinite); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null }
  const spikes = gprSpikes(rows).filter((d) => d >= new Date(Date.now() - 2 * 365 * 86_400_000).toISOString().slice(0, 10))
  const reactions = await mapLimit(ASSETS, 3, async (a) => {
    const b = await getBars(a.symbol, "1d").catch(() => null)
    return { ...a, ...(b?.bars.length ? reactionAfter(b.bars, spikes) : { n: 0, d1: null, d5: null, up5: null }) }
  })
  const ma7 = ma(7), ma30 = ma(30)
  return {
    last, ma7, ma30, acts7: ma(7, "acts"), threats7: ma(7, "threats"),
    percentile3y: percentileOf(y3, ma7 ?? last.gpr),
    trend: ma7 != null && ma30 != null ? (ma7 > ma30 * 1.1 ? "en hausse" : ma7 < ma30 * 0.9 ? "en baisse" : "stable") : null,
    chart: rows.slice(-730).map((r) => ({ date: r.date, value: r.gpr })),
    spikes, reactions,
    note: "Indice de Caldara et Iacoviello (Fed) : part des articles de grands journaux qui parlent de tensions géopolitiques ; 100 = moyenne 1985-2019. Les actes (guerres, attaques) sont séparés des menaces. Publication avec quelques jours de décalage.",
  }
}

/** Niveau récent de l'indice (moyennes 7 et 30 jours), pour le biais de l'or et du pétrole. */
export async function gprLevel() {
  const rows = await gprRows()
  const avg = (n: number) => { const s = rows.slice(-n).map((r) => r.gpr); return s.length ? s.reduce((a, b) => a + b, 0) / s.length : null }
  return { ma7: avg(7), ma30: avg(30), date: rows.at(-1)?.date ?? null }
}
