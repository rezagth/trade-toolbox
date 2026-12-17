import "server-only"
import { fredSeries } from "./macro"
import type { Obs } from "./macro-calc"
import { cached, fetchJson, fetchText } from "./sources"
import { marketRates } from "./fxrates"
import { oecdPath } from "./world"
import { COUNTRIES, parseCsv } from "./world-calc"
import { mergeObs, parseBoeCsv, parseMofCsv, parseValet } from "./fxfund-calc"
import { spreadBp, tenorOf, weekly, type Tenor } from "./bonds-calc"

/**
 * Obligations souveraines : taux à 2 et 10 ans des grandes économies.
 * Quotidiens : États-Unis (FRED), zone euro (courbe BCE des États notés AAA), Royaume-Uni (Banque d'Angleterre),
 * Japon (Trésor japonais), Canada (Banque du Canada). Mensuels (OCDE) : Suisse, Australie, Nouvelle-Zélande,
 * Allemagne, France, Italie, Espagne. Chaque taux affiche sa date, sa fréquence et sa source.
 */
const H = 3_600_000
const START = `${new Date().getUTCFullYear() - 3}-01-01`
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const ecb = (tenor: string) => cached("govyields", `ecb-${tenor}:${START}`, 6 * H, async () =>
  parseCsv(await fetchText(`https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_${tenor}?startPeriod=${START}&format=csvdata`, 45000))
    .map((r) => ({ date: r.TIME_PERIOD, value: parseFloat(r.OBS_VALUE) }))
    .filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && Number.isFinite(o.value))
    .sort((a, b) => a.date.localeCompare(b.date)), { valid: (v) => v.length > 100 }).catch(() => [] as Obs[])

function boe(code: string) {
  const d = new Date(START + "T00:00:00Z")
  const from = `${String(d.getUTCDate()).padStart(2, "0")}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}`
  return cached("govyields", `boe-${code}:${START}`, 6 * H, async () =>
    parseBoeCsv(await fetchText(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${from}&Dateto=now&SeriesCodes=${code}&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`, 45000)), { valid: (v) => v.length > 100 }).catch(() => [] as Obs[])
}

async function mof(tenor: "2Y" | "10Y") {
  const keep = (o: Obs[]) => o.filter((x) => x.date >= START)
  const [hist, month] = await Promise.all([
    cached("govyields", `mof-${tenor}-hist:${START}`, 12 * H, async () => keep(parseMofCsv(await fetchText("https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/historical/jgbcme_all.csv", 60000), tenor)), { valid: (v) => v.length > 100 }).catch(() => [] as Obs[]),
    cached("govyields", `mof-${tenor}-month`, 6 * H, async () => parseMofCsv(await fetchText("https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/jgbcme.csv", 30000), tenor), { valid: (v) => v.length > 0 }).catch(() => [] as Obs[]),
  ])
  return mergeObs(hist, month)
}

const boc = (series: string) => cached("govyields", `boc-${series}:${START}`, 6 * H, async () =>
  parseValet(await fetchJson(`https://www.bankofcanada.ca/valet/observations/${series}/json?start_date=${START}`, 30000), series), { valid: (v) => v.length > 100 }).catch(() => [] as Obs[])

const EURO4 = [
  { area: "DEU", name: "Allemagne", flag: "🇩🇪" },
  { area: "FRA", name: "France", flag: "🇫🇷" },
  { area: "ITA", name: "Italie", flag: "🇮🇹" },
  { area: "ESP", name: "Espagne", flag: "🇪🇸" },
]

export type BondRow = { key: string; name: string; flag: string; policy: number | null; y2: Tenor | null; y10: Tenor | null; y30: Tenor | null; slopeBp: number | null; vsUs10: number | null; vsDe10: number | null; vsEa10: number | null }

export async function getWorldBonds() {
  const daysOk = (o: Obs[]) => o.length > 50 && Date.now() - Date.parse(o.at(-1)!.date) < 10 * 86_400_000
  const [rates, us2, us10, us30, us3m, ea2, ea10, ea30, gb2, gb10, jp2, jp10, ca2, ca10, euro4] = await Promise.all([
    marketRates(),
    fredSeries("DGS2", START), fredSeries("DGS10", START), fredSeries("DGS30", START), fredSeries("DGS3MO", START),
    ecb("2Y"), ecb("10Y"), ecb("30Y"),
    boe("IUDSNZC"), boe("IUDMNZC"),
    mof("2Y"), mof("10Y"),
    boc("BD.CDN.2YR.DQ.YLD"), boc("BD.CDN.10YR.DQ.YLD"),
    oecdPath("lt10y-euro4", `OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/${EURO4.map((e) => e.area).join("+")}.M.IRLT.PA.....?lastNObservations=30`),
  ])
  const daily: Record<string, { y2?: [Obs[], string]; y10?: [Obs[], string]; y30?: [Obs[], string] }> = {
    USD: { y2: [us2, "FRED (Trésor américain)"], y10: [us10, "FRED (Trésor américain)"], y30: [us30, "FRED (Trésor américain)"] },
    EUR: { y2: [ea2, "BCE (États notés AAA)"], y10: [ea10, "BCE (États notés AAA)"], y30: [ea30, "BCE (États notés AAA)"] },
    GBP: { y2: [gb2, "Banque d'Angleterre"], y10: [gb10, "Banque d'Angleterre"] },
    JPY: { y2: [jp2, "Trésor japonais"], y10: [jp10, "Trésor japonais"] },
    CAD: { y2: [ca2, "Banque du Canada"], y10: [ca10, "Banque du Canada"] },
  }
  const pick = (d: [Obs[], string] | undefined, monthly: { obs: Obs[]; freq: string; source: string } | null | undefined): Tenor | null => {
    if (d && daysOk(d[0])) return tenorOf(d[0], "quotidien", d[1])
    if (monthly?.obs?.length) return tenorOf(monthly.obs, monthly.freq === "quotidien" ? "quotidien" : "mensuel", monthly.source)
    return null
  }
  const rows: BondRow[] = COUNTRIES.filter((c) => c.ccy !== "CNY").map((c) => {
    const r = rates[c.ccy], d = daily[c.ccy] ?? {}
    const y2 = pick(d.y2, r?.y2), y10 = pick(d.y10, r?.y10), y30 = d.y30 && daysOk(d.y30[0]) ? tenorOf(d.y30[0], "quotidien", d.y30[1]) : null
    return { key: c.ccy, name: c.name, flag: c.flag, policy: r?.policy?.at(-1)?.value ?? null, y2, y10, y30, slopeBp: spreadBp(y10, y2), vsUs10: null, vsDe10: null, vsEa10: null }
  })
  for (const e of EURO4) {
    const o = euro4[e.area]
    const y10 = o?.length ? tenorOf(o, "mensuel", "OCDE") : null
    rows.push({ key: e.area, name: e.name, flag: e.flag, policy: rows.find((x) => x.key === "EUR")?.policy ?? null, y2: null, y10, y30: null, slopeBp: null, vsUs10: null, vsDe10: null, vsEa10: null })
  }
  const us = rows.find((x) => x.key === "USD")?.y10 ?? null, de = rows.find((x) => x.key === "DEU")?.y10 ?? null, ea = rows.find((x) => x.key === "EUR")?.y10 ?? null
  for (const r of rows) {
    if (r.key !== "USD") r.vsUs10 = spreadBp(r.y10, us)
    if (r.key !== "DEU") r.vsDe10 = spreadBp(r.y10, de)
    if (r.key !== "EUR") r.vsEa10 = spreadBp(r.y10, ea)
  }
  const history = Object.entries(daily).flatMap(([k, v]) => (v.y10 && daysOk(v.y10[0]) ? [{ key: k, name: COUNTRIES.find((c) => c.ccy === k)!.name, obs: weekly(v.y10[0], 2) }] : []))
  const usCurve = { m3: us3m.at(-1)?.value ?? null, y2: us2.at(-1)?.value ?? null, y10: us10.at(-1)?.value ?? null, y30: us30.at(-1)?.value ?? null }
  return { rows, history, usCurve, asOf: new Date().toISOString() }
}
