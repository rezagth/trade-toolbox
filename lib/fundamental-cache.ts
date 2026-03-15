import { prisma } from "@/lib/prisma"

let purgeCounter = 0

export async function getCached<T>(key: string): Promise<T | null> {
  try {
    const entry = await prisma.cacheEntry.findUnique({ where: { key } })
    if (!entry) return null
    if (new Date() > entry.expiresAt) return null
    return entry.data as T
  } catch {
    return null
  }
}

export async function setCached<T>(key: string, data: T, ttlMs: number): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlMs)
  await prisma.cacheEntry.upsert({
    where: { key },
    update: { data: data as object, expiresAt },
    create: { key, data: data as object, expiresAt },
  })
  // Auto-purge expired entries every 20 writes (fire-and-forget)
  purgeCounter++
  if (purgeCounter % 20 === 0) {
    prisma.cacheEntry.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => {})
  }
}

