import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { dailyHistory, mapLimit } from "@/lib/terminal/market"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"
export const maxDuration = 120

/** Séances datées : le forex de Yahoo est daté de minuit à Londres (23 h UTC l'été), d'où le décalage de six heures. La séance en cours est écartée. */
function jours(bars: { t: number; o: number; h: number; l: number; c: number }[]) {
  const auj = new Date().toISOString().slice(0, 10), m = new Map<string, (string | number)[]>()
  for (const x of bars) { const d = new Date(x.t * 1000 + 6 * 3_600_000), k = d.toISOString().slice(0, 10); if (d.getUTCDay() % 6 !== 0 && k < auj) m.set(k, [k, x.o, x.h, x.l, x.c]) }
  return [...m.values()]
}

/** Historiques journaliers sur dix ans pour les calculs faits dans le navigateur : ?s=XAUUSD,NAS100 (20 au plus). Lecture seule. */
export async function GET(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const l = [...new Set((new URL(req.url).searchParams.get("s") ?? "").split(",").map((s) => resolveSymbol(s)?.symbol).filter((s): s is string => !!s))]
  if (!l.length || l.length > 20) return NextResponse.json({ error: "Entre 1 et 20 symboles" }, { status: 400 })
  const r = await mapLimit(l, 4, async (s) => { const d = await dailyHistory(s).catch((e) => ({ bars: [], source: null, error: (e as Error).message })); return [s, { source: d.source, erreur: d.error ?? null, b: jours(d.bars) }] as const })
  return NextResponse.json({ series: Object.fromEntries(r) })
}
