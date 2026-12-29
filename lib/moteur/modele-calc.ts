/** Modèle d'entreprise à trois états et méthodes de valorisation (purs, testés). Montants dans la devise des comptes. */
import { rng } from "@/lib/terminal/quant-calc"

export type Base = { revenue: number; opMargin: number; tax: number; da: number; capex: number; sbc: number; cash: number; debt: number; equity: number; ppe: number; nwc: number; shares: number; price: number | null; ebitda: number }
export type Hyp = { ans: number; g1: number; g2: number; marge: number; impot: number; da: number; capex: number; bfr: number; sbc: number; dividende: number; rachats: number; emprunt: number; rf: number; beta: number; prime: number; kd: number; gT: number }
export type Annee = { an: number; ca: number; ebit: number; interets: number; net: number; da: number; capex: number; dBfr: number; fcff: number; fcfe: number; div: number; rachats: number; cash: number; ppe: number; nwc: number; dette: number; cp: number; autres: number; equilibre: number }
const lin = (a: number, b: number, i: number, n: number) => (n <= 1 ? b : a + ((b - a) * i) / (n - 1))

/** Compte de résultat, flux et bilan liés : la trésorerie boucle le bilan, `equilibre` doit rester nul. */
export function projette(b: Base, h: Hyp): Annee[] {
  let ca = b.revenue, cash = b.cash, ppe = b.ppe, nwc = b.nwc, dette = b.debt, cp = b.equity
  const autres = b.debt + b.equity - b.cash - b.ppe - b.nwc, out: Annee[] = []
  for (let i = 0; i < h.ans; i++) {
    const ca0 = ca; ca *= 1 + lin(h.g1, h.g2, i, h.ans)
    const ebit = ca * lin(b.opMargin, h.marge, i + 1, h.ans + 1), interets = dette * h.kd, avant = ebit - interets, net = avant - Math.max(0, avant) * h.impot, da = ca * h.da, capex = ca * h.capex, dBfr = (ca - ca0) * h.bfr, sbc = ca * h.sbc, emprunt = b.debt * h.emprunt
    const fcff = ebit - Math.max(0, ebit) * h.impot + da - capex - dBfr, fcfe = net + da - capex - dBfr + emprunt, div = Math.max(0, net) * h.dividende, rachats = Math.max(0, net) * h.rachats
    cash += net + da + sbc - capex - dBfr + emprunt - div - rachats; ppe += capex - da; nwc += dBfr; dette += emprunt; cp += net - div - rachats + sbc
    out.push({ an: i + 1, ca, ebit, interets, net, da, capex, dBfr, fcff, fcfe, div, rachats, cash, ppe, nwc, dette, cp, autres, equilibre: cash + ppe + nwc + autres - dette - cp })
  }
  return out
}
export function wacc(b: Base, h: Hyp) {
  const ke = h.rf + h.beta * h.prime, E = b.price ? b.price * b.shares : b.equity, V = E + b.debt || 1
  return { ke, wacc: (E / V) * ke + (b.debt / V) * h.kd * (1 - h.impot), poidsE: E / V }
}
/** Persistance de la rente au-delà de l'horizon dans le modèle du revenu résiduel. */
const OMEGA = 0.6
export function valorise(b: Base, h: Hyp, w0?: number) {
  const A = projette(b, h), { ke, wacc: w1 } = wacc(b, h), w = w0 ?? w1, n = A.length, z = A[n - 1], par = (v: number) => (b.shares > 0 && Number.isFinite(v) ? v / b.shares : null)
  const act = (f: (a: Annee) => number, r: number) => A.reduce((s, a) => s + f(a) / (1 + r) ** a.an, 0), fin = (v: number, r: number) => (r > h.gT ? (v * (1 + h.gT)) / (r - h.gT) / (1 + r) ** n : NaN)
  // Investissement terminal cohérent avec la croissance : amortissements et investissements s'équilibrent, plus le BFR de croissance
  const capexT = Math.max(z.capex, z.da * (1 + h.gT)), fcffT = z.ebit * (1 - h.impot) + z.da - capexT - z.ca * h.gT * h.bfr, vt = fin(fcffT, w), flux = act((a) => a.fcff, w), ev = flux + vt
  const fcfeT = z.net + z.da - capexT - z.ca * h.gT * h.bfr + z.dette * h.gT, fcfe = act((a) => a.fcfe, ke) + fin(fcfeT, ke) + b.cash
  const ddm = act((a) => a.div + a.rachats, ke) + (z.net * (1 + h.gT)) / ke / (1 + ke) ** n
  let cp = b.equity, ri = 0, der = 0; for (const a of A) { der = a.net - ke * cp; ri += der / (1 + ke) ** a.an; cp = a.cp }
  const residuel = b.equity + ri + (OMEGA * der) / (1 + ke - OMEGA) / (1 + ke) ** n
  return { annees: A, ke, wacc: w, ev, partTerminale: ev ? vt / ev : null, fcff: par(ev - b.debt + b.cash), fcfe: par(fcfe), ddm: par(ddm), residuel: par(residuel) }
}
export function sensibilite(b: Base, h: Hyp, k: "taux" | "exploitation") {
  const w = wacc(b, h).wacc
  if (k === "taux") { const L = [-0.01, -0.005, 0, 0.005, 0.01], C = [-0.01, -0.005, 0, 0.005, 0.01]; return { lignes: L.map((d) => w + d), colonnes: C.map((d) => h.gT + d), v: L.map((dw) => C.map((dg) => valorise(b, { ...h, gT: h.gT + dg }, w + dw).fcff)) } }
  const L = [-0.04, -0.02, 0, 0.02, 0.04], C = [-0.04, -0.02, 0, 0.02, 0.04]; return { lignes: L.map((d) => h.g1 + d), colonnes: C.map((d) => h.marge + d), v: L.map((dg) => C.map((dm) => valorise(b, { ...h, g1: h.g1 + dg, marge: h.marge + dm }).fcff)) }
}
export type Incert = { croissance: number; marge: number; wacc: number }
export function monteCarlo(b: Base, h: Hyp, s: Incert, n = 3000, graine = 3) {
  const g = rng(graine), N = () => Math.sqrt(-2 * Math.log(1 - g())) * Math.cos(2 * Math.PI * g()), w = wacc(b, h).wacc, v: number[] = []
  // Un coût du capital trop proche de la croissance finale ferait exploser la valeur : écart minimal de 2 points
  for (let i = 0; i < n; i++) { const a = N() * s.croissance, x = valorise(b, { ...h, g1: h.g1 + a, g2: h.g2 + a / 2, marge: h.marge + N() * s.marge }, Math.max(h.gT + 0.02, w + N() * s.wacc)).fcff; if (x != null) v.push(Math.max(0, x)) }
  v.sort((p, q) => p - q); const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))] ?? null
  return { p10: q(0.1), p25: q(0.25), p50: q(0.5), p75: q(0.75), p90: q(0.9), sousCote: b.price && v.length ? v.filter((x) => x > b.price!).length / v.length : null, v }
}
/** Rachat à effet de levier simplifié : dette remboursée avec les flux, revente au multiple d'entrée. */
export function lbo(b: Base, h: Hyp, x: { prime: number; levier: number; taux: number; ans: number }) {
  if (!b.price || !(b.ebitda > 0)) return null
  const A = projette(b, { ...h, ans: Math.max(x.ans, 2) }), ev = b.price * (1 + x.prime) * b.shares + b.debt - b.cash, m = ev / b.ebitda, dette0 = Math.min(ev * 0.9, x.levier * b.ebitda), mise = ev - dette0; let d = dette0
  for (const a of A.slice(0, x.ans)) { const net = a.ebit - d * x.taux; d = Math.max(0, d - (net - Math.max(0, net) * h.impot + a.da - a.capex - a.dBfr)) }
  const z = A[x.ans - 1], sortie = m * (z.ebit + z.da) - d, mult = sortie / mise
  return { ev, multiple: m, dette: dette0, mise, sortie, mult, tri: mult > 0 ? mult ** (1 / x.ans) - 1 : null, detteFin: d }
}
export type Segment = { nom: string; base: number; multiple: number }
export const sommeParties = (s: Segment[], b: Base) => (s.length && b.shares ? (s.reduce((a, x) => a + x.base * x.multiple, 0) - b.debt + b.cash) / b.shares : null)
export const mediane = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

const borne = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : a))
/** Hypothèses de départ tirées des comptes ; les trois scénarios ne sont que des points de départ à corriger. */
export function hypotheses(b: Base, x: { cagr: number | null; rf: number; beta: number | null; dividende: number; rachats: number }): Record<"prudent" | "central" | "optimiste", Hyp> {
  const g = borne(x.cagr ?? 0.05, -0.05, 0.25), c: Hyp = { ans: 10, g1: g, g2: 0.04, marge: borne(b.opMargin, 0.02, 0.6), impot: borne(b.tax, 0.1, 0.3), da: borne(b.da / b.revenue, 0, 0.3), capex: borne(b.capex / b.revenue, 0, 0.4), bfr: borne(b.nwc / b.revenue, -0.1, 0.3), sbc: borne(b.sbc / b.revenue, 0, 0.3), dividende: borne(x.dividende, 0, 0.9), rachats: borne(x.rachats, 0, 0.9), emprunt: 0, rf: x.rf, beta: borne(x.beta ?? 1, 0.4, 2.2), prime: 0.045, kd: x.rf + 0.015, gT: 0.025 }
  const s = c.dividende + c.rachats; if (s > 0.95) { c.dividende *= 0.95 / s; c.rachats *= 0.95 / s }
  return { central: c, prudent: { ...c, g1: g - 0.04, g2: 0.02, marge: Math.max(0.01, c.marge * 0.85), gT: 0.02 }, optimiste: { ...c, g1: g + 0.03, g2: 0.05, marge: Math.min(0.7, c.marge * 1.1), gT: 0.03 } }
}
