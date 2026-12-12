import "server-only"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { mapLimit, memo } from "./market"
import { CURVE, INDICATORS, cotSummary, macroRegime, parseFredCsv, summarize, transform, valueAt, type CotRow, type Obs } from "./macro-calc"

/** Séries FRED : API officielle si FRED_API_KEY, sinon export CSV public de FRED. Cache 6 h (mémoire puis base). */
async function fredSeries(id: string, start = "2015-01-01"): Promise<Obs[]> {
  return memo(`fred:${id}:${start}`, 6 * 3_600_000, async () => {
    const key = `term:fred:${id}:${start}`
    const hit = await getCached<Obs[]>(key)
    if (hit?.length) return hit
    let obs: Obs[] = []
    const apiKey = process.env.FRED_API_KEY
    try {
      if (apiKey) {
        const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&observation_start=${start}&api_key=${apiKey}&file_type=json`
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) })
        if (res.ok) {
          const j = (await res.json()) as { observations?: { date: string; value: string }[] }
          obs = (j.observations ?? []).map((o) => ({ date: o.date, value: parseFloat(o.value) })).filter((o) => Number.isFinite(o.value))
        }
      }
      if (!obs.length) {
        const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${start}`, { cache: "no-store", signal: AbortSignal.timeout(10000) })
        if (res.ok) obs = parseFredCsv(await res.text()).filter((o) => o.date >= start)
      }
    } catch {
      obs = []
    }
    if (obs.length) setCached(key, obs, 6 * 3_600_000).catch(() => {})
    return obs
  })
}

export async function getEconomy() {
  const series = await mapLimit(INDICATORS, 6, async (d) => ({ d, obs: await fredSeries(d.id) }))
  const indicators = series.map(({ d, obs }) => summarize(d, obs))
  const byId = Object.fromEntries(series.map(({ d, obs }) => [d.id, obs]))
  const regime = macroRegime(transform(byId.INDPRO ?? [], "yoy"), transform(byId.CPIAUCSL ?? [], "yoy"))
  return { indicators, regime, asOf: new Date().toISOString() }
}

export async function getCurve() {
  const series = await mapLimit(CURVE, 6, async (c) => ({ c, obs: await fredSeries(c.id, "2023-01-01") }))
  const lastDate = series.map((s) => s.obs.at(-1)?.date ?? "").sort().at(-1) ?? new Date().toISOString().slice(0, 10)
  const back = (days: number) => new Date(Date.parse(lastDate) - days * 86_400_000).toISOString().slice(0, 10)
  const snap = (date: string) => series.map(({ c, obs }) => ({ label: c.label, years: c.years, value: valueAt(obs, date) }))
  const now = snap(lastDate)
  const get = (l: string) => now.find((p) => p.label === l)?.value ?? null
  const s2 = get("2A"), s10 = get("10A"), s3m = get("3M")
  return {
    date: lastDate,
    curves: [
      { name: "Aujourd'hui", date: lastDate, points: now },
      { name: "Il y a 1 mois", date: back(30), points: snap(back(30)) },
      { name: "Il y a 1 an", date: back(365), points: snap(back(365)) },
    ],
    spreads: { "10A − 2A": s10 != null && s2 != null ? s10 - s2 : null, "10A − 3M": s10 != null && s3m != null ? s10 - s3m : null },
  }
}

export const COT_MARKETS: { code: string; name: string; group: string; symbol?: string }[] = [
  { code: "099741", name: "Euro", group: "Devises", symbol: "EURUSD" },
  { code: "096742", name: "Livre sterling", group: "Devises", symbol: "GBPUSD" },
  { code: "097741", name: "Yen", group: "Devises", symbol: "USDJPY" },
  { code: "092741", name: "Franc suisse", group: "Devises", symbol: "USDCHF" },
  { code: "090741", name: "Dollar canadien", group: "Devises", symbol: "USDCAD" },
  { code: "232741", name: "Dollar australien", group: "Devises", symbol: "AUDUSD" },
  { code: "112741", name: "Dollar néo-zélandais", group: "Devises", symbol: "NZDUSD" },
  { code: "098662", name: "Indice dollar", group: "Devises", symbol: "DXY" },
  { code: "13874A", name: "E-mini S&P 500", group: "Indices", symbol: "SPX" },
  { code: "209742", name: "Nasdaq 100 mini", group: "Indices", symbol: "NAS100" },
  { code: "124603", name: "Dow Jones mini", group: "Indices", symbol: "US30" },
  { code: "239742", name: "Russell 2000 mini", group: "Indices", symbol: "RUT" },
  { code: "088691", name: "Or", group: "Matières premières", symbol: "XAUUSD" },
  { code: "084691", name: "Argent", group: "Matières premières", symbol: "XAGUSD" },
  { code: "085692", name: "Cuivre", group: "Matières premières", symbol: "COPPER" },
  { code: "067651", name: "Pétrole WTI", group: "Matières premières", symbol: "USOIL" },
  { code: "023651", name: "Gaz naturel", group: "Matières premières", symbol: "NATGAS" },
  { code: "043602", name: "T-Note 10 ans", group: "Taux" },
  { code: "042601", name: "T-Note 2 ans", group: "Taux" },
  { code: "133741", name: "Bitcoin", group: "Crypto", symbol: "BTCUSD" },
]

async function cotRows(code: string): Promise<CotRow[]> {
  return memo(`cot:${code}`, 12 * 3_600_000, async () => {
    const key = `term:cot:${code}`
    const hit = await getCached<CotRow[]>(key)
    if (hit?.length) return hit
    const params = new URLSearchParams({
      $select: "report_date_as_yyyy_mm_dd,noncomm_positions_long_all,noncomm_positions_short_all,open_interest_all,comm_positions_long_all,comm_positions_short_all",
      $where: `cftc_contract_market_code='${code}'`,
      $order: "report_date_as_yyyy_mm_dd DESC",
      $limit: "160",
    })
    try {
      const res = await fetch(`https://publicreporting.cftc.gov/resource/6dca-aqww.json?${params}`, { cache: "no-store", signal: AbortSignal.timeout(12000) })
      if (!res.ok) return []
      const j = (await res.json()) as Record<string, string>[]
      const rows = j.map((r) => ({
        date: r.report_date_as_yyyy_mm_dd.slice(0, 10), long: +r.noncomm_positions_long_all, short: +r.noncomm_positions_short_all,
        oi: +r.open_interest_all, commLong: +r.comm_positions_long_all, commShort: +r.comm_positions_short_all,
      }))
      if (rows.length) setCached(key, rows, 12 * 3_600_000).catch(() => {})
      return rows
    } catch {
      return []
    }
  })
}

export async function getCot() {
  const out = await mapLimit(COT_MARKETS, 5, async (m) => ({ ...m, ...(cotSummary(await cotRows(m.code)) ?? { date: null }) }))
  return out
}
