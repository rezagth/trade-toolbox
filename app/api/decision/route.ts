import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { frein, symbole, verifie, type Decision } from "@/lib/decision/calc"
import { actualise, cale, comptesPour, contexteMarche, efface, etatFrein, ID, lireReglages, lireTout, lireUn, metLot, metReglages, nouvelId, range } from "@/lib/decision/serveur"
import { resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"
export const maxDuration = 60
const non = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s })

/** ?comptes=XAUUSD&prix=4300 : comptes et valeur d'un lot. ?ctx=XAUUSD : contexte de marché d'un symbole. ?etat=1 : frein du jour et trades en cours. Sinon : toutes les décisions. */
export async function GET(req: Request) {
  const u = await getSessionUserId(); if (!u) return non("Non authentifié", 401)
  const q = new URL(req.url).searchParams
  try {
    if (q.get("ctx")) { const s = resolveSymbol(symbole(q.get("ctx")!)); return s ? NextResponse.json({ sym: s.symbol, ...(await contexteMarche(s.symbol, Date.now())) }) : non("Symbole inconnu") }
    if (q.get("comptes")) { const s = resolveSymbol(symbole(q.get("comptes")!)), p = Number(q.get("prix")); return s ? NextResponse.json(await comptesPour(u, s.symbol, p > 0 ? p : null)) : non("Symbole inconnu") }
    if (q.get("etat")) return NextResponse.json(await etatFrein(u))
    const [D, reglages] = await Promise.all([lireTout(u), lireReglages(u)]), a = await actualise(u, D)
    return NextResponse.json({ decisions: a.decisions, reglages, frein: frein(a.decisions, a.trades, reglages, Date.now()) })
  } catch (e) { return non((e as Error).message || "Erreur", 500) }
}

const Prix = z.number().finite().positive(), Id = z.string().regex(ID)
const Creer = z.object({ sym: z.string().min(1).max(20), sens: z.enum(["long", "short"]), choix: z.enum(["pris", "refuse"]), prix: Prix, stop: Prix, cible: Prix, setup: z.string().trim().max(60).nullish(), outre: z.boolean().default(false), of: z.object({ etat: z.enum(["confirme", "contre", "neutre", "absent"]), phrase: z.string().max(240).nullable() }) })

export async function POST(req: Request) {
  const u = await getSessionUserId(); if (!u) return non("Non authentifié", 401)
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
  try {
    switch (b?.action) {
      case "creer": {
        const x = Creer.parse(b), s = resolveSymbol(symbole(x.sym)); if (!s) return non("Symbole inconnu")
        const err = verifie(x); if (err) return non(err)
        const at = Date.now(), m = await contexteMarche(s.symbol, at)
        const d: Decision = { id: nouvelId(at), at, sym: s.symbol, sens: x.sens, choix: x.choix, prix: x.prix, stop: x.stop, cible: x.cible, raison: null, setup: x.setup || null, note: null, outre: x.choix === "pris" && x.outre, ctx: { ...cale(m.ctx, x.prix, m.prix), of: x.of }, issue: null, reel: null, tradeId: null }
        await range(u, d); return NextResponse.json({ decision: d })
      }
      case "modifier": {
        const x = z.object({ id: Id, raison: z.string().max(60).nullish(), note: z.string().max(1000).nullish(), r: z.number().finite().min(-20).max(100).nullish() }).parse(b), d = await lireUn(u, x.id); if (!d) return non("Décision introuvable", 404)
        if (x.raison !== undefined) d.raison = x.raison
        if (x.note !== undefined) d.note = x.note
        if (x.r !== undefined) d.reel = x.r == null ? null : { r: x.r, at: Date.now(), source: "saisi" }
        await range(u, d); return NextResponse.json({ decision: d })
      }
      case "lot": { const x = z.object({ compte: z.string().min(1).max(60), sym: z.string().min(1).max(20), v: z.number().finite().min(0).max(10_000_000).nullable() }).parse(b), s = resolveSymbol(symbole(x.sym)); if (!s) return non("Symbole inconnu"); await metLot(u, x.compte, s.symbol, x.v || null); return NextResponse.json({ ok: true }) }
      case "supprimer": return NextResponse.json({ ok: (await efface(u, Id.parse(b.id))).count === 1 })
      case "reglages": { const r = z.object({ pertes: z.number().int().min(1).max(10), maxJour: z.number().int().min(1).max(50), actif: z.boolean() }).parse(b.reglages); await metReglages(u, r); return NextResponse.json({ reglages: r }) }
      default: return non("Action inconnue")
    }
  } catch (e) { return e instanceof z.ZodError ? non("Données invalides") : non((e as Error).message || "Erreur", 500) }
}
