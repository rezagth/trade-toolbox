"use client"

import { createContext, useContext } from "react"
import type { ThemeId } from "@/lib/terminal/store"

/**
 * Thème du terminal. « bloomberg » est le style d'origine (terminal.css, inchangé) ; « moderne » ajoute moderne.css, un autre
 * habillage (barre latérale, palette de commandes) et des graphiques interactifs. Les écrans sont les mêmes dans les deux.
 * Hors du terminal (app Quant), le contexte vaut « bloomberg » : les composants partagés gardent leur dessin d'origine.
 */
export const ThemeCtx = createContext<ThemeId>("bloomberg")
export const useModerne = () => useContext(ThemeCtx) === "moderne"

/** Couleurs des graphiques dessinés dans un canvas : ils ne lisent pas les variables CSS. */
export const TOILE = {
  bloomberg: {
    fond: "#0a0a0a", texte: "#8c8c8c", police: "ui-monospace, Menlo, monospace", grille: "#151515", bord: "#262626", hausse: "#31d17c", baisse: "#ff5252", volH: "rgba(49,209,124,.35)", volB: "rgba(255,82,82,.35)",
    rsi: "#d36bff", macd: "#4ea4ff", signal: "#ff9e1b", h70: "#5a2a2a", b30: "#1f4a33", pivot: "#ff9e1b",
    couches: { MM20: "#4ea4ff", MM50: "#ff9e1b", MM200: "#d36bff", EMA21: "#00d1c1", BOLL: "#777", VWAP: "#ffd84d", ICT: "#ff7ad9", FVG: "#7aa7ff", STRUCT: "#e8e8e8", SESS: "#9be15d" } as Record<string, string>,
  },
  moderne: {
    fond: "rgba(0,0,0,0)", texte: "#7d828e", police: "var(--font-geist), Inter, system-ui, sans-serif", grille: "rgba(255,255,255,.035)", bord: "rgba(255,255,255,.07)", hausse: "#25c78b", baisse: "#f4516c", volH: "rgba(37,199,139,.22)", volB: "rgba(244,81,108,.22)",
    rsi: "#8b7cf6", macd: "#5b8cff", signal: "#e0a03c", h70: "rgba(244,81,108,.4)", b30: "rgba(37,199,139,.4)", pivot: "#e0a03c",
    couches: { MM20: "#5b8cff", MM50: "#e0a03c", MM200: "#a78bfa", EMA21: "#2bb8a5", BOLL: "#646a78", VWAP: "#f2d06b", ICT: "#e06aa3", FVG: "#7fa6ff", STRUCT: "#dfe3ec", SESS: "#8fcf6a" } as Record<string, string>,
  },
} as const
export type Toile = (typeof TOILE)[ThemeId]

/** Rend une couleur CSS (variable comprise) sous la forme rgb(…) comprise par un canvas. */
export function couleurReelle(el: HTMLElement, c: string): string {
  const d = document.createElement("i"); d.style.color = c; d.style.display = "none"; el.appendChild(d)
  const v = getComputedStyle(d).color; d.remove(); return v
}
export const alpha = (rgb: string, a: number) => { const m = rgb.match(/[\d.]+/g); return m ? `rgba(${m[0]},${m[1]},${m[2]},${a})` : rgb }
