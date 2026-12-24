/**
 * Calculs des écrans experts du terminal (purs, testés) : juste valeur par les moteurs (JV), chocs de scénario (SCEN),
 * zones de niveaux (NIV) et synthèse du dossier (DOSS). Ils mesurent et décrivent ; ils ne donnent ni entrée, ni stop, ni objectif.
 */
import { findFvgs, swings } from "./ict"
import { anchoredVwap, atr, pivots, sma, volumeProfile, type Bar } from "./indicators"

type Pt = { date: string; value: number }
const moy = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1)
const ec = (x: number[]) => { const m = moy(x); return Math.sqrt(moy(x.map((v) => (v - m) ** 2))) }

/** Résout A·x = b (petites matrices, pivot de Gauss). */
export function resous(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((l, i) => [...l, b[i]])
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i] || 1e-12; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / d; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j] } }
  return M.map((l, i) => l[n] / (l[i] || 1e-12))
}
/** Régression multiple sur variables centrées réduites, légèrement rétrécie pour que des moteurs voisins ne s'annulent pas. */
export function regresse(X: number[][], y: number[], ridge = 0.02) {
  const k = X.length, n = y.length, mx = X.map(moy), sx = X.map((x) => ec(x) || 1), my = moy(y), Z = X.map((x, j) => x.map((v) => (v - mx[j]) / sx[j]))
  const A = Z.map((a, i) => Z.map((b, j) => a.reduce((s, v, t) => s + v * b[t], 0) / n + (i === j ? ridge : 0))), c = Z.map((a) => a.reduce((s, v, t) => s + v * (y[t] - my), 0) / n), g = resous(A, c)
  const beta = g.map((v, j) => v / sx[j]), pred = (x: number[]) => my + beta.reduce((s, b, j) => s + b * (x[j] - mx[j]), 0), res = y.map((v, t) => v - pred(X.map((x) => x[t]))), vy = moy(y.map((v) => (v - my) ** 2)), ve = moy(res.map((v) => v * v))
  return { beta, poids: g, pred, sd: Math.sqrt(ve * (n / Math.max(1, n - k - 1))), r2: vy > 0 ? Math.max(0, 1 - ve / vy) : 0 }
}

// ─── JV : juste valeur ───────────────────────────────────────────────────────
export type Moteur = { nom: string; unite: string; s: Pt[]; /** en variation relative (prix) plutôt qu'en points (taux, écart) */ log?: boolean; /** publié le lendemain */ retard?: boolean }
export type JusteValeur = {
  dates: string[]; prix: number[]; juste: (number | null)[]; z: (number | null)[]
  maintenant: { prix: number; juste: number; ecartPct: number; z: number; bas: number; haut: number; r2: number }
  moteurs: { nom: string; valeur: number; unite: string; delta3m: number; effetPct: number; poids: number; stable: number }[]
  epreuve: { n: number; retour: number | null; gain: number | null; hasard: number | null }
  fiabilite: "bonne" | "moyenne" | "faible"; /** part du temps où les liens gardent leur sens */ lien: number
}
/** Aligne des séries sur les séances du prix : dernière valeur connue de chaque moteur ce jour-là (la veille si publié en retard). */
export function alignePrix(y: Pt[], M: Moteur[]) {
  const i = M.map(() => -1), dates: string[] = [], Y: number[] = [], X: number[][] = M.map(() => [])
  for (const p of y) {
    M.forEach((m, j) => { while (i[j] + 1 < m.s.length && (m.retard ? m.s[i[j] + 1].date < p.date : m.s[i[j] + 1].date <= p.date)) i[j]++ })
    if (i.some((k) => k < 0) || !(p.value > 0)) continue
    dates.push(p.date); Y.push(Math.log(p.value)); M.forEach((m, j) => X[j].push(m.log ? Math.log(m.s[i[j]].value) : m.s[i[j]].value))
  }
  return { dates, Y, X }
}
/**
 * Prix expliqué par ses moteurs, régression en niveaux sur `fen` séances recalculée chaque jour avec le passé seulement.
 * L'épreuve mesure ce qui a suivi les grands écarts : si le prix n'est pas revenu plus souvent qu'une fois sur deux, l'écran le dit.
 */
export function justeValeur(y: Pt[], M: Moteur[], fen = 252, horizon = 20): JusteValeur | null {
  const { dates, Y, X } = alignePrix(y, M), T = Y.length; if (!M.length || T < fen + 60) return null
  const debut = Math.max(fen, T - 756), juste: (number | null)[] = [], z: (number | null)[] = [], signes: number[][] = M.map(() => []); let F = regresse(X.map((x) => x.slice(T - fen)), Y.slice(T - fen))
  for (let t = debut; t < T; t++) { const f = regresse(X.map((x) => x.slice(t - fen, t)), Y.slice(t - fen, t)), a = f.pred(X.map((x) => x[t])); juste.push(Math.exp(a)); z.push((Y[t] - a) / (f.sd || 1e-9)); f.poids.forEach((g, j) => signes[j].push(Math.sign(g))); if (t === T - 1) F = f }
  const Yv = Y.slice(debut), i = T - 1, zf = z[z.length - 1]!, jf = Math.log(juste[juste.length - 1]!), av = Math.max(0, i - 63)
  // Épisodes d'écart fort, espacés d'au moins l'horizon pour ne pas compter deux fois le même
  let n = 0, ok = 0, som = 0; const sens: number[] = []
  for (let t = 0, der = -99; t + horizon < Yv.length; t++) if (Math.abs(z[t]!) >= 1.5 && t - der >= horizon) { der = t; const s = -Math.sign(z[t]!), g = s * (Yv[t + horizon] - Yv[t]); n++; som += g; if (g > 0) ok++; sens.push(s) }
  // Repère : le même sens pris n'importe quel jour (un marché qui monte fait gagner tous les achats)
  let bh = 0, bn = 0; if (n) for (let t = 0; t + horizon < Yv.length; t++) { const up = Yv[t + horizon] > Yv[t]; bh += (up ? sens.filter((s) => s > 0).length : sens.filter((s) => s < 0).length) / n; bn++ }
  const retour = n ? ok / n : null, stable = signes.map((s) => { const m = s.filter((v) => v === s[s.length - 1]).length; return m / s.length })
  // Deux séries sans rapport peuvent se ressembler un an durant ; ce qui les trahit, c'est un lien qui change de sens. Sur 80 séries
  // tirées au hasard, exiger un lien stable 80 % du temps fait passer les faux « bonne » de 10 % à presque rien.
  const pw = F.poids.map(Math.abs), lien = stable.reduce((q, v, j) => q + v * pw[j], 0) / (pw.reduce((q, v) => q + v, 0) || 1)
  const fiabilite = F.r2 >= 0.6 && lien >= 0.8 && n >= 4 && retour! >= 0.55 && retour! > bh / bn ? "bonne" : F.r2 < 0.4 || lien < 0.65 || (n >= 4 && retour! < 0.45) ? "faible" : "moyenne"
  return {
    dates: dates.slice(debut), prix: Yv.map(Math.exp), juste, z,
    maintenant: { prix: Math.exp(Y[i]), juste: Math.exp(jf), ecartPct: (Math.exp(Y[i] - jf) - 1) * 100, z: zf, bas: Math.exp(jf - F.sd), haut: Math.exp(jf + F.sd), r2: F.r2 },
    moteurs: M.map((m, j) => { const d = X[j][i] - X[j][av]; return { nom: m.nom, unite: m.unite, valeur: m.log ? Math.exp(X[j][i]) : X[j][i], delta3m: m.log ? (Math.exp(d) - 1) * 100 : d, effetPct: (Math.exp(F.beta[j] * d) - 1) * 100, poids: F.poids[j] / (ec(Y.slice(T - fen)) || 1), stable: stable[j] } }).sort((a, b) => Math.abs(b.effetPct) - Math.abs(a.effetPct)),
    epreuve: { n, retour, gain: n ? (som / n) * 100 : null, hasard: n ? bh / bn : null }, fiabilite, lien,
  }
}

// ─── SCEN : chocs ────────────────────────────────────────────────────────────
export type Semaines = { dates: string[]; facteurs: { id: string; nom: string; unite: string; v: number[] }[]; actifs: { sym: string; nom: string; v: number[] }[] }
/** Clôtures de fin de semaine (dernière séance de chaque semaine) → variations. `diff` : en points (taux, VIX), sinon en %. */
export function semaines(s: Pt[], diff = false): Map<string, number> {
  const m = new Map<string, number>(); for (const p of s) { const d = new Date(`${p.date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); m.set(d.toISOString().slice(0, 10), p.value) }
  const k = [...m.keys()].sort(), out = new Map<string, number>(); for (let i = 1; i < k.length; i++) out.set(k[i], diff ? m.get(k[i])! - m.get(k[i - 1])! : (m.get(k[i])! / m.get(k[i - 1])! - 1) * 100); return out
}
export type EffetChoc = { sym: string; nom: string; effet: number; bas: number; haut: number; r2: number; sens: boolean }
/** Effet attendu d'un choc sur chaque actif : régression sur les seuls facteurs choqués, les autres bougent comme ils l'ont fait d'habitude avec eux. */
export function choc(S: Semaines, ch: Record<string, number>): EffetChoc[] {
  const F = S.facteurs.filter((f) => ch[f.id]); if (!F.length) return []
  return S.actifs.map((a) => { const f = regresse(F.map((x) => x.v), a.v, 0.01), v = F.map((x) => ch[x.id]), e = f.pred(v), n = a.v.length, lev = F.reduce((s, x, j) => s + (v[j] / (ec(x.v) || 1)) ** 2, 1) / n, se = f.sd * Math.sqrt(1 + lev); return { sym: a.sym, nom: a.nom, effet: e, bas: e - se, haut: e + se, r2: f.r2, sens: Math.abs(e) > f.sd * Math.sqrt(lev) * 1.64 } }).sort((x, y) => y.effet - x.effet)
}
/** Semaines passées qui ressemblaient le plus au choc (même sens sur chaque facteur, distance réduite). */
export function precedents(S: Semaines, ch: Record<string, number>, n = 6): { date: string; i: number }[] {
  const F = S.facteurs.filter((f) => ch[f.id]); if (!F.length) return []
  const sd = F.map((f) => ec(f.v) || 1)
  return S.dates.map((date, i) => ({ date, i, d: F.every((f) => f.v[i] * ch[f.id] > 0) ? F.reduce((s, f, j) => s + ((f.v[i] - ch[f.id]) / sd[j]) ** 2, 0) : Infinity })).filter((x) => x.d < Infinity).sort((a, b) => a.d - b.d).slice(0, n)
}

// ─── NIV : zones ─────────────────────────────────────────────────────────────
export type Repere = { nom: string; prix: number; famille: "structure" | "moyennes" | "volume" | "pivots" | "fibonacci" | "déséquilibre" | "rond"; poids: number }
export type Zone = { bas: number; haut: number; centre: number; force: number; familles: number; reperes: Repere[] }
const jour = (b: Bar) => new Date(b.t * 1000 + 6 * 3_600_000)
const semaineDe = (b: Bar) => { const d = jour(b); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10) }
/** Pas des nombres ronds : environ 1 % du prix, arrondi à 1, 2,5 ou 5. */
export function pasRond(p: number) { const x = p / 100, e = 10 ** Math.floor(Math.log10(x)), m = x / e; return e * (m >= 5 ? 5 : m >= 2.5 ? 2.5 : 1) }

/** Tous les repères techniques calculables sur des bougies journalières, la dernière bougie étant la plus récente. */
export function reperes(b: Bar[]): Repere[] {
  const out: Repere[] = [], n = b.length; if (n < 60) return out
  const add = (nom: string, prix: number | null | undefined, famille: Repere["famille"], poids: number) => { if (prix != null && Number.isFinite(prix) && prix > 0) out.push({ nom, prix, famille, poids }) }
  const c = b.map((x) => x.c), last = c[n - 1], hier = b[n - 2], G = (f: (x: Bar) => string) => { const m = new Map<string, Bar[]>(); for (const x of b.slice(-320)) { const k = f(x); (m.get(k) ?? m.set(k, []).get(k)!).push(x) } return [...m.values()] }, hl = (l: Bar[]) => ({ h: Math.max(...l.map((x) => x.h)), l: Math.min(...l.map((x) => x.l)), c: l[l.length - 1].c, o: l[0].o })
  const S = G(semaineDe).map(hl), M = G((x) => jour(x).toISOString().slice(0, 7)).map(hl), an = b.filter((x) => jour(x).getUTCFullYear() === jour(b[n - 1]).getUTCFullYear())
  add("Plus haut de la veille", hier.h, "structure", 1); add("Plus bas de la veille", hier.l, "structure", 1)
  if (S.length > 1) { const s = S[S.length - 2]; add("Plus haut de la semaine passée", s.h, "structure", 1.5); add("Plus bas de la semaine passée", s.l, "structure", 1.5); add("Ouverture de la semaine", S[S.length - 1].o, "structure", 0.7); const p = pivots(s).classic; add("Pivot hebdo", p.P, "pivots", 0.8); add("Pivot hebdo R1", p.R1, "pivots", 0.6); add("Pivot hebdo S1", p.S1, "pivots", 0.6) }
  if (M.length > 1) { const m = M[M.length - 2]; add("Plus haut du mois passé", m.h, "structure", 2); add("Plus bas du mois passé", m.l, "structure", 2); add("Ouverture du mois", M[M.length - 1].o, "structure", 0.8) }
  add("Plus haut sur un an", Math.max(...b.slice(-252).map((x) => x.h)), "structure", 2); add("Plus bas sur un an", Math.min(...b.slice(-252).map((x) => x.l)), "structure", 2); if (an.length) add("Ouverture de l'année", an[0].o, "structure", 1)
  const pj = pivots(hier).classic; add("Pivot du jour", pj.P, "pivots", 0.5); add("Pivot R1", pj.R1, "pivots", 0.4); add("Pivot S1", pj.S1, "pivots", 0.4)
  for (const [k, w] of [[20, 0.6], [50, 1], [100, 0.8], [200, 1.6]] as const) if (n >= k) add(`Moyenne ${k} jours`, sma(c, k)[n - 1], "moyennes", w)
  const pr = volumeProfile(b.slice(-120), 60); add("Prix le plus échangé (6 mois)", pr.poc, "volume", 1.5); add("Haut de la zone de valeur", pr.vah, "volume", 1); add("Bas de la zone de valeur", pr.val, "volume", 1)
  const w = b.slice(-252); let iH = 0, iL = 0; w.forEach((x, i) => { if (x.h >= w[iH].h) iH = i; if (x.l <= w[iL].l) iL = i })
  if (w.length - iH > 5) add("VWAP depuis le plus haut", anchoredVwap(w, iH)[w.length - 1], "volume", 1); if (w.length - iL > 5) add("VWAP depuis le plus bas", anchoredVwap(w, iL)[w.length - 1], "volume", 1)
  const h = b.slice(-120); let a = 0, z = 0; h.forEach((x, i) => { if (x.h >= h[a].h) a = i; if (x.l <= h[z].l) z = i }); const H = h[a].h, B = h[z].l, up = z < a
  if (H > B) for (const [q, w2] of [[0.382, 0.7], [0.5, 1], [0.618, 1.2], [0.786, 0.6]] as const) add(`Fibonacci ${String(q * 100).replace(".", ",")} %`, up ? H - (H - B) * q : B + (H - B) * q, "fibonacci", w2)
  for (const s of swings(b.slice(-160), 5).slice(-10)) add(s.kind === "high" ? "Sommet" : "Creux", s.price, "structure", 1)
  for (const g of findFvgs(b.slice(-90), 4)) if (!g.filled) add(`Déséquilibre ${g.side}`, (g.top + g.bottom) / 2, "déséquilibre", 0.9)
  const p = pasRond(last); for (let k = Math.floor(last / p) - 4; k <= Math.floor(last / p) + 5; k++) add("Nombre rond", +(k * p).toPrecision(8), "rond", k % 10 === 0 ? 1.2 : 0.5)
  return out
}
/** Regroupe les repères proches (moins de `tol` ATR) ; la force vient surtout du nombre de familles différentes. */
export function zones(R: Repere[], atrV: number, tol = 0.22): Zone[] {
  const s = [...R].sort((a, b) => a.prix - b.prix), out: Repere[][] = []
  for (const r of s) { const z = out[out.length - 1]; if (z && r.prix - z[0].prix <= tol * 2 * atrV && r.prix - z[z.length - 1].prix <= tol * atrV) z.push(r); else out.push([r]) }
  return out.map((l) => {
    const fam = new Map<string, number>(); for (const r of l) fam.set(r.famille, Math.max(fam.get(r.famille) ?? 0, r.poids)); const reste = l.reduce((a, r) => a + r.poids, 0) - [...fam.values()].reduce((a, v) => a + v, 0), brut = [...fam.values()].reduce((a, v) => a + v, 0) + 0.35 * reste, w = l.reduce((a, r) => a + r.poids, 0)
    return { bas: l[0].prix, haut: l[l.length - 1].prix, centre: l.reduce((a, r) => a + r.prix * r.poids, 0) / w, force: Math.max(1, Math.min(5, Math.round(brut))), familles: fam.size, reperes: [...l].sort((a, r) => r.poids - a.poids) }
  })
}
/** Part des jours où le prix a parcouru au moins cette distance (en ATR) vers le haut ou le bas dans les `k` séances suivantes. */
export function chanceTouche(b: Bar[], distAtr: number, sens: 1 | -1, k: number): number | null {
  const A = atr(b, 14); let n = 0, ok = 0
  for (let i = Math.max(20, b.length - 500); i + k < b.length; i++) { const a = A[i]; if (!a) continue; let m = 0; for (let j = 1; j <= k; j++) m = Math.max(m, sens === 1 ? b[i + j].h - b[i].c : b[i].c - b[i + j].l); n++; if (m >= distAtr * a) ok++ }
  return n > 60 ? ok / n : null
}
/**
 * Les zones fortes tiennent-elles vraiment ? Sur l'historique, on rejoue la carte avec le passé seulement, puis on compte les
 * contacts où le prix est reparti d'un ATR avant de traverser d'un demi ATR. Témoin : des niveaux quelconques, à côté.
 */
export function epreuveZones(b: Bar[], min = 3, pas = 4) {
  const A = atr(b, 14), n = b.length, r = { z: [0, 0], t: [0, 0] }
  const suit = (i: number, niv: number, haut: boolean, a: number) => { for (let j = i + 1; j < Math.min(n, i + 11); j++) if (haut ? b[j].h >= niv : b[j].l <= niv) { for (let k = j; k < Math.min(n, j + 8); k++) { const contre = haut ? b[k].h - niv : niv - b[k].l, pour = haut ? niv - b[k].l : b[k].h - niv; if (contre >= 0.5 * a) return 0; if (k > j && pour >= a) return 1 } return null } return null }
  for (let i = Math.max(260, n - 500); i < n - 12; i += pas) {
    const a = A[i]; if (!a) continue; const p = b[i].c, Z = zones(reperes(b.slice(Math.max(0, i - 320), i + 1)), a)
    for (const haut of [true, false]) {
      const f = Z.filter((z) => z.force >= min && (haut ? z.bas > p + 0.15 * a : z.haut < p - 0.15 * a) && Math.abs(z.centre - p) < 2 * a).sort((x, y) => Math.abs(x.centre - p) - Math.abs(y.centre - p))[0]
      if (f) { const v = suit(i, haut ? f.bas : f.haut, haut, a); if (v != null) { r.z[0]++; r.z[1] += v } }
      for (const d of [0.6, 1.1]) { const niv = haut ? p + d * a : p - d * a; if (Z.some((z) => z.force >= min && niv > z.bas - 0.2 * a && niv < z.haut + 0.2 * a)) continue; const v = suit(i, niv, haut, a); if (v != null) { r.t[0]++; r.t[1] += v } }
    }
  }
  return { n: r.z[0], tient: r.z[0] ? r.z[1] / r.z[0] : null, nTemoin: r.t[0], temoin: r.t[0] ? r.t[1] / r.t[0] : null }
}

// ─── DOSS : synthèse ─────────────────────────────────────────────────────────
export type Pilier = { id: string; nom: string; note: number | null; lecture: string; ecran: string }
export type Dossier = { accord: { pour: number; contre: number; neutres: number }; sens: 1 | -1 | 0; titre: string; piliers: Pilier[]; bascules: { nom: string; de: number; a: number }[]; tensions: string[] }
const s1 = (v: number, d = 1) => `${v > 0 ? "+" : ""}${v.toFixed(d).replace(".", ",")}`
export function synthese(e: {
  biais?: { score: number; label: string; groups: { group: string; score: number | null; n: number }[]; factors: { group: string; label: string; vote: number }[]; conflict: boolean } | null
  jv?: { maintenant: { ecartPct: number; z: number }; fiabilite: string } | null
  mtf?: { agreement: { up: number; down: number; of: number } | null } | null
  saison?: { label: string; avg: number | null; up: number | null } | null
}): Dossier {
  const G = (g: string) => e.biais?.groups.find((x) => x.group === g)?.score ?? null, dire = (v: number) => (v >= 0.2 ? "favorable" : v <= -0.2 ? "défavorable" : "sans direction nette"), P: Pilier[] = []
  const macro = G("macro"), pos = G("positionnement"), tech = G("technique"), A = e.mtf?.agreement
  P.push({ id: "macro", nom: "Fondamental", note: macro, ecran: "THES", lecture: macro == null ? "pas de donnée" : `${dire(macro)} (${s1(macro, 2)} sur 1)` })
  P.push({ id: "valeur", nom: "Juste valeur", ecran: "JV", note: e.jv ? (e.jv.fiabilite === "faible" ? 0 : Math.max(-1, Math.min(1, -e.jv.maintenant.z / 2.5))) : null, lecture: !e.jv ? "pas calculable" : `${s1(e.jv.maintenant.ecartPct)} % face à ses moteurs${e.jv.fiabilite === "faible" ? ", modèle peu fiable : pas compté" : ""}` })
  P.push({ id: "technique", nom: "Tendance", note: tech, ecran: "TA", lecture: tech == null ? "pas de donnée" : `${dire(tech)} (${s1(tech, 2)} sur 1)` })
  P.push({ id: "unites", nom: "Unités de temps", ecran: "MTF", note: A ? (A.up - A.down) / A.of : null, lecture: A ? `${A.up} haussières, ${A.down} baissières sur ${A.of}` : "pas de donnée" })
  P.push({ id: "positions", nom: "Positionnement", note: pos, ecran: "COT", lecture: pos == null ? "pas de donnée pour cet actif" : dire(pos) })
  P.push({ id: "saison", nom: "Saisonnalité", ecran: "SEAS", note: e.saison?.avg != null && e.saison.up != null ? Math.max(-0.6, Math.min(0.6, (e.saison.up - 50) / 50)) : null, lecture: e.saison?.avg != null ? `${e.saison.label} : ${s1(e.saison.avg)} % en moyenne, en hausse ${Math.round(e.saison.up ?? 0)} % des années` : "pas de donnée" })
  const v = P.filter((x) => x.note != null), pour = v.filter((x) => x.note! >= 0.2).length, contre = v.filter((x) => x.note! <= -0.2).length, sc = e.biais?.score ?? 0, sens = sc >= 0.2 ? 1 : sc <= -0.2 ? -1 : 0
  const F = e.biais?.factors ?? [], W: Record<string, number> = { macro: 0.45, positionnement: 0.15, technique: 0.4 }, tot = (e.biais?.groups ?? []).filter((g) => g.score != null).reduce((s, g) => s + W[g.group], 0) || 1
  const bascules = F.map((f) => { const n = e.biais!.groups.find((g) => g.group === f.group)?.n || 1; return { nom: f.label, de: sc, a: sc - (2 * f.vote * W[f.group]) / n / tot } }).sort((a, b) => Math.abs(b.a - b.de) - Math.abs(a.a - a.de)).slice(0, 3)
  const tensions: string[] = []
  if (e.biais?.conflict) tensions.push("Le fondamental et la tendance disent le contraire l'un de l'autre.")
  if (e.jv && e.jv.fiabilite !== "faible" && sens && Math.sign(e.jv.maintenant.z) === sens && Math.abs(e.jv.maintenant.z) >= 1.5) tensions.push(`Le prix a déjà ${sens > 0 ? "dépassé" : "enfoncé"} ce que ses moteurs justifient (${s1(e.jv.maintenant.ecartPct)} %).`)
  if (pos != null && sens && Math.sign(pos) === -sens && Math.abs(pos) >= 0.4) tensions.push("Les spéculateurs sont déjà très chargés dans le sens du biais.")
  if (A && sens && (sens > 0 ? A.down : A.up) > (sens > 0 ? A.up : A.down)) tensions.push("La majorité des unités de temps va contre le biais.")
  const titre = !e.biais ? "Biais en attente de données" : sens === 0 ? "Pas de direction claire" : `Biais ${sens > 0 ? "haussier" : "baissier"}, ${Math.max(pour, contre) >= 4 && (sens > 0 ? pour > contre : contre > pour) ? "largement partagé" : (sens > 0 ? pour > contre : contre > pour) ? "partagé en partie" : "isolé"}`
  return { accord: { pour, contre, neutres: v.length - pour - contre }, sens, titre, piliers: P, bascules, tensions }
}
