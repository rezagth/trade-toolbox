/**
 * Fiabilité du flux gratuit : marché de référence ouvert ou non, activité du moment, et accord avec les prix du CME.
 * Un signal né quand le marché est fermé ou trop calme est marqué « faible » : affiché en gris, il ne compte plus.
 */
import { HOLIDAYS } from "@/lib/terminal/holidays"
import type { Bougie } from "./calculs"
import type { Moteur } from "./moteur"

const FERME = /Jour de l'an|Noël|Vendredi saint/
const feries = new Set(HOLIDAYS.filter((h) => h.place === "US" && h.kind === "fermé" && FERME.test(h.label)).map((h) => h.date))
const fNY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
const memo = new Map<number, { date: string; h: number }>()
const ny = (t: number) => { const k = Math.floor(t / 3_600_000); let v = memo.get(k); if (!v) { const p = Object.fromEntries(fNY.formatToParts(new Date(k * 3_600_000)).map((x) => [x.type, x.value])); v = { date: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour) }; if (memo.size > 5000) memo.clear(); memo.set(k, v) } return v }
/** Marché de référence ouvert : du dimanche 18 h au vendredi 17 h à New York, pause de 17 h à 18 h, jours fériés du CME. */
export function ouvert(id: string, t: number): boolean {
  if (id === "BTCUSD") return true
  const { date, h } = ny(t), jour = new Date(`${date}T12:00:00Z`), j = jour.getUTCDay(), demain = new Date(jour.getTime() + 86_400_000).toISOString().slice(0, 10)
  if (j === 6 || h === 17 || (j === 0 && h < 18) || (j === 5 && h >= 17)) return false
  return !(feries.has(date) && h < 18) && !(feries.has(demain) && h >= 17)
}

const MIN = 60_000
/** Activité des cinq dernières minutes, comparée au rythme habituel des dernières 24 heures ouvertes ; null tant qu'on ne sait pas. */
export function activite(m: Moteur, t: number): { rapport: number | null; n: number } | null {
  if (!m.premier || t - m.premier < 2 * MIN) return null
  const duree = Math.min(5, (t - m.premier) / MIN), l = m.serie(60).filter((b) => b.t + MIN > t - duree * MIN && b.t <= t), v = l.reduce((a, b) => a + b.v, 0) / duree, n = (l.reduce((a, b) => a + b.n, 0) / duree) * 5
  const ref = m.serie(300).filter((b) => b.t > t - 86_400_000 && b.t < t - 10 * MIN && ouvert(m.m.id, b.t)).map((b) => b.v / 5).sort((a, b) => a - b)
  return { rapport: ref.length >= 24 && ref[ref.length >> 1] > 0 ? v / ref[ref.length >> 1] : null, n }
}
export const MINI = 20
export const calme = (m: Moteur, t: number): boolean => { const a = activite(m, t); return !!a && (a.n < MINI || (a.rapport != null && a.rapport < 0.25)) }

/** Corrélation des mouvements minute par minute d'ici et du CME, sur la dernière heure et demie commune ; null sous 20 minutes. */
export function accordCme(ici: Bougie[], cme: number[][]): number | null {
  const A = new Map(ici.map((b) => [Math.round(b.t / MIN), b.c])), x: number[] = [], y: number[] = []
  for (let i = Math.max(1, cme.length - 90); i < cme.length; i++) { const k = Math.round(cme[i][0] / 60), p = Math.round(cme[i - 1][0] / 60), a = A.get(k), b = A.get(p); if (k - p !== 1 || !a || !b) continue; x.push(a / b - 1); y.push(cme[i][4] / cme[i - 1][4] - 1) }
  if (x.length < 20) return null
  const moy = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, mx = moy(x), my = moy(y); let xy = 0, xx = 0, yy = 0
  for (let i = 0; i < x.length; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2 }
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null
}

export type Fiabilite = { n: 1 | 2 | 3; nom: "bonnes" | "moyennes" | "faibles"; raisons: string[] }
/** Note des données en direct. En replay, il n'y a rien à noter. */
export function fiabilite(m: Moteur, t: number, accord: number | null): Fiabilite | null {
  if (m.horloge != null) return null
  let n: 1 | 2 | 3 = 3; const raisons: string[] = [], baisse = (x: 1 | 2, txt: string) => { n = Math.min(n, x) as 1 | 2 | 3; raisons.push(txt) }
  const places = [...m.sources.values()].filter((s) => s.etat === "direct" && s.actif && t - s.dernier < MIN).length
  if (!ouvert(m.m.id, t)) baisse(1, "Le CME est fermé : seules les plateformes crypto cotent.")
  if (!places) baisse(1, "Aucune place n'envoie de transactions en ce moment.")
  else {
    const a = activite(m, t)
    if (!a) baisse(2, "Mesure en cours : il faut deux minutes de transactions.")
    else if (a.n < MINI) baisse(1, "Presque aucun échange depuis cinq minutes.")
    else if (a.rapport != null && a.rapport < 0.25) baisse(1, "Marché beaucoup plus calme que d'habitude.")
    else if (a.rapport != null && a.rapport < 0.6) baisse(2, "Marché plus calme que d'habitude.")
    raisons.push(places > 1 ? `${places} places en direct.` : "Une seule place en direct.")
  }
  if (m.m.cme) {
    if (accord == null) raisons.push("Pas encore assez de minutes communes pour comparer au CME.")
    else { const txt = `Mouvements d'accord avec le CME à ${Math.max(0, Math.round(accord * 100))} %, sur la dernière heure et demie.`; if (accord < 0.4) baisse(1, txt); else if (accord < 0.7) baisse(2, txt); else raisons.push(txt) }
  }
  return { n, nom: n === 3 ? "bonnes" : n === 2 ? "moyennes" : "faibles", raisons }
}
