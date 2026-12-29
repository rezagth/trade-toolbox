import "server-only"
import { prisma } from "@/lib/prisma"

/**
 * Stockage durable clé-valeur dans la table cache_entries (aucune migration) :
 * l'échéance en 2100 protège les entrées du nettoyage des caches expirés.
 */
const FOREVER = new Date("2100-01-01T00:00:00Z")
/** Clés dont la dernière lecture a échoué. */
const ratees = new Map<string, number>()

export async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const e = await prisma.cacheEntry.findUnique({ where: { key } })
    ratees.delete(key)
    return e ? (e.data as T) : null
  } catch { ratees.set(key, Date.now()); return null }
}

export async function kvPut<T>(key: string, data: T): Promise<void> {
  // La lecture vient d'échouer : ce qu'on s'apprête à écrire part peut-être d'une liste vide et effacerait la vraie
  if (Date.now() - (ratees.get(key) ?? 0) < 60_000) throw new Error("Base de données indisponible : rien n'a été modifié")
  await prisma.cacheEntry.upsert({ where: { key }, update: { data: data as object, expiresAt: FOREVER }, create: { key, data: data as object, expiresAt: FOREVER } })
}

export async function kvList<T>(prefix: string): Promise<{ key: string; data: T }[]> {
  const rows = await prisma.cacheEntry.findMany({ where: { key: { startsWith: prefix } }, orderBy: { key: "asc" }, take: 500 }).catch(() => [])
  return rows.map((r) => ({ key: r.key, data: r.data as T }))
}
