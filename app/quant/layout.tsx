import type { Metadata, Viewport } from "next"
import "../terminal/terminal.css"
import "../terminal/kit.css"
import "./quant.css"

export const metadata: Metadata = {
  title: "Quant · Trade Toolbox",
  description: "Robot, labo, atelier de backtest, portefeuille, risque et statistiques.",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#0a0812" }

export default function QuantLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
