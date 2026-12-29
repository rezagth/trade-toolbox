import "server-only"
import { after } from "next/server"
import { prisma } from "@/lib/prisma"
import { baseEnPause, doitEcrire, oublieEcriture, signalePanne } from "@/lib/sobriete"

/**
 * Accès aux sources de données externes avec cache à trois niveaux (mémoire, base, source).
 * Quand une source tombe, la dernière valeur connue est servie (marquée « ancienne ») au lieu d'une erreur.
 */

export const SOURCES: Record<string, { label: string; site: string; what: string; key?: string }> = {
  fred: { label: "FRED (Fed de Saint-Louis)", site: "fred.stlouisfed.org", what: "Macro US, taux, inflation, liquidité, crédit, volatilité" },
  cftc: { label: "CFTC", site: "publicreporting.cftc.gov", what: "Positions COT" },
  bis: { label: "BRI (taux directeurs)", site: "stats.bis.org", what: "Taux directeurs des banques centrales" },
  oecd: { label: "OCDE", site: "sdmx.oecd.org", what: "Inflation, chômage, croissance, indicateurs avancés, taux à 3 mois et à 10 ans par pays" },
  ecb: { label: "BCE", site: "data-api.ecb.europa.eu", what: "Inflation et chômage de la zone euro" },
  worldbank: { label: "Banque mondiale", site: "api.worldbank.org", what: "Dette publique, parité de pouvoir d'achat" },
  treasury: { label: "Trésor américain", site: "api.fiscaldata.treasury.gov", what: "Dette fédérale, coût de la dette" },
  ffcal: { label: "Calendrier ForexFactory", site: "nfs.faireconomy.media", what: "Calendrier économique de la semaine" },
  feeds: { label: "Banques centrales (RSS)", site: "Fed, BCE, BoE, BoJ, BoC, BNS, RBNZ", what: "Communiqués et discours" },
  press: { label: "Presse financière (RSS)", site: "InvestingLive, CNBC, MarketWatch, BBC, Al Jazeera", what: "Actualités des marchés et du monde" },
  gnews: { label: "Google Actualités", site: "news.google.com", what: "Titres par thème géopolitique et par point de passage (repli de GDELT)" },
  yoptions: { label: "Options (Yahoo)", site: "query2.finance.yahoo.com", what: "Chaînes d'options différées : volatilité implicite, skew, gamma" },
  nasdaq: { label: "Consensus des analystes", site: "api.nasdaq.com, puis Yahoo", what: "Bénéfices attendus, révisions, surprises, objectifs de cours" },
  gpr: { label: "Indice de risque géopolitique", site: "matteoiacoviello.com", what: "Indice GPR quotidien et indices mensuels par pays (Caldara et Iacoviello, Fed)" },
  govyields: { label: "Taux souverains à 2 ans", site: "BCE, Banque d'Angleterre, Trésor japonais, Banque du Canada", what: "Taux à 2 ans quotidiens hors États-Unis" },
  gdelt: { label: "GDELT", site: "api.gdeltproject.org", what: "Volume et ton de la presse mondiale, titres" },
  research: { label: "Recherche des banques centrales", site: "Fed, BCE, Banque d'Angleterre, BRI", what: "Études, billets et discours" },
  llama: { label: "DefiLlama", site: "defillama.com", what: "Dépôts, frais et revenus des protocoles crypto" },
  gleif: { label: "GLEIF", site: "gleif.org", what: "Identifiants LEI des sociétés" },
  openfigi: { label: "OpenFIGI", site: "openfigi.com", what: "Identifiants FIGI des titres" },
  usgs: { label: "USGS", site: "earthquake.usgs.gov", what: "Séismes de magnitude 4,5 et plus" },
  gdacs: { label: "GDACS (ONU et Commission européenne)", site: "gdacs.org", what: "Catastrophes naturelles en cours" },
  adsb: { label: "adsb.lol", site: "api.adsb.lol", what: "Avions militaires en vol" },
  portwatch: { label: "PortWatch (FMI)", site: "portwatch.imf.org", what: "Navires par jour dans les détroits et canaux" },
  imf: { label: "FMI", site: "imf.org/external/datamapper", what: "Inflation, croissance, dette, budget et balance courante par pays" },
  polymarket: { label: "Polymarket", site: "gamma-api.polymarket.com", what: "Probabilités des marchés de prédiction (lecture seule)" },
  finra: { label: "FINRA", site: "cdn.finra.org", what: "Volumes vendus à découvert" },
  coingecko: { label: "CoinGecko", site: "api.coingecko.com", what: "Marché crypto global" },
  eia: { label: "EIA (énergie US)", site: "api.eia.gov", what: "Stocks de pétrole et de gaz", key: "EIA_API_KEY" },
  sec: { label: "SEC EDGAR", site: "data.sec.gov", what: "Comptes, dépôts, initiés, grands actionnaires", key: "SEC_USER_AGENT" },
  prices: { label: "Cours (Yahoo, Twelve Data)", site: "finance.yahoo.com, twelvedata.com", what: "Cours et historiques" },
}

type Wrapped<T> = { at: number; v: T }
const mem = new Map<string, Wrapped<unknown>>()
const inflight = new Map<string, Promise<unknown>>()
const errors = new Map<string, { at: number; message: string }>()
const lastOk = new Map<string, number>()

const dbKey = (source: string, key: string) => `term:src:${source}:${key}`

async function dbGet<T>(k: string): Promise<Wrapped<T> | null> {
  if (baseEnPause()) return null
  try {
    const e = await prisma.cacheEntry.findUnique({ where: { key: k } })
    const d = e?.data as Wrapped<T> | undefined
    return d && typeof d === "object" && "at" in d ? d : null
  } catch {
    signalePanne()
    return null
  }
}

async function dbSet<T>(k: string, w: Wrapped<T>) {
  if (baseEnPause() || !doitEcrire(k)) return
  const expiresAt = new Date(Date.now() + 60 * 86_400_000)
  try {
    await prisma.cacheEntry.upsert({ where: { key: k }, update: { data: w as object, expiresAt }, create: { key: k, data: w as object, expiresAt } })
  } catch (e) { oublieEcriture(k); signalePanne(); throw e }
}

export type CachedOpts<T> = {
  /** Sert immédiatement une valeur ancienne et rafraîchit en arrière-plan (sources lentes). */
  swr?: boolean
  /** Une réponse vide ou incomplète n'écrase pas la dernière bonne valeur. */
  valid?: (v: T) => boolean
}

/** Lit une donnée : mémoire, puis base, puis source. Si la source échoue, sert la dernière valeur connue. */
export async function cached<T>(source: string, key: string, ttlMs: number, fetcher: () => Promise<T>, opts: CachedOpts<T> = {}): Promise<T> {
  const k = dbKey(source, key)
  const fresh = (w: Wrapped<unknown> | null | undefined) => !!w && Date.now() - w.at < ttlMs
  const m = mem.get(k) as Wrapped<T> | undefined
  if (m && fresh(m)) return m.v
  const d = m ?? (await dbGet<T>(k))
  if (d && !m) mem.set(k, d)
  if (d && fresh(d)) return d.v

  const refresh = () => {
    let p = inflight.get(k) as Promise<T> | undefined
    if (!p) {
      p = (async () => {
        try {
          const v = await fetcher()
          if (opts.valid && !opts.valid(v)) throw new Error("réponse vide ou incomplète")
          const w = { at: Date.now(), v }
          mem.set(k, w)
          lastOk.set(source, w.at)
          errors.delete(source)
          dbSet(k, w).catch(() => {})
          return v
        } catch (e) {
          errors.set(source, { at: Date.now(), message: (e as Error).message })
          throw e
        } finally {
          inflight.delete(k)
        }
      })()
      inflight.set(k, p)
    }
    return p
  }

  if (d) {
    if (opts.swr) {
      const job = () => refresh().catch(() => {})
      try { after(job) } catch { void job() }
      return d.v
    }
    try { return await refresh() } catch { return d.v }
  }
  return refresh()
}

const UA = "Mozilla/5.0 (compatible; TradeToolbox/1.0; terminal personnel)"

export async function fetchText(url: string, timeoutMs = 20000, headers: Record<string, string> = {}): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

export async function fetchJson<T>(url: string, timeoutMs = 20000, headers: Record<string, string> = {}): Promise<T> {
  return JSON.parse(await fetchText(url, timeoutMs, { Accept: "application/json", ...headers })) as T
}

/** État de chaque source : dernière mise à jour réussie (en base), dernière erreur (ce serveur), clé requise. */
export async function getStatus() {
  const rows = await prisma.cacheEntry.findMany({ where: { key: { startsWith: "term:src:" } }, select: { key: true, updatedAt: true } }).catch(() => [])
  const last = new Map<string, number>()
  const count = new Map<string, number>()
  for (const r of rows) {
    const src = r.key.split(":")[2]
    count.set(src, (count.get(src) ?? 0) + 1)
    last.set(src, Math.max(last.get(src) ?? 0, r.updatedAt.getTime()))
  }
  return Object.entries(SOURCES).map(([id, s]) => {
    const at = Math.max(last.get(id) ?? 0, lastOk.get(id) ?? 0) || null
    const err = errors.get(id) ?? null
    const missingKey = s.key ? !process.env[s.key] : false
    const ageH = at ? (Date.now() - at) / 3_600_000 : null
    const failing = !!err && (!at || err.at > at)
    // Une limite de requêtes (GDELT, Yahoo…) n'est pas une panne : la source reprend seule et sa dernière valeur reste servie.
    const throttled = failing && /limite de requêtes|HTTP 429|rate limit/i.test(err!.message)
    const state = missingKey ? "clé manquante" : throttled ? (at ? "en pause (limite de requêtes, dernière valeur servie)" : "en pause (limite de requêtes)") : failing ? (at ? "en panne (dernière valeur servie)" : "en panne") : at == null ? "pas encore utilisée" : ageH! > 48 ? "ancienne" : "à jour"
    return { id, ...s, at, items: count.get(id) ?? 0, error: err?.message ?? null, missingKey, state }
  })
}

// ─── Vues préparées ─────────────────────────────────────────────────────────
/**
 * Écran lent (tableau du matin, biais) gardé tout calculé en base : la tâche planifiée le recalcule toutes les
 * 15 minutes, l'ouverture le sert aussitôt avec son heure de calcul, et le rafraîchit en arrière-plan s'il a vieilli.
 * Au-delà de `maxStaleMs` (tâche planifiée en panne), l'ouverture attend le recalcul, ou sert l'ancien en cas d'échec.
 */
export async function prepared<T extends object>(key: string, freshMs: number, compute: () => Promise<T>, opts: { valid?: (v: T) => boolean; maxStaleMs?: number } = {}): Promise<T & { preparedAt: number }> {
  const k = dbKey("view", key)
  const m = mem.get(k) as Wrapped<T> | undefined
  const d = m ?? (await dbGet<T>(k))
  if (d && !m) mem.set(k, d)
  const age = d ? Date.now() - d.at : Infinity
  if (d && age <= (opts.maxStaleMs ?? 4 * 3_600_000)) {
    if (age > freshMs) {
      const job = () => refreshPrepared(key, compute, opts.valid).catch(() => {})
      try { after(job) } catch { void job() }
    }
    return { ...d.v, preparedAt: d.at }
  }
  try {
    const w = await refreshPrepared(key, compute, opts.valid)
    return { ...w.v, preparedAt: w.at }
  } catch (e) {
    if (d) return { ...d.v, preparedAt: d.at }
    throw e
  }
}

/** Recalcule une vue préparée et l'enregistre (un seul calcul à la fois par vue). */
export function refreshPrepared<T extends object>(key: string, compute: () => Promise<T>, valid?: (v: T) => boolean): Promise<Wrapped<T>> {
  const k = dbKey("view", key)
  let p = inflight.get(k) as Promise<Wrapped<T>> | undefined
  if (!p) {
    p = (async () => {
      const v = await compute()
      if (valid && !valid(v)) throw new Error("vue incomplète")
      const w = { at: Date.now(), v }
      mem.set(k, w)
      await dbSet(k, w).catch(() => {})
      return w
    })().finally(() => inflight.delete(k))
    inflight.set(k, p)
  }
  return p
}
