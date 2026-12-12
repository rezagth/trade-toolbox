import type { Metadata } from "next"
import "./terminal.css"

export const metadata: Metadata = { title: "Terminal · Trade Toolbox" }

export default function TerminalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
