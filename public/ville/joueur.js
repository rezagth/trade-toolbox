/** Contrôle à la troisième personne : clavier (ZQSD, WASD ou flèches), manette tactile, et choses à faire autour de soi. */
import * as T from "three"
import { etageY, Z0, Z1 } from "./monde.js"

const V = T.Vector3
export class Joueur {
  constructor(cam, ctl, zoneTactile) {
    this.cam = cam; this.ctl = ctl; this.t = new Set(); this.actif = false; this.bloque = false; this.manche = [0, 0]; this.proche = null; this.offre = null; this.sur = null
    const code = { KeyW: "h", KeyZ: "h", ArrowUp: "h", KeyS: "b", ArrowDown: "b", KeyA: "g", KeyQ: "g", ArrowLeft: "g", KeyD: "d", ArrowRight: "d", ShiftLeft: "c", ShiftRight: "c" }, touche = (e) => { const k = { z: "h", w: "h", s: "b", q: "g", a: "g", d: "d" }[e.key?.toLowerCase()]; return k ?? (/^(Arrow|Shift)/.test(e.code) ? code[e.code] : null) }
    addEventListener("keydown", (e) => { if (!this.actif || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) || e.metaKey || e.ctrlKey) return; const k = touche(e); if (k) { this.t.add(k); if (e.code.startsWith("Arrow")) e.preventDefault() } else if (e.key.toLowerCase() === "e" && !e.repeat && !this.bloque) this.agir() })
    addEventListener("keyup", (e) => { const k = touche(e); if (k) this.t.delete(k) }); addEventListener("blur", () => this.t.clear())
    const z = zoneTactile, b = z.firstElementChild; let id = null, c = null; z.addEventListener("pointerdown", (e) => { id = e.pointerId; const r = z.getBoundingClientRect(); c = [r.left + r.width / 2, r.top + r.height / 2]; z.setPointerCapture(id); bouge(e) }); const bouge = (e) => { if (e.pointerId !== id) return; let x = (e.clientX - c[0]) / 46, y = (e.clientY - c[1]) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } this.manche = [x, y]; b.style.transform = `translate(${x * 34}px,${y * 34}px)` }; z.addEventListener("pointermove", bouge); for (const n of ["pointerup", "pointercancel"]) z.addEventListener(n, () => { id = null; this.manche = [0, 0]; b.style.transform = "" })
  }
  agir() { this.offre?.f?.() }
  /** Un pas : appelé par la vie du site à la place de la routine. */
  pas(vie, p, dt) {
    const T1 = this.t, mx = (T1.has("d") ? 1 : 0) - (T1.has("g") ? 1 : 0) + this.manche[0], mz = (T1.has("b") ? 1 : 0) - (T1.has("h") ? 1 : 0) + this.manche[1], l = Math.hypot(mx, mz), av = new V().subVectors(this.ctl.target, this.cam.position).setY(0).normalize()
    if (l < 0.12 || this.bloque) { if (p.b.clip.name !== "idleD" && !p.parle) p.b.play("idleD", { fade: 0.25 }); this.bouge = false; if (!this.bloque) for (const q of vie.gens) if (q !== p && !q.cache && q.zone === p.zone && !q.assis) { const ex = p.x - q.x, ez = p.z - q.z, e = Math.hypot(ex, ez) || 0.01; if (e < 0.6) { const k = (0.6 - e) * Math.min(1, dt * 5), x = p.x + ((ex || 0.01) / e) * k, z = p.z + (ez / e) * k; if (vie.marchable(p.zone, x, z)) { p.x = x; p.z = z } } } } else {
      const c = T1.has("c") || (l > 0.97 && this.manche[0] ** 2 + this.manche[1] ** 2 > 0.94), v = c ? 4.4 : 1.75 * Math.min(1, l), d = new V(-av.z * (mx / l), 0, av.x * (mx / l)).addScaledVector(av, -mz / l); d.y = 0; d.normalize()
      const cl = p.b.play(c ? "run" : "walk", { fade: 0.22 }).clip; p.b.rate = v / Math.max(0.3, cl.speed * p.b.m.leg); p.b.noRoot = false; const but = Math.atan2(d.x, d.z), a = Math.atan2(Math.sin(but - p.ry), Math.cos(but - p.ry)); p.ry += a * Math.min(1, dt * 11)
      let nx = p.x + d.x * v * dt, nz = p.z + d.z * v * dt; for (const q of vie.gens) if (q !== p && !q.cache && q.zone === p.zone && !q.assis) { const ex = nx - q.x, ez = nz - q.z, e = Math.hypot(ex, ez); if (e < 0.55 && e > 1e-3) { nx += (ex / e) * (0.55 - e); nz += (ez / e) * (0.55 - e) } }
      const ok = (x, z) => vie.marchable(p.zone, x, z) || this.route(vie, p, x, z); if (ok(nx, nz)) { p.x = nx; p.z = nz } else if (ok(nx, p.z)) p.x = nx; else if (ok(p.x, nz)) p.z = nz; else if (!ok(p.x, p.z)) { const g = vie.degage(p.zone, p.x, p.z); p.x = g[0]; p.z = g[1] }
      if (!vie.site) { if (p.zone === 0 && p.z > Z1 - 0.75 && Math.abs(p.x) < 2 && d.z > 0.2) { p.zone = "rue"; p.z = Z1 + 1.4 } else if (p.zone === "rue" && p.z < Z1 + 1.15 && Math.abs(p.x) < 2 && d.z < -0.2) { p.zone = 0; p.z = Z1 - 1 } } this.bouge = true
    }
    vie.pose(p); this.autour(vie, p)
  }
  /** Dans la rue, le directeur traverse où il veut (les voitures freinent). */
  route(vie, p, x, z) { return p.zone === "rue" && Math.abs(x) < 70 && z > 12 && z < 22 }
  autour(vie, p) {
    let q = null, d = 2.1; for (const o of vie.gens) if (o !== p && !o.cache && o.zone === p.zone) { const e = Math.hypot(o.x - p.x, o.z - p.z), f = (o.x - p.x) * Math.sin(p.ry) + (o.z - p.z) * Math.cos(p.ry); if (e - (f > 0 ? 0.35 : 0) < d) { d = e - (f > 0 ? 0.35 : 0); q = o } } this.proche = q; const L = vie.m.lieux, A = L.ascenseur, zf = A.zf ?? -6.8
    if (typeof p.zone === "number" && Math.abs(p.x - A.x) < 2.3 && Math.abs(p.z - zf) < 1.3) return (this.offre = { t: "Prendre l'ascenseur", f: () => this.sur?.("ascenseur") })
    const D = L.dir; if (D && p.zone === D.f && Math.hypot(p.x - D.x, p.z - D.z) < 1.9) return (this.offre = { t: "S'asseoir au bureau et diriger", f: () => this.sur?.("bureau") }); if (vie.site && Math.hypot(p.x - L.bureau[0], p.z - L.bureau[1]) < 1.5) return (this.offre = { t: "Diriger depuis la passerelle", f: () => this.sur?.("bureau") })
    this.offre = q ? { t: q.passant ? "Aborder ce passant" : `Parler à ${q.nom}`, f: () => this.sur?.("parler", q) } : null
  }
  /** Limites de la caméra autour du joueur : [x0, x1, z0, z1]. */
  bornes(p, site) { if (site) return [-40.6, 40.6, -28.6, 20.2]; if (p.zone === "rue") return null; if (p.zone === 4) return [-24, 24, -13, 26]; return [-16.5, 16.5, p.x < -10.4 ? Z0 + 2.95 : Z0 + 0.5, 26] }
  /** Raccourcit le recul contre un mur, en montant un peu, et pivote vers l'espace libre quand on est collé. */
  murs(p, o, dt, site) {
    const B = this.bornes(p, site); if (!B) return; const t = this.ctl.target; let f = 1; if (o.x > 1e-4) f = Math.min(f, (B[1] - t.x) / o.x); if (o.x < -1e-4) f = Math.min(f, (B[0] - t.x) / o.x); if (o.z > 1e-4) f = Math.min(f, (B[3] - t.z) / o.z); if (o.z < -1e-4) f = Math.min(f, (B[2] - t.z) / o.z); f = Math.max(0.05, f)
    if (f < 1) { const h = Math.hypot(o.x, o.z) * f; o.x *= f; o.z *= f; if (h < 2.1 && !this.glisse) { const c = Math.atan2(o.x, o.z), v = Math.atan2((B[0] + B[1]) / 2 - t.x, (B[2] + Math.min(B[3], Z1)) / 2 - t.z), a = Math.atan2(Math.sin(v - c), Math.cos(v - c)); o.applyAxisAngle(new V(0, 1, 0), Math.sign(a || 1) * Math.min(Math.abs(a), dt * 2.2 * (2.1 - h))) } o.y = Math.max(o.y, 0.5 + (1 - f) * 0.9) }
  }
  /** Meilleur recul au départ : derrière si possible, sinon là où il y a de la place. */
  depart(p, site, L = 3.7) {
    const B = this.bornes(p, site) ?? [-1e3, 1e3, -1e3, 1e3]; let m = null, n = -1; for (let i = 0; i < 16; i++) { const e = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), a = p.ry + Math.PI + e, x = Math.sin(a), z = Math.cos(a), r = Math.min(L, x > 0 ? (B[1] - p.x) / x : (B[0] - p.x) / (x || -1e-6), z > 0 ? (B[3] - p.z) / z : (B[2] - p.z) / (z || -1e-6)), k = r - Math.abs(e) * 0.45; if (k > n) { n = k; m = new V(x * Math.max(1, r), 0.42 * L * 0.7, z * Math.max(1, r)) } } return m
  }
  /** Caméra derrière l'épaule, plafonnée à l'étage. */
  camera(p, dt, site) {
    if (this.vers) { const k = 1 - Math.exp(-dt * 5); this.cam.position.lerp(this.vers.c, k); this.ctl.target.lerp(this.vers.f, k); return }
    const h = p.b.headPos(new V()); h.y = p.y + 1.52 * p.b.g.scale.y; const k = 1 - Math.exp(-dt * 12), av = this.ctl.target.clone(); this.ctl.target.lerp(h, k); this.cam.position.add(this.ctl.target).sub(av)
    const o = this.cam.position.clone().sub(this.ctl.target); let l = o.length(); const L = this.dist ?? 3.7; if (Math.abs(l - L) > 0.01 && !this.libre) { l += (L - l) * Math.min(1, dt * 4); o.setLength(l) } if (this.bouge && !this.glisse) { const c = Math.atan2(o.x, o.z), v = p.ry + Math.PI, a = Math.atan2(Math.sin(v - c), Math.cos(v - c)); if (Math.abs(a) < 2.4) o.applyAxisAngle(new V(0, 1, 0), a * Math.min(1, dt * 0.35)) } this.murs(p, o, dt, site); this.cam.position.copy(this.ctl.target).add(o)
    if (typeof p.zone === "number" && !site && p.zone < 4) this.cam.position.y = Math.min(this.cam.position.y, etageY(p.zone) + 3.6); this.cam.position.y = Math.max(this.cam.position.y, p.y + 0.35)
  }
}
