import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import "../journal/journal.css"
import "./invest.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

export const metadata: Metadata = { title: "Investissement", icons: { icon: "/icon-192.png", apple: "/icon-192.png" } }
export const viewport: Viewport = { themeColor: "#0a1213" }

export default function InvestLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={geist.variable}>{children}</div>
}
