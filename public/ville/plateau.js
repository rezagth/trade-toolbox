/**
 * Grand plateau : une salle des marchés de près de 300 postes, avec passerelle, galerie, anneau de cours et horizon de la ville.
 * Un seul plan, six ambiances : New York, Londres, Paris, Dubaï, Hong Kong, Tokyo. Décors inventés, sans copie d'immeubles réels récents.
 */
import * as T from "three"
import { toile, etageY } from "./monde.js"
import { Foule } from "./foule.js"

export const VILLES = {
  newyork: { nom: "New York", pays: "États-Unis", lat: 40.7, lon: -74, tz: "America/New_York", bourse: [9.5, 16], sol: 0x25282d, mur: 0x1b1f25, bois: 0x3c2a1c, metal: 0xb08d45, acc: "#e8251a", hauteur: -95, rue: "Wall Street" },
  londres: { nom: "Londres", pays: "Royaume-Uni", lat: 51.5, lon: -0.1, tz: "Europe/London", bourse: [8, 16.5], sol: 0x23302b, mur: 0x2b2620, bois: 0x4a2f1d, metal: 0xc0a262, acc: "#1f8a5b", hauteur: -48, rue: "la City" },
  paris: { nom: "Paris", pays: "France", lat: 48.86, lon: 2.35, tz: "Europe/Paris", bourse: [9, 17.5], sol: 0x59493a, mur: 0xcfc4b0, bois: 0x6d4a2e, metal: 0xc7a45a, acc: "#3b6fd4", hauteur: -24, rue: "la place de la Bourse" },
  dubai: { nom: "Dubaï", pays: "Émirats arabes unis", lat: 25.2, lon: 55.3, tz: "Asia/Dubai", bourse: [10, 15], sol: 0x8d8371, mur: 0xe2d8c5, bois: 0x7b5a36, metal: 0xd9ad4a, acc: "#d9a53a", hauteur: -150, rue: "le quartier financier" },
  hongkong: { nom: "Hong Kong", pays: "Chine", lat: 22.3, lon: 114.2, tz: "Asia/Hong_Kong", bourse: [9.5, 16], sol: 0x1c1f2a, mur: 0x20222c, bois: 0x3a1c1c, metal: 0xc94a3d, acc: "#ff3d5a", hauteur: -110, rue: "Central" },
  tokyo: { nom: "Tokyo", pays: "Japon", lat: 35.7, lon: 139.7, tz: "Asia/Tokyo", bourse: [9, 15.5], sol: 0x6b6256, mur: 0xddd6c9, bois: 0xa27b50, metal: 0x3c4045, acc: "#e0455e", hauteur: -80, rue: "Marunouchi" },
}
const FOULE = [["claire"], ["nadia"], ["marcus"], ["hugo", "brightness(1.15)"], ["mei"], ["karim"], ["samuel", "brightness(1.5)"], ["david", "brightness(.6)"], ["priya"], ["tom"], ["thomas", "brightness(.62)"], ["wei"], ["ines", "hue-rotate(200deg)"], ["claire", "brightness(2)"], ["hugo", "brightness(.4) saturate(.4)"]]
export const MODELES_FOULE = FOULE

export function plateau(scene, monde, id) {
  const C = VILLES[id], M = { ...monde.M }, y = etageY(1), racine = new T.Group(); racine.name = "plateau-" + id; scene.add(racine)
  let s = 77 + id.length * 13; const R = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
  const std = (c, r = 0.7, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }), glow = (c, i) => new T.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: i, roughness: 0.5 })
  Object.assign(M, { sol: std(new T.Color(C.sol).multiplyScalar(2.6).lerp(new T.Color(0xffffff), 0.22), 0.96, 0, { map: monde.M.moquette.map }), dalle: std(new T.Color(C.mur).lerp(new T.Color(0xffffff), 0.45), 0.2, 0, { map: monde.M.marbre.map, envMapIntensity: 0.5 }), mur: std(C.mur, 0.85), bois: std(C.bois, 0.45, 0, { map: monde.M.bois.map }), metal: std(C.metal, 0.3, 0.9), filet: glow(C.acc, 1.7), plaf: std(0x0f1114, 0.95), tube: glow(0xfff0da, 1.5), eauM: std(id === "dubai" ? 0x2a6d7c : 0x1f3c4a, 0.15, 0.4), sable: std(0xc9ad7c, 1), colline: std(0x2f4a33, 1), rougeB: std(0xc8452f, 0.7), fer: std(0x6b5442, 0.7, 0.4) }); M.bois.color.lerp(new T.Color(0xffffff), 0.35)
  const lots = new Map(), jetables = []
  function pose(g, m, x, yy, z, ry = 0, rx = 0, rz = 0) { g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, yy, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, "YXZ")), new T.Vector3(1, 1, 1))); if (g.index) g = g.toNonIndexed(); if (!lots.has(m)) lots.set(m, []); lots.get(m).push(g) }
  function boite(w, h, d, m, x, yy, z, ry = 0, tile = 3, rx = 0, rz = 0) { const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, D = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], t = Array.isArray(tile) ? tile : [tile, tile]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, (uv.getX(k) * D[f][0]) / t[0], (uv.getY(k) * D[f][1]) / t[1]) } pose(g, m, x, yy, z, ry, rx, rz) }
  const cyl = (a, b, h, m, x, yy, z, n = 18, rx = 0, rz = 0) => pose(new T.CylinderGeometry(a, b, h, n), m, x, yy, z, 0, rx, rz)
  const panneau = (w, h, tex, x, yy, z, ry = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, yy, z); m.rotation.y = ry; racine.add(m); return m }

  // ── Zone de marche ──
  const X0 = -42, X1 = 42, ZA = -30, ZB = 21, H = 13, z = { id: 1, x0: X0, z0: ZA, c: 0.4, w: Math.ceil(84 / 0.4), h: Math.ceil(51 / 0.4), y }; z.b = new Uint8Array(z.w * z.h).fill(1)
  const bloc = (x, zz, w, d, m = 0.2) => { for (let j = Math.max(0, Math.floor((zz - d / 2 - m - ZA) / z.c)); j < Math.min(z.h, Math.ceil((zz + d / 2 + m - ZA) / z.c)); j++) for (let i = Math.max(0, Math.floor((x - w / 2 - m - X0) / z.c)); i < Math.min(z.w, Math.ceil((x + w / 2 + m - X0) / z.c)); i++) z.b[j * z.w + i] = 0 }
  bloc(0, ZA + 0.5, 84, 1); bloc(0, ZB - 0.3, 84, 0.8); bloc(X0 + 0.4, -5, 1, 60); bloc(X1 - 0.4, -5, 1, 60)

  // ── Coque ──
  boite(84, 0.5, 51, "mur", 0, y - 0.27, -4.5); const sol = new T.PlaneGeometry(84, 51); { const uv = sol.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 42, uv.getY(i) * 25) } sol.rotateX(-Math.PI / 2); pose(sol, "sol", 0, y + 0.004, -4.5)
  for (const x of [-12, 12]) boite(2.6, 0.02, 50, "dalle", x, y + 0.008, -4.5, 0, 3); boite(84, 0.02, 4.6, "dalle", 0, y + 0.007, 16.6, 0, 3); boite(84, 0.02, 3.2, "dalle", 0, y + 0.0065, -26.4, 0, 3)
  boite(84, H, 0.5, "mur", 0, y + H / 2, ZA - 0.1); boite(84, 0.4, 51, "plaf", 0, y + H + 0.2, -4.5)
  for (let i = -8; i <= 8; i++) boite(0.18, 0.7, 51, "noir", i * 5, y + H - 0.4, -4.5); for (let i = -7; i <= 7; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) boite(3.4, 0.05, 0.2, "tube", i * 5 + 2.5, y + H - 0.8, -25 + j * 10)
  for (const sx of [-1, 1]) { boite(0.08, H, 51, "verre", sx * 42, y + H / 2, -4.5); for (let i = 0; i <= 10; i++) boite(0.3, H, 0.35, "noir", sx * 42, y + H / 2, ZA + i * 5.1); boite(0.25, 0.3, 51, "metal", sx * 42, y + 5.2, -4.5) }
  // Colonnes habillées
  for (const sx of [-1, 1]) for (const zz of [-23, -11, 1, 13]) { const x = sx * 36.5; boite(1.3, H, 1.3, "dalle", x, y + H / 2, zz, 0, 3); boite(1.42, 0.5, 1.42, "metal", x, y + 0.25, zz); boite(1.42, 0.3, 1.42, "metal", x, y + H - 0.9, zz); boite(0.06, H - 2, 0.06, "filet", x - sx * 0.68, y + H / 2, zz); bloc(x, zz, 1.3, 1.3) }
  // Galerie en fer à cheval
  const g = y + 5.2; for (const sx of [-1, 1]) { boite(5.4, 0.4, 46, "mur", sx * 39.2, g, -4.5); boite(0.05, 1.1, 46, "verre", sx * 36.5, g + 0.75, -4.5); boite(0.08, 0.08, 46, "metal", sx * 36.5, g + 1.32, -4.5); boite(0.1, 0.1, 46, "filet", sx * 36.46, g - 0.16, -4.5) }
  boite(84, 0.4, 3.4, "mur", 0, g + 5.2, ZA + 1.7); 
  // Bureaux vitrés sous la galerie
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { const zz = -20 + i * 11; boite(0.05, 4.4, 8.6, "verre", sx * 37.6, y + 2.2, zz); boite(4.6, 4.4, 0.12, "bois", sx * 39.8, y + 2.2, zz - 4.4, 0, 2); boite(2.4, 0.06, 1.1, "bois", sx * 40, y + 0.75, zz, Math.PI / 2, 2); boite(0.1, 0.72, 0.9, "noir", sx * 40, y + 0.37, zz - 1); boite(0.1, 0.72, 0.9, "noir", sx * 40, y + 0.37, zz + 1) } for (const sx of [-1, 1]) bloc(sx * 40, -4.5, 5.2, 46)

  // ── Mur d'écrans et anneau de cours ──
  const E = monde.E; boite(43, 11, 0.4, "noirMat", 0, y + 6.1, ZA + 0.35); panneau(41.6, 10.4, E.mur.t, 0, y + 6.1, ZA + 0.58); for (const sx of [-1, 1]) { boite(15, 7.8, 0.3, "noirMat", sx * 30.5, y + 5.2, ZA + 0.35); panneau(14.4, 7.2, sx < 0 ? E.partie.t : E.tableau.t, sx * 30.5, y + 5.2, ZA + 0.53) }
  E.nouvelles.t.repeat.set(0.5, 1); panneau(41.6, 0.8, E.nouvelles.t, 0, y + 0.55, ZA + 0.6)
  const anneau = new T.Mesh(new T.CylinderGeometry(7.4, 7.4, 1.3, 72, 1, true), new T.MeshBasicMaterial({ map: E.anneauT ??= (() => { const t = E.ruban.t.clone(); t.repeat.set(1, 1); t.needsUpdate = true; return t })(), toneMapped: false })); { const g = anneau.geometry.clone(), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); const m = anneau.material.clone(); m.side = T.BackSide; anneau.add(new T.Mesh(g, m)) } anneau.position.set(0, y + 11, -1); racine.add(anneau)
  for (const k of [-0.74, 0.74]) pose(new T.TorusGeometry(7.45, 0.08, 8, 72), "metal", 0, y + 11 + k, -1, 0, Math.PI / 2); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; cyl(0.03, 0.03, 1.6, "noir", Math.cos(a) * 7.4, y + 12.4, -1 + Math.sin(a) * 7.4, 6) }

  // ── 288 postes ──
  const POSTES = [], places = []; const unit = new Map(), ajoute = (m, geo) => { if (!unit.has(m)) unit.set(m, []); unit.get(m).push(geo.index ? geo.toNonIndexed() : geo) }, b = (w, h, d, m, x, yy, zz) => { const k = new T.BoxGeometry(w, h, d); k.translate(x, yy, zz); ajoute(m, k) }
  b(2.44, 0.04, 0.82, "blanc", 0, 0.74, 0.62); b(0.04, 0.72, 0.7, "noir", -1.18, 0.36, 0.62); b(0.04, 0.72, 0.7, "noir", 1.18, 0.36, 0.62); b(0.44, 0.02, 0.15, "noirMat", 0, 0.77, 0.38); b(0.16, 0.06, 0.18, "noirMat", -0.62, 0.79, 0.45); b(0.5, 0.08, 0.5, "cuirN", 0, 0.47, 0); b(0.46, 0.62, 0.07, "cuirN", 0, 0.86, -0.25); b(0.06, 0.36, 0.06, "acier", 0, 0.26, 0); b(0.5, 0.03, 0.06, "noir", 0, 0.07, 0); b(0.06, 0.03, 0.5, "noir", 0, 0.07, 0)
  for (const [u, h] of [[-0.62, 1.04], [0, 1.04], [0.62, 1.04], [-0.31, 1.44], [0.31, 1.44]]) { b(0.62, 0.36, 0.03, "noirMat", u, h, 0.86); if (h < 1.2) b(0.04, 0.22, 0.03, "noir", u, 0.83, 0.88) }
  const ecr = [[-0.62, 1.04], [0, 1.04], [0.62, 1.04], [-0.31, 1.44], [0.31, 1.44]].map(([u, h]) => { const k = new T.PlaneGeometry(0.59, 0.33); k.rotateY(Math.PI); k.translate(u, h, 0.843); return k.toNonIndexed() })
  const mats = [], blocs = [[-24, 9], [0, 8], [24, 9]]
  for (let r = 0; r < 6; r++) { const zz = -20.5 + r * 6.1; for (const [cx, n] of blocs) { const w = n * 2.5; boite(w, 0.34, 0.05, "mur", cx, y + 0.86, zz); boite(w, 0.04, 0.05, "filet", cx, y + 1.045, zz); bloc(cx, zz, w, 1.7, 0.12); for (let k = 0; k < n; k++) for (const cote of [1, -1]) { const x = cx - w / 2 + 1.25 + k * 2.5, zc = zz - cote * 1.34, ry = cote > 0 ? 0 : Math.PI; mats.push(new T.Matrix4().compose(new T.Vector3(x, y, zc), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(1, 1, 1))); bloc(x, zc, 0.4, 0.4, 0.02); places.push({ f: 1, x, z: zc, ry, k: [x, y + 0.8, zc + cote * 0.38], pos: "assis", r, cx }) } } }
  for (const [m, gs] of unit) { const im = new T.InstancedMesh(T.mergeGeometries(gs), M[m], mats.length); mats.forEach((k, i) => im.setMatrixAt(i, k)); im.receiveShadow = true; im.computeBoundingSphere(); racine.add(im); jetables.push(im.geometry) }
  ecr.forEach((k, e) => { for (let d = 0; d < 2; d++) { const l = mats.filter((_, i) => i % 2 === d), im = new T.InstancedMesh(k, M["p" + ((e * 2 + d) % 8)], l.length); l.forEach((q, i) => im.setMatrixAt(i, q)); im.computeBoundingSphere(); racine.add(im) } })
  // Postes des personnes nommées : au centre, près de la passerelle
  const nommes = [[4, 0], [5, 0], [3, 0], [5, 24], [4, -24]].flatMap(([r, cx]) => places.filter((p) => p.r === r && p.cx === cx)); const libres = new Set(places); for (const p of nommes.slice(0, 14)) { POSTES.push(p); libres.delete(p) }

  // ── Passerelle de commandement ──
  boite(15, 0.5, 4.2, "bois", 0, y + 0.25, 17.4, 0, 2); boite(15.2, 0.1, 0.1, "metal", 0, y + 0.48, 15.28); boite(15, 0.02, 4.2, "dalle", 0, y + 0.51, 17.4, 0, 3); boite(5.4, 0.08, 1.2, "bois", 0, y + 1.3, 17.2, 0, 2); boite(5.2, 0.74, 0.1, "bois", 0, y + 0.9, 16.75, 0, 2); boite(0.1, 0.76, 1, "metal", -2.6, y + 0.9, 17.2); boite(0.1, 0.76, 1, "metal", 2.6, y + 0.9, 17.2); for (const u of [-1.4, 0, 1.4]) { boite(1.2, 0.68, 0.04, "noirMat", u, y + 1.78, 16.8); const q = new T.PlaneGeometry(1.16, 0.64); pose(q, "p" + ((u + 1.4) | 0), u, y + 1.78, 16.83) } bloc(0, 17.4, 15.2, 4.4)
  const ascenseur = { x: -30, zf: -26.2 }; for (const k of [-1.2, 1.2]) { boite(1.7, 2.6, 0.2, "acier", ascenseur.x + k, y + 1.3, ZA + 0.75); boite(1.9, 0.12, 0.3, "metal", ascenseur.x + k, y + 2.66, ZA + 0.78); boite(0.02, 2.5, 0.24, "noir", ascenseur.x + k, y + 1.3, ZA + 0.76) }
  // Cafés : deux comptoirs de part et d'autre
  const pause = [[27, 16.4], [-27, 16.4]]; for (const [x, zz] of pause) { boite(4.4, 1, 0.7, "bois", x, y + 0.5, zz + 2.6, 0, 2); boite(4.6, 0.06, 0.85, "dalle", x, y + 1.03, zz + 2.6); boite(0.7, 0.6, 0.45, "acier", x - 1, y + 1.35, zz + 2.6); cyl(0.36, 0.36, 0.04, "blanc", x - 1.6, y + 1.05, zz - 0.3, 18); cyl(0.03, 0.03, 1.02, "noir", x - 1.6, y + 0.52, zz - 0.3, 8); bloc(x, zz + 2.6, 4.6, 0.9); bloc(x - 1.6, zz - 0.3, 0.6, 0.6, 0.02) }
  { const n = toile(2048, 200, (k, w, h) => { k.clearRect(0, 0, w, h); k.textAlign = "center"; k.textBaseline = "middle"; k.fillStyle = "#fff"; k.font = "800 120px 'Inter Tight', Helvetica, Arial, sans-serif"; k.fillText("TRADE TOOLBOX CAPITAL", w / 2, h * 0.42); k.fillStyle = C.acc; k.font = "700 52px Helvetica, Arial, sans-serif"; k.fillText(C.nom.toUpperCase(), w / 2, h * 0.86) }, { rep: false }); const m = panneau(20, 1.95, n, 0, y + 12.1, ZA + 3.6); m.material.transparent = true }

  // ── Horizon ──
  const base = y + C.hauteur, F = { newyork: ["f_calcaire", "f_granit", "f_verre", "f_bronze", "f_brique"], londres: ["f_brique", "f_calcaire", "f_verre", "f_granit"], paris: ["f_calcaire", "f_calcaire", "f_calcaire"], dubai: ["f_verre", "f_bronze", "f_verre", "f_granit"], hongkong: ["f_verre", "f_bronze", "f_granit", "f_verre"], tokyo: ["f_granit", "f_verre", "f_calcaire", "f_bronze"] }[id]
  const haut = { newyork: [60, 150], londres: [22, 74], paris: [17, 24], dubai: [50, 190], hongkong: [80, 170], tokyo: [40, 120] }[id], ville = (x, zz, w, d, h, k) => { const m = F[k % F.length]; boite(w, h, d, m, x, base + h / 2, zz, 0, [22, 26]); boite(w + 0.8, 1.2, d + 0.8, id === "paris" ? "pierre" : "noir", x, base + h + 0.4, zz); if (id === "paris") boite(w * 0.94, 3.6, d * 0.94, "betonF", x, base + h + 2.4, zz); if (h > 95) { cyl(0.2, 0.5, 16, "acier", x, base + h + 8, zz, 6); pose(new T.SphereGeometry(0.7, 8, 6), "balise", x, base + h + 16.4, zz) } }
  const mer = { dubai: -1, hongkong: 1, tokyo: 0, newyork: 0, londres: 0, paris: 0 }[id]; { const p = new T.PlaneGeometry(1800, 1800); p.rotateX(-Math.PI / 2); pose(p, id === "dubai" ? "sable" : "asphalte", 0, base - 0.3, 0) }
  if (mer) { const p = new T.PlaneGeometry(700, 1600); p.rotateX(-Math.PI / 2); pose(p, "eauM", mer * 470, base, 0) } if (id === "londres" || id === "paris") { const p = new T.PlaneGeometry(1500, 44); p.rotateX(-Math.PI / 2); pose(p, "eauM", 0, base + 0.1, id === "paris" ? 150 : -140, 0.2) }
  for (let i = -11; i <= 11; i++) for (let j = -9; j <= 9; j++) { const pas = id === "paris" ? 27 : 31, x = i * pas + (R() - 0.5) * 9, zz = j * pas + (R() - 0.5) * 9, d = Math.hypot(x, zz); if (Math.abs(x) < 58 && Math.abs(zz) < 50) continue; if (d > 330 || R() < 0.14) continue; if (mer && x * mer > 118) continue; const h = haut[0] + Math.pow(R(), 1.7) * (haut[1] - haut[0]); ville(x, zz, 13 + R() * 9, 13 + R() * 9, h, Math.floor(R() * 5)) }
  if (id === "paris") { const X = 128, Z = -70, e = (h) => 26 * Math.pow(1 - h / 175, 1.9) + 1.2; for (let i = 0; i < 26; i++) { const a = (i / 26) * 175, c = ((i + 1) / 26) * 175; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = new T.Vector3(X + sx * e(a), base + a, Z + sz * e(a)), q = new T.Vector3(X + sx * e(c), base + c, Z + sz * e(c)), v = q.clone().sub(p), k = new T.CylinderGeometry(0.5, 0.8, v.length(), 5); k.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().normalize())); pose(k, "fer", (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2) } if (i % 2 === 0) { const w = e(a) * 2; for (const sz of [-1, 1]) { boite(w, 0.5, 0.5, "fer", X, base + a, Z + sz * e(a)); boite(0.5, 0.5, w, "fer", X + sz * e(a), base + a, Z) } } } for (const h of [34, 68]) boite(e(h) * 2 + 4, 2, e(h) * 2 + 4, "fer", X, base + h, Z); cyl(0.2, 0.9, 20, "fer", X, base + 184, Z, 8) }
  if (id === "londres") { boite(9, 62, 9, "pierre", -110, base + 31, 58, 0, 4); boite(10.4, 11, 10.4, "pierreC", -110, base + 66, 58); for (const [dx, dz, r] of [[0, 5.3, 0], [5.3, 0, Math.PI / 2], [-5.3, 0, -Math.PI / 2], [0, -5.3, Math.PI]]) { const c = new T.CircleGeometry(3.7, 32); pose(c, "neon", -110 + dx, base + 66, 58 + dz, r) } pose(new T.ConeGeometry(7.2, 20, 4), "betonF", -110, base + 81, 58, Math.PI / 4) }
  if (id === "tokyo") { const X = 120, Z = 30; for (let i = 0; i < 9; i++) { const w = 15 * Math.pow(1 - i / 9.6, 1.5) + 1; for (const sx of [-1, 1]) for (const sz of [-1, 1]) boite(1, 15.4, 1, i % 2 ? "blanc" : "rougeB", X + sx * w, base + 7.5 + i * 15, Z + sz * w, 0, 3, sz * -0.1, sx * 0.1); boite(w * 2, 0.8, w * 2, i % 2 ? "blanc" : "rougeB", X, base + i * 15, Z) } boite(14, 6, 14, "blanc", X, base + 74, Z); cyl(0.3, 1.2, 34, "rougeB", X, base + 150, Z, 8); const f = new T.ConeGeometry(150, 95, 40, 1, true); pose(f, "betonF", -520, base + 46, -300); pose(new T.ConeGeometry(48, 31, 40, 1, true), "blanc", -520, base + 79, -300) }
  if (id === "hongkong") for (let i = 0; i < 9; i++) pose(new T.ConeGeometry(110 + R() * 60, 130 + R() * 90, 9), "colline", -330 - R() * 90, base + 45, -330 + i * 85); if (id === "dubai") { let yy = base; for (let i = 0; i < 9; i++) { const w = 23 - i * 2.3, h = 46 - i * 1.5; cyl(w * 0.5, w * 0.56, h, "f_verre", 104, yy + h / 2, -96, 3 + (i % 2) * 3); yy += h } cyl(0.2, 1.3, 60, "acier", 104, yy + 30, -96, 8); pose(new T.SphereGeometry(1, 8, 6), "balise", 104, yy + 60, -96) }

  for (const [m, gs] of lots) { const geo = T.mergeGeometries(gs, false); gs.forEach((k) => k.dispose()); const o = new T.Mesh(geo, M[m]); if (!["verre", "tube", "filet", "neon"].includes(m) && !/^(f_|p\d|asphalte|eauM|sable|colline)/.test(m)) { o.castShadow = o.receiveShadow = true } o.matrixAutoUpdate = false; racine.add(o); jetables.push(geo) }
  // Lumières
  const L = [[-22, -14], [22, -14], [-20, 8], [20, 8], [0, -3]].map(([x, zz]) => { const l = new T.PointLight(0xffe9cc, 0, 60, 1.25); l.position.set(x, y + 10.4, zz); racine.add(l); return l })

  // ── Foule ──
  const foule = new Foule(racine), assis = [...libres].filter(() => R() < 0.86).map((p) => ({ x: p.x, y, z: p.z, ry: p.ry, prise: R() < 0.66 ? "tape" : "parle", base: 1 })), galerie = []
  for (const sx of [-1, 1]) for (let i = 0; i < 16; i++) galerie.push({ x: sx * (37.1 + R() * 0.7), y: g + 0.2, z: -26 + R() * 42, ry: -sx * Math.PI / 2 + (R() - 0.5) * 0.7, prise: ["attend", "tel", "attend2", "discute"][Math.floor(R() * 4)] })
  const debout = []; for (let i = 0; i < 26; i++) { const x = [-12, 12][i % 2] + (R() - 0.5) * 1.6; debout.push({ x, y, z: -23 + R() * 36, ry: R() * 6.28, prise: ["tel", "attend", "discute", "attend2"][i % 4] }) }
  foule.pose([...assis, ...galerie, ...debout], FOULE, 31 + id.length)
  foule.marche([...Array.from({ length: 10 }, (_, i) => ({ a: [i % 2 ? -34 : 34, 13.8 + R() * 0.9], b: [i % 2 ? 34 : -34, 13.8 + R() * 0.9], y })), ...Array.from({ length: 12 }, (_, i) => ({ a: [(i % 4 < 2 ? -12 : 12) + 0.8 * (i % 2 ? 1 : -1), i % 2 ? -24 : 13], b: [(i % 4 < 2 ? -12 : 12) + 0.8 * (i % 2 ? 1 : -1), i % 2 ? 13 : -24], y }))], FOULE.slice(0, 6), 9)
  let calme = true, tAg = 0
  return {
    id, C, racine, foule, zones: { 1: z }, M, E, G: {}, hauteur: H,
    lieux: { postes: POSTES, ascenseur, pause, spots: [[-3, 13.2], [3, 13.2], [-12, 6], [12, 6], [-12, -8], [12, -8], [7.5, 13.4], [-20, 14.6], [20, 14.6]], bureau: [0, 14.2] },
    /** Présence (0 à 1) et agitation de la foule. */
    regle(presence, nuit, agitation, fete, dt) {
      foule.g.visible = presence > 0.02; L.forEach((l) => (l.intensity = 8 + 52 * Math.max(0.12, presence))); M.tube.emissiveIntensity = 0.25 + 1.4 * presence; for (const im of foule.lots) { im.userData.max ??= im.count; im.count = Math.max(1, Math.round(im.userData.max * Math.min(1, presence))) }
      tAg += dt; if (tAg > 0.35) { tAg = 0; const part = Math.min(0.5, agitation * 0.55); for (let i = 0; i < 9; i++) { const p = assis[Math.floor(Math.random() * assis.length)], veut = fete ? "fete" : ["crie", "crie2", "tel"][i % 3]; if (Math.random() < part) { if (p.prise === "tape" || p.prise === "parle") { p.avant = p.prise; decale(p, 0.68); foule.joue(p, veut) } } else if (p.avant) { decale(p, 0); foule.joue(p, p.avant); p.avant = null } } }
      void nuit; calme = agitation < 0.2; void calme
    },
    animer(dt) { anneau.rotation.y -= dt * 0.09; foule.pas(dt) },
    jette() { foule.jette(); jetables.forEach((k) => k.dispose()); const fixes = new Set(Object.values(M)), ecrans = new Set(Object.values(monde.E).map((e) => e?.t ?? e)); racine.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight) o.shadow?.dispose?.(); if (o.material && !fixes.has(o.material)) { if (o.material.map && !ecrans.has(o.material.map)) o.material.map.dispose(); o.material.dispose() } }); racine.removeFromParent() },
  }
  function decale(p, d) { const m = new T.Matrix4().compose(new T.Vector3(p.x - Math.sin(p.ry) * d, p.y, p.z - Math.cos(p.ry) * d), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), p.ry), new T.Vector3().setScalar(p.t)); p.im.setMatrixAt(p.k, m); p.im.instanceMatrix.needsUpdate = true }
}
