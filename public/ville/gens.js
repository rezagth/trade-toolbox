/**
 * Personnages : maillages et habits MakeHuman (CC0), mouvements réels de la base CMU (mocap.cs.cmu.edu),
 * squelette commun, fondu entre mouvements, regard, mains (cinématique inverse) et expressions du visage.
 */
import * as T from "three"

const V = T.Vector3, Q = T.Quaternion
let LIB = null
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1)
// Direction des os dans la pose zéro des captures (bras à l'horizontale, jambes écartées)
const ZERO = { LeftArm: [1, 0, 0], LeftForeArm: [1, 0, 0], RightArm: [-1, 0, 0], RightForeArm: [-1, 0, 0], LeftUpLeg: [0.342, -0.94, 0], LeftLeg: [0.342, -0.94, 0], RightUpLeg: [-0.342, -0.94, 0], RightLeg: [-0.342, -0.94, 0] }
const CHILD = { LeftArm: "LeftForeArm", LeftForeArm: "LeftHand", RightArm: "RightForeArm", RightForeArm: "RightHand", LeftUpLeg: "LeftLeg", LeftLeg: "LeftFoot", RightUpLeg: "RightLeg", RightLeg: "RightFoot" }
const MORPHS = ["talk", "smile", "angry", "sad", "blink"]

export async function loadPeople(base, onProgress = () => {}) {
  const get = async (f, k) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`${f} : ${r.status}`); return r[k]() }
  const [meta, bin, cm, cb] = await Promise.all([get("gens.json", "json"), get("gens.bin", "arrayBuffer"), get("mouvements.json", "json"), get("mouvements.bin", "arrayBuffer")])
  onProgress(0.5)
  const imgs = {}
  let done = 0
  await Promise.all(meta.chars.map(async (c) => { const im = new Image(); im.src = `${base}g-${c.id}.webp`; await im.decode(); imgs[c.id] = im; onProgress(0.5 + (0.5 * ++done) / meta.chars.length) }))
  const models = {}
  for (const c of meta.chars) {
    const at = (A, [o, n], k, norm) => new T.BufferAttribute(new A(bin, o, n), k, norm)
    const pos = new Float32Array(c.pos[1]); new Int16Array(bin, ...c.pos).forEach((v, i) => { pos[i] = v / 16000 })
    const attrs = { position: new T.BufferAttribute(pos, 3), normal: new T.BufferAttribute(new Float32Array(Array.from({ length: c.n * 3 }, (_, i) => new Int8Array(bin, ...c.nor)[Math.floor(i / 3) * 4 + (i % 3)] / 127)), 3), uv: at(Uint16Array, c.uv, 2, true), skinIndex: at(Uint8Array, c.jo, 4), skinWeight: at(Uint8Array, c.we, 4, true) }
    const morph = MORPHS.map((k) => { const d = new Float32Array(c.n * 3), I = new Uint16Array(bin, ...c.mo[k][0]), W = new Int16Array(bin, ...c.mo[k][1]); I.forEach((v, i) => { for (let j = 0; j < 3; j++) d[v * 3 + j] = W[i * 3 + j] / 16000 }); return new T.BufferAttribute(d, 3) })
    const geos = c.lod.map((l, i) => {
      const g = new T.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(at(Uint16Array, l, 1))
      if (i === 0) { g.morphAttributes.position = morph; g.morphTargetsRelative = true }
      g.boundingSphere = new T.Sphere(new V(0, 0.9, 0), 1.4); g.boundingBox = new T.Box3(new V(-1, 0, -1), new V(1, 2.1, 1)); return g
    })
    const J = c.joint.map((p) => new V(...p)), idx = Object.fromEntries(meta.bones.map((b, i) => [b, i])), A = {}, dir = {}
    for (const b in CHILD) { dir[b] = J[idx[CHILD[b]]].clone().sub(J[idx[b]]).normalize(); A[b] = new Q().setFromUnitVectors(dir[b], new V(...ZERO[b]).normalize()) }
    A.LeftHand = A.LeftForeArm; A.RightHand = A.RightForeArm
    const leg = J[idx.LeftUpLeg].distanceTo(J[idx.LeftLeg]) + J[idx.LeftLeg].distanceTo(J[idx.LeftFoot])
    models[c.id] = { c, geos, J, idx, A, dir, leg, ankle: J[idx.LeftFoot].y, img: imgs[c.id], tex: {}, male: c.male }
  }
  // Mouvements
  const clips = {}
  for (const n in cm.clips) { const k = cm.clips[n]; clips[n] = { ...k, name: n, q: new Int16Array(cb, k.q, k.n * cm.bones.length * 4), p: new Int16Array(cb, k.p, k.n * 3), dur: k.n / k.fps } }
  LIB = { bones: meta.bones, parent: meta.parent, models, clips, kept: cm.bones }
  return LIB
}

export const biblio = () => LIB
/** Texture du personnage, avec une couleur de vêtement différente si demandé (filtre appliqué à la zone tissu de l'atlas). */
export function material(m, tint) {
  const k = tint ?? ""
  if (!m.tex[k]) {
    const S = tint ? 512 : 1024, cv = document.createElement("canvas"); cv.width = cv.height = S
    const g = cv.getContext("2d"); g.drawImage(m.img, 0, 0, S, S)
    if (tint) { const s = S * 0.625; g.clearRect(0, 0, s, s); g.filter = tint; g.drawImage(m.img, 0, 0, 640, 640, 0, 0, s, s); g.filter = "none" }
    const t = new T.CanvasTexture(cv); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8
    m.tex[k] = new T.MeshStandardMaterial({ map: t, roughness: 0.72, metalness: 0, alphaTest: 0.3, alphaToCoverage: true, side: T.DoubleSide, envMapIntensity: 0.55 })
  }
  return m.tex[k]
}

const q1 = new Q(), q2 = new Q(), q3 = new Q(), v1 = new V(), v2 = new V(), v3 = new V(), v4 = new V(), m1 = new T.Matrix4(), m2 = new T.Matrix4()
function basisQuat(dir, up, out) { v3.copy(dir).normalize(); v4.copy(up).addScaledVector(v3, -up.dot(v3)).normalize(); v2.crossVectors(v3, v4); m1.makeBasis(v3, v4, v2); return out.setFromRotationMatrix(m1) }

export class Person {
  constructor(id, o = {}) {
    const m = (this.m = LIB.models[id]); this.o = o
    this.g = new T.Group(); this.g.name = o.name ?? id
    this.bones = LIB.bones.map((b) => { const x = new T.Bone(); x.name = b; return x })
    this.bones.forEach((b, i) => { const p = LIB.parent[i]; b.position.copy(m.J[i]); if (p >= 0) { b.position.sub(m.J[p]); this.bones[p].add(b) } })
    this.b = Object.fromEntries(LIB.bones.map((n, i) => [n, this.bones[i]]))
    this.skel = new T.Skeleton(this.bones, m.J.map((j) => new T.Matrix4().makeTranslation(-j.x, -j.y, -j.z)))
    this.mesh = new T.SkinnedMesh(m.geos[0], material(m, o.tint)); this.mesh.add(this.bones[0]); this.mesh.bind(this.skel, new T.Matrix4()); this.mesh.castShadow = true; this.mesh.receiveShadow = true
    this.mesh.morphTargetInfluences = [0, 0, 0, 0, 0]; this.mesh.morphTargetDictionary = Object.fromEntries(MORPHS.map((k, i) => [k, i]))
    this.g.add(this.mesh); const s = o.scale ?? 1; this.g.scale.setScalar(s)
    this.K = LIB.kept.map((n) => this.b[n]); this.pre = LIB.kept.map((n) => { const p = LIB.parent[LIB.bones.indexOf(n)]; const a = m.A[LIB.bones[p]]; return a ? a.clone().invert() : null }); this.post = LIB.kept.map((n) => m.A[n] ?? null)
    this.cur = LIB.kept.map(() => new Q()); this.snap = LIB.kept.map(() => new Q()); this.root = new V(0, m.J[0].y, 0); this.rootSnap = new V()
    this.clip = null; this.t = 0; this.fade = 0; this.fadeT = 0.35; this.rate = 1; this.look = null; this.lookW = 0; this.lookDir = new V(0, 0, 1); this.hands = null; this.handW = 0; this.mood = { smile: 0, angry: 0, sad: 0 }; this.talking = 0; this.blinkT = 1 + Math.random() * 4; this.curl = 0.35; this.ph = Math.random() * 100; this.lod = 0; this.seatY = null
    this.cu = { L: [], R: [] }
    for (const s of ["L", "R"]) { const S = s === "L" ? "Left" : "Right", d = m.dir[S + "ForeArm"], up = this.upRest(S); const ax = new V().crossVectors(d, up).normalize(); this.cu[s] = [this.b[S + "FingerBase"], this.b[S + "HandFinger1"], this.b[s + "Thumb"], ax] }
    this.play(o.clip ?? "idleA", { at: Math.random() * 5, fade: 0 })
  }
  upRest(S) { const d = this.m.dir[S + "ForeArm"]; const u = new V(S === "Left" ? -d.y : d.y, Math.abs(d.x), 0); return u.addScaledVector(d, -u.dot(d)).normalize() }
  play(name, { at = 0, fade = 0.35, rate = 1, onEnd = null, force = false } = {}) {
    if (!force && this.clip?.name === name && this.clip.loop) { this.rate = rate; return this }
    const c = LIB.clips[name]; if (!c) throw new Error("mouvement inconnu : " + name)
    if (this.clip && fade > 0) { this.cur.forEach((q, i) => this.snap[i].copy(q)); this.rootSnap.copy(this.root); this.fade = fade; this.fadeT = fade } else this.fade = 0
    this.clip = c; this.t = at % c.dur; this.rate = rate; this.onEnd = onEnd; this.ended = false; return this
  }
  sample() {
    const c = this.clip, n = LIB.kept.length, f = this.t * c.fps; let i = Math.floor(f), j = i + 1; const a = f - i
    if (c.loop) { i %= c.n; j %= c.n } else { i = Math.min(i, c.n - 1); j = Math.min(j, c.n - 1) }
    const w = this.fade > 0 ? 1 - this.fade / this.fadeT : 1, e = w * w * (3 - 2 * w)
    for (let k = 0; k < n; k++) {
      const u = (i * n + k) * 4, v = (j * n + k) * 4, q = c.q
      q1.set(q[u] / 32767, q[u + 1] / 32767, q[u + 2] / 32767, q[u + 3] / 32767); q2.set(q[v] / 32767, q[v + 1] / 32767, q[v + 2] / 32767, q[v + 3] / 32767); q1.slerp(q2, a).normalize()
      if (e < 1) { q2.copy(q1); q1.copy(this.snap[k]).slerp(q2, e) }
      this.cur[k].copy(q1); const b = this.K[k].quaternion; b.copy(q1); if (this.pre[k]) b.premultiply(this.pre[k]); if (this.post[k]) b.multiply(this.post[k])
    }
    const L = this.m.leg, p = c.p; v1.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); v2.set(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]); v1.lerp(v2, a).multiplyScalar(L / 4000)
    if (this.noRoot) { v1.x *= this.noRoot === true ? 0 : this.noRoot; v1.z *= this.noRoot === true ? 0 : this.noRoot }
    if (e < 1) { v2.copy(v1); v1.copy(this.rootSnap).lerp(v2, e) }
    this.root.copy(v1); this.b.Hips.position.copy(v1)
  }
  /** Avance d'un pas de temps. `near` : regard, mains, visage calculés seulement quand la caméra est proche. */
  update(dt, near = true) {
    const c = this.clip
    this.t += dt * this.rate; if (this.fade > 0) this.fade = Math.max(0, this.fade - dt)
    if (this.t >= c.dur) { if (c.loop) this.t %= c.dur; else if (!this.ended) { this.ended = true; this.t = c.dur - 1e-3; const f = this.onEnd; this.onEnd = null; if (f) f(this) } else this.t = c.dur - 1e-3 }
    this.ph += dt
    this.sample()
    const B = this.b
    // Respiration
    q1.setFromAxisAngle(X, Math.sin(this.ph * 1.6) * 0.012 * (1 + (this.stress ?? 0))); B.Spine1.quaternion.multiply(q1)
    // Pieds au sol : la hanche suit le pied le plus bas (ou l'assise de la chaise)
    if (this.seatY != null) { B.Hips.position.y = T.MathUtils.lerp(B.Hips.position.y, this.seatY, this.seatW ?? 1) }
    this.g.updateMatrixWorld(true)
    if (this.seatY == null) { const s = this.g.scale.y, y0 = this.g.matrixWorld.elements[13]; const y = Math.min(v1.setFromMatrixPosition(B.LeftFoot.matrixWorld).y, v2.setFromMatrixPosition(B.RightFoot.matrixWorld).y); const d = (y - y0) / s - this.m.ankle; if (this.clip.name !== "run" && this.clip.name !== "cheer" || d < 0) { B.Hips.position.y -= d; } }
    // Doigts légèrement repliés
    for (const s of ["L", "R"]) { const [a, b, t, ax] = this.cu[s]; const k = this.curlS?.[s] ?? this.curl; a.quaternion.setFromAxisAngle(ax, -k * 0.6); b.quaternion.setFromAxisAngle(ax, -k * 1.1); t.quaternion.setFromAxisAngle(ax, -k * 0.35) }
    if (near) { this.solveHands(dt); this.solveLook(dt); this.face(dt) }
  }
  /** Mains posées sur des cibles du monde (clavier, téléphone, gobelet) : hands = { L:{p,up}, R:{p,up} }. */
  solveHands(dt) {
    const want = this.hands ? 1 : 0; this.handW += (want - this.handW) * Math.min(1, dt * 6); if (this.handW < 0.01) return
    if (this.hands) this.lastHands = this.hands
    this.g.updateMatrixWorld(true)
    for (const s of ["L", "R"]) { const h = this.lastHands?.[s]; if (h) this.ik(s, h.p, h.up ?? Y, h.pole, this.handW, h.hand) }
  }
  ik(s, target, up, pole, w, handDir) {
    const S = s === "L" ? "Left" : "Right", a = this.b[S + "Arm"], f = this.b[S + "ForeArm"], h = this.b[S + "Hand"], sc = this.g.scale.x, J = this.m.J, ix = this.m.idx
    const la = J[ix[S + "Arm"]].distanceTo(J[ix[S + "ForeArm"]]) * sc, lf = J[ix[S + "ForeArm"]].distanceTo(J[ix[S + "Hand"]]) * sc
    const A = new V().setFromMatrixPosition(a.matrixWorld), d = target.clone().sub(A); const L = T.MathUtils.clamp(d.length(), 0.12, (la + lf) * 0.995); d.normalize()
    const P = (pole ? pole.clone() : new V((s === "L" ? 0.7 : -0.7), -1, -0.35).applyQuaternion(this.g.getWorldQuaternion(q3))); P.addScaledVector(d, -P.dot(d)).normalize()
    const ca = (la * la + L * L - lf * lf) / (2 * la * L), x = la * ca, y = la * Math.sqrt(Math.max(0, 1 - ca * ca)); const E = A.clone().addScaledVector(d, x).addScaledVector(P, y), H = A.clone().addScaledVector(d, L)
    const set = (bone, name, dir, u) => { const g = basisQuat(dir, u, new Q()).multiply(basisQuat(this.m.dir[name], this.upRest(S), new Q()).invert()); const pq = bone.parent.getWorldQuaternion(new Q()).invert().multiply(g); bone.quaternion.slerp(pq, w); bone.updateMatrixWorld(true) }
    set(a, S + "Arm", E.clone().sub(A), P.clone().negate().add(new V(0, 0.4, 0))); const fd = H.clone().sub(E); set(f, S + "ForeArm", fd, up)
    // La main suit l'avant-bras ou une direction donnée
    const g = basisQuat(handDir ?? fd, up, new Q()).multiply(basisQuat(this.m.dir[S + "ForeArm"], this.upRest(S), new Q()).invert()); const pq = h.parent.getWorldQuaternion(new Q()).invert().multiply(g); h.quaternion.slerp(pq, w); h.updateMatrixWorld(true)
  }
  solveLook(dt) {
    const want = this.look ? 1 : 0; this.lookW += (want - this.lookW) * Math.min(1, dt * 3.5); if (this.lookW < 0.01) return
    const H = this.b.Head, p = v1.setFromMatrixPosition(H.matrixWorld); if (this.look) { const t = typeof this.look === "function" ? this.look(v2) : this.look; v2.copy(t).sub(p).normalize(); this.lookDir.lerp(v2, Math.min(1, dt * 5)).normalize() }
    const chest = this.b.Spine1.getWorldQuaternion(q1), fw = v2.set(0, 0, 1).applyQuaternion(chest), ang = fw.angleTo(this.lookDir), mx = 1.15; const d = v3.copy(fw); if (ang > 1e-3) d.lerp(this.lookDir, Math.min(1, mx / Math.max(ang, mx))).normalize()
    m2.lookAt(d, new V(), Y); q2.setFromRotationMatrix(m2)
    // réparti entre le cou et la tête
    for (const [bn, k] of [["Neck1", 0.4], ["Head", 1]]) { const b = this.b[bn]; const pq = b.parent.getWorldQuaternion(q3).invert().multiply(q2); b.quaternion.slerp(pq, k * this.lookW * 0.85); b.updateMatrixWorld(true) }
  }
  face(dt) {
    const I = this.mesh.morphTargetInfluences; if (!I) return; const k = Math.min(1, dt * 5), M = this.mood
    this.blinkT -= dt; if (this.blinkT < -0.14) this.blinkT = 1.8 + Math.random() * 4.5
    const talk = this.talking > 0 ? Math.max(0, 0.32 + 0.35 * Math.sin(this.ph * 17) * Math.sin(this.ph * 5.3 + 1) + 0.2 * Math.sin(this.ph * 29)) * this.talking : 0
    I[0] += (talk - I[0]) * Math.min(1, dt * 22); I[1] += (M.smile - I[1]) * k; I[2] += (M.angry - I[2]) * k; I[3] += (M.sad - I[3]) * k; I[4] = this.blinkT < 0 ? Math.sin((-this.blinkT / 0.14) * Math.PI) : 0
  }
  setLod(l) { if (l === this.lod) return; this.lod = l; this.mesh.geometry = this.m.geos[l]; if (l === 0) this.mesh.morphTargetInfluences ??= [0, 0, 0, 0, 0] }
  headPos(out = new V()) { return out.setFromMatrixPosition(this.b.Head.matrixWorld) }
  /** Position et orientation de départ d'une prise à deux, dans son repère commun. */
  static startOf(name, model) { const c = LIB.clips[name], L = LIB.models[model].leg / 4000, h = new Q(c.q[0] / 32767, c.q[1] / 32767, c.q[2] / 32767, c.q[3] / 32767), f = Z.clone().applyQuaternion(h); return { x: c.p[0] * L, z: c.p[2] * L, ry: Math.atan2(f.x, f.z) } }
}
