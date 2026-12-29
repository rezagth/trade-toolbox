import "server-only"
import { getAssetContext } from "@/lib/terminal/context"
import { getFairValue, getZones } from "@/lib/terminal/expert"
import { getBars, hourlyHistory, mapLimit } from "@/lib/terminal/market"
import { getOptions, optionTicker } from "@/lib/terminal/options"
import { nyShifted } from "@/lib/terminal/setup-calc"
import { prepared } from "@/lib/terminal/sources"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { assetBiasView } from "@/lib/terminal/views"
import { croise, liensDe, type Donnees, type Pt } from "./calc"

const jour = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)
/** Clôtures par séance (17 h à New York) sur deux ans, tirées des bougies horaires : tous les marchés sont datés pareil. */
async function seances(s: string): Promise<Pt[]> {
  const [l, r] = await Promise.all([hourlyHistory(s).catch(() => null), getBars(s, "1h").catch(() => null)]), out = new Map<string, number>()
  // Le décalage de New York ne change qu'aux changements d'heure : une conversion par jour suffit
  const dec = new Map<number, number>(), sh = (t: number) => { const k = Math.floor(t / 43_200); let d = dec.get(k); if (d == null) { d = nyShifted(k * 43_200) - k * 43_200; dec.set(k, d) } return t + d }
  for (const b of [...(l?.source ? l.bars : []), ...(r && r.source !== "demo" ? r.bars : [])]) { const j = (Math.floor(sh(b.t) / 86_400) + 1) * 86_400, d = new Date(j * 1000).getUTCDay(); if (d !== 0 && d !== 6) out.set(jour(j), b.c) }
  return [...out].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date))
}

async function calcule(s: string): Promise<Donnees> {
  const info = resolveSymbol(s)!, manque: string[] = [], doux = async <T,>(n: string, p: Promise<T>) => { try { return await p } catch { manque.push(n); return null } }
  const defs = liensDe(s), [b, jv, o, z, c, S] = await Promise.all([
    doux("biais", assetBiasView(s, false)), doux("juste valeur", getFairValue(s)), optionTicker(s) ? doux("options", getOptions(s)) : null, doux("niveaux", getZones(s)), doux("géopolitique et presse", getAssetContext(s)),
    doux("marchés liés", mapLimit([s, ...defs.map((d) => d.sym)], 3, seances)),
  ])
  return {
    symbol: s, nom: info.name, decimals: info.decimals ?? 2, at: Date.now(),
    biais: b ? { score: b.score, label: b.label, macro: b.groups.find((g) => g.group === "macro")?.score ?? null, technique: b.groups.find((g) => g.group === "technique")?.score ?? null, position: b.groups.find((g) => g.group === "positionnement")?.score ?? null, conflit: b.conflict, facteurs: b.factors.map((x) => ({ groupe: x.group, nom: x.label, val: x.value, vote: x.vote, detail: x.detail })) } : null,
    jv: jv ? { ecartPct: jv.maintenant.ecartPct, z: jv.maintenant.z, fiabilite: jv.fiabilite } : null,
    marches: S ? croise(S[0], defs.map((d, i) => ({ d, s: S[i + 1] }))) : null,
    gex: o?.gex && !o.proxy.inverse ? { spot: o.spot, asOf: Date.parse(o.asOf), label: o.proxy.label, total: o.gex.total, murHaut: o.gex.callWall, murBas: o.gex.putWall, bascule: o.gex.flip, mouvement: o.next?.movePct ?? null, proxy: !o.proxy.cboe.startsWith("_") } : null,
    niveaux: z ? { prix: z.prix, atr: z.atr, zones: z.zones.map((q) => ({ bas: q.bas, haut: q.haut, force: q.force, cote: q.cote, nom: nomZone(q) })) } : null,
    annonces: (b?.events ?? []).map((e) => ({ at: e.at, ccy: e.currency, nom: e.event })),
    themes: (c?.themes ?? []).map((t) => ({ nom: t.label, niveau: t.level, ratio: t.ratio })), titres: (c?.headlines ?? []).slice(0, 5).map((h) => ({ titre: h.title, url: h.url, date: h.date, source: h.source })),
    manque: [...new Set([...manque, ...(c?.missing ?? [])])],
  }
}
const nomZone = (q: unknown) => { const r = (q as { reperes?: { nom: string }[] }).reperes ?? []; return r.slice(0, 2).map((x) => x.nom).join(", ") || "plusieurs repères" }

export async function getFusion(input: string) {
  const info = resolveSymbol(input); if (!info) throw new Error("Symbole inconnu")
  return prepared(`fusion:${info.symbol}`, 5 * 60_000, () => calcule(info.symbol), { maxStaleMs: 60 * 60_000, valid: (d) => !!(d.biais || d.marches) })
}
