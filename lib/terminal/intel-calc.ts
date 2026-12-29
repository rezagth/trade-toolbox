/** Salle de veille, risque pays et marchés de prédiction : lectures et calculs purs (testés, sans réseau). */

import { CHOKEPOINTS, GPR_COUNTRIES } from "./geo2-calc"

const DAY = 86_400_000
const num = (v: unknown): number | null => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; return Number.isFinite(n) ? n : null }
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v))
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {})
const arr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : [])

// ─── Carte ──────────────────────────────────────────────────────────────────
/** Longitude et latitude vers les coordonnées de la carte (équirectangulaire 960 × 470, voir world-map). */
export const project = (lon: number, lat: number): [number, number] => [480 + lon * (960 / 360), 271 - lat * (960 / 360)]

export function distanceKm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Position des points de passage (longitude, latitude), pays riverains de l'indice GPR, nom dans PortWatch. */
export const CHOKE_GEO: Record<string, { at: [number, number]; iso: string[]; port: RegExp }> = {
  hormuz: { at: [56.5, 26.5], iso: ["SAU", "ISR"], port: /hormuz/i },
  babelmandeb: { at: [43.3, 12.6], iso: ["SAU", "EGY", "ISR"], port: /mandeb/i },
  suez: { at: [32.5, 30.2], iso: ["EGY", "ISR"], port: /suez/i },
  malacca: { at: [100.5, 3], iso: ["MYS", "IDN"], port: /malacca/i },
  taiwan: { at: [119.5, 24.5], iso: ["TWN", "CHN"], port: /taiwan/i },
  bosphorus: { at: [29, 41.1], iso: ["TUR", "UKR", "RUS"], port: /bosp/i },
  panama: { at: [-79.7, 9.1], iso: ["COL"], port: /panama/i },
  danish: { at: [11, 56], iso: ["DNK", "SWE", "RUS"], port: /oresund|øresund/i },
  cape: { at: [18.5, -34.8], iso: ["ZAF"], port: /good hope/i },
}

// ─── Séismes et catastrophes ────────────────────────────────────────────────
export type GeoEvent = { id: string; kind: string; title: string; lon: number; lat: number; at: string | null; level: "vert" | "orange" | "rouge"; mag: number | null; url: string | null; country: string | null }

/** Séismes de l'USGS (GeoJSON) : magnitude 5,5 et plus. */
export function parseQuakes(json: unknown, min = 5.5): GeoEvent[] {
  return arr(obj(json).features).flatMap((f) => {
    const p = obj(obj(f).properties), c = arr(obj(obj(f).geometry).coordinates), mag = num(p.mag), lon = num(c[0]), lat = num(c[1])
    if (mag == null || mag < min || lon == null || lat == null) return []
    const level = p.alert === "red" ? "rouge" as const : p.alert === "orange" || mag >= 7 ? "orange" as const : "vert" as const
    return [{ id: String(obj(f).id ?? `${lon},${lat}`), kind: "Séisme", title: `M ${mag.toFixed(1)} · ${String(p.place ?? "")}`, lon, lat, at: num(p.time) ? new Date(num(p.time)!).toISOString() : null, level, mag, url: typeof p.url === "string" ? p.url : null, country: null }]
  }).sort((a, b) => (b.mag ?? 0) - (a.mag ?? 0))
}

const GDACS_KIND: Record<string, string> = { EQ: "Séisme", TC: "Cyclone", FL: "Inondation", VO: "Volcan", DR: "Sécheresse", WF: "Incendie", TS: "Tsunami" }
/** Alertes en cours du système mondial GDACS (ONU et Commission européenne) : niveaux orange et rouge seulement. */
export function parseGdacs(json: unknown): GeoEvent[] {
  return arr(obj(json).features).flatMap((f) => {
    const p = obj(obj(f).properties), c = arr(obj(obj(f).geometry).coordinates), lon = num(c[0]), lat = num(c[1])
    const a = String(p.alertlevel ?? "").toLowerCase()
    if (lon == null || lat == null || (a !== "orange" && a !== "red") || String(p.iscurrent) === "false") return []
    const kind = GDACS_KIND[String(p.eventtype)] ?? "Alerte", country = String(p.country ?? "").trim() || null, name = String(p.eventname ?? "").trim(), url = obj(p.url).report
    return [{ id: `${p.eventtype}${p.eventid}`, kind, title: `${kind}${name ? ` ${name}` : ""}${country ? ` · ${country}` : ""}`, lon, lat, at: typeof p.fromdate === "string" ? p.fromdate : null, level: a === "red" ? "rouge" as const : "orange" as const, mag: null, url: typeof url === "string" ? url : null, country }]
  }).sort((a, b) => (a.level === b.level ? 0 : a.level === "rouge" ? -1 : 1))
}

// ─── Avions militaires ──────────────────────────────────────────────────────
export type Plane = { id: string; call: string; type: string; role: "ravitailleur" | "surveillance" | "transport" | "autre"; lon: number; lat: number; alt: number | null; track: number | null }
const ROLES: [RegExp, Plane["role"]][] = [
  [/^(K35|KC|K46|A332|A339|MRTT|DC10|IL78)/, "ravitailleur"],
  [/^(R135|RC|E3|E7|E8|E6|P8|P3|U2|Q4|Q9|GLEX|B350|BE20|SW4|DH8|ATL2|E2|R1)/, "surveillance"],
  [/^(C17|C5M|C130|C30J|C160|A400|IL76|C27|CN35|C295|A124|Y20)/, "transport"],
]
/** Avions signalés comme militaires par adsb.lol, en vol. Ceux qui coupent leur transpondeur n'apparaissent pas. */
export function parsePlanes(json: unknown): Plane[] {
  return arr(obj(json).ac).flatMap((x) => {
    const a = obj(x), lat = num(a.lat), lon = num(a.lon), type = String(a.t ?? "").trim().toUpperCase()
    if (lat == null || lon == null || a.alt_baro === "ground" || Math.abs(lat) > 90 || Math.abs(lon) > 180) return []
    return [{ id: String(a.hex ?? `${lat},${lon}`), call: String(a.flight ?? a.r ?? "").trim(), type, role: ROLES.find(([re]) => re.test(type))?.[1] ?? "autre", lon, lat, alt: num(a.alt_baro), track: num(a.track) }]
  })
}

export const ZONES: { id: string; name: string; box: [number, number, number, number] }[] = [
  { id: "moyenorient", name: "Moyen-Orient", box: [30, 12, 63, 40] },
  { id: "europeest", name: "Europe de l'Est et mer Noire", box: [17, 40, 45, 61] },
  { id: "taiwan", name: "Taïwan et mer de Chine", box: [105, 5, 128, 30] },
  { id: "coree", name: "Corée et Japon", box: [124, 31, 146, 46] },
  { id: "caraibes", name: "Caraïbes", box: [-90, 9, -59, 27] },
]
export function planesByZone(p: Plane[]) {
  return ZONES.map((z) => {
    const i = p.filter((a) => a.lon >= z.box[0] && a.lon <= z.box[2] && a.lat >= z.box[1] && a.lat <= z.box[3])
    return { id: z.id, name: z.name, n: i.length, tankers: i.filter((a) => a.role === "ravitailleur").length, watch: i.filter((a) => a.role === "surveillance").length }
  })
}

// ─── Trafic des détroits (PortWatch, FMI) ───────────────────────────────────
export type Traffic = { date: string; day: number; avg7: number; avg90: number; chgPct: number; tanker7: number | null; tankerChgPct: number | null; spark: number[] }
const isoDay = (v: unknown): string | null => { const n = num(v); if (n != null && n > 1e11) return new Date(n).toISOString().slice(0, 10); return typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null }

/** Navires par jour et par point de passage : moyenne sur 7 jours face aux 90 jours qui précèdent. */
export function parseTraffic(json: unknown): Record<string, Traffic> {
  const e = obj(obj(json).error)
  if (e.message) throw new Error(`PortWatch : ${e.code === 429 ? "limite de requêtes (HTTP 429)" : String(e.message)}`)
  const rows = arr(obj(json).features).map((f) => obj(obj(f).attributes))
  const out: Record<string, Traffic> = {}
  for (const [id, g] of Object.entries(CHOKE_GEO)) {
    const s = rows.filter((r) => g.port.test(String(r.portname ?? ""))).flatMap((r) => { const date = isoDay(r.date), n = num(r.n_total); return date && n != null ? [{ date, n, t: num(r.n_tanker) }] : [] }).sort((a, b) => a.date.localeCompare(b.date))
    if (s.length < 35) continue
    const last = s.slice(-7), base = s.slice(-97, -7), avg7 = mean(last.map((x) => x.n))!, avg90 = mean(base.map((x) => x.n))!
    const t7 = mean(last.flatMap((x) => (x.t == null ? [] : [x.t]))), t90 = mean(base.flatMap((x) => (x.t == null ? [] : [x.t])))
    if (!avg90) continue
    out[id] = { date: s.at(-1)!.date, day: s.at(-1)!.n, avg7, avg90, chgPct: (avg7 / avg90 - 1) * 100, tanker7: t7, tankerChgPct: t7 != null && t90 ? (t7 / t90 - 1) * 100 : null, spark: s.slice(-90).map((_, i, a) => mean(a.slice(Math.max(0, i - 6), i + 1).map((x) => x.n))!) }
  }
  return out
}

// ─── Alertes croisées ───────────────────────────────────────────────────────
export type CrossInput = { id: string; name: string; news: { level: string; ratio: number | null }; traffic: Traffic | null; assets: { symbol: string; changePct: number | null; sigmaPct: number | null }[]; hot: { name: string; z: number }[]; disasters: GeoEvent[] }
/** Un signal seul est souvent du bruit : l'alerte se lève quand plusieurs sources indépendantes bougent au même endroit. */
export function crossAlert(c: CrossInput) {
  const signals: { kind: string; text: string }[] = []
  if (/hausse/i.test(c.news.level)) signals.push({ kind: "Presse", text: `actualité ${c.news.level.toLowerCase()}${c.news.ratio != null ? ` (${c.news.ratio.toFixed(1).replace(".", ",")} fois le rythme habituel)` : ""}` })
  if (c.traffic && c.traffic.chgPct <= -15) signals.push({ kind: "Trafic", text: `${Math.abs(c.traffic.chgPct).toFixed(0)} % de navires en moins sur 7 jours` })
  const mv = c.assets.filter((a) => a.changePct != null && a.sigmaPct && Math.abs(a.changePct) >= 1.5 * a.sigmaPct)
  if (mv.length) signals.push({ kind: "Marché", text: mv.map((a) => `${a.symbol} ${a.changePct! > 0 ? "+" : ""}${a.changePct!.toFixed(1).replace(".", ",")} %`).join(", ") + ", mouvement inhabituel" })
  if (c.hot.length) signals.push({ kind: "Pays", text: `tensions au-dessus de la normale : ${c.hot.map((h) => h.name).join(", ")}` })
  if (c.disasters.length) signals.push({ kind: "Catastrophe", text: c.disasters[0].title })
  const n = signals.length
  return { id: c.id, name: c.name, signals, level: n >= 3 ? "alerte" as const : n === 2 ? "surveiller" as const : "calme" as const }
}

/** Écart-type des variations quotidiennes (en %), hors dernière séance. */
export function dailySigma(closes: number[], n = 60): number | null {
  const r = closes.slice(-n - 2, -1).flatMap((c, i, a) => (i && a[i - 1] > 0 ? [(c / a[i - 1] - 1) * 100] : []))
  if (r.length < 20) return null
  const m = mean(r)!
  return Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1))
}

// ─── Score de risque par pays ───────────────────────────────────────────────
export type CountryInput = {
  geo: { z: number | null; pct: number | null } | null
  /** stabilité politique de la Banque mondiale, d'environ -2,5 à +2,5 */
  stability: number | null
  macro: { inflation: number | null; growth: number | null; debt: number | null; budget: number | null; current: number | null }
  market: { drawdown: number | null; vol: number | null } | null
}
export const RISK_WEIGHTS = { geo: 35, politique: 20, economie: 25, marche: 20 } as const
const ramp = (v: number | null, calm: number, bad: number) => (v == null ? null : clamp(((v - calm) / (bad - calm)) * 100))
const avgOf = (v: (number | null)[]) => mean(v.filter((x): x is number => x != null))

/** Note de 0 (calme) à 100 (risque extrême). Les parties sans donnée sont retirées et le poids est réparti sur les autres. */
export function countryScore(c: CountryInput) {
  const parts = {
    geo: c.geo ? avgOf([c.geo.pct, ramp(c.geo.z, -1, 3)]) : null,
    politique: ramp(c.stability, 1.2, -2),
    economie: avgOf([c.macro.inflation == null ? null : ramp(Math.abs(c.macro.inflation - 2), 0, 18), ramp(c.macro.growth, 4, -2), ramp(c.macro.debt, 40, 160), ramp(c.macro.budget, 0, -8), ramp(c.macro.current, 2, -8)]),
    marche: c.market ? avgOf([ramp(c.market.drawdown, 0, -35), ramp(c.market.vol, 10, 45)]) : null,
  }
  let w = 0, s = 0
  for (const k of Object.keys(parts) as (keyof typeof parts)[]) { const v = parts[k]; if (v != null) { w += RISK_WEIGHTS[k]; s += RISK_WEIGHTS[k] * v } }
  // Moins de la moitié du poids renseignée : pas de note plutôt qu'une note trompeuse
  const score = w >= 50 ? s / w : null
  return { parts, coverage: w, score, level: riskLevel(score) }
}
export const riskLevel = (s: number | null) => (s == null ? "non noté" : s < 25 ? "faible" : s < 40 ? "modéré" : s < 55 ? "élevé" : "très élevé")

export function marketStress(closes: number[]) {
  if (closes.length < 60) return null
  const y = closes.slice(-252), hi = Math.max(...y), d = dailySigma(closes, 20)
  return { drawdown: hi > 0 ? (closes.at(-1)! / hi - 1) * 100 : null, vol: d == null ? null : d * Math.sqrt(252) }
}

/** Dernière valeur par pays (codes à 3 lettres) dans une réponse de la Banque mondiale. */
export function parseWbLatest(json: unknown): Record<string, { value: number; year: string }> {
  const out: Record<string, { value: number; year: string }> = {}
  for (const x of arr(arr(json)[1])) { const r = obj(x), v = num(r.value), iso = String(r.countryiso3code ?? ""), y = String(r.date ?? ""); if (v != null && iso && (!out[iso] || out[iso].year < y)) out[iso] = { value: v, year: y } }
  return out
}
/** FMI DataMapper : une année au choix, tous pays (les années à venir sont des prévisions). */
export function parseImf(json: unknown, code: string, year: number): Record<string, number> {
  return Object.fromEntries(Object.entries(obj(obj(obj(json).values)[code])).flatMap(([iso, s]) => { const v = num(obj(s)[String(year)]); return v == null ? [] : [[iso, v]] }))
}

// ─── Pays cités dans l'actualité ────────────────────────────────────────────
const EN: Record<string, string> = { USA: "united states|u\\.s\\.|white house|washington", CAN: "canada|canadian", MEX: "mexico|mexican", BRA: "brazil", ARG: "argentin", CHL: "chile", COL: "colombia", PER: "peru", VEN: "venezuela", GBR: "britain|u\\.k\\.|british|united kingdom", DEU: "german", FRA: "france|french", ITA: "italy|italian", ESP: "spain|spanish", PRT: "portug", NLD: "netherlands|dutch", BEL: "belgi", CHE: "switzerland|swiss", SWE: "swed", NOR: "norway|norweg", DNK: "denmark|danish|greenland", FIN: "finland|finnish", POL: "poland|polish", HUN: "hungar", UKR: "ukrain|kyiv", RUS: "russia|kremlin|putin|moscow", TUR: "turkey|turkish|türkiye|ankara", ISR: "israel|gaza", SAU: "saudi", EGY: "egypt", TUN: "tunisia", ZAF: "south africa", CHN: "china|chinese|beijing", HKG: "hong kong", TWN: "taiwan", JPN: "japan|tokyo", KOR: "south korea|seoul", IND: "india(?!na)", IDN: "indonesia", MYS: "malaysia", PHL: "philippin", THA: "thailand|thai\\b", VNM: "vietnam", AUS: "australia", IRN: "iran|tehran", CUB: "cuba", SYR: "syria", LBN: "leban|hezbollah", YEM: "yemen|houthi", QAT: "qatar", PAK: "pakistan", IRQ: "iraq", PRK: "north korea|pyongyang" }
const FR: Record<string, string> = { IRN: "Iran", CUB: "Cuba", SYR: "Syrie", LBN: "Liban", YEM: "Yémen", QAT: "Qatar", PAK: "Pakistan", IRQ: "Irak", PRK: "Corée du Nord" }
const RE = Object.entries(EN).map(([iso, p]) => [iso, new RegExp(`\\b(?:${p})`, "i")] as const)
export const countryName = (iso: string) => GPR_COUNTRIES.find((c) => c.iso === iso)?.name ?? FR[iso] ?? iso
export const countriesIn = (title: string) => RE.filter(([, re]) => re.test(title)).map(([iso]) => iso)
/** Nom anglais simple d'un pays, pour chercher ses titres dans la presse. */
export const EN_NAME: Record<string, string> = { USA: "United States", CAN: "Canada", MEX: "Mexico", BRA: "Brazil", ARG: "Argentina", CHL: "Chile", COL: "Colombia", PER: "Peru", VEN: "Venezuela", GBR: "United Kingdom", DEU: "Germany", FRA: "France", ITA: "Italy", ESP: "Spain", PRT: "Portugal", NLD: "Netherlands", BEL: "Belgium", CHE: "Switzerland", SWE: "Sweden", NOR: "Norway", DNK: "Denmark", FIN: "Finland", POL: "Poland", HUN: "Hungary", UKR: "Ukraine", RUS: "Russia", TUR: "Turkey", ISR: "Israel", SAU: "Saudi Arabia", EGY: "Egypt", TUN: "Tunisia", ZAF: "South Africa", CHN: "China", HKG: "Hong Kong", TWN: "Taiwan", JPN: "Japan", KOR: "South Korea", IND: "India", IDN: "Indonesia", MYS: "Malaysia", PHL: "Philippines", THA: "Thailand", VNM: "Vietnam", AUS: "Australia" }

export function newsByCountry(items: { title: string; date: string | null }[], now = Date.now(), days = 2) {
  const n: Record<string, number> = {}
  for (const i of items) { const t = i.date ? Date.parse(i.date) : NaN; if (!Number.isFinite(t) || now - t > days * DAY) continue; for (const iso of countriesIn(i.title)) n[iso] = (n[iso] ?? 0) + 1 }
  return n
}

// ─── Marchés de prédiction ──────────────────────────────────────────────────
export type PredTheme = "fed" | "geo" | "elections" | "eco"
export type Outcome = { label: string; prob: number; d1: number | null; d7: number | null }
export type PredEvent = { id: string; theme: PredTheme; title: string; original: string; end: string | null; volume24: number; liquidity: number; exclusive: boolean; outcomes: Outcome[]; more: number; countries: string[] }
const MONTHS: Record<string, string> = { January: "janvier", February: "février", March: "mars", April: "avril", May: "mai", June: "juin", July: "juillet", August: "août", September: "septembre", October: "octobre", November: "novembre", December: "décembre" }
/** Traduction des intitulés les plus courants ; les autres restent en anglais plutôt que d'être mal traduits. */
export function frTitle(t: string) {
  let m = t.match(/^Fed Decision in (\w+)\??$/i); if (m && MONTHS[m[1]]) return `Décision de la Fed en ${MONTHS[m[1]]}`
  m = t.match(/^How many Fed rate cuts in (\d{4})\??$/i); if (m) return `Nombre de baisses de taux de la Fed en ${m[1]}`
  m = t.match(/^French Presidential Election (First Round )?Winner/i); if (m) return m[1] ? "Présidentielle française : premier tour" : "Présidentielle française : vainqueur"
  m = t.match(/^Presidential Election Winner (\d{4})/i); if (m) return `Présidentielle américaine ${m[1]} : vainqueur`
  m = t.match(/^(US|U\.S\.) recession (in|by end of) (\d{4})\??$/i); if (m) return `Récession américaine en ${m[3]}`
  return t
}
export function frOutcome(o: string) {
  if (/^no change$/i.test(o)) return "Pas de changement"
  if (/^yes$/i.test(o)) return "Oui"
  const c = o.match(/^(\d+)(\+)? \((\d+)\+? bps\)$/i)
  if (c) return `${c[1]} baisse${+c[1] > 1 ? "s" : ""}${c[2] ? " ou plus" : ""} (${c[3]} pb)`
  const m = o.match(/^(\d+\+?) bps (decrease|increase)$/i)
  if (m) return `${m[2].toLowerCase() === "decrease" ? "Baisse" : "Hausse"} de ${m[1].replace("+", "")} pb${m[1].includes("+") ? " ou plus" : ""}`
  const d = o.match(/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})(?:, (\d{4}))?$/)
  return d ? `d'ici le ${d[2] === "1" ? "1er" : d[2]} ${MONTHS[d[1]]}${d[3] ? ` ${d[3]}` : ""}` : o
}
/** Paris sur la personne plutôt que sur l'économie ou la politique : écartés. */
const SKIP = /\b(die|dies|death|dead|killed|affair|divorce|custody|arrest|arrested|indicted|assassinat|suicide|tweet|say|nickname|wear)\w*\b/i

export function parsePredictions(json: unknown, theme: PredTheme, minLiquidity = 5000): PredEvent[] {
  return arr(json).flatMap((x) => {
    const e = obj(x), title = String(e.title ?? "").trim(), end = typeof e.endDate === "string" ? e.endDate.slice(0, 10) : null
    if (!title || SKIP.test(title) || e.closed === true) return []
    const all = arr(e.markets).flatMap((y) => {
      const m = obj(y)
      if (m.closed === true || m.active === false) return []
      let p: number | null = null
      try { const v = typeof m.outcomePrices === "string" ? JSON.parse(m.outcomePrices) : m.outcomePrices; p = num(arr(v)[0]) } catch { p = null }
      if (p == null) return []
      const pt = (v: unknown) => { const n = num(v); return n == null ? null : n * 100 }
      return [{ label: frOutcome(String(m.groupItemTitle || "Yes").trim()), prob: p * 100, d1: pt(m.oneDayPriceChange), d7: pt(m.oneWeekPriceChange) }]
    })
    const liquidity = num(e.liquidity) ?? 0
    if (!all.length || liquidity < minLiquidity) return []
    // negRisk : issues qui s'excluent (leurs probabilités font environ 100 %). Sinon, ce sont des échéances ou des seuils séparés.
    const exclusive = e.negRisk === true, outcomes = exclusive ? all.slice().sort((a, b) => b.prob - a.prob) : all
    return [{ id: String(e.id), theme, title: frTitle(title), original: title, end, volume24: num(e.volume24hr) ?? 0, liquidity, exclusive, outcomes: outcomes.slice(0, 6), more: Math.max(0, outcomes.length - 6), countries: countriesIn(title) }]
  })
}

/** Plus fortes variations sur une semaine, en points de probabilité. */
export function predMovers(ev: PredEvent[], n = 8) {
  return ev.flatMap((e) => { const o = e.outcomes.filter((x) => x.d7 != null).sort((a, b) => Math.abs(b.d7!) - Math.abs(a.d7!))[0]; return o && Math.abs(o.d7!) >= 3 ? [{ id: e.id, title: e.title, label: o.label, prob: o.prob, d7: o.d7! }] : [] }).sort((a, b) => Math.abs(b.d7) - Math.abs(a.d7)).slice(0, n)
}

export const chokeName = (id: string) => CHOKEPOINTS.find((c) => c.id === id)?.name ?? id
