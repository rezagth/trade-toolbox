import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  AUTH_COOKIE_NAME,
  createSessionValue,
  normalizeUsername,
  verifyPassword,
} from "@/lib/auth"

type LoginPayload = {
  username?: string
  password?: string
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as LoginPayload | null
  const username = normalizeUsername(body?.username ?? "")
  const password = body?.password ?? ""

  if (!username || !password) {
    return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 })
  }

  const user = await prisma.user.findUnique({ where: { username } })
  if (!user || !user.isActive) {
    return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 })
  }

  const isValid = await verifyPassword(password, user.password)
  if (!isValid) {
    return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 })
  }

  const response = NextResponse.json({ ok: true })
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: createSessionValue({ userId: user.id, username: user.username }),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  })

  return response
}