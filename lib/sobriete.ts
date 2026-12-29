/**
 * Économie de la base gratuite. Neon s'endort après cinq minutes sans requête et ne compte que le temps éveillé :
 * une lecture par minute suffit à le garder allumé toute la journée et à épuiser le quota du mois (arrivé le 29/12/2026).
 * Les caches n'écrivent donc plus à chaque calcul, et laissent la base tranquille quand elle refuse les requêtes.
 */
export const ECRITURE_MS = 3 * 3_600_000
const PAUSE_MS = 5 * 60_000
const ecrits = new Map<string, number>()
let pauseJusqua = 0

/** Une copie de cache par clé et par serveur toutes les trois heures au plus ; entre deux, la mémoire suffit. */
export function doitEcrire(cle: string, now = Date.now(), chaque = ECRITURE_MS) {
  const d = ecrits.get(cle); if (d != null && now - d < chaque) return false
  if (ecrits.size > 5000) ecrits.clear()
  ecrits.set(cle, now); return true
}
/** Écriture ratée : on pourra réessayer au prochain calcul. */
export const oublieEcriture = (cle: string) => { ecrits.delete(cle) }
/** Base en refus (quota, panne) : les caches se passent d'elle cinq minutes. Le journal et les décisions, eux, essaient toujours. */
export const baseEnPause = (now = Date.now()) => now < pauseJusqua
export const signalePanne = (now = Date.now()) => { pauseJusqua = now + PAUSE_MS }
export const videSobriete = () => { ecrits.clear(); pauseJusqua = 0 }
