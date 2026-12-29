import { randomUUID } from "node:crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { getSessionUserId } from "@/lib/auth"
import { kvGet, kvPut } from "@/lib/terminal/kv"
import { isEquity, resolveSymbol } from "@/lib/terminal/symbols"

export const dynamic = "force-dynamic"

const n = z.number().finite()
const Hyp = z.object({ ans: n.int().min(3).max(10), g1: n, g2: n, marge: n, impot: n, da: n, capex: n, bfr: n, sbc: n, dividende: n, rachats: n, emprunt: n, rf: n, beta: n, prime: n, kd: n, gT: n })
const Corps = z.object({ symbol: z.string().min(1).max(12), nom: z.string().trim().min(1).max(80), note: z.string().max(1000).default(""), scenario: z.enum(["prudent", "central", "optimiste"]), hyp: Hyp, segments: z.array(z.object({ nom: z.string().max(60), base: n, multiple: n })).max(12).default([]), valeur: n.nullable(), prix: n.nullable(), exercice: z.string().max(10) })
export type Version = z.infer<typeof Corps> & { id: string; at: number }
const cle = (u: string, s: string) => `modele:${u}:${s}`
const sym = (s: string | null) => { const i = resolveSymbol(s ?? ""); return isEquity(i) ? i!.symbol : null }

/** Versions enregistrées d'un modèle, de la plus récente à la plus ancienne. Une version n'est jamais modifiée : on en crée une autre. */
export async function GET(req: Request) {
  const u = await getSessionUserId(); if (!u) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const s = sym(new URL(req.url).searchParams.get("s")); if (!s) return NextResponse.json({ error: "Symbole invalide" }, { status: 400 })
  return NextResponse.json((await kvGet<Version[]>(cle(u, s))) ?? [])
}
export async function POST(req: Request) {
  const u = await getSessionUserId(); if (!u) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const c = Corps.safeParse(await req.json().catch(() => null)), s = c.success ? sym(c.data.symbol) : null
  if (!c.success || !s) return NextResponse.json({ error: "Modèle incomplet ou invalide" }, { status: 400 })
  const v: Version = { ...c.data, symbol: s, id: randomUUID(), at: Date.now() }, l = [v, ...((await kvGet<Version[]>(cle(u, s))) ?? [])].slice(0, 40)
  try { await kvPut(cle(u, s), l) } catch { return NextResponse.json({ error: "Enregistrement impossible : base de données indisponible" }, { status: 503 }) }
  return NextResponse.json(l)
}
export async function DELETE(req: Request) {
  const u = await getSessionUserId(); if (!u) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const p = new URL(req.url).searchParams, s = sym(p.get("s")), id = p.get("id"); if (!s || !id) return NextResponse.json({ error: "Version inconnue" }, { status: 400 })
  const l = ((await kvGet<Version[]>(cle(u, s))) ?? []).filter((x) => x.id !== id)
  try { await kvPut(cle(u, s), l) } catch { return NextResponse.json({ error: "Suppression impossible" }, { status: 503 }) }
  return NextResponse.json(l)
}
