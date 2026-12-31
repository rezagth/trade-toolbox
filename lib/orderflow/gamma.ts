/** Gamma des options ramené au prix du marché suivi : murs, bascule, régime. */
type Plus = { vanna?: number; charm?: number; oiC?: number; oiP?: number; volC?: number; volP?: number; iv?: number | null }
export type LigneGex = { k: number; call: number; put: number; net: number } & Plus
export type LigneP = { p: number; net: number; call: number; put: number; vanna: number; charm: number; oiC: number; oiP: number; volC: number; volP: number; iv: number | null }
export type OptionsApi = {
  spot: number; asOf: string; origin?: string; proxy?: { cboe: string; label: string; inverse?: boolean }
  parEcheance?: { exp: string; days: number; total: number; callWall: number | null; putWall: number | null; flip: number | null; oi: number; vol: number; movePct: number | null; strikes: LigneGex[] }[]
  gex: { total: number; vanna?: number; charm?: number; callWall: number | null; putWall: number | null; flip: number | null; strikes: LigneGex[] }
  gexCourt?: OptionsApi["gex"]; maxPain?: { exp: string; strike: number | null } | null; iv30?: number | null
  next?: { exp: string; days: number; movePct: number | null } | null
}
/** Contrats ouverts par zone de prix, prêts à dessiner : `calls` et `puts` parient sur la hausse et la baisse du marché affiché. */
export type Paquet = { p: number; calls: number; puts: number }
/** Regroupe les prix d'exercice trop serrés pour être lus. Sans contrats ouverts publiés, on prend le volume du jour. */
export function paquets(g: Gamma, lo: number, hi: number, pas: number): { l: Paquet[]; quoi: "contrats ouverts" | "volume du jour" } {
  const v = g.lignes.filter((s) => s.p >= lo && s.p <= hi), oi = v.some((s) => s.oiC + s.oiP > 0), out: (Paquet & { n: number })[] = []
  for (const s of v) { const c = oi ? s.oiC : s.volC, q = oi ? s.oiP : s.volP, k = out[out.length - 1], calls = g.inverse ? q : c, puts = g.inverse ? c : q; if (k && s.p - k.p < pas) { k.p = (k.p * k.n + s.p) / (k.n + 1); k.n++; k.calls += calls; k.puts += puts } else out.push({ p: s.p, calls, puts, n: 1 }) }
  return { l: out.filter((x) => x.calls + x.puts > 0).map(({ p, calls, puts }) => ({ p, calls, puts })), quoi: oi ? "contrats ouverts" : "volume du jour" }
}
export type Gamma = {
  /** Options sur un actif qui bouge à l'opposé (yen) : ses puts sont des paris à la hausse ici. */
  inverse?: boolean
  asOf: number; ref: number; source: string; etiquette: string; total: number; court: number | null
  murHaut: number | null; murBas: number | null; bascule: number | null; douleur: number | null
  /** Amplitude attendue par les options jusqu'à la prochaine échéance. */
  attendu: { bas: number; haut: number; exp: string } | null
  vanna: number | null; charm: number | null
  lignes: LigneP[]; lignesCourt: LigneP[]
  echeances: { exp: string; jours: number; total: number; murHaut: number | null; murBas: number | null; bascule: number | null; oi: number; vol: number; mouvement: number | null; part: number; lignes: LigneP[] }[]
}

/**
 * `ref` : prix du marché suivi à l'heure du relevé des options. Les prix d'exercice (indice ou ETF) sont mis à la même échelle.
 * Pour un ETF de sens inverse (yen), un mur de calls du dessus devient un mur du dessous : les côtés sont échangés.
 */
export function gammaSurPrix(o: OptionsApi, ref: number): Gamma | null {
  if (!(o.spot > 0) || !(ref > 0) || !o.gex) return null
  const inv = !!o.proxy?.inverse, f = (k: number | null | undefined) => (k == null || !(k > 0) ? null : inv ? (ref * o.spot) / k : (ref * k) / o.spot)
  const L = (g: LigneGex[]) => g.map((s) => ({ p: f(s.k)!, net: s.net, call: s.call, put: s.put, vanna: s.vanna ?? 0, charm: s.charm ?? 0, oiC: s.oiC ?? 0, oiP: s.oiP ?? 0, volC: s.volC ?? 0, volP: s.volP ?? 0, iv: s.iv ?? null })).sort((a, b) => a.p - b.p)
  const m = o.next?.movePct, E = o.parEcheance ?? [], tot = E.reduce((a, e) => a + Math.abs(e.total), 0) || 1
  return {
    ...(inv ? { inverse: true } : {}), asOf: Date.parse(o.asOf), ref, source: o.origin ?? "Yahoo", etiquette: o.proxy?.label ?? "options", total: o.gex.total, court: o.gexCourt?.total ?? null,
    murHaut: f(inv ? o.gex.putWall : o.gex.callWall), murBas: f(inv ? o.gex.callWall : o.gex.putWall), bascule: f(o.gex.flip), douleur: f(o.maxPain?.strike),
    attendu: m && o.next ? { bas: ref * (1 - m), haut: ref * (1 + m), exp: o.next.exp } : null,
    vanna: o.gex.vanna ?? null, charm: o.gex.charm ?? null, lignes: L(o.gex.strikes), lignesCourt: L(o.gexCourt?.strikes ?? []),
    echeances: E.map((e) => ({ exp: e.exp, jours: e.days, total: e.total, murHaut: f(inv ? e.putWall : e.callWall), murBas: f(inv ? e.callWall : e.putWall), bascule: f(e.flip), oi: e.oi, vol: e.vol, mouvement: e.movePct, part: Math.abs(e.total) / tot, lignes: L(e.strikes) })),
  }
}

/** Le signe du gamma au moment du relevé, inversé si le prix a traversé la bascule depuis. */
export const regime = (g: Gamma, prix: number): "freine" | "accelere" => ((g.total >= 0) === (g.bascule == null || prix >= g.bascule === g.ref >= g.bascule) ? "freine" : "accelere")
