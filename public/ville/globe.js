/** Le globe : bureaux, rivaux, flux de capitaux, et la nuit qui avance pour de vrai. Continents : Natural Earth (domaine public). */
import * as T from "three"
import { VILLES } from "./plateau.js"
import { RIVAUX } from "./jeu.js"

const Ry = 10, V = T.Vector3
export const surGlobe = (lat, lon, r = Ry) => { const a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180; return new V(Math.cos(a) * Math.sin(o) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(o) * r) }

export class Globe {
  constructor(canvas) {
    const s = (this.scene = new T.Scene()); s.background = new T.Color(0x04070d); this.cam = new T.PerspectiveCamera(36, 1, 0.1, 400); this.cam.position.copy(surGlobe(30, -30, 34))
    this.ctl = new T.OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enabled: false, enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 15, maxDistance: 46, autoRotate: true, autoRotateSpeed: 0.35 }); this.ctl.addEventListener("start", () => (this.ctl.autoRotate = false))
    this.uS = { value: new V(1, 0, 0) }; this.uT = { value: 0 }
    s.add(new T.Mesh(new T.SphereGeometry(Ry - 0.06, 72, 48), new T.ShaderMaterial({ uniforms: { uS: this.uS }, vertexShader: "varying vec3 n;varying vec3 w;void main(){n=normalize(position);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}", fragmentShader: "varying vec3 n;varying vec3 w;uniform vec3 uS;void main(){float d=smoothstep(-.18,.3,dot(n,uS));float f=pow(1.-max(dot(n,normalize(cameraPosition-w)),0.),3.);gl_FragColor=vec4(mix(vec3(.012,.02,.045),vec3(.035,.085,.15),d)+f*vec3(.1,.25,.5)*(.35+d),1.);}" })))
    s.add(new T.Mesh(new T.SphereGeometry(Ry * 1.13, 64, 40), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uS: this.uS }, vertexShader: "varying vec3 n;varying vec3 w;void main(){n=normalize(position);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}", fragmentShader: "varying vec3 n;varying vec3 w;uniform vec3 uS;void main(){float k=pow(max(0.,dot(n,-normalize(cameraPosition-w))*-1.+.62),4.);float d=.35+.65*smoothstep(-.3,.4,dot(n,uS));gl_FragColor=vec4(vec3(.2,.48,1.)*k*d,k);}" })))
    const et = []; for (let i = 0; i < 1400; i++) { const v = new V().randomDirection().multiplyScalar(180); et.push(v.x, v.y, v.z) } const ge = new T.BufferGeometry(); ge.setAttribute("position", new T.Float32BufferAttribute(et, 3)); s.add(new T.Points(ge, new T.PointsMaterial({ color: 0xaebdd4, size: 0.35, transparent: true, opacity: 0.8 })))
    this.mobiles = new T.Group(); s.add(this.mobiles); this.arcs = []; this.piliers = []
  }
  async charge(base) {
    const a = new Int16Array(await (await fetch(base + "terre.bin")).arrayBuffer()), n = a.length / 2, p = new Float32Array(n * 3), k = new Float32Array(n); for (let i = 0; i < n; i++) { const v = surGlobe(a[i * 2] / 100, a[i * 2 + 1] / 100, Ry + 0.01); p.set([v.x, v.y, v.z], i * 3); k[i] = Math.random() } const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("k", new T.BufferAttribute(k, 1))
    this.scene.add(new T.Points(g, new T.ShaderMaterial({ transparent: true, uniforms: { uS: this.uS, uT: this.uT, uH: (this.uH = { value: 800 }) }, vertexShader: "attribute float k;varying float d,l,f;uniform vec3 uS;uniform float uH;void main(){vec3 n=normalize(position);d=smoothstep(-.12,.25,dot(n,uS));l=k;vec4 p=modelViewMatrix*vec4(position,1.);f=smoothstep(.02,.3,dot(normalize(normalMatrix*n),normalize(-p.xyz)));gl_PointSize=uH*.0035*34./-p.z*1.15;gl_Position=projectionMatrix*p;}", fragmentShader: "varying float d,l,f;uniform float uT;void main(){vec2 c=gl_PointCoord-.5;if(dot(c,c)>.21)discard;vec3 nuit=l>.8?vec3(1.,.72,.34)*(.75+.25*sin(uT*2.+l*90.)):vec3(.13,.2,.32);gl_FragColor=vec4(mix(nuit,vec3(.62,.8,.95),d),f);}" })))
  }
  /** Met à jour piliers et flux selon la partie. */
  maj(jeu, sel) {
    this.mobiles.clear(); this.arcs = []; const s = jeu.s, Y = new V(0, 1, 0), O = jeu.ouverts
    const pil = (lat, lon, h, c, r) => { const a = surGlobe(lat, lon), n = a.clone().normalize(), m = new T.Mesh(new T.CylinderGeometry(r, r, h, 12), new T.MeshBasicMaterial({ color: c })); m.position.copy(a).addScaledVector(n, h / 2); m.quaternion.setFromUnitVectors(Y, n); const t = new T.Mesh(new T.RingGeometry(r * 2, r * 2.7, 28), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, transparent: true, opacity: 0.8 })); t.position.copy(a).addScaledVector(n, 0.05); t.quaternion.setFromUnitVectors(new V(0, 0, 1), n); this.mobiles.add(m, t) }
    for (const k in VILLES) { const v = VILLES[k], b = s.bur[k]; pil(v.lat, v.lon, b.o ? 0.5 + b.niv * 0.42 : 0.16, k === sel ? 0xffffff : b.o ? 0x35cf8b : 0x5a6b7e, b.o ? 0.13 : 0.08) }
    for (const r of RIVAUX) { const e = s.riv.find((x) => x.id === r.id); pil(r.lat, r.lon, 0.25 + e.enc / 52000, 0xff6257, 0.09) }
    const arc = (A, B, c, v) => { const a = surGlobe(A.lat, A.lon), b = surGlobe(B.lat, B.lon), d = a.distanceTo(b), m = a.clone().add(b).normalize().multiplyScalar(Ry + d * 0.36), cu = new T.QuadraticBezierCurve3(a, m, b); this.mobiles.add(new T.Line(new T.BufferGeometry().setFromPoints(cu.getPoints(60)), new T.LineBasicMaterial({ color: c, transparent: true, opacity: 0.42 }))); for (let i = 0; i < 3; i++) { const p = new T.Mesh(new T.SphereGeometry(0.075, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff })); this.mobiles.add(p); this.arcs.push({ cu, p, t: i / 3, v }) } }
    O.forEach((k, i) => { if (i) arc(VILLES[O[0]], VILLES[k], 0x4fd6a0, 0.11); if (i > 1) arc(VILLES[O[i - 1]], VILLES[k], 0x4aa3ff, 0.09) })
  }
  vise(lat, lon, d = 24) { this.but = surGlobe(Math.max(-35, Math.min(48, lat + 6)), lon, d); this.ctl.autoRotate = false }
  pas(dt, utc, w, h) { this.uT.value += dt; const o = (12 - utc) * 15; this.uS.value.copy(surGlobe(-14, o, 1)); this.cam.aspect = w / h; this.cam.fov = w < h ? 58 : 36; this.cam.updateProjectionMatrix(); if (this.uH) this.uH.value = h * Math.min(devicePixelRatio, 1.75); for (const a of this.arcs) { a.t = (a.t + dt * a.v) % 1; a.cu.getPoint(a.t, a.p.position) } if (this.but) { const d = this.cam.position.length(), D = this.but.length(); this.cam.position.normalize().lerp(this.but.clone().normalize(), 1 - Math.exp(-dt * 3)).normalize().multiplyScalar(d + (D - d) * (1 - Math.exp(-dt * 3))); if (this.cam.position.distanceTo(this.but) < 0.08) this.but = null } this.ctl.update() }
  /** Position à l'écran d'un point du globe, ou null s'il est derrière. */
  ecran(lat, lon, w, h, r = Ry + 1.5) { const p = surGlobe(lat, lon, r); if (surGlobe(lat, lon, 1).dot(this.cam.position.clone().normalize()) < 0.32) return null; p.project(this.cam); return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * h] }
}
