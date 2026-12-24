import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import "./terminal.css"
import "./kit.css"
import "./moderne.css"

/** Police du thème moderne (chiffres tabulaires). Le style Bloomberg garde la sienne. */
const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

export const metadata: Metadata = {
  title: "Terminal · Trade Toolbox",
  appleWebApp: { capable: true, title: "Terminal", statusBarStyle: "black" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#000000" }

export default function TerminalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={geist.variable}>{children}</div>
}
