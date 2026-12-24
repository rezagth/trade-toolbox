"use client"

import { FormEvent, Suspense, useEffect, useState } from "react"
import { Geist } from "next/font/google"
import { useRouter, useSearchParams } from "next/navigation"
import { fond, readWall, type WallId } from "@/lib/os/bridge"
import "../os.css"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" })

/** Écran de verrouillage de Trade OS : même fond d'écran que le bureau, horloge, connexion ou création de compte. */
function LockScreen() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<"login" | "register">("login")
  const [name, setName] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [wall, setWall] = useState<WallId>("montagnes")
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setWall(readWall()); setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true); setError(null)
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) })
    if (!res.ok) { setError("Identifiants invalides"); setLoading(false); return }
    const nextParam = searchParams.get("next")
    // Seulement un chemin du site (pas « //autre-site.com »)
    const target = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/"
    router.replace(target)
    router.refresh()
  }

  async function onRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true); setError(null)
    const res = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, username, password }) })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      setError(body?.error ?? "Impossible de créer le compte"); setLoading(false); return
    }
    setMode("login"); setPassword(""); setInfo("Compte créé : connecte-toi."); setLoading(false)
  }

  const d = now ? new Date(now) : null
  const initial = (username.trim()[0] ?? "T").toUpperCase()
  return (
    <main className={`lock ${geist.variable}`} style={{ background: fond(wall) }}>
      <div className="veil" aria-hidden="true" />
      <div style={{ textAlign: "center", minHeight: 150 }}>
        <div style={{ fontSize: 20, color: "#d7dce4" }}>{d ? d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" }) : "\u00a0"}</div>
        <div className="clock">{d ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "\u00a0"}</div>
      </div>

      {mode === "login" ? (
        <form onSubmit={onSubmit} aria-label="Connexion">
          <span style={{ width: 74, height: 74, borderRadius: 74, display: "grid", placeItems: "center", background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.22)", fontSize: 28, fontWeight: 600 }} aria-hidden="true">{initial}</span>
          <h1 style={{ margin: "2px 0 6px", fontSize: 17, fontWeight: 600 }}>Trade OS</h1>
          <label style={{ width: "100%" }}><span className="sr-only">Identifiant</span><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Identifiant" autoComplete="username" autoFocus /></label>
          <label style={{ width: "100%" }}><span className="sr-only">Mot de passe</span><input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Mot de passe" autoComplete="current-password" /></label>
          {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
          {info && !error && <p style={{ margin: 0, fontSize: 13, color: "#9ff3c9" }}>{info}</p>}
          <button className="go" type="submit" disabled={loading}>{loading ? "Ouverture…" : "Déverrouiller"}</button>
          <button className="link" type="button" onClick={() => { setMode("register"); setError(null); setInfo(null) }}>Créer un compte</button>
        </form>
      ) : (
        <form onSubmit={onRegister} aria-label="Créer un compte">
          <h1 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 600 }}>Créer un compte</h1>
          <label style={{ width: "100%" }}><span className="sr-only">Nom</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" autoComplete="name" /></label>
          <label style={{ width: "100%" }}><span className="sr-only">Identifiant</span><input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Identifiant" autoComplete="username" /></label>
          <label style={{ width: "100%" }}><span className="sr-only">Mot de passe</span><input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="Mot de passe (8 caractères min.)" autoComplete="new-password" /></label>
          {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
          <button className="go" type="submit" disabled={loading}>{loading ? "Création…" : "Créer le compte"}</button>
          <button className="link" type="button" onClick={() => { setMode("login"); setError(null) }}>Retour à la connexion</button>
        </form>
      )}
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className={`lock ${geist.variable}`} style={{ background: fond("montagnes") }} />}>
      <LockScreen />
    </Suspense>
  )
}
