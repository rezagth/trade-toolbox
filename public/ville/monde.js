/**
 * Décor : le quartier (rues, immeubles, parc, bar), le siège en coupe et ses étages, le ciel selon l'heure de New York,
 * la circulation, et les grilles de déplacement (où l'on peut marcher).
 */
import * as T from "three"

export const FH = 4.2, W = 34, D = 18, Z0 = -10, Z1 = 8, SOL = 0.2
export const etageY = (f) => SOL + 0.3 + f * FH
const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
export const R = rng(4242)

// ─── Textures dessinées ─────────────────────────────────────────────────────
export function toile(w, h, draw, o = {}) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"); draw(g, w, h)
  const t = new T.CanvasTexture(cv); if (!o.data) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (o.rep !== false) t.wrapS = t.wrapT = T.RepeatWrapping
  t.userData = { cv, g }; return t
}
function bruit(g, w, h, n, a, dark = true) { for (let i = 0; i < n; i++) { const v = R(); g.fillStyle = v > 0.5 || !dark ? `rgba(255,255,255,${a * R()})` : `rgba(0,0,0,${a * R()})`; const s = 0.6 + R() * 2; g.fillRect(R() * w, R() * h, s, s) } }
const TEX = {
  asphalte: () => toile(512, 512, (g, w, h) => { g.fillStyle = "#2b2d31"; g.fillRect(0, 0, w, h); bruit(g, w, h, 26000, 0.16); g.strokeStyle = "rgba(0,0,0,.35)"; for (let i = 0; i < 7; i++) { g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) g.lineTo((x += (R() - 0.5) * 90), (y += (R() - 0.5) * 90)); g.stroke() } }),
  trottoir: () => toile(512, 512, (g, w, h) => { g.fillStyle = "#8d8a84"; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 128 + R() * 24; g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124) } bruit(g, w, h, 16000, 0.12); for (let i = 0; i < 26; i++) { g.fillStyle = "rgba(30,28,26,.35)"; g.beginPath(); g.arc(R() * w, R() * h, 1 + R() * 3, 0, 7); g.fill() } }),
  marbre: () => toile(512, 512, (g, w, h) => { g.fillStyle = "#d9d4ca"; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(110,100,88,${0.05 + R() * 0.16})`; g.lineWidth = 0.6 + R() * 2.4; g.beginPath(); let x = R() * w, y = R() * h; g.moveTo(x, y); for (let k = 0; k < 12; k++) g.lineTo((x += (R() - 0.3) * 60), (y += (R() - 0.4) * 50)); g.stroke() } g.strokeStyle = "rgba(80,74,66,.5)"; g.lineWidth = 2; g.strokeRect(0, 0, w / 2, h / 2); g.strokeRect(w / 2, 0, w / 2, h / 2); g.strokeRect(0, h / 2, w / 2, h / 2); g.strokeRect(w / 2, h / 2, w / 2, h / 2) }),
  moquette: () => toile(256, 256, (g, w, h) => { g.fillStyle = "#474a50"; g.fillRect(0, 0, w, h); g.fillStyle = "#404349"; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); bruit(g, w, h, 22000, 0.13) }),
  parquet: () => toile(512, 512, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = -1; x < 3; x++) { const v = R() * 22; g.fillStyle = `rgb(${92 + v},${60 + v * 0.8},${38 + v * 0.6})`; const ox = (y % 2) * 110; g.fillRect(x * 220 + ox, y * 64, 219, 63); g.strokeStyle = "rgba(40,22,12,.18)"; for (let k = 0; k < 7; k++) { g.beginPath(); const yy = y * 64 + 6 + k * 8; g.moveTo(x * 220 + ox, yy); g.bezierCurveTo(x * 220 + ox + 70, yy + R() * 5, x * 220 + ox + 140, yy - R() * 5, x * 220 + ox + 219, yy); g.stroke() } } }),
  bois: () => toile(256, 256, (g, w, h) => { g.fillStyle = "#6a4327"; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? "30,16,8" : "150,100,60"},${0.08 + R() * 0.16})`; const y = R() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + R() * 10, 170, y - R() * 10, w, y); g.stroke() } }),
  herbe: () => toile(256, 256, (g, w, h) => { g.fillStyle = "#3d5a2e"; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.strokeStyle = `rgba(${50 + R() * 70},${90 + R() * 70},${30 + R() * 30},.5)`; const x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 3, y - 3 - R() * 4); g.stroke() } }),
}
/** Façades : couleur + fenêtres allumées (carte d'émission), à l'échelle du monde. */
function facade(kind, seed) {
  const r = rng(seed), cols = 8, rows = 8, S = 1024, cw = S / cols, rh = S / rows
  const lit = document.createElement("canvas"); lit.width = lit.height = S; const L = lit.getContext("2d"); L.fillStyle = "#000"; L.fillRect(0, 0, S, S)
  const rgh = document.createElement("canvas"); rgh.width = rgh.height = S; const Q = rgh.getContext("2d"); Q.fillStyle = kind === "verre" ? "#303030" : "#e6e6e6"; Q.fillRect(0, 0, S, S)
  const t = toile(S, S, (g) => {
    const base = { calcaire: "#b8aa92", granit: "#8c8a86", brique: "#7a4a3a", verre: "#26323d", bronze: "#4a3c2e" }[kind]
    g.fillStyle = base; g.fillRect(0, 0, S, S); bruit(g, S, S, kind === "verre" ? 2000 : 30000, 0.1)
    if (kind === "brique") for (let y = 0; y < S; y += 8) { g.fillStyle = "rgba(30,14,10,.28)"; g.fillRect(0, y, S, 1.2); for (let x = (y / 8) % 2 ? 0 : 9; x < S; x += 18) g.fillRect(x, y, 1.2, 8) }
    if (kind === "calcaire" || kind === "granit") for (let y = 0; y < S; y += 32) { g.fillStyle = "rgba(40,32,20,.16)"; g.fillRect(0, y, S, 1.5); for (let x = (y / 32) % 2 ? 0 : 32; x < S; x += 64) g.fillRect(x, y, 1.5, 32) }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const X = x * cw, Y = y * rh, m = kind === "verre" ? 3 : kind === "bronze" ? 12 : 34, mt = kind === "verre" ? 4 : kind === "bronze" ? 10 : 22, ww = cw - 2 * m, wh = rh - mt * (kind === "verre" ? 2.6 : 2.2)
      if (kind !== "verre") { g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(X + m - 4, Y + mt - 4, ww + 8, wh + 8); g.fillStyle = "rgba(255,250,235,.25)"; g.fillRect(X + m - 6, Y + mt + wh + 3, ww + 12, 6) }
      const sky = g.createLinearGradient(0, Y + mt, 0, Y + mt + wh), k = r(); sky.addColorStop(0, k > 0.5 ? "#5d7488" : "#42566a"); sky.addColorStop(1, "#1c262f"); g.fillStyle = sky; g.fillRect(X + m, Y + mt, ww, wh)
      Q.fillStyle = "#1c1c1c"; Q.fillRect(X + m, Y + mt, ww, wh)
      if (r() > 0.6) { g.fillStyle = "rgba(225,220,205,.35)"; g.fillRect(X + m, Y + mt, ww, wh * (0.2 + r() * 0.5)) }
      g.fillStyle = kind === "verre" ? "#11181f" : "#2a2622"; g.fillRect(X + m + ww / 2 - 1.5, Y + mt, 3, wh); if (kind !== "verre") g.fillRect(X + m, Y + mt + wh / 2 - 1.5, ww, 3)
      const on = r(); if (on > 0.52) { const warm = r() > 0.35; L.fillStyle = warm ? `rgba(255,${196 + r() * 30},${120 + r() * 50},${0.5 + r() * 0.5})` : `rgba(215,232,255,${0.45 + r() * 0.5})`; L.fillRect(X + m + 2, Y + mt + 2, ww - 4, wh - 4); L.fillStyle = "rgba(0,0,0,.4)"; if (r() > 0.5) L.fillRect(X + m + r() * ww * 0.6, Y + mt + wh * 0.5, ww * 0.25, wh * 0.5); L.fillStyle = "#000"; L.fillRect(X + m + ww / 2 - 1.5, Y + mt, 3, wh) }
    }
  })
  const e = new T.CanvasTexture(lit); e.colorSpace = T.SRGBColorSpace; e.wrapS = e.wrapT = T.RepeatWrapping; e.anisotropy = 4
  const q = new T.CanvasTexture(rgh); q.wrapS = q.wrapT = T.RepeatWrapping
  return new T.MeshStandardMaterial({ map: t, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: q, roughness: 1, metalness: kind === "verre" ? 0.55 : 0.05, envMapIntensity: kind === "verre" ? 1.1 : 0.5 })
}

const std = (c, r = 0.7, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o })
const glow = (c, i = 1) => new T.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: i, roughness: 0.5 })

export function construire(scene, renderer) {
  const M = {
    asphalte: std(0xffffff, 0.92, 0, { map: TEX.asphalte() }), trottoir: std(0xffffff, 0.9, 0, { map: TEX.trottoir() }), marbre: std(0xe6dac8, 0.3, 0, { map: TEX.marbre(), envMapIntensity: 0.45 }), moquette: std(0xffffff, 0.97, 0, { map: TEX.moquette() }), parquet: std(0xffffff, 0.45, 0, { map: TEX.parquet() }), bois: std(0xffffff, 0.45, 0, { map: TEX.bois() }), herbe: std(0xffffff, 1, 0, { map: TEX.herbe() }),
    beton: std(0xb4aea4, 0.88), betonF: std(0x55585d, 0.9), pierre: std(0xc9bda6, 0.85), pierreC: std(0xe0d8c8, 0.75), acier: std(0xa4adb5, 0.32, 0.85), noir: std(0x1a1d21, 0.45, 0.3), noirMat: std(0x141619, 0.75), blanc: std(0xe2dfd9, 0.6), mur: std(0xd8d2c8, 0.92), briqueI: std(0x6b382a, 0.92), murS: std(0x2a3038, 0.85), cuir: std(0x3a2219, 0.5), cuirN: std(0x17191c, 0.5), rouge: std(0x9b1f1a, 0.6), laiton: std(0xb08d45, 0.3, 0.9), feuille: std(0x47682f, 0.9, 0, { side: T.DoubleSide }), ecorce: std(0x4b3b2d, 0.95), peinture: std(0xd9d6cc, 0.8), jaune: std(0xe3a81f, 0.7), sapin: std(0x1f4427, 0.95),
    verre: new T.MeshPhysicalMaterial({ color: 0xdde8ec, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.09, envMapIntensity: 0.9, depthWrite: false, side: T.DoubleSide }),
    verreT: new T.MeshStandardMaterial({ color: 0x6d8494, roughness: 0.06, metalness: 0.85, transparent: true, opacity: 0.45, envMapIntensity: 1.3, depthWrite: false }),
    plafond: glow(0xfff1dc, 1.1), neon: glow(0xffc98a, 2), lampe: glow(0xffd9a6, 0), feuR: glow(0xff2a1a, 3), balise: glow(0xff2a1a, 4), led: glow(0x59d6e6, 2.4), guirlande: glow(0xffd27a, 3), dore: std(0xd8a83a, 0.3, 0.8),
    f_calcaire: facade("calcaire", 11), f_granit: facade("granit", 23), f_brique: facade("brique", 37), f_verre: facade("verre", 41), f_bronze: facade("bronze", 53),
  }
  // ── Fusion des formes par matériau et par groupe (peu d'appels de rendu) ──
  const lots = new Map(), G = {}
  const groupe = (k) => (G[k] ??= (() => { const g = new T.Group(); g.name = k; scene.add(g); return g })())
  let courant = "ville"
  function pose(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) { const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ")), new T.Vector3(1, 1, 1)); geo.applyMatrix4(m); const k = courant + "|" + mat; if (!lots.has(k)) lots.set(k, []); if (geo.index) geo = geo.toNonIndexed(); for (const a of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(a)) geo.deleteAttribute(a); lots.get(k).push(geo) }
  /** Boîte dont la texture garde l'échelle du monde (u = mètres / tile). */
  function boite(w, h, d, mat, x, y, z, ry = 0, tile = 2, rx = 0, rz = 0) {
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, dim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], t = Array.isArray(tile) ? tile : [tile, tile]
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, (uv.getX(k) * dim[f][0]) / t[0], (uv.getY(k) * dim[f][1]) / t[1]) }
    pose(g, mat, x, y, z, ry, rx, rz)
  }
  const cyl = (rt, rb, h, mat, x, y, z, seg = 16, rx = 0, rz = 0) => pose(new T.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, 0, rx, rz)
  const sph = (r, mat, x, y, z, s = 12) => pose(new T.SphereGeometry(r, s, Math.max(6, s * 0.7)), mat, x, y, z)
  function sol(w, d, mat, x, y, z, tile = 4) { const g = new T.PlaneGeometry(w, d), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile); g.rotateX(-Math.PI / 2); pose(g, mat, x, y, z) }
  const panneau = (w, h, tex, x, y, z, ry = 0, g = courant, o = {}) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), o.mat ?? new T.MeshBasicMaterial({ map: tex, toneMapped: false, ...o })); m.position.set(x, y, z); m.rotation.y = ry; groupe(g).add(m); return m }
  const plaque = (txt, w, x, y, z, ry, bg, fg, font = "700 58px Georgia, serif") => { const t = toile(1024, 128, (c, cw, ch) => { c.fillStyle = bg; c.fillRect(0, 0, cw, ch); c.fillStyle = fg; c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(txt, cw / 2, ch / 2 + 4, cw - 40) }, { rep: false }); return panneau(w, w / 8, t, x, y, z, ry, courant, { mat: std(0xffffff, 0.6, 0, { map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.35 }) }) }

  // ─── Grilles de déplacement ───────────────────────────────────────────────
  const zones = {}
  function zone(id, x0, z0, x1, z1, c, y) { const w = Math.ceil((x1 - x0) / c), h = Math.ceil((z1 - z0) / c); return (zones[id] = { id, x0, z0, c, w, h, y, b: new Uint8Array(w * h) }) }
  const peindre = (z, x0, z0, x1, z1, v) => { for (let j = Math.max(0, Math.floor((z0 - z.z0) / z.c)); j < Math.min(z.h, Math.ceil((z1 - z.z0) / z.c)); j++) for (let i = Math.max(0, Math.floor((x0 - z.x0) / z.c)); i < Math.min(z.w, Math.ceil((x1 - z.x0) / z.c)); i++) z.b[j * z.w + i] = v }
  const ETAGES = [0, 1, 2, 3, 4].map((f) => { const z = zone(f, -W / 2, Z0, W / 2, Z1, 0.3, etageY(f)); z.b.fill(1); peindre(z, -W / 2, Z0, W / 2, Z0 + 0.55, 0); peindre(z, -W / 2, Z1 - 0.45, W / 2, Z1, 0); peindre(z, -W / 2, Z0, -W / 2 + 0.5, Z1, 0); peindre(z, W / 2 - 0.5, Z0, W / 2, Z1, 0); return z })
  const bloc = (f, x, z, w, d, m = 0.22) => peindre(ETAGES[f], x - w / 2 - m, z - d / 2 - m, x + w / 2 + m, z + d / 2 + m, 0)
  const rue = zone("rue", -78, -34, 78, 74, 0.75, SOL) // tout est fermé, puis on ouvre trottoirs et places

  // ─── Sol, rues, trottoirs ─────────────────────────────────────────────────
  courant = "ville"
  sol(700, 700, "betonF", 0, -0.04, 0, 12)
  const AV = [12.5, 21.5], AR = [-29, -20], XS = 26, LX = 9 // avenue (z), rue arrière (z), rues latérales (x = ±XS, largeur LX)
  sol(400, AV[1] - AV[0], "asphalte", 0, 0.0, 17, 7); sol(400, AR[1] - AR[0], "asphalte", 0, 0.0, -24.5, 7)
  for (const s of [-1, 1]) sol(LX, 400, "asphalte", s * XS, 0.005, 0, 7)
  // Îlots : trottoir en granit surélevé
  const blocsX = [[-150, -XS - LX / 2], [-XS + LX / 2, XS - LX / 2], [XS + LX / 2, 150]], blocsZ = [[-150, AR[0]], [AR[1], AV[0]], [AV[1], 80]]
  for (const [x0, x1] of blocsX) for (const [z0, z1] of blocsZ) { boite(x1 - x0, SOL, z1 - z0, "trottoir", (x0 + x1) / 2, SOL / 2, (z0 + z1) / 2, 0, 5); boite(x1 - x0 + 0.3, SOL * 0.86, z1 - z0 + 0.3, "beton", (x0 + x1) / 2, SOL * 0.43, (z0 + z1) / 2) }
  const trait = (w, d, x, z, m = "peinture") => sol(w, d, m, x, 0.012, z)
  for (let i = -140; i < 140; i += 6) { if (Math.abs(Math.abs(i + 1.5) - XS) > 8) { trait(3, 0.14, i + 1.5, 17); trait(3, 0.14, i + 1.5, -24.5) } if (Math.abs(i + 1.5 - 17) > 8 && Math.abs(i + 1.5 + 24.5) > 8) for (const s of [-1, 1]) trait(0.14, 3, s * XS, i + 1.5) }
  for (const s of [-1, 1]) for (const [zc, zw] of [[17, 9], [-24.5, 9]]) {
    for (let k = -4; k <= 4; k++) { for (const e of [-1, 1]) { trait(0.55, 3.2, s * XS + k * 1.0, zc + e * (zw / 2 + 1.9)); trait(3.2, 0.55, s * XS + e * (LX / 2 + 1.9), zc + k * 1.0) } }
    trait(0.35, 4, s * XS + LX / 2 + 4.6, zc - 2.2); trait(0.35, 4, s * XS - LX / 2 - 4.6, zc + 2.2)
  }
  for (let k = -4; k <= 4; k++) trait(0.55, 3.4, k * 1.0, 17 + 0, "peinture") // passage devant le siège (dessiné en travers plus bas)
  // Passage central devant le siège
  for (let k = -4; k <= 4; k++) trait(3.4, 0.55, 0, 17 + k * 1.0)
  // Zones où l'on marche
  peindre(rue, -78, Z1 + 0.7, 78, AV[0] - 0.4, 1); peindre(rue, -78, AV[1] + 0.4, 78, AV[1] + 4.6, 1)
  for (const s of [-1, 1]) { const a = s * (XS - LX / 2 - 0.4), b = s * (W / 2 + 0.8); peindre(rue, Math.min(a, b), AR[1] + 0.4, Math.max(a, b), AV[0], 1); const c = s * (XS + LX / 2 + 0.4), d = s * (XS + LX / 2 + 2.6); peindre(rue, Math.min(c, d), AR[1] + 0.4, Math.max(c, d), AV[0], 1); peindre(rue, Math.min(a, d) , 9.2, Math.max(a, d), 12.1, 1); peindre(rue, Math.min(a, d), 22, Math.max(a, d), 25, 1); for (const e of [-1, 1]) { const x = s * XS + e * (LX / 2 + 1.9); peindre(rue, x - 1.5, AV[0] - 1, x + 1.5, AV[1] + 1, 1) } }
  peindre(rue, -1.7, AV[0] - 1, 1.7, AV[1] + 1, 1); peindre(rue, -20, AR[1] + 0.4, 20, Z0 - 0.8, 1)

  // Baie au sud : l'eau, le quai et ses garde-corps
  M.baie = new T.MeshStandardMaterial({ color: 0x24434f, roughness: 0.12, metalness: 0.35, envMapIntensity: 1.2 }); { const g = new T.PlaneGeometry(1400, 700); g.rotateX(-Math.PI / 2); pose(g, "baie", 0, 0.05, 431) } boite(300, 0.7, 1.2, "pierre", 0, SOL + 0.15, 80, 0, 3); for (let i = -36; i <= 36; i++) boite(0.08, 1, 0.08, "noir", i * 2, SOL + 0.6, 79.2); boite(146, 0.07, 0.07, "noir", 0, SOL + 1.1, 79.2); boite(146, 0.05, 0.05, "noir", 0, SOL + 0.7, 79.2)

  // ─── Parc et bar en face ──────────────────────────────────────────────────
  peindre(rue, -20.5, 25, 20.5, 56, 1)
  boite(37, 0.06, 27, "herbe", 0, SOL + 0.03, 41.5, 0, 4)
  for (const [w, d, x, z] of [[4, 29, 0, 41], [37, 3.4, 0, 41]]) boite(w, 0.08, d, "trottoir", x, SOL + 0.05, z, 0, 3)
  cyl(5.6, 5.6, 0.1, "trottoir", 0, SOL + 0.06, 41, 40)
  const eau = new T.Mesh(new T.CircleGeometry(2.7, 40), new T.MeshStandardMaterial({ color: 0x2f5566, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.4 })); eau.rotation.x = -Math.PI / 2; eau.position.set(0, SOL + 0.52, 41); groupe("ville").add(eau)
  pose(new T.TorusGeometry(2.8, 0.26, 10, 44), "pierreC", 0, SOL + 0.45, 41, 0, Math.PI / 2); cyl(2.95, 3.1, 0.5, "pierreC", 0, SOL + 0.25, 41, 44); cyl(0.32, 0.5, 1.5, "pierreC", 0, SOL + 0.95, 41); cyl(1.1, 0.3, 0.32, "pierreC", 0, SOL + 1.75, 41, 24)
  peindre(rue, -3.4, 37.6, 3.4, 44.4, 0)
  const FEU = []
  { // feuillages : grappes de cartes orientées au hasard
    const carte = toile(256, 256, (g) => { for (let i = 0; i < 260; i++) { const a = R() * 7, r = Math.sqrt(R()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r; g.save(); g.translate(x, y); g.rotate(R() * 7); g.fillStyle = `rgb(${54 + R() * 60},${84 + R() * 62},${30 + R() * 30})`; g.beginPath(); g.ellipse(0, 0, 9, 4.6, 0, 0, 7); g.fill(); g.restore() } }, { rep: false })
    M.feuille = new T.MeshStandardMaterial({ map: carte, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.95, envMapIntensity: 0.4 }); FEU.push(M.feuille)
  }
  function arbre(x, z, h = 6, y = SOL) {
    cyl(0.1, 0.2, h * 0.5, "ecorce", x, y + h * 0.25, z, 8); for (let i = 0; i < 4; i++) { const a = i * 1.7 + x; pose(new T.CylinderGeometry(0.03, 0.08, h * 0.4, 6), "ecorce", x + Math.cos(a) * h * 0.08, y + h * 0.58, z + Math.sin(a) * h * 0.08, 0, Math.sin(a) * 0.5, -Math.cos(a) * 0.5) }
    for (let i = 0; i < 22; i++) { const a = R() * 7, v = R() * 2 - 1, r = h * 0.25 * (0.55 + R() * 0.5), q = Math.sqrt(1 - v * v), s = h * (0.24 + R() * 0.12); const g = new T.PlaneGeometry(s, s); const px = x + Math.cos(a) * q * r, py = y + h * 0.72 + v * r * 0.85, pz = z + Math.sin(a) * q * r; pose(g, "feuille", px, py, pz, R() * 7, R() * 2 - 1, R() * 3) ; const at = lots.get(courant + "|feuille").at(-1), n = at.attributes.normal, p = at.attributes.position; for (let k = 0; k < p.count; k++) { const vx = p.getX(k) - x, vy = p.getY(k) - (y + h * 0.6), vz = p.getZ(k) - z, l = Math.hypot(vx, vy, vz); n.setXYZ(k, vx / l, vy / l, vz / l) } }
  }
  for (const [x, z] of [[-15, 30], [-9, 34], [-16, 38], [-14, 48], [-8, 50], [15, 30], [9, 33], [16, 39], [14, 47], [8, 51], [-17, 53], [17, 53]]) { arbre(x, z, 6 + R() * 2.4); peindre(rue, x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0) }
  const PORTE = [0, Z1 + 1.2]
  for (const x of [-20, -13, -6.5, 6.5, 13, 20, -36, -46, -58, 36, 46, 58]) { arbre(x, 11.4, 4.6 + R()); boite(1.3, 0.03, 1.3, "noirMat", x, SOL + 0.02, 11.4); peindre(rue, x - 0.45, 11, x + 0.45, 11.9, 0) }
  function banc(x, z, ry) { const c = Math.cos(ry), s = Math.sin(ry), p = (a, b) => [x + a * c + b * s, z - a * s + b * c]; for (let i = 0; i < 4; i++) { const [a, b] = p(0, -0.18 + i * 0.13); boite(1.9, 0.04, 0.1, "bois", a, SOL + 0.46, b, ry, 1) } for (let i = 0; i < 3; i++) { const [a, b] = p(0, -0.26 - i * 0.02); boite(1.9, 0.1, 0.03, "bois", a, SOL + 0.62 + i * 0.14, b, ry, 1) } for (const k of [-0.85, 0.85]) { const [a, b] = p(k, 0); boite(0.06, 0.46, 0.5, "noir", a, SOL + 0.23, b, ry) } }
  const BANCS = [[-4.8, 37, 0.7], [4.8, 37, -0.7], [-4.8, 45, 2.4], [4.8, 45, -2.4], [-10, 25.6, 0], [10, 25.6, 0]]; for (const [x, z, r] of BANCS) { banc(x, z, r); peindre(rue, x - 0.8, z - 0.5, x + 0.8, z + 0.5, 0) }
  // Réverbères
  const lampes = []
  function lampadaire(x, z) { cyl(0.13, 0.17, 0.7, "noir", x, SOL + 0.35, z, 10); cyl(0.05, 0.08, 4.2, "noir", x, SOL + 2.4, z, 8); for (const s of [-0.34, 0.34]) { boite(0.34, 0.05, 0.05, "noir", x + s / 2, SOL + 4.3, z); sph(0.17, "lampe", x + s, SOL + 4.5, z, 14) } lampes.push([x, SOL + 4.4, z]); peindre(rue, x - 0.35, z - 0.35, x + 0.35, z + 0.35, 0) }
  for (const x of [-52, -40, -16.5, -9.8, 9.8, 16.5, 40, 52]) { lampadaire(x, 11.6); lampadaire(x, 22.4) } for (const [x, z] of [[-3.2, 31], [3.2, 31], [-3.2, 51], [3.2, 51], [-13, 41], [13, 41]]) lampadaire(x, z)
  // Bar « Chez Gus » (gauche, en face) : murs de brique, vitrine, terrasse
  const BAR = { x: -39, z: 32 }
  boite(16, 0.12, 13, "parquet", BAR.x, SOL + 0.06, BAR.z, 0, 3); boite(16, 14, 0.4, "f_brique", BAR.x, SOL + 7, BAR.z + 6.5, 0, [16, 16]); boite(0.4, 4.4, 13, "briqueI", BAR.x - 8, SOL + 2.2, BAR.z); boite(0.4, 4.4, 13, "briqueI", BAR.x + 8, SOL + 2.2, BAR.z)
  boite(16.4, 10, 13.4, "f_brique", BAR.x, SOL + 9.4, BAR.z, 0, [16, 16]); boite(16.8, 0.5, 13.8, "pierreC", BAR.x, SOL + 14.6, BAR.z); boite(16.4, 0.7, 0.3, "bois", BAR.x, SOL + 4.05, BAR.z - 6.6, 0, 2)
  for (const x of [-7.9, -3.4, 0.4, 4.2, 7.9]) boite(0.22, 3.7, 0.22, "bois", BAR.x + x, SOL + 1.85, BAR.z - 6.5)
  for (const [x, w] of [[-5.6, 4.3], [-1.5, 3.6], [6, 3.6]]) boite(w, 2.8, 0.04, "verre", BAR.x + x, SOL + 2.2, BAR.z - 6.5), boite(w, 0.8, 0.12, "bois", BAR.x + x, SOL + 0.4, BAR.z - 6.5, 0, 2)
  plaque("CHEZ GUS", 6, BAR.x, SOL + 4.05, BAR.z - 6.78, Math.PI, "#23140c", "#e9bd6a", "italic 700 84px Georgia, serif")
  boite(9, 1.1, 0.7, "bois", BAR.x + 1, SOL + 0.67, BAR.z + 3, 0, 2); boite(9.2, 0.07, 0.9, "noir", BAR.x + 1, SOL + 1.25, BAR.z + 3); for (let i = 0; i < 3; i++) boite(9, 0.05, 0.3, "bois", BAR.x + 1, SOL + 1.7 + i * 0.5, BAR.z + 6.1); for (let i = 0; i < 60; i++) { cyl(0.04, 0.05, 0.3, ["rouge", "laiton", "verreT", "feuR", "led"][i % 3], BAR.x - 3.2 + (i % 20) * 0.44, SOL + 1.9 + Math.floor(i / 20) * 0.5, BAR.z + 6.1, 8) }
  boite(15.6, 4, 0.1, "briqueI", BAR.x, SOL + 2.1, BAR.z + 6.28); boite(15.6, 0.1, 12.6, "bois", BAR.x, SOL + 4.3, BAR.z, 0, 2); for (let i = 0; i < 5; i++) { sph(0.16, "neon", BAR.x - 5 + i * 2.6, SOL + 3, BAR.z + 0.5, 12); cyl(0.01, 0.01, 1.2, "noir", BAR.x - 5 + i * 2.6, SOL + 3.7, BAR.z + 0.5, 4) }
  peindre(rue, BAR.x - 7.6, BAR.z - 6.2, BAR.x + 7.6, BAR.z + 6, 1); peindre(rue, BAR.x + 1.6, 25, BAR.x + 3.4, 27, 1); peindre(rue, BAR.x - 3.8, BAR.z + 2.3, BAR.x + 5.8, BAR.z + 6, 0)
  const TABLES_BAR = [[-5.5, -3.5], [-5.5, 0.5], [-1.5, -3.2], [5.2, -3.2], [5.2, 0]]; for (const [x, z] of TABLES_BAR) { cyl(0.5, 0.5, 0.05, "bois", BAR.x + x, SOL + 1.08, BAR.z + z, 20); cyl(0.04, 0.04, 1, "noir", BAR.x + x, SOL + 0.55, BAR.z + z, 8); cyl(0.3, 0.32, 0.04, "noir", BAR.x + x, SOL + 0.14, BAR.z + z, 16); peindre(rue, BAR.x + x - 0.45, BAR.z + z - 0.45, BAR.x + x + 0.45, BAR.z + z + 0.45, 0) }
  // Terrasse du café, chariot, kiosque
  for (const [x, z] of [[-10.5, 29], [-6, 28.5]]) { cyl(0.42, 0.42, 0.04, "blanc", x, SOL + 0.74, z, 18); cyl(0.03, 0.03, 0.7, "noir", x, SOL + 0.37, z, 6); cyl(0.02, 0.02, 2.6, "noir", x, SOL + 1.3, z, 6); pose(new T.ConeGeometry(1.35, 0.55, 8), "rouge", x, SOL + 2.6, z); peindre(rue, x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0) }
  boite(1.9, 0.9, 0.95, "acier", 11.5, SOL + 0.75, 23.3); boite(1.95, 0.08, 1, "rouge", 11.5, SOL + 1.24, 23.3); cyl(0.02, 0.02, 1.4, "acier", 11.5, SOL + 1.9, 23.3, 6); pose(new T.ConeGeometry(1.2, 0.45, 10), "jaune", 11.5, SOL + 2.7, 23.3); for (const x of [10.9, 12.1]) cyl(0.26, 0.26, 0.1, "noirMat", x, SOL + 0.26, 22.85, 16, Math.PI / 2); peindre(rue, 10.2, 22.6, 12.8, 24, 0)
  // Bouche de métro
  boite(3.4, 0.9, 0.12, "noir", 30.6 + 6, SOL + 0.45, 24.9); boite(3.4, 0.05, 1.6, "noirMat", 36.6, SOL + 0.03, 24.1); boite(0.12, 0.9, 1.6, "noir", 38.3, SOL + 0.45, 24.1); plaque("SUBWAY", 1.9, 36.6, SOL + 1.35, 24.84, Math.PI, "#10141a", "#ffffff", "700 74px Helvetica, Arial, sans-serif")
  const METRO = [35.4, 23.4]
  // Bennes, bornes, poubelles, bouches
  for (const [x, z] of [[-8.3, 11.8], [8.3, 11.8], [-30, 23], [21, 23]]) { cyl(0.3, 0.26, 0.9, "noir", x, SOL + 0.45, z, 14); peindre(rue, x - 0.3, z - 0.3, x + 0.3, z + 0.3, 0) }
  for (const [x, z] of [[-11.3, 12], [19.6, 12], [-19, 22]]) { cyl(0.12, 0.14, 0.62, "rouge", x, SOL + 0.31, z, 12); sph(0.13, "rouge", x, SOL + 0.64, z, 10); cyl(0.07, 0.07, 0.36, "rouge", x, SOL + 0.42, z, 8, 0, Math.PI / 2) }
  const BOUCHES = [[-7, 15], [14, 19], [-26, 5], [26, -8], [-40, 18.5]]; for (const [x, z] of BOUCHES) cyl(0.38, 0.38, 0.02, "noir", x, 0.02, z, 20)
  // Panneaux de rue
  for (const [x, z] of [[-20.6, 11.9], [20.6, 11.9]]) { cyl(0.04, 0.05, 3, "noir", x, SOL + 1.5, z, 8); plaque("WALL ST", 1.2, x, SOL + 3.05, z + 0.03, 0, "#11633a", "#ffffff", "700 84px Helvetica, Arial, sans-serif"); plaque("WALL ST", 1.2, x, SOL + 3.05, z - 0.03, Math.PI, "#11633a", "#ffffff", "700 84px Helvetica, Arial, sans-serif") }
  // Feux tricolores
  const feux = []
  for (const s of [-1, 1]) for (const [zz, xo, axe] of [[12.0, -1, "x"], [22.0, 1, "x"], [12.0, 1, "z"], [22.0, -1, "z"]]) { const x = s * XS + xo * (LX / 2 + 0.6); cyl(0.07, 0.09, 4.4, "noir", x, SOL + 2.2, zz, 8); boite(0.34, 1, 0.3, "jaune", x, SOL + 4.2, zz); const b = [0xff2a1a, 0xffb01a, 0x2dff6e].map((c, i) => { const m = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), glow(c, 0)); m.position.set(x + (axe === "x" ? xo * 0.16 : 0), SOL + 4.5 - i * 0.3, zz + (axe === "z" ? xo * 0.14 : 0)); groupe("ville").add(m); return m }); feux.push({ axe, b }) }

  // ─── Gratte-ciel ──────────────────────────────────────────────────────────
  const F = ["f_calcaire", "f_granit", "f_brique", "f_verre", "f_bronze"], T16 = [22, 26]
  function tour(x, z, w, d, h, k) {
    const m = F[k], y = SOL
    boite(w + 0.8, 5, d + 0.8, k === 3 ? "noir" : "pierre", x, y + 2.5, z, 0, 4)
    if (k === 0 || k === 1) { // Art déco : gradins, corniches, couronne
      let ww = w, dd = d, yy = y + 5, reste = h - 5
      for (const p of [0.5, 0.26, 0.16, 0.08]) { const hh = reste * p; boite(ww, hh, dd, m, x, yy + hh / 2, z, 0, T16); boite(ww + 0.7, 0.6, dd + 0.7, "pierre", x, yy + hh, z); for (let i = -1; i <= 1; i++) boite(0.5, hh, 0.4, "pierre", x + (i * ww) / 3, yy + hh / 2, z + dd / 2 + 0.12, 0, 4); yy += hh; ww *= 0.76; dd *= 0.76 }
      if (h > 60) { pose(new T.ConeGeometry(ww * 0.7, h * 0.12, 4), k ? "acier" : "laiton", x, yy + h * 0.06, z, Math.PI / 4); cyl(0.1, 0.25, h * 0.12, "acier", x, yy + h * 0.17, z, 6); sph(0.35, "balise", x, yy + h * 0.235, z, 8) }
    } else {
      boite(w, h - 5, d, m, x, y + 5 + (h - 5) / 2, z, 0, T16); boite(w + 0.5, 1.1, d + 0.5, k === 2 ? "pierre" : "noir", x, y + h + 0.4, z)
      boite(w * 0.4, 2.6, d * 0.4, "betonF", x + w * 0.1, y + h + 2, z); if (k === 2) { cyl(1.5, 1.5, 2.6, "bois", x - w * 0.25, y + h + 3.4, z + d * 0.2, 14); pose(new T.ConeGeometry(1.7, 1, 14), "betonF", x - w * 0.25, y + h + 5.2, z + d * 0.2); for (const [a, b] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) boite(0.12, 1.6, 0.12, "noir", x - w * 0.25 + a, y + h + 1.5, z + d * 0.2 + b) }
      if (k === 3 && h > 70) { cyl(0.08, 0.2, 14, "acier", x, y + h + 9, z, 6); sph(0.35, "balise", x, y + h + 16, z, 8) }
    }
  }
  // Rangée derrière le siège (canyon), côtés, et lointain
  const SITES = [[-60, -2, 15, 18, 74, 0], [60, -2, 15, 18, 66, 3], [-62, 33, 16, 18, 58, 2], [63, 32, 18, 18, 92, 0], [-13.5, -39, 13, 14, 78, 0], [13.5, -39, 14, 14, 96, 3], [-60, -40, 17, 16, 84, 4], [60, -40, 17, 16, 70, 1], [-62, -64, 18, 18, 100, 3], [-39, -64, 17, 16, 70, 0], [-16, -66, 18, 18, 124, 1], [8, -66, 18, 18, 88, 2], [32, -66, 18, 18, 132, 0], [58, -66, 18, 18, 86, 4]]
  SITES.forEach((s) => tour(...s))
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 5; j++) { const x = i * 25 + (R() - 0.5) * 5, z = j * 25 + (R() - 0.5) * 5; if (Math.abs(x) < 82 && z > -84 && z < 84) continue; if (z > 62) continue; if (R() < 0.12) continue; tour(x, z, 15 + R() * 5, 15 + R() * 5, 34 + R() * 84, Math.floor(R() * 5)) }

  // ─── Bâtiments des outils ─────────────────────────────────────────────────
  { // Journal : la bibliothèque
    const x = 41, z = -1; for (let i = 0; i < 5; i++) boite(17 - i * 0.7, 0.2, 17 - i * 0.7, "pierreC", x, SOL + 0.1 + i * 0.2, z, 0, 3); boite(14.6, 9, 13, "pierre", x, SOL + 5.5, z - 0.8, 0, 3)
    for (let i = 0; i < 6; i++) { const cx = x - 5.75 + i * 2.3; cyl(0.42, 0.5, 7, "pierreC", cx, SOL + 4.6, z + 6.7, 22); boite(1.15, 0.3, 1.15, "pierreC", cx, SOL + 1.15, z + 6.7); boite(1.1, 0.35, 1.1, "pierreC", cx, SOL + 8.2, z + 6.7) }
    boite(14.6, 1.3, 2.4, "pierreC", x, SOL + 9, z + 6.4, 0, 3); const s = new T.Shape(); s.moveTo(-7.7, 0); s.lineTo(7.7, 0); s.lineTo(0, 2.7); s.lineTo(-7.7, 0); pose(new T.ExtrudeGeometry(s, { depth: 13.6, bevelEnabled: false }), "pierreC", x, SOL + 9.7, z - 6); for (let i = -2; i <= 2; i++) if (i) boite(1.3, 3.4, 0.1, "neon", x + i * 2.3 + (i > 0 ? -1.15 : 1.15), SOL + 4.2, z + 5.72)
    boite(1.9, 4, 0.2, "bois", x, SOL + 3, z + 5.75); plaque("JOURNAL", 6, x, SOL + 9.05, z + 7.64, 0, "#d8d0bf", "#3a3022"); boite(14.7, 0.5, 13.1, "pierreC", x, SOL + 10, z - 0.8)
  }
  { // Centre de données
    const x = -41, z = -1; boite(17, 8, 15, "betonF", x, SOL + 4, z, 0, 3); for (let i = -7; i <= 7; i++) boite(0.16, 8, 0.3, "noir", x + i * 1.15, SOL + 4, z + 7.6); boite(17.4, 0.5, 15.4, "noir", x, SOL + 8.2, z)
    const rk = toile(1024, 256, (g, w, h) => { g.fillStyle = "#04070a"; g.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { g.fillStyle = "#0f161d"; g.fillRect(4 + i * 32, 6, 27, h - 12); for (let j = 0; j < 22; j++) { g.fillStyle = R() > 0.16 ? (R() > 0.4 ? "#43d6ea" : "#2ad18a") : "#ff5a45"; g.globalAlpha = 0.4 + R() * 0.6; g.fillRect(8 + i * 32, 12 + j * 11, 4 + R() * 14, 3) } g.globalAlpha = 1 } }); panneau(15.5, 3.4, rk, x, SOL + 3, z + 7.78)
    plaque("DATA CENTER", 6, x, SOL + 6.4, z + 7.8, 0, "#0c1116", "#6fe3f2", "700 74px Helvetica, Arial, sans-serif"); for (let i = -1; i <= 1; i++) { boite(4, 1.7, 3.4, "acier", x + i * 5, SOL + 9.2, z - 2); cyl(1.3, 1.3, 0.3, "noir", x + i * 5, SOL + 10.1, z - 2, 24) }
  }
  { // Atelier GitHub
    const x = -41, z = -39; boite(17, 6, 14, "f_brique", x, SOL + 3, z, 0, [16, 18]); for (let i = 0; i < 4; i++) { boite(4.2, 0.2, 14.4, "betonF", x - 6.3 + i * 4.2, SOL + 7.1, z, 0, 3, 0, 0.42); boite(0.12, 1.9, 13.6, "neon", x - 4.35 + i * 4.2, SOL + 7, z) } cyl(0.75, 1.05, 15, "f_brique", x + 6.6, SOL + 7.5, z - 4, 18); plaque("GITHUB ACTIONS", 7, x, SOL + 5, z + 7.1, 0, "#1d1512", "#f0c98a", "700 74px Helvetica, Arial, sans-serif")
  }
  { // Tour des nouvelles
    const x = 0, z = -42; boite(11, 36, 11, "f_verre", x, SOL + 18, z, 0, T16); boite(12, 1, 12, "noir", x, SOL + 36.4, z); boite(6, 3, 6, "betonF", x, SOL + 38, z); cyl(0.12, 0.45, 13, "acier", x, SOL + 46, z, 8); sph(0.4, "balise", x, SOL + 52.6, z)
  }
  { // Observatoire de la volatilité
    const x = 41, z = -39; cyl(7.4, 7.8, 5, "pierreC", x, SOL + 2.5, z, 48); cyl(7.7, 7.7, 0.5, "pierre", x, SOL + 5.1, z, 48); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; boite(1, 2.4, 0.2, "neon", x + Math.cos(a) * 7.62, SOL + 2.6, z + Math.sin(a) * 7.62, -a + Math.PI / 2) } plaque("VOLATILITÉ", 4.6, x, SOL + 4.4, z + 7.95, 0, "#22262b", "#e9e4d8")
  }
  { // Banque du courtier
    const x = 39, z = 33.5; for (let i = 0; i < 4; i++) boite(17 - i * 0.6, 0.22, 14 - i * 0.6, "pierreC", x, SOL + 0.11 + i * 0.22, z, 0, 3); boite(15, 11, 11, "f_granit", x, SOL + 6.3, z + 1, 0, [20, 18]); for (let i = 0; i < 7; i++) cyl(0.5, 0.58, 8.6, "pierreC", x - 6.6 + i * 2.2, SOL + 5.2, z - 5.6, 22); boite(15.6, 1.8, 2.4, "pierreC", x, SOL + 10.4, z - 5.3, 0, 3); boite(16, 0.9, 13, "pierre", x, SOL + 11.8, z + 0.4, 0, 3); boite(14.6, 0.2, 11.6, "betonF", x, SOL + 12.35, z + 0.4); boite(5, 1.8, 3.4, "acier", x + 2, SOL + 13.2, z + 1);  cyl(1.6, 1.6, 0.4, "laiton", x, SOL + 3.2, z - 4.55, 40, Math.PI / 2); pose(new T.TorusGeometry(0.62, 0.07, 8, 28), "acier", x, SOL + 3.2, z - 4.85); for (let i = 0; i < 3; i++) boite(1.6, 0.09, 0.09, "acier", x, SOL + 3.2, z - 4.85, 0, 1, 0, (i * Math.PI) / 3)
    plaque("BANQUE DU COURTIER", 8.4, x, SOL + 10.45, z - 6.54, Math.PI, "#d8d0bf", "#3a3022")
  }

  // ─── Le siège ─────────────────────────────────────────────────────────────
  const ascenseur = { x: -13.6, z: Z0 + 2.9 }
  const ecran = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return { cv, g: cv.getContext("2d"), t } }
  const E = { postes: Array.from({ length: 8 }, () => ecran(512, 288)), mur: ecran(2048, 512), alerte: ecran(1024, 512), ruban: ecran(4096, 64), nouvelles: ecran(2048, 96), robot: ecran(1024, 512), fiche: ecran(1024, 512), partie: ecran(1024, 512), tableau: ecran(1024, 512) }
  const MP = E.postes.map((e) => new T.MeshBasicMaterial({ map: e.t, toneMapped: false })); MP.forEach((m, i) => (M["p" + i] = m))
  const CHAISES = []
  function fauteuil(f, x, z, ry) { const y = etageY(f), c = Math.cos(ry), s = Math.sin(ry), at = (a, b) => [x + a * c + b * s, z - a * s + b * c]; const old = courant; courant = "e" + f; const [bx, bz] = at(0, -0.25); boite(0.5, 0.08, 0.5, "cuirN", x, y + 0.47, z, ry); boite(0.46, 0.62, 0.07, "cuirN", bx, y + 0.86, bz, ry); for (const k of [-0.29, 0.29]) { const [a, b] = at(k, -0.02); boite(0.05, 0.04, 0.3, "noir", a, y + 0.68, b, ry); boite(0.03, 0.2, 0.04, "noir", a, y + 0.57, b, ry) } cyl(0.03, 0.03, 0.36, "acier", x, y + 0.26, z, 8); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; boite(0.3, 0.03, 0.045, "noir", x + Math.cos(a) * 0.15, y + 0.07, z + Math.sin(a) * 0.15, -a) } courant = old; bloc(f, x, z, 0.4, 0.4, 0.05) }
  let kEcran = 0
  function moniteur(f, x, y, z, ry, w = 0.6, h = 0.34, i = kEcran++) { const c = Math.cos(ry), s = Math.sin(ry); boite(w + 0.025, h + 0.025, 0.03, "noirMat", x, y, z, ry); const g = new T.PlaneGeometry(w, h); pose(g, "p" + (i % 8), x + s * 0.017, y, z + c * 0.017, ry); boite(0.04, 0.22, 0.03, "noir", x - s * 0.04, y - h / 2 - 0.08, z - c * 0.04, ry); boite(0.22, 0.015, 0.16, "noir", x - s * 0.03, y - h / 2 - 0.19, z - c * 0.03, ry) }
  const POSTES = [] // { f, x, z, ry, clavier }
  /** Poste de travail : `ry` = direction du regard de la personne assise. */
  function poste(f, x, z, ry, o = {}) {
    const y = etageY(f), c = Math.cos(ry), s = Math.sin(ry), at = (a, b) => [x + a * c + b * s, z - a * s + b * c], n = o.n ?? 3, old = courant; courant = "e" + f
    if (!o.sans) { const [a, b] = at(0, 0.62); boite(o.w ?? 2.1, 0.04, 0.82, "blanc", a, y + 0.74, b, ry); for (const k of [-1, 1]) { const [p, q] = at(k * ((o.w ?? 2.1) / 2 - 0.05), 0.62); boite(0.05, 0.72, 0.7, "noir", p, y + 0.36, q, ry) } }
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.62, [a, b] = at(u, 0.86 - Math.abs(u) * 0.12); moniteur(f, a, y + 1.04, b, ry + Math.PI + u * 0.28); if (o.haut) { const [p, q] = at(u, 0.88 - Math.abs(u) * 0.12); moniteur(f, p, y + 1.42, q, ry + Math.PI + u * 0.28) } }
    const [kx, kz] = at(0, 0.38); boite(0.44, 0.02, 0.15, "noirMat", kx, y + 0.77, kz, ry); const [sx, sz] = at(0.36, 0.4); boite(0.06, 0.025, 0.1, "noirMat", sx, y + 0.77, sz, ry); const [tx, tz] = at(-0.62, 0.45); boite(0.18, 0.06, 0.2, "noirMat", tx, y + 0.79, tz, ry); const [gx, gz] = at(0.66, 0.42); cyl(0.04, 0.034, 0.1, POSTES.length % 3 ? "blanc" : "rouge", gx, y + 0.81, gz, 10); const [px, pz] = at(-0.4, 0.4); if (POSTES.length % 2) boite(0.21, 0.012, 0.3, "blanc", px, y + 0.768, pz, ry + 0.2)
    courant = old; fauteuil(f, x, z, ry); if (!o.sans) { const [a, b] = at(0, 0.66); bloc(f, a, b, Math.abs(c) > 0.7 ? (o.w ?? 2.1) : 0.84, Math.abs(c) > 0.7 ? 0.84 : (o.w ?? 2.1), 0.12) }
    const P = { f, x, z, ry, k: [kx, y + 0.8, kz], pos: "assis" }; POSTES.push(P); return P
  }
  const plante = (f, x, z, h = 1.6) => { const old = courant; courant = "e" + f; const y = etageY(f); cyl(0.28, 0.22, 0.5, "blanc", x, y + 0.25, z, 16); for (let i = 0; i < 9; i++) { const s = h * 0.5; pose(new T.PlaneGeometry(s, s), "feuille", x + (R() - 0.5) * 0.4, y + 0.85 + h * 0.33 * (0.5 + R()), z + (R() - 0.5) * 0.4, R() * 7, R() - 0.5, R() * 3) } courant = old; bloc(f, x, z, 0.5, 0.5, 0.1) }
  // Structure
  for (let f = 0; f < 5; f++) {
    courant = "e" + f; const y = etageY(f), mat = ["marbre", "moquette", "moquette", "parquet", "beton"][f]
    boite(W + 0.6, 0.3, D + 0.6, f === 0 ? "pierreC" : "beton", 0, y - 0.16, (Z0 + Z1) / 2); sol(W, D, mat, 0, y + 0.004, (Z0 + Z1) / 2, f === 0 ? 3 : f === 3 ? 3 : 2)
    if (f === 4) break
    boite(W, FH - 0.3, 0.25, f === 3 ? "murS" : "mur", 0, y + (FH - 0.3) / 2, Z0 + 0.12, 0, 3)
    for (const s of [-1, 1]) { boite(0.06, FH - 0.3, D, "verre", (s * W) / 2, y + (FH - 0.3) / 2, (Z0 + Z1) / 2); for (let i = 0; i <= 6; i++) boite(0.14, FH - 0.3, 0.12, "noir", (s * W) / 2, y + (FH - 0.3) / 2, Z0 + (i * D) / 6) }
    for (const x of [-W / 2 + 0.3, -8.5, 0, 8.5, W / 2 - 0.3].filter((x) => f !== 0 || x)) if (Math.abs(x) > 1 || f) { boite(0.42, FH - 0.3, 0.42, "blanc", x, y + (FH - 0.3) / 2, Z1 - 0.35); bloc(f, x, Z1 - 0.35, 0.42, 0.42, 0.1) }
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 4; j++) boite(2.2, 0.03, 0.32, "plafond", i * 4.6, y + FH - 0.335, Z0 + 2.4 + j * 4.3)
    boite(W, 0.35, 0.3, "beton", 0, y + FH - 0.16, Z1 + 0.2)
    // Ascenseurs
    boite(5.4, FH - 0.3, 2.6, f === 0 ? "marbre" : "murS", ascenseur.x + 0.2, y + (FH - 0.3) / 2, Z0 + 1.3, 0, 3); for (const k of [-1.2, 1.2]) { boite(1.7, 2.5, 0.06, "acier", ascenseur.x + k, y + 1.25, Z0 + 2.62); boite(0.02, 2.4, 0.07, "noir", ascenseur.x + k, y + 1.25, Z0 + 2.63); boite(1.86, 0.1, 0.12, "laiton", ascenseur.x + k, y + 2.56, Z0 + 2.64) } bloc(f, ascenseur.x + 0.2, Z0 + 1.3, 5.4, 2.6, 0.05)
  }
  // Façade vitrée (option) et enseigne
  courant = "facade"; boite(W, 4 * FH, 0.08, "verreT", 0, SOL + 0.3 + 2 * FH, Z1 + 0.32); for (let i = -7; i <= 7; i++) boite(0.12, 4 * FH, 0.2, "noir", i * 2.4, SOL + 0.3 + 2 * FH, Z1 + 0.36); for (let f = 1; f <= 4; f++) boite(W, 0.24, 0.24, "noir", 0, etageY(f) - 0.2, Z1 + 0.36)
  courant = "ville"
  boite(W + 1, 0.8, 0.5, "pierreC", 0, etageY(4) - 0.05, Z1 + 0.35); boite(0.5, 0.8, D + 1, "pierreC", -W / 2 - 0.25, etageY(4) - 0.05, -1); boite(0.5, 0.8, D + 1, "pierreC", W / 2 + 0.25, etageY(4) - 0.05, -1)
  { const t = toile(2048, 200, (g, w, h) => { g.clearRect(0, 0, w, h); g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = "800 128px 'Inter Tight', Helvetica, Arial, sans-serif"; g.fillText("TRADE TOOLBOX", 40, h / 2); const x = 40 + g.measureText("TRADE TOOLBOX ").width; g.fillStyle = "#ff3b2b"; g.fillText("CAPITAL", x, h / 2) }, { rep: false }); for (let i = -6; i <= 6; i += 3) boite(0.12, 2.3, 0.12, "noir", i, etageY(4) + 1.1, Z1 - 0.35); panneau(17, 1.66, t, 0, etageY(4) + 1.75, Z1 - 0.1, 0, "ville", { transparent: true }) }
  // Ruban des cours, auvent, mâts et drapeaux
  E.ruban.t.wrapS = T.RepeatWrapping; E.ruban.t.repeat.set(0.62, 1); boite(W + 0.3, 1, 0.35, "noir", 0, etageY(1) - 0.35, Z1 + 0.62); panneau(W, 0.78, E.ruban.t, 0, etageY(1) - 0.35, Z1 + 0.81)
  boite(6.4, 0.18, 2.6, "noir", 0, SOL + 3.3, Z1 + 1.9); for (const x of [-2.9, 2.9]) { cyl(0.06, 0.06, 3.1, "laiton", x, SOL + 1.6, Z1 + 2.9, 10); peindre(rue, x - 0.35, Z1 + 2.5, x + 0.35, Z1 + 3.3, 0) } sol(3.2, 3.4, "rouge", 0, SOL + 0.012, Z1 + 2, 2)
  for (const x of [-0.75, 0.75]) boite(1.4, 2.7, 0.05, "verre", x * 2.3, SOL + 1.7, Z1 + 0.2)
  const drapeaux = []
  { const us = toile(512, 270, (g, w, h) => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#f3f1ec" : "#a3202f"; g.fillRect(0, (i * h) / 13, w, h / 13 + 1) } g.fillStyle = "#23305c"; g.fillRect(0, 0, w * 0.4, (h * 7) / 13); g.fillStyle = "#fff"; for (let y = 0; y < 9; y++) for (let x = 0; x < (y % 2 ? 5 : 6); x++) { g.beginPath(); g.arc(14 + (y % 2 ? 17 : 0) + x * 34, 11 + y * 15.6, 4, 0, 7); g.fill() } }, { rep: false }), tb = toile(512, 270, (g, w, h) => { g.fillStyle = "#11151b"; g.fillRect(0, 0, w, h); g.fillStyle = "#e8251a"; g.fillRect(0, h - 26, w, 26); g.fillStyle = "#fff"; g.font = "800 120px 'Inter Tight', Helvetica, sans-serif"; g.textAlign = "center"; g.fillText("TTC", w / 2, 170) }, { rep: false })
    for (const [i, [x, t]] of [[-15.6, us], [-12.4, tb], [-9.2, us]].entries()) { const y = etageY(4), H = i === 1 ? 7 : 6.2; cyl(0.05, 0.08, H, "acier", x, y + H / 2, Z1 - 1.4, 10); sph(0.12, "laiton", x, y + H + 0.08, Z1 - 1.4, 10); const g = new T.PlaneGeometry(2.7, 1.5, 18, 6); g.translate(1.38, 0, 0); for (const cote of [0, 1]) { const h = g.clone(); if (cote) { const uv = h.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)) } const m = new T.Mesh(h, new T.MeshStandardMaterial({ map: t, side: cote ? T.BackSide : T.FrontSide, roughness: 0.9 })); m.position.set(x, y + H - 0.85, Z1 - 1.4); m.rotation.y = -0.35; m.castShadow = !cote; groupe("ville").add(m); drapeaux.push({ m, p: h.attributes.position.clone() }) } } }

  // ── Rez-de-chaussée : accueil, surveillance, cafétéria ──
  courant = "e0"; let y = etageY(0)
  boite(5.2, 1.05, 0.5, "marbre", -4.5, y + 0.52, 1.3, 0, 2); boite(5.4, 0.06, 0.8, "noir", -4.5, y + 1.08, 1.25); boite(0.5, 1.05, 1.6, "marbre", -7, y + 0.52, 0.5, 0, 2); bloc(0, -4.5, 1.2, 5.4, 0.8); bloc(0, -7, 0.5, 0.6, 1.6)
  moniteur(0, -5.3, y + 1.32, 1.05, Math.PI, 0.5, 0.3); fauteuil(0, -5, 0.2, 0); const ACCUEIL = { f: 0, x: -5, z: 0.2, ry: 0, k: [-5, y + 0.95, 0.75], pos: "assis" }
  panneau(9, 4.5 * 0.68, E.alerte.t, -1.5, y + 2, Z0 + 0.3, 0, "e0"); boite(9.3, 3.3, 0.08, "noirMat", -1.5, y + 2, Z0 + 0.25)
  for (const [x, z, r] of [[-9.5, 5.6, 0], [-12.6, 5.6, 0]]) { boite(2.1, 0.42, 0.85, "cuir", x, y + 0.3, z, r); boite(2.1, 0.5, 0.2, "cuir", x, y + 0.65, z + 0.42, r); bloc(0, x, z, 2.1, 1.1) }
  for (const x of [2.4, 3.6, 4.8]) { boite(0.22, 1, 1.5, "acier", x, y + 0.5, 0.6); bloc(0, x, 0.6, 0.22, 1.5, 0.02) }
  // Cafétéria (droite)
  boite(5.5, 1, 0.7, "bois", 12.6, y + 0.5, -7.4, 0, 2); boite(5.7, 0.06, 0.85, "marbre", 12.6, y + 1.03, -7.4); bloc(0, 12.6, -7.4, 5.7, 0.9); boite(0.9, 0.62, 0.5, "acier", 11.4, y + 1.37, -7.45); boite(0.5, 0.9, 0.5, "noir", 14.6, y + 1.5, -7.45); boite(1, 2, 0.75, "rouge", 16, y + 1, -9.2); bloc(0, 16, -9.2, 1, 0.9)
  { const mn = toile(1024, 256, (g, w, h) => { g.fillStyle = "#16120e"; g.fillRect(0, 0, w, h); g.fillStyle = "#e9bd6a"; g.font = "700 50px Georgia"; g.fillText("Le Comptoir", 40, 66); g.font = "30px Georgia"; g.fillStyle = "#efe6d6"; ["Expresso  2,50", "Allongé  2,80", "Double, jour de NFP  4,00", "Bagel saumon  7,50", "Soupe du jour  6,00", "Tarte aux pommes  5,00"].forEach((s, i) => g.fillText(s, 40 + (i > 2 ? 500 : 0), 126 + (i % 3) * 44)) }, { rep: false }); panneau(5.4, 1.35, mn, 12.6, y + 2.6, Z0 + 0.28, 0, "e0") }
  const TABLES = [[9.4, -2.6], [12.7, -2.6], [15.3, -2.2], [9.4, 1.4], [12.7, 1.6], [15.3, 2.4], [10.8, 5], [14.2, 5.4]], SIEGES = []
  for (const [x, z] of TABLES) { cyl(0.45, 0.45, 0.04, "bois", x, y + 0.73, z, 22); cyl(0.035, 0.035, 0.7, "noir", x, y + 0.36, z, 8); cyl(0.28, 0.3, 0.03, "noir", x, y + 0.02, z, 16); bloc(0, x, z, 0.8, 0.8, 0.02); for (const s of [-1, 1]) { const zz = z + s * 0.78; boite(0.4, 0.05, 0.4, "bois", x, y + 0.45, zz); boite(0.4, 0.42, 0.04, "bois", x, y + 0.7, zz + s * 0.2); for (const [a, b] of [[-0.17, -0.17], [0.17, 0.17], [-0.17, 0.17], [0.17, -0.17]]) boite(0.035, 0.44, 0.035, "noir", x + a, y + 0.22, zz + b); bloc(0, x, zz, 0.36, 0.36, 0.02); SIEGES.push({ f: 0, x, z: zz, ry: s > 0 ? Math.PI : 0, pos: "assis", table: [x, z] }) } }
  plante(0, -16, 4, 2.2); plante(0, 6.4, 6.4, 2); plante(0, 7.2, -8.8, 1.9)

  // ── 1er : salle des marchés. Deux grands bancs doubles, mur d'écrans ──
  courant = "e1"; y = etageY(1)
  panneau(20, 5 * 0.62, E.mur.t, 2.5, y + 2.05, Z0 + 0.31, 0, "e1"); boite(20.3, 3.35, 0.1, "noirMat", 2.5, y + 2.05, Z0 + 0.25)
  E.nouvelles.t.wrapS = T.RepeatWrapping; E.nouvelles.t.repeat.set(0.5, 1); panneau(20, 0.36, E.nouvelles.t, 2.5, y + 3.68, Z0 + 0.33, 0, "e1")
  for (const [i, z] of [[0, -3.1], [1, 3.1]]) for (let k = 0; k < 6; k++) { const x = -9.4 + k * 2.55; poste(1, x, z - 1.34, 0, { w: 2.5 }); poste(1, x, z + 1.34, Math.PI, { w: 2.5 }) }
  for (const z of [-3.1, 3.1]) boite(15.3, 0.34, 0.05, "murS", -3.02, y + 0.86, z)
  poste(1, 10.6, -3.2, -Math.PI / 2, { n: 3, haut: true, w: 2.4 }); poste(1, 10.6, 1, -Math.PI / 2, { n: 3, haut: true, w: 2.4 }) // chef de salle, exécution
  boite(3, 1, 0.65, "bois", 14.6, y + 0.5, -8.9, 0, 2); boite(3.1, 0.05, 0.75, "marbre", 14.6, y + 1.02, -8.9); boite(0.55, 0.5, 0.42, "noir", 14, y + 1.3, -8.95); boite(0.4, 0.75, 0.4, "blanc", 15.6, y + 1.42, -8.95); bloc(1, 14.6, -8.9, 3.1, 0.8); cyl(0.36, 0.36, 0.04, "blanc", 14.2, y + 1.05, -5.6, 18); cyl(0.03, 0.03, 1.02, "noir", 14.2, y + 0.52, -5.6, 8); bloc(1, 14.2, -5.6, 0.6, 0.6, 0.02)
  boite(0.06, 1.5, 2.6, "bois", 16.3, y + 1.9, 3.6); { const cl = toile(512, 512, (g) => { g.fillStyle = "#f3f1ea"; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill(); g.fillStyle = "#222"; g.font = "700 48px Georgia"; g.textAlign = "center"; for (let i = 1; i <= 12; i++) g.fillText(i, 256 + Math.sin((i * Math.PI) / 6) * 205, 274 - Math.cos((i * Math.PI) / 6) * 205) }, { rep: false }); void cl }
  // Cloche d'ouverture sur une estrade
  boite(2.4, 0.3, 1.6, "bois", 14.8, y + 0.15, 5.4, 0, 2); cyl(0.05, 0.05, 2, "laiton", 14.8, y + 1.3, 5.4, 8); pose(new T.SphereGeometry(0.26, 18, 12, 0, 7, 0, 1.6), "laiton", 14.8, y + 2.05, 5.4); cyl(0.3, 0.32, 0.05, "laiton", 14.8, y + 2.04, 5.4, 22); bloc(1, 14.8, 5.4, 2.4, 1.6, 0.05)
  plante(1, 16, 0.4, 1.9); plante(1, -16, -6.4, 1.8); plante(1, -16, 6.4, 2)

  // ── 2e : labo quant et salle de réunion vitrée ──
  courant = "e2"; y = etageY(2)
  for (let i = 0; i < 6; i++) { boite(0.75, 2.3, 1.05, "noirMat", -8.6 + i * 0.85, y + 1.15, Z0 + 0.85); for (let j = 0; j < 14; j++) boite(0.4, 0.02, 0.02, j % 5 ? "led" : "feuR", -8.6 + i * 0.85, y + 0.4 + j * 0.13, Z0 + 1.385) } bloc(2, -6.5, Z0 + 0.85, 5.2, 1.1); boite(0.05, 2.6, 2, "verre", -3.8, y + 1.3, Z0 + 1.2)
  panneau(4.6, 2.3, E.robot.t, 0.2, y + 2, Z0 + 0.3, 0, "e2"); boite(4.8, 2.5, 0.06, "noirMat", 0.2, y + 2, Z0 + 0.26)
  const LAB = []; for (const [x, z, r] of [[-9.5, -2.4, 0], [-6, -2.4, 0], [-2.5, -2.4, 0], [-9.5, 3, Math.PI], [-6, 3, Math.PI], [-2.5, 3, Math.PI]]) LAB.push(poste(2, x, z, r, { n: 2, w: 2.4 }))
  { const t = toile(1024, 460, (g, w, h) => { g.fillStyle = "#f4f5f3"; g.fillRect(0, 0, w, h); g.strokeStyle = "#1b3a63"; g.fillStyle = "#1b3a63"; g.font = "34px 'Segoe Script','Bradley Hand',cursive"; g.fillText("Sharpe dégonflé, t > 3,3 ?", 40, 60); g.fillText("IBS < 0,1  →  achat", 40, 120); g.fillStyle = "#a52a1e"; g.fillText("hors échantillon !!!", 40, 180); g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 100; i++) g.lineTo(540 + i * 4.4, 380 - i * 2.4 - Math.sin(i / 5) * 20 - Math.sin(i / 2.2) * 9); g.stroke(); g.strokeStyle = "#a52a1e"; g.beginPath(); for (let i = 0; i < 100; i++) g.lineTo(540 + i * 4.4, 380 - i * 1.1 + Math.sin(i / 7) * 26); g.stroke(); g.strokeStyle = "#333"; g.beginPath(); g.moveTo(530, 60); g.lineTo(530, 400); g.lineTo(990, 400); g.stroke(); g.fillStyle = "#333"; g.fillText("σ² = Σ(x−μ)² / (n−1)", 40, 300); g.fillText("drawdown max 25 R", 40, 370) }, { rep: false }); boite(0.08, 2, 4.4, "acier", -W / 2 + 0.75, y + 1.7, 1); panneau(4.2, 1.88, t, -W / 2 + 0.81, y + 1.7, 1, Math.PI / 2, "e2", { mat: std(0xffffff, 0.3, 0, { map: t }) }) }
  boite(0.06, FH - 0.4, 11, "verre", 4, y + 1.9, -4.4); boite(13, FH - 0.4, 0.06, "verre", 10.5, y + 1.9, 1.1); for (let i = 0; i <= 5; i++) boite(0.08, FH - 0.3, 0.08, "noir", 4 + i * 2.6, y + 1.95, 1.1); peindre(ETAGES[2], 3.8, Z0, 4.2, -1.6, 0); peindre(ETAGES[2], 3.8, 0.2, 4.2, 1.2, 0); peindre(ETAGES[2], 4, 0.95, 17, 1.25, 0)
  boite(7.6, 0.07, 2.1, "bois", 10.6, y + 0.75, -4.2, 0, 2); boite(5, 0.7, 0.5, "noir", 10.6, y + 0.36, -4.2); bloc(2, 10.6, -4.2, 7.6, 2.1, 0.02); const REUNION = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = 7.8 + i * 1.87, z = -4.2 + s * 1.5; fauteuil(2, x, z, s > 0 ? Math.PI : 0); REUNION.push({ f: 2, x, z, ry: s > 0 ? Math.PI : 0, pos: "assis" }); if (i % 2) boite(0.32, 0.015, 0.22, "acier", x, y + 0.79, z - s * 0.72) } panneau(4.6, 2.3, E.fiche.t, 10.6, y + 2, Z0 + 0.3, 0, "e2"); boite(4.8, 2.5, 0.06, "noirMat", 10.6, y + 2, Z0 + 0.26)
  boite(2.6, 0.42, 0.9, "cuir", 9, y + 0.3, 6.2); boite(2.6, 0.5, 0.2, "cuir", 9, y + 0.65, 6.6); bloc(2, 9, 6.3, 2.6, 1); boite(1.1, 0.35, 0.6, "bois", 9, y + 0.2, 4.6); bloc(2, 9, 4.6, 1.1, 0.6); plante(2, 15.8, 6.2, 2); plante(2, 5.2, 6.5, 1.7)

  // ── 3e : direction et risques ──
  courant = "e3"; y = etageY(3)
  boite(3.8, 0.08, 1.7, "bois", 2, y + 0.77, -5, 0, 2); boite(3.6, 0.72, 0.08, "bois", 2, y + 0.38, -4.4, 0, 2); for (const x of [0.2, 3.8]) boite(0.08, 0.74, 1.6, "bois", x, y + 0.37, -5); bloc(3, 2, -5, 3.8, 1.7); for (const u of [-1.15, -0.45]) moniteur(3, 2 + u, y + 1.14, -4.72, Math.PI + u * 0.1, 0.66, 0.38); boite(0.4, 0.02, 0.15, "noirMat", 1.5, y + 0.82, -5.5); cyl(0.07, 0.09, 0.02, "laiton", 3.4, y + 0.82, -5, 14); cyl(0.01, 0.01, 0.4, "laiton", 3.4, y + 1.02, -5, 6); sph(0.1, "neon", 3.4, y + 1.24, -5, 12)
  fauteuil(3, 2, -6.4, 0); const DIR = { f: 3, x: 2, z: -6.4, ry: 0, k: [1.6, y + 0.84, -5.55], pos: "assis" }
  { const bk = toile(1024, 512, (g, w, h) => { g.fillStyle = "#22160f"; g.fillRect(0, 0, w, h); for (let r = 0; r < 5; r++) { let x = 10; while (x < w - 20) { const bw = 9 + R() * 16, bh = 60 + R() * 26; g.fillStyle = ["#6d2a2a", "#26394f", "#a98a2a", "#30503a", "#4c535c", "#cfc6b4", "#1c1e22"][Math.floor(R() * 7)]; g.fillRect(x, 8 + r * 100 + (90 - bh), bw, bh); g.fillStyle = "rgba(230,200,120,.6)"; g.fillRect(x + 2, 8 + r * 100 + (90 - bh) + 12, bw - 4, 2); x += bw + 1.5 } g.fillStyle = "#4a3020"; g.fillRect(0, 98 + r * 100, w, 8) } }, { rep: false }); boite(6.4, 3.2, 0.4, "bois", 2, y + 1.6, Z0 + 0.35, 0, 2); panneau(6, 3, bk, 2, y + 1.62, Z0 + 0.57, 0, "e3", { mat: std(0xffffff, 0.8, 0, { map: bk }) }) }
  panneau(5, 2.5, E.tableau.t, 10.4, y + 2, Z0 + 0.3, 0, "e3"); boite(5.2, 2.7, 0.06, "noirMat", 10.4, y + 2, Z0 + 0.26)
  for (const [x, z, r] of [[10, 2.6, 0], [10, 5.6, Math.PI]]) { boite(3, 0.42, 0.95, "cuir", x, y + 0.32, z); boite(3, 0.5, 0.22, "cuir", x, y + 0.72, z + (r ? 0.46 : -0.46)); for (const s of [-1.42, 1.42]) boite(0.2, 0.36, 0.95, "cuir", x + s, y + 0.62, z); bloc(3, x, z, 3, 1) } boite(1.7, 0.06, 0.8, "bois", 10, y + 0.42, 4.1, 0, 2); for (const a of [-0.7, 0.7]) boite(0.06, 0.4, 0.7, "noir", 10 + a, y + 0.2, 4.1); bloc(3, 10, 4.1, 1.7, 0.8)
  const CANAPE = [{ f: 3, x: 9.3, z: 2.65, ry: 0, pos: "assis" }, { f: 3, x: 10.7, z: 2.65, ry: 0, pos: "assis" }, { f: 3, x: 9.3, z: 5.55, ry: Math.PI, pos: "assis" }, { f: 3, x: 10.7, z: 5.55, ry: Math.PI, pos: "assis" }]
  boite(0.06, FH - 0.4, 11, "verre", -5.2, y + 1.9, -4.4); peindre(ETAGES[3], -5.4, Z0, -5, -2.4, 0); peindre(ETAGES[3], -5.4, -0.6, -5, 1.2, 0); for (let i = 0; i <= 4; i++) boite(0.08, FH - 0.3, 0.08, "noir", -5.2, y + 1.95, Z0 + 0.4 + i * 2.6)
  const RISQUE = [poste(3, -9, -1.2, 0, { n: 3, haut: true, w: 2.4 }), poste(3, -13, 2, Math.PI / 2, { n: 2 })]
  boite(1.9, 0.95, 0.5, "bois", 15.9, y + 0.48, -8.6, 0, 2); for (let i = 0; i < 7; i++) cyl(0.045, 0.05, 0.28, ["laiton", "verreT", "rouge"][i % 3], 15.2 + i * 0.22, y + 1.1, -8.6, 8); bloc(3, 15.9, -8.6, 1.9, 0.6); plante(3, 6, -8.8, 2.1); plante(3, -6.2, 6.4, 1.9); plante(3, 16, 6.6, 2.1); boite(4.6, 0.02, 3.6, "rouge", 10, y + 0.012, 4.1)

  // ── Toit-terrasse ──
  courant = "e4"; y = etageY(4)
  for (const s of [-1, 1]) boite(0.05, 1.05, D, "verre", (s * W) / 2, y + 0.55, -1); boite(W, 1.05, 0.05, "verre", 0, y + 0.55, Z0 + 0.1); boite(8, 2.6, 4, "betonF", 9, y + 1.3, -7); bloc(4, 9, -7, 8, 4); for (const x of [6.8, 11.2]) cyl(1.1, 1.1, 0.4, "noir", x, y + 2.8, -7, 22)
  for (const [x, z] of [[-6, -4], [-1, -4], [3.6, 2]]) { boite(1.9, 0.08, 0.5, "bois", x, y + 0.45, z, 0, 1); for (const k of [-0.8, 0.8]) boite(0.08, 0.44, 0.45, "noir", x + k, y + 0.22, z); bloc(4, x, z, 1.9, 0.5) } cyl(0.18, 0.18, 0.75, "acier", -3.5, y + 0.38, -4, 14); bloc(4, -3.5, -4, 0.3, 0.3); plante(4, -9, 3, 1.8); plante(4, 8, 3.4, 1.8); plante(4, -14, 5, 1.8); 
  bloc(4, 0, Z1 - 0.8, 14, 1)


  // ─── La tour du groupe : 40 étages au-dessus de la terrasse, plateaux visibles derrière le verre ───
  courant = "tour"
  const TB = etageY(4) + 9, TE = 4.3, TN = 40, TW = 32, TD = 16.4, TZ = -1.2, TH = TN * TE
  M.verreTour = new T.MeshStandardMaterial({ color: 0x9fb6c6, roughness: 0.05, metalness: 0.75, transparent: true, opacity: 0.2, envMapIntensity: 1.3, depthWrite: false }); M.bandeau = glow(0xffe2b4, 0.7); { const t = toile(1024, 1024, (g, w, h) => { const n = 6, e = h / n; for (let f = 0; f < n; f++) { const y0 = f * e, d = g.createLinearGradient(0, y0, 0, y0 + e); d.addColorStop(0, "#fff0d2"); d.addColorStop(0.25, "#d9b98a"); d.addColorStop(1, "#5a4a38"); g.fillStyle = d; g.fillRect(0, y0, w, e); for (let i = 0; i < 16; i++) { const x = i * 64, v = R(); if (v > 0.8) { g.fillStyle = "rgba(10,12,18,.86)"; g.fillRect(x, y0, 64, e) } else if (v > 0.55) { g.fillStyle = "rgba(60,150,160,.8)"; g.fillRect(x + 8, y0 + e * 0.3, 46, e * 0.26) } g.fillStyle = "#171a20"; g.fillRect(x + 6, y0 + e * 0.74, 50, 4); if (R() > 0.35) { const px = x + 10 + R() * 40, s = R() > 0.5 ? 0.42 : 0.55; g.fillStyle = "#1b1e26"; g.beginPath(); g.arc(px, y0 + e * s, 6, 0, 7); g.fill(); g.fillRect(px - 9, y0 + e * s + 6, 18, e * 0.5) } } g.fillStyle = "#14171c"; g.fillRect(0, y0 + e - 9, w, 9) } }); M.vieTour = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.9 }) } M.couronne = glow(0xffb95e, 1.2)
  for (const sx of [-1, 1]) for (const zz of [Z0 + 1.6, Z1 - 1.8]) { cyl(0.75, 0.75, 9, "pierreC", sx * 14, etageY(4) + 4.5, zz, 20); cyl(0.95, 0.95, 0.5, "laiton", sx * 14, etageY(4) + 0.25, zz, 20); bloc(4, sx * 14, zz, 1.5, 1.5) }
  for (const x of [-5, 5]) { cyl(0.6, 0.6, 9, "pierreC", x, etageY(4) + 4.5, Z0 + 1.6, 20); bloc(4, x, Z0 + 1.6, 1.2, 1.2) }
  boite(TW + 1.6, 1.1, TD + 1.6, "pierreC", 0, TB - 0.4, TZ, 0, 4)
  const GR = [[0, 24, 1], [24, 34, 0.82], [34, 40, 0.62]]
  for (const [a, b, k] of GR) {
    const w = TW * k, d = TD * k, h = (b - a) * TE, yb = TB + a * TE
    for (let f = a; f < b; f++) { const yy = TB + f * TE; boite(w - 0.3, 0.35, d - 0.3, "beton", 0, yy, TZ, 0, 4); boite(w - 2, 0.05, 0.4, "bandeau", 0, yy + TE - 0.4, TZ + d * 0.2); boite(w - 2, 0.05, 0.4, "bandeau", 0, yy + TE - 0.4, TZ - d * 0.22); for (let i = 0; i < Math.floor(w / 5); i++) { const x = -w / 2 + 3 + i * 5; if ((i * 7 + f * 3) % 5) { boite(3.2, 0.06, 1, "blanc", x, yy + 0.95, TZ + d * 0.3); boite(3.2, 0.5, 0.05, "noirMat", x, yy + 1.35, TZ + d * 0.3 - 0.3) } } }
    boite(w - 2.6, h, d - 5.4, "vieTour", 0, yb + h / 2, TZ - 0.6, 0, [24, TE * 6]); boite(w, h, d, "verreTour", 0, yb + h / 2, TZ)
    const n = Math.round(w / 2.7); for (let i = 0; i <= n; i++) { const x = -w / 2 + (i * w) / n; for (const s of [-1, 1]) boite(i % 3 ? 0.14 : 0.5, h, i % 3 ? 0.3 : 0.7, i % 3 ? "noir" : "pierreC", x, yb + h / 2, TZ + s * (d / 2 + 0.12), 0, 4) } const q = Math.round(d / 2.7); for (let i = 0; i <= q; i++) for (const s of [-1, 1]) boite(i % 3 ? 0.3 : 0.7, h, i % 3 ? 0.14 : 0.5, i % 3 ? "noir" : "pierreC", s * (w / 2 + 0.12), yb + h / 2, TZ - d / 2 + (i * d) / q, 0, 4)
    boite(w + 1.4, 1.4, d + 1.4, "pierreC", 0, yb + h + 0.3, TZ, 0, 4); boite(w + 1.6, 0.16, d + 1.6, "couronne", 0, yb + h - 0.5, TZ)
  }
  { const yt = TB + TH + 1; for (let i = 0; i < 5; i++) boite(13 - i * 2.4, 5, 7 - i * 1.2, i % 2 ? "couronne" : "laiton", 0, yt + 2.5 + i * 5, TZ); cyl(0.12, 0.9, 34, "laiton", 0, yt + 41, TZ, 10); sph(0.7, "balise", 0, yt + 58.4, TZ, 10)
    const t = toile(2048, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.font = "800 190px 'Inter Tight', Helvetica, Arial, sans-serif"; g.fillText("TRADE TOOLBOX", w / 2, h / 2) }, { rep: false }); for (const s of [-1, 1]) panneau(25.5, 3.2, t, 0, TB + 34 * TE - 4, TZ + s * (TD * 0.41 + 0.7), s > 0 ? 0 : Math.PI, "tour", { transparent: true }) }
  courant = "ville"

  // ── Sapin de décembre dans le parc ──
  const mois = +new Intl.DateTimeFormat("en", { timeZone: "America/New_York", month: "numeric" }).format(new Date())
  if (mois === 12) { courant = "noel"; const x = 0, z = 31.5; cyl(0.28, 0.34, 1.2, "ecorce", x, SOL + 0.6, z); for (let i = 0; i < 9; i++) pose(new T.ConeGeometry(2.9 - i * 0.3, 2.1, 18, 1), "sapin", x, SOL + 1.9 + i * 0.95, z, i); for (let i = 0; i < 190; i++) { const u = i / 190, a = i * 2.4, r = 2.75 * (1 - u) + 0.06; sph(i % 6 ? 0.055 : 0.13, i % 6 ? "guirlande" : i % 12 ? "rouge" : "dore", x + Math.cos(a) * r, SOL + 1.35 + u * 8.9, z + Math.sin(a) * r, i % 6 ? 5 : 10) } sph(0.3, "guirlande", x, SOL + 11.2, z, 8); peindre(rue, x - 2.4, z - 2.4, x + 2.4, z + 2.4, 0) }

  // ─── Assemblage ───────────────────────────────────────────────────────────
  for (const [k, gs] of lots) { const [g, m] = k.split("|"); const geo = T.mergeGeometries(gs, false); gs.forEach((x) => x.dispose()); const o = new T.Mesh(geo, M[m]); o.name = k; const opaque = !["verre", "verreT", "verreTour", "bandeau", "couronne", "plafond", "neon", "led", "lampe"].includes(m) && !/^p\d/.test(m); o.castShadow = opaque; o.receiveShadow = opaque; o.matrixAutoUpdate = false; groupe(g).add(o) }

  // Mobiles : coupole, eau, vapeur, fumée
  const dome = new T.Group(); { const d = new T.Mesh(new T.SphereGeometry(6.9, 40, 20, 0, Math.PI * 1.86, 0, Math.PI / 2), std(0xd8dde0, 0.28, 0.75, { side: T.DoubleSide })); d.castShadow = true; dome.add(d); const t = new T.Mesh(new T.CylinderGeometry(0.6, 0.9, 7, 18), std(0x4a525a, 0.35, 0.7)); t.position.set(2.2, 4, -1.1); t.rotation.z = -0.85; t.rotation.y = 0.45; dome.add(t); dome.position.set(41, SOL + 5.3, -39); groupe("ville").add(dome) }
  const anneau = (() => { const nt = ecran(4096, 96); nt.t.wrapS = T.RepeatWrapping; const m = new T.Mesh(new T.CylinderGeometry(9, 9, 1.8, 64, 1, true), new T.MeshBasicMaterial({ map: nt.t, side: T.DoubleSide, toneMapped: false })); m.position.set(0, SOL + 30, -42); groupe("ville").add(m); E.anneau = nt; return m })()
  const bouffee = toile(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "rgba(255,255,255,.55)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128) }, { rep: false })
  const vapeur = []; for (const [i, [x, z]] of [...BOUCHES, [-34.4, -43]].entries()) for (let k = 0; k < 6; k++) { const m = new T.Sprite(new T.SpriteMaterial({ map: bouffee, transparent: true, opacity: 0, depthWrite: false, color: 0xd9dde2 })); m.userData = { x, z, y: i === BOUCHES.length ? SOL + 15 : 0.1, t: k / 6, s: i === BOUCHES.length ? 2.2 : 1 }; groupe("ville").add(m); vapeur.push(m) }

  // Lumières intérieures : une par étage, plus le bar
  const interieures = [0, 1, 2, 3].map((f) => { const l = new T.PointLight(0xffe6c4, 0, 34, 1.5); l.position.set(0, etageY(f) + FH - 1, -0.5); groupe("e" + f).add(l); return l })
  const lBar = new T.PointLight(0xffb978, 0, 26, 1.4); lBar.position.set(BAR.x, SOL + 3.3, BAR.z - 0.5); groupe("ville").add(lBar)
  const lRue = [[-9.8, 14], [9.8, 14], [0, 31], [-40, 16]].map(([x, z]) => { const l = new T.PointLight(0xffc98a, 0, 26, 1.5); l.position.set(x, 4.6, z); groupe("ville").add(l); return l })

  // ─── Ciel et heure ────────────────────────────────────────────────────────
  const ciel = new T.Sky(); ciel.scale.setScalar(4000); scene.add(ciel); const u = ciel.material.uniforms; u.turbidity.value = 5; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8
  const etoiles = (() => { const p = []; for (let i = 0; i < 900; i++) { const a = R() * 7, v = 0.08 + R() * 0.92, q = Math.sqrt(1 - v * v); p.push(Math.cos(a) * q * 900, v * 900, Math.sin(a) * q * 900) } const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false })); scene.add(m); return m })()
  const hemi = new T.HemisphereLight(0xbfd4f0, 0x6a6054, 1); scene.add(hemi)
  const soleil = new T.DirectionalLight(0xffffff, 3); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.bias = -0.0003; soleil.shadow.normalBias = 0.05; Object.assign(soleil.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 10, far: 260 }); scene.add(soleil, soleil.target)
  scene.fog = new T.Fog(0xaab4c0, 170, 760)
  const pm = new T.PMREMGenerator(renderer), scEnv = new T.Scene(), cielEnv = new T.Sky(); cielEnv.scale.setScalar(1000); scEnv.add(cielEnv); let env = null, derniereHeure = -99
  /** Applique une heure (0–24, New York) : soleil, ciel, reflets, fenêtres et lampes. */
  function heure(h, ouvert, force) {
    if (!force && Math.abs(h - derniereHeure) < 0.08) return
    derniereHeure = h
    const a = ((h - 6.2) / 12.4) * Math.PI, haut = Math.sin(a) * 0.95, jour = T.MathUtils.smoothstep(haut, -0.12, 0.22), nuit = 1 - T.MathUtils.smoothstep(haut, -0.16, 0.08)
    const dir = new T.Vector3(Math.cos(a) * 0.85, Math.max(-0.3, haut) * 0.75, 0.55).normalize(); u.sunPosition.value.copy(dir)
    const lum = new T.Vector3(Math.cos(a) * 0.85, Math.max(0.24, haut) * 0.8, 0.62).normalize(); if (nuit > 0.7) lum.set(-0.4, 0.8, 0.5).normalize()
    soleil.position.copy(lum).multiplyScalar(120); soleil.target.position.set(0, 4, 8); soleil.position.add(soleil.target.position)
    const bas = 1 - T.MathUtils.smoothstep(haut, 0.05, 0.5); soleil.color.setRGB(1, T.MathUtils.lerp(0.95, 0.62, bas * jour), T.MathUtils.lerp(0.88, 0.36, bas * jour)); if (nuit > 0.7) soleil.color.setRGB(0.55, 0.66, 1)
    soleil.intensity = nuit > 0.7 ? 0.32 : 0.35 + 3 * jour; hemi.intensity = 0.16 + 0.75 * jour; hemi.color.setRGB(0.55 + 0.36 * jour, 0.66 + 0.25 * jour, 0.95)
    etoiles.material.opacity = nuit * 0.9; ciel.visible = nuit < 0.72; const f = new T.Color().setRGB(0.03, 0.04, 0.075).lerp(new T.Color(bas > 0.5 ? 0xb08a78 : 0xa9b8c8), jour); scene.fog.color.copy(f); scene.background = nuit >= 0.72 ? new T.Color(0x070b16) : null
    for (const k of F) M[k].emissiveIntensity = 0.04 + nuit * 0.85 + (1 - jour) * 0.1; M.lampe.emissiveIntensity = 0.15 + nuit * 7; M.bandeau.emissiveIntensity = 0.35 + nuit * 1.2; M.couronne.emissiveIntensity = 0.3 + nuit * 2.6; M.verreTour.opacity = 0.4 - nuit * 0.3; M.vieTour.emissiveIntensity = 0.12 + nuit * 0.75; M.neon.emissiveIntensity = 0.5 + nuit * 1.6
    lRue.forEach((l) => (l.intensity = nuit * 26)); lBar.intensity = 26 + nuit * 42
    interieur(ouvert); interieures.forEach((l) => (l.userData.nuit = nuit))
    cielEnv.material.uniforms.sunPosition.value.copy(dir); for (const k of ["turbidity", "rayleigh", "mieCoefficient", "mieDirectionalG"]) cielEnv.material.uniforms[k].value = u[k].value
    const old = env; env = pm.fromScene(scEnv, 0, 1, 2000); scene.environment = env.texture; scene.environmentIntensity = 0.1 + 0.3 * jour; if (old) old.dispose()
    renderer.toneMappingExposure = T.MathUtils.lerp(0.95, 0.62, jour)
  }
  let allume = [1, 1, 1, 1]
  function interieur(n) { allume = n; interieures.forEach((l, i) => (l.intensity = 2 + 26 * n[i])); M.plafond.emissiveIntensity = 0.12 + 1.15 * Math.max(...n) }

  // ─── Circulation ──────────────────────────────────────────────────────────
  const voitures = [], profil = new T.Shape(); { const s = profil; s.moveTo(-2.3, 0.32); s.lineTo(2.25, 0.32); s.quadraticCurveTo(2.42, 0.55, 2.34, 0.82); s.quadraticCurveTo(1.9, 0.98, 1.15, 1.02); s.quadraticCurveTo(0.7, 1.42, 0.2, 1.47); s.lineTo(-0.9, 1.46); s.quadraticCurveTo(-1.5, 1.36, -1.85, 1.04); s.quadraticCurveTo(-2.35, 1, -2.4, 0.78); s.quadraticCurveTo(-2.42, 0.45, -2.3, 0.32) }
  const gC = new T.ExtrudeGeometry(profil, { depth: 1.62, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.11, bevelSegments: 4, curveSegments: 14 }); gC.translate(0, 0, -0.81)
  const vit = new T.Shape(); { const s = vit; s.moveTo(1.02, 1.05); s.quadraticCurveTo(0.62, 1.37, 0.2, 1.41); s.lineTo(-0.88, 1.4); s.quadraticCurveTo(-1.35, 1.3, -1.62, 1.06); s.lineTo(1.02, 1.05) } const gV = new T.ExtrudeGeometry(vit, { depth: 1.86, bevelEnabled: false, curveSegments: 10 }); gV.translate(0, 0, -0.93)
  const roues = []; for (const x of [-1.45, 1.42]) for (const z of [-0.84, 0.84]) { const g = new T.CylinderGeometry(0.34, 0.34, 0.24, 20); g.rotateX(Math.PI / 2); g.translate(x, 0.34, z); roues.push(g.toNonIndexed()) } const gR = T.mergeGeometries(roues), jantes = []; for (const x of [-1.45, 1.42]) for (const z of [-0.965, 0.965]) { const g = new T.CylinderGeometry(0.2, 0.2, 0.02, 16); g.rotateX(Math.PI / 2); g.translate(x, 0.34, z); jantes.push(g.toNonIndexed()) } const gJ = T.mergeGeometries(jantes)
  const bx = (w, h, d, x, y, z) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return g.toNonIndexed() }, gPh = T.mergeGeometries([bx(0.06, 0.13, 0.36, 2.36, 0.7, 0.58), bx(0.06, 0.13, 0.36, 2.36, 0.7, -0.58)]), gAr = T.mergeGeometries([bx(0.06, 0.12, 0.4, -2.44, 0.8, 0.58), bx(0.06, 0.12, 0.4, -2.44, 0.8, -0.58)])
  const mV = std(0x0a0e12, 0.05, 0.6, { envMapIntensity: 1.6 }), mR = std(0x101113, 0.85), mJ = std(0xb8bec4, 0.3, 0.9), mPh = glow(0xfff2d8, 2), taxi = toile(256, 64, (g) => { g.fillStyle = "#fff6d8"; g.fillRect(0, 0, 256, 64); g.fillStyle = "#111"; g.font = "800 46px Helvetica, Arial"; g.textAlign = "center"; g.fillText("TAXI", 128, 48) }, { rep: false })
  function voiture(couleur, axe, voie, sens, vmax, pos, o = {}) {
    const g = new T.Group(), c = new T.Mesh(gC, new T.MeshPhysicalMaterial({ color: couleur, roughness: 0.35, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 })); c.castShadow = true; g.add(c, new T.Mesh(gV, mV), new T.Mesh(gR, mR), new T.Mesh(gJ, mJ), new T.Mesh(gPh, mPh)); const ar = new T.Mesh(gAr, glow(0xff1a10, 1.5)); g.add(ar)
    if (o.taxi) { const t = new T.Mesh(new T.BoxGeometry(0.2, 0.2, 0.8), new T.MeshBasicMaterial({ map: taxi })); t.position.set(-0.3, 1.66, 0); g.add(t) }
    if (o.suv) g.scale.set(1.08, 1.2, 1.06); if (o.cargo) { const b = new T.Mesh(new T.BoxGeometry(3, 1.9, 1.95), std(o.cargo, 0.5, 0.2)); b.position.set(-1.2, 1.75, 0); b.castShadow = true; g.add(b); const t = toile(512, 256, (k) => { k.fillStyle = "#" + new T.Color(o.cargo).getHexString(); k.fillRect(0, 0, 512, 256); k.fillStyle = "#fff"; k.font = "800 70px Helvetica, Arial"; k.textAlign = "center"; k.fillText(o.texte, 256, 150) }, { rep: false }); for (const s of [-1, 1]) { const q = new T.Mesh(new T.PlaneGeometry(2.8, 1.4), std(0xffffff, 0.6, 0, { map: t })); q.position.set(-1.2, 1.8, s * 0.985); if (s < 0) q.rotation.y = Math.PI; g.add(q) } g.scale.setScalar(1.12) }
    scene.add(g); const v = { g, axe, voie, sens, vmax, v: vmax, p: pos, ar, long: o.cargo ? 6 : 4.8 }; voitures.push(v); g.rotation.y = axe === "x" ? (sens > 0 ? 0 : Math.PI) : sens > 0 ? -Math.PI / 2 : Math.PI / 2; return v
  }
  const JT = 0xf2b01e, CO = [0x15181c, 0xc9ced2, 0x23344a, 0x6b1b1b, 0xe8e9ea, 0x394148]
  for (let i = 0; i < 6; i++) { voiture(i % 2 ? CO[i] : JT, "x", 19.2, -1, 8.5 + (i % 3), -110 + i * 38, { taxi: !(i % 2), suv: i === 3 }); voiture(i % 3 ? CO[(i + 3) % 6] : JT, "x", 14.8, 1, 8 + (i % 3), -118 + i * 40, { taxi: !(i % 3), suv: i === 4 }) }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) voiture(i === 1 ? JT : CO[(i + (s > 0 ? 2 : 0)) % 6], "z", s * XS + (i % 2 ? -2.2 : 2.2), i % 2 ? 1 : -1, 8, -100 + i * 60, { taxi: i === 1 }); voiture(0x1c2b36, "x", -22.4, -1, 8, 10, { cargo: 0x155562, texte: "DATA" }); voiture(0x20242a, "x", -26.6, 1, 7, -60, { cargo: 0x343a42, texte: "FONDS" })
  let tFeu = 0
  function circulation(dt, pietons, densite = 1) {
    tFeu = (tFeu + dt) % 34; const etat = (axe) => { const t = axe === "x" ? tFeu : (tFeu + 17) % 34; return t < 13 ? 2 : t < 15.5 ? 1 : 0 }
    for (const f of feux) f.b.forEach((m, i) => (m.material.emissiveIntensity = etat(f.axe) === i ? 5 : 0.05))
    voitures.forEach((v, i) => {
      v.g.visible = i % 10 < densite * 10; if (!v.g.visible) return
      let libre = 40; const d = (q) => (q - v.p) * v.sens
      for (const o of voitures) if (o !== v && o.g.visible && o.axe === v.axe && Math.abs(o.voie - v.voie) < 1) { let e = d(o.p); if (e > 0) libre = Math.min(libre, e - (v.long + o.long) / 2 - 1.4) }
      if (etat(v.axe) !== 2) { const arrets = v.axe === "x" ? [-XS, XS].map((x) => x - v.sens * (LX / 2 + 4.6)) : [17, -24.5].map((z) => z - v.sens * 9.2); for (const a of arrets) { const e = d(a) - v.long / 2; if (e > -0.6 && e < 30) libre = Math.min(libre, e) } }
      for (const [x, z] of pietons) { const e = v.axe === "x" ? d(x) : d(z), l = Math.abs((v.axe === "x" ? z : x) - v.voie); if (l < 1.9 && e > 0 && e < 16) libre = Math.min(libre, e - v.long / 2 - 1.6) }
      const vv = libre < 0.4 ? 0 : Math.min(v.vmax, Math.sqrt(2 * 3.4 * Math.max(0, libre))), av = v.v; v.v += T.MathUtils.clamp(vv - v.v, -9 * dt, 2.6 * dt); v.p += v.v * v.sens * dt; const lim = v.axe === "z" ? 74 : 125; if (v.p > lim) v.p = -125; else if (v.p < -125) v.p = lim
      v.ar.material.emissiveIntensity = v.v < av - 0.01 || v.v < 0.2 ? 6 : 1.4; v.axe === "x" ? v.g.position.set(v.p, 0, v.voie) : v.g.position.set(v.voie, 0, v.p)
    })
  }

  function animer(dt, t) {
    dome.rotation.y += dt * 0.05; anneau.material.map.offset.x += dt * 0.012; E.ruban.t.offset.x += dt * 0.018; E.nouvelles.t.offset.x += dt * 0.02
    for (const m of vapeur) { const q = m.userData; q.t = (q.t + dt * 0.16) % 1; m.position.set(q.x + Math.sin(q.t * 5 + q.x) * 0.4 + q.t * 1.2, q.y + q.t * 4.2 * q.s, q.z + q.t * 0.6); m.scale.setScalar((0.6 + q.t * 2.6) * q.s); m.material.opacity = Math.sin(q.t * Math.PI) * 0.17 }
    for (const { m, p } of drapeaux) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const x = p.getX(i), k = x / 2.7; a.setZ(i, Math.sin(x * 2.6 - t * 4.2 + p.getY(i)) * 0.17 * k); a.setY(i, p.getY(i) - k * k * 0.25) } a.needsUpdate = true; m.geometry.computeVertexNormals() }
  }
  return { M, G, E, zones, rue, heure, interieur, circulation, animer, soleil, lampes, facade: groupe("facade"), voitures, lieux: { postes: POSTES, lab: LAB, reunion: REUNION, dir: DIR, risque: RISQUE, accueil: ACCUEIL, sieges: SIEGES, canape: CANAPE, bancs: BANCS, bar: BAR, tablesBar: TABLES_BAR, ascenseur, porte: PORTE, metro: METRO, tour: { bas: TB, pas: TE, n: TN, w: TW, d: TD, z: TZ, gradins: GR } } }
}
