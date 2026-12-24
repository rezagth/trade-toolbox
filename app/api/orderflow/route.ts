import { NextResponse } from "next/server"
import { getSessionUserId } from "@/lib/auth"
import { getBars } from "@/lib/terminal/market"
import { MARCHES } from "@/lib/orderflow/marches"

export const dynamic = "force-dynamic"
export const maxDuration = 60

/**
 * Bougies d'une minute des contrats à terme du CME (Yahoo, différées d'une dizaine de minutes) : elles portent le vrai
 * volume du marché, que les flux gratuits en direct ne donnent pas. ?s=NAS100, ou sans paramètre : derniers prix de tous.
 */
export async function GET(req: Request) {
  if (!(await getSessionUserId())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const s = new URL(req.url).searchParams.get("s")
  const lit = async (m: (typeof MARCHES)[number]) => {
    if (!m.cme) return null
    const r = await getBars(m.cme, "1m"); if (r.source !== "yahoo" || !r.bars.length) return { erreur: r.error ?? "Volume du CME indisponible", b: [] }
    // Le yen à terme cote en dollars par yen : on l'inverse pour parler en USD/JPY
    const i = (x: number) => (m.inverse ? 1 / x : x)
    return { erreur: null, b: r.bars.filter((x) => x.l > 0).map((x) => [x.t, i(x.o), m.inverse ? i(x.l) : x.h, m.inverse ? i(x.h) : x.l, i(x.c), x.v]) }
  }
  if (s) {
    const m = MARCHES.find((x) => x.id === s); if (!m) return NextResponse.json({ error: "Marché inconnu" }, { status: 400 })
    const r = await lit(m); return NextResponse.json({ contrat: m.cmeNom ?? null, bougies: r?.b ?? [], erreur: r?.erreur ?? null })
  }
  const l = await Promise.all(MARCHES.map(async (m) => [m.id, (await lit(m).catch(() => null))?.b.at(-1)?.[4] ?? null] as const))
  return NextResponse.json({ prix: Object.fromEntries(l.filter((x) => x[1] != null)) })
}
