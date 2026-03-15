"use client"

import { useState, useEffect } from "react"
import { X, Shield, Star, CheckCircle, XCircle, Send } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type PostMortemData = {
  postMortem: string | null
  planRespected: boolean | null
  entryQuality: number | null
}

type TradeInfo = {
  id: string
  resultat: string
  pattern: string
  session: string
  dateTime: string
  commentaire?: string | null
}

// ─── StarRating ───────────────────────────────────────────────────────────────

function StarRating({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const display = hover ?? value ?? 0
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button key={star} type="button"
          onMouseEnter={() => setHover(star)}
          onMouseLeave={() => setHover(null)}
          onClick={() => onChange(star)}
          className="transition-transform hover:scale-110">
          <Star className="h-6 w-6" fill={display >= star ? "#22d3ee" : "none"} stroke={display >= star ? "#22d3ee" : "#4b5563"} />
        </button>
      ))}
      {value && (
        <span className="ml-2 self-center text-xs text-muted-foreground">
          {["", "Mauvaise", "Passable", "Correcte", "Bonne", "Excellente"][value]}
        </span>
      )}
    </div>
  )
}

// ─── PostMortemModal ──────────────────────────────────────────────────────────

export function PostMortemModal({
  trade,
  onClose,
  onSaved,
}: {
  trade: TradeInfo
  onClose: () => void
  onSaved?: () => void
}) {
  const [form, setForm] = useState<PostMortemData>({
    postMortem: null,
    planRespected: null,
    entryQuality: null,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  // Load existing post-mortem
  useEffect(() => {
    fetch(`/api/tracker/${trade.id}`)
      .then((r) => r.json())
      .then((data) => {
        setForm({
          postMortem: data.postMortem ?? null,
          planRespected: data.planRespected ?? null,
          entryQuality: data.entryQuality ?? null,
        })
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [trade.id])

  const save = async () => {
    setSaving(true)
    const res = await fetch(`/api/tracker/${trade.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
    setSaving(false)
    if (res.ok) {
      setSaved(true)
      setTimeout(() => {
        setSaved(false)
        onSaved?.()
        onClose()
      }, 1200)
    }
  }

  const resultatColor = trade.resultat === "TP" ? "#27e6a3" : trade.resultat === "SL" ? "#ff4d6d" : "#9ca3af"

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl border border-border/80 bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/50 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: resultatColor + "20" }}>
              <Shield className="h-4 w-4" style={{ color: resultatColor }} />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">Post-mortem · {trade.pattern}</p>
              <p className="text-xs text-muted-foreground">
                {trade.session} · {new Date(trade.dateTime).toLocaleDateString("fr-FR")} ·{" "}
                <span className="font-semibold" style={{ color: resultatColor }}>{trade.resultat}</span>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-secondary/50 transition-all">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-5 px-5 py-4">

            {/* Plan respected */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Plan de trade respecté ?</p>
              <div className="flex gap-3">
                {[{ val: true, label: "Oui", icon: <CheckCircle className="h-4 w-4" />, color: "#27e6a3" },
                  { val: false, label: "Non", icon: <XCircle className="h-4 w-4" />, color: "#ff4d6d" }].map(({ val, label, icon, color }) => (
                  <button key={String(val)} onClick={() => setForm((f) => ({ ...f, planRespected: val }))}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all ${
                      form.planRespected === val ? "border-2 scale-[1.02]" : "border-border/50 bg-secondary/20 text-muted-foreground hover:border-border"
                    }`}
                    style={form.planRespected === val ? { borderColor: color, backgroundColor: color + "15", color } : {}}>
                    {icon} {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Entry quality */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Qualité d&apos;entrée</p>
              <StarRating value={form.entryQuality} onChange={(v) => setForm((f) => ({ ...f, entryQuality: v }))} />
            </div>

            {/* Post-mortem text */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Analyse post-trade</p>
              <textarea
                value={form.postMortem ?? ""}
                onChange={(e) => setForm((f) => ({ ...f, postMortem: e.target.value || null }))}
                placeholder="Qu'est-ce qui s'est bien passé ? Qu'aurais-tu fait différemment ? Le setup était-il valide ?"
                className="w-full min-h-[120px] resize-y rounded-lg border border-border/40 bg-secondary/10 px-3 py-2.5 text-xs text-foreground placeholder:text-muted-foreground/40 outline-none focus:border-primary/50 transition-all font-mono leading-relaxed"
              />
            </div>

            {/* Save */}
            <div className="flex justify-end gap-2 pt-1 border-t border-border/30">
              <button onClick={onClose} className="rounded-lg border border-border/60 px-4 py-2 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all">
                Annuler
              </button>
              <button onClick={save} disabled={saving || saved}
                className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-70 transition-all">
                <Send className="h-3.5 w-3.5" />
                {saved ? "Sauvegardé ✓" : saving ? "Sauvegarde…" : "Sauvegarder"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
