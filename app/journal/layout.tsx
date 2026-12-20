import type { Metadata, Viewport } from "next"
import "./journal.css"

export const metadata: Metadata = {
  title: "Journal · Trade Toolbox",
  description: "Journal de trading : comptes prop firm et compte propre, setups, backtests, analyses par session, période et psychologie.",
  appleWebApp: { capable: true, title: "Journal", statusBarStyle: "black" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#08090b" }

export default function JournalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
