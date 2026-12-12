"use client"

import { FormEvent, Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<"login" | "register">("login")
  const [name, setName] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)

    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    })

    if (!res.ok) {
      setError("Identifiants invalides")
      setLoading(false)
      return
    }

    const nextParam = searchParams.get("next")
    const target = nextParam && nextParam.startsWith("/") ? nextParam : "/"
    router.replace(target)
    router.refresh()
  }

  async function onRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, username, password }),
    })

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      setError(body?.error ?? "Impossible de créer le compte")
      setLoading(false)
      return
    }

    setMode("login")
    setError(null)
    setLoading(false)
  }

  return (
    <div className="flex h-screen items-center justify-center bg-background p-4">
      <Card className="card-elevated w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-foreground">
            {mode === "login" ? "Connexion" : "Créer un compte"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {mode === "login" ? (
            <form className="space-y-3" onSubmit={onSubmit}>
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Identifiant"
                autoComplete="username"
                className="bg-secondary text-secondary-foreground border-border"
              />
              <Input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                placeholder="Mot de passe"
                autoComplete="current-password"
                className="bg-secondary text-secondary-foreground border-border"
              />

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground"
              >
                {loading ? "Connexion..." : "Se connecter"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setMode("register")
                  setError(null)
                }}
              >
                Créer un compte
              </Button>
            </form>
          ) : (
            <form className="space-y-3" onSubmit={onRegister}>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Nom"
                autoComplete="name"
                className="bg-secondary text-secondary-foreground border-border"
              />
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Identifiant"
                autoComplete="username"
                className="bg-secondary text-secondary-foreground border-border"
              />
              <Input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                placeholder="Mot de passe (8 caractères min.)"
                autoComplete="new-password"
                className="bg-secondary text-secondary-foreground border-border"
              />

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground"
              >
                {loading ? "Création..." : "Créer le compte"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setMode("login")
                  setError(null)
                }}
              >
                Retour à la connexion
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function LoginFallback() {
  return (
    <div className="flex h-screen items-center justify-center bg-background p-4">
      <Card className="card-elevated w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-foreground">
            Connexion
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Chargement...</p>
        </CardContent>
      </Card>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  )
}