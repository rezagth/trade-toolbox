import { beforeEach, describe, expect, it, vi } from "vitest"
const h = vi.hoisted(() => ({ kv: new Map<string, unknown>(), trades: [] as Record<string, unknown>[], maj: [] as { id: string; data: Record<string, unknown> }[], user: "u1" as string | null, barres: [] as unknown[], source: "yahoo", panne: false }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ getSessionUserId: async () => h.user }))
vi.mock("@/lib/prisma", () => ({ prisma: {
  cacheEntry: {
    findUnique: async ({ where: { key } }: { where: { key: string } }) => (h.kv.has(key) ? { data: structuredClone(h.kv.get(key)) } : null),
    upsert: async ({ where: { key }, create }: { where: { key: string }; create: { data: unknown } }) => void h.kv.set(key, structuredClone(create.data)),
    findMany: async ({ where, take }: { where: { key: { startsWith: string } }; take: number }) => { if (h.panne) throw new Error("base indisponible"); return [...h.kv].filter(([k]) => k.startsWith(where.key.startsWith)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, take).map(([key, data]) => ({ key, data: structuredClone(data) })) },
    deleteMany: async ({ where: { key } }: { where: { key: string } }) => ({ count: h.kv.delete(key) ? 1 : 0 }),
  },
  trade: { findMany: async ({ where }: { where: { userId: string } }) => h.trades.filter((t) => t.userId === where.userId).map((t) => ({ ...t })), update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => { h.maj.push({ id, data }); Object.assign(h.trades.find((t) => t.id === id)!, data) } },
} }))
vi.mock("@/lib/terminal/market", () => ({ getBars: async () => ({ bars: h.barres, source: h.source }), getQuotes: async () => [{ price: 4312, source: "yahoo" }], mapLimit: async <T, R>(l: T[], _n: number, f: (x: T) => Promise<R>) => Promise.all(l.map(f)) }))
vi.mock("@/lib/terminal/views", () => ({ assetBiasView: async () => ({ score: 0.4, label: "Haussier", events: [] }) }))
vi.mock("@/lib/terminal/pro", () => ({ getMtf: async () => { throw new Error("panne") } }))
vi.mock("@/lib/terminal/expert", () => ({ getFairValue: async () => null, getZones: async () => ({ atr: 40, zones: [{ bas: 4300, haut: 4305, force: 4, reperes: [{ nom: "Creux" }] }, { bas: 1, haut: 2, force: 1, reperes: [{ nom: "x" }] }] }) }))
import { GET, POST } from "@/app/api/decision/route"

const get = async (q = "") => { const r = await GET(new Request(`http://x/api/decision${q}`)); return { s: r.status, j: await r.json() } }, post = async (b: unknown) => { const r = await POST(new Request("http://x/api/decision", { method: "POST", body: JSON.stringify(b) })); return { s: r.status, j: await r.json() } }
const base = { action: "creer", sym: "GOLD", sens: "long", choix: "pris", prix: 4300, stop: 4290, cible: 4320, of: { etat: "confirme", phrase: "Absorption" } }
const vieillit = (id: string, ms: number) => { const k = `dec:v1:u1:${id}`, d = h.kv.get(k) as { at: number }; d.at -= ms; return d }
beforeEach(() => { h.kv.clear(); h.trades = []; h.maj = []; h.user = "u1"; h.barres = []; h.source = "yahoo"; h.panne = false })

describe("/api/decision", () => {
  it("demande une session, refuse les données fausses", async () => { h.user = null; expect((await get()).s).toBe(401); expect((await post(base)).s).toBe(401); h.user = "u1"; expect((await post({ ...base, stop: 4310 })).s).toBe(400); expect((await post({ ...base, prix: -1 })).s).toBe(400); expect((await post({ action: "supprimer", id: "../x" })).s).toBe(400); expect((await post({ action: "?" })).s).toBe(400); expect(h.kv.size).toBe(0) })
  it("enregistre le contexte, cale les zones sur le prix du courtier, et laisse vide ce qui manque", async () => { const { j } = await post(base), c = j.decision.ctx; expect(j.decision.sym).toBe("XAUUSD"); expect(c.biais.score).toBe(0.4); expect(c.mtf).toBeNull(); expect(c.zones).toEqual([{ bas: 4288, haut: 4293, force: 4, nom: "Creux" }]); expect(c.of.etat).toBe("confirme") })
  it("mesure les trades ouverts, jamais sur des prix simulés", async () => {
    const { j } = await post(base), d = vieillit(j.decision.id, 2 * 3.6e6), t = Math.floor(d.at / 1000 / 300) * 300; h.barres = [0, 1, 2].map((i) => ({ t: t + i * 300, o: 4300, h: i === 2 ? 4330 : 4301, l: 4299, c: 4300 }))
    h.source = "demo"; expect((await get()).j.decisions[0].issue).toBeNull(); h.source = "yahoo"; expect((await get()).j.decisions[0].issue).toMatchObject({ statut: "gagnant", r: 2 }); expect((h.kv.get(`dec:v1:u1:${j.decision.id}`) as { issue: unknown }).issue).toBeTruthy()
  })
  it("relie le trade importé et ne complète que ses cases vides", async () => {
    const { j } = await post(base), at = (h.kv.get(`dec:v1:u1:${j.decision.id}`) as { at: number }).at, t = { userId: "u1", symbol: "XAUUSD", side: "long", openTime: new Date(at + 60_000), closeTime: new Date(at + 3.6e6), openPrice: 4300, closePrice: 4315, profit: 150, commission: 0, swap: 0, stopLoss: null, takeProfit: null, htfBias: "counter", orderFlow: null, setup: "CRT" }
    h.trades = [{ id: "t1", ...t }, { id: "autre", ...t, userId: "u2" }]; const d = (await get()).j.decisions[0]; expect(d.tradeId).toBe("t1"); expect(d.reel).toMatchObject({ r: 1.5, source: "journal" }); expect(h.maj).toEqual([{ id: "t1", data: { stopLoss: 4290, takeProfit: 4320, orderFlow: "confirmed" } }]); await get(); expect(h.maj).toHaveLength(1)
  })
  it("résultat saisi, frein, réglages, suppression", async () => {
    for (let i = 0; i < 2; i++) { const { j } = await post(base); await post({ action: "modifier", id: j.decision.id, r: -1 }) }
    expect((await get("?etat=1")).j.frein).toMatchObject({ arret: true, suite: 2, pris: 2 }); await post({ action: "reglages", reglages: { pertes: 3, maxJour: 5, actif: true } }); const e = (await get()).j; expect(e.frein.arret).toBe(false); expect(e.reglages.pertes).toBe(3)
    expect((await post({ action: "supprimer", id: e.decisions[0].id })).j.ok).toBe(true); h.user = "u2"; expect((await get()).j.decisions).toEqual([]); expect((await post({ action: "modifier", id: e.decisions[1].id, r: 5 })).s).toBe(404)
  })
  it("une panne de base s'affiche au lieu de « aucune décision »", async () => { h.panne = true; expect((await get()).s).toBe(500) })
  it("contexte d'un symbole", async () => { expect((await get("?ctx=GOLD")).j).toMatchObject({ sym: "XAUUSD", prix: 4312 }); expect((await get("?ctx=%3C%3E")).s).toBe(400) })
})
