/** Trade Toolbox Capital : le fonds et son quartier, vivants, pilotés par les données réelles. */
import * as T from "three"
import { construire, etageY, FH, SOL, Z1 } from "./monde.js"
import { loadPeople } from "./gens.js"
import { Vie } from "./vie.js"
import { D, demarrer, climat, SCENARIOS } from "./donnees.js"
import { dessine } from "./ecrans.js"
import * as Son from "./son.js"

const $ = (id) => document.getElementById(id), V = T.Vector3, y = etageY
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e }

// ─── Lieux ──────────────────────────────────────────────────────────────────
const LIEUX = [
  { id: "floor", nom: "Salle des marchés", ou: "Siège · 1er étage", z: 1, t: "Douze desks, un mur d'écrans et la cloche. C'est ici que ça crie quand le marché bouge.", go: ["/terminal", "Ouvrir le terminal"], f: [-1.6, y(1) + 0.75, -0.4], cam: [4.6, y(1) + 3.25, 9.6] },
  { id: "boss", nom: "Ton bureau", ou: "Siège · 3e étage", z: 3, t: "Ton bureau, le salon des explications et le desk des risques de Claire. L'humeur du directeur suit ton journal.", go: ["/terminal?go=BOT", "Ouvrir le robot et la fiche investisseur"], f: [1.7, y(3) + 0.95, -5.4], cam: [5.4, y(3) + 2.2, 0.6] },
  { id: "lab", nom: "Labo quant", ou: "Siège · 2e étage", z: 2, t: "Wei, Sofia et Noah testent les règles sur des années jamais vues. Le robot est sous leur surveillance.", go: ["/terminal?go=LAB", "Ouvrir le labo de backtest"], f: [-6.8, y(2) + 0.75, -0.6], cam: [-0.4, y(2) + 2.9, 6.6] },
  { id: "reunion", nom: "Salle de réunion", ou: "Siège · 2e étage", z: 2, t: "Point du matin à 8 h 40, heure de New York : macro, géopolitique, risques.", f: [10.5, y(2) + 0.75, -4.6], cam: [13.8, y(2) + 2.7, 0.7] },
  { id: "lobby", nom: "Accueil", ou: "Siège · rez-de-chaussée", z: 0, t: "Rosa le jour, Bill la nuit. Le grand écran montre quelles sources de données répondent.", go: ["/terminal?go=ALRT", "Ouvrir les alertes"], f: [-3, y(0) + 1.2, -4], cam: [-1.4, y(0) + 2.6, 11.4] },
  { id: "cafe", nom: "Cafétéria", ou: "Siège · rez-de-chaussée", z: 0, t: "Le Comptoir. Les vraies informations circulent ici, entre midi et deux.", f: [12.4, y(0) + 0.9, -1], cam: [10.2, y(0) + 2.9, 11.8] },
  { id: "toit", nom: "Toit-terrasse", ou: "Siège · toit", z: 4, t: "Pour respirer, téléphoner, ou se cacher après une engueulade.", f: [-2, y(4) + 1, 0.5], cam: [7, y(4) + 5, 17] },
  { id: "gus", nom: "Chez Gus", ou: "Bar, en face", z: "rue", t: "On y fête les bonnes journées et on y noie les autres, à partir de 17 h 30.", f: [-40, 1.05, 29.6], cam: [-31.9, 2.65, 35.4] },
  { id: "journal", nom: "Journal", ou: "Les archives", t: "Chaque trade rangé, annoté, analysé : statistiques, backtests, psychologie, revue.", go: ["/journal", "Ouvrir le journal"], f: [41, 5, 2], cam: [27, 8.6, 27] },
  { id: "data", nom: "Centre de données", ou: "Vercel et la base", t: "Les sources du terminal arrivent ici, puis les camions DATA les livrent au siège.", go: ["/terminal?go=STAT", "Ouvrir l'état des sources"], f: [-41, 4, 2], cam: [-28, 8, 25] },
  { id: "factory", nom: "Atelier GitHub", ou: "Automatisation", t: "Les tâches planifiées : alertes et robot toutes les 15 minutes, relevés de marché, backtests à la demande.", go: ["https://github.com/rezagth/trade-toolbox/actions", "Voir les tâches sur GitHub"], f: [-41, 5, -36], cam: [-24, 13, -13] },
  { id: "bank", nom: "Banque du courtier", ou: "Compte de démonstration", t: "Les ordres du robot arrivent ici. Compte démo uniquement.", go: ["/terminal?go=BOT", "Ouvrir le robot"], f: [39, 6, 30], cam: [23, 8, 13.5] },
  { id: "news", nom: "Tour des nouvelles", ou: "Géopolitique", t: "Le bandeau fait défiler les vrais titres de l'actualité suivie par le terminal.", go: ["/terminal?ws=G%C3%A9opolitique", "Ouvrir l'espace Géopolitique"], f: [0, 29, -42], cam: [17, 33, -8] },
  { id: "vol", nom: "Observatoire", ou: "Volatilité et options", t: "La coupole scrute la peur du marché : VIX, options, zones de bascule.", go: ["/terminal?ws=Volatilit%C3%A9", "Ouvrir l'espace Volatilité"], f: [41, 6, -39], cam: [25, 14, -14] },
]
const L = Object.fromEntries(LIEUX.map((l) => [l.id, l])), MAISON = { cam: [31, 17, 47], f: [-0.5, 7.6, 0] }

// ─── Temps ──────────────────────────────────────────────────────────────────
const temps = { direct: true, h: 12, vitesse: 1 }
const NY = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value])); const cle = `${p.year}-${p.month}-${p.day}`; return { cle, dow: new Date(cle + "T12:00:00Z").getUTCDay(), h: +p.hour + +p.minute / 60 + +p.second / 3600 } }
const hm = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` }

async function lancer() {
  const canvas = $("c"), app = $("app"), calme = matchMedia("(prefers-reduced-motion: reduce)").matches
  const rendu = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); let dpr = Math.min(devicePixelRatio, 1.75); rendu.setPixelRatio(dpr)
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.PCFSoftShadowMap; rendu.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, 0.25, 2600); cam.position.set(74, 48, 104)
  const ctl = new T.OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = 0.07; ctl.maxPolarAngle = Math.PI * 0.497; ctl.minDistance = 1.6; ctl.maxDistance = 170; ctl.target.set(...MAISON.f)
  const etape = (t, p) => { $("charge").textContent = t; $("barre").style.transform = `scaleX(${p})` }
  etape("Construction du quartier…", 0.08); await new Promise((r) => setTimeout(r, 30))
  const monde = construire(scene, rendu); etape("L'équipe arrive…", 0.35)
  await loadPeople("/ville/", (p) => etape("L'équipe arrive…", 0.35 + p * 0.6))

  // ── Bulles et fil ──
  const bulles = new Map(), ui = {
    bulle(p, txt, ton, t) {
      if (!p.passant && (p.scene || p.d < 60)) dire(p, txt, ton)
      let b = bulles.get(p); if (!b) { b = { e: el("div", "bulle") }; b.n = el("b"); b.x = el("span"); b.e.append(b.n, b.x); $("bulles").append(b.e); bulles.set(p, b); b.e.addEventListener("click", () => choisir(p)) } b.n.textContent = p.passant ? "" : p.nom; b.x.textContent = txt; b.e.className = "bulle " + ton; b.t = t + 0.5
      if (p.d < 26) Son.voix(txt, p, ton === "colere")
    },
    efface() { for (const [, b] of bulles) b.e.remove(); bulles.clear() }, fil() { majFil = true }, cloche: Son.cloche,
  }
  const vie = new Vie(scene, monde, ui); window.ville = { vie, monde, cam, ctl, temps, D, rendu }
  const paroles = []; let majFil = true
  function dire(p, txt, ton) { paroles.unshift({ n: ++vie.seq, h: vie.h, p, txt, ton }); paroles.length = Math.min(paroles.length, 40); majFil = true }
  function peindreFil() {
    majFil = false; const M = [...paroles.map((x) => ({ ...x, k: 1 })), ...vie.fil.map((x) => ({ ...x, k: 0 }))].sort((a, b) => b.n - a.n).slice(0, 26), box = $("fil-l"); box.replaceChildren(...M.map((x) => { const d = el("div", "li " + (x.k ? "par " : "ev ") + (x.ton ?? "")); d.append(el("time", "", hm(x.h))); const q = x.k ? x.p : x.qui; const c = el("div"); if (x.k) { const b = el("button", "qui", q.nom); b.type = "button"; b.addEventListener("click", () => choisir(q)); c.append(b, document.createTextNode(" " + x.txt)) } else if (q) { const b = el("button", "evb", x.txt); b.type = "button"; b.addEventListener("click", () => choisir(q)); c.append(b) } else c.textContent = x.txt; d.append(c); return d }))
    if (!M.length) box.append(el("p", "vide", "Personne ne parle pour l'instant."))
  }

  // ── Situation ──
  let scenario = "reel"; const sel = $("scenario"); for (const k in SCENARIOS) sel.append(new Option(SCENARIOS[k], k)); sel.addEventListener("change", () => { scenario = sel.value; vie.fache = null; situation(true) })
  function situation(tout) {
    const c = (vie.c = climat(scenario)), p = $("climat"); const ouv = p.classList.contains("ouvert"); p.className = "climat " + (ouv ? "ouvert " : "") + (c.titre === "Crise" || c.titre === "Robot en difficulté" ? "mal" : c.titre === "Euphorie" || c.titre === "Bonne journée" ? "bien" : c.titre === "Calme" ? "" : "tendu"); $("cl-t").textContent = c.titre; const R = $("cl-r"); R.replaceChildren(...(c.raisons.length ? c.raisons : [D.maj ? "Rien de particulier aujourd'hui" : "Lecture de tes données…"]).slice(0, 5).map((s) => el("li", "", s))); const ko = Object.entries(D.etat).filter(([, v]) => v !== "ok"); $("cl-e").textContent = scenario === "reel" && ko.length ? `Sources sans réponse : ${ko.map(([k]) => ({ journal: "journal", robot: "robot", cours: "cours", agenda: "calendrier", gpr: "géopolitique", news: "actualités" })[k]).join(", ")}` : ""
    if (tout) { for (const q of vie.gens) if (!q.passant) { const n = q.car.nerf; q.val = Math.max(-1, Math.min(1, (q.vie?.v ?? 0) * 0.6 + c.resultat * (0.45 + n * 0.4))); q.str = Math.min(1, c.stress * (0.55 + n * 0.8)) } vie.tDir = 0.5; vie.note(scenario === "reel" ? "Retour à tes vraies données" : `Scénario simulé : ${SCENARIOS[scenario].toLowerCase()}`) } dessine(monde.E, c, hm(vie.h))
  }

  // ── Heure ──
  const jourEtHeure = () => { const n = NY(); return { ...n, h: temps.direct ? n.h : temps.h } }
  function caler() { const n = jourEtHeure(); vie.h = n.h; vie.hAvant = n.h; let dow = n.dow, cle = n.cle; if (!temps.direct && !vie.ouvrable) { dow = Math.min(5, Math.max(1, dow)); if (["2026-12-25", "2027-01-01"].includes(cle)) cle = "simule" } vie.nouveauJour(cle, dow); vie.placer(); lumiere(true) }
  function lumiere(f) { const occ = [0, 1, 2, 3].map((e) => { const n = vie.gens.filter((p) => !p.cache && p.zone === e).length; return n ? Math.min(1, 0.45 + n * 0.12) : e === 0 ? 0.35 : 0.05 }); monde.heure(vie.h, occ, f); monde.interieur(occ) }
  const gl = $("heure"); gl.addEventListener("input", () => { if (temps.direct) { temps.h = vie.h; temps.direct = false } const h = +gl.value; $("h-v").textContent = hm(h); $("direct").classList.remove("on"); clearTimeout(gl._t); gl._t = setTimeout(() => { gl._t = 0; temps.h = h; caler() }, 180) })
  $("direct").addEventListener("click", () => { temps.direct = true; temps.vitesse = 1; $("vite").textContent = "×1"; $("direct").classList.add("on"); caler() })
  $("vite").addEventListener("click", () => { temps.vitesse = { 1: 10, 10: 60, 60: 1 }[temps.vitesse]; if (temps.vitesse > 1 && temps.direct) { temps.h = vie.h; temps.direct = false; $("direct").classList.remove("on") } $("vite").textContent = "×" + temps.vitesse })

  // ── Sélection : lieux et personnes ──
  let lieu = null, qui = null, vole = null; const chips = $("chips"); chips.append(...[{ id: "", nom: "La ville" }, ...LIEUX].map((l) => { const b = el("button", "", l.nom); b.type = "button"; b.dataset.id = l.id; b.addEventListener("click", () => aller(l.id)); return b }))
  const noms = LIEUX.map((l) => { const b = el("button", "nom", l.nom); b.type = "button"; b.addEventListener("click", () => aller(l.id)); $("noms").append(b); const p = new V(...l.f); if (typeof l.z === "number") p.set({ floor: -17.4, boss: 17.4, lab: -17.4, reunion: 17.4, lobby: -17.4, cafe: 17.4, toit: -4 }[l.id], y(l.z) + (l.z === 4 ? 3.4 : 1.9), Z1); else p.y = { journal: 15, data: 11.5, factory: 11, bank: 15.5, news: 40, vol: 14.5, gus: 7 }[l.id]; return { b, p, l } })
  function vers(c, f) { vole = { c: new V(...c), f: new V(...f) } }
  function aller(id) { const l = L[id]; lieu = l ?? null; qui = null; chips.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.id === (l ? id : ""))); vers(l?.cam ?? MAISON.cam, l?.f ?? MAISON.f); if (l && typeof l.z === "number") facade(false); fiche() }
  function choisir(p) { if (p.cache && !p.ascenseur) { qui = p; lieu = null; fiche(); return } qui = p; lieu = null; chips.querySelectorAll("button").forEach((b) => b.classList.remove("on")); facade(false); const h = p.b.headPos(new V()), d = cam.position.clone().sub(ctl.target).setY(0).normalize(); if (typeof p.zone === "number" && p.zone < 4) { d.set(d.x * 0.5, 0, Math.max(0.6, d.z)).normalize() } vole = { suivre: p, off: d.multiplyScalar(4.1).setY(1) }; void h; fiche() }
  const F = $("fiche")
  function fiche() {
    F.classList.toggle("vu", !!(lieu || qui)); const B = $("f-c"); if (!lieu && !qui) return; if (lieu) { $("f-k").textContent = lieu.ou; $("f-t").textContent = lieu.nom; const G = typeof lieu.z === "number" ? vie.gens.filter((p) => !p.cache && !p.passant && p.zone === lieu.z) : lieu.id === "gus" ? vie.gens.filter((p) => !p.cache && !p.passant && p.act === "bar" && p.zone === "rue") : null; const X = [el("p", "", lieu.t)]; if (G) { X.push(el("p", "sous", G.length ? `${G.length} personne${G.length > 1 ? "s" : ""} ici` : "Personne en ce moment")); const w = el("div", "gens"); w.append(...G.slice(0, 16).map((p) => { const b = el("button", "", p.nom); b.type = "button"; b.addEventListener("click", () => choisir(p)); return b })); X.push(w) } B.replaceChildren(...X); const a = $("f-go"); a.hidden = !lieu.go; if (lieu.go) { a.href = lieu.go[0]; a.textContent = lieu.go[1] } return }
    const p = qui; $("f-k").textContent = p.role; $("f-t").textContent = p.nom; $("f-go").hidden = true; const X = []; if (!p.passant) { const e = el("p", "etat"); e.append(el("b", p.val < -0.3 || p.scene?.sc.dispute ? "mal" : p.val > 0.25 ? "bien" : "", vie.etat(p)), document.createTextNode(" · " + vie.activite(p))); X.push(e); if (!p.cache) X.push(el("p", "pense", p.dit ? `« ${p.dit} »` : vie.pensee(p))); const J = (n, v, c) => { const d = el("div", "jauge"); d.append(el("span", "", n)); const r = el("i"), f = el("i", c); f.style.transform = `scaleX(${Math.max(0.03, v)})`; r.append(f); d.append(r); return d }; X.push(J("Moral", (p.val + 1) / 2, p.val < -0.2 ? "mal" : "bien"), J("Stress", p.str, p.str > 0.55 ? "mal" : "neutre")); X.push(el("p", "", p.bio)); if (p.vie && p.vie.v) X.push(el("p", "sous", "Aujourd'hui : " + p.vie.x)); const R = vie.proches(p); if (R.length) { const w = el("div", "gens"); w.append(...R.map(([n, v]) => { const b = el("button", v < -0.2 ? "mal" : v > 0.3 ? "bien" : "", `${n} · ${v < -0.5 ? "en guerre" : v < -0.2 ? "tension" : v > 0.65 ? "très proche" : v > 0.3 ? "s'entendent bien" : "collègues"}`); b.type = "button"; b.addEventListener("click", () => vie.par[n] && choisir(vie.par[n])); return b })); X.push(el("p", "sous", "Relations"), w) } const s = p.plan.find(([t]) => t > vie.h); if (s) X.push(el("p", "sous", `Ensuite, à ${hm(s[0])} : ${{ poste: "retour au poste", pause: "pause café", dejeuner: "déjeuner", dehors: "déjeuner au parc", toit: "le toit", reunion: "réunion", bar: "chez Gus", maison: "rentre à la maison", ronde: "sa ronde", menage: "les bureaux" }[s[1]]}`)) } else X.push(el("p", "", "Passe dans la rue. Ne sait pas ce qui se joue là-haut.")); B.replaceChildren(...X)
  }
  $("f-x").addEventListener("click", () => { qui = null; lieu = null; vole = null; fiche() }); $("f-go").addEventListener("click", (e) => { try { if (window.self !== window.top && window.parent.location.origin === location.origin) { const u = new URL(e.currentTarget.href); if (u.origin !== location.origin) return; e.preventDefault(); window.parent.postMessage({ type: "tradeos:open", app: u.pathname.startsWith("/journal") ? "journal" : "terminal", qs: u.search }, location.origin) } } catch { /* page seule */ } })
  function facade(v) { monde.facade.visible = v; $("fac").setAttribute("aria-pressed", v) } facade(false); $("fac").addEventListener("click", () => facade(!monde.facade.visible)); $("son").addEventListener("click", () => { $("son").textContent = Son.MODES[Son.change()] }); $("plein").addEventListener("click", () => { try { document.fullscreenElement ? document.exitFullscreen() : app.requestFullscreen().catch(() => {}) } catch { /* refusé */ } }); $("fil-b").addEventListener("click", () => { const o = $("fil").classList.toggle("ferme"); $("fil-b").setAttribute("aria-expanded", !o) }); $("cl-b").addEventListener("click", () => { const o = $("climat").classList.toggle("ouvert"); $("cl-b").setAttribute("aria-expanded", o) })
  $("scene").addEventListener("click", () => { const s = vie.scenes.filter((x) => x.i >= 0).sort((a, b) => !!b.sc.dispute - !!a.sc.dispute)[0] ?? vie.scenes[0]; if (s) choisir(s.a); else aller("floor") })
  addEventListener("keydown", (e) => { if (e.key === "Escape") aller("") }); ctl.addEventListener("start", () => { if (vole && !vole.suivre) vole = null; if (vole?.suivre) vole.libre = true; $("intro").classList.add("fini") })
  // Clic dans la scène : on prend la personne la plus proche du rayon
  const ray = new T.Raycaster(), sr = new V(); let bas = null; canvas.addEventListener("pointerdown", (e) => (bas = [e.clientX, e.clientY])); const vise = (e) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); let m = null, dm = 1e9; for (const p of vie.gens) { if (p.cache) continue; sr.copy(p.b.g.position); sr.y += p.assis ? 0.85 : 1; const d = ray.ray.distanceToPoint(sr), k = sr.distanceTo(cam.position); if (d < 0.5 + k * 0.004 && k < dm) { dm = k; m = p } } return m }
  canvas.addEventListener("pointerup", (e) => { if (bas && Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) < 6) { const p = vise(e); if (p) choisir(p) } }); canvas.addEventListener("pointermove", (e) => { if (!e.buttons && e.pointerType === "mouse") canvas.style.cursor = vise(e) ? "pointer" : "grab" })

  // ── Rendu ──
  const comp = new T.EffectComposer(rendu, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })); comp.addPass(new T.RenderPass(scene, cam)); const bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), 0.22, 0.5, 0.95); comp.addPass(bloom); comp.addPass(new T.OutputPass()); let post = true
  const taille = () => { const w = app.clientWidth || 1, h = app.clientHeight || 1; rendu.setPixelRatio(dpr); rendu.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); bloom.resolution.set(w / 2, h / 2); cam.aspect = w / h; cam.fov = w < h ? 54 : 38; cam.updateProjectionMatrix() }; new ResizeObserver(taille).observe(app); taille()

  etape("Lecture de tes données…", 0.97); caler(); situation(); setInterval(() => situation(), 5000); demarrer(() => situation())
  const hor = new T.Clock(), tmp = new V(); let intro = calme ? 1 : 0, tUi = 0, tLum = 0, tSon = 0, img = 0, tImg = 0, tt = 0; $("intro").classList.add("pret"); setTimeout(() => $("intro").classList.add("fini"), 5200)
  const de = cam.position.clone(), DE = new V(...MAISON.cam)
  function pas(dt) {
    tt += dt; const vit = temps.vitesse
    if (temps.direct) { const n = NY(); if (n.cle !== vie.jour || Math.abs(n.h - vie.h) > 0.1) caler(); vie.h = n.h } else { temps.h += (dt * vit) / 3600; if (temps.h >= 24) { temps.h -= 24; caler() } vie.h = temps.h }
    vie.focus = qui && !qui.cache ? qui.zone : lieu?.z ?? null; vie.pas(Math.min(dt * Math.min(vit, 4), 0.12), cam); const pietons = []; for (const p of vie.gens) if (!p.cache && p.zone === "rue" && vie.surRoute(p.x, p.z)) pietons.push([p.x, p.z]); monde.circulation(dt, pietons, 0.25 + vie.densiteRue() * 0.75); monde.animer(dt, tt)
    if (intro < 1) { intro = Math.min(1, intro + dt / 5); const e = 1 - (1 - intro) ** 3; if (!vole) cam.position.lerpVectors(de, DE, e); else intro = 1 }
    if (vole?.suivre) { const p = vole.suivre; if (!p.cache || p.ascenseur) { p.b.headPos(tmp); const sc = p.scene?.i >= 0 ? p.scene : null; if (sc) { const o = sc.a === p ? sc.b : sc.a; tmp.add(o.b.headPos(new V())).multiplyScalar(0.5); if (vole.sc !== sc && !vole.libre) { vole.sc = sc; const u = new V(Math.cos(sc.ry), 0, -Math.sin(sc.ry)); if (Math.abs(u.x) > 0.8 || u.z < 0) u.multiplyScalar(-1); const e = sc.a.b.g.position, f = sc.b.b.g.position; if (sc.sur || sc.assis || sc.surplace) { u.set(-(f.z - e.z), 0, f.x - e.x).normalize(); if (u.z < 0) u.multiplyScalar(-1) } vole.off = u.multiplyScalar(3.7).setY(0.55) } } else if (vole.sc) vole.sc = null; if (p.ascenseur) tmp.set(p.x, y(p.zone) + 1.5, p.z); tmp.y -= 0.18; const k = 1 - Math.exp(-dt * 4), av = ctl.target.clone(); ctl.target.lerp(tmp, k); if (vole.libre) cam.position.add(ctl.target).sub(av); else cam.position.lerp(tmp.clone().add(vole.off), k * 0.7) } } else if (vole) { const k = calme ? 1 : 1 - Math.exp(-dt * 3); cam.position.lerp(vole.c, k); ctl.target.lerp(vole.f, k); if (cam.position.distanceTo(vole.c) < 0.05) vole = null }
    ctl.update(); if ((tLum += dt) > 2) { tLum = 0; lumiere() } if ((tSon += dt) > 0.4) { tSon = 0; const d = cam.position.z < 24 && Math.abs(cam.position.x) < 24 && cam.position.y < 22 ? 1 : 0.15, z = vie.focus ?? 1; Son.ambiance(d, Math.min(1, vie.c.stress + vie.c.choc * 0.5 + Math.abs(vie.c.resultat) * 0.3), vie.gens.filter((p) => !p.cache && p.zone === z).length); if (d === 1) Son.clavier() }
  }
  function interfaces(dt) {
    const w = app.clientWidth, h = app.clientHeight, P = (v) => { tmp.copy(v).project(cam); return tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05 ? [(tmp.x * 0.5 + 0.5) * w, (-tmp.y * 0.5 + 0.5) * h] : null }, D0 = cam.position.distanceTo(ctl.target), loin = D0 > 24 && !qui && !lieu
    for (const n of noms) { const s = loin ? P(n.p) : null; n.b.style.display = s ? "" : "none"; if (s) n.b.style.transform = `translate(-50%,-50%) translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px)` }
    const B = []; for (const [p, b] of bulles) { b.t -= dt; const d = p.d ?? 99, vu = b.t > 0 && !p.cache && d < 95 && (typeof lieu?.z !== "number" || p.zone === lieu.z) && (!qui || typeof qui.zone !== "number" || p.zone === qui.zone) && (!qui || p === qui || p.scene === qui.scene && qui.scene || d < 9); const s = vu ? P(p.b.headPos(new V()).add(new V(0, 0.32, 0))) : null; if (!s) { b.e.style.display = "none"; if (b.t < -6) { b.e.remove(); bulles.delete(p) } continue } B.push([s, b, d]) } B.sort((a, b) => a[2] - b[2]); const pr = []; for (const [i, [s, b, d]] of B.entries()) { if (i > 5) { b.e.style.display = "none"; continue } b.e.style.display = ""; const W = b.e.offsetWidth, H = b.e.offsetHeight, k = d > 45 ? 0.82 : 1; let x = Math.max(W / 2 + 8, Math.min(w - W / 2 - 8, s[0])), Y = Math.max(H + 74, s[1]); for (const q of pr) if (Math.abs(q[0] - x) < (q[2] + W) / 2 && Math.abs(q[1] - Y) < (q[3] + H) / 2 + 4) Y = q[1] - (q[3] + H) / 2 - 7; pr.push([x, Y, W, H]); b.e.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${Y.toFixed(1)}px) scale(${k})` }
    if ((tUi += dt) > 0.5) { tUi = 0; $("h-ny").textContent = hm(vie.h); const o = vie.ouvre && vie.h >= 9.5 && vie.h < 16; $("h-s").textContent = o ? "Bourse ouverte" : vie.ouvre && vie.h >= 7 && vie.h < 9.5 ? "Avant l'ouverture" : vie.ouvre && vie.h >= 16 && vie.h < 19 ? "Après la clôture" : vie.ouvre && vie.h >= 2.7 && vie.h < 7 ? "Desk de Londres" : "Fonds fermé"; $("h-s").className = o ? "on" : ""; const n = vie.gens.filter((p) => !p.passant && !p.cache && p.zone !== "rue").length; $("h-n").textContent = `${n} au bureau`; if (!gl._t && !gl.matches(":active")) { gl.value = vie.h; $("h-v").textContent = hm(vie.h) } if (majFil) peindreFil(); if (qui || lieu) if (!F.matches(":hover") || qui) fiche(); $("scene").hidden = !vie.scenes.some((s) => s.i >= 0) }
  }
  function image() {
    const dt = Math.min(hor.getDelta(), 0.1); pas(dt); interfaces(dt); if (post) comp.render(dt); else rendu.render(scene, cam)
    // Qualité adaptée à la machine
    img++; tImg += dt; if (tImg > 4) { const ips = img / tImg; img = tImg = 0; if (ips < 28 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.8); taille() } else if (ips < 22 && post) post = false; else if (ips > 57 && dpr < Math.min(devicePixelRatio, 1.75) && post) { dpr = Math.min(devicePixelRatio, 1.75, dpr * 1.12); taille() } }
  }
  window.ville.pas = (dt, n = 1) => { for (let i = 0; i < n; i++) pas(dt); interfaces(0.6); if (majFil) peindreFil() }; window.ville.dessin = () => comp.render(0.016); window.ville.aller = aller; window.ville.choisir = choisir; window.ville.caler = caler; window.ville.situation = situation
  if (!window.__banc) rendu.setAnimationLoop(image); document.title = window.__banc ? "ok" : "Trade Toolbox Capital"
}
lancer().catch((e) => { console.error(e); $("charge").textContent = "La ville n'a pas pu se charger : " + (e.message ?? e) + ". Recharge la page."; $("barre").parentElement.hidden = true })
