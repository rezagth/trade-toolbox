"use client"

import { useState, useEffect } from "react"
import { Header } from "@/components/smc/header"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Label } from "@/components/ui/label"
import { BookMarked, Plus, Pencil, Trash2, CheckCircle2, XCircle, ChevronDown, ChevronUp } from "lucide-react"

type Playbook = {
  id: string
  name: string
  description: string | null
  conditions: string[]
  entry_setup: string
  sl_logic: string
  tp_logic: string
  tags: string | null
  active: boolean
  created_at: string
  updated_at: string
}

type PlaybookStat = {
  count: number
  winrate: number
}

const emptyForm = {
  name: "",
  description: "",
  conditions: [""],
  entry_setup: "",
  sl_logic: "",
  tp_logic: "",
  tags: "",
  active: true,
}

type FormState = typeof emptyForm

function PlaybookCard({
  playbook,
  stats,
  onEdit,
  onDelete,
}: {
  playbook: Playbook
  stats?: PlaybookStat
  onEdit: () => void
  onDelete: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const tagList = playbook.tags
    ? playbook.tags.split(",").map((t) => t.trim()).filter(Boolean)
    : []

  return (
    <Card className="card-elevated border-border/80">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <CardTitle className="text-base font-semibold text-foreground truncate">
              {playbook.name}
            </CardTitle>
            <Badge
              variant="outline"
              className={
                playbook.active
                  ? "border-[#27e6a3]/40 bg-[#27e6a3]/10 text-[#27e6a3]"
                  : "border-muted/40 bg-muted/10 text-muted-foreground"
              }
            >
              {playbook.active ? "Actif" : "Inactif"}
            </Badge>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={onEdit}
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border-border">
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer ce playbook ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Cette action est irréversible. Le playbook &quot;{playbook.name}&quot; sera supprimé.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={onDelete}
                    className="bg-destructive text-white hover:bg-destructive/90"
                  >
                    Supprimer
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {playbook.description && (
          <p className="text-xs text-muted-foreground mt-1">{playbook.description}</p>
        )}

        {tagList.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {tagList.map((tag, i) => (
              <Badge key={i} variant="secondary" className="text-xs px-1.5 py-0">
                {tag}
              </Badge>
            ))}
          </div>
        )}

        {stats && stats.count > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            <Badge
              variant="secondary"
              className="text-xs px-1.5 py-0 text-muted-foreground font-normal"
            >
              {stats.count} trade{stats.count !== 1 ? "s" : ""} · WR: {stats.winrate}%
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        {playbook.conditions.length > 0 && (
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
              Conditions
            </p>
            <ul className="space-y-1">
              {(expanded ? playbook.conditions : playbook.conditions.slice(0, 3)).map(
                (c, i) => (
                  <li key={i} className="flex items-start gap-1.5 text-xs text-foreground/80">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#22d3ee]" />
                    {c}
                  </li>
                )
              )}
              {!expanded && playbook.conditions.length > 3 && (
                <li className="text-xs text-muted-foreground pl-5">
                  +{playbook.conditions.length - 3} autres…
                </li>
              )}
            </ul>
          </div>
        )}

        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full text-left"
        >
          {expanded && (
            <div className="space-y-2">
              <div className="rounded-md border border-border/60 bg-secondary/20 p-2">
                <p className="text-xs font-semibold text-muted-foreground mb-0.5">Entry</p>
                <p className="text-xs text-foreground/80">{playbook.entry_setup}</p>
              </div>
              <div className="rounded-md border border-border/60 bg-secondary/20 p-2">
                <p className="text-xs font-semibold text-muted-foreground mb-0.5">Stop Loss</p>
                <p className="text-xs text-foreground/80">{playbook.sl_logic}</p>
              </div>
              <div className="rounded-md border border-border/60 bg-secondary/20 p-2">
                <p className="text-xs font-semibold text-muted-foreground mb-0.5">Take Profit</p>
                <p className="text-xs text-foreground/80">{playbook.tp_logic}</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center gap-1 mt-2 text-xs text-muted-foreground hover:text-foreground transition-colors">
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Réduire
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Voir Entry / SL / TP
              </>
            )}
          </div>
        </button>
      </CardContent>
    </Card>
  )
}

function PlaybookForm({
  form,
  onChange,
}: {
  form: FormState
  onChange: (f: FormState) => void
}) {
  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    onChange({ ...form, [key]: value })

  const setCondition = (i: number, val: string) => {
    const next = [...form.conditions]
    next[i] = val
    setField("conditions", next)
  }

  const addCondition = () => setField("conditions", [...form.conditions, ""])

  const removeCondition = (i: number) => {
    const next = form.conditions.filter((_, idx) => idx !== i)
    setField("conditions", next.length > 0 ? next : [""])
  }

  return (
    <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
      <div className="space-y-1.5">
        <Label className="text-xs">Nom du playbook *</Label>
        <Input
          value={form.name}
          onChange={(e) => setField("name", e.target.value)}
          placeholder="ex: London Sweep Reversal"
          className="bg-secondary/50 border-border/80"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Description</Label>
        <Textarea
          value={form.description}
          onChange={(e) => setField("description", e.target.value)}
          placeholder="Décris ce setup en une phrase..."
          rows={2}
          className="bg-secondary/50 border-border/80 resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs">Conditions d&apos;entrée</Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={addCondition}
            className="h-6 text-xs text-primary hover:text-primary/80"
          >
            <Plus className="h-3 w-3 mr-1" /> Ajouter
          </Button>
        </div>
        <div className="space-y-2">
          {form.conditions.map((c, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={c}
                onChange={(e) => setCondition(i, e.target.value)}
                placeholder={`Condition ${i + 1}`}
                className="bg-secondary/50 border-border/80 text-sm"
              />
              {form.conditions.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeCondition(i)}
                  className="h-9 w-9 p-0 text-muted-foreground hover:text-destructive shrink-0"
                >
                  <XCircle className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Entry Setup *</Label>
        <Textarea
          value={form.entry_setup}
          onChange={(e) => setField("entry_setup", e.target.value)}
          placeholder="ex: Break of structure M5 après sweep de liquidité"
          rows={2}
          className="bg-secondary/50 border-border/80 resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Stop Loss *</Label>
        <Textarea
          value={form.sl_logic}
          onChange={(e) => setField("sl_logic", e.target.value)}
          placeholder="ex: Au-dessus du point de sweep (+ spread)"
          rows={2}
          className="bg-secondary/50 border-border/80 resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Take Profit *</Label>
        <Textarea
          value={form.tp_logic}
          onChange={(e) => setField("tp_logic", e.target.value)}
          placeholder="ex: Daily Open ou zone de liquidité opposée"
          rows={2}
          className="bg-secondary/50 border-border/80 resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Tags (séparés par virgule)</Label>
        <Input
          value={form.tags}
          onChange={(e) => setField("tags", e.target.value)}
          placeholder="ex: London, Sweep, Bearish"
          className="bg-secondary/50 border-border/80"
        />
      </div>

      <div className="flex items-center gap-3">
        <Label className="text-xs">Actif</Label>
        <button
          type="button"
          onClick={() => setField("active", !form.active)}
          className={`relative inline-flex h-5 w-9 rounded-full transition-colors ${
            form.active ? "bg-primary" : "bg-secondary"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
              form.active ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>
    </div>
  )
}

export default function PlaybooksPage() {
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [playbooks, setPlaybooks] = useState<Playbook[]>([])
  const [statsByName, setStatsByName] = useState<Record<string, PlaybookStat>>({})
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { setMounted(true) }, [])

  useEffect(() => {
    if (!mounted) return
    fetchPlaybooks()
    fetchAnalytics()
  }, [mounted])

  async function fetchPlaybooks() {
    setLoading(true)
    try {
      const res = await fetch("/api/playbooks")
      if (res.status === 401) { window.location.href = "/login"; return }
      setPlaybooks(await res.json())
    } finally {
      setLoading(false)
    }
  }

  async function fetchAnalytics() {
    try {
      const res = await fetch("/api/analytics")
      if (!res.ok) return
      const json = await res.json()
      const map: Record<string, PlaybookStat> = {}
      for (const entry of json.byPlaybook ?? []) {
        map[entry.key] = { count: entry.total, winrate: entry.winrate }
      }
      setStatsByName(map)
    } catch {
      // silently ignore — stats are non-critical
    }
  }

  function openCreate() {
    setEditingId(null)
    setForm(emptyForm)
    setError(null)
    setDialogOpen(true)
  }

  function openEdit(pb: Playbook) {
    setEditingId(pb.id)
    setForm({
      name: pb.name,
      description: pb.description ?? "",
      conditions: pb.conditions.length > 0 ? pb.conditions : [""],
      entry_setup: pb.entry_setup,
      sl_logic: pb.sl_logic,
      tp_logic: pb.tp_logic,
      tags: pb.tags ?? "",
      active: pb.active,
    })
    setError(null)
    setDialogOpen(true)
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      name: form.name,
      description: form.description || null,
      conditions: form.conditions.map((c) => c.trim()).filter(Boolean),
      entrySetup: form.entry_setup,
      slLogic: form.sl_logic,
      tpLogic: form.tp_logic,
      tags: form.tags || null,
      active: form.active,
    }

    try {
      const res = await fetch("/api/playbooks", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) { setError(json.error ?? "Erreur"); return }
      setDialogOpen(false)
      await fetchPlaybooks()
    } catch {
      setError("Erreur réseau")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/playbooks?id=${id}`, { method: "DELETE" })
    await fetchPlaybooks()
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        title="Playbook Builder"
        subtitle="Setups standardisés"
        showBack
        showNewSetup={false}
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        {!mounted || loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Mes playbooks</h2>
                <p className="text-sm text-muted-foreground">
                  {playbooks.length} playbook{playbooks.length !== 1 ? "s" : ""} ·{" "}
                  {playbooks.filter((p) => p.active).length} actif
                  {playbooks.filter((p) => p.active).length !== 1 ? "s" : ""}
                </p>
              </div>
              <Button
                onClick={openCreate}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">Nouveau playbook</span>
                <span className="sm:hidden">Créer</span>
              </Button>
            </div>

            {playbooks.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
                <BookMarked className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm font-medium text-muted-foreground">Aucun playbook</p>
                <p className="text-xs text-muted-foreground/70">
                  Crée ton premier playbook pour standardiser tes setups
                </p>
                <Button
                  onClick={openCreate}
                  variant="outline"
                  className="mt-2 border-primary/50 text-primary hover:bg-primary/10"
                >
                  <Plus className="h-4 w-4 mr-2" /> Créer un playbook
                </Button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {playbooks.map((pb) => (
                  <PlaybookCard
                    key={pb.id}
                    playbook={pb}
                    stats={statsByName[pb.name]}
                    onEdit={() => openEdit(pb)}
                    onDelete={() => handleDelete(pb.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-card border-border max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Modifier le playbook" : "Nouveau playbook"}</DialogTitle>
          </DialogHeader>

          <PlaybookForm form={form} onChange={setForm} />

          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Annuler
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? "Enregistrement…" : editingId ? "Mettre à jour" : "Créer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
