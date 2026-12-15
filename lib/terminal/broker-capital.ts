import "server-only"

/**
 * Client minimal de l'API publique de Capital.com (https://open-api.capital.com/).
 * - Compte démo uniquement tant que CAPITAL_ENV vaut « demo » : toute autre valeur est refusée (le passage en réel
 *   sera une décision séparée, avec son propre contrôle).
 * - Les identifiants viennent des variables d'environnement, posées par l'utilisateur sur Vercel ; rien n'est stocké.
 * - Session : jetons CST et X-SECURITY-TOKEN, valables 10 minutes après le dernier appel ; nouvelle session sur 401.
 */
const BASE = { demo: "https://demo-api-capital.backend-capital.com/api/v1" } as const

export class BrokerConfigError extends Error {}

/**
 * Stop garanti : obligatoire pour les clients résidant en France (réglementation française, rappelée par l'aide de
 * Capital.com) ; sans lui, Capital.com refuse l'ordre (error.validation.guaranteed-stop-loss.required). Activé par défaut ;
 * CAPITAL_GUARANTEED_STOP=0 le coupe pour un compte qui n'y est pas soumis. La prime n'est payée que si le stop est touché.
 */
export const GUARANTEED_STOP = (process.env.CAPITAL_GUARANTEED_STOP?.trim() ?? "1") !== "0"

/** Valeurs lues sans espaces ni retours à la ligne autour (fréquents après un copier-coller). */
const envv = (k: string) => process.env[k]?.trim() || undefined

export function brokerConfig() {
  const key = envv("CAPITAL_API_KEY"), identifier = envv("CAPITAL_IDENTIFIER"), password = envv("CAPITAL_API_PASSWORD")
  const env = envv("CAPITAL_ENV")
  const missing = [!key && "CAPITAL_API_KEY", !identifier && "CAPITAL_IDENTIFIER", !password && "CAPITAL_API_PASSWORD", !env && "CAPITAL_ENV"].filter(Boolean) as string[]
  return { configured: missing.length === 0 && env === "demo", env: env ?? null, missing, refusedEnv: !!env && env !== "demo" }
}

type Session = { cst: string; token: string; at: number }
let session: Session | null = null
let loggingIn: Promise<Session> | null = null

/** Une seule ouverture de session à la fois (Capital.com : 1 par seconde) ; un refus 429 est réessayé. */
function login(): Promise<Session> {
  loggingIn ??= (async (): Promise<Session> => {
    try {
      for (let i = 0; ; i++) {
        try { return await loginOnce() } catch (e) {
          if (i >= 3 || !(e as Error).message.includes("429")) throw e
          await new Promise((r) => setTimeout(r, 1500 * (i + 1)))
        }
      }
    } finally { loggingIn = null }
  })()
  return loggingIn
}

async function loginOnce(): Promise<Session> {
  const cfg = brokerConfig()
  if (cfg.refusedEnv) throw new BrokerConfigError("CAPITAL_ENV doit valoir « demo » : l'exécution réelle n'est pas activée.")
  if (!cfg.configured) throw new BrokerConfigError(`Variables manquantes sur Vercel : ${cfg.missing.join(", ")}`)
  const res = await fetch(`${BASE.demo}/session`, {
    method: "POST",
    headers: { "X-CAP-API-KEY": envv("CAPITAL_API_KEY")!, "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: envv("CAPITAL_IDENTIFIER"), password: envv("CAPITAL_API_PASSWORD"), encryptedPassword: false }),
    cache: "no-store", signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) {
    const code = await errCode(res)
    const hint = code.includes("invalid.api.key") ? " — clé API inconnue, en pause ou expirée : vérifie-la dans Capital.com (Paramètres → Intégrations API)"
      : code.includes("invalid.details") ? " — e-mail ou mot de passe de la clé API incorrect" : ""
    throw new Error(`Connexion à Capital.com refusée (HTTP ${res.status}${code})${hint}`)
  }
  const cst = res.headers.get("CST"), token = res.headers.get("X-SECURITY-TOKEN")
  if (!cst || !token) throw new Error("Capital.com n'a pas renvoyé les jetons de session")
  session = { cst, token, at: Date.now() }
  return session
}

async function errCode(res: Response) {
  const j = (await res.json().catch(() => null)) as { errorCode?: string } | null
  return j?.errorCode ? ` : ${j.errorCode}` : ""
}

/** Appel authentifié ; une session expirée (401) est rouverte une fois. */
export async function capital<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const s = session && Date.now() - session.at < 9 * 60_000 ? session : await login()
    const res = await fetch(`${BASE.demo}${path}`, {
      method,
      headers: { CST: s.cst, "X-SECURITY-TOKEN": s.token, "Content-Type": "application/json" },
      body: body == null ? undefined : JSON.stringify(body),
      cache: "no-store", signal: AbortSignal.timeout(20000),
    })
    if (res.status === 401 && attempt === 0) { session = null; continue }
    if (res.status === 429 && attempt === 0) { await new Promise((r) => setTimeout(r, 1200)); continue }
    if (!res.ok) throw new Error(`${method} ${path} : HTTP ${res.status}${await errCode(res)}`)
    s.at = Date.now()
    return (await res.json().catch(() => ({}))) as T
  }
  throw new Error("Session Capital.com impossible à rouvrir")
}

export type CapAccount = { accountId: string; accountName?: string; currency: string; preferred?: boolean; balance: { balance: number; available: number; profitLoss?: number } }
export type CapPosition = { position: { dealId: string; direction: "BUY" | "SELL"; size: number; level: number; stopLevel?: number; guaranteedStop?: boolean; currency?: string; createdDateUTC?: string; upl?: number }; market: { epic: string; instrumentName?: string; bid?: number; offer?: number } }
export type CapMarket = {
  instrument: { epic: string; name?: string; currency?: string; lotSize?: number }
  dealingRules?: { minDealSize?: { value: number; unit?: string }; maxDealSize?: { value: number }; minStopOrProfitDistance?: { value: number; unit?: string }; minGuaranteedStopDistance?: { value: number; unit?: string }; minSizeIncrement?: { value: number; unit?: string } }
  snapshot: { bid: number; offer: number; marketStatus?: string }
}

export async function account(): Promise<CapAccount> {
  const j = await capital<{ accounts: CapAccount[] }>("GET", "/accounts")
  const a = j.accounts?.find((x) => x.preferred) ?? j.accounts?.[0]
  if (!a) throw new Error("Aucun compte trouvé chez Capital.com")
  return a
}
export const positions = async () => (await capital<{ positions: CapPosition[] }>("GET", "/positions")).positions ?? []
export const market = (epic: string) => capital<CapMarket>("GET", `/markets/${encodeURIComponent(epic)}`)
export async function searchEpics(epics: string[]) {
  const j = await capital<{ marketDetails?: CapMarket[] }>("GET", `/markets?epics=${epics.map(encodeURIComponent).join(",")}`)
  return j.marketDetails ?? []
}

export type Confirm = { dealStatus?: string; status?: string; dealId?: string; level?: number; size?: number; reason?: string; affectedDeals?: { dealId: string; status: string }[] }

async function confirm(ref: string): Promise<Confirm> {
  for (let i = 0; i < 5; i++) {
    try { return await capital<Confirm>("GET", `/confirms/${encodeURIComponent(ref)}`) } catch (e) { if (i === 4) throw e }
    await new Promise((r) => setTimeout(r, 800))
  }
  throw new Error("confirmation introuvable")
}

/** Ouvre une position au marché avec un stop posé chez le courtier (distance en points de prix), garanti si GUARANTEED_STOP. */
export async function openPosition(epic: string, direction: "BUY" | "SELL", size: number, stopDistance: number) {
  const { dealReference } = await capital<{ dealReference: string }>("POST", "/positions", { epic, direction, size, guaranteedStop: GUARANTEED_STOP, stopDistance })
  const c = await confirm(dealReference)
  const dealId = c.affectedDeals?.find((d) => d.status === "OPENED")?.dealId ?? c.affectedDeals?.[0]?.dealId ?? c.dealId
  if (c.dealStatus !== "ACCEPTED" || !dealId) throw new Error(`ordre refusé${c.reason ? ` (${c.reason})` : ""}`)
  return { dealId, level: c.level ?? null, size: c.size ?? null, dealReference }
}

export async function closePosition(dealId: string) {
  const { dealReference } = await capital<{ dealReference: string }>("DELETE", `/positions/${encodeURIComponent(dealId)}`)
  const c = await confirm(dealReference).catch(() => null)
  return { level: c?.level ?? null }
}

/** Déplace le stop (jamais `trailingStop` : interdit avec un stop garanti, le robot remonte lui-même son stop chaque soir). */
export const updateStop = (dealId: string, stopLevel: number) => capital<{ dealReference: string }>("PUT", `/positions/${encodeURIComponent(dealId)}`, { guaranteedStop: GUARANTEED_STOP, stopLevel })

export type CapTransaction = { date?: string; dateUtc?: string; instrumentName?: string; transactionType?: string; note?: string; reference?: string; size?: string | number; currency?: string; status?: string }

/** Historique des mouvements du compte (frais de stop garanti, nuits, résultats), en lecture seule. */
export async function transactions(fromIso: string, toIso: string) {
  const q = `from=${encodeURIComponent(fromIso.slice(0, 19))}&to=${encodeURIComponent(toIso.slice(0, 19))}`
  return (await capital<{ transactions?: CapTransaction[] }>("GET", `/history/transactions?${q}`)).transactions ?? []
}
