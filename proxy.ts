import { NextRequest, NextResponse } from "next/server"
import { AUTH_COOKIE_NAME, parseSessionValue } from "@/lib/auth"

function isPublicPath(pathname: string) {
  return (
    pathname === "/login" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/cron" || // protégé par CRON_SECRET dans la route
    pathname.startsWith("/api/lab/jobs/") || // échange avec le workflow du labo, protégé par CRON_SECRET
    pathname === "/api/terminal/ingest" || // relevé options et consensus envoyé par GitHub Actions, protégé par CRON_SECRET
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico" ||
    pathname === "/lot.html" || // calcul du lot sur téléphone : aucune donnée du compte, aucun appel au serveur
    pathname === "/lot-sw.js" ||
    pathname === "/manifest.webmanifest" || // installation du terminal comme application
    pathname === "/os/montagnes.webp" || // fond de l'écran de verrouillage
    /^\/icon-(192|512|maskable-512)\.png$/.test(pathname)
  )
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  const sessionValue = req.cookies.get(AUTH_COOKIE_NAME)?.value
  const session = parseSessionValue(sessionValue)
  const isAuthenticated = Boolean(session?.userId)

  if (pathname === "/login" && isAuthenticated) {
    return NextResponse.redirect(new URL("/", req.url))
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  if (!isAuthenticated) {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("next", `${pathname}${search}`)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
}