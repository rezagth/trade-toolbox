import "server-only"
import { getBars, mapLimit } from "./market"
import { fredSeries } from "./macro"
import { marketRates } from "./fxrates"
import { gprRows } from "./gpr"
import { getCompany } from "./sec"
import { prepared } from "./sources"
import { nyShifted } from "./setup-calc"
import { alignedChanges, earningsDayMoves, readCorr, rollingCorr, type Pt } from "./drivers-calc"

const START = `${new Date().getUTCFullYear() - 1}-01-01`
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
/**
 * Clôtures quotidiennes reconstruites à partir des bougies horaires, jour de cotation arrêté à 17 h New York :
 * les bougies Daily de Yahoo ne sont pas datées de la même façon selon les marchés (forex, dollar, VIX…),
 * ce qui décalerait les corrélations d'une séance.
 */
const closes = async (s: string): Promise<Pt[]> => {
  const out = new Map<string, number>()
  for (const b of (await getBars(s, "1h")).bars) out.set(day((Math.floor(nyShifted(b.t) / 86_400) + 1) * 86_400), b.c)
  return [...out].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
}
const diff = (a: Pt[], b: Pt[]): Pt[] => { const m = new Map(b.map((x) => [x.date, x.value])); return a.filter((x) => m.has(x.date)).map((x) => ({ date: x.date, value: x.value - m.get(x.date)! })) }

type Def = { key: string; label: string; usual: 1 | -1; rate: boolean; why: string }
/** Moteurs de chaque marché et sens habituel du lien (variation du marché face à la variation du moteur). */
const MAP: Record<string, { label: string; drivers: Def[] }> = {
  EURUSD: { label: "EURUSD", drivers: [
    { key: "spUSDE", label: "Écart de taux 2 ans US − zone euro", usual: -1, rate: true, why: "taux américains qui montent plus vite : dollar plus fort" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "l'euro pèse 58 % du DXY" },
    { key: "US500", label: "Appétit pour le risque (S&P 500)", usual: 1, rate: false, why: "marchés en hausse : le dollar refuge recule" },
  ] },
  GBPUSD: { label: "GBPUSD", drivers: [
    { key: "spUSUK", label: "Écart de taux 2 ans US − Royaume-Uni", usual: -1, rate: true, why: "taux américains qui montent plus vite : dollar plus fort" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "dollar fort, livre plus basse" },
  ] },
  XAUUSD: { label: "Or", drivers: [
    { key: "REAL", label: "Taux réels US 10 ans", usual: -1, rate: true, why: "l'or ne rapporte rien : il souffre quand les taux réels montent" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "l'or est coté en dollars" },
    { key: "GPR", label: "Risque géopolitique (indice GPR)", usual: 1, rate: false, why: "valeur refuge" },
  ] },
  US500: { label: "US500", drivers: [
    { key: "US10Y", label: "Taux US 10 ans", usual: -1, rate: true, why: "taux plus hauts : valorisations sous pression" },
    { key: "VIX", label: "Volatilité (VIX)", usual: -1, rate: false, why: "peur en hausse, actions en baisse" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "dollar fort : conditions financières plus serrées" },
  ] },
  NAS100: { label: "US100", drivers: [
    { key: "US10Y", label: "Taux US 10 ans", usual: -1, rate: true, why: "les valeurs de croissance sont les plus sensibles aux taux" },
    { key: "VIX", label: "Volatilité (VIX)", usual: -1, rate: false, why: "peur en hausse, actions en baisse" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "dollar fort : profits à l'étranger réduits" },
  ] },
  US30: { label: "US30", drivers: [
    { key: "US10Y", label: "Taux US 10 ans", usual: -1, rate: true, why: "taux plus hauts : valorisations sous pression" },
    { key: "VIX", label: "Volatilité (VIX)", usual: -1, rate: false, why: "peur en hausse, actions en baisse" },
    { key: "DXY", label: "Dollar (DXY)", usual: -1, rate: false, why: "dollar fort : conditions financières plus serrées" },
  ] },
}

async function computeDrivers() {
  const [rates, real, us10, dxy, vix, spx, gpr] = await Promise.all([
    marketRates().catch(() => ({} as Awaited<ReturnType<typeof marketRates>>)),
    fredSeries("DFII10", START), fredSeries("DGS10", START), closes("DXY"), closes("VIX"), closes("US500"),
    gprRows().catch(() => []),
  ])
  const y2 = (c: string) => (rates[c]?.y2?.obs ?? []) as Pt[]
  const series: Record<string, Pt[]> = {
    spUSDE: diff(y2("USD"), y2("EUR")), spUSUK: diff(y2("USD"), y2("GBP")), REAL: real, US10Y: us10, DXY: dxy, VIX: vix, US500: spx,
    GPR: gpr.map((r) => ({ date: r.date, value: r.gpr })),
  }
  const markets = await mapLimit(Object.entries(MAP), 3, async ([sym, m]) => {
    const px = await closes(sym)
    const drivers = m.drivers.map((d) => {
      const ch = alignedChanges(px, series[d.key] ?? [], d.rate)
      const roll = rollingCorr(ch, 20)
      const c20 = roll.at(-1)?.value ?? null
      const c60 = rollingCorr(ch.slice(-60), 60).at(-1)?.value ?? null
      return { ...d, c20, c60, read: readCorr(c20, d.usual), history: roll.slice(-120), asOf: roll.at(-1)?.date ?? null, available: (series[d.key] ?? []).length > 0 }
    })
    return { symbol: sym, label: m.label, drivers }
  })
  return { markets, note: "Écart de taux zone euro : emprunts d'État notés AAA (BCE), très proches du 2 ans allemand." }
}

export const driversView = () => prepared("drivers", 3 * 3_600_000, computeDrivers, { valid: (v) => v.markets.length > 0 })

/** Poids lourds du Nasdaq 100, du S&P 500 et du Dow Jones (pondéré par les prix). */
export const HEAVY = [
  { s: "NVDA", idx: ["NAS100", "US500"] }, { s: "AAPL", idx: ["NAS100", "US500", "US30"] }, { s: "MSFT", idx: ["NAS100", "US500", "US30"] },
  { s: "AMZN", idx: ["NAS100", "US500", "US30"] }, { s: "META", idx: ["NAS100", "US500"] }, { s: "GOOGL", idx: ["NAS100", "US500"] },
  { s: "TSLA", idx: ["NAS100", "US500"] }, { s: "GS", idx: ["US30"], bmo: true }, { s: "CAT", idx: ["US30"], bmo: true }, { s: "HD", idx: ["US30"], bmo: true }, { s: "V", idx: ["US30"] }, { s: "UNH", idx: ["US30"], bmo: true },
] as { s: string; idx: string[]; bmo?: boolean }[]

async function computeEarnings() {
  const idx = Object.fromEntries(await mapLimit(["NAS100", "US500", "US30"], 3, async (s) => [s, (await getBars(s, "1d")).bars] as const))
  const rows = await mapLimit([...HEAVY], 3, async (h) => {
    try {
      const co = await getCompany(h.s)
      const dates = co.filings.filter((f) => f.form === "8-K" && f.detail.includes("résultats")).map((f) => f.date).slice(0, 8)
      const main = h.idx[0]
      const mv = earningsDayMoves(idx[main] ?? [], dates, !!h.bmo)
      return { symbol: h.s, name: co.company.name, indices: h.idx, beforeOpen: !!h.bmo, last: co.lastEarnings ?? null, next: co.nextEarningsEstimate ?? null, index: main, ...mv, error: null }
    } catch (e) {
      return { symbol: h.s, name: h.s, indices: h.idx, beforeOpen: !!h.bmo, last: null, next: null, index: h.idx[0], n: 0, avgMove: null, normalMove: null, error: (e as Error).message }
    }
  })
  rows.sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999"))
  return { rows, note: "Date suivante estimée : dernière publication + 91 jours (la date officielle est annoncée par la société quelques semaines avant)." }
}

/** Gardé 12 h ; si la SEC ne répond pas, le résultat (avec la raison par société) est servi sans être gardé. */
export async function heavyEarningsView() {
  try {
    return await prepared("heavy-earnings", 12 * 3_600_000, computeEarnings, { valid: (v) => v.rows.some((r) => !r.error) })
  } catch {
    return { ...(await computeEarnings()), preparedAt: Date.now() }
  }
}
