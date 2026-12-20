import type { Metadata, Viewport } from "next"
import { TradeOS } from "@/components/os/trade-os"
import "./os.css"

export const metadata: Metadata = {
  title: "Trade OS",
  description: "Bureau de trading : terminal, journal et outils dans des fenêtres.",
}
export const viewport: Viewport = { themeColor: "#070a10" }

/** Le bureau : chaque app (terminal, journal…) s'ouvre dans une fenêtre. */
export default function Home() {
  return <TradeOS />
}
