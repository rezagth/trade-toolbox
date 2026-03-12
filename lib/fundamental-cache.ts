import { prisma } from "@/lib/prisma"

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
}
