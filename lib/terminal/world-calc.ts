/**
 * Calculs purs pour la macro mondiale, le forex, la géopolitique et les actualités :
 * lecture des formats (SDMX CSV, RSS, GDELT, ForexFactory, FINRA), indicateurs composites, scores.
 */
import type { Obs } from "./macro-calc"

// ─── Pays et banques centrales ───────────────────────────────────────────────
export type Country = { ccy: string; name: string; flag: string; bis: string; oecd: string; wb: string; cb: string; cbName: string }
export const COUNTRIES: Country[] = [
  { ccy: "USD", name: "États-Unis", flag: "🇺🇸", bis: "US", oecd: "USA", wb: "US", cb: "Fed", cbName: "Réserve fédérale" },
  { ccy: "EUR", name: "Zone euro", flag: "🇪🇺", bis: "XM", oecd: "EA20", wb: "EMU", cb: "BCE", cbName: "Banque centrale européenne" },
  { ccy: "GBP", name: "Royaume-Uni", flag: "🇬🇧", bis: "GB", oecd: "GBR", wb: "GB", cb: "BoE", cbName: "Banque d'Angleterre" },
  { ccy: "JPY", name: "Japon", flag: "🇯🇵", bis: "JP", oecd: "JPN", wb: "JP", cb: "BoJ", cbName: "Banque du Japon" },
  { ccy: "CHF", name: "Suisse", flag: "🇨🇭", bis: "CH", oecd: "CHE", wb: "CH", cb: "BNS", cbName: "Banque nationale suisse" },
  { ccy: "CAD", name: "Canada", flag: "🇨🇦", bis: "CA", oecd: "CAN", wb: "CA", cb: "BoC", cbName: "Banque du Canada" },
  { ccy: "AUD", name: "Australie", flag: "🇦🇺", bis: "AU", oecd: "AUS", wb: "AU", cb: "RBA", cbName: "Banque de réserve d'Australie" },
  { ccy: "NZD", name: "Nouvelle-Zélande", flag: "🇳🇿", bis: "NZ", oecd: "NZL", wb: "NZ", cb: "RBNZ", cbName: "Banque de réserve de Nouvelle-Zélande" },
  { ccy: "CNY", name: "Chine", flag: "🇨🇳", bis: "CN", oecd: "CHN", wb: "CN", cb: "PBoC", cbName: "Banque populaire de Chine" },
]
export const byCcy = (ccy: string) => COUNTRIES.find((c) => c.ccy === ccy)

// ─── CSV (SDMX) ─────────────────────────────────────────────────────────────
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = [], cell = "", q = false
  const s = text.replace(/^﻿/, "")
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ",") { row.push(cell); cell = "" }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = "" }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0])
  if (!head) return []
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])))
}

/** SDMX CSV → séries par zone (REF_AREA), triées par date. Les périodes trimestrielles « 2026-Q3 » deviennent la fin du trimestre. */
export function sdmxByArea(csv: string): Record<string, Obs[]> {
  const out: Record<string, Obs[]> = {}
  for (const r of parseCsv(csv)) {
    const area = r.REF_AREA, v = parseFloat(r.OBS_VALUE)
    if (!area || !Number.isFinite(v)) continue
    (out[area] ??= []).push({ date: periodEnd(r.TIME_PERIOD), value: v })
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.date.localeCompare(b.date))
  return out
}

export function periodEnd(p: string): string {
  const q = /^(\d{4})-Q([1-4])$/.exec(p)
  if (q) return `${q[1]}-${String(+q[2] * 3).padStart(2, "0")}-28`
  if (/^\d{4}-\d{2}$/.test(p)) return `${p}-15`
  if (/^\d{4}$/.test(p)) return `${p}-12-31`
  return p.slice(0, 10)
}

// ─── Statistiques ───────────────────────────────────────────────────────────
export const last = (o: Obs[]) => o.at(-1) ?? null
export function at(obs: Obs[], date: string): Obs | null {
  let lo = 0, hi = obs.length - 1, best: Obs | null = null
  while (lo <= hi) { const m = (lo + hi) >> 1; if (obs[m].date <= date) { best = obs[m]; lo = m + 1 } else hi = m - 1 }
  return best
}
export const daysAgo = (date: string, d: number) => new Date(Date.parse(date) - d * 86_400_000).toISOString().slice(0, 10)
export function changeOver(obs: Obs[], days: number): number | null {
  const l = last(obs)
  if (!l) return null
  const a = at(obs, daysAgo(l.date, days))
  return a ? l.value - a.value : null
}
export function percentile(values: number[], v: number): number {
  if (!values.length) return 50
  return (values.filter((x) => x <= v).length / values.length) * 100
}
export function zscore(values: number[], v: number): number | null {
  if (values.length < 5) return null
  const m = values.reduce((a, b) => a + b, 0) / values.length
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - m) ** 2, 0) / values.length)
  return sd ? (v - m) / sd : 0
}
/** Fonction de répartition de la loi normale (approximation d'Abramowitz et Stegun). */
export function normCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x))
  const d = 0.3989423 * Math.exp((-x * x) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return x > 0 ? 1 - p : p
}
/** Échantillonne une série : un point tous les `stepDays` jours sur `spanDays`. */
export function sample(obs: Obs[], spanDays: number, stepDays: number): Obs[] {
  const l = last(obs)
  if (!l) return []
  const out: Obs[] = []
  for (let d = spanDays; d >= 0; d -= stepDays) { const o = at(obs, daysAgo(l.date, d)); if (o && out.at(-1)?.date !== o.date) out.push(o) }
  return out
}

// ─── Fed : trajectoire anticipée ────────────────────────────────────────────
/** Variation de taux anticipée par le marché, approchée par l'écart entre les taux des bons du Trésor et le taux effectif de la Fed. */
export function impliedPath(policy: number | null, bills: { label: string; months: number; value: number | null }[]) {
  if (policy == null) return []
  return bills.filter((b) => b.value != null).map((b) => {
    const avg = b.value!
    // Le taux d'un bon de n mois ≈ moyenne des taux attendus sur n mois : le taux de fin de période ≈ 2 × moyenne − taux actuel.
    const end = 2 * avg - policy
    return { label: b.label, months: b.months, yield: avg, endRate: end, changeBp: Math.round((end - policy) * 100), cuts25: Math.round(((policy - end) / 0.25) * 10) / 10 }
  })
}

// ─── Discours : faucon ou colombe ───────────────────────────────────────────
const HAWK = ["inflation remains elevated", "elevated", "upside risk", "tighten", "tightening", "restrictive", "raise", "hike", "higher for longer", "vigilant", "persistent", "price stability", "overheating", "strong labor market", "further increases", "reduce the balance sheet", "inflation pressures"]
const DOVE = ["cut", "cuts", "easing", "ease", "lower rates", "accommodative", "slowdown", "downside risk", "weaken", "cooling", "softening", "unemployment rose", "support the economy", "reduce rates", "disinflation", "below target", "recession", "lower the target range"]
export function hawkDove(text: string) {
  const t = text.toLowerCase()
  const count = (words: string[]) => words.reduce((n, w) => n + (t.match(new RegExp(`\\b${w.replace(/ /g, "\\s+")}\\b`, "g"))?.length ?? 0), 0)
  const h = count(HAWK), d = count(DOVE)
  const score = h + d ? (h - d) / (h + d) : 0
  return { hawk: h, dove: d, score, label: score > 0.25 ? "Faucon" : score < -0.25 ? "Colombe" : "Neutre" }
}

/** Différence mot à mot entre deux textes (plus longue sous-séquence commune). */
export function wordDiff(a: string, b: string) {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean)
  const n = A.length, m = B.length
  if (n * m > 4_000_000) return [{ type: "same" as const, text: b }]
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: { type: "same" | "add" | "del"; text: string }[] = []
  const push = (type: "same" | "add" | "del", w: string) => { const l = out.at(-1); if (l && l.type === type) l.text += " " + w; else out.push({ type, text: w }) }
  let i = 0, j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) { push("same", A[i]); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) push("del", A[i++])
    else push("add", B[j++])
  }
  while (i < n) push("del", A[i++])
  while (j < m) push("add", B[j++])
  return out
}

// ─── Liquidité ──────────────────────────────────────────────────────────────
/** Liquidité nette de la Fed = bilan − compte du Trésor − prises en pension inversées, en milliards de dollars. */
export function netLiquidity(walclM: Obs[], tgaM: Obs[], rrpB: Obs[]): Obs[] {
  return walclM.map((w) => {
    const t = at(tgaM, w.date), r = at(rrpB, w.date)
    return t ? { date: w.date, value: w.value / 1000 - t.value / 1000 - (r?.value ?? 0) } : null
  }).filter((x): x is Obs => !!x)
}

/** Corrélation des variations hebdomadaires de deux séries alignées par date. */
export function changeCorrelation(a: Obs[], b: Obs[]): number | null {
  const pairs: [number, number][] = []
  for (let i = 1; i < a.length; i++) {
    const b0 = at(b, a[i - 1].date), b1 = at(b, a[i].date)
    if (b0 && b1 && b0.value && a[i - 1].value) pairs.push([a[i].value / a[i - 1].value - 1, b1.value / b0.value - 1])
  }
  if (pairs.length < 10) return null
  const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length
  let sxy = 0, sx = 0, sy = 0
  for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sx += (x - mx) ** 2; sy += (y - my) ** 2 }
  return sx && sy ? sxy / Math.sqrt(sx * sy) : null
}

// ─── Récession ──────────────────────────────────────────────────────────────
/** Modèle de la Fed de New York (Estrella-Mishkin) : probabilité de récession à 12 mois selon la pente 10 ans − 3 mois. */
export const recessionProbability = (spread10y3m: number) => normCdf(-0.5333 - 0.633 * spread10y3m)

export type Signal = { label: string; value: string; status: "ok" | "warn" | "alert"; detail: string }
export function compositeScore(signals: Signal[]) {
  const pts = signals.reduce((s, x) => s + (x.status === "alert" ? 2 : x.status === "warn" ? 1 : 0), 0)
  const max = signals.length * 2 || 1
  return Math.round((pts / max) * 100)
}

// ─── Sentiment (peur / avidité) ─────────────────────────────────────────────
export function sentimentLabel(score: number) {
  return score >= 80 ? "Avidité extrême" : score >= 60 ? "Avidité" : score > 40 ? "Neutre" : score > 20 ? "Peur" : "Peur extrême"
}

// ─── Surprise économique ────────────────────────────────────────────────────
/** Écart du dernier chiffre à sa tendance, en écarts-types des variations passées (sans consensus disponible). */
export function surpriseVsTrend(obs: Obs[], lookback = 24): number | null {
  if (obs.length < lookback + 4) return null
  const ch = obs.slice(1).map((o, i) => o.value - obs[i].value)
  const lastCh = ch.at(-1)!
  const prev = ch.slice(-lookback - 1, -1)
  const trend = ch.slice(-4, -1).reduce((a, b) => a + b, 0) / 3
  const sd = Math.sqrt(prev.reduce((a, b) => a + (b - prev.reduce((x, y) => x + y, 0) / prev.length) ** 2, 0) / prev.length)
  return sd ? (lastCh - trend) / sd : null
}

/** Valeur numérique d'un chiffre publié (« 3.2% », « 250K », « -1.5B »). */
export function parseFigure(s: string | null | undefined): number | null {
  if (!s) return null
  const m = /(-?\d+(?:[.,]\d+)?)\s*([KMBT%])?/i.exec(s.replace(/\s/g, ""))
  if (!m) return null
  const v = parseFloat(m[1].replace(",", "."))
  const mult = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[(m[2] ?? "").toUpperCase() as "K"] ?? 1
  return v * mult
}

// ─── Calendrier ForexFactory ────────────────────────────────────────────────
export type FfEvent = { title: string; country: string; date: string; impact: string; forecast?: string; previous?: string; actual?: string }
export type CalItem = { id: string; date: string; time: string; at: number; event: string; currency: string; impact: "high" | "medium" | "low"; forecast: string | null; previous: string | null; actual: string | null }
export function parseFf(rows: FfEvent[]): CalItem[] {
  return rows
    .filter((r) => r.impact !== "Holiday")
    .map((r, i) => {
      const t = Date.parse(r.date)
      const iso = Number.isFinite(t) ? new Date(t).toISOString() : ""
      return {
        id: `ff-${r.country}-${iso}-${i}`,
        date: iso.slice(0, 10), time: iso.slice(11, 16), at: t,
        event: r.title, currency: r.country, impact: (r.impact === "High" ? "high" : r.impact === "Medium" ? "medium" : "low") as CalItem["impact"],
        forecast: r.forecast || null, previous: r.previous || null, actual: r.actual || null,
      }
    })
    .filter((e) => Number.isFinite(e.at))
    .sort((a, b) => a.at - b.at)
}

// ─── RSS ────────────────────────────────────────────────────────────────────
export type FeedItem = { title: string; link: string; date: string | null; description: string; source: string }
const unCdata = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
export function stripHtml(s: string) {
  return unCdata(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#8217;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#\d+;/g, " ").replace(/\s+/g, " ").trim()
}
export function parseRss(xml: string, source: string): FeedItem[] {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []
  const tag = (s: string, t: string) => { const m = new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)<\\/${t}>`, "i").exec(s); return m ? stripHtml(m[1]) : "" }
  return items.map((it) => {
    const link = tag(it, "link") || (/<link[^>]*href="([^"]+)"/i.exec(it)?.[1] ?? "")
    const d = tag(it, "pubDate") || tag(it, "updated") || tag(it, "dc:date")
    const t = d ? Date.parse(d) : NaN
    return { title: tag(it, "title"), link: link.trim(), date: Number.isFinite(t) ? new Date(t).toISOString() : null, description: tag(it, "description") || tag(it, "summary"), source }
  }).filter((x) => x.title)
}

// ─── GDELT ──────────────────────────────────────────────────────────────────
export type GdeltPoint = { date: string; value: number }
export function gdeltTimeline(json: unknown): GdeltPoint[] {
  const tl = (json as { timeline?: { data?: { date: string; value: number }[] }[] })?.timeline?.[0]?.data ?? []
  return tl.map((d) => ({ date: `${d.date.slice(0, 4)}-${d.date.slice(4, 6)}-${d.date.slice(6, 8)}T${d.date.slice(9, 11) || "00"}:00:00Z`, value: d.value }))
}
/** Regroupe par jour (somme pour un volume, moyenne pour un ton). */
export function daily(points: GdeltPoint[], mode: "sum" | "avg"): Obs[] {
  const m = new Map<string, number[]>()
  for (const p of points) { const d = p.date.slice(0, 10); (m.get(d) ?? m.set(d, []).get(d)!).push(p.value) }
  return [...m.entries()].sort().map(([date, v]) => ({ date, value: mode === "sum" ? v.reduce((a, b) => a + b, 0) : v.reduce((a, b) => a + b, 0) / v.length }))
}
/** Intensité d'un thème : volume des 7 derniers jours rapporté à la moyenne des 23 jours précédents. */
export function heat(vol: Obs[]) {
  const recent = vol.slice(-7), base = vol.slice(-30, -7)
  const avg = (a: Obs[]) => (a.length ? a.reduce((s, o) => s + o.value, 0) / a.length : 0)
  const r = avg(recent), b = avg(base)
  const ratio = b ? r / b : null
  return { recent: r, base: b, ratio, level: ratio == null ? "n/d" : ratio >= 1.6 ? "En forte hausse" : ratio >= 1.2 ? "En hausse" : ratio <= 0.7 ? "En baisse" : "Stable" }
}
export type GdeltArticle = { url: string; title: string; seendate: string; domain: string; sourcecountry?: string; language?: string }
export function gdeltArticles(json: unknown): GdeltArticle[] {
  return ((json as { articles?: GdeltArticle[] })?.articles ?? []).map((a) => ({ ...a, seendate: a.seendate ? `${a.seendate.slice(0, 4)}-${a.seendate.slice(4, 6)}-${a.seendate.slice(6, 8)}T${a.seendate.slice(9, 11)}:${a.seendate.slice(11, 13)}:00Z` : "" }))
}

// ─── Thèmes géopolitiques ───────────────────────────────────────────────────
export type GeoTheme = { id: string; label: string; query: string; assets: { symbol: string; dir: "up" | "down" | "mixed"; why: string }[] }
export const GEO_THEMES: GeoTheme[] = [
  { id: "war", label: "Conflits armés", query: '(war OR airstrike OR invasion OR "military escalation")', assets: [{ symbol: "XAUUSD", dir: "up", why: "valeur refuge" }, { symbol: "USOIL", dir: "up", why: "risque sur l'offre" }, { symbol: "USDCHF", dir: "down", why: "franc suisse refuge" }, { symbol: "SPX", dir: "down", why: "aversion au risque" }] },
  { id: "mideast", label: "Moyen-Orient", query: '(Iran OR Israel OR Gaza OR "Strait of Hormuz" OR Houthi)', assets: [{ symbol: "USOIL", dir: "up", why: "pétrole du Golfe et détroit d'Ormuz" }, { symbol: "XAUUSD", dir: "up", why: "valeur refuge" }] },
  { id: "russia", label: "Russie, Ukraine", query: "(Russia Ukraine OR Kremlin OR NATO)", assets: [{ symbol: "NATGAS", dir: "up", why: "gaz européen" }, { symbol: "EURUSD", dir: "down", why: "exposition de l'Europe" }, { symbol: "GER40", dir: "down", why: "industrie européenne" }] },
  { id: "taiwan", label: "Chine, Taïwan", query: '(Taiwan OR "South China Sea" OR "Chinese military")', assets: [{ symbol: "NAS100", dir: "down", why: "semi-conducteurs" }, { symbol: "USDJPY", dir: "down", why: "yen refuge" }, { symbol: "AUDUSD", dir: "down", why: "lien avec la Chine" }] },
  { id: "tariffs", label: "Droits de douane, commerce", query: '(tariff OR tariffs OR "trade war" OR "export controls")', assets: [{ symbol: "SPX", dir: "down", why: "marges et croissance" }, { symbol: "USDCNH", dir: "up", why: "yuan sous pression" }, { symbol: "COPPER", dir: "down", why: "demande industrielle" }] },
  { id: "sanctions", label: "Sanctions", query: "(sanctions OR embargo OR \"asset freeze\")", assets: [{ symbol: "USOIL", dir: "mixed", why: "flux de brut détournés" }, { symbol: "XAUUSD", dir: "up", why: "réserves hors dollar" }] },
  { id: "elections", label: "Élections, politique", query: '(election OR "snap election" OR "government collapse" OR impeachment)', assets: [{ symbol: "EURUSD", dir: "mixed", why: "risque politique européen" }, { symbol: "GBPUSD", dir: "mixed", why: "risque politique britannique" }] },
  { id: "energy", label: "Énergie, OPEP", query: '(OPEC OR "oil supply" OR "gas supply" OR "pipeline attack")', assets: [{ symbol: "USOIL", dir: "mixed", why: "offre de pétrole" }, { symbol: "USDCAD", dir: "mixed", why: "pétrodevise" }] },
  { id: "fiscal", label: "Dette et budgets", query: '("debt ceiling" OR "government shutdown" OR "sovereign downgrade" OR "bond vigilantes")', assets: [{ symbol: "US10Y", dir: "up", why: "prime de risque sur les taux" }, { symbol: "XAUUSD", dir: "up", why: "défiance budgétaire" }] },
  { id: "shipping", label: "Détroits et transport maritime", query: '("Red Sea" OR "Suez Canal" OR "Bab el-Mandeb" OR "Strait of Hormuz" OR "Panama Canal" OR "Malacca" OR "shipping attack" OR "tanker seized")', assets: [{ symbol: "USOIL", dir: "up", why: "pétrole bloqué ou détourné" }, { symbol: "UKOIL", dir: "up", why: "Brent, référence maritime" }, { symbol: "NATGAS", dir: "up", why: "GNL transporté par mer" }] },
  { id: "cyber", label: "Cyberattaques", query: '(cyberattack OR ransomware OR "critical infrastructure attack")', assets: [{ symbol: "SPX", dir: "down", why: "aversion au risque" }] },
]

// ─── Actualités : symboles concernés et impact ──────────────────────────────
const TAGS: [RegExp, string[]][] = [
  [/\b(fed|fomc|powell|federal reserve|treasury yields?|us inflation|payrolls|jobs report|cpi)\b/i, ["DXY", "US10Y", "SPX", "XAUUSD"]],
  [/\b(ecb|lagarde|euro ?zone|eurozone)\b/i, ["EURUSD", "GER40"]],
  [/\b(bank of england|boe|bailey|uk inflation|sterling|pound)\b/i, ["GBPUSD", "UK100"]],
  [/\b(bank of japan|boj|ueda|yen|japan)\b/i, ["USDJPY", "JP225"]],
  [/\b(snb|swiss franc|switzerland)\b/i, ["USDCHF"]],
  [/\b(bank of canada|canada|canadian)\b/i, ["USDCAD"]],
  [/\b(rba|australia|australian)\b/i, ["AUDUSD"]],
  [/\b(rbnz|new zealand)\b/i, ["NZDUSD"]],
  [/\b(china|chinese|pboc|beijing|yuan)\b/i, ["USDCNH", "COPPER", "AUDUSD"]],
  [/\b(oil|crude|opec|brent|wti)\b/i, ["USOIL", "UKOIL", "USDCAD"]],
  [/\b(gold|bullion)\b/i, ["XAUUSD"]],
  [/\b(natural gas|lng)\b/i, ["NATGAS"]],
  [/\b(bitcoin|crypto|ethereum)\b/i, ["BTCUSD", "ETHUSD"]],
  [/\b(nvidia|semiconductor|chips?|ai stocks|nasdaq|tech stocks)\b/i, ["NAS100"]],
  [/\b(wall street|s&p 500|stocks|equities)\b/i, ["SPX"]],
]
const HIGH = /\b(rate (cut|hike|decision)|raises rates|cuts rates|emergency|default|invasion|war|sanctions|tariffs?|recession|crash|surge[sd]?|plunge[sd]?|record high|record low|downgrade|resign|collapse|ceasefire|attack)\b/i
export function tagNews(title: string) {
  const symbols = [...new Set(TAGS.filter(([re]) => re.test(title)).flatMap(([, s]) => s))]
  return { symbols, impact: HIGH.test(title) ? "high" as const : symbols.length ? "medium" as const : "low" as const }
}

// ─── Forex : force des devises et fondamentaux ──────────────────────────────
export const MAJORS: { pair: string; base: string; quote: string }[] = [
  { pair: "EURUSD", base: "EUR", quote: "USD" }, { pair: "GBPUSD", base: "GBP", quote: "USD" }, { pair: "USDJPY", base: "USD", quote: "JPY" },
  { pair: "USDCHF", base: "USD", quote: "CHF" }, { pair: "USDCAD", base: "USD", quote: "CAD" }, { pair: "AUDUSD", base: "AUD", quote: "USD" }, { pair: "NZDUSD", base: "NZD", quote: "USD" },
]
/** Force de chaque devise face au dollar à partir des 7 paires majeures ; le dollar = moyenne inverse. Variations en %. */
export function currencyStrength(changes: Record<string, number | null>) {
  const vsUsd: Record<string, number> = {}
  for (const m of MAJORS) {
    const c = changes[m.pair]
    if (c == null) continue
    if (m.quote === "USD") vsUsd[m.base] = c
    else vsUsd[m.quote] = (1 / (1 + c / 100) - 1) * 100
  }
  const others = Object.values(vsUsd)
  if (!others.length) return []
  const usd = -others.reduce((a, b) => a + b, 0) / others.length
  const all: Record<string, number> = { USD: 0, ...vsUsd }
  // Force relative : écart à la moyenne de toutes les devises
  const mean = Object.values(all).reduce((a, b) => a + b, 0) / Object.values(all).length
  return Object.entries(all).map(([ccy, v]) => ({ ccy, score: v - mean, vsUsd: ccy === "USD" ? usd : v })).sort((a, b) => b.score - a.score)
}

export type FxFactor = { label: string; value: string; vote: number; detail: string }
/** Score fondamental d'une paire : chaque facteur vote de −1 (baissier) à +1 (haussier) pour la devise de base. */
export function fxScore(f: {
  rateBase: number | null; rateQuote: number | null; rateBase6m: number | null; rateQuote6m: number | null
  cpiBase: number | null; cpiQuote: number | null; cliBase: number | null; cliQuote: number | null
  cotIndex: number | null; pppDeviation: number | null; momentum3m: number | null
  /** écart d'anticipations de taux (base − cotation), en points de base sur l'horizon 2 ans */
  pricingGap?: number | null
  /** variation sur 3 mois de l'écart de taux de marché (base − cotation), en points */
  spreadChg3m?: number | null
  spreadTenor?: string
}) {
  const out: FxFactor[] = []
  const pct = (v: number | null, d = 2) => (v == null ? "n/d" : `${v.toFixed(d)} %`)
  if (f.rateBase != null && f.rateQuote != null) {
    const diff = f.rateBase - f.rateQuote
    out.push({ label: "Écart de taux directeurs (portage)", value: `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} pt`, vote: Math.max(-1, Math.min(1, diff / 2)), detail: `${pct(f.rateBase)} contre ${pct(f.rateQuote)}` })
    if (f.rateBase6m != null && f.rateQuote6m != null) {
      const d6 = diff - (f.rateBase6m - f.rateQuote6m)
      out.push({ label: "Évolution de l'écart sur 6 mois", value: `${d6 >= 0 ? "+" : ""}${d6.toFixed(2)} pt`, vote: Math.max(-1, Math.min(1, d6)), detail: d6 > 0 ? "l'écart se creuse en faveur de la devise de base" : d6 < 0 ? "l'écart se réduit" : "stable" })
    }
    if (f.cpiBase != null && f.cpiQuote != null) {
      const real = f.rateBase - f.cpiBase - (f.rateQuote - f.cpiQuote)
      out.push({ label: "Écart de taux réels", value: `${real >= 0 ? "+" : ""}${real.toFixed(2)} pt`, vote: Math.max(-1, Math.min(1, real / 2)), detail: `taux réel ${pct(f.rateBase - f.cpiBase)} contre ${pct(f.rateQuote - f.cpiQuote)}` })
    }
  }
  if (f.pricingGap != null) out.push({ label: "Anticipations de taux", value: `${f.pricingGap >= 0 ? "+" : ""}${f.pricingGap} pb`, vote: Math.max(-1, Math.min(1, f.pricingGap / 75)), detail: f.pricingGap > 0 ? "le marché attend une politique plus dure pour la devise de base" : f.pricingGap < 0 ? "le marché attend une politique plus souple pour la devise de base" : "anticipations équivalentes" })
  if (f.spreadChg3m != null) out.push({ label: `Écart de taux ${f.spreadTenor ?? "de marché"} sur 3 mois`, value: `${f.spreadChg3m >= 0 ? "+" : ""}${f.spreadChg3m.toFixed(2)} pt`, vote: Math.max(-1, Math.min(1, f.spreadChg3m / 0.4)), detail: f.spreadChg3m > 0 ? "l'écart se creuse en faveur de la devise de base" : "l'écart se réduit au détriment de la devise de base" })
  if (f.cliBase != null && f.cliQuote != null) {
    const d = f.cliBase - f.cliQuote
    out.push({ label: "Indicateur avancé OCDE", value: `${d >= 0 ? "+" : ""}${d.toFixed(2)}`, vote: Math.max(-1, Math.min(1, d)), detail: "dynamique économique attendue à 6-9 mois" })
  }
  if (f.cotIndex != null) out.push({ label: "Positionnement COT (contrarien aux extrêmes)", value: `${f.cotIndex.toFixed(0)}/100`, vote: f.cotIndex >= 85 ? -0.5 : f.cotIndex <= 15 ? 0.5 : (f.cotIndex - 50) / 100, detail: f.cotIndex >= 85 ? "spéculateurs très acheteurs : retournement possible" : f.cotIndex <= 15 ? "spéculateurs très vendeurs : rebond possible" : "suivi de tendance" })
  if (f.pppDeviation != null) out.push({ label: "Valeur d'équilibre (PPA)", value: `${f.pppDeviation >= 0 ? "+" : ""}${f.pppDeviation.toFixed(0)} %`, vote: Math.max(-0.5, Math.min(0.5, -f.pppDeviation / 60)), detail: f.pppDeviation > 0 ? "devise de base chère à long terme" : "devise de base bon marché à long terme" })
  if (f.momentum3m != null) out.push({ label: "Tendance de prix sur 3 mois", value: pct(f.momentum3m, 1), vote: Math.max(-1, Math.min(1, f.momentum3m / 4)), detail: "le marché confirme-t-il les fondamentaux ?" })
  const score = out.length ? out.reduce((s, x) => s + x.vote, 0) / out.length : 0
  return { factors: out, score, label: score > 0.25 ? "Haussier" : score < -0.25 ? "Baissier" : "Neutre" }
}

/** Régression linéaire simple y = a + b·x (juste valeur de l'or selon les taux réels, par exemple). */
export function linreg(x: number[], y: number[]) {
  const n = Math.min(x.length, y.length)
  if (n < 10) return null
  const mx = x.slice(0, n).reduce((a, b) => a + b, 0) / n, my = y.slice(0, n).reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
  const b = sxx ? sxy / sxx : 0
  return { a: my - b * mx, b, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 }
}

// ─── FINRA ──────────────────────────────────────────────────────────────────
/** Fichier quotidien FINRA « Date|Symbol|ShortVolume|ShortExemptVolume|TotalVolume|Market » → symbole → [vente à découvert, total]. */
export function parseFinra(text: string, only?: Set<string>): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {}
  for (const line of text.split(/\r?\n/).slice(1)) {
    const p = line.split("|")
    if (p.length < 5) continue
    if (only && !only.has(p[1])) continue
    const sv = parseFloat(p[2]), tv = parseFloat(p[4])
    if (Number.isFinite(sv) && Number.isFinite(tv)) out[p[1]] = [sv, tv]
  }
  return out
}
