import { compare, hash } from "bcryptjs"
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"

export const AUTH_COOKIE_NAME = "ttb_auth"
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 7

export type AuthSession = {
  userId: string
  username: string
}

type SignedSession = AuthSession & { exp: number }

// En production, AUTH_SECRET est obligatoire : sans lui, n'importe qui pourrait signer un cookie.
// En développement, un secret aléatoire par processus évite tout secret connu (les sessions tombent au redémarrage).
const DEV_SECRET = randomBytes(32).toString("hex")
function getAuthSecret() {
  const secret = process.env.AUTH_SECRET
  if (secret && secret.length >= 16) return secret
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET manquant ou trop court (16 caractères minimum) : refus de signer ou de lire les sessions.")
  }
  return DEV_SECRET
}

function base64UrlEncode(value: string) {
  return Buffer.from(value, "utf8").toString("base64url")
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, "base64url").toString("utf8")
}

function signPayload(payload: string) {
  return createHmac("sha256", getAuthSecret()).update(payload).digest("base64url")
}

export function normalizeUsername(username: string) {
  return username.trim().toLowerCase()
}

export async function hashPassword(password: string) {
  return hash(password, 10)
}

export async function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash)
}

export function createSessionValue(session: AuthSession, now = Date.now()) {
  const body: SignedSession = { userId: session.userId, username: session.username, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_S }
  const payload = base64UrlEncode(JSON.stringify(body))
  return `${payload}.${signPayload(payload)}`
}

/** Lit un cookie de session : seule une valeur signée par le serveur et non expirée est acceptée. */
export function parseSessionValue(rawValue: string | undefined, now = Date.now()): AuthSession | null {
  if (!rawValue) return null
  const [payload, signature, extra] = rawValue.split(".")
  if (!payload || !signature || extra !== undefined) return null
  try {
    const expected = Buffer.from(signPayload(payload))
    const given = Buffer.from(signature)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    const parsed = JSON.parse(base64UrlDecode(payload)) as Partial<SignedSession>
    if (!parsed?.userId || !parsed?.username || typeof parsed.exp !== "number") return null
    if (parsed.exp * 1000 <= now) return null
    return { userId: parsed.userId, username: parsed.username }
  } catch {
    return null
  }
}

/** Identifiant de l'utilisateur connecté (routes d'API), ou null. */
export async function getSessionUserId(): Promise<string | null> {
  const store = await cookies()
  return parseSessionValue(store.get(AUTH_COOKIE_NAME)?.value)?.userId ?? null
}
