/**
 * Niveaux et structures de marché façon ICT/SMC, calculés sur des bougies (purs, utilisables côté client et serveur).
 * Les heures de séance sont celles de New York, référence de la méthode (fuseau géré par Intl, heure d'été comprise).
 */
import type { Bar } from "./indicators"

const nyFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" })

/** Date (AAAA-MM-JJ), heure décimale et jour de la semaine à New York pour un horodatage en secondes. */
export function nyParts(t: number) {
  const p = Object.fromEntries(nyFmt.formatToParts(new Date(t * 1000)).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) + Number(p.minute) / 60, weekday: p.weekday as string }
}

export type Level = { key: string; label: string; price: number }

const hiLo = (bs: Bar[]) => (bs.length ? { h: Math.max(...bs.map((b) => b.h)), l: Math.min(...bs.map((b) => b.l)) } : null)

/**
 * Niveaux du jour sur des bougies intraday : plus haut / bas de la veille (jour de New York), range d'Asie
 * (20 h – minuit à New York, veille au soir), ouverture de minuit à New York, ouverture et extrêmes de la semaine précédente.
 */
export function ictLevels(bars: Bar[]): Level[] {
  if (bars.length < 10) return []
  const parts = bars.map((b) => ({ b, ...nyParts(b.t) }))
  const days = [...new Set(parts.map((p) => p.day))]
  const today = days.at(-1)!, yesterday = days.at(-2)
  const out: Level[] = []
  const y = yesterday ? hiLo(parts.filter((p) => p.day === yesterday).map((p) => p.b)) : null
  if (y) out.push({ key: "PDH", label: "Plus haut veille", price: y.h }, { key: "PDL", label: "Plus bas veille", price: y.l })
  const asia = hiLo(parts.filter((p) => p.day === yesterday && p.hour >= 20).map((p) => p.b))
  if (asia) out.push({ key: "AH", label: "Haut Asie", price: asia.h }, { key: "AL", label: "Bas Asie", price: asia.l })
  const midnight = parts.find((p) => p.day === today && p.hour >= 0)
  if (midnight) out.push({ key: "MO", label: "Ouverture minuit NY", price: midnight.b.o })
  // Semaine : du dimanche soir au vendredi ; la semaine se repère au premier jour de cotation suivant un week-end.
  const weekStarts: number[] = []
  for (let i = 1; i < parts.length; i++) if (parts[i].b.t - parts[i - 1].b.t > 36 * 3600) weekStarts.push(i)
  const ws = weekStarts.at(-1)
  if (ws != null) {
    out.push({ key: "WO", label: "Ouverture semaine", price: parts[ws].b.o })
    const prevStart = weekStarts.at(-2) ?? 0
    const pw = hiLo(parts.slice(prevStart, ws).map((p) => p.b))
    if (pw && ws - prevStart > 20) out.push({ key: "PWH", label: "Plus haut semaine préc.", price: pw.h }, { key: "PWL", label: "Plus bas semaine préc.", price: pw.l })
  }
  return out
}

export type Fvg = { side: "haussier" | "baissier"; top: number; bottom: number; t: number; filled: boolean }

/**
 * Déséquilibres (FVG) : trou entre la mèche de la bougie i−2 et celle de la bougie i.
 * Un FVG est comblé quand le prix revient le traverser entièrement. Renvoie les plus récents non comblés.
 */
export function findFvgs(bars: Bar[], max = 4, minPct = 0.0003): Fvg[] {
  const out: Fvg[] = []
  for (let i = 2; i < bars.length; i++) {
    const a = bars[i - 2], c = bars[i]
    if (c.l > a.h && (c.l - a.h) / a.h >= minPct) out.push({ side: "haussier", top: c.l, bottom: a.h, t: bars[i - 1].t, filled: false })
    else if (c.h < a.l && (a.l - c.h) / a.l >= minPct) out.push({ side: "baissier", top: a.l, bottom: c.h, t: bars[i - 1].t, filled: false })
  }
  for (const g of out) {
    const after = bars.filter((b) => b.t > g.t + 1)
    // la bougie qui crée le FVG (i) ne compte pas : on part de i+1
    const rest = after.slice(1)
    g.filled = g.side === "haussier" ? rest.some((b) => b.l <= g.bottom) : rest.some((b) => b.h >= g.top)
  }
  return out.filter((g) => !g.filled).slice(-max)
}

export type Swing = { i: number; t: number; price: number; kind: "high" | "low" }
export type Break = { t: number; price: number; kind: "BOS" | "CHoCH"; dir: "haussier" | "baissier" }

/** Sommets et creux de swing : extrême sur `n` bougies de chaque côté. */
export function swings(bars: Bar[], n = 3): Swing[] {
  const out: Swing[] = []
  for (let i = n; i < bars.length - n; i++) {
    const w = bars.slice(i - n, i + n + 1)
    if (bars[i].h === Math.max(...w.map((b) => b.h))) out.push({ i, t: bars[i].t, price: bars[i].h, kind: "high" })
    if (bars[i].l === Math.min(...w.map((b) => b.l))) out.push({ i, t: bars[i].t, price: bars[i].l, kind: "low" })
  }
  return out
}

/**
 * Cassures de structure en clôture : au-dessus du dernier sommet (haussière) ou sous le dernier creux (baissière).
 * Une cassure dans le sens de la tendance précédente est un BOS, à contre-sens un CHoCH (changement de caractère).
 */
export function structureBreaks(bars: Bar[], n = 3): { breaks: Break[]; trend: "haussier" | "baissier" | null } {
  const sw = swings(bars, n)
  const breaks: Break[] = []
  let trend: "haussier" | "baissier" | null = null
  let lastHigh: Swing | null = null, lastLow: Swing | null = null
  let si = 0
  for (let i = 0; i < bars.length; i++) {
    while (si < sw.length && sw[si].i + n <= i) { if (sw[si].kind === "high") lastHigh = sw[si]; else lastLow = sw[si]; si++ }
    const b = bars[i]
    if (lastHigh && b.c > lastHigh.price) {
      breaks.push({ t: b.t, price: lastHigh.price, kind: trend === "baissier" ? "CHoCH" : "BOS", dir: "haussier" })
      trend = "haussier"; lastHigh = null
    } else if (lastLow && b.c < lastLow.price) {
      breaks.push({ t: b.t, price: lastLow.price, kind: trend === "haussier" ? "CHoCH" : "BOS", dir: "baissier" })
      trend = "baissier"; lastLow = null
    }
  }
  return { breaks, trend }
}

/** Ouverture des séances (heure de New York) pour repérer les killzones sur le graphique. */
export const SESSIONS = [
  { key: "Asie", start: 20, end: 24 },
  { key: "Londres", start: 2, end: 5 },
  { key: "New York", start: 7, end: 10 },
] as const

export function sessionStarts(bars: Bar[]): { t: number; label: string }[] {
  const out: { t: number; label: string }[] = []
  let prev: ReturnType<typeof nyParts> | null = null
  for (const b of bars) {
    const p = nyParts(b.t)
    for (const s of SESSIONS) if (p.hour >= s.start && p.hour < s.end && !(prev && prev.day === p.day && prev.hour >= s.start && prev.hour < s.end)) out.push({ t: b.t, label: s.key })
    prev = p
  }
  return out
}
