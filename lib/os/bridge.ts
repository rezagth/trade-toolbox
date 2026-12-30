/**
 * Pont entre les apps et le bureau Trade OS (/) : une app affichée dans une fenêtre du bureau demande au bureau
 * d'ouvrir une autre app au lieu de naviguer. Hors du bureau, on navigue normalement.
 */
export const OS_MESSAGE = "tradeos:open"
export const OS_APPS = ["terminal", "orderflow", "quant", "journal", "lot", "rachat", "immobilier", "patrimoine", "ville", "reglages"] as const
export type OsAppId = (typeof OS_APPS)[number]
/** Le rail et l'accueil montrent un pôle à la fois ; les apps sans pôle sont dans les deux. */
export const POLES = { trading: "Trading", investir: "Investir" } as const
export type Pole = keyof typeof POLES

/** true si la page tourne dans une fenêtre du bureau (iframe de même origine). */
export function inOs() {
  if (typeof window === "undefined") return false
  try { return window.self !== window.top && window.parent.location.origin === window.location.origin } catch { return false }
}

export function openApp(id: OsAppId, url: string, newTab = false) {
  if (inOs()) { window.parent.postMessage({ type: OS_MESSAGE, app: id, qs: new URL(url, window.location.origin).search }, window.location.origin); return }
  if (newTab) window.open(url, "_blank", "noopener")
  else window.location.href = url
}

/** Message reçu par le bureau : seulement de la même origine, une app connue et, au plus, des paramètres d'adresse simples (?go=BOT). */
export function readOsMessage(e: MessageEvent, origin: string): { app: OsAppId; qs: string } | null {
  if (e.origin !== origin) return null
  const d = e.data as { type?: unknown; app?: unknown; qs?: unknown } | null
  if (!d || d.type !== OS_MESSAGE || typeof d.app !== "string" || !(OS_APPS as readonly string[]).includes(d.app)) return null
  const qs = typeof d.qs === "string" && d.qs.length <= 120 && /^\?[\w=%&.\-]*$/.test(d.qs) ? d.qs : ""
  return { app: d.app as OsAppId, qs }
}

/** `img` : image posée par-dessus le dégradé, qui reste visible le temps du chargement. */
export const WALLPAPERS: Record<"montagnes" | "nuit" | "graphite" | "aube", { name: string; line: string | null; bg: string; img?: string }> = {
  montagnes: { name: "Montagnes", line: null, img: "/os/montagnes.webp", bg: "linear-gradient(180deg, #10141d 0%, #1a2130 38%, #0c1019 56%, #06080d 100%)" },
  nuit: { name: "Nuit", line: "#2fd48a", bg: "radial-gradient(1200px 700px at 20% 15%, #16314f 0%, rgba(22,49,79,0) 60%), radial-gradient(900px 600px at 85% 80%, #0e3a2e 0%, rgba(14,58,46,0) 55%), #070a10" },
  graphite: { name: "Graphite", line: "#8e95a1", bg: "radial-gradient(1100px 700px at 30% 20%, #2b2f38 0%, rgba(43,47,56,0) 60%), #0c0d10" },
  aube: { name: "Aube", line: "#ffb86b", bg: "radial-gradient(1100px 700px at 75% 10%, #4a2a1c 0%, rgba(74,42,28,0) 60%), radial-gradient(900px 600px at 10% 90%, #1d2550 0%, rgba(29,37,80,0) 55%), #0a0b12" },
}
export const fond = (id: WallId) => { const w = WALLPAPERS[id]; return w.img ? `url(${w.img}) center / cover no-repeat, ${w.bg}` : w.bg }
export type WallId = keyof typeof WALLPAPERS
/** Nouvelle clé avec le bureau « montagnes » : l'ancien choix enregistré était souvent le fond par défaut. */
export const WALL_KEY = "tradeos-wall-2"
export function readWall(): WallId {
  try { const w = localStorage.getItem(WALL_KEY); return w && w in WALLPAPERS ? (w as WallId) : "montagnes" } catch { return "montagnes" }
}
