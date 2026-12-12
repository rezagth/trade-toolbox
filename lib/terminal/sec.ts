import "server-only"
import { getCached, setCached } from "@/lib/fundamental-cache"
import { mapLimit, memo } from "./market"
import { extendedFacts, type FactsJson } from "./fund-calc"
import { parseCompanyFacts, parseForm4, parseSubmissions, type InsiderTx } from "./sec-parse"

/**
 * Accès à EDGAR (SEC). La SEC impose un User-Agent identifiant l'utilisateur avec un contact :
 * renseigne SEC_USER_AGENT, par exemple « Prénom Nom prenom@domaine.fr ». Sans lui, rien n'est appelé.
 */

export class SecConfigError extends Error {}

function ua() {
  const v = process.env.SEC_USER_AGENT?.trim()
  if (!v) throw new SecConfigError("Renseigne SEC_USER_AGENT (nom et e-mail de contact, exigé par la SEC) pour les données des sociétés US.")
  return v
}

async function secJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": ua(), Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12000) })
  if (res.status === 404) throw new Error("Société introuvable à la SEC")
  if (!res.ok) throw new Error(`SEC : HTTP ${res.status}`)
  return (await res.json()) as T
}

async function persistent<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  return memo(key, ttlMs, async () => {
    const hit = await getCached<T>(key)
    if (hit) return hit
    const v = await fn()
    setCached(key, v, ttlMs).catch(() => {})
    return v
  })
}

/** Numéro CIK d'un ticker US (liste officielle de la SEC, mise en cache un jour). */
export async function cikOf(ticker: string): Promise<number | null> {
  const map = await persistent("sec:tickers", 24 * 3_600_000, async () => {
    const raw = await secJson<Record<string, { cik_str: number; ticker: string; title: string }>>("https://www.sec.gov/files/company_tickers.json")
    const m: Record<string, number> = {}
    for (const r of Object.values(raw)) m[r.ticker.toUpperCase()] = r.cik_str
    return m
  })
  const t = ticker.toUpperCase()
  return map[t] ?? map[t.replace(".", "-")] ?? null
}

const pad = (cik: number) => String(cik).padStart(10, "0")

/** Comptes XBRL bruts : téléchargés une fois pour les deux lectures (synthèse et analyse approfondie). */
const rawFacts = (cik: number) => memo(`sec:raw:${cik}`, 5 * 60_000, () => secJson<FactsJson>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(cik)}.json`))

async function cikOrThrow(ticker: string) {
  const cik = await cikOf(ticker)
  if (!cik) throw new Error(`${ticker} : pas de société US cotée à ce nom à la SEC (actions US uniquement)`)
  return cik
}

/** États annuels étendus et trimestres (pour la valorisation et les scores de qualité). */
export async function getDeepFacts(ticker: string) {
  const cik = await cikOrThrow(ticker)
  return persistent(`sec:deep:${cik}`, 12 * 3_600_000, async () => extendedFacts(await rawFacts(cik)))
}

export async function getCompany(ticker: string) {
  const cik = await cikOrThrow(ticker)
  const [facts, subs] = await Promise.all([
    persistent(`sec:facts:${cik}`, 12 * 3_600_000, async () => parseCompanyFacts(await rawFacts(cik) as Parameters<typeof parseCompanyFacts>[0])),
    persistent(`sec:subs:${cik}`, 3 * 3_600_000, async () => parseSubmissions(await secJson(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`))),
  ])
  return { cik, facts, ...subs }
}

/** Transactions d'initiés des derniers formulaires 4 (12 au plus). */
export async function getInsiders(ticker: string): Promise<InsiderTx[]> {
  const { cik, filings } = await getCompany(ticker)
  return persistent(`sec:insiders:${cik}`, 6 * 3_600_000, async () => {
    const f4 = filings.filter((f) => f.form === "4").slice(0, 12)
    const lists = await mapLimit(f4, 3, async (f) => {
      const doc = f.doc.split("/").pop() ?? f.doc
      const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${f.accession.replace(/-/g, "")}/${doc}`
      try {
        const res = await fetch(url, { headers: { "User-Agent": ua() }, cache: "no-store", signal: AbortSignal.timeout(10000) })
        return res.ok ? parseForm4(await res.text()) : []
      } catch {
        return []
      }
    })
    return lists.flat().sort((a, b) => b.date.localeCompare(a.date))
  })
}
