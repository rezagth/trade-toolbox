import "server-only"
import { cached, fetchJson, fetchText } from "./sources"
import { officialPoints, parseEurostat, parseOnsCsv, summarize, type Indicator, type Obs } from "./eurouk-calc"

const H = 3_600_000
const UA = { "User-Agent": "TradeToolbox" }
const ESTAT = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"
const ONS = "https://www.ons.gov.uk/generator?format=csv&uri="

type Spec = { key: string; label: string; get: () => Promise<Obs[]>; note?: string }
const estat = (q: string) => async () => parseEurostat(await fetchJson(`${ESTAT}/${q}&sinceTimePeriod=2023-01`, 25_000, UA))
const ons = (uri: string) => async () => parseOnsCsv(await fetchText(`${ONS}${uri}`, 25_000, UA))

const SPECS: Record<string, { source: string; items: Spec[] }> = {
  EUR: {
    source: "Eurostat et BCE",
    items: [
      { key: "cpi", label: "Inflation", get: estat("prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=TOTAL") },
      { key: "core", label: "Inflation sous-jacente", get: estat("prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=TOT_X_NRG_FOOD"), note: "hors énergie et alimentation" },
      { key: "serv", label: "Inflation des services", get: estat("prc_hicp_minr?geo=EA&unit=RCH_A&coicop18=SERV") },
      { key: "wages", label: "Salaires (coût horaire)", get: estat("lc_lci_r2_q?geo=EA&unit=PCH_SM&s_adj=SCA&lcstruct=D11&nace_r2=B-S"), note: "sur un an, trimestriel" },
      { key: "une", label: "Chômage", get: estat("une_rt_m?geo=EA21&sex=T&age=TOTAL&unit=PC_ACT&s_adj=SA") },
      { key: "gdp", label: "PIB", get: estat("namq_10_gdp?geo=EA&unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ"), note: "sur le trimestre" },
    ],
  },
  GBP: {
    source: "ONS",
    items: [
      { key: "cpi", label: "Inflation", get: ons("/economy/inflationandpriceindices/timeseries/d7g7/mm23") },
      { key: "core", label: "Inflation sous-jacente", get: ons("/economy/inflationandpriceindices/timeseries/dko8/mm23"), note: "hors énergie, alimentation, alcool et tabac" },
      { key: "serv", label: "Inflation des services", get: ons("/economy/inflationandpriceindices/timeseries/d7nn/mm23") },
      { key: "pay", label: "Salaires (hors primes)", get: ons("/employmentandlabourmarket/peopleinwork/earningsandworkinghours/timeseries/kai9/lms"), note: "sur un an, moyenne 3 mois" },
      { key: "une", label: "Chômage", get: ons("/employmentandlabourmarket/peoplenotinwork/unemployment/timeseries/mgsx/lms") },
      { key: "gdp", label: "PIB", get: ons("/economy/grossdomesticproductgdp/timeseries/ihyq/qna"), note: "sur le trimestre" },
    ],
  },
}

/** Détail officiel de la zone euro ou du Royaume-Uni (null pour les autres devises). Une série en panne n'empêche pas les autres. */
export async function getOfficialDetail(ccy: string) {
  const spec = SPECS[ccy]
  if (!spec) return null
  const indicators: Indicator[] = []
  for (const s of spec.items) {
    // Une série à la fois : l'ONS limite les requêtes rapprochées
    const obs = await cached("official", `${ccy}:${s.key}:v2`, 12 * H, s.get, { valid: (v) => v.length > 0 }).catch(() => [] as Obs[])
    indicators.push(summarize(s.key, s.label, obs, "%", s.note))
  }
  return { source: spec.source, indicators, points: officialPoints(indicators) }
}
