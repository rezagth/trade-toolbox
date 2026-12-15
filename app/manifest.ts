import type { MetadataRoute } from "next"

/** Terminal installable comme une application (plein écran, icône) depuis Chrome ou Edge : menu ⋮ → « Installer ». */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TTB Terminal",
    short_name: "Terminal",
    description: "Poste de séance, setup, alertes, macro et journal de trading.",
    start_url: "/terminal",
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
