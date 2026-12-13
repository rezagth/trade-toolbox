import "server-only"
import { prisma } from "@/lib/prisma"

/**
 * Stockage durable clé-valeur dans la table cache_entries (aucune migration) :
 * l'échéance en 2100 protège les entrées du nettoyage des caches expirés.
 */
const FOREVER = new Date("2100-01-01T00:00:00Z")

export async function kvGet<T>(key: string): Promise<T | null> {
  const e = await prisma.cacheEntry.findUnique({ where: { key } }).catch(() => null)
  return e ? (e.data as T) : null
}

export async function kvPut<T>(key: string, data: T): Promise<void> {
  await prisma.cacheEntry.upsert({ where: { key }, update: { data: data as object, expiresAt: FOREVER }, create: { key, data: data as object, expiresAt: FOREVER } })
}

export async function kvList<T>(prefix: string): Promise<{ key: string; data: T }[]> {
  const rows = await prisma.cacheEntry.findMany({ where: { key: { startsWith: prefix } }, orderBy: { key: "asc" }, take: 500 }).catch(() => [])
  return rows.map((r) => ({ key: r.key, data: r.data as T }))
}
