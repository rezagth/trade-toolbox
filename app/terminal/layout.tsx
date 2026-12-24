import type { Metadata, Viewport } from "next"
import "./terminal.css"
import "./kit.css"

export const metadata: Metadata = {
  title: "Terminal · Trade Toolbox",
  appleWebApp: { capable: true, title: "Terminal", statusBarStyle: "black" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
}
export const viewport: Viewport = { themeColor: "#000000" }

export default function TerminalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
