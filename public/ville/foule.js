/**
 * Foule : des centaines de personnes animées pour quelques appels de rendu.
 * Les mouvements réels sont cuits dans des textures (position de chaque sommet à chaque image), puis lus par la carte graphique.
 */
import * as T from "three"
import { Person, biblio, material } from "./gens.js"

const PRISES = { tape: ["sitA", 20, 4], parle: ["sitTalk", 24, 5], tel: ["phoneR", 14, 1.5], crie: ["trade1", 34, 9], crie2: ["trade2", 34, 9], attend: ["idleA", 18, 6], attend2: ["idleC", 18, 6], marche: ["walk", 18, 0], discute: ["talkB", 32, 8], fete: ["cheer", 30, 7] }
export const temps = { value: 0 }
const cuits = new Map()

function cuire(id) {
  if (cuits.has(id)) return cuits.get(id)
  const p = new Person(id, {}), m = p.m, g0 = m.geos[2], ix = g0.index.array, vus = new Map(), idx = new Uint16Array(ix.length)
  ix.forEach((v, i) => { if (!vus.has(v)) vus.set(v, vus.size); idx[i] = vus.get(v) })
  const V = [...vus.keys()], n = V.length, P = g0.attributes.position.array, N = g0.attributes.normal.array, U = g0.attributes.uv, J = g0.attributes.skinIndex.array, W = g0.attributes.skinWeight.array
  const total = Object.values(PRISES).reduce((a, x) => a + x[1], 0), pos = new Float32Array(n * total * 4), nor = new Uint8Array(n * total * 4), plages = {}; let r = 0
  const B = p.skel.boneInverses.length, M = new Float32Array(B * 16), t4 = new T.Matrix4()
  for (const k in PRISES) {
    const [clip, f, dur] = PRISES[k], c = biblio().clips[clip], d = dur || c.dur; plages[k] = { a: r, n: f, dur: d }
    p.play(clip, { fade: 0 }); const assis = /^sit/.test(clip); p.noRoot = true; p.seatY = assis ? 0.6 : null; p.hands = null; p.handW = 0
    if (k === "tape") { p.hands = { L: { p: new T.Vector3(0.11, 0.82, 0.36) }, R: { p: new T.Vector3(-0.13, 0.82, 0.36) } }; p.handW = 1 }
    for (let i = 0; i < f; i++) {
      p.t = Math.min(c.dur - 0.01, (i / f) * d); p.rate = 0; p.fade = 0; p.update(1e-4, k === "tape"); p.g.updateMatrixWorld(true)
      for (let b = 0; b < B; b++) { t4.multiplyMatrices(p.bones[b].matrixWorld, p.skel.boneInverses[b]); M.set(t4.elements, b * 16) }
      for (let q = 0; q < n; q++) {
        const v = V[q], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = N[v * 3], b = N[v * 3 + 1], e = N[v * 3 + 2]; let X = 0, Y = 0, Z = 0, A = 0, O = 0, E = 0
        for (let j = 0; j < 4; j++) { const w = W[v * 4 + j] / 255; if (!w) continue; const o = J[v * 4 + j] * 16; X += w * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); Y += w * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); Z += w * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); A += w * (M[o] * a + M[o + 4] * b + M[o + 8] * e); O += w * (M[o + 1] * a + M[o + 5] * b + M[o + 9] * e); E += w * (M[o + 2] * a + M[o + 6] * b + M[o + 10] * e) }
        const u = (r * n + q) * 4; pos[u] = X; pos[u + 1] = Y; pos[u + 2] = Z; nor[u] = A * 127 + 128; nor[u + 1] = O * 127 + 128; nor[u + 2] = E * 127 + 128
      }
      r++
    }
    p.hands = null
  }
  const tex = (a, type) => { const t = new T.DataTexture(a, n, total, T.RGBAFormat, type); t.needsUpdate = true; return t }
  const geo = new T.BufferGeometry(), uv = new Float32Array(n * 2), z3 = new Float32Array(n * 3); V.forEach((v, i) => { uv[i * 2] = U.getX(v); uv[i * 2 + 1] = U.getY(v) }); geo.setAttribute("position", new T.BufferAttribute(z3, 3)); geo.setAttribute("normal", new T.BufferAttribute(z3.slice().fill(0.5), 3)); geo.setAttribute("uv", new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(idx, 1)); geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.3)
  const o = { geo, pos: tex(pos, T.FloatType), nor: tex(nor, T.UnsignedByteType), plages, m }; cuits.set(id, o); return o
}
function habille(c, teinte) {
  const base = material(c.m, teinte), mat = new T.MeshStandardMaterial({ map: base.map, roughness: 0.78, alphaTest: 0.35, side: T.DoubleSide, envMapIntensity: 0.5 })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPos = { value: c.pos }; s.uniforms.uNor = { value: c.nor }; s.uniforms.uT = temps
    s.vertexShader = "attribute vec4 aAnim;uniform sampler2D uPos,uNor;uniform float uT;\nvec3 lit(sampler2D t){float f=fract(uT*aAnim.w+aAnim.z)*aAnim.y;float i=floor(f);int a=int(aAnim.x+i),b=int(aAnim.x+mod(i+1.,aAnim.y));return mix(texelFetch(t,ivec2(gl_VertexID,a),0).xyz,texelFetch(t,ivec2(gl_VertexID,b),0).xyz,f-i);}\n" + s.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal=normalize(lit(uNor)*2.-1.);").replace("#include <begin_vertex>", "vec3 transformed=lit(uPos);")
  }
  mat.customProgramCacheKey = () => "foule"; return mat
}

export class Foule {
  constructor(parent) { this.g = new T.Group(); parent.add(this.g); this.lots = []; this.marcheurs = [] }
  /** gens : [{ x, y, z, ry, prise, taille? }] ; modeles : [[id, teinte]…]. */
  pose(gens, modeles, graine = 1) {
    let s = graine; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646, tas = modeles.map(() => []); gens.forEach((g) => tas[Math.floor(r() * tas.length)].push(g))
    tas.forEach((l, i) => {
      if (!l.length) return; const c = cuire(modeles[i][0]), im = new T.InstancedMesh(c.geo.clone(), habille(c, modeles[i][1]), l.length), a = new Float32Array(l.length * 4), m = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), sc = new T.Vector3()
      l.forEach((g, k) => { const p = c.plages[g.prise], t = g.taille ?? 0.94 + r() * 0.1; m.compose(new T.Vector3(g.x, g.y ?? 0, g.z), q.setFromAxisAngle(Y, g.ry ?? 0), sc.setScalar(t)); im.setMatrixAt(k, m); a.set([p.a, p.n, r(), (0.85 + r() * 0.3) / p.dur], k * 4); g.im = im; g.k = k; g.t = t; g.c = c })
      im.geometry.setAttribute("aAnim", new T.InstancedBufferAttribute(a, 4)); im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; this.g.add(im); this.lots.push(im)
    }); return gens
  }
  /** Change le mouvement d'une personne (salle qui s'agite, fête…). */
  joue(g, prise) { const p = g.c.plages[prise], a = g.im.geometry.attributes.aAnim; a.setXYZW(g.k, p.a, p.n, Math.random(), (0.85 + Math.random() * 0.3) / p.dur); a.needsUpdate = true; g.prise = prise }
  /** Marcheurs : aller-retour en ligne sur un trottoir ou dans un hall. */
  marche(chemins, modeles, graine = 5) { const g = chemins.map((c) => ({ ...c, x: c.a[0], z: c.a[1], y: c.y ?? 0, prise: "marche", u: Math.random(), v: 1.15 + Math.random() * 0.4 })); this.pose(g, modeles, graine); this.marcheurs.push(...g); for (const im of new Set(g.map((x) => x.im))) im.frustumCulled = false }
  pas(dt) {
    if (!this.g.visible) return; const m = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), s = new T.Vector3(), p = new T.Vector3(), touche = new Set()
    for (const g of this.marcheurs) { const L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]); g.u += (dt * g.v) / L; if (g.u > 1) g.u -= 1; p.set(g.a[0] + (g.b[0] - g.a[0]) * g.u, g.y, g.a[1] + (g.b[1] - g.a[1]) * g.u); const e = Math.min(1, Math.min(g.u, 1 - g.u) * L * 0.6); g.im.setMatrixAt(g.k, m.compose(p, q.setFromAxisAngle(Y, Math.atan2(g.b[0] - g.a[0], g.b[1] - g.a[1])), s.setScalar(g.t * e))); touche.add(g.im) }
    for (const im of touche) im.instanceMatrix.needsUpdate = true
  }
  jette() { for (const im of this.lots) { im.geometry.dispose(); im.material.dispose(); im.dispose() } this.g.removeFromParent() }
}
