"use client"
import { useEffect, useRef, useState } from "react"
import type { Moteur } from "@/lib/orderflow/moteur"

/** Couleurs du canevas (les mêmes que dans orderflow.css). */
export const C = { fond: "#070809", panneau: "#0b0d10", ligne: "#1a1e24", grille: "#12151a", texte: "#e6e9ee", doux: "#8f98a5", faible: "#5d6673", achat: "#2fd48a", vente: "#ff5f6b", bleu: "#5aa9ff", ambre: "#f0b44c", gamma: "#9d8cff", gammaNeg: "#ff9f5a", blanc: "#d5dce6" }
export const MONO = "var(--font-geist-mono), ui-monospace, Menlo, monospace"
let police = ""
/** Un canevas ne comprend pas les variables CSS : on lit la vraie police une fois. */
export function mono(px: number, gras = 500) { if (!police && typeof document !== "undefined") police = getComputedStyle(document.body).getPropertyValue("--font-geist-mono") || "ui-monospace, Menlo"; return `${gras} ${px}px ${police}, monospace` }

/** Redessine un panneau quelques fois par seconde, seulement si le moteur a bougé et que la page est visible. */
export function useTic(m: Moteur, ms = 350) {
  const [, f] = useState(0), v = useRef(-1)
  useEffect(() => { v.current = -1; const i = setInterval(() => { if (!document.hidden && m.version !== v.current) { v.current = m.version; f((x) => x + 1) } }, ms); return () => clearInterval(i) }, [m, ms])
}

/** Canevas à la taille de son panneau ; `dessine` est appelée au plus `ips` fois par seconde. */
export function Toile({ dessine, ips = 12, className, label, ...p }: { dessine: (g: CanvasRenderingContext2D, w: number, h: number) => void; ips?: number; label: string } & Omit<React.CanvasHTMLAttributes<HTMLCanvasElement>, "label">) {
  const ref = useRef<HTMLCanvasElement>(null), d = useRef(dessine)
  d.current = dessine
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!; let raf = 0, der = 0, w = 0, h = 0
    const taille = () => { const r = c.parentElement!.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 2); w = Math.max(1, Math.floor(r.width)); h = Math.max(1, Math.floor(r.height)); c.width = w * k; c.height = h * k; c.style.width = `${w}px`; c.style.height = `${h}px`; g.setTransform(k, 0, 0, k, 0, 0); der = 0 }
    const o = new ResizeObserver(taille); o.observe(c.parentElement!); taille()
    const tour = (t: number) => { raf = requestAnimationFrame(tour); if (t - der < 1000 / ips || document.hidden || w < 20 || h < 20) return; der = t; d.current(g, w, h) }
    raf = requestAnimationFrame(tour); return () => { cancelAnimationFrame(raf); o.disconnect() }
  }, [ips])
  return <canvas ref={ref} role="img" aria-label={label} className={className} {...p} />
}
export const heure = (t: number, s = false) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", ...(s ? { second: "2-digit" } : {}) })
export const garde = { lit<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? { ...(typeof d === "object" && !Array.isArray(d) ? d : {}), ...JSON.parse(v) } as T : d } catch { return d } }, met(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* plein */ } } }
