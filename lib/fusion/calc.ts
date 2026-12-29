/**
 * Couche commune entre le terminal (pourquoi) et Order Flow (comment) : liens entre marchés, lecture en cinq couches et réponses.
 * Fonctions pures, testées. Chaque fait garde sa source et son heure ; une hypothèse dit toujours sur quoi elle repose et ce qui la démentirait.
 */
import { corr, ecart, mco } from "@/lib/moteur/econo-calc"

export type Cote = 1 | -1 | 0
export type Pt = { date: string; value: number }

// ─── Liens entre marchés ────────────────────────────────────────────────────
export type DefLien = { sym: string; nom: string; /** Taux : on mesure des points de base, pas des pourcentages. */ taux?: boolean; /** Marché frère : comparé à part, il n'explique rien. */ frere?: boolean }
const T10: DefLien = { sym: "US10Y", nom: "Taux US 10 ans", taux: true }, DX: DefLien = { sym: "DXY", nom: "Dollar (DXY)" }, VX: DefLien = { sym: "VIX", nom: "Peur (VIX)" }, SP: DefLien = { sym: "US500", nom: "S&P 500" }
const F = (sym: string, nom: string): DefLien => ({ sym, nom, frere: true })
export const LIENS: Record<string, DefLien[]> = {
  NAS100: [T10, DX, VX, F("US500", "S&P 500"), F("BTCUSD", "Bitcoin")], US500: [T10, DX, VX, F("NAS100", "Nasdaq 100")], US30: [T10, DX, VX, F("US500", "S&P 500")],
  XAUUSD: [T10, DX, VX, F("XAGUSD", "Argent")], XAGUSD: [T10, DX, { sym: "COPPER", nom: "Cuivre" }, F("XAUUSD", "Or")],
  EURUSD: [T10, SP, F("GBPUSD", "Livre"), F("DXY", "Dollar (DXY)")], GBPUSD: [T10, SP, F("EURUSD", "Euro"), F("DXY", "Dollar (DXY)")], USDJPY: [T10, SP, VX, F("DXY", "Dollar (DXY)")],
  BTCUSD: [{ sym: "NAS100", nom: "Nasdaq 100" }, DX, T10],
}
export const liensDe = (s: string): DefLien[] => LIENS[s] ?? [T10, DX, VX, SP].filter((l) => l.sym !== s)

export type Lien = { sym: string; nom: string; taux: boolean; frere: boolean; corr: number | null; corrAvant: number | null; jour: number | null; effet: number | null; attendu: number | null; accord: boolean | null; rompu: boolean }
export type Marches = {
  date: string; jour: number; liens: Lien[]; n: number
  /** Mouvement que les moteurs expliquent aujourd'hui, et ce qu'il reste. */
  attendu: number | null; ecart: number | null; z: number | null; r2: number | null
  /** Quand le marché s'écartait autant de ses moteurs, est-il revenu le lendemain ? */
  rattrape: { n: number; ok: number } | null
}
const variation = (a: number, b: number, taux: boolean) => (taux ? (b - a) * 100 : (b / a - 1) * 100)
/** Séries de clôtures par séance ; la dernière est la séance en cours. */
export function croise(y: Pt[], xs: { d: DefLien; s: Pt[] }[], fen = 60): Marches | null {
  if (y.length < fen + 5) return null
  const auj = y[y.length - 1].date, X = xs.filter((x) => x.s.length > fen).map((x) => ({ d: x.d, m: new Map(x.s.map((p) => [p.date, p.value])) })), dates = y.map((p) => p.date), Y = new Map(y.map((p) => [p.date, p.value]))
  // Variations d'une séance commune à la suivante
  const com = dates.filter((d) => X.every((x) => x.m.has(d))), V = com.slice(1).map((d, i) => ({ d, y: variation(Y.get(com[i])!, Y.get(d)!, false), x: X.map((x) => variation(x.m.get(com[i])!, x.m.get(d)!, !!x.d.taux)) }))
  const direct = V.length > 0 && V[V.length - 1].d === auj, passe = direct ? V.slice(0, -1) : V, w = passe.slice(-fen), vieux = passe.slice(-fen * 4, -fen), jour = variation(y[y.length - 2].value, y[y.length - 1].value, false)
  const now = direct ? V[V.length - 1] : null, yw = w.map((v) => v.y)
  const liens = xs.map((q): Lien => {
    const i = X.findIndex((x) => x.d === q.d), base = { sym: q.d.sym, nom: q.d.nom, taux: !!q.d.taux, frere: !!q.d.frere }; if (i < 0 || w.length < 30) return { ...base, corr: null, corrAvant: null, jour: null, effet: null, attendu: null, accord: null, rompu: false }
    const xw = w.map((v) => v.x[i]), c = corr(yw, xw), ca = vieux.length > 60 ? corr(vieux.map((v) => v.y), vieux.map((v) => v.x[i])) : null, b = (c * ecart(yw)) / (ecart(xw) || 1), xj = now ? now.x[i] : null, att = xj == null ? null : b * xj
    // Un accord n'a de sens que si le lien existe et que les deux marchés ont vraiment bougé
    const net = Math.abs(c) >= 0.3 && xj != null && now && Math.abs(xj) > ecart(xw) * 0.3 && Math.abs(now.y) > ecart(yw) * 0.2
    return { ...base, corr: c, corrAvant: ca, jour: xj, effet: b, attendu: att, accord: net ? Math.sign(att!) === Math.sign(now!.y) : null, rompu: ca != null && Math.abs(Math.atanh(Math.max(-0.99, Math.min(0.99, c))) - Math.atanh(Math.max(-0.99, Math.min(0.99, ca)))) > 0.45 }
  })
  const im = X.flatMap((x, i) => (x.d.frere ? [] : [i])); let attendu: number | null = null, ec: number | null = null, z: number | null = null, r2: number | null = null, rattrape: Marches["rattrape"] = null
  if (im.length && w.length >= 40) {
    const M = mco(im.map((i) => w.map((v) => v.x[i])), yw), sd = ecart(M.res) || 1; r2 = M.r2
    if (now) { attendu = im.reduce((s, i, k) => s + M.b[k + 1] * now.x[i], M.b[0]); ec = now.y - attendu; z = ec / sd }
    // Même calcul refait chaque jour du passé avec les seules données d'avant, puis regard sur le lendemain
    if (z != null && Math.abs(z) >= 0.7 && passe.length > fen + 60) { let n = 0, ok = 0; for (let t = fen; t < passe.length - 1; t++) { const q = passe.slice(t - fen, t), m = mco(im.map((i) => q.map((v) => v.x[i])), q.map((v) => v.y)), e = passe[t].y - im.reduce((s, i, k) => s + m.b[k + 1] * passe[t].x[i], m.b[0]), zz = e / (ecart(m.res) || 1); if (Math.abs(zz) >= 0.7 && Math.sign(zz) === Math.sign(z)) { n++; if (passe[t + 1].y * zz < 0) ok++ } } rattrape = { n, ok } }
  }
  return { date: auj, jour, liens, n: w.length, attendu, ecart: ec, z, r2, rattrape }
}

// ─── Flux publié par l'app Order Flow ───────────────────────────────────────
export const CLE_FLUX = "ttb-flux", CANAL_MARCHE = "ttb-marche"
export type FluxPublie = {
  m: string; t: number; prix: number; places: string[]; etat: string; cote: Cote; phrase: string
  delta: number | null; volume: number | null; cvd: number | null; pression: number | null
  reactions: { nom: string; cote: Cote; t: number; mesure: boolean; txt: string }[]
  setup: { nom: string; cote: Cote; etat: string; manque: string | null; stop: number | null } | null
  biais: string | null; smt: string | null
}
export const fluxValide = (f: FluxPublie | null, s: string, now: number) => !!f && f.m === s && now - f.t < 90_000

// ─── Cinq couches ───────────────────────────────────────────────────────────
export type Fait = { txt: string; c: Cote; source: string; at: number | null; deduit?: boolean }
export type Couche = { id: "contexte" | "marches" | "position" | "lieu" | "reaction"; nom: string; question: string; cote: Cote; resume: string; faits: Fait[]; manque: string[] }
export type Donnees = {
  symbol: string; nom: string; decimals: number; at: number
  biais: { score: number; label: string; macro: number | null; technique: number | null; position: number | null; conflit: boolean; facteurs: { groupe: string; nom: string; val: string; vote: number; detail: string }[] } | null
  jv: { ecartPct: number; z: number; fiabilite: string } | null
  marches: Marches | null
  gex: { spot: number; asOf: number; label: string; total: number; murHaut: number | null; murBas: number | null; bascule: number | null; mouvement: number | null; proxy: boolean } | null
  niveaux: { prix: number; atr: number; zones: { bas: number; haut: number; force: number; cote: number; nom: string }[] } | null
  annonces: { at: number; ccy: string; nom: string }[]
  themes: { nom: string; niveau: string | null; ratio: number | null }[]; titres: { titre: string; url: string; date: string | null; source: string }[]
  manque: string[]
}
const s1 = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d).replace(".", ",")}`
const seuil = (v: number | null | undefined, k: number): Cote => (v == null ? 0 : v >= k ? 1 : v <= -k ? -1 : 0)
const mot = (c: Cote) => (c > 0 ? "favorable" : c < 0 ? "défavorable" : "neutre")
const nb = (v: number, d: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })
const argent = (v: number) => { const a = Math.abs(v), s = v < 0 ? "−" : "+"; return a >= 1e9 ? `${s}${(a / 1e9).toFixed(1).replace(".", ",")} Md$` : a >= 1e6 ? `${s}${(a / 1e6).toFixed(1).replace(".", ",")} M$` : `${s}${Math.round(a / 1000)} k$` }
export function couches(d: Donnees, flux: FluxPublie | null, now: number): Couche[] {
  const L: Couche[] = [], P = d.niveaux?.prix ?? null, f = (p: number) => nb(p, d.decimals), vif = fluxValide(flux, d.symbol, now) ? flux! : null
  { // 1. Contexte
    const b = d.biais, c = seuil(b?.macro, 0.2), F2: Fait[] = (b?.facteurs ?? []).filter((x) => x.groupe === "macro").sort((x, y) => Math.abs(y.vote) - Math.abs(x.vote)).slice(0, 5).map((x) => ({ txt: `${x.nom} : ${x.val}. ${x.detail}`, c: seuil(x.vote, 0.15), source: "Biais du terminal", at: d.at }))
    for (const t of d.themes.filter((x) => (x.ratio ?? 0) >= 1.6).slice(0, 2)) F2.push({ txt: `Tension dans la presse : ${t.nom} (${t.niveau ?? "en hausse"})`, c: 0, source: "GDELT, presse", at: d.at })
    for (const a of d.annonces.filter((x) => x.at > now - 30 * 60_000 && x.at < now + 24 * 3_600_000).slice(0, 2)) F2.push({ txt: `Annonce importante : ${a.ccy} ${a.nom}`, c: 0, source: "Calendrier", at: a.at })
    L.push({ id: "contexte", nom: "Contexte", question: "Le fond pousse-t-il ce marché ?", cote: c, resume: b?.macro == null ? "macro indisponible" : `macro ${mot(c)}`, faits: F2, manque: b?.macro == null ? ["facteurs macro"] : [] })
  }
  { // 2. Marchés liés
    const m = d.marches, ok = m?.liens.filter((l) => l.accord === true) ?? [], ko = m?.liens.filter((l) => l.accord === false) ?? [], c = m?.attendu != null && (m.r2 ?? 0) >= 0.15 ? seuil(m.attendu, 0.1) : 0, F2: Fait[] = []
    if (m?.attendu != null && m.ecart != null) F2.push({ txt: `Ses moteurs expliquent ${s1(m.attendu, 2)} % aujourd'hui, il fait ${s1(m.jour, 2)} %${Math.abs(m.z ?? 0) < 0.7 ? " : normal" : m.ecart > 0 ? " : plus fort que prévu" : " : plus faible que prévu"}`, c: seuil(m.z, 0.7), source: `Calcul sur ${m.n} séances`, at: d.at, deduit: true })
    for (const l of ko) F2.push({ txt: `${l.nom} (${s1(l.jour!, l.taux ? 0 : 2)}${l.taux ? " pb" : " %"}) devrait le ${l.attendu! > 0 ? "pousser" : "freiner"}, il fait l'inverse`, c: -seuil(l.attendu, 1e-9) as Cote, source: "Cours", at: d.at })
    for (const l of ok.slice(0, 3)) F2.push({ txt: `${l.nom} (${s1(l.jour!, l.taux ? 0 : 2)}${l.taux ? " pb" : " %"}) va dans le même sens que lui`, c: seuil(l.attendu, 1e-9), source: "Cours", at: d.at })
    L.push({ id: "marches", nom: "Marchés liés", question: "Les autres marchés confirment-ils ?", cote: c, resume: !m ? "indisponible" : (m.r2 ?? 0) < 0.15 ? "lien trop faible en ce moment" : ko.length > ok.length ? "ils se contredisent" : c ? `moteurs ${mot(c)}s` : "moteurs calmes", faits: F2, manque: m ? m.liens.filter((l) => l.corr == null).map((l) => l.nom) : ["cours des marchés liés"] })
  }
  { // 3. Positionnement
    const g = d.gex, pos = d.biais?.facteurs.filter((x) => x.groupe === "positionnement") ?? [], c = seuil(d.biais?.position, 0.2), F2: Fait[] = []
    if (g) { F2.push({ txt: g.total >= 0 ? "Gamma positif : les teneurs de marché freinent les mouvements" : "Gamma négatif : les teneurs de marché amplifient les mouvements", c: 0, source: g.label, at: g.asOf, deduit: true }); const k = P != null && g.spot > 0 ? P / g.spot : 1; for (const [n, p] of [["Mur de calls", g.murHaut], ["Bascule du gamma", g.bascule], ["Mur de puts", g.murBas]] as const) if (p) F2.push({ txt: `${n} vers ${f(p * k)}`, c: 0, source: g.label, at: g.asOf, deduit: true }) }
    for (const x of pos) F2.push({ txt: `${x.nom} : ${x.val}. ${x.detail}`, c: seuil(x.vote, 0.15), source: "CFTC, hebdomadaire", at: null })
    if (d.jv && d.jv.fiabilite !== "faible") F2.push({ txt: `Prix ${Math.abs(d.jv.z) < 1 ? "proche de" : d.jv.z > 0 ? "au-dessus de" : "sous"} sa juste valeur (${s1(d.jv.ecartPct)} %)`, c: seuil(-d.jv.z, 1), source: "Modèle du terminal", at: d.at, deduit: true })
    L.push({ id: "position", nom: "Positionnement", question: "Qui est déjà placé, et où ?", cote: c, resume: g ? `${c ? `positions ${mot(c)}s, ` : ""}${g.total >= 0 ? "gamma positif : marché freiné" : "gamma négatif : marché nerveux"}` : pos.length ? `positions ${mot(c)}s` : "indisponible", faits: F2, manque: g ? [] : ["options"] })
  }
  { // 4. Lieu
    const n = d.niveaux, c = seuil(d.biais?.technique, 0.2), F2: Fait[] = []; let res = "niveaux indisponibles"
    if (n) { const Z = n.zones.filter((z) => z.force >= 2), dans = Z.find((z) => z.cote === 0), h = Z.filter((z) => z.cote > 0).sort((a, b) => a.bas - b.bas)[0], b = Z.filter((z) => z.cote < 0).sort((a, b2) => b2.haut - a.haut)[0], da = h ? (h.bas - n.prix) / n.atr : null, db = b ? (n.prix - b.haut) / n.atr : null
      if (dans) F2.push({ txt: `Le prix est dans une zone de force ${dans.force} : ${dans.nom}`, c: 0, source: "Niveaux du terminal", at: d.at }); if (h) F2.push({ txt: `Au-dessus : ${f(h.bas)} (${h.nom}), à ${da!.toFixed(1).replace(".", ",")} fois l'amplitude d'une journée`, c: 0, source: "Niveaux du terminal", at: d.at }); if (b) F2.push({ txt: `En dessous : ${f(b.haut)} (${b.nom}), à ${db!.toFixed(1).replace(".", ",")} fois l'amplitude d'une journée`, c: 0, source: "Niveaux du terminal", at: d.at })
      res = dans ? "le prix est sur une zone" : da != null && da < 0.3 ? "résistance toute proche" : db != null && db < 0.3 ? "support tout proche" : "entre deux zones" }
    for (const x of (d.biais?.facteurs ?? []).filter((q) => q.groupe === "technique").slice(0, 2)) F2.push({ txt: `${x.nom} : ${x.val.toLowerCase()}`, c: seuil(x.vote, 0.2), source: "Analyse technique", at: d.at })
    L.push({ id: "lieu", nom: "Lieu", question: "Le prix est-il à un endroit important ?", cote: c, resume: c ? `tendance ${c > 0 ? "haussière" : "baissière"}, ${res}` : res, faits: F2, manque: n ? [] : ["niveaux"] })
  }
  { // 5. Réaction
    const F2: Fait[] = [], src = vif ? `Order Flow : ${vif.places.join(", ") || "flux en direct"}` : "", r = vif && vif.delta != null && vif.volume ? vif.delta / vif.volume : null
    if (vif) { F2.push({ txt: vif.phrase, c: vif.cote, source: src, at: vif.t, deduit: true }); if (r != null) F2.push({ txt: `Delta des 3 dernières minutes : ${argent(vif.delta!)} (${Math.round(Math.abs(r) * 100)} % du volume)`, c: seuil(r, 0.1), source: src, at: vif.t }); if (vif.cvd != null) F2.push({ txt: `CVD de la séance : ${argent(vif.cvd)}`, c: 0, source: src, at: vif.t }); for (const x of vif.reactions.slice(0, 3)) F2.push({ txt: `${x.nom} : ${x.txt.charAt(0).toLowerCase()}${x.txt.slice(1)}`, c: x.cote, source: src, at: x.t, deduit: !x.mesure }); if (vif.setup) F2.push({ txt: `Setup ${vif.setup.nom.toLowerCase().replace("crt", "CRT").replace("smt", "SMT")} ${vif.setup.cote > 0 ? "à l'achat" : "à la vente"} : ${vif.setup.etat}${vif.setup.manque ? `, attend « ${vif.setup.manque} »` : ""}`, c: 0, source: src, at: vif.t, deduit: true }) }
    const c = vif ? (vif.cote || seuil(r, 0.15)) : 0; L.push({ id: "reaction", nom: "Réaction", question: "Que font vraiment acheteurs et vendeurs ?", cote: c as Cote, resume: !vif ? "ouvre Order Flow sur ce marché" : c ? (c > 0 ? "acheteurs présents" : "vendeurs présents") : "pas de réaction nette", faits: F2, manque: vif ? [] : ["flux en direct (app Order Flow fermée ou sur un autre marché)"] })
  }
  return L
}

export type Bilan = { cote: Cote; pour: string[]; contre: string[]; neutre: string[]; manque: string[]; phrase: string }
/** Confronte les couches, sans les additionner en une note : on dit lesquelles s'opposent et ce qui manque. */
export function bilan(L: Couche[]): Bilan {
  const p = L.filter((l) => l.cote > 0), m = L.filter((l) => l.cote < 0), r = L.find((l) => l.id === "reaction")!, fond = L.filter((l) => l.id !== "reaction"), s = fond.reduce((a, l) => a + l.cote, 0), cote = (Math.abs(s) >= 2 ? Math.sign(s) : 0) as Cote, manque = [...new Set(L.flatMap((l) => l.manque))], n = (l: Couche[]) => l.map((x) => x.nom)
  const sens = cote > 0 ? "haussier" : "baissier", sansFlux = r.manque.length > 0
  const phrase = !cote ? (p.length && m.length ? "Les couches se contredisent : pas de lecture claire." : "Rien ne pousse nettement ce marché.") : sansFlux ? `Le fond est plutôt ${sens}, mais le flux n'est pas mesuré.` : r.cote === cote ? `Le fond est plutôt ${sens} et le flux va dans le même sens.` : r.cote === 0 ? `Le fond est plutôt ${sens}, le flux ne confirme pas encore.` : `Le fond est plutôt ${sens}, mais le flux va contre lui.`
  const S = cote || 1; return { cote, pour: n(S > 0 ? p : m), contre: n(S > 0 ? m : p), neutre: n(L.filter((l) => l.cote === 0 && !l.manque.length)), manque, phrase }
}

// ─── Réponses ───────────────────────────────────────────────────────────────
export type Hypothese = { txt: string; appui: string; dement: string; poids: number }
export type Reponse = { sujet: string; direct: string; observations: Fait[]; hypotheses: Hypothese[]; manque: string[]; surveiller: string[] }
const plat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, " ")
export type Intention = { type: "pourquoi" | "niveaux" | "risques" | "attendre" | "resume"; sens: Cote; nie: boolean }
export function intention(q: string): Intention {
  const t = ` ${plat(q)} `, haut = /mont|hauss|grimp|rebond|\bup\b|decoll/.test(t), bas = /baiss|chut|tomb|descen|recul|plong/.test(t)
  // « ne monte pas alors que le contexte est haussier » : c'est le verbe nié qui compte
  const nm = /\b(ne|n)\s+(\w+\s+){0,2}?(mont\w*|grimp\w*|rebond\w*|decoll\w*)/.test(t) || /(mont\w*|grimp\w*)(-t-(il|elle))?\s+(pas|plus)\b/.test(t), nb2 = /\b(ne|n)\s+(\w+\s+){0,2}?(baiss\w*|chut\w*|tomb\w*|descen\w*|recul\w*)/.test(t) || /(baiss\w*|chut\w*|tomb\w*|descen\w*)(-t-(il|elle))?\s+(pas|plus)\b/.test(t)
  if (nm) return { type: "pourquoi", sens: 1, nie: true }; if (nb2) return { type: "pourquoi", sens: -1, nie: true }
  if (/pourquoi|pk\b|raison|explique/.test(t) && (haut || bas)) return { type: "pourquoi", sens: haut ? 1 : -1, nie: false }
  if (/niveau|zone|support|resistance|mur|liquidit|ou (va|aller|acheter|vendre)/.test(t)) return { type: "niveaux", sens: 0, nie: false }
  if (/risque|danger|annonce|attention|eviter/.test(t)) return { type: "risques", sens: 0, nie: false }
  if (/attend|manque|surveill|confirm|quand|entrer|acheter|vendre/.test(t)) return { type: "attendre", sens: 0, nie: false }
  return { type: "resume", sens: 0, nie: false }
}
export function repond(q: string, d: Donnees, flux: FluxPublie | null, now: number): Reponse {
  const I = intention(q), L = couches(d, flux, now), B = bilan(L), vif = fluxValide(flux, d.symbol, now) ? flux! : null, f = (p: number) => nb(p, d.decimals), C = (id: Couche["id"]) => L.find((l) => l.id === id)!, m = d.marches, P = d.niveaux?.prix ?? null, A = d.niveaux?.atr ?? null, g = d.gex, k = g && P != null ? P / g.spot : 1
  const proche = d.annonces.filter((a) => a.at > now - 30 * 60_000 && a.at < now + 6 * 3_600_000).sort((x, y) => x.at - y.at)[0], heure = (t: number) => new Date(t).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
  const surveiller = [proche && `${proche.ccy} ${proche.nom}, ${heure(proche.at)}`, g?.bascule && `Le passage de la bascule du gamma, vers ${f(g.bascule * k)}`, vif?.setup?.manque && `Dans Order Flow : ${vif.setup.manque}`, !vif && "Le flux en direct : ouvre Order Flow sur ce marché"].filter((x): x is string => !!x)
  if (I.type === "niveaux") { const o = [...C("lieu").faits, ...C("position").faits.filter((x) => /vers /.test(x.txt))]; return { sujet: "Niveaux importants", direct: o.length ? `${C("lieu").resume.charAt(0).toUpperCase()}${C("lieu").resume.slice(1)}.` : "Je n'ai aucun niveau disponible pour ce marché.", observations: o, hypotheses: [], manque: [...C("lieu").manque, ...C("position").manque], surveiller } }
  if (I.type === "risques") { const o = [...C("contexte").faits.filter((x) => x.source !== "Biais du terminal"), ...d.annonces.filter((a) => a.at >= now + 24 * 3_600_000).slice(0, 3).map((a): Fait => ({ txt: `Annonce importante : ${a.ccy} ${a.nom}`, c: 0, source: "Calendrier", at: a.at })), ...C("position").faits.filter((x) => /Gamma/.test(x.txt))]; return { sujet: "Risques à venir", direct: proche ? `Le plus proche : ${proche.ccy} ${proche.nom}, ${heure(proche.at)}.` : "Aucune annonce importante dans les six heures pour ce marché.", observations: o, hypotheses: [], manque: B.manque, surveiller } }
  if (I.type === "attendre") return { sujet: "Ce qui manque avant d'agir", direct: B.phrase, observations: L.map((l): Fait => ({ txt: `${l.nom} : ${l.resume}`, c: l.cote, source: l.faits[0]?.source ?? "–", at: l.faits[0]?.at ?? null })), hypotheses: [], manque: B.manque, surveiller }
  if (I.type === "resume") return { sujet: "Vue d'ensemble", direct: B.phrase, observations: L.flatMap((l) => l.faits.slice(0, 2)), hypotheses: [], manque: B.manque, surveiller }

  // Pourquoi : on part du mouvement réel, on ne valide pas une question qui se trompe
  const s = I.sens, reel = m?.jour ?? null, voulu = I.nie ? -s : s, H: Hypothese[] = [], obs: Fait[] = [], verbe = s > 0 ? "monte" : "baisse"
  if (reel != null) obs.push({ txt: `${d.nom} fait ${s1(reel, 2)} % depuis la clôture précédente`, c: seuil(reel, 0.05), source: "Cours", at: d.at })
  let direct = ""; const contredit = reel != null && Math.abs(reel) > 0.1 && (I.nie ? Math.sign(reel) === s : Math.sign(reel) === -s)
  // Forces qui s'opposent au sens `v` (ou le soutiennent quand on demande pourquoi il fait v)
  const v = voulu as Cote
  for (const x of (d.biais?.facteurs ?? []).filter((y) => y.groupe === "macro" && y.vote * v > 0.25).sort((a, b) => Math.abs(b.vote) - Math.abs(a.vote)).slice(0, 2)) { obs.push({ txt: `${x.nom} : ${x.val}`, c: v, source: "Biais du terminal", at: d.at }); H.push({ txt: `${x.nom} pèse ${v > 0 ? "à la hausse" : "à la baisse"}`, appui: x.detail, dement: "si cet indicateur se retourne sans que le prix réagisse", poids: 0.5 + Math.abs(x.vote) * 0.4 }) }
  for (const l of m?.liens ?? []) if (l.attendu != null && l.corr != null && Math.abs(l.corr) >= 0.3 && l.attendu * v > 0.08) { obs.push({ txt: `${l.nom} : ${s1(l.jour!, l.taux ? 0 : 2)}${l.taux ? " pb" : " %"} aujourd'hui`, c: v, source: "Cours", at: d.at }); H.push({ txt: l.frere ? `Le mouvement n'est pas propre à ce marché : ${l.nom} va dans le même sens` : `${l.nom} le ${v > 0 ? "pousse" : "freine"}`, appui: `lien de ${l.corr.toFixed(2).replace(".", ",")} sur ${m!.n} séances, soit environ ${s1(l.attendu, 2)} %`, dement: "si le lien se rompt, comme il l'a déjà fait par périodes", poids: l.frere ? 0.3 : Math.min(0.85, 0.4 + Math.abs(l.attendu) + Math.abs(l.corr) * 0.3) }) }
  if (I.nie) {
    const mur = g ? (s > 0 ? g.murHaut : g.murBas) : null; if (mur && P != null && A) { const dd = (mur * k - P) * s / A; if (dd > -0.3 && dd < 0.6) { obs.push({ txt: `Mur de ${s > 0 ? "calls" : "puts"} vers ${f(mur * k)}, prix à ${f(P)}`, c: 0, source: g!.label, at: g!.asOf, deduit: true }); H.push({ txt: `Il bute sur le mur de ${s > 0 ? "calls" : "puts"}`, appui: `le prix est à ${Math.max(0, dd).toFixed(1).replace(".", ",")} amplitude de journée de ce niveau`, dement: `si le prix s'installe ${s > 0 ? "au-dessus" : "en dessous"} de ${f(mur * k)}`, poids: 0.8 }) } }
    if (g && g.total >= 0) H.push({ txt: "Le gamma positif étouffe les mouvements", appui: "les teneurs de marché vendent les hausses et achètent les baisses", dement: `si le prix passe la bascule${g.bascule ? ` (${f(g.bascule * k)})` : ""}`, poids: 0.5 })
    const Z = d.niveaux?.zones.filter((z) => z.force >= 3 && z.cote === s).sort((a, b) => (a.bas - b.bas) * s)[0]; if (Z && P != null && A && Math.abs((s > 0 ? Z.bas : Z.haut) - P) < A * 0.4) { obs.push({ txt: `Zone de force ${Z.force} à ${f(s > 0 ? Z.bas : Z.haut)} : ${Z.nom}`, c: 0, source: "Niveaux du terminal", at: d.at }); H.push({ txt: `Une ${s > 0 ? "résistance" : "zone de soutien"} toute proche le retient`, appui: Z.nom, dement: "si le prix la traverse et s'y installe", poids: 0.65 }) }
    if (proche) { obs.push({ txt: `${proche.ccy} ${proche.nom}, ${heure(proche.at)}`, c: 0, source: "Calendrier", at: proche.at }); H.push({ txt: "Le marché attend une annonce", appui: `${proche.nom} arrive bientôt, beaucoup réduisent leurs positions avant`, dement: "si rien ne change après la publication", poids: 0.7 }) }
    if (d.jv && d.jv.fiabilite !== "faible" && d.jv.z * s >= 1) H.push({ txt: s > 0 ? "La bonne nouvelle est peut-être déjà dans le prix" : "La mauvaise nouvelle est peut-être déjà dans le prix", appui: `prix à ${s1(d.jv.ecartPct)} % de sa juste valeur`, dement: "si ses moteurs continuent d'avancer dans ce sens", poids: 0.55 })
  }
  if (vif) {
    for (const x of vif.reactions.filter((y) => y.cote === v).slice(0, 2)) { obs.push({ txt: `${x.nom} : ${x.txt}`, c: v, source: "Order Flow", at: x.t, deduit: !x.mesure }); if (/absorption|iceberg/i.test(x.nom)) H.push({ txt: v < 0 ? "Un vendeur passif encaisse les achats" : "Un acheteur passif encaisse les ventes", appui: `${x.nom.toLowerCase()} vue dans le flux`, dement: "si le prix traverse ce niveau avec du volume", poids: 0.9 }) }
    const r = vif.delta != null && vif.volume ? vif.delta / vif.volume : 0; if (r * v > 0.1) { obs.push({ txt: `Delta des 3 dernières minutes : ${argent(vif.delta!)}`, c: v, source: "Order Flow", at: vif.t }); H.push({ txt: v > 0 ? "Les acheteurs agressifs dominent en ce moment" : "Les vendeurs agressifs dominent en ce moment", appui: `${Math.round(Math.abs(r) * 100)} % du volume de leur côté`, dement: "si le delta s'inverse", poids: 0.6 }) }
    if (I.nie && r * s > 0.1 && reel != null && reel * s < 0.1) H.push({ txt: s > 0 ? "Les achats agressifs ne font pas avancer le prix : ils sont absorbés" : "Les ventes agressives ne font pas reculer le prix : elles sont absorbées", appui: `delta de ${argent(vif.delta!)} sans effet`, dement: "si le prix finit par suivre", poids: 0.85 })
  }
  H.sort((a, b) => b.poids - a.poids)
  if (contredit) direct = `En fait, il ${reel! > 0 ? "monte" : "baisse"} aujourd'hui (${s1(reel!, 2)} %). `
  if (I.nie && d.biais && Math.sign(d.biais.score) !== s && Math.abs(d.biais.score) >= 0.2) direct += `Et le contexte n'est pas ${s > 0 ? "haussier" : "baissier"} : le biais du terminal est « ${d.biais.label.toLowerCase()} ». `
  else if (I.nie && d.biais && Math.abs(d.biais.score) < 0.2) direct += "Le contexte est plutôt neutre que marqué. "
  direct += H.length ? `Explication la plus solide : ${/^[A-ZÀ-Ý][a-zà-ÿ ]/.test(H[0].txt) ? H[0].txt.charAt(0).toLowerCase() + H[0].txt.slice(1) : H[0].txt}.` : `Je ne trouve rien dans mes données qui explique pourquoi il ${I.nie ? "ne " : ""}${verbe}${I.nie ? " pas" : ""}. C'est peut-être un simple mouvement sans cause.`
  return { sujet: `Pourquoi ${d.nom} ${I.nie ? "ne " : ""}${verbe}${I.nie ? " pas" : ""}`, direct: direct.trim(), observations: obs, hypotheses: H.slice(0, 7), manque: B.manque, surveiller }
}
export const QUESTIONS = (nom: string) => [`Pourquoi ${nom} ne monte pas ?`, `Pourquoi ${nom} baisse ?`, "Qu'est-ce qui manque avant d'agir ?", "Quels niveaux comptent ?", "Quels risques aujourd'hui ?"]
