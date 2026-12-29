/** Contrôle qualité, révisions et recherche dans toutes les bases (purs, testés). */
export type Pt = { date: string; value: number }
const J = 86_400_000
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0 }

/** Trous, valeurs aberrantes (écart à la médiane, robuste), doublons, valeurs figées et fraîcheur d'une série. */
export function controle(s: Pt[], now = Date.now()) {
  if (s.length < 10) return null
  const pas = s.slice(1).map((p, i) => (Date.parse(p.date) - Date.parse(s[i].date)) / J), usuel = med(pas), trous = pas.flatMap((d, i) => (d > Math.max(5, usuel * 3) ? [{ de: s[i].date, a: s[i + 1].date, jours: Math.round(d) }] : []))
  const v = s.slice(1).map((p, i) => p.value - s[i].value), m = med(v), mad = med(v.map((x) => Math.abs(x - m))) * 1.4826, aberrantes = mad ? v.flatMap((x, i) => (Math.abs(x - m) / mad > 8 ? [{ date: s[i + 1].date, value: s[i + 1].value, z: (x - m) / mad }] : [])) : []
  let fige = 0, c = 0; for (let i = 1; i < s.length; i++) { c = s[i].value === s[i - 1].value ? c + 1 : 0; fige = Math.max(fige, c) }
  const age = (now - Date.parse(s.at(-1)!.date)) / J, retard = age > Math.max(7, usuel * 3 + 45 * (usuel > 20 ? 1 : 0)), doublons = s.length - new Set(s.map((p) => p.date)).size
  const note = Math.max(0, 100 - Math.min(30, trous.length * 5) - Math.min(20, (aberrantes.length / s.length) * 1000) - (retard ? 25 : 0) - (doublons ? 15 : 0) - (fige > 15 && usuel < 5 ? 10 : 0))
  return { n: s.length, debut: s[0].date, fin: s.at(-1)!.date, frequence: usuel <= 1.5 ? "quotidienne" : usuel <= 8 ? "hebdomadaire" : usuel <= 32 ? "mensuelle" : usuel <= 95 ? "trimestrielle" : "annuelle", trous: trous.slice(-5), nTrous: trous.length, aberrantes: aberrantes.slice(-5), nAberrantes: aberrantes.length, fige, age: Math.round(age), retard, doublons, note: Math.round(note) }
}
/** Écart entre deux fournisseurs aux mêmes dates. */
export function compare(a: Pt[], b: Pt[]) {
  const B = new Map(b.map((p) => [p.date, p.value])), d = a.flatMap((p) => { const y = B.get(p.date); return y ? [{ date: p.date, pct: (p.value / y - 1) * 100 }] : [] })
  return d.length < 5 ? null : { n: d.length, median: med(d.map((x) => Math.abs(x.pct))), pire: d.reduce((m, x) => (Math.abs(x.pct) > Math.abs(m.pct) ? x : m)) }
}
/** Chiffre connu à l'époque face au chiffre d'aujourd'hui, période par période. */
export function revisions(epoque: Pt[], auj: Pt[]) {
  const N = new Map(auj.map((p) => [p.date, p.value])), l = epoque.flatMap((p) => { const n = N.get(p.date); return n == null ? [] : [{ date: p.date, alors: p.value, maintenant: n, ecart: n - p.value }] })
  return { lignes: l, revises: l.filter((x) => Math.abs(x.ecart) > 1e-9).length, moyen: l.length ? l.reduce((a, x) => a + Math.abs(x.ecart / (x.alors || 1)), 0) / l.length * 100 : null }
}

// ─── Recherche ──────────────────────────────────────────────────────────────
export type Doc = { id: string; type: "Écran" | "Étude" | "Actualité" | "Série" | "Pays" | "Prédiction"; titre: string; texte: string; source: string; date?: string | null; url?: string; cmd?: string }
/** Fiabilité de la source : officielle, presse reconnue, marché de paris, autre. */
export const qualite = (d: Doc) => (/fed|bce|banque d|bri|fred|fmi|banque mondiale|terminal|sec/i.test(d.source) && d.type !== "Actualité" ? 3 : d.type === "Actualité" ? (/bbc|reuters|cnbc|ap news|apnews|financial|marketwatch|bloomberg|communiqué|discours/i.test(d.source) ? 2 : 1) : d.type === "Prédiction" ? 1 : 2)
const plat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
const VIDES = new Set("le la les un une des de du d l et ou est sont que qui quoi quel quelle quels quelles pourquoi comment dans sur pour par avec au aux ce cette ces en a il elle on se sa son ses the of and to in is are for on what why how".split(" "))
/** Les textes sont souvent en anglais : les mots français les plus utiles sont doublés. */
const FR_EN: Record<string, string[]> = { inflation: ["prices"], taux: ["rate", "rates", "yield"], or: ["gold"], petrole: ["oil", "crude"], dollar: ["usd"], chomage: ["unemployment"], emploi: ["employment", "jobs", "labor"], croissance: ["growth", "gdp"], baisse: ["cut", "cuts", "falls"], hausse: ["hike", "rises"], guerre: ["war", "strikes"], douane: ["tariff", "tariffs"], tarifs: ["tariff", "tariffs"], chine: ["china", "chinese"], japon: ["japan", "yen"], allemagne: ["germany", "german"], etatsunis: ["united", "states"], dette: ["debt"], banque: ["bank"], banques: ["banks"], recession: ["recession"], credit: ["credit"], actions: ["stocks", "equity"], risque: ["risk"], election: ["election"], elections: ["election"], energie: ["energy"], cuivre: ["copper"], ble: ["wheat"], gaz: ["gas"], fed: ["fomc"], bce: ["ecb"], iran: ["hormuz"] }
export const mots = (s: string) => plat(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !VIDES.has(w))
const base = (w: string) => (w.length > 4 ? w.replace(/(es|s)$/, "") : w)
/** Classement BM25 : mots rares et titre pèsent plus ; à score proche, la source officielle et le texte récent passent devant. */
export function cherche(docs: Doc[], q: string, n = 25, now = Date.now()) {
  const Q = [...new Set(mots(q).flatMap((w) => [[base(w), 1] as const, ...(FR_EN[w] ?? []).map((x) => [base(x), 0.7] as const)]).map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x) as [string, number])
  if (!Q.length) return []
  const T = docs.map((d) => [...mots(d.titre), ...mots(d.titre), ...mots(d.titre), ...mots(d.texte)].map(base)), L = T.reduce((a, t) => a + t.length, 0) / (T.length || 1), df = new Map(Q.map(([w]) => [w, T.filter((t) => t.includes(w)).length]))
  return docs.map((d, i) => { let s = 0; for (const [w, p] of Q) { const f = T[i].filter((x) => x === w).length; if (f) s += p * Math.log(1 + (docs.length - df.get(w)! + 0.5) / (df.get(w)! + 0.5)) * ((f * 2.2) / (f + 1.2 * (0.25 + (0.75 * T[i].length) / L))) } const q2 = qualite(d), age = d.date ? (now - Date.parse(d.date)) / J : null; return { ...d, score: s * (0.9 + q2 * 0.05) * (age == null ? 1 : 0.85 + 0.15 * Math.exp(-Math.max(0, age) / 60)), qualite: q2 } }).filter((d) => d.score > 0).sort((a, b) => b.score - a.score).slice(0, n)
}
