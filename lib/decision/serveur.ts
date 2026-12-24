import "server-only"
import { randomBytes } from "crypto"
import { prisma } from "@/lib/prisma"
import { getFairValue, getZones } from "@/lib/terminal/expert"
import { propProgress, rMultiple, type AccountLike, type TradeLike } from "@/lib/terminal/journal-calc"
import { kvGet, kvPut } from "@/lib/terminal/kv"
import { getBars, getQuotes, mapLimit } from "@/lib/terminal/market"
import { getMtf } from "@/lib/terminal/pro"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { assetBiasView } from "@/lib/terminal/views"
import type { Parcours } from "@/lib/journal/parcours"
import { valeurDe, type CompteT } from "./taille"
import { contexteHeure, dirDe, frein, mesure, rapproche, REGLAGES, uniteDe, type Contexte, type Decision, type Reglages, type TradeJ } from "./calc"

const PRE = (u: string) => `dec:v1:${u}:`, REG = (u: string) => `dec:reg:v1:${u}`
export const nouvelId = (at: number) => `${new Date(at).toISOString().replace(/[^0-9]/g, "").slice(0, 14)}-${randomBytes(4).toString("hex")}`
export const ID = /^\d{14}-[0-9a-f]{8}$/
export const range = (u: string, d: Decision) => kvPut(PRE(u) + d.id, d)
export const lireUn = (u: string, id: string) => kvGet<Decision>(PRE(u) + id)
export const efface = (u: string, id: string) => prisma.cacheEntry.deleteMany({ where: { key: PRE(u) + id } })
export const lireReglages = async (u: string): Promise<Reglages> => ({ ...REGLAGES, ...((await kvGet<Reglages>(REG(u))) ?? {}) })
export const metReglages = (u: string, r: Reglages) => kvPut(REG(u), r)
/** Les plus récentes d'abord (l'identifiant commence par la date). Une panne de base remonte : « aucune décision » serait un mensonge. */
export async function lireTout(u: string, take = 3000): Promise<Decision[]> { return (await prisma.cacheEntry.findMany({ where: { key: { startsWith: PRE(u) } }, orderBy: { key: "desc" }, take })).map((x) => x.data as unknown as Decision) }

const limite = <T,>(p: Promise<T>, t = 9000): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), t))])
/** Contexte de marché au moment du clic. Chaque morceau peut manquer : on l'écrit vide plutôt que de l'inventer. */
export async function contexteMarche(sym: string, at: number): Promise<{ ctx: Omit<Contexte, "of">; prix: number | null; decimales: number; nom: string }> {
  const info = resolveSymbol(sym); if (!info) throw new Error("Symbole inconnu")
  const [q, b, m, j, z] = await Promise.all([limite(getQuotes([info.symbol])), limite(assetBiasView(info.symbol, false)), limite(getMtf(info.symbol)), limite(getFairValue(info.symbol)), limite(getZones(info.symbol))])
  const prix = q?.[0]?.source === "demo" ? null : q?.[0]?.price ?? null
  return {
    prix, decimales: info.decimals ?? 2, nom: info.name,
    ctx: {
      ...contexteHeure(at), biais: b ? { score: b.score, label: b.label } : null, mtf: m?.agreement ? { up: m.agreement.up, down: m.agreement.down, of: m.agreement.of } : null,
      jv: j ? { z: +j.maintenant.z.toFixed(2), ecartPct: +j.maintenant.ecartPct.toFixed(2), fiabilite: j.fiabilite } : null, atr: z?.atr ?? null,
      zones: z ? z.zones.filter((x) => x.force >= 3).map((x) => ({ bas: x.bas, haut: x.haut, force: x.force, nom: x.reperes[0].nom })) : null,
      annonces: b ? b.events.map((e) => ({ at: e.at, ccy: e.currency, nom: e.event })) : null,
    },
  }
}
/** Ramène les zones au prix du courtier (contrat à terme et comptant n'ont pas le même niveau). */
export const cale = (ctx: Omit<Contexte, "of">, prix: number, ref: number | null): Omit<Contexte, "of"> => { const d = ref != null && Math.abs(prix / ref - 1) < 0.03 ? prix - ref : 0; return { ...ctx, zones: ctx.zones?.map((z) => ({ ...z, bas: z.bas + d, haut: z.haut + d })) ?? null } }

/** R réel d'un trade du journal ; une sortie à zéro vaut 0 R. */
const rDe = (t: { profit: number; commission: number; swap: number }) => rMultiple(t as unknown as TradeLike) ?? (t.profit + t.commission + t.swap === 0 ? 0 : null)

const tradesDe = async (u: string, depuis: number) => prisma.trade.findMany({ where: { userId: u, openTime: { gte: new Date(depuis) } }, orderBy: { openTime: "desc" }, take: 5000 })
/** Met à jour les décisions ouvertes : mesure mécanique, puis lien avec les trades importés (dont les cases vides sont complétées). */
export async function actualise(u: string, D: Decision[], now = Date.now()): Promise<{ decisions: Decision[]; trades: TradeJ[] }> {
  const change = new Set<string>(), attente = D.filter((d) => !d.issue && now - d.at > 5 * 60_000).slice(0, 80), lots = new Map<string, Decision[]>()
  for (const d of attente) { const t = uniteDe(now - d.at); if (t) { const k = `${d.sym}|${t.tf}`; (lots.get(k) ?? lots.set(k, []).get(k)!).push(d) } }
  await mapLimit([...lots], 3, async ([k, l]) => { const [s, tf] = k.split("|"), r = await getBars(s, tf as "5m").catch(() => null); if (!r || (r.source !== "yahoo" && r.source !== "twelvedata")) return; const secs = { "5m": 300, "15m": 900, "1h": 3600 }[tf]!; for (const d of l) { const i = mesure(d, r.bars, secs, tf, now); if (i) { d.issue = i; change.add(d.id) } } })
  const T = await tradesDe(u, Math.min(now - 2 * 86_400_000, ...D.filter((d) => d.choix === "pris" && now - d.at < 120 * 86_400_000).map((d) => d.at - 3_600_000)))
  const J: TradeJ[] = T.map((t) => ({ id: t.id, symbol: t.symbol, side: t.side, openTime: t.openTime, closeTime: t.closeTime, profit: t.profit + t.commission + t.swap, r: rDe(t) })), parId = new Map(T.map((t) => [t.id, t]))
  for (const [id, tid] of rapproche(D, J)) {
    const d = D.find((x) => x.id === id)!, t = parId.get(tid)!, s = dirDe(d.sens), v = d.ctx.biais ? d.ctx.biais.score * s : null, of = { confirme: "confirmed", contre: "against", neutre: "none", absent: null }[d.ctx.of.etat]
    // Seules les cases vides du trade sont remplies : rien de ce que tu as saisi n'est modifié
    const p = { ...(t.stopLoss == null ? { stopLoss: d.stop } : {}), ...(t.takeProfit == null ? { takeProfit: d.cible } : {}), ...(!t.htfBias && v != null ? { htfBias: v >= 0.2 ? "aligned" : v <= -0.2 ? "counter" : "neutral" } : {}), ...(!t.orderFlow && of ? { orderFlow: of } : {}), ...(!t.setup && d.setup ? { setup: d.setup } : {}) }
    if (Object.keys(p).length) { await prisma.trade.update({ where: { id: tid }, data: p }); Object.assign(t, p) }
    d.tradeId = tid; change.add(id)
  }
  for (const d of D) { const t = d.tradeId ? parId.get(d.tradeId) : null; if (!t?.closeTime || d.reel?.source === "journal") continue; const r = rDe(t); if (r != null) { d.reel = { r, at: t.closeTime.getTime(), source: "journal" }; change.add(d.id) } }
  await mapLimit(D.filter((d) => change.has(d.id)), 6, (d) => range(u, d))
  return { decisions: D, trades: J }
}
export async function etatFrein(u: string, now = Date.now()) { const [D, reg] = await Promise.all([lireTout(u, 120), lireReglages(u)]), a = await actualise(u, D, now); return { frein: frein(a.decisions, a.trades, reg, now), reglages: reg, ouverts: a.decisions.filter((d) => d.choix === "pris" && !d.reel).slice(0, 12) } }

// ─── Taille de position ──────────────────────────────────────────────────────
const LOTS = (u: string) => `dec:lots:v1:${u}`
/** Valeur d'un lot saisie à la main pour un compte et un marché ; zéro ou null l'efface. */
export async function metLot(u: string, compte: string, sym: string, v: number | null) { const l = { ...((await kvGet<Record<string, number>>(LOTS(u))) ?? {}) }, k = `${compte}|${sym}`; if (v) l[k] = v; else delete l[k]; await kvPut(LOTS(u), l) }
/** Comptes en cours avec leur marge avant la limite, et la valeur d'un lot sur ce marché. */
export async function comptesPour(u: string, sym: string, prix: number | null, now = Date.now()): Promise<{ comptes: CompteT[]; risque: number }> {
  const [A, saisies, P] = await Promise.all([prisma.tradingAccount.findMany({ where: { userId: u, archived: false }, orderBy: { createdAt: "asc" } }), kvGet<Record<string, number>>(LOTS(u)), kvGet<Parcours>(`parcours:v1:${u}`)])
  const T = A.length ? await prisma.trade.findMany({ where: { userId: u, accountId: { in: A.map((a) => a.id) } }, orderBy: { openTime: "asc" }, take: 20000 }) : []
  return { risque: P?.objectif?.risque ?? 1, comptes: A.map((a) => { const p = propProgress(a as unknown as AccountLike, T.filter((t) => t.accountId === a.id) as unknown as TradeLike[], now); return { id: a.id, nom: a.label, solde: p.balance, taille: p.stage.size, marge: p.marginToFloor, jour: p.dailyRoom, objectif: p.remaining, valeur: valeurDe(T, a.id, sym, prix, saisies ?? {}) } }) }
}
