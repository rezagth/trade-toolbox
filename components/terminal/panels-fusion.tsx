"use client"
/** Écran VUE : la vue complète d'un marché, reliée à l'app Order Flow. */
import { useEffect, useRef, useState } from "react"
import { VueComplete } from "@/components/fusion/vue"
import { CANAL_MARCHE } from "@/lib/fusion/calc"
import { MARCHES } from "@/lib/orderflow/marches"
import { openApp } from "@/lib/os/bridge"
import type { Go } from "./panels-market"

const CLE = "ttb-vue-suivi"
export function FusionPanel({ symbol, go }: { symbol: string; go: Go }) {
  const [suivi, setSuivi] = useState(false), ref = useRef({ symbol, go }); ref.current = { symbol, go }
  useEffect(() => { try { setSuivi(localStorage.getItem(CLE) === "1") } catch { /* stockage indisponible */ } }, [])
  useEffect(() => { if (!suivi) return; let b: BroadcastChannel | null = null; try { b = new BroadcastChannel(CANAL_MARCHE); b.onmessage = (e) => { const m = String(e.data ?? ""); if (MARCHES.some((x) => x.id === m) && m !== ref.current.symbol) ref.current.go(m, "VUE") } } catch { /* ancien navigateur */ } return () => b?.close() }, [suivi])
  if (!symbol) return <p className="t-pad t-dim">Choisis un marché.</p>
  const ici = MARCHES.some((x) => x.id === symbol)
  return <VueComplete symbol={symbol} suivi={suivi} metSuivi={(v) => { setSuivi(v); try { localStorage.setItem(CLE, v ? "1" : "0") } catch { /* stockage indisponible */ } }} ouvrirNom={ici ? "Ouvrir dans Order Flow" : "Ouvrir Order Flow"} ouvrir={() => openApp("orderflow", ici ? `/orderflow?m=${symbol}` : "/orderflow", true)} />
}
