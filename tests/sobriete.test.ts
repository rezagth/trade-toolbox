import { beforeEach, describe, expect, it, vi } from "vitest"
const h = vi.hoisted(() => ({ kv: new Map<string, unknown>(), panne: false, lit: 0, ecrit: 0 }))
vi.mock("server-only", () => ({}))
vi.mock("next/server", () => ({ after: (f: () => void) => void f() }))
vi.mock("@/lib/prisma", () => ({ prisma: { cacheEntry: {
  findUnique: async ({ where: { key } }: { where: { key: string } }) => { h.lit++; if (h.panne) throw new Error("quota"); return h.kv.has(key) ? { data: h.kv.get(key), expiresAt: new Date(Date.now() + 1e9) } : null },
  upsert: async ({ where: { key }, create }: { where: { key: string }; create: { data: unknown } }) => { if (h.panne) throw new Error("quota"); h.ecrit++; h.kv.set(key, create.data) },
  deleteMany: async () => ({ count: 0 }),
} } }))
import { getCached, setCached } from "@/lib/fundamental-cache"
import { doitEcrire, ECRITURE_MS, videSobriete } from "@/lib/sobriete"
import { kvGet, kvPut } from "@/lib/terminal/kv"
import { cached, refreshPrepared } from "@/lib/terminal/sources"

beforeEach(() => { h.kv.clear(); h.panne = false; h.lit = 0; h.ecrit = 0; videSobriete() })
describe("économie de la base", () => {
  it("n'écrit une clé qu'une fois par période", () => {
    expect(doitEcrire("a", 0)).toBe(true); expect(doitEcrire("a", ECRITURE_MS - 1)).toBe(false)
    expect(doitEcrire("b", 1)).toBe(true); expect(doitEcrire("a", ECRITURE_MS)).toBe(true)
  })
  it("recalcule une vue autant que nécessaire, mais ne l'enregistre qu'une fois", async () => {
    let n = 0; for (let i = 0; i < 5; i++) await refreshPrepared("v", async () => ({ n: ++n }))
    expect(n).toBe(5); expect(h.ecrit).toBe(1)
  })
  it("sert les sources et cesse d'interroger une base en refus", async () => {
    h.panne = true
    for (let i = 0; i < 6; i++) expect(await cached("yahoo", `k${i}`, 1000, async () => i)).toBe(i)
    expect(await getCached("x")).toBeNull(); await setCached("x", { a: 1 }, 1000)
    expect(h.lit).toBe(1)
  })
  it("retente l'écriture après un échec", async () => {
    h.panne = true; await setCached("y", { a: 1 }, 1000).catch(() => {}); h.panne = false; videSobriete()
    await setCached("y", { a: 1 }, 1000); expect(h.ecrit).toBe(1)
  })
  it("n'écrase jamais des données que la base n'a pas pu rendre", async () => {
    await kvPut("theses", [1, 2, 3]); h.panne = true; const l = (await kvGet<number[]>("theses")) ?? []; h.panne = false
    await expect(kvPut("theses", [9, ...l])).rejects.toThrow("indisponible"); expect(h.kv.get("theses")).toEqual([1, 2, 3])
    expect(await kvGet("theses")).toEqual([1, 2, 3]); await kvPut("theses", [9, 1, 2, 3]); expect(h.kv.get("theses")).toEqual([9, 1, 2, 3])
  })
})
