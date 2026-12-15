/**
 * Détecteur du setup de l'utilisateur (règles validées le 10/12/2026, identiques au moteur Python engine_v3.py) :
 *  1. Biais Daily par structure, valeur de la VEILLE (jour clôturé) : clôture au-dessus du dernier pivot haut → haussier.
 *  2. CRT H4 : bougie 1 = range ; bougie 2 balaie le bas (achat) ou le haut (vente) du range sans dépasser l'autre côté
 *     et CLÔTURE dans le range.
 *  3. La mèche de la bougie 2 touche un FVG H4 du même sens, formé avant elle et pas cassé en clôture.
 *  4. Pendant la bougie 3 : CISD M15 = clôture M15 au-delà de l'ouverture de la dernière série de bougies M15 contraires.
 *     Annulé si le prix dépasse l'extrême de la bougie 2 avant. Entrée à la clôture de cette bougie M15.
 *  5. Stop derrière l'extrême de la bougie 2 ; objectifs : milieu du range, autre côté du range, 2 × le risque.
 * Bougies Daily et H4 découpées à partir de 17 h à New York (heure d'été comprise). Fonctions pures, testées.
 */
import type { Bar } from "./indicators"

export type Dir = 1 | -1
type Candle = { key: number; t: number; tEnd: number; o: number; h: number; l: number; c: number; s: number; e: number }

const nyFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })

/** Secondes « heure locale de New York − 17 h » : le jour de trading commence à 0. */
export function nyShifted(t: number): number {
  const p = Object.fromEntries(nyFmt.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 1000 - 17 * 3600
}

/** Regroupe des bougies plus fines en bougies de `secs` secondes (86 400 = Daily, 14 400 = H4) alignées sur 17 h NY. */
export function groupCandles(bars: Bar[], secs: number, step: number): Candle[] {
  const out: Candle[] = []
  void step
  bars.forEach((b, i) => {
    const sh = nyShifted(b.t)
    const key = Math.floor(sh / secs)
    const last = out.at(-1)
    if (last && last.key === key) { last.h = Math.max(last.h, b.h); last.l = Math.min(last.l, b.l); last.c = b.c; last.e = i + 1 }
    // Fin de la bougie à l'horloge (et non à la dernière donnée reçue)
    else out.push({ key, t: b.t, tEnd: b.t + ((key + 1) * secs - sh), o: b.o, h: b.h, l: b.l, c: b.c, s: i, e: i + 1 })
  })
  return out
}

/** Pivots façon ta.pivothigh/low(n, n) : valeur portée par la bougie de CONFIRMATION (pivot + n). */
export function pivots(v: number[], n: number, high: boolean): (number | null)[] {
  const out: (number | null)[] = v.map(() => null)
  for (let c = n; c + n < v.length; c++) {
    const left = v.slice(c - n, c), right = v.slice(c + 1, c + n + 1)
    const ok = high ? v[c] > Math.max(...left) && v[c] >= Math.max(...right) : v[c] < Math.min(...left) && v[c] <= Math.min(...right)
    if (ok) out[c + n] = v[c]
  }
  return out
}

/** Tendance par structure à la clôture de chaque bougie : 1 haussier, −1 baissier, 0 inconnue. */
export function structureTrend(cs: { h: number; l: number; c: number }[], n = 3): number[] {
  const ph = pivots(cs.map((x) => x.h), n, true), pl = pivots(cs.map((x) => x.l), n, false)
  let trend = 0, lastPh: number | null = null, lastPl: number | null = null
  return cs.map((x, i) => {
    if (ph[i] != null) lastPh = ph[i]
    if (pl[i] != null) lastPl = pl[i]
    if (lastPh != null && x.c > lastPh) trend = 1
    else if (lastPl != null && x.c < lastPl) trend = -1
    return trend
  })
}

export type Zone = { bot: number; top: number; t: number }

/** FVG ouverts AVANT chaque bougie (comme le Python : un FVG haussier disparaît sur une clôture sous son bas). */
export function openFvgsBefore(cs: Candle[]): { bull: Zone[]; bear: Zone[] }[] {
  let bull: Zone[] = [], bear: Zone[] = []
  const out: { bull: Zone[]; bear: Zone[] }[] = []
  for (let k = 0; k < cs.length; k++) {
    out.push({ bull: [...bull], bear: [...bear] })
    const ck = cs[k].c
    bull = bull.filter((z) => ck >= z.bot).slice(-40)
    bear = bear.filter((z) => ck <= z.top).slice(-40)
    if (k >= 2 && cs[k].l > cs[k - 2].h) bull.push({ bot: cs[k - 2].h, top: cs[k].l, t: cs[k - 1].t })
    if (k >= 2 && cs[k].h < cs[k - 2].l) bear.push({ bot: cs[k].h, top: cs[k - 2].l, t: cs[k - 1].t })
  }
  return out
}

export type Signal = {
  dir: Dir
  /** Bougies H4 : range (1), balayage (2), fenêtre d'entrée (3). Horodatages en secondes. */
  c1: { t: number; h: number; l: number }
  c2: { t: number; h: number; l: number; c: number }
  c3: { t: number; tEnd: number }
  fvg: Zone
  extreme: number
  state: "attente" | "entree" | "annule" | "expire"
  cisdLevel: number | null
  entry: { t: number; price: number } | null
  stop: number
  targets: { mid: number; opposite: number; rr2: number | null }
  riskPts: number | null
}

/**
 * Tous les setups (CRT dans un FVG, dans le sens du biais) sur les bougies fournies.
 * `htf` : bougies fines (H1 ou M15) servant à construire le Daily et le H4 ; `ltf` : bougies M15.
 * `now` (secondes) sert à dire si la bougie 3 est encore en cours.
 */
export function findSetups(htf: Bar[], ltf: Bar[], now = Date.now() / 1000, htfStep = 3600): Signal[] {
  if (htf.length < 50 || ltf.length < 20) return []
  const D = groupCandles(htf, 86_400, htfStep)
  const H = groupCandles(htf, 14_400, htfStep)
  const L = ltf
  const dTrend = structureTrend(D, 3)
  const zones = openFvgsBefore(H)
  const out: Signal[] = []
  const against = (j: number, bull: boolean) => (bull ? L[j].c < L[j].o : L[j].c > L[j].o)
  const ltfIndexAt = (t: number) => { let lo = 0, hi = L.length; while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].t < t) lo = m + 1; else hi = m } return lo }

  for (let k = 1; k < H.length; k++) {
    const c1 = H[k - 1], c2 = H[k]
    if (c2.tEnd > now) continue // bougie 2 pas encore clôturée
    const rHi = c1.h, rLo = c1.l
    const bull = c2.l < rLo && c2.h <= rHi && rLo < c2.c && c2.c < rHi
    const bear = c2.h > rHi && c2.l >= rLo && rLo < c2.c && c2.c < rHi
    if (!bull && !bear) continue
    const dir: Dir = bull ? 1 : -1
    // Biais : tendance Daily de la veille du jour qui contient l'ouverture de la bougie 2
    const dayKey = Math.floor(nyShifted(c2.t) / 86_400)
    let pos = D.findIndex((d) => d.key >= dayKey)
    if (pos < 0) pos = D.length
    const bias = pos > 0 ? dTrend[pos - 1] : 0
    if (bias !== dir) continue
    const zs = bull ? zones[k].bull : zones[k].bear
    const fvg = bull ? zs.find((z) => c2.l <= z.top && c2.c >= z.bot) : zs.find((z) => c2.h >= z.bot && c2.c <= z.top)
    if (!fvg) continue
    const extreme = bull ? c2.l : c2.h
    // Bougie 3 = la bougie H4 suivante qui existe (après un week-end : celle de la réouverture), sinon l'horloge
    const next = H[k + 1]
    const c3Start = next ? next.t : c2.tEnd, c3End = next ? next.tEnd : c2.tEnd + 14_400
    const mid = (rHi + rLo) / 2, opposite = bull ? rHi : rLo
    const sig: Signal = {
      dir, c1: { t: c1.t, h: c1.h, l: c1.l }, c2: { t: c2.t, h: c2.h, l: c2.l, c: c2.c }, c3: { t: c3Start, tEnd: c3End }, fvg, extreme,
      state: "attente", cisdLevel: null, entry: null, stop: extreme, targets: { mid, opposite, rr2: null }, riskPts: null,
    }
    // Bougie M15 qui contient l'extrême de la bougie 2
    // Sans bougies M15 couvrant la bougie 2, le CISD ne peut pas être évalué : on ignore ce CRT
    if (!L.length || L[0].t > c2.t) continue
    const a = ltfIndexAt(c2.t), b = ltfIndexAt(c2.tEnd)
    if (b <= a) continue
    let jExt = a
    for (let j = a; j < b; j++) if (bull ? L[j].l < L[jExt].l : L[j].h > L[jExt].h) jExt = j
    // Niveau CISD initial : série « contre » qui contient ou précède l'extrême, sans remonter avant la bougie 1
    let j = jExt
    while (j > 0 && !against(j, bull) && L[j].t >= c1.t) j--
    let level: number | null = null
    if (against(j, bull)) { while (j - 1 >= 0 && against(j - 1, bull)) j--; level = L[j].o }
    let prevAgainst = against(jExt, bull)
    const c3First = b
    let state: Signal["state"] = "attente"
    for (let jj = jExt + 1; jj < L.length; jj++) {
      if (L[jj].t >= c3End) { state = "expire"; break }
      if (bull ? L[jj].l < extreme : L[jj].h > extreme) { state = "annule"; break }
      if (L[jj].t + 900 > now) break // bougie M15 en cours : pas encore clôturée
      if (against(jj, bull)) { if (!prevAgainst) level = L[jj].o; prevAgainst = true; continue }
      prevAgainst = false
      if (jj >= c3First - 1 && level != null && (bull ? L[jj].c > level : L[jj].c < level)) {
        state = "entree"
        sig.entry = { t: L[jj].t + 900, price: L[jj].c }
        break
      }
    }
    if (state === "attente" && now >= c3End && next) state = "expire"
    sig.state = state
    sig.cisdLevel = level
    if (sig.entry) {
      const risk = Math.abs(sig.entry.price - extreme)
      sig.riskPts = risk
      sig.targets.rr2 = sig.entry.price + dir * 2 * risk
      // Comme le backtest : une entrée déjà au-delà de l'objectif « autre côté » n'est pas un trade valide
      if (!(risk > 0) || !(bull ? sig.entry.price < opposite : sig.entry.price > opposite)) sig.state = "expire"
    }
    out.push(sig)
  }
  return out
}

export type MarketState = {
  bias: number
  /** FVG H4 ouvert le plus proche dans le sens du biais, et position du prix. */
  fvg: { zone: Zone; inside: boolean; distPts: number } | null
  /** Setup le plus récent encore utile (bougie 3 en cours, ou entrée dans les dernières 24 h). */
  setup: Signal | null
  recent: (Signal & { result: SignalResult | null })[]
  score: ReturnType<typeof scoreSignals>
  /** Tous les setups entrés avec leur résultat (pour les statistiques). */
  results: { t: number; dir: Dir; r: number }[]
  nextH4Close: number
  price: number | null
}

/** État du marché pour le poste de séance. */
export function marketState(htf: Bar[], ltf: Bar[], now = Date.now() / 1000, htfStep = 3600): MarketState {
  const D = groupCandles(htf, 86_400, htfStep)
  const H = groupCandles(htf, 14_400, htfStep)
  const dTrend = structureTrend(D, 3)
  // Biais du jour en cours = structure du dernier jour clôturé
  const todayKey = Math.floor(nyShifted(now) / 86_400)
  const closedDays = D.filter((d) => d.key < todayKey)
  const bias = closedDays.length ? dTrend[closedDays.length - 1] : 0
  const price = ltf.at(-1)?.c ?? htf.at(-1)?.c ?? null
  let fvg: MarketState["fvg"] = null
  if (H.length > 3 && price != null && bias !== 0) {
    const z = openFvgsBefore([...H, { ...H.at(-1)!, key: H.at(-1)!.key + 1 }]).at(-1)!
    const list = bias === 1 ? z.bull : z.bear
    // Haussier : zones sous le prix ou contenant le prix ; baissier : au-dessus
    const cand = list.map((zone) => {
      const inside = price >= zone.bot && price <= zone.top
      const dist = inside ? 0 : bias === 1 ? price - zone.top : zone.bot - price
      return { zone, inside, distPts: dist }
    }).filter((x) => x.distPts >= 0).sort((a, b) => a.distPts - b.distPts)
    fvg = cand[0] ?? null
  }
  const sigs = findSetups(htf, ltf, now, htfStep)
  const score = scoreSignals(sigs, ltf, now)
  const live = sigs.filter((s) => s.state === "attente" || (s.state === "entree" && s.entry && now - s.entry.t < 24 * 3600)).at(-1) ?? null
  const nowShift = nyShifted(now)
  const nextH4Close = now + (14_400 - (((nowShift % 14_400) + 14_400) % 14_400))
  const recent = sigs.slice(-8).reverse().map((x) => ({ ...x, result: resolveSignal(x, ltf, now) }))
  const results = sigs.flatMap((x) => { const r = x.entry ? resolveSignal(x, ltf, now) : null; return r && x.entry ? [{ t: x.entry.t, dir: x.dir, r: r.r }] : [] })
  return { bias, fvg, setup: live, recent, nextH4Close, price, score, results }
}

export type SignalResult = { r: number; exit: "objectif" | "stop" | "temps"; t: number }
/**
 * Résultat d'un setup entré, comme le backtest : objectif « autre côté du range », stop derrière la mèche 2,
 * sortie forcée à la fin de la bougie 5. Si stop et objectif sont touchés dans la même bougie M15 : stop (prudent).
 */
export function resolveSignal(s: Signal, ltf: Bar[], now = Date.now() / 1000): SignalResult | null {
  if (s.state !== "entree" || !s.entry) return null
  const risk = Math.abs(s.entry.price - s.extreme)
  if (!(risk > 0)) return null
  const tp = s.targets.opposite, end = s.c3.tEnd + 2 * 14_400
  let last: Bar | null = null
  for (const b of ltf) {
    if (b.t < s.entry.t) continue
    if (b.t >= end) break
    if (b.t + 900 > now) return null // trade encore ouvert
    last = b
    const stop = s.dir === 1 ? b.l <= s.extreme : b.h >= s.extreme
    const hit = s.dir === 1 ? b.h >= tp : b.l <= tp
    if (stop) return { r: -1, exit: "stop", t: b.t + 900 }
    if (hit) return { r: Math.abs(tp - s.entry.price) / risk, exit: "objectif", t: b.t + 900 }
  }
  if (!last || last.t + 900 < end - 900) return now >= end && last ? { r: ((last.c - s.entry.price) * s.dir) / risk, exit: "temps", t: last.t + 900 } : null
  return { r: ((last.c - s.entry.price) * s.dir) / risk, exit: "temps", t: last.t + 900 }
}

/** Score du détecteur sur une période : setups entrés et terminés, réussite, R moyen et total. */
export function scoreSignals(signals: Signal[], ltf: Bar[], now = Date.now() / 1000) {
  const res = signals.map((s) => resolveSignal(s, ltf, now)).filter((x): x is SignalResult => !!x)
  const total = res.reduce((a, b) => a + b.r, 0)
  return { n: res.length, wins: res.filter((x) => x.r > 0).length, avgR: res.length ? total / res.length : null, totalR: total, since: (ltf.length ? ltf[0].t : null) as number | null }
}
