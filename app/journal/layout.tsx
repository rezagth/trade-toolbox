import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import "./journal.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

export const metadata: Metadata = {
  title: "Journal · Trade Toolbox",
  description: "Journal de trading : comptes prop firm et compte propre, setups, backtests, analyses par session, période et psychologie.",
  appleWebApp: { capable: true, title: "Journal", statusBarStyle: "black" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#120d12" }

export default function JournalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={geist.variable}>{children}</div>
}
