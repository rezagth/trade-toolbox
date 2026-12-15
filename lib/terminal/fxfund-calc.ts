/**
 * Calculs purs de l'analyse fondamentale forex : lecture des sources de taux, anticipations de taux,
 * écart de taux contre prix, réaction aux annonces, trades du journal face à l'écart de taux.
 * Aucune dépendance serveur : testé unitairement.
 */
import type { Obs } from "./macro-calc"

const MON: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" }
const sorted = (o: Obs[]) => o.filter((x) => Number.isFinite(x.value)).sort((a, b) => a.date.localeCompare(b.date))

// ─── Lecture des sources ────────────────────────────────────────────────────
/** Banque d'Angleterre (base IADB) : « DATE,IUDSNZC » puis « 02 Nov 2026,4.8059 ». */
export function parseBoeCsv(csv: string): Obs[] {
  const out: Obs[] = []
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const m = /^(\d{1,2}) (\w{3}) (\d{4}),\s*(-?[\d.]+)/.exec(line.trim())
    if (m && MON[m[2]]) out.push({ date: `${m[3]}-${MON[m[2]]}-${m[1].padStart(2, "0")}`, value: parseFloat(m[4]) })
  }
  return sorted(out)
}

/** Trésor japonais (jgbcme) : une ligne d'en-tête « Date,1Y,2Y,… » puis « 2026/12/1,1.678,1.81,… ». Les cellules « - » sont ignorées. */
export function parseMofCsv(csv: string, tenor = "2Y"): Obs[] {
  const lines = csv.split(/\r?\n/)
  const hi = lines.findIndex((l) => /^Date,/i.test(l.trim()))
  if (hi < 0) return []
  const col = lines[hi].split(",").map((s) => s.trim()).indexOf(tenor)
  if (col < 0) return []
  const out: Obs[] = []
  for (const line of lines.slice(hi + 1)) {
    const p = line.split(",")
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec((p[0] ?? "").trim())
    const v = parseFloat(p[col])
    if (m && Number.isFinite(v)) out.push({ date: `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`, value: v })
  }
  return sorted(out)
}

/** Banque du Canada (API Valet) : { observations: [{ d: "2026-12-04", SERIE: { v: "2.61" } }] }. */
export function parseValet(json: unknown, series: string): Obs[] {
  const obs = (json as { observations?: Record<string, unknown>[] })?.observations ?? []
  return sorted(obs.map((o) => ({ date: String(o.d ?? ""), value: parseFloat(String((o[series] as { v?: string } | undefined)?.v ?? "")) })).filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date)))
}

/** Fusionne plusieurs séries d'un même taux (historique + mois en cours) : la dernière source gagne en cas de doublon. */
export function mergeObs(...parts: Obs[][]): Obs[] {
  const m = new Map<string, number>()
  for (const p of parts) for (const o of p) m.set(o.date, o.value)
  return sorted([...m.entries()].map(([date, value]) => ({ date, value })))
}

/** Dernière observation à la date donnée ou avant. */
export function asOf(obs: Obs[], date: string): Obs | null {
  let lo = 0, hi = obs.length - 1, best: Obs | null = null
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (obs[mid].date <= date) { best = obs[mid]; lo = mid + 1 } else hi = mid - 1
  }
  return best
}

/** Une série dont la dernière valeur date de plus de `maxDays` jours est considérée comme périmée. */
export const isFresh = (obs: Obs[], maxDays: number, now = Date.now()) => !!obs.length && now - Date.parse(obs.at(-1)!.date) < maxDays * 86_400_000

// ─── Anticipations de taux ──────────────────────────────────────────────────
export type Pricing = {
  /** variation attendue d'ici 3 mois, en points de base (taux à 3 mois − taux directeur) */
  near: number | null
  /** variation attendue sur l'horizon du taux à 2 ans, en points de base (taux à 2 ans − taux directeur) */
  far: number | null
  /** nombre équivalent de mouvements de 25 pb sur l'horizon long (négatif = baisses) */
  moves: number | null
  /** probabilité approximative d'un mouvement de 25 pb à court terme, entre 0 et 1 */
  prob: number | null
  bias: "hausse" | "baisse" | "statu quo" | null
  label: string
}

/**
 * Anticipations de taux à partir de l'écart entre les taux de marché et le taux directeur.
 * C'est une estimation : les taux à 3 mois interbancaires incluent une petite prime de crédit (souvent 5 à 20 pb)
 * et les taux à 2 ans une prime de terme. Le seuil de 8 pb évite de lire ce bruit comme une anticipation.
 */
export function ratePricing(policy: number | null, short3m: number | null, y2: number | null, premium3m = 0): Pricing {
  const bp = (v: number | null, prem = 0) => (v == null || policy == null ? null : Math.round((v - policy - prem) * 100))
  const near = bp(short3m, premium3m), far = bp(y2)
  const ref = far ?? near
  const moves = far != null ? Math.round((far / 25) * 10) / 10 : null
  const prob = near != null ? Math.min(1, Math.abs(near) / 25) : null
  const bias = ref == null ? null : ref >= 8 ? "hausse" : ref <= -8 ? "baisse" : "statu quo"
  let label = "Données insuffisantes"
  if (bias === "statu quo") label = "Le marché ne prévoit pas de changement"
  else if (bias && moves != null) {
    const n = Math.abs(moves)
    label = `≈ ${n.toFixed(1).replace(".", ",")} ${bias === "hausse" ? "hausse" : "baisse"}${n >= 2 ? "s" : ""} de 25 pb anticipée${n >= 2 ? "s" : ""}`
  } else if (bias) label = `${bias === "hausse" ? "Hausse" : "Baisse"} attendue à court terme`
  return { near, far, moves, prob, bias, label }
}

/**
 * Prime habituelle du taux à 3 mois sur le taux directeur, mesurée aux dates où le taux directeur n'a pas bougé
 * dans les 4 mois suivants (donc sans anticipation réelle) : c'est la part de crédit et de liquidité à retirer.
 * Médiane, en points ; 0 si moins de 4 observations utilisables.
 */
export function moneyPremium(m3: Obs[], policy: Obs[], horizonDays = 120): number {
  if (!m3.length || !policy.length) return 0
  const end = policy.at(-1)!.date
  const diffs: number[] = []
  let lastMonth = ""
  for (const o of m3) {
    const month = o.date.slice(0, 7)
    if (month === lastMonth) continue // une observation par mois, même pour une série quotidienne
    lastMonth = month
    const later = new Date(Date.parse(o.date) + horizonDays * 86_400_000).toISOString().slice(0, 10)
    if (later > end) continue
    const p0 = asOf(policy, o.date), p1 = asOf(policy, later)
    if (p0 && p1 && p0.value === p1.value) diffs.push(o.value - p0.value)
  }
  if (diffs.length < 4) return 0
  const s = diffs.sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

// ─── Écart de taux contre prix ──────────────────────────────────────────────
export type Dated = { date: string; value: number }

/** Aligne deux séries datées : pour chaque date de `a`, la dernière valeur connue de `b` (au plus `maxLagDays` jours avant). */
export function align(a: Dated[], b: Dated[], maxLagDays = 45): { date: string; a: number; b: number }[] {
  const out: { date: string; a: number; b: number }[] = []
  for (const p of a) {
    const q = asOf(b, p.date)
    if (q && Date.parse(p.date) - Date.parse(q.date) <= maxLagDays * 86_400_000) out.push({ date: p.date, a: p.value, b: q.value })
  }
  return out
}

/** Écart entre deux taux (base − cotation), daté sur la série la plus fréquente. */
export function spreadSeries(base: Dated[], quote: Dated[]): Dated[] {
  const dense = base.length >= quote.length
  return align(dense ? base : quote, dense ? quote : base).map((r) => ({ date: r.date, value: dense ? r.a - r.b : r.b - r.a }))
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1)
const corr = (x: number[], y: number[]) => {
  const n = Math.min(x.length, y.length)
  if (n < 5) return null
  const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n))
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2 }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null
}

/**
 * Le prix suit-il l'écart de taux ? Régression du prix sur l'écart (fenêtre récente), prix « justifié » par l'écart,
 * écart du prix réel en écarts-types (positif = la paire est plus haute que ce que l'écart de taux justifie).
 */
export function spreadVsPrice(spread: Dated[], price: Dated[], window = 250, maxLagDays = 10) {
  const rows = align(price, spread, maxLagDays).slice(-window)
  if (rows.length < 30) return null
  const x = rows.map((r) => r.b), y = rows.map((r) => r.a)
  const mx = mean(x), my = mean(y)
  let sxy = 0, sxx = 0
  for (let i = 0; i < rows.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2 }
  const beta = sxx ? sxy / sxx : 0, alpha = my - beta * mx
  const resid = y.map((v, i) => v - (alpha + beta * x[i]))
  const sd = Math.sqrt(mean(resid.map((r) => r * r)))
  const lastRow = rows.at(-1)!
  const fair = alpha + beta * lastRow.b
  // Corrélation des variations sur 20 séances : plus parlante que celle des niveaux
  const step = 20
  const dx: number[] = [], dy: number[] = []
  for (let i = step; i < rows.length; i += 5) { dx.push(x[i] - x[i - step]); dy.push(y[i] - y[i - step]) }
  return {
    points: rows.length, beta, fair, price: lastRow.a, spread: lastRow.b,
    z: sd ? (lastRow.a - fair) / sd : null, gapPct: fair ? (lastRow.a / fair - 1) * 100 : null,
    corrLevels: corr(x, y), corrChanges: corr(dx, dy),
  }
}

/** Variation d'une série sur `days` jours calendaires (dernière valeur − valeur à cette date). */
export function changeSince(obs: Dated[], days: number): number | null {
  const l = obs.at(-1)
  if (!l) return null
  const p = asOf(obs, new Date(Date.parse(l.date) - days * 86_400_000).toISOString().slice(0, 10))
  return p ? l.value - p.value : null
}

// ─── Réaction aux annonces ──────────────────────────────────────────────────
export type HourBar = { t: number; o: number; h: number; l: number; c: number }

/**
 * Mouvement de la paire autour de chaque publication : de l'ouverture de la bougie horaire qui contient l'annonce
 * à la clôture de la suivante (environ 1 h 30). Comparé au mouvement habituel de deux bougies horaires.
 */
export function releaseReaction(bars: HourBar[], releases: number[]) {
  if (bars.length < 50) return null
  const idxOf = (ms: number) => {
    const s = Math.floor(ms / 1000)
    let lo = 0, hi = bars.length - 1, best = -1
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].t <= s) { best = mid; lo = mid + 1 } else hi = mid - 1 }
    return best
  }
  const moves: { at: number; movePct: number; rangePct: number; move4Pct: number | null }[] = []
  for (const r of releases) {
    const i = idxOf(r)
    if (i < 0 || i + 1 >= bars.length) continue
    const b0 = bars[i], b1 = bars[i + 1]
    if (r / 1000 - b0.t > 3600 || b1.t - b0.t > 3 * 3600) continue // trou de données (week-end, jour férié)
    // Sur 4 heures : de l'ouverture de la bougie de l'annonce à la clôture de la 4e, si les bougies se suivent
    const b3 = bars[i + 3]
    const move4Pct = b3 && b3.t - b0.t <= 5 * 3600 ? (b3.c / b0.o - 1) * 100 : null
    moves.push({ at: r, movePct: (b1.c / b0.o - 1) * 100, rangePct: ((Math.max(b0.h, b1.h) - Math.min(b0.l, b1.l)) / b0.o) * 100, move4Pct })
  }
  if (!moves.length) return null
  const normal: number[] = []
  for (let i = 1; i < bars.length; i++) if (bars[i].t - bars[i - 1].t <= 2 * 3600) normal.push(Math.abs(bars[i].c / bars[i - 1].o - 1) * 100)
  const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0 }
  const absMoves = moves.map((m) => Math.abs(m.movePct))
  const base = med(normal)
  return {
    n: moves.length, avgAbsPct: mean(absMoves), medAbsPct: med(absMoves), avgRangePct: mean(moves.map((m) => m.rangePct)),
    normalPct: base, ratio: base ? med(absMoves) / base : null, upShare: moves.filter((m) => m.movePct > 0).length / moves.length,
    medAbs4Pct: (() => { const v = moves.flatMap((m) => (m.move4Pct == null ? [] : [Math.abs(m.move4Pct)])); return v.length ? med(v) : null })(),
    last: moves.slice(-6).reverse(),
    moves,
  }
}

/**
 * Effet de la surprise : parmi les publications archivées (réel et prévision ForexFactory), part des hausses
 * du marché dans l'heure et demie quand le chiffre bat la prévision, et quand il la manque.
 */
export function surpriseEffect(moves: { at: number; movePct: number }[], archived: { at: number; actual: number; forecast: number }[]) {
  const byAt = new Map(moves.map((m) => [Math.floor(m.at / 60_000), m.movePct]))
  const beat: number[] = [], miss: number[] = []
  for (const a of archived) {
    const mv = byAt.get(Math.floor(a.at / 60_000))
    if (mv == null || a.actual === a.forecast) continue
    ;(a.actual > a.forecast ? beat : miss).push(mv)
  }
  const up = (v: number[]) => (v.length ? v.filter((x) => x > 0).length / v.length : null)
  return { nBeat: beat.length, upIfBeat: up(beat), nMiss: miss.length, upIfMiss: up(miss) }
}

/** Heure d'été européenne : du dernier dimanche de mars au dernier dimanche d'octobre. */
export function euDst(y: number, m: number, d: number): boolean {
  const lastSun = (mo: number) => { const x = new Date(Date.UTC(y, mo, 0)); return x.getUTCDate() - x.getUTCDay() }
  if (m < 3 || m > 10) return false
  if (m > 3 && m < 10) return true
  return m === 3 ? d >= lastSun(3) : d < lastSun(10)
}

/** Heure UTC d'une annonce publiée à `hh:mm` heure de Francfort (1) ou de Londres (0). */
export function euToUtc(date: string, hh: number, mm: number, winterOffset: 0 | 1): number {
  const [y, m, d] = date.split("-").map(Number)
  return Date.UTC(y, m - 1, d, hh - winterOffset - (euDst(y, m, d) ? 1 : 0), mm)
}

/** Réunions de politique monétaire (dates officielles vérifiées sur ecb.europa.eu et bankofengland.co.uk). */
export const ECB_DATES = ["2025-01-30", "2025-03-06", "2025-04-17", "2025-06-05", "2025-07-24", "2025-09-11", "2025-10-30", "2025-12-18", "2026-02-05", "2026-03-19", "2026-04-30", "2026-06-11", "2026-07-23", "2026-09-10", "2026-10-29", "2026-12-17"]
export const BOE_DATES = ["2025-02-06", "2025-03-20", "2025-05-08", "2025-06-19", "2025-08-07", "2025-09-18", "2025-11-06", "2025-12-18", "2026-02-05", "2026-03-19", "2026-04-30", "2026-06-18", "2026-07-30", "2026-09-17", "2026-11-05", "2026-12-17"]

/** Annonces hors États-Unis suivies : dates officielles pour les banques centrales, archive du calendrier pour le reste. */
export const OTHER_RELEASES: { key: string; label: string; currency: string; match: RegExp; known?: { dates: string[]; hh: number; mm: number; winterOffset: 0 | 1 } }[] = [
  { key: "ecb", label: "Décision de la BCE", currency: "EUR", match: /main refinancing rate|deposit facility rate|monetary policy statement/i, known: { dates: ECB_DATES, hh: 14, mm: 15, winterOffset: 1 } },
  { key: "eucpi", label: "Inflation zone euro (flash)", currency: "EUR", match: /\bcpi\b/i },
  { key: "eupmi", label: "PMI zone euro", currency: "EUR", match: /\bpmi\b/i },
  { key: "boe", label: "Décision de la BoE", currency: "GBP", match: /official bank rate|monetary policy summary|mpc official/i, known: { dates: BOE_DATES, hh: 12, mm: 0, winterOffset: 0 } },
  { key: "ukcpi", label: "Inflation Royaume-Uni", currency: "GBP", match: /\bcpi\b/i },
  { key: "ukjobs", label: "Emploi Royaume-Uni", currency: "GBP", match: /claimant count|unemployment rate|average earnings/i },
  { key: "ukgdp", label: "PIB Royaume-Uni", currency: "GBP", match: /\bgdp\b/i },
  { key: "ukpmi", label: "PMI Royaume-Uni", currency: "GBP", match: /\bpmi\b/i },
]

/** Heure de publication en UTC d'une annonce américaine publiée à `hh:mm` heure de New York. */
export function nyToUtc(date: string, hh: number, mm: number, dst: (y: number, m: number, d: number) => boolean): number {
  const [y, m, d] = date.split("-").map(Number)
  return Date.UTC(y, m - 1, d, hh + (dst(y, m, d) ? 4 : 5), mm)
}

// ─── Journal face à l'écart de taux ─────────────────────────────────────────
export type JTrade = { symbol: string; side: string; openTime: string; profit: number }

/**
 * Chaque trade est-il dans le sens de l'évolution de l'écart de taux sur les 3 mois précédant son ouverture ?
 * Achat d'une paire quand l'écart (base − cotation) monte = aligné ; vente quand il baisse = aligné.
 */
export function tradesVsSpread(trades: JTrade[], spreads: Record<string, Dated[]>, threshold = 0.05) {
  const groups = { aligned: [] as number[], against: [] as number[], flat: [] as number[] }
  for (const t of trades) {
    const s = spreads[t.symbol]
    if (!s?.length) continue
    const d = t.openTime.slice(0, 10)
    const now = asOf(s, d), before = asOf(s, new Date(Date.parse(d) - 91 * 86_400_000).toISOString().slice(0, 10))
    if (!now || !before || Date.parse(d) - Date.parse(now.date) > 45 * 86_400_000) continue
    const chg = now.value - before.value
    const long = /^(buy|long|achat)/i.test(t.side)
    if (Math.abs(chg) < threshold) groups.flat.push(t.profit)
    else if ((chg > 0) === long) groups.aligned.push(t.profit)
    else groups.against.push(t.profit)
  }
  const stat = (p: number[]) => ({ n: p.length, winRate: p.length ? p.filter((x) => x > 0).length / p.length : null, total: p.reduce((a, b) => a + b, 0), avg: p.length ? mean(p) : null })
  return { aligned: stat(groups.aligned), against: stat(groups.against), flat: stat(groups.flat) }
}

// ─── Annonces américaines suivies ───────────────────────────────────────────
/** Publications américaines dont les dates passées sont connues (FRED ou calendrier de la Fed), avec leur heure à New York. */
export const US_RELEASES: { key: string; label: string; fred?: number; fomc?: boolean; hh: number; mm: number; match: RegExp }[] = [
  { key: "nfp", label: "Emploi (NFP, chômage, salaires)", fred: 50, hh: 8, mm: 30, match: /non-farm|unemployment rate|average hourly earnings/i },
  { key: "cpi", label: "Inflation (CPI)", fred: 10, hh: 8, mm: 30, match: /\bcpi\b/i },
  { key: "ppi", label: "Prix à la production (PPI)", fred: 46, hh: 8, mm: 30, match: /\bppi\b/i },
  { key: "retail", label: "Ventes au détail", fred: 9, hh: 8, mm: 30, match: /retail sales/i },
  { key: "gdp", label: "PIB", fred: 53, hh: 8, mm: 30, match: /\bgdp\b/i },
  { key: "pce", label: "Revenus et PCE", fred: 54, hh: 8, mm: 30, match: /\bpce\b|personal (income|spending)/i },
  { key: "claims", label: "Inscriptions au chômage", fred: 180, hh: 8, mm: 30, match: /unemployment claims|jobless claims/i },
  { key: "durable", label: "Commandes de biens durables", fred: 95, hh: 8, mm: 30, match: /durable goods/i },
  { key: "jolts", label: "Offres d'emploi (JOLTS)", fred: 192, hh: 10, mm: 0, match: /jolts/i },
  { key: "fomc", label: "Décision du FOMC", fomc: true, hh: 14, mm: 0, match: /federal funds rate|fomc statement/i },
]

/** Clé de la publication suivie correspondant à une annonce du calendrier (dollar, euro, livre). */
export function releaseKey(event: string, currency: string): string | null {
  if (currency === "USD") return US_RELEASES.find((r) => r.match.test(event))?.key ?? null
  return OTHER_RELEASES.find((r) => r.currency === currency && r.match.test(event))?.key ?? null
}

/** Indice COT d'une paire à partir des indices par devise (spéculateurs acheteurs de la devise, de 0 à 100 ; le dollar via l'indice dollar). */
export function pairCotIndex(byCcy: Record<string, number | null | undefined>, base: string, quote: string): number | null {
  const b = byCcy[base] ?? null
  const q = byCcy[quote] ?? null
  if (b != null && q != null) return (b + (100 - q)) / 2
  if (b != null) return b
  if (q != null) return 100 - q
  return null
}
