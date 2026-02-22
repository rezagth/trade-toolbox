import { compare, hash } from "bcryptjs"
import { createHmac, timingSafeEqual } from "node:crypto"

export const AUTH_COOKIE_NAME = "ttb_auth"

export type AuthSession = {
  userId: string
  username: string
}

function getAuthSecret() {
  return process.env.AUTH_SECRET ?? "dev-insecure-change-me"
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

export function createSessionValue(session: AuthSession) {
  const payload = base64UrlEncode(JSON.stringify(session))
  const signature = signPayload(payload)
  return `${payload}.${signature}`
}

export function parseSessionValue(rawValue: string | undefined): AuthSession | null {
  if (!rawValue) return null

  try {
    const [payload, signature] = rawValue.split(".")

    if (payload && signature) {
      const expected = signPayload(payload)
      const sigBuffer = Buffer.from(signature)
      const expectedBuffer = Buffer.from(expected)

      if (
        sigBuffer.length === expectedBuffer.length &&
        timingSafeEqual(sigBuffer, expectedBuffer)
      ) {
        const parsed = JSON.parse(base64UrlDecode(payload)) as AuthSession
        if (parsed?.userId && parsed?.username) {
          return parsed
        }
      }
    }

    const decoded = decodeURIComponent(rawValue)
    const [userId, username] = decoded.split("|")
    if (!userId || !username) return null
    return { userId, username }
  } catch {
    return null
  }
}