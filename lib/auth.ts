import { compare, hash } from "bcryptjs"

export const AUTH_COOKIE_NAME = "ttb_auth"

export type AuthSession = {
  userId: string
  username: string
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
  return encodeURIComponent(`${session.userId}|${session.username}`)
}

export function parseSessionValue(rawValue: string | undefined): AuthSession | null {
  if (!rawValue) return null

  try {
    const decoded = decodeURIComponent(rawValue)
    const [userId, username] = decoded.split("|")
    if (!userId || !username) return null
    return { userId, username }
  } catch {
    return null
  }
}