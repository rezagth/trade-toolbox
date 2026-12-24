import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import "../terminal/terminal.css"
import "../terminal/kit.css"
import "../terminal/moderne.css"
import "./quant.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

export const metadata: Metadata = {
  title: "Quant · Trade Toolbox",
  description: "Robot, labo, atelier de backtest, portefeuille, risque et statistiques.",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#120d12" }

export default function QuantLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={geist.variable}>{children}</div>
}
