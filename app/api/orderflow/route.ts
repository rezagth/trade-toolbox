import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { getBars, yahooM5Long } from "@/lib/terminal/market"
import { MARCHES } from "@/lib/orderflow/marches"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Bougies d'une minute des contrats à terme du CME (Yahoo, différées d'une dizaine de minutes) : elles portent le vrai
 * volume du marché, que les flux gratuits en direct ne donnent pas. ?s=NAS100, ou sans paramètre : derniers prix de tous.
 * &tf=5m (5 jours), 1h (3 mois) : contexte des setups ; 1d (2 ans) : zones du jour, de la semaine et du mois ; tf=60j : bougies de 5 minutes sur 60 jours, pour les rejouer.
 */
export async function GET(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const q = new URL(req.url).searchParams, s = q.get("s"), tf = q.get("tf")
  if (tf && !["5m", "1h", "60j", "1d"].includes(tf)) return NextResponse.json({ error: "Durée inconnue" }, { status: 400 })
  const lit = async (m: (typeof MARCHES)[number], tf: string | null = null) => {
    const cle = m.cme ?? (tf ? m.id : null); if (!cle) return null
    const r = tf === "60j" ? await yahooM5Long(cle).then((bars) => ({ source: "yahoo", bars, error: undefined }), (e: Error) => ({ source: null, bars: [], error: e.message })) : await getBars(cle, tf === "5m" || tf === "1h" || tf === "1d" ? tf : "1m"); if (r.source !== "yahoo" || !r.bars.length) return { erreur: r.error ?? "Volume du CME indisponible", b: [] }
    // Le yen à terme cote en dollars par yen : on l'inverse pour parler en USD/JPY
    const i = (x: number) => (m.inverse ? 1 / x : x)
    return { erreur: null, b: r.bars.filter((x) => x.l > 0).map((x) => [x.t, i(x.o), m.inverse ? i(x.l) : x.h, m.inverse ? i(x.h) : x.l, i(x.c), x.v]) }
  }
  if (s) {
    const m = MARCHES.find((x) => x.id === s); if (!m) return NextResponse.json({ error: "Marché inconnu" }, { status: 400 })
    const r = await lit(m, tf); return NextResponse.json({ contrat: m.cmeNom ?? null, bougies: r?.b ?? [], erreur: r?.erreur ?? null })
  }
  const l = await Promise.all(MARCHES.map(async (m) => [m.id, (await lit(m).catch(() => null))?.b.at(-1)?.[4] ?? null] as const))
  return NextResponse.json({ prix: Object.fromEntries(l.filter((x) => x[1] != null)) })
}
