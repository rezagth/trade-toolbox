/**
 * La vie du fonds : horaires, déplacements, activités, humeurs, relations et scènes entre les personnes.
 * Personne n'est piloté à la main : chacun suit sa journée, et un « directeur » lance des scènes selon la situation réelle.
 */
import * as T from "three"
import { Person } from "./gens.js"
import { etageY, SOL, Z0, Z1 } from "./monde.js"
import { EQUIPE, PASSANTS, VIE, SCENES, APPELS, CRIS, PENSEES } from "./dialogues.js"
import { D, signe, maj } from "./donnees.js"

const V = T.Vector3, hasard = Math.random, pick = (l) => l[Math.floor(hasard() * l.length)], borne = T.MathUtils.clamp
const graine = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296 } }
const FERIES = new Set(["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"])
const CLE = "ville-vie-v1"

// ─── Chemins (A* sur grille, puis lissage) ──────────────────────────────────
function chemin(z, x0, z0, x1, z1) {
  const { w, h, c, b } = z, ci = (x) => borne(Math.floor((x - z.x0) / c), 0, w - 1), cj = (y) => borne(Math.floor((y - z.z0) / c), 0, h - 1), px = (i) => z.x0 + (i + 0.5) * c, pz = (j) => z.z0 + (j + 0.5) * c
  const libre = (i, j) => { if (b[j * w + i]) return j * w + i; for (let r = 1; r < 14; r++) { let m = -1, d = 1e9; for (let a = -r; a <= r; a++) for (const [u, v] of [[i + a, j - r], [i + a, j + r], [i - r, j + a], [i + r, j + a]]) if (u >= 0 && v >= 0 && u < w && v < h && b[v * w + u]) { const e = (u - i) ** 2 + (v - j) ** 2; if (e < d) { d = e; m = v * w + u } } if (m >= 0) return m } return -1 }
  const S = libre(ci(x0), cj(z0)), G = libre(ci(x1), cj(z1)); if (S < 0 || G < 0) return [[x1, z1]]
  const g = new Float32Array(w * h).fill(1e9), de = new Int32Array(w * h).fill(-1), F = [], push = (n, f) => { F.push([f, n]); let i = F.length - 1; while (i) { const p = (i - 1) >> 1; if (F[p][0] <= F[i][0]) break; [F[p], F[i]] = [F[i], F[p]]; i = p } }, pop = () => { const t = F[0], l = F.pop(); if (F.length) { F[0] = l; let i = 0; for (;;) { let k = 2 * i + 1; if (k >= F.length) break; if (k + 1 < F.length && F[k + 1][0] < F[k][0]) k++; if (F[i][0] <= F[k][0]) break; [F[k], F[i]] = [F[i], F[k]]; i = k } } return t[1] }
  const gi = G % w, gj = (G / w) | 0, H = (n) => Math.hypot((n % w) - gi, ((n / w) | 0) - gj); g[S] = 0; push(S, H(S)); let ok = S === G
  while (F.length) { const n = pop(); if (n === G) { ok = true; break } const i = n % w, j = (n / w) | 0; for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { if (!a && !e) continue; const u = i + a, v = j + e; if (u < 0 || v < 0 || u >= w || v >= h) continue; const m = v * w + u; if (!b[m] || (a && e && (!b[j * w + u] || !b[v * w + i]))) continue; const k = g[n] + (a && e ? 1.414 : 1); if (k < g[m]) { g[m] = k; de[m] = n; push(m, k + H(m)) } } }
  if (!ok) return [[x1, z1]]
  const L = []; for (let n = G; n >= 0; n = de[n]) L.push([px(n % w), pz((n / w) | 0)]); L.reverse()
  const vue = (A, B) => { const d = Math.hypot(B[0] - A[0], B[1] - A[1]), k = Math.ceil(d / (c * 0.5)); for (let i = 1; i < k; i++) { const x = A[0] + ((B[0] - A[0]) * i) / k, y = A[1] + ((B[1] - A[1]) * i) / k; if (!b[cj(y) * w + ci(x)]) return false } return true }
  const R = [L[0]]; let a = 0; while (a < L.length - 1) { let k = Math.min(L.length - 1, a + 40); while (k > a + 1 && !vue(L[a], L[k])) k--; R.push(L[k]); a = k } return R.slice(1)
}

/** Tire une réplique en évitant les dernières déjà dites. */
const recents = []
const neuf = (l) => { const c = l.filter((x) => !recents.includes(x)), x = pick(c.length ? c : l); recents.push(x); if (recents.length > 14) recents.shift(); return x }

export class Vie {
  constructor(scene, monde, ui, o = {}) {
    this.s = new T.Group(); this.s.name = "gens"; scene.add(this.s); this.o = o; this.site = o.site ?? null; this.points = monde.lieux; this.m = monde; this.ui = ui; this.gens = []; this.scenes = []; this.fil = []; this.seq = 0; this.c = { resultat: 0, stress: 0.1, choc: 0, geo: 0, robot: 0, raisons: [], titre: "Calme" }; this.h = 12; this.jour = ""; this.ouvre = true; this.tDir = 2; this.focus = null; this.silence = 0
    const L = monde.lieux; this.sieges = (k) => (k === "dir" ? L.dir : k === "accueil" ? L.accueil : typeof k === "number" ? L.postes[k] ?? null : k?.[0] === "l" ? L.lab[+k.slice(1)] : k?.[0] === "r" ? L.risque[+k.slice(1)] : null); this.pris = new Map()
    let mem = {}; try { mem = JSON.parse(localStorage.getItem(CLE) ?? "{}") } catch { /* stockage indisponible */ } this.rel = mem.rel ?? {}
    for (const e of o.equipe ?? EQUIPE) this.ajoute(e, false)
    if (!this.site) for (const [i, [id, t]] of PASSANTS.entries()) this.ajoute({ id, nom: "Passant", role: "Dans la rue", eq: "rue", teinte: t, taille: 0.95 + ((i * 7) % 10) / 80, car: { nerf: 0.3, doux: 0.5 }, h: [0, 24] }, true)
    this.par = Object.fromEntries(this.gens.filter((p) => !p.passant).map((p) => [p.nom, p])); this.toi = this.par.Toi ?? null
    const def = (a, b, v) => { if (this.rel[this.k(a, b)] == null) this.rel[this.k(a, b)] = v }; def("Karim", "Marcus", -0.45); def("David", "Tom", 0.7); def("Nadia", "Julie", 0.75); def("Hugo", "Inès", 0.5); def("Wei", "Noah", 0.4); def("Samuel", "Léa", 0.4); def("Toi", "Claire", 0.35); def("Bill", "Monika", 0.6); def("Luca", "Ivan", -0.15)
  }
  k(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}` }
  lien(a, b) { return this.rel[this.k(a.nom ?? a, b.nom ?? b)] ?? 0.05 }
  bouge(a, b, d) { if (a.passant || b.passant) return; const k = this.k(a.nom, b.nom); this.rel[k] = borne((this.rel[k] ?? 0.05) + d, -1, 1); try { localStorage.setItem(CLE, JSON.stringify({ rel: this.rel })) } catch { /* ignoré */ } }
  ajoute(e, passant) {
    const b = new Person(e.id, { tint: e.teinte, scale: e.taille ?? 1, name: e.nom }), p = { ...e, b, passant, zone: "rue", x: 0, z: 0, ry: 0, y: SOL, cache: true, val: 0, str: 0.1, act: null, r: null, attend: 0, q: null, dit: "", rate: 0.9 + hasard() * 0.2, h: e.h, homme: !!b.m.male }
    b.p = p; b.g.visible = false; this.s.add(b.g); this.gens.push(p); return p
  }
  note(txt, qui = null, ton = "") { this.fil.unshift({ n: this.ui?.n?.() ?? ++this.seq, h: this.h, txt, qui, ton }); this.fil.length = Math.min(this.fil.length, 60); this.ui?.fil?.() }

  // ─── Emploi du temps ─────────────────────────────────────────────────────
  nouveauJour(cle, dow) {
    this.jour = cle; this.dow = dow; this.ouvre = dow > 0 && dow < 6 && !FERIES.has(cle)
    for (const p of this.gens) {
      if (p.passant) { p.plan = []; continue } if (p.vire) { p.plan = [[0, "maison"]]; continue }
      const r = graine(cle + p.nom), j = (a) => (r() - 0.5) * a; p.vie = p.nom === "Toi" ? { x: "", v: 0 } : VIE[Math.floor(r() * VIE.length)]; const [a, b] = p.h, nuit = b < a, L = []
      if (p.nom === "Bill") L.push([0, "poste"], [2, "ronde"], [2.4, "poste"], [4.5, "ronde"], [4.9, "poste"], [b, "maison"], [a, "poste"], [20.5, "ronde"], [21, "poste"], [23, "ronde"], [23.4, "poste"])
      else if (this.site) { L.push([0, "maison"]); if (this.ouvre) { const a = p.h[0] + j(0.7), z = p.h[1] + j(0.9), c1 = 10.4 + r() * 1.4, c2 = 14 + r() * 2; L.push([a, "poste"], [c1, "pause"], [c1 + 0.25, "poste"], [12 + r() * 1.3, "pause"], [13.4 + r() * 0.3, "poste"], [c2, "pause"], [c2 + 0.22, "poste"], [z, "maison"]) } }
      else if (!this.ouvre) { L.push([0, "maison"]); if (p.nom === "Wei" && dow === 6) L.push([10, "poste"], [14, "maison"]) }
      else if (p.nom === "Monika") L.push([0, "maison"], [a, "menage"], [20.3, "pause"], [20.6, "menage"], [b, "maison"])
      else {
        const arr = a + j(0.5), dep = b + j(0.9), midi = p.h[0] < 5 ? 8 + r() : 11.8 + r() * 1.6; L.push([0, "maison"], [arr, "poste"])
        if (p.h[0] > 5 && ["direction", "salle"].includes(p.eq) && ["Toi", "Claire", "Samuel", "Nadia", "Adam", "Mei", "David", "Hugo"].includes(p.nom)) L.push([8.65, "reunion"], [9.05, "poste"])
        const p1 = 10.2 + r() * 1.2; if (p.h[0] > 5) L.push([p1, "pause"], [p1 + 0.22, "poste"]); L.push([midi, r() > 0.45 ? "dejeuner" : "dehors"], [midi + 0.55 + r() * 0.35, "poste"]); if (r() > 0.4 && p.h[0] > 5) { const q = 14.3 + r() * 1.3; L.push([q, r() > 0.6 ? "toit" : "pause"], [q + 0.2, "poste"]) }
        const bar = r() > 0.52 && !["Toi", "Rosa"].includes(p.nom) && p.h[0] > 5; if (bar) { const f = 19.2 + r() * 1.6; L.push([dep, "bar"], [Math.max(f, dep + 0.8), "maison"]) } else L.push([dep, "maison"])
      }
      p.plan = L.filter((x) => x[0] >= 0 && x[0] < 24).sort((u, v) => u[0] - v[0])
    }
  }
  prevu(p, h = this.h) { let a = "maison"; for (const [t, x] of p.plan) if (t <= h) a = x; if (this.c.annonce && this.c.annonce.min < 12 && ["pause", "toit", "dehors"].includes(a) && p.eq === "salle") a = "poste"; if (this.c.resultat <= -0.6 && a === "bar" && ["Toi", "Claire"].includes(p.nom)) a = "poste"; return a }

  /** Place tout le monde directement à l'heure donnée (chargement, changement d'heure). */
  placer() {
    for (const s of [...this.scenes]) this.finScene(s); this.pris.clear(); this.ui?.efface?.()
    for (const p of this.gens) { if (p.joueur) { p.scene = null; p.act = this.prevu(p); continue } p.occupe = null; p.r = null; p.dit = ""; p.ditT = 0; p.b.talking = 0; p.expr = null; p.fait = null; p.b.look = null; p.b.noRoot = false; p.b.curl = 0.35; p.chemin = null; p.assis = null; p.attend = 0; p.pause = 0; if (p.passant) { const c = this.pointRue(); Object.assign(p, { zone: "rue", x: c[0], z: c[1], act: "rue" }); this.pose(p); this.montre(p, hasard() < this.densiteRue()); p.r = this.rue(p); continue } p.act = this.prevu(p); p.r = this.routine(p, true); p.saut = true; let n = 0; while (p.saut && n++ < 60) this.avance(p); p.saut = false }
  }
  densiteRue() { const h = this.h; return h < 5.5 ? 0.12 : h < 7 ? 0.45 : h < 20 ? 1 : h < 23 ? 0.6 : 0.3 }
  pointRue() { const R = [[-70, -36, 9.4, 11], [-20, 20, 9.4, 10.4], [32, 70, 9.4, 11], [-60, 60, 22.6, 24.4], [-15, 15, 26, 27.5], [-1.5, 1.5, 28, 36], [-12, -4, 40, 42]], [a, b, c, d] = pick(R); return [a + hasard() * (b - a), c + hasard() * (d - c)] }

  // ─── Corps : position, marche, assise ────────────────────────────────────
  montre(p, v) { p.cache = !v; p.b.g.visible = v }
  pose(p) { p.y = p.zone === "rue" ? (this.surRoute(p.x, p.z) ? 0.01 : SOL) : etageY(p.zone); p.b.g.position.set(p.x, p.y, p.z); p.b.g.rotation.y = p.ry }
  surRoute(x, z) { return (z > 12.6 && z < 21.4) || (z < -20 && z > -29) || (Math.abs(Math.abs(x) - 26) < 4.4) }
  leve(p) { if (!p.assis) return; const s = p.assis; p.assis = null; p.b.seatY = null; p.b.hands = null; p.b.noRoot = false; if (this.pris.get(s) === p) this.pris.delete(s); p.b.play("idleD", { fade: 0.6 }) }
  assoit(p, s, clip = "sitA") { p.assis = s; this.pris.set(s, p); p.x = s.x; p.z = s.z; p.ry = s.ry; p.zone = s.f; p.b.noRoot = true; p.b.seatY = 0.6 / p.b.g.scale.y; p.b.play(clip, { fade: p.saut ? 0 : 0.6, at: hasard() * 8 }); this.pose(p) }
  clavier(p, on) { const s = p.assis; if (!on || !s?.k) { p.b.hands = null; return } const c = Math.cos(s.ry), n = Math.sin(s.ry), [x, y, z] = s.k; p.main = { L: { p: new V(x + 0.11 * c - 0.09 * n, y + 0.045, z - 0.11 * n - 0.09 * c), up: new V(0, 1, 0) }, R: { p: new V(x - 0.13 * c - 0.09 * n, y + 0.045, z + 0.13 * n - 0.09 * c), up: new V(0, 1, 0) } }; p.b.hands = p.main; p.b.curl = 0.5 }

  // Commandes élémentaires (générateurs)
  *dors(t) { let r = t; while (r > 0) r -= yield 0 }
  *vers(p, zone, x, z, o = {}) {
    if (p.saut) { this.leve(p); Object.assign(p, { zone, x, z }); if (o.ry != null) p.ry = o.ry; this.montre(p, true); this.pose(p); return }
    if (p.cache && this.site) { const A = this.m.lieux.ascenseur; Object.assign(p, { zone: 1, x: A.x + (hasard() - 0.5) * 2.4, z: A.zf - 0.1, ry: 0 }); this.pose(p); this.montre(p, true) }
    if (p.cache) { const L = this.m.lieux, sortie = zone === "rue" ? pick([[-70, 10.2], [70, 10.2], L.metro]) : pick([[-46, 10.4], [46, 10.4], L.metro, [-30, 23.4]]); Object.assign(p, { zone: "rue", x: sortie[0] + hasard(), z: sortie[1], ry: 0 }); this.pose(p); this.montre(p, true) }
    if (p.assis) { this.leve(p); yield* this.dors(0.35) }
    const P = this.m.lieux.porte, A = this.m.lieux.ascenseur
    if (p.zone !== zone) {
      if (p.zone === "rue") { yield* this.marche(p, "rue", P[0] + (hasard() - 0.5) * 1.6, P[1] + 0.4, o); yield* this.droit(p, P[0] + (hasard() - 0.5) * 1.2, Z1 - 0.8, 0) }
      if (zone === "rue") { if (p.zone !== 0) yield* this.lift(p, 0, A, o); yield* this.marche(p, 0, P[0] + (hasard() - 0.5) * 1.6, Z1 - 0.8, o); yield* this.droit(p, P[0] + (hasard() - 0.5) * 1.2, P[1] + 0.4, "rue") }
      else if (p.zone !== zone) yield* this.lift(p, zone, A, o)
    }
    yield* this.marche(p, zone, x, z, o); if (o.exact) yield* this.droit(p, x, z, zone); if (o.ry != null) yield* this.tourne(p, o.ry)
  }
  *lift(p, f, A, o) { const x = A.x + (hasard() > 0.5 ? 1.2 : -1.2); yield* this.marche(p, p.zone, x + (hasard() - 0.5) * 0.7, A.zf ?? Z0 + 3.2, o); yield* this.tourne(p, Math.PI); p.b.play("idleD"); yield* this.dors(0.8 + hasard() * 1.2); this.montre(p, false); p.b.g.visible = false; p.ascenseur = true; yield* this.dors(1.6 + Math.abs(f - p.zone) * 1.1); p.ascenseur = false; p.zone = f; p.x = x; p.z = (A.zf ?? Z0 + 3.2) - 0.1; p.ry = 0; this.pose(p); this.montre(p, true) }
  *droit(p, x, z, zone) { yield* this.suit(p, [[x, z]], {}, () => { if (p.zone !== zone) { p.zone = zone } }); p.zone = zone }
  *marche(p, zone, x, z, o) { const c = chemin(this.m.zones[zone], p.x, p.z, x, z); yield* this.suit(p, c, o) }
  *suit(p, pts, o = {}, apres) {
    const cours = o.court, triste = p.val < -0.5, clip = cours ? "run" : triste ? "sadwalk" : p.val > 0.45 ? "happywalk" : p.homme ? "walk" : "walk2", v = (cours ? 3 : triste ? 0.95 : 1.28) * p.rate; const cl = p.b.play(clip, { fade: 0.3 }).clip; p.b.noRoot = false; p.b.rate = v / Math.max(0.3, (cl.speed * p.b.m.leg * p.b.g.scale.x)); let bloque = 0
    for (const [tx, tz] of pts) {
      for (;;) {
        const dt = yield 0, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d < 0.12) break
        let vx = dx / d, vz = dz / d, vv = v
        for (const q of this.gens) if (q !== p && !q.cache && q.zone === p.zone && !q.assis) { const ex = p.x - q.x, ez = p.z - q.z, e = Math.hypot(ex, ez); if (e < 0.75 && e > 1e-3) { const f = (0.75 - e) * 1.6, dev = -vx * ex - vz * ez; vx += (ex / e) * f - vz * f * 0.9; vz += (ez / e) * f + vx * f * 0.9; if (dev > 0) vv *= 0.8 } }
        const n = Math.hypot(vx, vz), pas = Math.min(d, vv * dt), nx = p.x + (vx / n) * pas, nz = p.z + (vz / n) * pas; bloque += dt; if (bloque > 25) { p.x = tx; p.z = tz; bloque = 0; break } p.x = nx; p.z = nz; const c = Math.atan2(vx, vz), a = Math.atan2(Math.sin(c - p.ry), Math.cos(c - p.ry)); p.ry += a * Math.min(1, dt * 7); this.pose(p)
      }
    }
    if (apres) apres(); p.b.play(p.val < -0.4 ? "idleB" : pick(["idleA", "idleC", "idleD"]), { fade: 0.35, at: hasard() * 4 })
  }
  *tourne(p, ry) { for (let i = 0; i < 90; i++) { const a = Math.atan2(Math.sin(ry - p.ry), Math.cos(ry - p.ry)); if (Math.abs(a) < 0.03) break; const dt = yield 0; p.ry += a * Math.min(1, dt * 6); this.pose(p) } p.ry = ry; this.pose(p) }
  *joue(p, clip, dur, o = {}) { let fin = false; p.b.play(clip, { fade: 0.4, onEnd: () => (fin = true), force: true, ...o }); let t = dur ?? 99; while (t > 0 && !fin) t -= yield 0 }
  *siege(p, s, clip) { if (p.assis === s) { p.b.play(clip ?? "sitA"); return true } if (this.pris.has(s) && this.pris.get(s) !== p) return false; this.pris.set(s, p); const a = 0.55, x = s.x - Math.sin(s.ry) * a, z = s.z - Math.cos(s.ry) * a; if (!p.saut) { yield* this.vers(p, s.f, x, z); yield* this.droit(p, s.x, s.z, s.f); yield* this.tourne(p, s.ry) } else { p.zone = s.f; this.montre(p, true) } this.assoit(p, s, clip); return true }

  // ─── Activités ───────────────────────────────────────────────────────────
  *routine(p, direct) {
    const a = p.act, L = this.m.lieux
    if (a === "maison") { if (!p.cache) { if (p.saut) { this.montre(p, false); this.leve(p); p.saut = false; yield 0 } else { if (!p.passant && p.zone !== "rue" && p !== this.toi) this.note(`${p.nom} quitte le bureau`, p); if (this.site) { yield* this.vers(p, 1, L.ascenseur.x + (hasard() - 0.5) * 2, L.ascenseur.zf, { ry: Math.PI }); yield* this.dors(1.2) } else yield* this.vers(p, "rue", ...pick([[-70, 10], [70, 10.3], L.metro, [-60, 23.6]])); this.montre(p, false) } } p.saut = false; for (;;) yield* this.dors(20) }
    if (!direct && p.cache && !p.passant && a === "poste") this.note(`${p.nom} arrive au bureau`, p)
    if (a === "poste") { const s = this.sieges(p.poste); if (!s) { yield* this.vers(p, 1, ...pick(L.spots ?? [[-4, 6.2], [2, 6.2]])); p.saut = false; for (;;) { p.b.play(pick(["idleA", "idleC"])); yield* this.dors(9) } } yield* this.siege(p, s); p.saut = false; for (;;) yield* this.travail(p, s) }
    if (a === "reunion") { const s = L.reunion.includes(p.assis) ? p.assis : L.reunion.find((q) => !this.pris.has(q)); if (s) { yield* this.siege(p, s, "sitTalk"); p.saut = false; p.b.look = p.nom === "Nadia" ? null : () => this.par.Nadia?.b.headPos(new V()) ?? new V(10.6, 11, -8); for (;;) { yield* this.dors(6 + hasard() * 6); p.b.play(hasard() > 0.6 ? "sitTalk" : "sitA") } } }
    if (a === "dejeuner") { const s = L.sieges.includes(p.assis) ? p.assis : pick(L.sieges.filter((q) => !this.pris.has(q))); if (s) { if (!p.saut && !p.assis) { yield* this.vers(p, 0, 11.5 + hasard() * 3, -6.6, { ry: Math.PI }); yield* this.dors(3 + hasard() * 3) } yield* this.siege(p, s, "sitTalk"); p.saut = false; for (;;) { yield* this.dors(8); p.b.play(pick(["sitTalk", "sitA"])) } } }
    if (a === "pause") { if (L.pause) { const c = pick(L.pause); yield* this.vers(p, 1, c[0] + (hasard() - 0.5) * 3, c[1] + 1.4, { ry: 0 }); if (!p.saut) yield* this.dors(3); yield* this.vers(p, 1, c[0] + (hasard() - 0.3) * 4, c[1] - 0.8 + hasard() * 1.4, { ry: hasard() * 6 }) } else { yield* this.vers(p, 1, 13.4 + hasard() * 2, -7.6 + hasard() * 0.8, { ry: Math.PI }); if (!p.saut) yield* this.dors(3); yield* this.vers(p, 1, 13.3 + hasard() * 2, -6.6 + hasard() * 2.4, { ry: hasard() * 6 }) } p.saut = false; p.gobelet = true; for (;;) { yield* this.joue(p, "drink"); p.b.play(pick(["idleA", "idleC", "idleD"])); yield* this.dors(5 + hasard() * 7) } }
    if (a === "toit") { yield* this.vers(p, 4, -7 + hasard() * 9, 0.5 + hasard() * 4.5, { ry: (hasard() - 0.5) * 1.6 }); p.saut = false; for (;;) { p.b.play(pick(["idleA", "idleB", "idleC"])); yield* this.dors(8 + hasard() * 9); if (hasard() > 0.5) { this.parle(p, neuf(APPELS.perso), "calme"); yield* this.joue(p, "phoneR", 6) } } }
    if (a === "dehors") { const b = pick(L.bancs); yield* this.vers(p, "rue", b[0] + (hasard() - 0.5) * 3, b[1] + (b[1] < 30 ? 1.3 : 0) + (hasard() - 0.5), { ry: hasard() * 6 }); p.saut = false; for (;;) { p.b.play(pick(["idleA", "idleC"])); yield* this.dors(12); if (hasard() > 0.6) yield* this.joue(p, "phoneL", 9) } }
    if (a === "bar") { const t = pick(L.tablesBar), u = hasard() * 6.28; yield* this.vers(p, "rue", L.bar.x + t[0] + Math.cos(u) * 0.95, L.bar.z + t[1] + Math.sin(u) * 0.95, { ry: Math.atan2(-Math.cos(u), -Math.sin(u)) }); p.saut = false; p.gobelet = true; for (;;) { p.b.play(pick(["idleA", "idleC", "idleD"])); yield* this.dors(5 + hasard() * 6); yield* this.joue(p, hasard() > 0.7 ? "laugh2" : "drink") } }
    if (a === "ronde" || a === "menage") for (;;) { const f = Math.floor(hasard() * 4); yield* this.vers(p, f, -14 + hasard() * 27, -5 + hasard() * 11); p.saut = false; if (a === "menage") p.b.curl = 0.9; yield* this.dors(a === "menage" ? 7 + hasard() * 9 : 3 + hasard() * 3) }
    for (;;) yield* this.dors(10)
  }
  *travail(p, s) {
    const c = this.c, r = hasard(), clip = p.val < -0.62 && c.stress > 0.45 ? "slump" : "sitA"; p.b.play(clip); const tape = clip === "sitA" && (r < 0.74 || c.annonce); this.clavier(p, tape); p.fait = clip === "slump" ? "encaisse le coup, la tête basse" : tape ? "travaille sur ses écrans" : "réfléchit"
    const debout = p.eq === "salle" && !p.saut && !this.nuitCalme() && hasard() < 0.05 + c.choc * 0.4 + (c.sorti ? 0.35 : 0) + Math.abs(c.resultat) * 0.14
    yield* this.dors(clip === "slump" ? 9 + hasard() * 8 : 5 + hasard() * 9)
    if (debout) { this.clavier(p, false); const gain = c.resultat > 0.3 && hasard() < 0.7, perte = c.resultat < -0.3 && hasard() < 0.6; p.fait = gain ? "fête un gain" : perte ? "s'emporte devant ses écrans" : "crie des ordres"; yield* this.debout(p, s, gain ? pick(["cheer", "happy", "laugh2"]) : perte ? pick(["argue", "sad", "trade2"]) : pick(["trade1", "trade2", "trade3"]), neuf(gain ? CRIS.gain : perte ? CRIS.perte : c.choc > 0.3 || c.sorti ? CRIS.choc : APPELS.travail), gain ? "joie" : "colere") }
    else if (hasard() < 0.13) { this.clavier(p, false); const perso = hasard() < 0.35, met = p.eq === "accueil" || p.eq === "nuit" ? APPELS.accueil : p.eq === "labo" ? APPELS.labo : APPELS.travail; p.fait = perso ? "au téléphone, appel perso" : "au téléphone"; yield* this.debout(p, s, pick(["phoneR", "phoneL"]), neuf(perso ? APPELS.perso : met), perso && p.val < -0.2 ? "triste" : "calme", 7) }
  }
  *debout(p, s, clip, txt, ton, dur = 6 + hasard() * 5) { const x = s.x - Math.sin(s.ry) * 0.72, z = s.z - Math.cos(s.ry) * 0.72; this.leve(p); this.pris.set(s, p); yield* this.droit(p, x, z, s.f); yield* this.tourne(p, s.ry); if (txt) this.parle(p, txt, ton); const n = p.b.noRoot; p.b.noRoot = 0.35; yield* this.joue(p, clip, dur); p.b.noRoot = n; p.b.play("idleD", { fade: 0.4 }); yield* this.droit(p, s.x, s.z, s.f); yield* this.tourne(p, s.ry); this.assoit(p, s) }
  *rue(p) { for (;;) { const [x, z] = this.pointRue(); yield* this.vers(p, "rue", x, z); if (hasard() > 0.6) { yield* this.joue(p, pick(["phoneR", "idleA", "phoneL", "idleC"]), 5 + hasard() * 9) } } }
  nuitCalme() { return this.h < 2.5 || this.h > 19.5 || !this.ouvre }

  // ─── Paroles ─────────────────────────────────────────────────────────────
  parle(p, txt, ton = "calme", dur) { if (p.saut) return 0; const t = dur ?? 1.5 + txt.length * 0.052; txt = txt.replace(/\{[AB]:([^|}]*)\|([^}]*)\}/g, (_, h, f) => (p.homme ? h : f)); p.dit = txt; p.ditT = t; p.ton = ton; p.b.talking = ton === "colere" ? 1.5 : 1; this.ui?.bulle?.(p, txt, ton, t); return t }
  texte(s, A, B) {
    const c = this.c, m = c.mouv ?? (D.cours ?? []).slice().sort((a, b) => Math.abs(b.pct ?? 0) - Math.abs(a.pct ?? 0))[0], j = D.journal, pl = c.simule ? (c.resultat > 0 ? "largement dans le vert" : "dans le rouge vif") : j?.n ? `${signe(j.net)} ${j.devise}` : j ? `${signe(j.semaine)} ${j.devise} sur la semaine` : "", e = c.annonce ?? c.sorti, news = (D.news ?? [])[Math.floor(hasard() * Math.min(5, D.news?.length ?? 0))]
    const t = s.replace("{mouv}", m ? `${maj(m.nom)} ${m.pct >= 0 ? "prend" : "perd"} ${Math.abs(m.pct).toFixed(1).replace(".", ",")} %` : "").replace("{pl}", pl).replace("{ev}", e?.nom ?? "").replace("{min}", e ? Math.max(1, Math.round(e.min)) : "").replace("{news}", news ? (news.titre.length > 90 ? news.titre.slice(0, 88) + "…" : news.titre) : "").replace("{A}", A?.nom ?? "").replace("{B}", B?.nom ?? "")
    return t.replace(/\{([AB]):([^|}]*)\|([^}]*)\}/g, (_, q, h, f) => ((q === "A" ? A : B)?.homme ? h : f))
  }
  possible(sc) { const c = this.c, j = D.journal, sim = c.simule; switch (sc.besoin) { case "mouv": return !!c.mouv || (D.cours ?? []).some((q) => Math.abs(q.pct ?? 0) > 0.15); case "journal": return sim || !!(j && (j.n || j.nSem)); case "perte": return c.resultat < -0.3; case "gain": return c.resultat > 0.15; case "annonce": return !!c.annonce; case "sorti": return !!c.sorti; case "news": return !sim && !!D.news?.length; case "robotmal": return c.robot < -0.25; default: return true } }

  // ─── Le directeur : choisit qui se parle, où et de quoi ──────────────────
  libre(p) { return !p.cache && !p.scene && !p.passant && !p.joueur && !p.vire && !p.occupe && ["poste", "pause", "bar", "dejeuner", "toit", "dehors", "ronde", "menage"].includes(p.act) && !p.ascenseur }
  directeur(dt) {
    this.tDir -= dt; if (this.tDir > 0) return; const c = this.c, vif = c.stress + Math.abs(c.resultat); this.tDir = 2.2 + hasard() * (6 - Math.min(3.5, vif * 2.4))
    if (this.scenes.length >= 3 + Math.round(vif * 1.5)) return
    const dispo = this.gens.filter((p) => this.libre(p)); if (dispo.length < 2) return
    // Après une grosse scène : quelqu'un va consoler celui qui va mal, ou fait la paix
    const mal = dispo.filter((p) => p.val < -0.55 && p.blesse); if (mal.length && hasard() < 0.5) { const b = pick(mal), a = dispo.filter((q) => q !== b && q.zone === b.zone && this.lien(q, b) > 0.05).sort((x, y) => this.lien(y, b) - this.lien(x, b))[0]; if (a) { b.blesse = false; return this.lance(pick(SCENES.filter((s) => s.t === "reconfort")), [a, b]) } }
    const f = this.fache; if (f && f.t < 0 && this.libre(f.a) && this.libre(f.b)) { this.fache = null; return this.lance(SCENES.find((s) => s.t === "paix"), [f.a, f.b]) }
    const disp = this.scenes.filter((x) => x.sc.dispute).length, C = []; for (const s of SCENES) { if (s.dispute && (disp >= (vif > 1.5 ? 2 : 1) || this.tps - (this.tDisp ?? -99) < 25)) continue; const w = s.p(c) * (this.possible(s) ? 1 : 0) * (s.vu && this.tps - s.vu < 150 ? 0.06 : 1); if (w > 0) C.push([w, s]) }
    for (let essai = 0; essai < 9; essai++) {
      let r = hasard() * C.reduce((a, x) => a + x[0], 0), sc = C[0]?.[1]; for (const [w, s] of C) if ((r -= w) <= 0) { sc = s; break } if (!sc) return
      const lieu = (p) => (sc.lieu === "pause" ? p.act === "pause" || p.act === "toit" || p.act === "dejeuner" : sc.lieu === "bar" ? p.act === "bar" : p.act !== "bar" || ["perso", "gain"].includes(sc.t)), F = this.focus, prox = (p) => (F != null && p.zone === F ? 3 : 1)
      const A = dispo.filter((p) => sc.qui[0](p) && lieu(p)), a = this.tire(A, prox); if (!a) continue
      const B = dispo.filter((p) => p !== a && sc.qui[1](p) && lieu(p) && (p.zone === a.zone || sc.dispute || ["Toi", "Claire", "Adam", "Samuel"].includes(a.nom))), b = this.tire(B, (p) => prox(p) * (p.zone === a.zone ? 3 : 0.7) * (sc.dispute ? 1.3 - this.lien(a, p) : 1 + this.lien(a, p)) / (1 + Math.hypot(p.x - a.x, p.z - a.z) * 0.05)); if (!b) continue
      return this.lance(sc, [a, b])
    }
  }
  tire(l, w) { const W = l.map((p) => Math.max(0.01, w(p))); let r = hasard() * W.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) if ((r -= W[i]) <= 0) return l[i]; return l[0] }
  /** Endroit dégagé pour une conversation debout ou une dispute, à l'étage de B. */
  place(zone, b) {
    const S = this.points.spots ?? { 0: [[-1, 4.4], [1.5, -3.2], [-11, 2.6]], 1: [[-3.4, 6.35], [3.2, 6.3], [-13.2, 1.6], [-13.4, -2.4], [8.2, 5.6], [8, -6.2], [-4, -7]], 2: [[-13, 0.3], [0.6, 5.2], [1, -5.6], [-7, 6]], 3: [[-1.8, 1.4], [2.6, 0.2], [-10, 4.8], [-1.5, -4]], 4: [[-4, 3.2], [1, 4.4]], rue: [[-6, 10.2], [6, 10.2], [-7, 27.2], [7.4, 27.2], [-37, 27.2]] }[zone]
    const occ = (s) => this.scenes.some((q) => q.zone === zone && Math.hypot(q.x - s[0], q.z - s[1]) < 2.6) || this.gens.some((p) => !p.cache && !p.scene && p.zone === zone && !p.assis && Math.hypot(p.x - s[0], p.z - s[1]) < 1); return S.filter((s) => !occ(s)).sort((s, t) => Math.hypot(s[0] - b.x, s[1] - b.z) - Math.hypot(t[0] - b.x, t[1] - b.z))[0]
  }
  lance(sc, [a, b]) {
    const calmes = !sc.dispute && !sc.reconfort && !sc.main, assis = calmes && a.assis && b.assis && a.zone === b.zone && Math.hypot(a.x - b.x, a.z - b.z) < 4.2, sur = calmes && !assis && b.assis && b.act === "poste", surplace = calmes && !b.assis && !a.assis && a.zone === b.zone && Math.hypot(a.x - b.x, a.z - b.z) < 3.2
    let L = null; if (!assis && !sur && !surplace) { L = this.place(b.zone === "rue" && a.zone !== "rue" ? a.zone : b.zone, b); if (!L) return } const zone = L ? (b.zone === "rue" && a.zone !== "rue" ? a.zone : b.zone) : b.zone
    const s = { sc, a, b, zone, x: L?.[0] ?? (a.x + b.x) / 2, z: L?.[1] ?? (a.z + b.z) / 2, assis, sur, surplace, i: -1, t: 0, pret: 0, dur: 0, attente: 0, ry: Math.PI / 2 + (hasard() - 0.5) * 0.3 }; sc.vu = this.tps; if (sc.dispute) this.tDisp = this.tps; this.scenes.push(s); for (const p of [a, b]) { p.scene = s; }
    if (assis || surplace) { s.pret = 2; for (const p of [a, b]) p.b.hands = null }
    else if (sur) { const g = Math.sin(b.ry), h = Math.cos(b.ry), k = hasard() > 0.5 ? 1 : -1; a.r = this.rejoint(a, s, zone, b.x + h * 0.95 * k - g * 0.55, b.z - g * 0.95 * k - h * 0.55, null, b); s.pret = 1 }
    else { const [ca, cb] = sc.reconfort ? ["comfA", "comfB"] : sc.dispute ? pick([["fightA", "fightB"], ["fight2A", "fight2B"]]) : sc.main ? ["shakeA", "shakeB"] : ["talkA", "talkB"]; s.clips = [ca, cb]; if (cb === "talkB" && hasard() > 0.5) s.clips = [cb, ca]; [a, b].forEach((p, i) => { const q = Person.startOf(s.clips[i], p.id), c = Math.cos(s.ry), n = Math.sin(s.ry); s.clips[i + 2] = q; p.r = this.rejoint(p, s, zone, s.x + q.x * c + q.z * n, s.z - q.x * n + q.z * c, q.ry + s.ry) }) }
  }
  *rejoint(p, s, zone, x, z, ry, vers) { p.fait = "rejoint quelqu'un"; yield* this.vers(p, zone, x, z, { exact: true, court: s.sc.dispute && p === s.a && p.zone === zone }); yield* this.tourne(p, ry ?? Math.atan2(vers.x - p.x, vers.z - p.z)); s.pret++; for (;;) yield 0 }
  scenesPas(dt) {
    for (const s of [...this.scenes]) {
      const { sc, a, b } = s; if (s.pret < 2) { s.attente += dt; if (s.attente > 45) this.finScene(s); continue }
      if (s.i < 0) { // tout le monde est en place
        s.i = 0; s.t = 0.2; if (s.clips && !sc.main) [a, b].forEach((p, i) => { p.x = s.x; p.z = s.z; p.ry = s.ry; p.b.noRoot = false; p.b.g.position.set(s.x, p.y, s.z); p.b.g.rotation.y = s.ry; p.repere = true; p.b.play(s.clips[i], { fade: 0.45 }); p.b.rootSnap.set(s.clips[i + 2].x, p.b.rootSnap.y, s.clips[i + 2].z) })
        const titre = { dispute: "Dispute", engueulade: "Engueulade", embrouille: "Embrouille", reconfort: "Réconfort", paix: "Réconciliation", choc: "Panique", sorti: "Annonce" }[sc.t]; if (titre) this.note(`${titre} : ${a.nom} et ${b.nom}`, a, sc.dispute ? "colere" : sc.t); a.fait = b.fait = sc.dispute ? "en pleine dispute" : "en discussion"; a.b.look = () => b.b.headPos(new V()); b.b.look = () => a.b.headPos(new V())
        if (sc.dispute) for (const p of this.gens) if (!p.scene && !p.cache && p.zone === s.zone && Math.hypot(p.x - s.x, p.z - s.z) < 11) { p.b.look = () => a.b.headPos(new V()); p.temoin = 9 }
      }
      s.t -= dt; if (s.t > 0) continue
      const l = sc.l[s.i]
      if (!l) { this.finScene(s, true); continue }
      const qui = l[0] ? b : a, autre = l[0] ? a : b, d = this.parle(qui, this.texte(l[1], a, b), l[2]); s.t = d + 0.25; s.i++; autre.b.talking = 0; const h = { colere: ["angry", 1], joie: ["smile", 0.9], rire: ["smile", 1], triste: ["sad", 1] }[l[2]]; qui.expr = h ? { k: h[0], v: h[1], t: d + 1 } : null
      if (s.assis || s.sur || s.surplace) { if (qui.assis) qui.b.play(sc.cri ? "sitPoint" : "sitTalk", { fade: 0.5, at: hasard() * 9 }); else qui.b.play(l[2] === "colere" ? pick(["trade1", "argue"]) : l[2] === "rire" && hasard() > 0.4 ? "laugh2" : "talkB", { fade: 0.4, at: hasard() * 6 }), (qui.b.noRoot = 0.2); if (autre.assis) autre.b.play("sitA"); else autre.b.play("idleD") }
    }
  }
  finScene(s, joue) {
    this.scenes = this.scenes.filter((x) => x !== s); const { a, b, sc } = s
    if (joue && sc.eff) this.bouge(a, b, sc.eff)
    if (joue && sc.dispute) { a.str = Math.min(1, a.str + 0.3); b.str = Math.min(1, b.str + 0.35); b.val -= 0.55; a.val -= 0.2; b.blesse = true; this.fache = { a, b, t: 90 + hasard() * 160 } } if (joue && sc.reconfort) { b.val += 0.6; b.str *= 0.5 } if (joue && sc.main) { a.val += 0.3; b.val += 0.3 } if (joue && ["gain", "perso", "cafe", "bar"].includes(sc.t)) { a.val += 0.08; b.val += 0.08 }
    for (const p of [a, b]) {
      p.scene = null; p.b.look = null; p.b.talking = 0; p.fait = null
      if (p.repere) { const r = p.b.root, c = Math.cos(p.ry), n = Math.sin(p.ry), k = p.b.g.scale.x; p.x += (r.x * c + r.z * n) * k; p.z += (-r.x * n + r.z * c) * k; const f = new V(0, 0, 1).applyQuaternion(p.b.cur[0]); p.ry += Math.atan2(f.x, f.z); p.repere = false; p.b.play("idleD", { fade: 0.5 }); p.b.rootSnap.x = p.b.rootSnap.z = 0; const inv = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), -Math.atan2(f.x, f.z)); p.b.snap[0].premultiply(inv); this.pose(p) }
      if (!p.assis) p.b.noRoot = false; const parti = joue && sc.dispute && p === b && hasard() < 0.6 && !this.site
      p.r = parti ? this.claque(p) : this.routine(p)
    }
  }
  *claque(p) { p.fait = "a quitté la salle, furieux".replace("furieux", p.homme ? "furieux" : "furieuse"); this.note(`${p.nom} claque la porte et monte sur le toit`, p, "colere"); p.val = Math.min(p.val, -0.7); yield* this.vers(p, 4, -6 + hasard() * 8, 1 + hasard() * 3.6, { ry: hasard() - 0.5 }); yield* this.joue(p, pick(["cry", "sad", "cry2"]), 9); p.b.play("idleB"); yield* this.dors(10 + hasard() * 10); p.val += 0.25; yield* this.routine(p) }

  // ─── Boucle ──────────────────────────────────────────────────────────────
  avance(p, dt = 0.016) { if (!p.r) p.r = p.passant ? this.rue(p) : this.routine(p); const x = p.r.next(dt); if (x.done) p.r = null }
  moments() { const t = this.h, av = this.hAvant ?? t; this.hAvant = t; if (!this.ouvre || Math.abs(t - av) > 0.2) return; const passe = (x) => av < x && t >= x, [ho, hf] = this.o.bourse ?? [9.5, 16], v = this.o.nomVille ?? "New York", S = this.par.Samuel ?? this.gens.find((q) => q.eq === "salle" && this.libre(q)); if (passe(ho) || passe(hf)) { const o = Math.abs(t - ho) < Math.abs(t - hf); this.note(o ? `La cloche sonne : ${v} ouvre` : `La cloche sonne : ${v} ferme`, null, "cloche"); this.ui?.cloche?.(); if (S && this.libre(S) && this.gens.some((q) => q !== S && this.libre(q) && q.zone === 1)) this.lance(SCENES.find((s) => s.t === (o ? "ouverture" : "cloture")), [S, this.tire(this.gens.filter((q) => q !== S && this.libre(q) && q.zone === 1), () => 1) ?? this.gens.find((q) => q !== S && !q.cache && !q.passant) ?? S]) } }
  pas(dt, camera) {
    this.tps = (this.tps ?? 0) + dt; const c = this.c; this.moments(); if (this.fache) this.fache.t -= dt
    this.scenesPas(dt); this.directeur(dt); const cp = camera.position
    for (const p of this.gens) {
      // Humeur : vie perso + résultat du fonds + fatigue, avec le tempérament de chacun
      if (!p.passant) { const n = p.car.nerf, cible = borne((p.vie?.v ?? 0) * 0.7 + c.resultat * (0.45 + n * 0.4) + (["Wei", "Noah", "Sofia"].includes(p.nom) ? c.robot * 0.6 : 0) - c.geo * (p.nom === "Adam" ? 0.35 : 0.1), -1, 1), st = borne(c.stress * (0.55 + n * 0.8), 0, 1); p.val += (cible - p.val) * dt * 0.018; p.str += (st - p.str) * dt * 0.03
        const act = this.prevu(p); if (p.joueur || p.occupe) { p.act = act } else if (act !== p.act && !p.scene) { p.act = act; p.gobelet = false; p.b.look = null; p.b.curl = 0.35; p.r = this.routine(p) } if (p.temoin > 0 && (p.temoin -= dt) <= 0) p.b.look = null }
      else if (hasard() < dt * 0.02) { const v = this.gens.filter((q) => q.passant && !q.cache).length / PASSANTS.length; if (p.cache && v < this.densiteRue()) { p.r = this.rue(p) } else if (!p.cache && v > this.densiteRue() + 0.1 && cp.distanceTo(p.b.g.position) > 30) this.montre(p, false), (p.r = (function* () { for (;;) yield 0 })()) }
      if (p.joueur) this.pilote?.(p, dt); else if (p.occupe) { if (p.occupe.tick) p.occupe.tick(p, dt) } else this.avance(p, dt); if (p.ditT > 0 && (p.ditT -= dt) <= 0) { p.b.talking = 0; p.dit = "" } if (p.cache) continue
      // Visage
      const m = p.b.mood, e = p.expr; if (e && (e.t -= dt) <= 0) p.expr = null; m.smile = e?.k === "smile" ? e.v : Math.max(0, p.val) * 0.55; m.angry = e?.k === "angry" ? e.v : Math.max(0, p.str - 0.4) * 0.8; m.sad = e?.k === "sad" ? e.v : Math.max(0, -p.val - 0.2) * 0.9; p.b.stress = p.str * 2
      const d = cp.distanceTo(p.b.g.position); p.d = d; const lod = d < 15 ? 0 : d < 42 ? 1 : 2; p.b.setLod(lod); p.b.mesh.castShadow = d < 60; if (p.joueur) p.b.mesh.castShadow = true; p.sk = (p.sk ?? 0) + dt; const pasMin = d < 26 ? 0 : d < 60 ? 0.033 : 0.066; if (p.sk >= pasMin) { p.b.update(p.sk, d < 34); p.sk = 0 }
    }
  }
  /** Prend ou rend le contrôle du personnage du joueur. */
  prend(p, on) {
    if (on) { if (p.scene) this.finScene(p.scene); if (p.cache) { const L = this.m.lieux, d = L.dir; const [x, z] = L.bureau ?? [d.x + 1.6, d.z + 3.4]; Object.assign(p, { zone: this.site ? 1 : 3, x, z, ry: 0 }) } else if (p.assis) { const s = p.assis; this.leve(p); const c = this.degage(s.f, s.x - Math.sin(s.ry) * 0.9, s.z - Math.cos(s.ry) * 0.9); p.x = c[0]; p.z = c[1]; p.zone = s.f } p.r = null; p.joueur = true; p.fait = null; p.ascenseur = false; p.b.noRoot = false; p.b.hands = null; p.b.look = null; this.pose(p); this.montre(p, true); p.b.play("idleD", { fade: 0.3 }) }
    else { p.joueur = false; p.act = this.prevu(p); p.r = this.routine(p) }
  }
  /** Case libre la plus proche. */
  degage(zone, x, z) { const g = this.m.zones[zone], i0 = Math.floor((x - g.x0) / g.c), j0 = Math.floor((z - g.z0) / g.c); for (let r = 0; r < 16; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.max(Math.abs(i), Math.abs(j)) === r) { const a = i0 + i, b = j0 + j; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.b[b * g.w + a]) return [g.x0 + (a + 0.5) * g.c, g.z0 + (b + 0.5) * g.c] } return [x, z] }
  marchable(zone, x, z) { const g = this.m.zones[zone], a = Math.floor((x - g.x0) / g.c), b = Math.floor((z - g.z0) / g.c); return a >= 0 && b >= 0 && a < g.w && b < g.h && !!g.b[b * g.w + a] }
  /** Départ (vire) ou retour d'une personne. */
  sort(nom, vire) { const p = this.par[nom]; if (!p) return; if (p.scene) this.finScene(p.scene); p.vire = vire; p.occupe = null; if (vire) { p.plan = [[0, "maison"]]; p.val = -0.8; this.note(`${nom} rassemble ses affaires et s'en va`, p, "colere") } else { this.nouveauJour(this.jour, this.dow ?? 2); this.note(`${nom} est de retour`, p) } p.act = this.prevu(p); p.r = this.routine(p) }
  humeur(nom, d) { for (const p of this.gens) if (!p.passant && (!nom || p.nom === nom)) { p.val = borne(p.val + d, -1, 1); if (d < 0) p.str = borne(p.str - d * 0.5, 0, 1); p.expr = { k: d > 0 ? "smile" : "sad", v: 1, t: 3 } } }
  range() { for (const s of [...this.scenes]) this.finScene(s); this.s.visible = false }
  jette() { this.range(); for (const p of this.gens) p.b.skel.dispose(); this.s.removeFromParent() }
  etat(p) { const v = p.val, s = p.str; return p.scene?.sc.dispute ? "En colère" : v < -0.6 ? (s > 0.55 ? "À bout" : p.homme ? "Abattu" : "Abattue") : s > 0.7 ? "Sous tension" : v < -0.25 ? "Morose" : v > 0.6 ? "Euphorique" : v > 0.25 ? (p.homme ? "Heureux" : "Heureuse") : s > 0.42 ? (p.homme ? "Nerveux" : "Nerveuse") : p.homme ? "Concentré" : "Concentrée" }
  activite(p) { if (p.cache) return p.ascenseur ? "dans l'ascenseur" : p.act === "maison" ? "à la maison" : "en chemin"; if (p.fait) return p.fait; return { poste: "à son poste", reunion: "en réunion du matin", dejeuner: "déjeune à la cafétéria", pause: "prend un café", toit: "prend l'air sur le toit", dehors: "fait une pause au parc", bar: "boit un verre chez Gus", ronde: "fait sa ronde", menage: "nettoie les bureaux", maison: "rentre à la maison" }[p.act] ?? "marche dans la rue" }
  pensee(p) { const c = this.c, l = this.h > 18 || this.h < 6 ? PENSEES.soir : p.val < -0.5 ? PENSEES.crise : p.val > 0.45 ? PENSEES.bien : p.str > 0.5 || c.annonce ? PENSEES.tension : PENSEES.calme; return l[Math.floor((this.h * 7 + p.nom.length * 3) % l.length)] }
  proches(p) { return this.gens.filter((q) => q !== p && !q.passant && this.rel[this.k(p.nom, q.nom)] != null).map((q) => [q.nom, this.lien(p, q)]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 4) }
}
