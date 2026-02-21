import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { hashPassword, normalizeUsername } from "@/lib/auth"

type RegisterPayload = {
  username?: string
  password?: string
  name?: string
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as RegisterPayload | null
  const username = normalizeUsername(body?.username ?? "")
  const password = body?.password ?? ""
  const name = (body?.name ?? "").trim()

  if (!username || !password || password.length < 4 || !name) {
    return NextResponse.json(
      { error: "Nom, identifiant et mot de passe (min 4) requis" },
      { status: 400 }
    )
  }

  const exists = await prisma.user.findUnique({ where: { username } })
  if (exists) {
    return NextResponse.json({ error: "Identifiant déjà utilisé" }, { status: 409 })
  }

  const created = await prisma.user.create({
    data: {
      username,
      password: await hashPassword(password),
      name,
      isActive: true,
    },
    select: { id: true, username: true, name: true },
  })

  return NextResponse.json(created, { status: 201 })
}