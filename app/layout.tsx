import type { Metadata, Viewport } from "next"
import { Space_Grotesk, Geist_Mono } from "next/font/google"
import Script from "next/script"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"

import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { HeaderNavbar } from "@/components/layout/header-navbar"
import { SidebarInset } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/toaster"

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
})

export const metadata: Metadata = {
  title: "SMC Setup Lab - Validation Smart Money Concept",
  description:
    "Validez vos setups de trading avec la méthode Smart Money Concept. Suivez cassures, SMT divergence, patterns, niveaux clés et gestion du risque.",
}

export const viewport: Viewport = {
  themeColor: "#080c14",
  width: "device-width",
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const stripExtensionAttrsScript = `
    (() => {
      const shouldRemove = (name) => name === 'bis_skin_checked' || name.startsWith('bis_')

      const cleanElement = (el) => {
        if (!el || !el.getAttributeNames) return
        for (const attr of el.getAttributeNames()) {
          if (shouldRemove(attr)) {
            el.removeAttribute(attr)
          }
        }
      }

      const cleanTree = (root) => {
        cleanElement(root)
        if (!root || !root.querySelectorAll) return
        for (const el of root.querySelectorAll('*')) {
          cleanElement(el)
        }
      }

      cleanTree(document.documentElement)

      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          if (mutation.type === 'attributes' && mutation.target instanceof Element) {
            cleanElement(mutation.target)
          }
          if (mutation.type === 'childList') {
            for (const node of mutation.addedNodes) {
              if (node instanceof Element) {
                cleanTree(node)
              }
            }
          }
        }
      })

      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
      })
    })();
  `

  return (
    <html lang="fr" suppressHydrationWarning>
      <body
        className={`${spaceGrotesk.variable} ${geistMono.variable} font-sans antialiased`}
        suppressHydrationWarning
      >
        <Script id="strip-extension-attrs" strategy="beforeInteractive">
          {stripExtensionAttrsScript}
        </Script>

        <SidebarProvider>
          <div className="flex h-screen w-full overflow-hidden">
            <AppSidebar />
            <SidebarInset className="flex flex-col w-full">
              <HeaderNavbar />
              <main className="flex-1 overflow-auto">
                {children}
              </main>
            </SidebarInset>
          </div>
        </SidebarProvider>

        <Toaster />
        <Analytics />
      </body>
    </html>
  )
}
