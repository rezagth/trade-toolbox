import { beforeEach, describe, expect, it, vi } from "vitest"

const etat = vi.hoisted(() => ({ user: null as string | null, base: new Map<string, unknown>(), panne: false }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ getSessionUserId: async () => etat.user }))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    cacheEntry: {
      findUnique: async ({ where }: { where: { key: string } }) => { if (etat.panne) throw new Error("base"); return etat.base.has(where.key) ? { data: etat.base.get(where.key) } : null },
      upsert: async ({ where, create }: { where: { key: string }; create: { data: unknown } }) => { if (etat.panne) throw new Error("base"); etat.base.set(where.key, create.data) },
    },
  },
}))
import { GET, PUT } from "@/app/api/ville/route"

const put = (corps: unknown) => PUT(new Request("http://x/api/ville", { method: "PUT", body: typeof corps === "string" ? corps : JSON.stringify(corps) }))
const partie = { v: 1, jour: 3, tres: 640, enc: 48200, vu: 1, desks: { or: 0.2 } }

describe("sauvegarde de la ville", () => {
  beforeEach(() => { etat.user = "u1"; etat.base.clear(); etat.panne = false })
  it("refuse sans session", async () => { etat.user = null; expect((await GET()).status).toBe(401); expect((await put({ partie })).status).toBe(401) })
  it("garde toute la partie, séparée par utilisateur", async () => {
    expect((await put({ partie })).status).toBe(200)
    expect(await (await GET()).json()).toEqual({ partie })
    etat.user = "u2"; expect(await (await GET()).json()).toEqual({ partie: null })
  })
  it("refuse ce qui n'est pas une partie", async () => {
    expect((await put("{")).status).toBe(400); expect((await put({ partie: { jour: 0 } })).status).toBe(400)
    expect((await put({ partie: { ...partie, gros: "x".repeat(210_000) } })).status).toBe(413)
  })
  it("signale une panne au lieu d'annoncer une partie vide", async () => { etat.panne = true; expect((await GET()).status).toBe(503); expect((await put({ partie })).status).toBe(503) })
})
