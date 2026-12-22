/**
 * Données réelles du fonds : journal de trading, robot, cours, calendrier économique, géopolitique, actualités.
 * Tout est lu sur le même site (session de l'utilisateur). Une source en panne est signalée et n'influence pas l'ambiance.
 */
const PARIS = (d) => new Date(d).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })
const borne = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v))
/** Mouvement quotidien « normal » en %, pour juger si un mouvement est gros. */
export const COURS = { US500: ["le S&P 500", 0.8, 0], NAS100: ["le Nasdaq", 1.1, 0], US30: ["le Dow Jones", 0.75, 0], XAUUSD: ["l'or", 0.95, 1], EURUSD: ["l'euro", 0.45, 4], GBPUSD: ["la livre", 0.5, 4], USOIL: ["le pétrole", 1.9, 2], BTCUSD: ["le bitcoin", 2.6, 0], VIX: ["le VIX", 6, 1], DXY: ["le dollar", 0.4, 2] }

export const D = { journal: null, robot: null, cours: null, agenda: null, gpr: null, news: null, etat: {}, maj: 0 }
const lire = async (k, url, f) => { try { const r = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" } }); if (r.redirected || !(r.headers.get("content-type") ?? "").includes("json")) throw new Error("connexion requise"); const j = await r.json(); if (!r.ok) throw new Error(j.error ?? `erreur ${r.status}`); D[k] = f(j); D.etat[k] = "ok" } catch (e) { D.etat[k] = e.message || "indisponible" } D.maj = Date.now() }

const net = (t) => t.profit + (t.commission ?? 0) + (t.swap ?? 0)
function lireJournal(j) {
  const actifs = (j.accounts ?? []).filter((a) => !a.archived), ids = new Set(actifs.map((a) => a.id)), taille = actifs.reduce((s, a) => s + (a.size || 0), 0)
  const clos = (j.trades ?? []).filter((t) => t.closeTime && ids.has(t.accountId)).sort((a, b) => Date.parse(a.closeTime) - Date.parse(b.closeTime)), jour = PARIS(Date.now())
  const auj = clos.filter((t) => PARIS(t.closeTime) === jour), sem = clos.filter((t) => Date.now() - Date.parse(t.closeTime) < 7 * 864e5), somme = (l) => l.reduce((s, t) => s + net(t), 0)
  let serie = 0; for (let i = clos.length - 1; i >= 0; i--) { const s = Math.sign(net(clos[i])); if (!s) continue; if (serie && Math.sign(serie) !== s) break; serie += s }
  const der = clos.at(-1), comptes = actifs.map((a) => { const n = somme(auj.filter((t) => t.accountId === a.id)); return { nom: a.label, pct: a.size ? (n / a.size) * 100 : 0, max: a.dailyLossPct } })
  return { n: auj.length, net: somme(auj), pct: taille ? (somme(auj) / taille) * 100 : null, gagnants: auj.filter((t) => net(t) > 0).length, semaine: somme(sem), semainePct: taille ? (somme(sem) / taille) * 100 : null, nSem: sem.length, serie, ouverts: (j.trades ?? []).filter((t) => !t.closeTime && ids.has(t.accountId)).length, dernier: der ? { sym: der.symbol, net: net(der), sens: /sell|short/i.test(der.side) ? "vente" : "achat", quand: Date.parse(der.closeTime), id: der.id } : null, alerte: comptes.find((c) => c.max && c.pct <= -0.7 * c.max) ?? null, devise: actifs[0]?.currency === "EUR" ? "€" : "$" }
}
function lireRobot(j) {
  const jour = PARIS(Date.now()), rec = (j.live?.recent ?? []).filter((d) => PARIS(d.closedAt) === jour), pos = (j.broker?.positions ?? []).filter((p) => p.robot), upl = pos.reduce((s, p) => s + (p.upl ?? 0), 0), bal = j.broker?.balance ?? null
  return { configure: !!j.config?.configured, pause: !!j.paused, halte: !!j.halt, ddR: j.ddR ?? null, haltR: j.haltR ?? 25, positions: pos.length, upl, uplPct: bal ? (upl / bal) * 100 : null, rJour: rec.reduce((s, d) => s + (d.liveR ?? 0), 0), nJour: rec.length, erreurs: (j.log ?? []).filter((e) => e.kind === "error" && Date.now() - Date.parse(e.at) < 864e5).length, panne: j.brokerError ?? null, soucis: (j.issues ?? []).length, devise: j.broker?.currency === "USD" ? "$" : "€" }
}
export function demarrer(apres) {
  const tour = async (liste) => { await Promise.all(liste.map((f) => f())); apres() }
  const J = () => lire("journal", "/api/journal", lireJournal), B = () => lire("robot", "/api/terminal/exec", lireRobot), Q = () => lire("cours", "/api/terminal/data/quotes?s=" + Object.keys(COURS).join(","), (l) => l.filter((q) => q.price != null && q.source !== "demo").map((q) => ({ sym: q.symbol, nom: COURS[q.symbol]?.[0] ?? q.name, prix: q.price, pct: q.changePct, spark: q.spark, dec: q.decimals })))
  const A = () => lire("agenda", "/api/terminal/data/calendar", (j) => j.items.filter((e) => e.impact !== "low")), G = () => lire("gpr", "/api/terminal/data/gpr", (j) => ({ pct: j.percentile3y, tend: j.trend, ma7: j.ma7 })), N = () => lire("news", "/api/terminal/data/newswatch", (j) => j.items.slice(0, 14).map((n) => ({ titre: n.title, src: n.source, fort: n.impact === "high" || n.keywords.length > 0, at: n.at })))
  J().then(apres); Q().then(apres); A().then(apres); B().then(apres); N().then(apres); G().then(apres)
  setInterval(() => document.hidden || tour([J, Q]), 60_000); setInterval(() => document.hidden || tour([B, N]), 180_000); setInterval(() => document.hidden || tour([A]), 600_000); setInterval(() => document.hidden || tour([G]), 3_600_000)
}

export const SCENARIOS = { reel: "Mes vraies données", perte: "Grosse perte", gain: "Gros gain", annonce: "Annonce dans 5 minutes", choc: "Gros mouvement de marché", geo: "Crise géopolitique", robot: "Le robot décroche", calme: "Journée calme" }
export const titre = (c) => c.resultat <= -0.6 ? "Crise" : c.sorti ? "Annonce tombée" : c.annonce && c.annonce.min < 15 ? "Avant l'annonce" : c.choc > 0.55 ? "Marché agité" : c.resultat >= 0.6 ? "Euphorie" : c.geo > 0.65 ? "Alerte géopolitique" : c.robot <= -0.6 ? "Robot en difficulté" : c.resultat < -0.15 ? "Sous pression" : c.resultat > 0.15 ? "Bonne journée" : "Calme"
/** Résumé de la situation : c'est lui qui pilote l'humeur du fonds. */
export function climat(scenario, maintenant = Date.now()) {
  const c = { resultat: 0, stress: 0.12, choc: 0, geo: 0, robot: 0, annonce: null, sorti: null, mouv: null, titre: "", raisons: [], simule: scenario !== "reel" }
  const s = scenario
  if (s === "reel") {
    const j = D.journal, r = D.robot
    if (j?.n) { c.resultat = borne((j.pct ?? 0) / 1.2); if (Math.abs(c.resultat) < 0.12) c.resultat = Math.sign(j.net) * 0.12; c.raisons.push(`Journal du jour : ${signe(j.net)} ${j.devise} sur ${j.n} trade${j.n > 1 ? "s" : ""}${j.pct != null ? ` (${signe(j.pct, 2)} %)` : ""}`) } else if (j) { c.resultat = borne((j.semainePct ?? 0) / 4) * 0.45; c.raisons.push(j.nSem ? `Pas de trade aujourd'hui, semaine à ${signe(j.semaine)} ${j.devise}` : "Pas de trade cette semaine") }
    if (j?.serie <= -3) { c.stress += 0.2; c.raisons.push(`${-j.serie} pertes d'affilée`) } if (j?.serie >= 3) c.raisons.push(`${j.serie} gains d'affilée`)
    if (j?.alerte) { c.stress += 0.4; c.raisons.push(`${j.alerte.nom} proche de sa limite de perte du jour`) }
    if (r?.configure) { c.robot = borne((r.rJour ?? 0) / 3 + (r.uplPct ?? 0) / 2); if (r.ddR != null && r.ddR < -8) c.robot = Math.min(c.robot, -0.5); if (r.halte || r.panne) { c.robot = -1; c.raisons.push(r.halte ? "Robot arrêté par le garde-fou" : "Courtier du robot injoignable") } else if (r.positions) c.raisons.push(`Robot : ${r.positions} position${r.positions > 1 ? "s" : ""}, ${signe(r.upl)} ${r.devise} latent`); if (r.erreurs) c.raisons.push(`Robot : ${r.erreurs} erreur${r.erreurs > 1 ? "s" : ""} en 24 h`) }
    let mx = 0; for (const q of D.cours ?? []) { const n = COURS[q.sym]?.[1]; if (!n || q.pct == null) continue; const k = Math.abs(q.pct) / n; if (k > mx) { mx = k; c.mouv = q } } c.choc = borne((mx - 1.3) / 1.6, 0, 1); if (c.mouv && c.choc > 0) c.raisons.push(`${maj(c.mouv.nom)} : ${signe(c.mouv.pct, 1)} %`)
    for (const e of D.agenda ?? []) { const m = (e.at - maintenant) / 6e4; if (e.impact === "high" && m > 0 && m <= 45 && (!c.annonce || e.at < c.annonce.at)) c.annonce = { nom: e.event, dev: e.currency, at: e.at, min: m }; if (e.impact === "high" && m <= 0 && m > -20) c.sorti = { nom: e.event, dev: e.currency, val: e.actual, prev: e.forecast, min: -m } }
    const g = D.gpr?.pct; const f = (D.news ?? []).filter((n) => n.fort && n.at && maintenant - n.at < 4 * 36e5).length; c.geo = borne((g != null ? Math.max(0, (g - 70) / 30) : 0) * 0.7 + Math.min(0.4, f * 0.08), 0, 1); if (g != null && g > 80) c.raisons.push(`Tension géopolitique plus haute que ${Math.round(g)} % des jours depuis 3 ans`)
  } else {
    if (s === "perte") { c.resultat = -1; c.stress = 0.7 } if (s === "gain") c.resultat = 1
    if (s === "annonce") { const at = (climat.t0 ??= maintenant + 5 * 6e4); c.annonce = { nom: "Emploi américain (NFP)", dev: "USD", at, min: (at - maintenant) / 6e4 }; if (c.annonce.min <= 0) { c.sorti = { nom: c.annonce.nom, dev: "USD", min: -c.annonce.min }; c.annonce = null; c.choc = 0.9 } }
    if (s === "choc") { c.choc = 1; c.stress = 0.5; c.mouv = { sym: "NAS100", nom: "le Nasdaq", pct: -3.4 } } if (s === "geo") { c.geo = 1; c.choc = 0.45; c.mouv = { sym: "USOIL", nom: "le pétrole", pct: 5.2 } } if (s === "robot") { c.robot = -1; c.resultat = -0.35; c.stress = 0.4 }
    c.raisons.push("Scénario simulé : rien ici ne vient de tes comptes")
  }
  if (s !== "annonce") climat.t0 = undefined
  if (c.annonce) c.raisons.unshift(`${c.annonce.nom} (${c.annonce.dev}) dans ${Math.max(1, Math.round(c.annonce.min))} min`); if (c.sorti) c.raisons.unshift(`${c.sorti.nom} vient de sortir${c.sorti.val ? ` : ${c.sorti.val}` : ""}`)
  c.stress = borne(c.stress + Math.max(0, -c.resultat) * 0.5 + c.choc * 0.35 + c.geo * 0.2 + Math.max(0, -c.robot) * 0.3 + (c.annonce ? 0.25 : 0), 0, 1)
  c.titre = titre(c)
  return c
}
export const signe = (v, d = 0) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })}`)
export const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1)
