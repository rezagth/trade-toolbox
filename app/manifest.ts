import type { MetadataRoute } from "next"

/** Terminal installable comme une application (plein écran, icône) depuis Chrome ou Edge : menu ⋮ → « Installer ». */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trade OS",
    short_name: "Trade OS",
    description: "Bureau de trading : terminal, journal et outils.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
