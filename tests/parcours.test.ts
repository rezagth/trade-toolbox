import { beforeEach, describe, expect, it, vi } from "vitest"
const h = vi.hoisted(() => ({ kv: new Map<string, unknown>(), user: "u1" as string | null, panne: false }))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/auth", () => ({ getSessionUserId: async () => h.user }))
vi.mock("@/lib/decision/serveur", () => ({ lireReglages: async () => ({ pertes: 2, maxJour: 5, actif: true }) }))
vi.mock("@/lib/prisma", () => ({ prisma: { cacheEntry: { findUnique: async ({ where: { key } }: { where: { key: string } }) => { if (h.panne) throw new Error("base indisponible"); return h.kv.has(key) ? { data: structuredClone(h.kv.get(key)) } : null }, upsert: async ({ where: { key }, create }: { where: { key: string }; create: { data: unknown } }) => void h.kv.set(key, structuredClone(create.data)) } } }))
import { GET, POST } from "@/app/api/parcours/route"
import { argent, bilanParcours, capitalPour, discipline, idees, VIDE, type Cpt, type Parcours, type Trd } from "@/lib/journal/parcours"

const NOW = Date.parse("2026-12-24T15:00:00Z"), REG = { pertes: 2, maxJour: 5 }; let k = 0
/** Trade d'un compte de 10 000 : risque `risque` %, résultat `r`, ouvert le jour `j` (négatif = passé) à `h` heures UTC. */
const T = (j: number, hh: number, r: number, p: Partial<Trd> & { risque?: number } = {}): Trd => { const { risque = 1, ...q } = p, o = Date.UTC(2026, 11, 21 + j) + hh * 3.6e6; return { id: `t${k++}`, accountId: "a", symbol: "XAUUSD", side: "long", volume: 1, openPrice: 100, stopLoss: 99, closePrice: 100 + r, profit: r * risque * 100, commission: 0, swap: 0, openTime: new Date(o).toISOString(), closeTime: new Date(o + 18e5).toISOString(), ...q } }
const A = (p: Partial<Cpt> = {}): Cpt => ({ id: "a", label: "Bootcamp", program: "BOOTCAMP", archived: false, size: 10000, maxLossPct: 5, dailyLossPct: null, riskMaxPct: 2, maxTradesPerDay: 5, slRequired: true, stageIndex: 0, stages: [{ name: "Étape 1", size: 10000, target: 6 }, { name: "Étape 2", size: 10000, target: 6 }, { name: "Financé", size: 10000, target: 0 }], stageFrom: null, ...p })
const P = (p: Partial<Parcours> = {}): Parcours => ({ ...structuredClone(VIDE), ...p }), B = (t: Trd[], p: Partial<Parcours> = {}, a: Cpt[] = [A()]) => bilanParcours(P(p), a, t, REG, NOW), D = (t: Trd[], risque = 1) => discipline(t, [A()], REG, risque, new Map(t.map((x) => [x.id, x.closePrice! - 100])))

describe("discipline", () => {
  it("repère risque trop gros, trade après deux pertes, trop de trades, erreurs notées", () => {
    const d = D([T(0, 8, -1), T(0, 9, -1), T(0, 10, 2), T(1, 8, 1, { risque: 2 }), T(1, 9, 1, { mistakes: ["revenge"] }), T(1, 10, 1, { mistakes: ["early_exit"] })]); expect(Object.fromEntries(d.fautes.map((f) => [f.cle, f.n]))).toEqual({ pertes: 1, risque: 1, plan: 1 }); expect(d.propres).toBe(3); expect(d.note).toBe(50)
    expect(D([0, 1, 2, 3, 4, 5].map((i) => T(0, 7 + i, 1))).fautes).toEqual([{ cle: "trop", n: 1, r: 1 }])
  })
  it("une perte encore ouverte, ou d'hier, n'arrête rien ; un petit dépassement de risque passe", () => { expect(D([T(0, 8, -1, { closeTime: "2026-12-21T20:00:00Z" }), T(0, 9, -1, { closeTime: "2026-12-21T20:00:00Z" }), T(0, 10, 1)]).fautes).toEqual([]); expect(D([T(0, 8, -1), T(0, 9, -1), T(1, 8, 1)]).fautes).toEqual([]); expect(D([T(0, 8, 1, { risque: 1.1 })]).fautes).toEqual([]) })
  it("le même trade sur deux comptes compte une fois", () => { expect(idees([T(0, 8, -1), T(0, 8.01, -1, { accountId: "b" }), T(0, 8.01, -1, { accountId: "b", side: "short" })])).toHaveLength(2) })
  it("sans stop, le risque n'est ni validé ni puni", () => { const d = D([T(0, 8, 1, { stopLoss: null, risque: 9 })]); expect(d.sansStop).toBe(1); expect(d.fautes).toEqual([]) })
})
describe("argent réel", () => {
  it("comptes perdus compris, moyenne des trois derniers mois complets", () => { const a = argent(P({ mouvements: [{ id: "1", date: "2026-10-05", type: "achat", montant: 300, compte: "50K" }, { id: "2", date: "2026-11-20", type: "payout", montant: 600, compte: "50K" }, { id: "3", date: "2026-12-10", type: "payout", montant: 900, compte: "50K" }], perdus: [{ id: "p", date: "2026-09-01", nom: "FTMO", cout: 95, cause: null, lecon: null }] }), NOW); expect(a).toMatchObject({ depense: 395, touche: 1500, net: 1105, moyenne: 200 }); expect(a.mois.map((m) => m.mois)).toEqual(["2026-11", "2026-10", "2026-09"]) })
  it("capital nécessaire", () => { expect(capitalPour(2000, 2, 80)).toBe(125000); expect(capitalPour(2000, -1, 80)).toBeNull() })
})
describe("route", () => {
  it("avance avec les étapes du programme", () => { const b = B([T(0, 8, 3)]); expect(b.etapes[0]).toMatchObject({ fait: false }); expect(b.etapes[0].pct).toBeCloseTo(25); expect(b.comptes[0].resteR).toBeCloseTo(3); expect(b.comptes[0].vies).toBe(8); expect(B([], {}, [A({ stageIndex: 2 })]).etapes[0].fait).toBe(true); expect(B([], {}, [A({ stageIndex: 2 })]).actuelle).toBe(1) })
  it("un compte qui touche sa limite est signalé, un compte archivé disparaît", () => { const t = [T(0, 8, -3), T(1, 8, -3)]; expect(B(t).comptes[0].perdu).toBe(true); expect(B(t).conseil.titre).toMatch(/limite de perte/); expect(B(t, {}, [A({ archived: true })]).etapes[0].cle).toBe("compte") })
  it("aller au bout", () => { const m = ["2026-09", "2026-10", "2026-11"].map((d, i) => ({ id: `${i}`, date: `${d}-15`, type: "payout" as const, montant: 2500, compte: "x" })), b = B([], { objectif: { salaire: 2000, fonds: 5000, risque: 1, part: 80 }, mouvements: m }, [A({ stageIndex: 2 }), A({ id: "p", program: "PERSONAL", stages: [{ name: "Compte", size: 6000, target: 0 }] })]); expect(b.etapes.every((e) => e.fait)).toBe(true); expect(b.actuelle).toBe(b.etapes.length - 1) })
})
describe("racheter un compte et conseil", () => {
  const bon = Array.from({ length: 60 }, (_, i) => T(-Math.floor(i / 2) - 1, 8 + (i % 2) * 2, i % 5 < 3 ? 1.5 : -1)), lost = { id: "p", date: "2026-11-01", nom: "FTMO 10K", cout: 95, cause: "risque" as const, lecon: "1 % maximum" }
  it("vert seulement si tout est rempli", () => { const b = B(bon, { perdus: [lost] }, [A({ stageIndex: 2 })]); expect(b.feu.points.map((p) => p.ok)).toEqual([true, true, true, true]); expect(b.vivre!.mois).toBeGreaterThan(0); expect(B(bon, { perdus: [{ ...lost, lecon: null }] }, [A({ stageIndex: 2 })]).feu.ok).toBe(false); expect(B(bon, { perdus: [{ ...lost, date: "2026-12-20" }] }, [A({ stageIndex: 2 })]).feu.ok).toBe(false); expect(B([], { perdus: [lost] }).feu.ok).toBe(false) })
  it("donne la bonne priorité", () => { expect(B([], {}, []).conseil.titre).toBe("Crée tes comptes"); expect(B(bon, { perdus: [{ ...lost, cause: null }] }, [A({ stageIndex: 2 })]).conseil.titre).toMatch(/pourquoi/); expect(B([], { perdus: [lost] }).conseil.titre).toMatch(/encore 50 trades/); const mal = bon.map((t) => ({ ...t, profit: t.profit * 3 })); expect(B(mal, {}, [A({ stageIndex: 2 })]).conseil.titre).toMatch(/risque au-dessus/); const perd = Array.from({ length: 60 }, (_, i) => T(-i - 1, 8, i % 4 ? -0.3 : 0.7)); const b = B(perd, {}, [A({ stageIndex: 2 })]); expect(b.conseil.titre).toMatch(/Baisse ton risque/); expect(b.vivre!.capital).toBeNull() })
})
describe("/api/parcours", () => {
  const post = async (b: unknown) => { const r = await POST(new Request("http://x", { method: "POST", body: JSON.stringify(b) })); return { s: r.status, j: await r.json() } }
  beforeEach(() => { h.kv.clear(); h.user = "u1"; h.panne = false })
  it("ajoute, modifie, supprime, sépare les utilisateurs", async () => {
    const a = await post({ action: "perdu", perdu: { date: "2026-11-01", nom: "FTMO 10K", cout: 95, cause: null, lecon: null } }), id = a.j.parcours.perdus[0].id; expect(id).toBeTruthy(); await post({ action: "perdu", perdu: { id, date: "2026-11-01", nom: "FTMO 10K", cout: 95, cause: "revanche", lecon: "Stop après 2" } }); await post({ action: "mouvement", mouvement: { date: "2026-12-01", type: "achat", montant: 300, compte: "50K" } })
    let g = await (await GET()).json(); expect(g.parcours.perdus).toHaveLength(1); expect(g.parcours.perdus[0].cause).toBe("revanche"); expect(g.parcours.mouvements).toHaveLength(1); expect(g.regles).toEqual({ pertes: 2, maxJour: 5 }); await post({ action: "supprimer", id }); g = await (await GET()).json(); expect(g.parcours.perdus).toEqual([]); h.user = "u2"; expect((await (await GET()).json()).parcours.mouvements).toEqual([])
  })
  it("refuse le faux, et une panne n'efface rien", async () => { expect((await post({ action: "mouvement", mouvement: { date: "hier", type: "achat", montant: 3, compte: "x" } })).s).toBe(400); expect((await post({ action: "mouvement", mouvement: { date: "2026-12-01", type: "achat", montant: -3, compte: "x" } })).s).toBe(400); await post({ action: "objectif", objectif: { salaire: 2000, fonds: null, risque: 0.5, part: 80 } }); const avant = JSON.stringify([...h.kv]); h.panne = true; expect((await post({ action: "objectif", objectif: { salaire: 1, fonds: null, risque: 1, part: 80 } })).s).toBe(500); expect((await GET()).status).toBe(500); expect(JSON.stringify([...h.kv])).toBe(avant); h.user = null; expect((await GET()).status).toBe(401) })
})
