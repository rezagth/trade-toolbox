import type { Metadata, Viewport } from "next"
import { Geist } from "next/font/google"
import { cookies } from "next/headers"
import { TradeOS } from "@/components/os/trade-os"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"
import "./os.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

export const metadata: Metadata = {
  title: "Trade OS",
  description: "Bureau de trading : terminal, journal et outils dans des fenêtres.",
}
export const viewport: Viewport = { themeColor: "#070a10" }

/** Le bureau : chaque app (terminal, journal…) s'ouvre dans une fenêtre. */
export default async function Home() {
  const nom = parseSessionValue((await cookies()).get(AUTH_COOKIE_NAME)?.value)?.username.split(/[@._\s-]/)[0] ?? ""
  return <div className={geist.variable}><TradeOS nom={nom ? nom[0].toUpperCase() + nom.slice(1) : null} /></div>
}
