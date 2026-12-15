"use client"

import { activeOffset, cfdOffset } from "@/lib/terminal/cfd-calc"
import { useTerminal } from "@/lib/terminal/store"
import { fmt, fmtSigned } from "./ui"

/** Prix affichés en prix CFD du courtier quand l'écart est réglé (sinon prix du contrat à terme). */
export function useCfd(symbol: string) {
  const e = useTerminal((s) => s.cfd[symbol])
  const off = activeOffset(e)
  return { off, px: (v: number) => (off == null ? v : v + off) }
}

/** Petit bouton « CFD » : saisir le prix TradeLocker du moment pour régler l'écart. */
export function CfdChip({ symbol, label, price, decimals }: { symbol: string; label: string; price: number | null; decimals: number }) {
  const { off } = useCfd(symbol)
  const setCfd = useTerminal((s) => s.setCfd)
  return (
    <button className="t-btn" style={{ padding: "0 6px", fontSize: 10.5, lineHeight: "17px", borderColor: off == null ? "var(--t-amber)" : undefined, color: off == null ? "var(--t-amber)" : "var(--t-muted)" }}
      title={off == null
        ? `Prix affichés = contrat à terme. Clique et saisis le prix ${label} de TradeLocker à l'instant : tous les niveaux seront affichés en prix CFD pendant 20 h.`
        : `Niveaux affichés en prix CFD (écart ${fmtSigned(off, decimals)}). Clique pour le régler à nouveau.`}
      onClick={(e) => {
        e.stopPropagation()
        if (price == null) return
        const raw = prompt(`Prix ${label} sur TradeLocker maintenant (le terminal affiche ${fmt(price, decimals)}) :\n(vide = revenir au prix du contrat à terme)`)
        if (raw == null) return
        if (!raw.trim()) { setCfd(symbol, null); return }
        const o = cfdOffset(Number(raw.replace(/\s/g, "").replace(",", ".")), price)
        if (o == null) { alert("Prix refusé : plus de 3 % d'écart avec le contrat à terme. Vérifie le marché et le chiffre."); return }
        setCfd(symbol, o)
      }}>{off == null ? "CFD ?" : `CFD ${fmtSigned(off, decimals)}`}</button>
  )
}
