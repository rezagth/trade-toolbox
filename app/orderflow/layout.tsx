import type { Metadata, Viewport } from "next"
import "./orderflow.css"

export const metadata: Metadata = {
  title: "Order Flow · Trade Toolbox",
  description: "Order flow en direct sur les indices, l'or et le forex : footprint, carnet, heatmap, CVD, gamma, liquidité et absorption.",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#070809" }

export default function OrderFlowLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
