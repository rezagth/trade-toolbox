import { prisma } from "@/lib/prisma"
import { baseEnPause, doitEcrire, oublieEcriture, signalePanne } from "@/lib/sobriete"

let purgeCounter = 0

export async function getCached<T>(key: string): Promise<T | null> {
  if (baseEnPause()) return null
  try {
    const entry = await prisma.cacheEntry.findUnique({ where: { key } })
    if (!entry) return null
    if (new Date() > entry.expiresAt) return null
    return entry.data as T
  } catch {
    signalePanne()
    return null
  }
}

export async function setCached<T>(key: string, data: T, ttlMs: number): Promise<void> {
  // Les cours repassent ici toutes les 15 minutes : une copie par durée de vie, et au moins une heure entre deux
  if (baseEnPause() || !doitEcrire(key, Date.now(), Math.max(3_600_000, ttlMs * 0.9))) return
  const expiresAt = new Date(Date.now() + ttlMs)
  try {
    await prisma.cacheEntry.upsert({
      where: { key },
      update: { data: data as object, expiresAt },
      create: { key, data: data as object, expiresAt },
    })
  } catch (e) { oublieEcriture(key); signalePanne(); throw e }
  // Auto-purge expired entries every 20 writes (fire-and-forget)
  purgeCounter++
  if (purgeCounter % 20 === 0) {
    prisma.cacheEntry.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => {})
  }
}

