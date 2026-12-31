/** Replay : refait vivre un marché à partir du footprint gardé sur cet ordinateur et des bougies. Le carnet passé n'existe pas. */
import type { Barre, Bougie } from "./calculs"
import { BASE, Moteur, type Signal } from "./moteur"

const PAS = BASE * 1000
export class Rejeu {
  m: Moteur; private k = 0; private h = 0; private points = 0
  readonly debut: number; readonly fin: number
  constructor(private src: Moteur, private barres: Barre[], private hist: Bougie[], private signaux: Signal[], depart?: number) {
    const a = [barres[0]?.t, hist[0]?.t].filter((x): x is number => x != null), z = [barres.at(-1)?.t, hist.at(-1)?.t].filter((x): x is number => x != null)
    this.debut = Math.min(...a) + 3_600_000 * 4; this.fin = Math.max(...z); this.m = this.neuf(); this.va(depart ?? Math.max(this.debut, this.fin - 4 * 3_600_000))
  }
  private neuf() { const m = new Moteur(this.src.m); m.long = this.src.long; this.k = this.h = this.points = 0; return m }
  /** Avance jusqu'à t ; en arrière, tout est reconstruit depuis le début. */
  va(t: number) {
    t = Math.max(this.debut, Math.min(this.fin, t)); if (this.m.horloge != null && t < this.m.horloge) this.m = this.neuf()
    const m = this.m; while (this.k < this.barres.length && this.barres[this.k].t + PAS <= t) m.pousseBarre(this.barres[this.k++]); while (this.h < this.hist.length && this.hist[this.h].t + 60_000 <= t) this.h++
    m.hist = this.hist.slice(0, this.h); m.long = { m5: this.src.long.m5.filter((b) => b.t + 300_000 <= t), h1: this.src.long.h1.filter((b) => b.t + 3_600_000 <= t), j: this.src.long.j?.filter((b) => b.t + 86_400_000 <= t) }; m.horloge = t
    if (t - this.points > 60_000) { this.points = t; m.majPoints(t) }
    // Les signaux d'époque, sans leur résultat : on ne montre pas la suite
    m.signaux = this.signaux.filter((s) => s.t <= t).slice(-400).map(({ r5: _a, r15: _b, r30: _c, ...s }) => s); m.version++; return m
  }
}
