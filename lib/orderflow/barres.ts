/** Autres façons de découper le marché : Heikin Ashi, range, renko, ticks, volume. Et bougies calées sur la séance (H4, D1). */
import { ajoute, debutSeance, fusionne, idx, nouvelleBarre, type Barre, type Bougie, type Trade } from "./calculs"

export type Style = "temps" | "heikin" | "range" | "renko" | "ticks" | "volume"
export const STYLES: Record<Style, [string, string]> = {
  temps: ["Temps", "Une bougie par durée"], heikin: ["Heikin Ashi", "Bougies lissées : la tendance se voit mieux, mais les prix affichés ne sont pas les vrais"],
  range: ["Range", "Une nouvelle bougie dès que le prix a parcouru une distance fixe"], renko: ["Renko", "Des briques de même taille : le bruit disparaît"],
  ticks: ["Ticks", "Une bougie par nombre de transactions"], volume: ["Volume", "Une bougie par volume échangé"],
}

export function heikin(bs: Bougie[]): Bougie[] {
  let o = 0, c = 0
  return bs.map((b, i) => { const hc = (b.o + b.h + b.l + b.c) / 4, ho = i ? (o + c) / 2 : (b.o + b.c) / 2; o = ho; c = hc; return { ...b, o: ho, c: hc, h: Math.max(b.h, ho, hc), l: Math.min(b.l, ho, hc) } })
}

const memoS = new Map<number, number>()
/** Début de séance, gardé en mémoire heure par heure. */
export function seance(t: number) { const k = Math.floor(t / 3_600_000); let s = memoS.get(k); if (s == null) { s = debutSeance(k * 3_600_000); if (memoS.size > 60_000) memoS.clear(); memoS.set(k, s) } return s }
/** H4 et journée comptées depuis 17 h à New York, comme chez les courtiers et sur TradingView pour le forex. */
export const caseDe = (t: number, T: number) => { if (T < 7200_000) return Math.floor(t / T) * T; const s = seance(t); return s + Math.floor((t - s) / T) * T }
export function regroupeSeance(bs: Bougie[], secondes: number): Bougie[] {
  const out: Bougie[] = [], T = secondes * 1000
  for (const b of bs) { const t = caseDe(b.t, T), k = out[out.length - 1]; if (!k || k.t !== t) out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, d: b.d }); else { if (b.h > k.h) k.h = b.h; if (b.l < k.l) k.l = b.l; k.c = b.c; k.v += b.v; k.d = k.d == null || b.d == null ? null : k.d + b.d } }
  return out
}

/** Barres qui ne dépendent pas de l'heure, construites transaction par transaction ; les petites barres du passé servent de repli. */
export class Decoupe {
  l: Barre[] = []
  /** Renko : bord de la dernière brique posée, et son sens. */
  private bord: number | null = null; private sens: 1 | -1 | 0 = 0
  constructor(public style: "range" | "renko" | "ticks" | "volume", public taille: number, private pas: number) {}
  private neuve(t: number, p: number) { const d = this.l[this.l.length - 1], b = nouvelleBarre(d && t <= d.t ? d.t + 1 : t, p); this.l.push(b); if (this.l.length > 4000) this.l.splice(0, 800); return b }
  trade(tr: Pick<Trade, "t" | "p" | "q" | "s">) {
    let b = this.l[this.l.length - 1] ?? this.neuve(tr.t, tr.p)
    if (this.style === "renko") return this.brique(tr)
    const plein = this.style === "ticks" ? b.n >= this.taille : this.style === "volume" ? b.v >= this.taille : Math.max(b.h, tr.p) - Math.min(b.l, tr.p) > this.taille + this.pas / 2
    if (plein && b.n) b = this.neuve(tr.t, tr.p)
    ajoute(b, tr, this.pas)
  }
  private brique(tr: Pick<Trade, "t" | "p" | "q" | "s">) {
    const T = this.taille; this.bord ??= Math.round(tr.p / T) * T
    for (let g = 0; g < 50; g++) {
      const e = tr.p - this.bord, besoin = (s: 1 | -1) => (this.sens && this.sens !== s ? 2 * T : T), s = e > 0 ? 1 : -1; if (Math.abs(e) < besoin(s) - 1e-9) break
      const b = this.l[this.l.length - 1], o = this.sens && this.sens !== s ? this.bord + s * T : this.bord; b.o = o; b.c = o + s * T; b.h = Math.max(b.o, b.c); b.l = Math.min(b.o, b.c); this.bord = b.c; this.sens = s; this.neuve(tr.t, this.bord)
    }
    const b = this.l[this.l.length - 1], o = b.n ? b.o : this.bord!; ajoute(b, tr, this.pas); b.o = o
  }
  /** Une petite barre du passé (15 s) : entière dans la barre en cours, sauf pour le range et le renko qui suivent son chemin. */
  barre(x: Barre) {
    if (this.style === "range" || this.style === "renko") {
      const ch = x.c >= x.o ? [x.o, x.l, x.h, x.c] : [x.o, x.h, x.l, x.c], N = 4
      // Le détail exact est perdu : le volume est réparti sur le chemin ouverture, extrêmes, clôture
      const cel = [...x.cel], part = Math.max(1, Math.ceil(cel.length / N))
      for (let k = 0; k < N; k++) { const a = ch[k]; this.trade({ t: x.t + k * 3000, p: a, q: 1e-9, s: 1 }); const b = this.l[this.l.length - 1]; for (const [i, c] of cel.slice(k * part, (k + 1) * part)) { const y = b.cel.get(i); if (y) { y[0] += c[0]; y[1] += c[1] } else b.cel.set(i, [c[0], c[1]]); b.v += c[0] + c[1]; b.d += c[1] - c[0]; b.dMax = Math.max(b.dMax, b.d); b.dMin = Math.min(b.dMin, b.d) } }
      return
    }
    let b = this.l[this.l.length - 1]; if (!b || (this.style === "ticks" ? b.n >= this.taille : b.v >= this.taille)) { b = this.neuve(x.t, x.o); b.h = x.h; b.l = x.l }
    fusionne(b, x)
  }
}

export function pasRond(x: number) { if (!(x > 0)) return 1; const e = 10 ** Math.floor(Math.log10(x)), f = x / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e }
/** Taille de départ d'après l'activité récente : environ une barre toutes les deux minutes. */
export function tailleAuto(style: Style, amplitude: number, pas: number, recentes: { v: number; n: number }[]): number {
  const m = (f: (b: { v: number; n: number }) => number) => { const l = recentes.map(f).filter((x) => x > 0).sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0 }
  if (style === "ticks") return Math.max(10, pasRond(m((b) => b.n) * 2 || 200)); if (style === "volume") return Math.max(1000, pasRond(m((b) => b.v) * 2 || 1e6))
  return Math.max(pas * 4, idx(pasRond(amplitude * 1.5), pas) * pas)
}

/** Moyenne mobile exponentielle. */
export function ema(v: number[], n: number): number[] { const k = 2 / (n + 1); let e = v[0] ?? 0; return v.map((x, i) => (e = i ? x * k + e * (1 - k) : x)) }
