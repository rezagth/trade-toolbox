/**
 * Exécution de la stratégie actions (IBS < 0,1 sur 99 actions US) sur le compte démo Capital.com — calculs purs, testés.
 * Les actions ne sont ouvertes chez Capital.com que pendant la séance de New York : le passage se fait juste avant la
 * clôture (15 h 30 → 15 h 58, heure de New York), sur la bougie du jour encore en cours. C'est l'approximation habituelle
 * de « l'achat à la clôture » de la recherche : la vraie clôture peut encore bouger de quelques centimes.
 */
import { atrN, type Day } from "./bot-calc"
import { STOCK_RULE } from "./stocks-paper-calc"

export const STOCK_EXEC_RISK_PCT = 0.05          // % du solde risqué par trade (choisi le 17/12/2026)
/** Quand la taille minimale de Capital.com fait risquer plus que prévu, elle est acceptée jusqu'à ce multiple du risque
 *  visé (décidé le 19/12/2026 : « sois moins restrictif ») ; au-delà, l'achat est ignoré. 3 × 0,05 % = 0,15 % au plus. */
export const STOCK_MAX_OVER = 3

/** Taille à passer : celle du risque visé, sinon la taille minimale si son risque reste sous STOCK_MAX_OVER × le visé. */
export function stockSize(sz: { size: number; riskAcct: number; tooSmall: boolean; minRisk: number } | null, minSize: number): { size: number; riskAcct: number; atMin: boolean } | null {
  if (!sz) return null
  if (!sz.tooSmall) return { size: sz.size, riskAcct: sz.riskAcct, atMin: false }
  return sz.minRisk <= sz.riskAcct * STOCK_MAX_OVER + 1e-9 ? { size: minSize, riskAcct: sz.minRisk, atMin: true } : null
}
export const STOCK_LABEL = "IBS actions"
export const STOCK_KIND = "ibs-stock"
export const STOCK_WINDOW = { from: 15 * 60 + 30, to: 15 * 60 + 58 } // minutes, heure de New York
export const MAX_HOLD_DAYS = 10
const R = STOCK_RULE as Extract<typeof STOCK_RULE, { kind: "ibs" }>
const IBS_TH = R.th, IBS_K = R.k

type Bar = { t: number; o: number; h: number; l: number; c: number }

const fmtNy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })

/** Date, minute et jour de la semaine à New York. */
export function nyClock(ms: number): { date: string; minutes: number; weekday: string } {
  const p = Object.fromEntries(fmtNy.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute), weekday: p.weekday }
}

/** Fenêtre du passage d'avant-clôture (jours de semaine ; un jour férié est écarté par le statut du marché chez le courtier). */
export function inStockWindow(ms: number): { ok: boolean; date: string; minutes: number } {
  const n = nyClock(ms)
  const weekday = !["Sat", "Sun"].includes(n.weekday)
  return { ok: weekday && n.minutes >= STOCK_WINDOW.from && n.minutes <= STOCK_WINDOW.to, date: n.date, minutes: n.minutes }
}

/** Bougies journalières → jours, en GARDANT la séance du jour en cours (sa « clôture » est le dernier cours). */
export function liveDays(bars: Bar[]): Day[] {
  const seen = new Set<string>()
  return bars
    .filter((b) => b.c > 0 && b.h >= b.l)
    .map((b) => ({ date: nyClock(b.t * 1000).date, o: b.o, h: b.h, l: b.l, c: b.c }))
    .reverse()
    .filter((d) => !seen.has(d.date) && seen.add(d.date)) // en cas de doublon, la dernière bougie reçue fait foi
    .reverse()
    .sort((a, z) => a.date.localeCompare(z.date))
}

/** Signal d'entrée du jour : IBS < 0,1 sur la bougie du jour, stop à 2 ATR(10) comme le modèle. */
export function entrySignal(days: Day[], today: string): { entry: number; stopDist: number; ibs: number } | null {
  if (days.length < 30) return null
  const last = days[days.length - 1]
  if (last.date !== today) return null
  const rg = last.h - last.l
  if (!(rg > 0)) return null
  const ibs = (last.c - last.l) / rg
  const atr = atrN(days, 10)[days.length - 1]
  if (!(ibs < IBS_TH) || !Number.isFinite(atr) || !(atr > 0)) return null
  return { entry: last.c, stopDist: IBS_K * atr, ibs }
}

/**
 * Sortie due aujourd'hui pour une position entrée le `entryDate` : clôture au-dessus du plus haut de la veille, ou
 * 10 séances écoulées (même règle que le modèle). Le stop, lui, est posé chez le courtier.
 */
export function exitDue(days: Day[], entryDate: string, today: string): "règle" | "10 jours" | null {
  const j = days.length - 1
  if (j < 1 || days[j].date !== today || today <= entryDate) return null
  if (days[j].c > days[j - 1].h) return "règle"
  const held = days.filter((d) => d.date > entryDate && d.date <= today).length
  return held >= MAX_HOLD_DAYS ? "10 jours" : null
}

/** Code du marché chez Capital.com : le ticker (BRK.B s'écrit BRK.B, à vérifier avec le bouton de contrôle). */
export const stockEpic = (symbol: string) => symbol
export const stockKey = (symbol: string, entryDate: string) => `${symbol}|${STOCK_LABEL}|${entryDate}`
export const keyParts = (key: string) => { const [symbol, , entryDate] = key.split("|"); return { symbol, entryDate } }
