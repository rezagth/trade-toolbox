import "server-only"

/**
 * Accès Yahoo authentifié (options, consensus des analystes) : un cookie de session (fc.yahoo.com) et un « crumb »
 * (jeton) exigés par ces services. Gardés une heure en mémoire, renouvelés sur un refus (401).
 */
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
type Session = { cookie: string; crumb: string; at: number }
const G = globalThis as unknown as { __ySession?: Session; __ySessionP?: Promise<Session>; __yQueue?: Promise<unknown> }

async function newSession(): Promise<Session> {
  const r = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10000) })
  const raw = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : (r.headers.get("set-cookie") ?? "").split(/,(?=\s*[A-Za-z0-9_]+=)/)
  const cookie = raw.map((c) => c.split(";")[0].trim()).filter(Boolean).join("; ")
  if (!cookie) throw new Error("Yahoo : cookie de session absent")
  const c = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { "User-Agent": UA, Cookie: cookie }, cache: "no-store", signal: AbortSignal.timeout(10000) })
  const crumb = (await c.text()).trim()
  if (!c.ok || !crumb || crumb.length > 40 || /[<{ ]/.test(crumb)) throw new Error(`Yahoo : jeton refusé (HTTP ${c.status})`)
  return { cookie, crumb, at: Date.now() }
}

async function session(force = false): Promise<Session> {
  if (!force && G.__ySession && Date.now() - G.__ySession.at < 3_600_000) return G.__ySession
  if (!G.__ySessionP) G.__ySessionP = newSession().then((s) => { G.__ySession = s; return s }).finally(() => { G.__ySessionP = undefined })
  return G.__ySessionP
}

/** GET JSON sur query2.finance.yahoo.com avec le jeton ; une requête à la fois, espacées de 250 ms. */
export async function yahooAuthJson<T>(path: string): Promise<T> {
  const run = async (): Promise<T> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const s = await session(attempt > 0)
      const sep = path.includes("?") ? "&" : "?"
      const res = await fetch(`https://query2.finance.yahoo.com${path}${sep}crumb=${encodeURIComponent(s.crumb)}`, { headers: { "User-Agent": UA, Cookie: s.cookie, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(15000) })
      if (res.status === 401 || res.status === 403) continue
      if (res.status === 429) throw new Error("Yahoo : limite de requêtes (429)")
      if (!res.ok) throw new Error(`Yahoo : HTTP ${res.status}`)
      return (await res.json()) as T
    }
    throw new Error("Yahoo : accès refusé (jeton)")
  }
  const p = (G.__yQueue ?? Promise.resolve()).then(run)
  G.__yQueue = p.catch(() => {}).then(() => new Promise((r) => setTimeout(r, 250)))
  return p
}
