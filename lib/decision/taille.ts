/**
 * Taille de position : combien de lots pour risquer le pourcentage du plan, et ce qu'une perte laisserait sur le compte.
 * Fonctions pures, testées dans tests/taille.test.ts.
 *
 * La valeur d'un lot change d'un courtier à l'autre. Dans l'ordre : ce que tu as saisi, ce que montrent tes trades importés
 * (résultat ÷ mouvement ÷ volume), la taille standard du forex et de l'or. Pour un indice sans aucun de ces repères, on demande.
 */
import { symbole } from "./calc"

export type TradeV = { accountId: string; symbol: string; volume: number; openPrice: number; closePrice: number | null; profit: number }
export type Origine = "saisie" | "trades" | "standard"
export type Valeur = { v: number; origine: Origine; n: number }
export type CompteT = { id: string; nom: string; solde: number; taille: number; marge: number; jour: number | null; objectif: number | null; valeur: Valeur | null }

/** Dollars gagnés par un lot quand le prix bouge de 1, d'après les trades fermés (médiane des 20 derniers qui ont assez bougé). */
export function apprend(T: TradeV[], sym: string): { v: number; n: number } | null {
  const l = T.filter((t) => symbole(t.symbol) === sym && t.closePrice != null && t.volume > 0 && t.profit && Math.abs(t.closePrice - t.openPrice) / t.openPrice > 1e-5 && Math.sign(t.profit) !== 0).slice(-20).map((t) => Math.abs(t.profit) / (Math.abs(t.closePrice! - t.openPrice) * t.volume)).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  if (!l.length) return null
  const m = l[Math.floor(l.length / 2)], proches = l.filter((x) => Math.abs(x / m - 1) < 0.15).length
  // Des valeurs trop dispersées ne disent rien de sûr (sorties partielles, frais inclus dans le résultat)
  return proches >= Math.max(1, l.length * 0.6) ? { v: m, n: l.length } : null
}
/** Contrats standard. Le forex coté en dollars vaut 100 000 par lot, l'or 100 onces ; les indices n'ont pas de standard. */
export function standard(sym: string, prix: number | null): number | null {
  if (sym === "XAUUSD") return 100; if (sym === "XAGUSD") return 5000
  if (/^(EUR|GBP|AUD|NZD)USD$/.test(sym)) return 100_000
  return /^USD(JPY|CHF|CAD)$/.test(sym) && prix ? 100_000 / prix : null
}
export function valeurDe(T: TradeV[], compte: string, sym: string, prix: number | null, saisies: Record<string, number>): Valeur | null {
  const s = saisies[`${compte}|${sym}`]; if (s) return { v: s, origine: "saisie", n: 0 }
  const a = apprend(T.filter((t) => t.accountId === compte), sym); if (a) return { ...a, origine: "trades" }
  const d = standard(sym, prix); return d ? { v: d, origine: "standard", n: 0 } : null
}

export type Taille = { lots: number; perte: number; vise: number; resteApres: number; resteJour: number | null; niveau: "ok" | "attention" | "danger" | "trop"; dit: string }
const f = (x: number) => `${Math.round(x).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} $`
/** Lots arrondis vers le bas au centième : on ne dépasse jamais le risque du plan. Trades déjà ouverts non comptés. */
export function calcule(c: CompteT, dist: number, risquePct: number): Taille | null {
  if (!c.valeur || !(dist > 0) || !(risquePct > 0)) return null
  const vise = (Math.min(c.taille, c.solde) * risquePct) / 100, unite = dist * c.valeur.v, lots = Math.floor((vise / unite) * 100 + 1e-6) / 100, perte = lots * unite, resteApres = c.marge - perte, resteJour = c.jour == null ? null : c.jour - perte, base = { lots, perte, vise, resteApres, resteJour }
  if (c.marge <= 0) return { ...base, niveau: "danger", dit: "La limite de perte de ce compte est déjà atteinte." }
  if (lots < 0.01) return { ...base, niveau: "trop", dit: `Stop trop large : même 0,01 lot risque ${f(unite * 0.01)}, ton plan en permet ${f(vise)}.` }
  if (resteApres <= 0) return { ...base, niveau: "danger", dit: "Si ce trade perd, tu perds le compte. Ne le prends pas à cette taille." }
  if (resteJour != null && resteJour <= 0) return { ...base, niveau: "danger", dit: "Si ce trade perd, tu touches la perte maximale du jour." }
  if (resteApres < 2 * vise) return { ...base, niveau: "attention", dit: `Si ce trade perd, il ne reste que ${f(resteApres)} avant la limite. Baisse ton risque.` }
  if (resteJour != null && resteJour < vise) return { ...base, niveau: "attention", dit: `Si ce trade perd, il ne reste que ${f(resteJour)} pour aujourd'hui : ce serait le dernier.` }
  return { ...base, niveau: "ok", dit: `Si ce trade perd, il reste ${f(resteApres)} avant la limite${resteJour != null ? `, ${f(resteJour)} pour aujourd'hui` : ""}.` }
}
