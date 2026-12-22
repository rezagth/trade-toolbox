/**
 * La partie : un groupe de gestion mondial fictif, simulé jour après jour.
 * Argent, clients, rivaux et résultats sont inventés. Rien ici ne lit ni ne modifie les comptes réels ou le robot.
 * Montants en millions de dollars fictifs.
 */
import { EVENEMENTS } from "./evenements.js"
import { EQUIPE } from "./dialogues.js"

export const CLE = "ville-partie-v1"
export const DESKS = { macro: ["Macro", 0.9], forex: ["Forex", 0.8], indices: ["Indices", 1.1], taux: ["Taux", 0.6], matieres: ["Or et énergie", 1.25], actions: ["Actions", 1], options: ["Volatilité", 0.75], quant: ["Quant", 0.7] }
const CHEF = { macro: "Nadia", forex: "Inès", indices: "Marcus", taux: "Julie", matieres: "Karim", actions: "David", options: "Mei", quant: "Wei" }
export const BUREAUX = { newyork: { cout: 0, loyer: 0.42, bonus: 0.8 }, londres: { cout: 0, loyer: 0.24, bonus: 0.5 }, hongkong: { cout: 0, loyer: 0.26, bonus: 0.5 }, paris: { cout: 210, loyer: 0.16, bonus: 0.4 }, dubai: { cout: 280, loyer: 0.2, bonus: 0.7 }, tokyo: { cout: 320, loyer: 0.24, bonus: 0.6 } }
export const RIVAUX = [
  { id: "blackmere", nom: "Blackmere Holt", ville: "Chicago", lat: 41.9, lon: -87.6, enc: 71000, agr: 0.75, patron: "Regina Holt", mot: "Rachète ce qu'il ne peut pas battre." },
  { id: "kessler", nom: "Kessler-Vane", ville: "Zurich", lat: 47.4, lon: 8.5, enc: 58000, agr: 0.35, patron: "Matthis Kessler", mot: "Lent, riche, patient." },
  { id: "shinkai", nom: "Shinkai Quant", ville: "Osaka", lat: 34.7, lon: 135.5, enc: 43500, agr: 0.45, patron: "Reiko Asano", mot: "Des machines, aucun bavardage." },
  { id: "orso", nom: "Orso Capitale", ville: "Milan", lat: 45.5, lon: 9.2, enc: 31000, agr: 0.85, patron: "Dario Orso", mot: "Débauche tes gens au restaurant." },
  { id: "nadir", nom: "Nadir Global", ville: "Abou Dabi", lat: 24.5, lon: 54.4, enc: 39000, agr: 0.5, patron: "Layla Nadir", mot: "De l'argent sans fond, des questions précises." },
]
export const STYLES = { prudent: ["Prudent", -0.65, 0.6], equilibre: ["Équilibré", 0, 1], agressif: ["Agressif", 0.52, 1.55] }
export const MISSIONS = [
  { id: "m1", t: "Prendre ta première décision", ok: (s) => s.st.dec >= 1, g: { rep: 2 } }, { id: "m2", t: "Parler à cinq personnes de ton équipe", ok: (s) => s.st.parle >= 5, g: { rep: 2 } },
  { id: "m3", t: "Ouvrir un quatrième bureau", ok: (s) => Object.values(s.bur).filter((b) => b.o).length >= 4, g: { rep: 6 } }, { id: "m4", t: "Dépasser 60 milliards d'encours", ok: (s) => s.enc >= 60000, g: { tres: 60 } },
  { id: "m5", t: "Devenir deuxième mondial", ok: (s) => s.rang <= 2, g: { rep: 8 } }, { id: "m6", t: "Traverser une crise sans licencier", ok: (s) => s.st.crises >= 1 && s.st.vires === 0, g: { rep: 6 } },
  { id: "m7", t: "Être présent dans les six villes", ok: (s) => Object.values(s.bur).every((b) => b.o), g: { rep: 10, tres: 100 } }, { id: "m8", t: "Vingt jours sans aucune alerte de conformité", ok: (s) => s.st.propre >= 20 && s.jour >= 20, g: { rep: 5 } },
  { id: "m9", t: "Dépasser 100 milliards d'encours", ok: (s) => s.enc >= 100000, g: { tres: 250 } }, { id: "m10", t: "Numéro un mondial", ok: (s) => s.rang === 1, g: { rep: 15 } },
]
const G = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v) }
const b = (v, a, c) => Math.max(a, Math.min(c, v)), pick = (l) => l[Math.floor(Math.random() * l.length)]
export const md = (v) => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1000 ? `${s}${(a / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: a >= 100000 ? 0 : 1 })} Md$` : `${s}${a.toLocaleString("fr-FR", { maximumFractionDigits: a < 10 ? 1 : 0 })} M$` }
export const plus = (v) => (v > 0 ? "+" : "") + md(v)
const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi"]

export class Jeu {
  constructor(brut) { this.s = brut?.v === 1 ? brut : Jeu.neuf(); this.ecoute = new Set(); if (!this.s.jr) this.ouvre() ; this.classe() }
  static neuf() {
    const eq = {}; for (const p of EQUIPE) eq[p.nom] = { sal: { direction: 3.2, salle: 1.4, labo: 1.5, accueil: 0.12, nuit: 0.09 }[p.eq], tal: Math.round(p.nom === "Toi" ? 70 : p.nom === "Tom" ? 46 : 58 + Math.random() * 24), loy: Math.round(55 + Math.random() * 25), vire: false }
    const desks = {}, n = Object.keys(DESKS).length; for (const k in DESKS) desks[k] = { a: Math.round(100 / n), cum: 0 }; const bur = {}; for (const k in BUREAUX) bur[k] = { o: k === "newyork" || k === "londres" || k === "hongkong", eff: { newyork: 1450, londres: 520, hongkong: 380 }[k] ?? 0, niv: k === "newyork" ? 3 : 1, moral: 62 }
    return { v: 1, jour: 1, tres: 640, enc: 48200, rep: 62, conf: 82, risque: 1, style: "equilibre", auto: true, desks, bur, eq, recrues: [], riv: RIVAUX.map((r) => ({ id: r.id, enc: r.enc, rel: 0 })), hist: [48200], nav: 100, hwm: 100, creux: 0, regime: { t: "calme", d: 8 }, file: [], journal: [], miss: {}, st: { dec: 0, parle: 0, crises: 0, vires: 0, propre: 0, voyages: 0 }, coup: null, dette: 0, vus: {}, vu: Date.now(), rang: 3 }
  }
  dit(k, ...a) { for (const f of this.ecoute) f(k, ...a) }
  note(txt, ton = "") { this.s.journal.unshift({ j: this.s.jour, txt, ton }); this.s.journal.length = Math.min(this.s.journal.length, 80) }
  get date() { const s = Math.floor((this.s.jour - 1) / 5) + 1; return `${JOURS[(this.s.jour - 1) % 5]}, semaine ${s}` }
  get effectif() { return Object.values(this.s.bur).reduce((a, x) => a + (x.o ? x.eff : 0), 0) }
  get ouverts() { return Object.keys(this.s.bur).filter((k) => this.s.bur[k].o) }
  chef(k) { const n = CHEF[k], e = this.s.eq[n]; if (e && !e.vire) return [n, e]; const r = this.s.recrues.find((x) => x.desk === k && !x.vire); return r ? [r.nom, r] : ["poste vacant", { tal: 42, loy: 50 }] }
  moral() { const L = Object.values(this.s.bur).filter((x) => x.o); return L.reduce((a, x) => a + x.moral * x.eff, 0) / Math.max(1, L.reduce((a, x) => a + x.eff, 0)) }
  frais() { let f = this.effectif * 0.00085; for (const k of this.ouverts) f += BUREAUX[k].loyer * this.s.bur[k].niv; for (const e of [...Object.values(this.s.eq), ...this.s.recrues]) if (!e.vire) f += e.sal / 252; return f + this.s.dette * 0.0004 }
  revenus() { return (this.s.enc * 0.0145) / 252 }

  /** Effets d'une décision. */
  d(x) {
    const s = this.s; if (x.tres) s.tres += x.tres; if (x.enc) s.enc = Math.max(500, s.enc * (1 + x.enc)); if (x.rep) s.rep = b(s.rep + x.rep, 0, 100); if (x.conf) s.conf = b(s.conf + x.conf, 0, 100); if (x.risque) s.risque = b(s.risque + x.risque, 0.25, 3)
    if (x.moral) { for (const k of this.ouverts) s.bur[k].moral = b(s.bur[k].moral + x.moral, 5, 98); this.dit("moral", null, x.moral / 40) } if (x.loy) for (const n in x.loy) { const e = this.pers(n); if (e) { e.loy = b(e.loy + x.loy[n], 0, 100); this.dit("moral", n, x.loy[n] / 25) } } if (x.tal) for (const n in x.tal) { const e = this.pers(n); if (e) e.tal = b(e.tal + x.tal[n], 20, 99) } if (x.riv) for (const n in x.riv) { const r = s.riv.find((q) => q.id === n); if (r) { r.rel = b(r.rel + (x.riv[n].rel ?? 0), -100, 100); if (x.riv[n].enc) r.enc *= 1 + x.riv[n].enc } }
    if (x.vire) this.vire(x.vire, true); if (x.jr) s.jr.r += x.jr; if (x.regime) s.regime = { t: x.regime, d: x.duree ?? 5 }
  }
  pers(n) { return this.s.eq[n] ?? this.s.recrues.find((r) => r.nom === n) }

  // ─── Une journée ──────────────────────────────────────────────────────────
  /** Matin : le résultat du jour est tiré, puis dévoilé au fil de la séance. */
  ouvre() {
    const s = this.s; if (--s.regime.d <= 0) { const p = { calme: ["haussier", "calme", "volatil"], haussier: ["calme", "haussier", "volatil", "baissier"], volatil: ["baissier", "calme", "volatil"], baissier: ["volatil", "calme", "baissier"] }[s.regime.t]; s.regime = { t: pick(p), d: 4 + Math.floor(Math.random() * 12) }; this.note({ calme: "Les marchés se calment", haussier: "Les marchés montent franchement", volatil: "La volatilité explose sur tous les marchés", baissier: "Les marchés plongent" }[s.regime.t], s.regime.t === "baissier" || s.regime.t === "volatil" ? "mal" : "bien") }
    const R = s.regime.t, m = (this.moral() - 55) / 100, par = {}; let r = 0
    for (const k in DESKS) { const [, vol] = DESKS[k], [, e] = this.chef(k), dir = R === "haussier" ? { actions: 1, indices: 1, matieres: 0.3, taux: -0.2 }[k] ?? 0.15 : R === "baissier" ? { actions: -1, indices: -0.9, options: 1, macro: 0.6, matieres: 0.3, taux: 0.7 }[k] ?? 0 : R === "volatil" ? { options: 0.9, quant: -0.4, forex: 0.4, indices: -0.5 }[k] ?? -0.1 : 0.1, x = ((e.tal - 60) * 0.000017 + dir * 0.0009 + m * 0.0005 + G() * 0.0042 * vol * (R === "volatil" || R === "baissier" ? 1.5 : 0.85)) * s.risque; par[k] = x; r += (x * s.desks[k].a) / 100 }
    s.jr = { r, par, f: 0, fige: 0, bruit: [Math.random() * 6, Math.random() * 6, 0.35 + Math.random() * 0.4] }; if (s.coup && !s.coup.fini) s.coup.t = Math.random()
  }
  /** Part du résultat déjà visible à l'heure h (New York). */
  avancement(h) { const u = b((h - 9.5) / 6.5, 0, 1), [a, c, k] = this.s.jr.bruit; return { u, y: u + k * Math.sin(u * Math.PI) * (Math.sin(u * 9 + a) * 0.7 + Math.sin(u * 23 + c) * 0.3) } }
  pnl(h) { const { u, y } = this.avancement(h), j = this.s.jr; return this.s.enc * (j.fige + (j.r - j.fige) * (u ? y : 0)) }
  /** Couper le risque en séance : le résultat se fige en grande partie. */
  coupe(h) { const { y } = this.avancement(h), j = this.s.jr, a = j.fige + (j.r - j.fige) * y; j.r = a + (j.r - a) * 0.2; j.coupe = true; this.d({ rep: 1 }); this.note("Tu as coupé les positions en séance", "") }

  ferme() {
    const s = this.s, r = s.jr.r, pnl = s.enc * r; for (const k in s.jr.par) s.desks[k].cum += s.jr.par[k]; s.nav *= 1 + r; s.creux = Math.min(0, s.nav / s.hwm - 1); let perf = 0; if (s.jour % 20 === 0 && s.nav > s.hwm) { perf = s.enc * (s.nav / s.hwm - 1) * 0.075; s.hwm = s.nav; this.note(`Commission de performance encaissée : ${plus(perf)}`, "bien") } else if (s.jour % 20 === 0 && s.nav > s.hwm * 0.995) s.hwm = Math.max(s.hwm * 0.998, s.nav)
    const flux = s.enc * ((s.rep - 57) * 0.00003 + r * 0.12 + (s.creux < -0.08 ? s.creux * 0.03 : 0) + G() * 0.0007); s.enc = Math.max(500, s.enc + pnl + flux); s.tres += this.revenus() - this.frais() + perf
    if (s.coup && !s.coup.fini) this.finCoup(); if (r < -0.012) { s.rep = b(s.rep - 1.2, 0, 100); this.d({ moral: -3 }) } else if (r > 0.009) { s.rep = b(s.rep + 0.6, 0, 100); this.d({ moral: 2 }) }
    s.conf = b(s.conf + (s.risque > 1.8 ? -0.6 : (78 - s.conf) * 0.012), 0, 100); s.rep = b(s.rep + (56 - s.rep) * 0.014, 0, 100); s.st.propre = s.conf > 60 ? s.st.propre + 1 : 0; for (const k of this.ouverts) { const x = s.bur[k]; x.moral = b(x.moral + (60 - x.moral) * 0.03 + G() * 0.8, 5, 98) }
    for (const e of [...Object.values(s.eq), ...s.recrues]) if (!e.vire) e.loy = b(e.loy + (this.moral() - 55) * 0.012 + G() * 0.5, 0, 100)
    for (const v of s.riv) { const R = RIVAUX.find((q) => q.id === v.id); v.enc = Math.max(4000, v.enc * (1 + 0.0004 + G() * 0.0045 * (0.6 + R.agr) - (v.enc > 90000 ? 0.0004 : 0))) }
    s.hist.push(Math.round(s.enc)); if (s.hist.length > 180) s.hist.shift(); if (s.regime.t === "baissier" && s.regime.d === 1) s.st.crises++
    for (const e of [...s.file]) if (s.jour >= e.fin) this.choisit(e, this.auto(e), true)
    if (s.tres < 0) { s.tres += 180; s.dette += 180; s.rep = b(s.rep - 5, 0, 100); this.note("Caisse vide : les banques avancent 180 M$, contre des intérêts", "mal"); this.dit("alerte", "Caisse vide", "Les banques avancent 180 M$. Réduis les frais ou relève les encours.") } if (s.dette && s.tres > 500) { const k = Math.min(s.dette, 120); s.dette -= k; s.tres -= k }
    this.classe(); this.missions(); this.dit("cloture", { r, pnl, flux }); s.jour++; this.ouvre(); if (Math.random() < 0.62 && s.file.length < 3) this.evenement(); if (s.auto) this.pilote(); this.dit("jour")
  }
  classe() { const s = this.s, a = s.rang; s.rang = 1 + s.riv.filter((r) => r.enc > s.enc).length; if (a && s.rang < a) this.note(`Le groupe passe n° ${s.rang} mondial`, "bien"); else if (a && s.rang > a) this.note(`Le groupe recule au n° ${s.rang} mondial`, "mal") }
  missions() { for (const m of MISSIONS) if (!this.s.miss[m.id] && m.ok(this.s)) { this.s.miss[m.id] = this.s.jour; this.d(m.g); this.note(`Objectif atteint : ${m.t}`, "bien"); this.dit("objectif", m) } }

  // ─── Événements et décisions ──────────────────────────────────────────────
  evenement(id) {
    const s = this.s, L = EVENEMENTS.filter((e) => (id ? e.id === id : (!s.vus[e.id] || s.jour - s.vus[e.id] > (e.repos ?? 25)) && !s.file.some((f) => f.id === e.id))); let c = L.map((e) => [e, id ? 1 : Math.max(0, e.p(s, this))]).filter((x) => x[1] > 0); if (!c.length) return null
    let r = Math.random() * c.reduce((a, x) => a + x[1], 0), e = c[0][0]; for (const [q, w] of c) if ((r -= w) <= 0) { e = q; break } const x = { id: e.id, fin: s.jour + 1, c: e.c?.(s, this) ?? {}, n: Math.random() }; s.vus[e.id] = s.jour; s.file.push(x); this.dit("evenement", x); return x
  }
  fiche(x) { const e = EVENEMENTS.find((q) => q.id === x.id); return { ...e, qui: typeof e.qui === "function" ? e.qui(x.c) : e.qui, txt: typeof e.txt === "function" ? e.txt(x.c, this.s) : e.txt, ch: e.ch.map((k) => ({ ...k, l: typeof k.l === "function" ? k.l(x.c) : k.l })) } }
  /** Choix du pilote : celui dont le risque colle au style, sans vider la caisse. */
  auto(x) { const e = EVENEMENTS.find((q) => q.id === x.id), [, vise] = STYLES[this.s.style]; let m = 0, d = 1e9; e.ch.forEach((k, i) => { const cout = typeof k.cout === "function" ? k.cout(x.c) : k.cout ?? 0, z = Math.abs((k.r ?? 0) - vise) + (cout > this.s.tres * 0.35 ? 3 : 0) + Math.random() * 0.3; if (z < d) { d = z; m = i } }); return m }
  choisit(x, i, auto = false) { const e = EVENEMENTS.find((q) => q.id === x.id), k = e.ch[i]; this.s.file = this.s.file.filter((f) => f !== x && f.id !== x.id); const c = typeof k.cout === "function" ? k.cout(x.c) : k.cout ?? 0; if (c) this.s.tres -= c; const t = k.e(this, x.c) ?? ""; if (!auto) this.s.st.dec++; const l = typeof k.l === "function" ? k.l(x.c) : k.l; this.note(`${e.t} : ${l.charAt(0).toLowerCase() + l.slice(1)}. ${t}`, auto ? "auto" : "toi"); this.missions(); this.dit("decide", x, t, auto); return t }

  /** Pilote automatique : règle le risque, ouvre, paie et recrute selon le style. */
  pilote() {
    const s = this.s, [, v, vise] = STYLES[s.style], cible = vise * (s.regime.t === "baissier" ? 0.6 : s.regime.t === "volatil" ? 0.75 : 1) * (s.creux < -0.1 ? 0.6 : 1); s.risque = b(s.risque + (cible - s.risque) * 0.3, 0.25, 3)
    if (s.jour % 5 === 0) { const T = Object.keys(DESKS).map((k) => [k, Math.max(4, this.chef(k)[1].tal - 40 + s.desks[k].cum * 400)]), S = T.reduce((a, x) => a + x[1], 0); for (const [k, w] of T) s.desks[k].a = Math.round(s.desks[k].a * 0.7 + ((w / S) * 100) * 0.3); this.equilibre() }
    if (s.jour % 8 === 0) { const f = Object.keys(BUREAUX).find((k) => !s.bur[k].o && s.tres > BUREAUX[k].cout * (v > 0.3 ? 1.25 : v < -0.3 ? 2.6 : 1.7)); if (f) this.ouvrir(f, true) }
    if (s.jour % 6 === 0) { const [n, e] = Object.entries(s.eq).filter(([n, e]) => !e.vire && n !== "Toi" && e.loy < 38).sort((a, c) => a[1].loy - c[1].loy)[0] ?? []; if (e && s.tres > 60) this.augmente(n, true) }
    if (s.recrues.filter((r) => !r.vire).length < 6 && s.jour % 11 === 0 && s.tres > 160 && v > -0.5) { const c = this.candidats()[0]; if (c) this.recrute(c, true) }
  }
  equilibre() { const D = this.s.desks, S = Object.values(D).reduce((a, x) => a + x.a, 0) || 1; let r = 100; const K = Object.keys(D); K.forEach((k, i) => { D[k].a = i === K.length - 1 ? r : Math.round((D[k].a / S) * 100); r -= D[k].a }) }
  /** Donne `v` % à un desk ; les autres se partagent le reste. */
  alloue(k, v) { const D = this.s.desks, o = Object.keys(D).filter((x) => x !== k), S = o.reduce((a, x) => a + D[x].a, 0); v = Math.round(b(v, 0, 60)); o.forEach((x) => (D[x].a = S ? (D[x].a / S) * (100 - v) : (100 - v) / o.length)); D[k].a = v; let r = 100 - v; o.forEach((x, i) => { D[x].a = i === o.length - 1 ? r : Math.round(D[x].a); r -= D[x].a }) }

  // ─── Actions du directeur ─────────────────────────────────────────────────
  ouvrir(k, auto) { const s = this.s, c = BUREAUX[k].cout; if (s.bur[k].o || s.tres < c) return "Trésorerie insuffisante"; s.tres -= c; s.bur[k] = { o: true, eff: 160, niv: 1, moral: 72 }; this.d({ rep: 4, enc: 0.012 }); this.note(`Ouverture du bureau : ${k === "dubai" ? "Dubaï" : k.charAt(0).toUpperCase() + k.slice(1)} (${md(c)})`, auto ? "auto" : "toi"); this.missions(); this.dit("bureau", k, auto); return null }
  agrandit(k) { const s = this.s, x = s.bur[k], c = 70 * x.niv; if (!x.o || x.niv >= 5) return "Déjà au maximum"; if (s.tres < c) return "Trésorerie insuffisante"; s.tres -= c; x.niv++; x.eff += 140; x.moral = b(x.moral + 6, 0, 98); this.d({ enc: 0.008, rep: 1 }); this.note(`Bureau agrandi : niveau ${x.niv}, 140 embauches`, "toi"); return null }
  augmente(n, auto) { const e = this.pers(n); if (!e || e.vire) return; e.sal = +(e.sal * 1.18).toFixed(2); e.loy = b(e.loy + 16, 0, 100); this.dit("moral", n, 0.5); this.note(`${n} est augmenté de 18 %`.replace("est augmenté", "obtient une augmentation"), auto ? "auto" : "toi") }
  prime(n) { const e = this.pers(n), c = Math.max(0.3, e.sal * 0.5); if (this.s.tres < c) return "Trésorerie insuffisante"; this.s.tres -= c; e.loy = b(e.loy + 10, 0, 100); this.dit("moral", n, 0.45); this.note(`Prime versée à ${n} : ${md(c)}`, "toi") }
  forme(n) { const e = this.pers(n), c = 1.5; if (e.forme && this.s.jour - e.forme < 5) return "Déjà en formation cette semaine"; this.s.tres -= c; e.forme = this.s.jour; e.tal = b(e.tal + 2 + Math.random() * 3, 0, 97); e.loy = b(e.loy + 4, 0, 100); this.note(`${n} part en formation`, "toi") }
  vire(n, auto) { const e = this.pers(n); if (!e || e.vire || n === "Toi") return "Impossible"; e.vire = true; const c = e.sal * 1.2; this.s.tres -= c; this.s.st.vires++; this.d({ moral: e.tal > 65 ? -9 : -4, rep: -1 }); this.note(`${n} quitte le groupe, indemnités ${md(c)}`, auto ? "auto" : "toi"); this.dit("vire", n) }
  rappelle(n) { const e = this.pers(n); if (!e?.vire) return; if (this.s.tres < e.sal * 2) return "Trésorerie insuffisante"; this.s.tres -= e.sal * 2; e.vire = false; e.sal = +(e.sal * 1.3).toFixed(2); e.loy = 55; this.note(`${n} revient, à prix d'or`, "toi"); this.dit("revient", n) }
  candidats() {
    const P = [["Alix", "claire", "hue-rotate(300deg) brightness(1.3)"], ["Mateo", "karim", "brightness(.7) hue-rotate(20deg)"], ["Yuki", "mei", "brightness(4) sepia(.5) hue-rotate(160deg)"], ["Omar", "samuel", "brightness(1.6)"], ["Greta", "ines", "hue-rotate(230deg) brightness(1.2)"], ["Leo", "hugo", "hue-rotate(110deg) saturate(.8)"], ["Zoé", "nadia", "sepia(1) hue-rotate(300deg) saturate(1.6)"], ["Hassan", "marcus", "brightness(.55) sepia(.5) hue-rotate(180deg)"], ["Clara", "priya", "brightness(1.7)"], ["Victor", "david", "brightness(.55) saturate(.3)"], ["Lin", "wei", "brightness(1.5) hue-rotate(40deg)"], ["Eva", "sofia", "hue-rotate(150deg) saturate(1.4)"]]
    const deja = new Set(this.s.recrues.map((r) => r.nom)), L = P.filter((x) => !deja.has(x[0])), K = Object.keys(DESKS), g = Math.floor(this.s.jour / 4)
    return [0, 1, 2].map((i) => L[(g + i * 3) % Math.max(1, L.length)]).filter((x, i, a) => x && a.indexOf(x) === i).map((x) => { let h = g * 7; for (const c of x[0]) h = (h * 31 + c.charCodeAt(0)) >>> 0; const tal = 52 + (h % 42); return { nom: x[0], id: x[1], teinte: x[2], tal, sal: +(0.5 + Math.pow(Math.max(0, tal - 48) / 24, 2)).toFixed(1), loy: 45 + (h % 30), desk: K[h % K.length], trait: ["ne perd jamais son calme", "parle quatre langues", "déteste les réunions", "vient d'un fonds rival", "a tout perdu une fois, jamais deux", "dort quatre heures par nuit"][h % 6], car: { nerf: (h % 10) / 12, doux: ((h >> 3) % 10) / 12 } } })
  }
  recrute(c, auto) { if (this.s.recrues.filter((r) => !r.vire).length >= 8) return "L'équipe rapprochée est au complet"; const p = c.sal * 0.8; if (this.s.tres < p) return "Trésorerie insuffisante"; this.s.tres -= p; const r = { ...c, vire: false, jour: this.s.jour }; this.s.recrues.push(r); this.note(`${c.nom} rejoint le desk ${DESKS[c.desk][0]} (talent ${c.tal})`, auto ? "auto" : "toi"); this.dit("recrue", r) }
  /** Le gros coup : une conviction, une mise, un dénouement à la clôture. */
  mise(sym, sens, taille) { const s = this.s; if (s.coup && !s.coup.fini) return "Un gros coup est déjà en cours"; if (s.coup && s.jour - s.coup.jour < 2) return "Laisse passer une journée"; s.coup = { sym, sens, taille, jour: s.jour, fini: false }; s.conf = b(s.conf - taille * 2, 0, 100); this.note(`Gros coup : ${sens > 0 ? "achat" : "vente"} ${sym}, ${["", "petite", "grosse", "énorme"][taille]} mise`, "toi"); this.dit("coup", s.coup) }
  finCoup() { const s = this.s, c = s.coup, p = b(0.47 + (this.moral() - 55) / 300 + ({ haussier: 0.08, baissier: -0.08 }[s.regime.t] ?? 0) * c.sens, 0.25, 0.7), g = Math.random() < p, r = [0, 0.002, 0.006, 0.014][c.taille] * (g ? 1 + Math.random() * 0.9 : -(0.7 + Math.random() * 0.6)); c.fini = true; c.res = s.enc * r; s.enc += c.res; s.nav *= 1 + r; s.rep = b(s.rep + (g ? 1.5 : -1.8) * c.taille, 0, 100); this.note(`Gros coup sur ${c.sym} : ${plus(c.res)}`, g ? "bien" : "mal"); this.dit("coupfini", c) }
  rival(id, a) {
    const s = this.s, v = s.riv.find((x) => x.id === id), R = RIVAUX.find((x) => x.id === id); if (v.der && s.jour - v.der < 4) return "Tu as déjà agi contre eux cette semaine"; const ok = Math.random()
    if (a === "debauche") { if (s.tres < 25) return "Trésorerie insuffisante"; s.tres -= 25; v.der = s.jour; v.rel = b(v.rel - 25, -100, 100); if (ok < 0.6) { v.enc *= 0.97; this.d({ enc: 0.012 }); this.note(`Une équipe de ${R.nom} passe chez toi avec ses clients`, "bien"); return "Une équipe entière te rejoint, avec ses clients." } this.d({ rep: -2 }); this.note(`${R.nom} retient son équipe et le fait savoir`, "mal"); return `${R.patron} a surenchéri. Raté, et ça se sait.` }
    if (a === "clients") { if (s.tres < 40) return "Trésorerie insuffisante"; s.tres -= 40; v.der = s.jour; v.rel = b(v.rel - 12, -100, 100); const k = 0.004 + ok * 0.016 * (s.rep / 60); v.enc *= 1 - k; s.enc += v.enc * k; this.note(`Campagne contre ${R.nom} : ${plus(v.enc * k)} d'encours`, "bien"); return `${md(v.enc * k)} changent de camp.` }
    if (a === "alliance") { v.der = s.jour; if (v.rel + s.rep * 0.6 + ok * 40 > 45) { v.rel = b(v.rel + 30, -100, 100); this.d({ rep: 3, enc: 0.006 }); this.note(`Accord avec ${R.nom}`, "bien"); return `${R.patron} signe. Vous partagez un gros client.` } this.d({ rep: -1 }); return `${R.patron} n'a pas rappelé.` }
    if (a === "rachat") { const c = Math.round(v.enc * 0.035); if (v.enc > s.enc * 0.55) return "Trop gros pour être racheté : il doit peser moins de 55 % de tes encours"; if (s.tres < c) return `Il faut ${md(c)} en caisse`; s.tres -= c; s.enc += v.enc * 0.8; v.enc = 4000; v.rel = -60; this.d({ rep: 8, moral: 4 }); this.classe(); this.missions(); this.note(`Rachat de ${R.nom} pour ${md(c)}`, "bien"); return "C'est signé. La presse ne parle que de toi." }
  }

  /** Temps passé hors ligne : le pilote joue les journées manquantes (1 jour par heure réelle, 40 au plus). */
  rattrape() {
    const s = this.s, h = (Date.now() - (s.vu ?? Date.now())) / 36e5, n = Math.min(40, Math.floor(h)); if (n < 1) return null; const a = { enc: s.enc, tres: s.tres, rep: s.rep, rang: s.rang, jour: s.jour, n: s.journal.length }, av = s.auto; s.auto = true; const ec = this.ecoute; this.ecoute = new Set(); for (let i = 0; i < n; i++) this.ferme(); this.ecoute = ec; s.auto = av
    return { n, enc: s.enc - a.enc, tres: s.tres - a.tres, rep: s.rep - a.rep, avant: a.rang, rang: s.rang, faits: s.journal.filter((x) => x.j >= a.jour).slice(0, 12) }
  }
  brut() { this.s.vu = Date.now(); return this.s }
}
