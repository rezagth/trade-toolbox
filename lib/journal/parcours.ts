/**
 * Parcours : des comptes prop firm jusqu'à vivre du trading. Fonctions pures, testées dans tests/parcours.test.ts.
 *
 * Trois questions gardées séparées, parce qu'une bonne semaine peut cacher les deux autres :
 * - discipline : est-ce que je suis mon plan ? (la seule chose qui dépend entièrement de toi)
 * - avantage : est-ce que mes trades gagnent, au-delà de la chance ?
 * - argent réel : est-ce que j'ai touché plus que ce que j'ai dépensé en comptes ?
 */
import { mondayOf } from "./analytics"
import { prepare, type Source } from "./etsi"
import { edgeStats, passProbability } from "@/lib/terminal/quant-calc"
import { localParts, netOf, propProgress, riskAmount, rMultiple, type AccountLike, type TradeLike } from "@/lib/terminal/journal-calc"

export const CAUSES = { risque: "Risque trop gros", revanche: "Revanche après une perte", surtrading: "Trop de trades", plan: "Hors de mon plan", stop: "Stop absent ou déplacé", news: "Annonce économique", chance: "Plan suivi, mauvaise série" } as const
export type Cause = keyof typeof CAUSES
export type Mouvement = { id: string; date: string; type: "achat" | "payout"; montant: number; compte: string }
export type Perdu = { id: string; date: string; nom: string; cout: number; cause: Cause | null; lecon: string | null }
/** `salaire` : par mois, en dollars. `fonds` : capital propre visé. `risque` : % par trade du plan. `part` : % des gains versés par la prop firm. */
export type Objectif = { salaire: number | null; fonds: number | null; risque: number; part: number }
export type Parcours = { objectif: Objectif; mouvements: Mouvement[]; perdus: Perdu[] }
export const VIDE: Parcours = { objectif: { salaire: null, fonds: null, risque: 1, part: 80 }, mouvements: [], perdus: [] }
export type Regles = { pertes: number; maxJour: number }

export type Cpt = AccountLike & { id: string; label: string; program: string | null; archived: boolean }
export type Trd = TradeLike & { id: string; accountId: string }

const ms = (d: string | Date | null | undefined) => (d == null ? NaN : d instanceof Date ? d.getTime() : Date.parse(d))
const somme = (x: number[]) => x.reduce((a, b) => a + b, 0)
const taille = (a: AccountLike | undefined) => (a ? a.stages[a.stageIndex]?.size || a.size : 0)
const perso = (a: Cpt) => a.program === "PERSONAL"

/** Trades fermés, sans les copies du même trade sur un autre compte (même marché, même sens, moins de deux minutes d'écart). */
export function idees(T: Trd[]): Trd[] {
  const l = T.filter((t) => Number.isFinite(ms(t.closeTime))).sort((a, b) => ms(a.openTime) - ms(b.openTime)), o: Trd[] = []
  for (const t of l) { let copie = false; for (let k = o.length - 1; k >= 0 && ms(t.openTime) - ms(o[k].openTime) < 120_000; k--) if (o[k].accountId !== t.accountId && o[k].symbol === t.symbol && o[k].side === t.side) { copie = true; break } if (!copie) o.push(t) }
  return o
}

// ─── Discipline ──────────────────────────────────────────────────────────────
export const FAUTES = { risque: "Risque au-dessus de ton plan", pertes: "Trade pris après tes pertes d'affilée", trop: "Au-delà de ton maximum par jour", plan: "Hors plan, revanche ou stop déplacé" } as const
export type Faute = keyof typeof FAUTES
const GRAVES = new Set(["no_sl", "sl_moved", "oversize", "fomo", "revenge", "off_plan", "overtrading", "news"])
export type Semaine = { lundi: string; n: number; propres: number; r: number }
export type Discipline = { n: number; propres: number; note: number | null; semaines: Semaine[]; fautes: { cle: Faute; n: number; r: number }[]; sansStop: number }
/** Un trade est « propre » s'il respecte le risque, l'arrêt après pertes, le maximum du jour, et n'a pas d'erreur notée. Note sur les 20 derniers. */
export function discipline(T: Trd[], A: Cpt[], regles: Regles, risque: number, R: Map<string, number>): Discipline {
  const C = new Map(A.map((a) => [a.id, a])), l = idees(T), fautes = new Map<Faute, { n: number; r: number }>(), propre: boolean[] = [], sem = new Map<string, Semaine>()
  let jour = "", rang = 0, sansStop = 0
  l.forEach((t, i) => {
    const o = ms(t.openTime), d = localParts(t.openTime).date, f: Faute[] = []; if (d !== jour) { jour = d; rang = 0 } rang++
    const mise = riskAmount(t), cap = taille(C.get(t.accountId)); if (!t.stopLoss) sansStop++; else if (mise && cap && (mise / cap) * 100 > risque * 1.15) f.push("risque")
    // Pertes d'affilée déjà fermées aujourd'hui au moment d'entrer
    const avant = l.slice(Math.max(0, i - 60), i).filter((x) => ms(x.closeTime) <= o && localParts(x.closeTime!).date === d).sort((a, b) => ms(a.closeTime) - ms(b.closeTime)); let s = 0; for (const x of avant) { const r = R.get(x.id) ?? Math.sign(netOf(x)); if (r < -0.1) s++; else if (r > 0.1) s = 0 }
    if (s >= regles.pertes) f.push("pertes"); if (rang > regles.maxJour) f.push("trop"); if (t.planFollowed === false || t.mistakes?.some((m) => GRAVES.has(m))) f.push("plan")
    const r = R.get(t.id) ?? 0; for (const k of f) { const q = fautes.get(k) ?? { n: 0, r: 0 }; q.n++; q.r += r; fautes.set(k, q) }
    const w = mondayOf(d), q = sem.get(w) ?? { lundi: w, n: 0, propres: 0, r: 0 }; q.n++; q.r += r; if (!f.length) q.propres++; sem.set(w, q); propre.push(!f.length)
  })
  const v = propre.slice(-20)
  return { n: l.length, propres: propre.filter(Boolean).length, note: v.length >= 5 ? (v.filter(Boolean).length / v.length) * 100 : null, semaines: [...sem.values()].slice(-12), fautes: [...fautes].map(([cle, x]) => ({ cle, ...x })).sort((a, b) => a.r - b.r || b.n - a.n), sansStop }
}

// ─── Argent réel ─────────────────────────────────────────────────────────────
export function argent(P: Parcours, now: number) {
  const pay = P.mouvements.filter((m) => m.type === "payout"), depense = somme(P.mouvements.filter((m) => m.type === "achat").map((m) => m.montant)) + somme(P.perdus.map((p) => p.cout)), touche = somme(pay.map((m) => m.montant))
  const [a, m] = localParts(new Date(now)).date.split("-").map(Number), mois = [1, 2, 3].map((k) => { const d = new Date(Date.UTC(a, m - 1 - k, 1)).toISOString().slice(0, 7); return { mois: d, v: somme(pay.filter((x) => x.date.startsWith(d)).map((x) => x.montant)) } })
  return { depense, touche, net: touche - depense, payouts: pay.length, mois, moyenne: somme(mois.map((x) => x.v)) / 3 }
}

// ─── Route ───────────────────────────────────────────────────────────────────
export type Etape = { cle: string; nom: string; fait: boolean; pct: number; dit: string }
export type SuiviCompte = { id: string; nom: string; etape: string; pct: number; finance: boolean; perdu: boolean; solde: number; resteR: number | null; vies: number; chance: { risque: number; reussir: number; perdre: number; meilleur: number; reussirMeilleur: number; perdreMeilleur: number } | null }
const usd = (v: number) => `${Math.round(v).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} $`
export function suiviCompte(a: Cpt, T: Trd[], risque: number, rs: number[], parJour: number, now: number): SuiviCompte {
  const p = propProgress(a, T.filter((t) => t.accountId === a.id), now), evals = a.stages.filter((s) => s.target > 0).length || 1, finance = p.target == null, mise = (p.stage.size * risque) / 100
  const s = p.target != null && !p.passed && !p.breached && rs.length >= 20 ? passProbability({ balance: p.balance, size: p.stage.size, target: p.target, floor: p.floor, dailyLimitPct: a.dailyLossPct ?? null, maxTradesPerDay: a.maxTradesPerDay, tradesPerDay: parJour, rs }, 1500) : null, moi = s?.rows.reduce((x, y) => (Math.abs(y.riskPct! - risque) < Math.abs(x.riskPct! - risque) ? y : x)), b = s?.best
  return { id: a.id, nom: a.label, etape: p.stage.name, pct: finance ? 100 : ((Math.min(a.stageIndex, evals - 1) + (p.progressPct ?? 0) / 100) / evals) * 100, finance, perdu: p.breached, solde: p.balance, resteR: p.remaining != null && mise ? p.remaining / mise : null, vies: mise ? Math.max(0, Math.floor(p.marginToFloor / mise)) : 0, chance: moi && b ? { risque: moi.riskPct!, reussir: moi.pass, perdre: moi.bust, meilleur: b.riskPct!, reussirMeilleur: b.pass, perdreMeilleur: b.bust } : null }
}

export type Bilan = {
  etapes: Etape[]; actuelle: number; total: number; comptes: SuiviCompte[]; discipline: Discipline; argent: ReturnType<typeof argent>
  avantage: { n: number; moyenne: number; proba: number; bas: number; verdict: string } | null
  vivre: Vivre | null; feu: { ok: boolean; points: { ok: boolean; nom: string; dit: string }[] }; conseil: { titre: string; dit: string }; estimes: number
}
export type Vivre = { trades: number; mois: number; prudent: number; capital: number | null; capitalPrudent: number | null; moisPerdants: number }
/** Capital nécessaire pour toucher `salaire` par mois avec `pct` % de gain mensuel. */
export const capitalPour = (salaire: number, pct: number, part: number) => (pct > 0 ? salaire / ((pct / 100) * (part / 100)) : null)

export function bilanParcours(P: Parcours, A: Cpt[], T: Trd[], regles: Regles, now: number): Bilan {
  const O = P.objectif, l = idees(T), src: Source[] = l.map((t) => ({ id: t.id, symbol: t.symbol, side: t.side, openTime: t.openTime, closeTime: t.closeTime, net: netOf(t), r: rMultiple(t), compte: t.accountId })), L = prepare(src), R = new Map(L.l.filter((x) => x.v != null).map((x) => [x.s.id, x.v!]))
  const rs = l.map((t) => R.get(t.id)).filter((x): x is number => x != null).slice(-100), jours = new Set(l.map((t) => localParts(t.openTime).date)).size, parJour = jours ? Math.max(1, Math.round(l.length / jours)) : 2
  const D = discipline(T, A, regles, O.risque, R), M = argent(P, now), actifs = A.filter((a) => !a.archived), prop = actifs.filter((a) => !perso(a)), comptes = prop.map((a) => suiviCompte(a, T, O.risque, rs, parJour, now))
  const E = rs.length >= 20 ? edgeStats(rs) : null, propre = somme(actifs.filter(perso).map((a) => propProgress(a, T.filter((t) => t.accountId === a.id), now).balance))

  const etapes: Etape[] = comptes.length ? comptes.map((c) => ({ cle: c.id, nom: `Réussir ${c.nom}`, fait: c.finance && !c.perdu, pct: c.pct, dit: c.perdu ? "limite de perte atteinte" : c.finance ? "financé" : c.etape })) : [{ cle: "compte", nom: "Réussir un compte", fait: false, pct: 0, dit: "crée tes comptes dans « Comptes »" }]
  etapes.push({ cle: "payout", nom: "Premier payout", fait: M.payouts > 0, pct: M.payouts ? 100 : 0, dit: M.payouts ? usd(M.touche) : "pas encore" })
  etapes.push({ cle: "rembourse", nom: "Rembourser les comptes achetés", fait: M.touche > 0 && M.net >= 0, pct: M.depense ? Math.min(100, (M.touche / M.depense) * 100) : M.touche ? 100 : 0, dit: M.depense ? `${usd(M.touche)} sur ${usd(M.depense)}` : "note ce que tu as payé" })
  etapes.push({ cle: "fonds", nom: "Mon capital propre", fait: O.fonds != null && propre >= O.fonds, pct: O.fonds ? Math.min(100, (propre / O.fonds) * 100) : 0, dit: O.fonds ? `${usd(propre)} sur ${usd(O.fonds)}` : "fixe ton montant" })
  etapes.push({ cle: "vivre", nom: "En vivre, trois mois de suite", fait: O.salaire != null && M.mois.every((m) => m.v >= O.salaire!), pct: O.salaire ? Math.min(100, (M.moyenne / O.salaire) * 100) : 0, dit: O.salaire ? `${usd(M.moyenne)} par mois sur ${usd(O.salaire)}` : "fixe ton revenu visé" })
  const suivante = etapes.findIndex((e) => !e.fait), actuelle = suivante < 0 ? etapes.length - 1 : suivante

  // Vivre de ça : gain mensuel attendu d'après les vrais trades, et part de mois perdants par tirages
  const vivre: Vivre | null = (() => {
    if (!E || l.length < 20) return null; const deb = ms(l[Math.max(0, l.length - 100)].openTime), mois = Math.max(0.5, (ms(l[l.length - 1].openTime) - deb) / (30.4 * 864e5)), n = Math.max(1, Math.round(Math.min(100, l.length) / mois)); let graine = 5; const u = () => (graine = (graine * 16807) % 2147483647) / 2147483647
    let neg = 0; for (let k = 0; k < 2000; k++) { let s = 0; for (let i = 0; i < n; i++) s += rs[Math.floor(u() * rs.length)]; if (s < 0) neg++ }
    const m = E.mean * n * O.risque, q = E.lo * n * O.risque; return { trades: n, mois: m, prudent: q, capital: O.salaire ? capitalPour(O.salaire, m, O.part) : null, capitalPrudent: O.salaire ? capitalPour(O.salaire, q, O.part) : null, moisPerdants: neg / 2000 }
  })()

  const dernier = [...P.perdus].map((p) => p.date).sort().pop(), depuis = dernier ? Math.floor((now - Date.parse(`${dernier}T12:00:00Z`)) / 864e5) : null, ecrits = P.perdus.filter((p) => p.cause && p.lecon?.trim()).length
  const points = [
    { ok: (D.note ?? 0) >= 90, nom: "Plan suivi", dit: D.note == null ? "il faut au moins 5 trades" : `${Math.round(D.note)} % des 20 derniers trades, il faut 90 %` },
    { ok: !!E && rs.length >= 50 && E.pPositive >= 0.8 && E.mean > 0, nom: "Trades gagnants, au-delà de la chance", dit: !E || rs.length < 50 ? `${rs.length} trades sur 50` : `${Math.round(E.pPositive * 100)} % de chances que ta moyenne soit positive, il faut 80 %` },
    { ok: ecrits === P.perdus.length, nom: "Leçon écrite pour chaque compte perdu", dit: P.perdus.length ? `${ecrits} sur ${P.perdus.length}` : "aucun compte perdu noté" },
    { ok: depuis == null || depuis >= 14, nom: "Deux semaines depuis la dernière perte de compte", dit: depuis == null ? "aucune" : `${Math.max(0, depuis)} jour${depuis > 1 ? "s" : ""}` },
  ]
  const pire = D.fautes[0], conseil = (() => {
    if (!comptes.length) return { titre: "Crée tes comptes", dit: "Ajoute ton Bootcamp et ton 50K dans « Comptes », puis importe leurs trades. Le reste se remplit seul." }
    const k = comptes.find((c) => c.perdu); if (k) return { titre: `${k.nom} a touché sa limite de perte`, dit: "Archive-le dans « Comptes », puis note-le plus bas avec ce qui l'a fait perdre." }
    if (P.perdus.length && ecrits < P.perdus.length) return { titre: "Écris pourquoi tu as perdu tes comptes", dit: "Une phrase par compte suffit. Sans ça, le même problème revient sur les suivants." }
    if (D.note != null && D.note < 90 && pire) return { titre: `Une seule chose à corriger : ${FAUTES[pire.cle].toLowerCase()}`, dit: `${pire.n} trade${pire.n > 1 ? "s" : ""} concerné${pire.n > 1 ? "s" : ""}, ${pire.r < 0 ? `${Math.abs(pire.r).toFixed(1).replace(".", ",")} R perdus` : "même s'ils ont gagné"}. Le reste peut attendre.` }
    if (!E || rs.length < 50) return { titre: `Continue ton plan : encore ${Math.max(1, 50 - rs.length)} trades avant de juger`, dit: "Avant 50 trades, un bon ou un mauvais résultat ne veut presque rien dire." }
    if (E.mean <= 0) return { titre: "Baisse ton risque, pas ton exigence", dit: `Tu suis ton plan, mais il perd ${Math.abs(E.mean).toFixed(2).replace(".", ",")} R par trade. Cherche ce qui coûte dans « Et si ? » avant de continuer au même risque.` }
    const c = comptes.find((x) => !x.finance); return c ? { titre: `Garde ce rythme sur ${c.nom}`, dit: c.resteR != null ? `Il te reste ${c.resteR.toFixed(1).replace(".", ",")} R à faire. Rien à changer.` : "Rien à changer." } : { titre: "Protège ton compte financé", dit: "Le but n'est plus de monter vite, c'est de durer jusqu'au prochain payout." }
  })()
  return { etapes, actuelle, total: etapes.filter((e) => e.fait).length, comptes, discipline: D, argent: M, avantage: E ? { n: rs.length, moyenne: E.mean, proba: E.pPositive, bas: E.lo, verdict: E.verdict } : null, vivre, feu: { ok: points.every((p) => p.ok), points }, conseil, estimes: L.estimes }
}
