import { beforeEach, describe, expect, it, vi } from "vitest"
type A = Record<string, unknown> & { id: string; login: string; label: string; archived: boolean }
const h = vi.hoisted(() => ({ comptes: [] as A[], trades: [] as Record<string, unknown>[], kv: new Map<string, unknown>() }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ getSessionUserId: async () => "u1" }))
vi.mock("@/lib/prisma", () => { const va = (a: A, w: Record<string, unknown>): boolean => Object.entries(w).every(([k, v]) => (k === "NOT" ? !va(a, v as Record<string, unknown>) : a[k] === v)); return { prisma: {
  cacheEntry: { findUnique: async ({ where: { key } }: { where: { key: string } }) => (h.kv.has(key) ? { data: h.kv.get(key) } : null), upsert: async ({ where: { key }, create }: { where: { key: string }; create: { data: unknown } }) => void h.kv.set(key, create.data) },
  trade: { findMany: async () => h.trades },
  tradingAccount: {
    findFirst: async ({ where }: { where: Record<string, unknown> }) => h.comptes.find((a) => va(a, where)) ?? null, findMany: async ({ where }: { where: Record<string, unknown> }) => h.comptes.filter((a) => va(a, where)),
    create: async ({ data }: { data: A }) => { if (h.comptes.some((a) => a.login === data.login)) throw new Error("P2002"); const a = { ...data, archived: false, id: `c${h.comptes.length}` } as A; h.comptes.push(a); return a },
    update: async ({ where, data }: { where: { id: string }; data: Partial<A> }) => Object.assign(h.comptes.find((a) => a.id === where.id)!, data), updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<A> }) => { const l = h.comptes.filter((a) => va(a, where)); l.forEach((a) => Object.assign(a, data)); return { count: l.length } },
  } } } })
import { POST } from "@/app/api/terminal/journal/route"
import { comptesPour, metLot } from "@/lib/decision/serveur"
const post = async (b: unknown) => { const r = await POST(new Request("http://x", { method: "POST", body: JSON.stringify(b) })); return { s: r.status, j: await r.json() } }
const base = { login: "", label: "High Stakes 50K", firm: "The5ers", program: "HIGHSTAKES", currency: "USD", size: 50000, stageIndex: 0, stages: [{ name: "Étape 1", size: 50000, target: 8 }], stageFrom: null, maxLossPct: 10, dailyLossPct: 5, riskMaxPct: 1, maxTradesPerDay: 5, slRequired: false }, save = (p = {}) => post({ action: "account.save", account: { ...base, ...p } })
beforeEach(() => { h.comptes = []; h.trades = []; h.kv.clear() })

describe("ajouter un compte", () => {
  it("sans numéro, et plusieurs fois", async () => { const a = await save(); expect(a.s).toBe(200); expect(a.j.login).toMatch(/^auto-/); await new Promise((r) => setTimeout(r, 3)); expect((await save({ label: "Bootcamp" })).s).toBe(200); expect(h.comptes).toHaveLength(2) })
  it("numéro déjà pris : dit lequel, et propose de rouvrir un compte archivé", async () => { const a = await save({ login: "123" }), id = a.j.id; expect((await save({ login: "123" })).j.error).toMatch(/déjà un compte/); await post({ action: "account.archive", id }); const r = await save({ login: "123" }); expect(r.s).toBe(409); expect(r.j.error).toMatch(/archivé/); expect((await post({ action: "account.restore", id })).j.ok).toBe(true); expect(h.comptes[0].archived).toBe(false) })
  it("modifier garde le numéro, même laissé vide", async () => { const { j } = await save({ login: "9" }); expect((await save({ id: j.id, login: "", label: "Renommé" })).j).toMatchObject({ login: "9", label: "Renommé" }); expect((await save({ id: j.id, login: "9" })).s).toBe(200); expect((await save({ label: "" })).s).toBe(400) })
})
it("taille : marge, perte du jour et valeur du lot par compte", async () => {
  const { j } = await save({ login: "1" }), o = new Date().toISOString(); h.trades = [{ accountId: j.id, symbol: "US100.cash", side: "long", volume: 2, openPrice: 25000, closePrice: 24900, profit: -200, commission: 0, swap: 0, openTime: o, closeTime: o }]
  const r = await comptesPour("u1", "NAS100", 25000); expect(r.risque).toBe(1); expect(r.comptes[0]).toMatchObject({ solde: 49800, marge: 4800, jour: 2300, valeur: { v: 1, origine: "trades" } }); await metLot("u1", j.id, "NAS100", 20); expect((await comptesPour("u1", "NAS100", 25000)).comptes[0].valeur).toMatchObject({ v: 20, origine: "saisie" }); await metLot("u1", j.id, "NAS100", null); expect((await comptesPour("u1", "NAS100", 25000)).comptes[0].valeur!.origine).toBe("trades")
})
