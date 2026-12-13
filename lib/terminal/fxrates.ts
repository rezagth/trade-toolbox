import "server-only"
import { fredSeries } from "./macro"
import type { Obs } from "./macro-calc"
import { cached, fetchJson, fetchText } from "./sources"
import { bisRates, oecd } from "./world"
import { COUNTRIES, parseCsv } from "./world-calc"
import { isFresh, mergeObs, moneyPremium, parseBoeCsv, parseMofCsv, parseValet, ratePricing, spreadSeries, type Dated, type Pricing } from "./fxfund-calc"

/**
 * Taux de marché par devise : taux directeur (BRI), taux à 2 ans quotidiens (FRED, BCE, Banque d'Angleterre,
 * Trésor japonais, Banque du Canada), taux à 3 mois et à 10 ans (OCDE, mensuels ; quotidiens pour les États-Unis).
 * Australie, Nouvelle-Zélande et Suisse ne publient pas de taux à 2 ans accessible : le taux à 3 mois de l'OCDE sert alors.
 */

const H = 3_600_000
const START = `${new Date().getUTCFullYear() - 2}-01-01`
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type RateSeries = { obs: Obs[]; tenor: "2 ans" | "3 mois" | "10 ans"; freq: "quotidien" | "mensuel"; source: string }

const keep = (o: Obs[]) => o.filter((x) => x.date >= START)

async function ecb2y(): Promise<Obs[]> {
  return cached("govyields", `ecb-2y:${START}`, 6 * H, async () =>
    parseCsv(await fetchText(`https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y?startPeriod=${START}&format=csvdata`, 45000))
      .map((r) => ({ date: r.TIME_PERIOD, value: parseFloat(r.OBS_VALUE) }))
      .filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && Number.isFinite(o.value))
      .sort((a, b) => a.date.localeCompare(b.date)), { valid: (v) => v.length > 100 }).catch(() => [])
}

async function boe2y(): Promise<Obs[]> {
  const d = new Date(START + "T00:00:00Z")
  const from = `${String(d.getUTCDate()).padStart(2, "0")}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}`
  return cached("govyields", `boe-2y:${START}`, 6 * H, async () =>
    parseBoeCsv(await fetchText(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${from}&Dateto=now&SeriesCodes=IUDSNZC&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`, 45000)), { valid: (v) => v.length > 100 }).catch(() => [])
}

async function mof2y(): Promise<Obs[]> {
  // Historique complet (1,2 Mo, gardé 12 h sous forme réduite) + mois en cours
  const [hist, month] = await Promise.all([
    cached("govyields", `mof-2y-hist:${START}`, 12 * H, async () => keep(parseMofCsv(await fetchText("https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcme_all.csv", 60000))), { valid: (v) => v.length > 100 }).catch(() => [] as Obs[]),
    cached("govyields", "mof-2y-month", 6 * H, async () => parseMofCsv(await fetchText("https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/jgbcme.csv", 30000)), { valid: (v) => v.length > 0 }).catch(() => [] as Obs[]),
  ])
  return mergeObs(hist, month)
}

async function boc2y(): Promise<Obs[]> {
  return cached("govyields", `boc-2y:${START}`, 6 * H, async () =>
    parseValet(await fetchJson(`https://www.bankofcanada.ca/valet/observations/BD.CDN.2YR.DQ.YLD/json?start_date=${START}`, 30000), "BD.CDN.2YR.DQ.YLD"), { valid: (v) => v.length > 100 }).catch(() => [])
}

export type CcyRates = { ccy: string; policy: Obs[]; y2: RateSeries | null; m3: RateSeries | null; y10: RateSeries | null }

/** Taux directeur, à 3 mois, à 2 ans et à 10 ans pour les 8 devises majeures. Une série mensuelle de plus de 4 mois est écartée. */
export async function marketRates(): Promise<Record<string, CcyRates>> {
  const [policy, st3m, lt10y, us2, us3m, us10, eu2, gb2, jp2, ca2] = await Promise.all([
    bisRates(), oecd("st3m"), oecd("lt10y"), fredSeries("DGS2", START), fredSeries("DTB3", START), fredSeries("DGS10", START), ecb2y(), boe2y(), mof2y(), boc2y(),
  ])
  const daily2y: Record<string, [Obs[], string]> = { USD: [us2, "FRED (Trésor américain)"], EUR: [eu2, "BCE (emprunts d'État notés AAA)"], GBP: [gb2, "Banque d'Angleterre"], JPY: [jp2, "Trésor japonais"], CAD: [ca2, "Banque du Canada"] }
  const out: Record<string, CcyRates> = {}
  for (const c of COUNTRIES) {
    if (c.ccy === "CNY") continue
    const d2 = daily2y[c.ccy]
    const m3o = c.ccy === "USD" ? us3m : st3m[c.oecd] ?? []
    const l10 = c.ccy === "USD" ? us10 : lt10y[c.oecd] ?? []
    const monthlyOk = (o: Obs[]) => isFresh(o, 125)
    out[c.ccy] = {
      ccy: c.ccy,
      policy: policy[c.bis] ?? [],
      y2: d2 && isFresh(d2[0], 10) ? { obs: d2[0], tenor: "2 ans", freq: "quotidien", source: d2[1] } : null,
      m3: c.ccy === "USD" ? (isFresh(us3m, 10) ? { obs: us3m, tenor: "3 mois", freq: "quotidien", source: "FRED (bons du Trésor)" } : null) : monthlyOk(m3o) ? { obs: m3o, tenor: "3 mois", freq: "mensuel", source: "OCDE (interbancaire)" } : null,
      y10: c.ccy === "USD" ? (isFresh(us10, 10) ? { obs: us10, tenor: "10 ans", freq: "quotidien", source: "FRED (Trésor américain)" } : null) : monthlyOk(l10) ? { obs: l10, tenor: "10 ans", freq: "mensuel", source: "OCDE" } : null,
    }
  }
  return out
}

const lastV = (o: Obs[] | undefined) => o?.at(-1)?.value ?? null

/** Anticipations de taux d'une banque centrale. */
export function pricingOf(r: CcyRates | undefined): Pricing & { policy: number | null; m3: number | null; y2: number | null; premium: number } {
  const policy = lastV(r?.policy), m3 = lastV(r?.m3?.obs), y2 = lastV(r?.y2?.obs)
  const premium = r?.m3 ? moneyPremium(r.m3.obs, r.policy) : 0
  return { ...ratePricing(policy, m3, y2, premium), policy, m3, y2, premium }
}

/** Écart de taux entre deux devises (base − cotation) sur l'échéance la plus fine disponible des deux côtés. */
export function pairSpread(rates: Record<string, CcyRates>, base: string, quote: string): { tenor: string; freq: string; source: string; series: Dated[] } | null {
  const a = rates[base], b = rates[quote]
  if (!a || !b) return null
  for (const k of ["y2", "m3", "y10"] as const) {
    const x = a[k], y = b[k]
    if (!x || !y) continue
    const series = spreadSeries(x.obs, y.obs)
    if (series.length < 6) continue
    const freq = x.freq === "quotidien" && y.freq === "quotidien" ? "quotidien" : "mensuel"
    return { tenor: x.tenor, freq, source: x.source === y.source ? x.source : `${x.source} et ${y.source}`, series }
  }
  return null
}
