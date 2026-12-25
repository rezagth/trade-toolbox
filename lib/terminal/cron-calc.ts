/**
 * Rythme de la tâche planifiée. Recalculer tous les écrans à chaque passage (toutes les 15 minutes) a épuisé le quota de
 * calcul gratuit de Vercel le 25/12/2026 et coupé tous les sites du compte : le recalcul complet est limité à un toutes les 8 heures.
 * Entre deux, les écrans sont servis depuis la base (24 h au plus) et rafraîchis à l'ouverture.
 */
export const COMPLET_MS = 8 * 3_600_000
export const CLE_COMPLET = "cron:v1:complet"
/** Marge de 10 minutes : GitHub avance ou retarde ses passages. Une date absente, illisible ou future relance un calcul complet. */
export const passageComplet = (dernier: number | null | undefined, now: number) => !(typeof dernier === "number" && dernier <= now && now - dernier < COMPLET_MS - 10 * 60_000)
