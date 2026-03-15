"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Header } from "@/components/smc/header"
import { useTrackerStore, type TrackerEntry, type TrackerPayload } from "@/lib/tracker-store"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Download, FileSpreadsheet, FileText, Filter, History, Image as ImageIcon, Pencil, Shield, Trash2, Upload } from "lucide-react"
import * as XLSX from "xlsx"
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import { PostMortemModal } from "@/components/smc/post-mortem-modal"

type TrackerForm = {
  id?: string
  date_time: string
  session: "London" | "NY"
  cassure_dr: "Sweep" | "Vraie" | "Fake"
  smt: "Oui" | "Non"
  pattern: string
  niveau: string
  resultat: "TP" | "SL" | "Non testé"
  commentaire: string
  screenshot_base64: string
  trade_id: string
  playbook_id: string
}

type PlaybookEntry = {
  id: string
  name: string
}

type ImportedTrade = {
  date_time: string
  session: "London" | "NY"
  cassure_dr: "Sweep" | "Vraie" | "Fake"
  smt: boolean
  pattern: string
  resultat: "TP" | "SL" | "Non testé"
  commentaire: string
  profit: number
  symbol: string
}

type ValidatedSetup = {
  id: string
  date: string
  session: "London" | "NY"
  cassureH1: boolean
  smtM5: boolean
  patternM5: string
  notes: string
  niveaux: {
    h1: { active: boolean; type: string }
    h4: { active: boolean; type: string }
    d1: { active: boolean; type: string }
  }
}

const EMPTY_FORM: TrackerForm = {
  date_time: "",
  session: "London",
  cassure_dr: "Sweep",
  smt: "Oui",
  pattern: "",
  niveau: "",
  resultat: "Non testé",
  commentaire: "",
  screenshot_base64: "",
  trade_id: "",
  playbook_id: "",
}

function toPayload(form: TrackerForm): TrackerPayload {
  return {
    id: form.id,
    date_time: form.date_time,
    session: form.session,
    cassure_dr: form.cassure_dr,
    smt: form.smt === "Oui",
    pattern: form.pattern,
    niveau: form.niveau.trim() || null,
    resultat: form.resultat,
    commentaire: form.commentaire.trim() || null,
    screenshot_base64: form.screenshot_base64 || null,
    trade_id: form.trade_id.trim() || null,
    playbook_id: form.playbook_id.trim() || null,
  }
}

function fromEntry(entry: TrackerEntry): TrackerForm {
  return {
    id: entry.id,
    date_time: entry.date_time.slice(0, 16),
    session: entry.session,
    cassure_dr: entry.cassure_dr,
    smt: entry.smt ? "Oui" : "Non",
    pattern: entry.pattern,
    niveau: entry.niveau ?? "",
    resultat: entry.resultat,
    commentaire: entry.commentaire ?? "",
    screenshot_base64: entry.screenshot_base64 ?? "",
    trade_id: entry.trade_id ?? "",
    playbook_id: entry.playbook_id ?? "",
  }
}

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString("fr-FR")
}

function parseCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = []
  let current = ""
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current)
      current = ""
    } else {
      current += char
    }
  }
  result.push(current)
  return result
}

function parseMt4Csv(text: string): { trades: ImportedTrade[]; error?: string } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0)

  if (lines.length < 2) {
    return { trades: [], error: "Format non reconnu. Vérifiez que le fichier est bien une exportation MT4/MT5." }
  }

  // Find the header line (first line containing both "type" and "open"/"ticket")
  let headerLineIdx = 0
  for (let i = 0; i < Math.min(8, lines.length); i++) {
    const lower = lines[i].toLowerCase()
    if (lower.includes("type") && (lower.includes("open") || lower.includes("ticket"))) {
      headerLineIdx = i
      break
    }
  }

  const headerLine = lines[headerLineIdx]

  // Detect delimiter
  let delimiter = ","
  if (headerLine.includes("\t")) delimiter = "\t"
  else if (headerLine.includes(";")) delimiter = ";"

  const headers = headerLine
    .split(delimiter)
    .map((h) => h.trim().replace(/['"]/g, "").toLowerCase().replace(/\s+/g, ""))

  // Flexible column finder supporting multiple header aliases
  const findCol = (...candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.findIndex((h) => h === c)
      if (idx >= 0) return idx
    }
    return -1
  }

  const openTimeCol = findCol("opentime", "open time", "open_time", "openheure", "time")
  const typeCol = findCol("type", "direction")
  const symbolCol = findCol("symbol", "item", "paire", "instrument")
  const profitCol = findCol("profit", "pnl", "gain")
  const commentCol = findCol("comment", "commentaire", "comments")

  if (openTimeCol < 0 || typeCol < 0) {
    return { trades: [], error: "Format non reconnu. Vérifiez que le fichier est bien une exportation MT4/MT5." }
  }

  const trades: ImportedTrade[] = []

  for (let i = headerLineIdx + 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue

    const cells = parseCSVLine(line, delimiter)

    const typeRaw = (cells[typeCol] ?? "").trim().toLowerCase()

    // Skip balance/deposit/withdrawal rows and empty types
    if (!typeRaw) continue
    const skipTypes = ["balance", "deposit", "withdrawal", "credit"]
    if (skipTypes.some((t) => typeRaw === t || typeRaw.startsWith(t + " "))) continue

    // Only import actual trade rows (buy / sell variants)
    if (!typeRaw.startsWith("buy") && !typeRaw.startsWith("sell")) continue

    const openTimeRaw = (cells[openTimeCol] ?? "").trim()
    const profitRaw = profitCol >= 0 ? (cells[profitCol] ?? "").trim() : "0"
    const comment = commentCol >= 0 ? (cells[commentCol] ?? "").trim() : ""
    const symbol = symbolCol >= 0 ? (cells[symbolCol] ?? "").trim() : ""

    // Parse date — MT4 uses "2023.01.15 10:30:00", MT5 may use ISO or "2023-01-15 10:30:00"
    let date: Date
    try {
      const normalized = openTimeRaw
        .replace(/(\d{4})\.(\d{2})\.(\d{2})/, "$1-$2-$3") // dots to dashes
        .replace(" ", "T") // space to T for ISO parsing
      date = new Date(normalized)
      if (Number.isNaN(date.getTime())) {
        date = new Date(openTimeRaw)
        if (Number.isNaN(date.getTime())) continue
      }
    } catch {
      continue
    }

    // Map UTC hour → session (API only accepts "London" | "NY")
    const utcHour = date.getUTCHours()
    const session: "London" | "NY" = utcHour >= 13 && utcHour <= 17 ? "NY" : "London"

    // Parse profit (handle comma-as-decimal locales)
    const profit = parseFloat(profitRaw.replace(/\s/g, "").replace(",", ".")) || 0

    // Map profit → résultat
    let resultat: "TP" | "SL" | "Non testé"
    if (profit > 0) resultat = "TP"
    else if (profit < 0) resultat = "SL"
    else resultat = "Non testé"

    trades.push({
      date_time: date.toISOString(),
      session,
      cassure_dr: "Sweep",
      smt: false,
      pattern: "Import MT4",
      resultat,
      commentaire: comment,
      profit,
      symbol,
    })
  }

  if (trades.length === 0) {
    return { trades: [], error: "Format non reconnu. Vérifiez que le fichier est bien une exportation MT4/MT5." }
  }

  return { trades }
}

function getNiveauFromSetup(setup: ValidatedSetup) {
  const ordered = [setup.niveaux.d1, setup.niveaux.h4, setup.niveaux.h1]
  const found = ordered.find((level) => level.active && level.type !== "Aucun")
  return found?.type ?? ""
}

export default function DrSmtTrackerPage() {
  const {
    entries,
    stats,
    revisions,
    loading,
    filters,
    setFilter,
    resetFilters,
    loadEntries,
    loadStats,
    loadRevisions,
    addEntry,
    updateEntry,
    deleteEntry,
  } = useTrackerStore()

  const [mounted, setMounted] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [activeTrackerId, setActiveTrackerId] = useState<string | null>(null)
  const [form, setForm] = useState<TrackerForm>(EMPTY_FORM)
  const [formError, setFormError] = useState("")
  const [validatedSetups, setValidatedSetups] = useState<ValidatedSetup[]>([])
  const [playbooks, setPlaybooks] = useState<PlaybookEntry[]>([])
  const [postMortemTrade, setPostMortemTrade] = useState<{ id: string; resultat: string; pattern: string; session: string; dateTime: string; commentaire?: string | null } | null>(null)

  const [showImportModal, setShowImportModal] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importParsed, setImportParsed] = useState<ImportedTrade[]>([])
  const [importError, setImportError] = useState("")
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)
  const [importSummary, setImportSummary] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted) return
    loadEntries()
    loadStats()
  }, [mounted, filters, loadEntries, loadStats])

  useEffect(() => {
    if (typeof window === "undefined") return
    const setupId = new URLSearchParams(window.location.search).get("setupId")
    if (!setupId) return
    setFilter("query", setupId)
  }, [setFilter])

  useEffect(() => {
    if (!mounted) return

    const loadValidatedSetups = async () => {
      const res = await fetch("/api/setups")
      if (res.status === 401) {
        window.location.href = "/login"
        return
      }
      if (!res.ok) return

      const setups = (await res.json()) as ValidatedSetup[]
      setValidatedSetups(setups)
    }

    const loadPlaybooks = async () => {
      const res = await fetch("/api/playbooks")
      if (!res.ok) return
      const data = (await res.json()) as PlaybookEntry[]
      setPlaybooks(data)
    }

    loadValidatedSetups()
    loadPlaybooks()
  }, [mounted])

  const patternOptions = useMemo(
    () => Array.from(new Set(entries.map((item) => item.pattern))).sort((a, b) => a.localeCompare(b)),
    [entries]
  )

  const niveauOptions = useMemo(
    () =>
      Array.from(
        new Set(entries.map((item) => item.niveau).filter((item): item is string => !!item))
      ).sort((a, b) => a.localeCompare(b)),
    [entries]
  )

  const playbookMap = useMemo(
    () => new Map(playbooks.map((pb) => [pb.id, pb.name])),
    [playbooks]
  )

  const sessionPatternHeatmap = useMemo(() => {
    const sessions = ["London", "NY"]
    const patterns = Array.from(new Set(entries.map((item) => item.pattern)))

    return sessions.flatMap((session) =>
      patterns.map((pattern) => {
        const subset = entries.filter((item) => item.session === session && item.pattern === pattern)
        const wins = subset.filter((item) => item.resultat === "TP").length
        const winrate = subset.length > 0 ? (wins / subset.length) * 100 : 0
        return {
          session,
          pattern,
          total: subset.length,
          winrate: Number(winrate.toFixed(1)),
        }
      })
    )
  }, [entries])

  const handleOpenCreate = () => {
    setForm(EMPTY_FORM)
    setFormError("")
    setFormOpen(true)
  }

  const handleEdit = (entry: TrackerEntry) => {
    setForm(fromEntry(entry))
    setFormError("")
    setFormOpen(true)
  }

  const handleSave = async () => {
    if (!form.date_time || !form.pattern.trim()) {
      setFormError("Date/heure et pattern sont obligatoires")
      return
    }

    const payload = toPayload(form)

    const result = form.id
      ? await updateEntry(payload as TrackerPayload & { id: string })
      : await addEntry(payload)

    if (!result.ok) {
      setFormError(result.error ?? "Impossible d'enregistrer le setup")
      return
    }

    setFormOpen(false)
    setForm(EMPTY_FORM)
    setFormError("")
  }

  const handleOpenHistory = async (id: string) => {
    setActiveTrackerId(id)
    await loadRevisions(id)
    setHistoryOpen(true)
  }

  const handleScreenshotUpload = (file: File | null) => {
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : ""
      setForm((prev) => ({ ...prev, screenshot_base64: result }))
    }
    reader.readAsDataURL(file)
  }

  const handleSelectValidatedSetup = (setupId: string) => {
    if (setupId === "__auto__") {
      setForm((prev) => ({ ...prev, trade_id: "" }))
      return
    }

    const selected = validatedSetups.find((setup) => setup.id === setupId)
    if (!selected) {
      setForm((prev) => ({ ...prev, trade_id: setupId }))
      return
    }

    setForm((prev) => ({
      ...prev,
      trade_id: selected.id,
      session: selected.session,
      cassure_dr: selected.cassureH1 ? "Vraie" : "Fake",
      smt: selected.smtM5 ? "Oui" : "Non",
      pattern: selected.patternM5,
      niveau: prev.niveau || getNiveauFromSetup(selected),
      commentaire: prev.commentaire || selected.notes || "",
    }))
  }

  const exportRows = useMemo(
    () =>
      entries.map((item) => ({
        date_time: formatDate(item.date_time),
        session: item.session,
        cassure_dr: item.cassure_dr,
        smt: item.smt ? "Oui" : "Non",
        pattern: item.pattern,
        niveau: item.niveau ?? "",
        resultat: item.resultat,
        commentaire: item.commentaire ?? "",
        trade_id: item.trade_id ?? "",
      })),
    [entries]
  )

  const handleExportCsv = () => {
    if (exportRows.length === 0) return

    const header = Object.keys(exportRows[0]).join(",")
    const body = exportRows
      .map((row) =>
        Object.values(row)
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n")

    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `dr-smt-tracker-${new Date().toISOString().split("T")[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleExportExcel = () => {
    if (exportRows.length === 0) return
    const worksheet = XLSX.utils.json_to_sheet(exportRows)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tracker")
    XLSX.writeFile(workbook, `dr-smt-tracker-${new Date().toISOString().split("T")[0]}.xlsx`)
  }

  const handleExportPdf = () => {
    if (exportRows.length === 0) return

    const doc = new jsPDF({ orientation: "landscape" })
    doc.setFontSize(12)
    doc.text("DR + SMT Tracker Snapshot", 14, 14)
    doc.setFontSize(10)
    doc.text(`Export: ${new Date().toLocaleString("fr-FR")}`, 14, 20)
    doc.text(`Total: ${stats?.total ?? exportRows.length} | TP: ${stats?.tp ?? 0} | SL: ${stats?.sl ?? 0} | Winrate: ${stats?.winrate ?? 0}%`, 14, 26)

    autoTable(doc, {
      startY: 32,
      head: [Object.keys(exportRows[0])],
      body: exportRows.map((row) => Object.values(row).map((value) => String(value))),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [43, 63, 80] },
    })

    doc.save(`dr-smt-tracker-${new Date().toISOString().split("T")[0]}.pdf`)
  }

  const handleImportClose = () => {
    setShowImportModal(false)
    setImportFile(null)
    setImportParsed([])
    setImportError("")
    setImportProgress(null)
    setImportSummary(null)
  }

  const handleImportParse = () => {
    if (!importFile) return
    setImportError("")
    setImportParsed([])

    const reader = new FileReader()
    reader.onload = (e) => {
      const text = e.target?.result as string
      if (!text) {
        setImportError("Format non reconnu. Vérifiez que le fichier est bien une exportation MT4/MT5.")
        return
      }
      const result = parseMt4Csv(text)
      if (result.error) {
        setImportError(result.error)
      } else {
        setImportParsed(result.trades)
      }
    }
    reader.onerror = () => {
      setImportError("Format non reconnu. Vérifiez que le fichier est bien une exportation MT4/MT5.")
    }
    reader.readAsText(importFile, "utf-8")
  }

  const handleImportConfirm = async () => {
    if (importParsed.length === 0) return
    setImportProgress({ done: 0, total: importParsed.length })
    setImportSummary(null)

    let failed = 0

    for (let i = 0; i < importParsed.length; i++) {
      const trade = importParsed[i]
      try {
        const res = await fetch("/api/tracker", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date_time: trade.date_time,
            session: trade.session,
            cassure_dr: trade.cassure_dr,
            smt: trade.smt,
            pattern: trade.pattern,
            resultat: trade.resultat,
            commentaire: trade.commentaire || null,
          }),
        })
        if (!res.ok) failed++
      } catch {
        failed++
      }
      setImportProgress({ done: i + 1, total: importParsed.length })
    }

    const total = importParsed.length
    const succeeded = total - failed
    setImportProgress(null)
    setImportParsed([])
    setImportSummary(
      `${succeeded} trade${succeeded > 1 ? "s" : ""} importé${succeeded > 1 ? "s" : ""} avec succès` +
        (failed > 0 ? ` (${failed} ignoré${failed > 1 ? "s" : ""} — doublon ou erreur)` : "") +
        "."
    )
    await loadEntries()
    await loadStats()
  }

  if (!mounted) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Chargement...</p>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <Header
        onNewSetup={handleOpenCreate}
        variant="tool"
        title="DR + SMT Tracker"
        subtitle="Backtesting, stats et edge historique"
      />

      <main className="flex-1 overflow-y-auto p-4 lg:p-6">
        <div className="space-y-6 pb-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Setups filtrés</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">{stats?.total ?? 0}</CardContent>
            </Card>
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">Winrate global</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">{stats?.winrate ?? 0}%</CardContent>
            </Card>
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">TP</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">{stats?.tp ?? 0}</CardContent>
            </Card>
            <Card className="card-elevated border-border/80">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">SL</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-semibold">{stats?.sl ?? 0}</CardContent>
            </Card>
          </div>

          <Card className="card-elevated border-border/80">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Filtres avancés</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <Input
                value={filters.query}
                onChange={(event) => setFilter("query", event.target.value)}
                placeholder="Recherche (pattern, commentaire, trade ID...)"
              />
              <Select value={filters.session} onValueChange={(value) => setFilter("session", value)}>
                <SelectTrigger><SelectValue placeholder="Session" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes sessions</SelectItem>
                  <SelectItem value="London">London</SelectItem>
                  <SelectItem value="NY">NY</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.pattern} onValueChange={(value) => setFilter("pattern", value)}>
                <SelectTrigger><SelectValue placeholder="Pattern" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous patterns</SelectItem>
                  {patternOptions.map((pattern) => (
                    <SelectItem key={pattern} value={pattern}>{pattern}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filters.cassure_dr} onValueChange={(value) => setFilter("cassure_dr", value)}>
                <SelectTrigger><SelectValue placeholder="DR" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes cassures</SelectItem>
                  <SelectItem value="Sweep">Sweep</SelectItem>
                  <SelectItem value="Vraie">Vraie</SelectItem>
                  <SelectItem value="Fake">Fake</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.smt} onValueChange={(value) => setFilter("smt", value)}>
                <SelectTrigger><SelectValue placeholder="SMT" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">SMT tous</SelectItem>
                  <SelectItem value="true">SMT Oui</SelectItem>
                  <SelectItem value="false">SMT Non</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.niveau} onValueChange={(value) => setFilter("niveau", value)}>
                <SelectTrigger><SelectValue placeholder="Niveau" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous niveaux</SelectItem>
                  {niveauOptions.map((niveau) => (
                    <SelectItem key={niveau} value={niveau}>{niveau}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filters.resultat} onValueChange={(value) => setFilter("resultat", value)}>
                <SelectTrigger><SelectValue placeholder="Résultat" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous résultats</SelectItem>
                  <SelectItem value="TP">TP</SelectItem>
                  <SelectItem value="SL">SL</SelectItem>
                  <SelectItem value="Non testé">Non testé</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.sort_by} onValueChange={(value) => setFilter("sort_by", value)}>
                <SelectTrigger><SelectValue placeholder="Trier par" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="date_time">Date/heure</SelectItem>
                  <SelectItem value="pattern">Pattern</SelectItem>
                  <SelectItem value="session">Session</SelectItem>
                  <SelectItem value="cassure_dr">DR</SelectItem>
                  <SelectItem value="resultat">Résultat</SelectItem>
                  <SelectItem value="updated_at">Dernière modif</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filters.sort_dir} onValueChange={(value) => setFilter("sort_dir", value as "asc" | "desc")}>
                <SelectTrigger><SelectValue placeholder="Ordre" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="desc">Descendant</SelectItem>
                  <SelectItem value="asc">Ascendant</SelectItem>
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2 xl:col-span-2">
                <Button variant="outline" onClick={resetFilters} className="gap-2">
                  <Filter className="h-4 w-4" />
                  Réinitialiser
                </Button>
                <Button variant="outline" onClick={handleExportCsv} className="gap-2">
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
                <Button variant="outline" onClick={handleExportExcel} className="gap-2">
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel
                </Button>
                <Button variant="outline" onClick={handleExportPdf} className="gap-2">
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
                <Button variant="outline" onClick={() => setShowImportModal(true)} className="gap-2">
                  <Upload className="h-4 w-4" />
                  Importer CSV MT4/MT5
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="card-elevated border-border/80">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Distribution DR</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.drDistribution ?? []}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="key" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="card-elevated border-border/80">
              <CardHeader>
                <CardTitle className="text-sm font-semibold">Répartition TP / SL / Non testé</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "TP", value: entries.filter((item) => item.resultat === "TP").length },
                        { name: "SL", value: entries.filter((item) => item.resultat === "SL").length },
                        {
                          name: "Non testé",
                          value: entries.filter((item) => item.resultat === "Non testé").length,
                        },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={90}
                      fill="hsl(var(--primary))"
                      label
                    />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="card-elevated border-border/80">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Heatmap Session / Pattern (winrate)</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session</TableHead>
                    <TableHead>Pattern</TableHead>
                    <TableHead>Setups</TableHead>
                    <TableHead>Winrate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessionPatternHeatmap.map((cell) => (
                    <TableRow key={`${cell.session}-${cell.pattern}`}>
                      <TableCell>{cell.session}</TableCell>
                      <TableCell>{cell.pattern}</TableCell>
                      <TableCell>{cell.total}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{cell.winrate}%</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="card-elevated border-border/80">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Historique des setups tracker</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date/heure</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Pattern</TableHead>
                    <TableHead>Lien Validator</TableHead>
                    <TableHead>Playbook</TableHead>
                    <TableHead>DR</TableHead>
                    <TableHead>SMT</TableHead>
                    <TableHead>Niveau</TableHead>
                    <TableHead>Résultat</TableHead>
                    <TableHead>PM</TableHead>
                    <TableHead>Screenshot</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{formatDate(item.date_time)}</TableCell>
                      <TableCell>{item.session}</TableCell>
                      <TableCell>{item.pattern}</TableCell>
                      <TableCell>
                        {item.trade_id ? (
                          <Link href={`/validator?setupId=${encodeURIComponent(item.trade_id)}`}>
                            <Badge variant="outline" className="text-[10px] hover:bg-primary/5">
                              #{item.trade_id.slice(0, 8)}
                            </Badge>
                          </Link>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        {item.playbook_id ? (
                          <Badge variant="outline" className="text-[10px]">
                            {playbookMap.get(item.playbook_id) ?? item.playbook_id.slice(0, 8)}
                          </Badge>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>{item.cassure_dr}</TableCell>
                      <TableCell>{item.smt ? "Oui" : "Non"}</TableCell>
                      <TableCell>{item.niveau ?? "-"}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{item.resultat}</Badge>
                      </TableCell>
                      <TableCell>
                        <span
                          title={
                            item.plan_respected !== null
                              ? `Plan: ${item.plan_respected ? "✓" : "✗"}${item.entry_quality ? ` · Qualité: ${item.entry_quality}/5` : ""}`
                              : "Post-mortem non rempli"
                          }
                          className="text-sm"
                          style={{ color: item.plan_respected !== null || item.entry_quality !== null ? "#27e6a3" : "#4b5563" }}
                        >
                          {item.plan_respected !== null || item.entry_quality !== null ? "✓" : "—"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {item.screenshot_base64 ? (
                          <a href={item.screenshot_base64} target="_blank" rel="noreferrer" className="inline-flex">
                            <Button variant="ghost" size="icon" aria-label="Voir screenshot">
                              <ImageIcon className="h-4 w-4" />
                            </Button>
                          </a>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" title="Post-mortem" onClick={() => setPostMortemTrade({
                            id: item.id,
                            resultat: item.resultat,
                            pattern: item.pattern,
                            session: item.session,
                            dateTime: item.date_time,
                            commentaire: item.commentaire,
                          })}>
                            <Shield className="h-4 w-4 text-muted-foreground hover:text-primary" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => handleOpenHistory(item.id)}>
                            <History className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => deleteEntry(item.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {loading && <p className="mt-3 text-sm text-muted-foreground">Mise à jour de la liste...</p>}
            </CardContent>
          </Card>
        </div>
      </main>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-hidden p-0">
          <DialogHeader>
            <div className="px-4 pt-4 md:px-6 md:pt-6">
              <DialogTitle>{form.id ? "Modifier setup tracker" : "Ajouter setup tracker"}</DialogTitle>
              <DialogDescription>
                Renseigne les champs obligatoires puis enregistre pour alimenter la base statistique.
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="max-h-[68vh] overflow-y-auto px-4 pb-4 md:max-h-[72vh] md:px-6 md:pb-6">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Date et heure *</label>
                <Input
                  type="datetime-local"
                  value={form.date_time}
                  onChange={(event) => setForm((prev) => ({ ...prev, date_time: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Session *</label>
                <Select value={form.session} onValueChange={(value) => setForm((prev) => ({ ...prev, session: value as TrackerForm["session"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="London">London</SelectItem>
                    <SelectItem value="NY">NY</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Cassure DR *</label>
                <Select value={form.cassure_dr} onValueChange={(value) => setForm((prev) => ({ ...prev, cassure_dr: value as TrackerForm["cassure_dr"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Sweep">Sweep</SelectItem>
                    <SelectItem value="Vraie">Vraie</SelectItem>
                    <SelectItem value="Fake">Fake</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">SMT *</label>
                <Select value={form.smt} onValueChange={(value) => setForm((prev) => ({ ...prev, smt: value as TrackerForm["smt"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Oui">Oui</SelectItem>
                    <SelectItem value="Non">Non</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Pattern *</label>
                <Input
                  value={form.pattern}
                  onChange={(event) => setForm((prev) => ({ ...prev, pattern: event.target.value }))}
                  placeholder="Quasimodo / Breaker Block / Mitigation Block"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Niveau (optionnel)</label>
                <Input
                  value={form.niveau}
                  onChange={(event) => setForm((prev) => ({ ...prev, niveau: event.target.value }))}
                  placeholder="Order Block / FVG / Rejection"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Résultat *</label>
                <Select value={form.resultat} onValueChange={(value) => setForm((prev) => ({ ...prev, resultat: value as TrackerForm["resultat"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TP">TP</SelectItem>
                    <SelectItem value="SL">SL</SelectItem>
                    <SelectItem value="Non testé">Non testé</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Setup validé lié (optionnel)</label>
                <Select value={form.trade_id || "__auto__"} onValueChange={handleSelectValidatedSetup}>
                  <SelectTrigger><SelectValue placeholder="Choisir un setup validé" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__auto__">Aucun (créer dans validator automatiquement)</SelectItem>
                    {validatedSetups.map((setup) => (
                      <SelectItem key={setup.id} value={setup.id}>
                        {setup.session} • {setup.patternM5} • {setup.date}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Si aucun setup n’est sélectionné, un setup validator est créé automatiquement.
                </p>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Playbook (optionnel)</label>
                <Select value={form.playbook_id || "__none__"} onValueChange={(v) => setForm((prev) => ({ ...prev, playbook_id: v === "__none__" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Associer un playbook" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Aucun playbook</SelectItem>
                    {playbooks.map((pb) => (
                      <SelectItem key={pb.id} value={pb.id}>{pb.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs text-muted-foreground">Commentaire</label>
                <Textarea
                  value={form.commentaire}
                  onChange={(event) => setForm((prev) => ({ ...prev, commentaire: event.target.value }))}
                  placeholder="Notes rapides"
                  className="min-h-[100px]"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs text-muted-foreground">Screenshot</label>
                <Input type="file" accept="image/*" onChange={(event) => handleScreenshotUpload(event.target.files?.[0] ?? null)} />
                {form.screenshot_base64 && (
                  <img
                    src={form.screenshot_base64}
                    alt="preview"
                    className="h-24 w-auto rounded-md border border-border object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-border bg-background/95 px-4 py-3 md:px-6">
            {formError && <p className="mb-2 text-sm text-destructive">{formError}</p>}

            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                Annuler
              </Button>
              <Button onClick={handleSave}>{form.id ? "Mettre à jour" : "Enregistrer"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Historique des versions</DialogTitle>
            <DialogDescription>
              Setup sélectionné: {activeTrackerId ?? "-"}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[400px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Version</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {revisions.map((revision) => (
                  <TableRow key={revision.id}>
                    <TableCell>v{revision.version}</TableCell>
                    <TableCell>{revision.action}</TableCell>
                    <TableCell>{formatDate(revision.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {revisions.length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">Aucune version enregistrée.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {postMortemTrade && (
        <PostMortemModal
          trade={postMortemTrade}
          onClose={() => setPostMortemTrade(null)}
          onSaved={() => loadEntries()}
        />
      )}

      <Dialog open={showImportModal} onOpenChange={(open) => { if (!open) handleImportClose() }}>
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-hidden p-0">
          <DialogHeader>
            <div className="px-4 pt-4 md:px-6 md:pt-6">
              <DialogTitle>Importer depuis MT4/MT5</DialogTitle>
              <DialogDescription>
                Importez votre historique de trades depuis une exportation CSV MT4 ou MT5. Les champs cassure DR et SMT seront à ajuster manuellement après import.
              </DialogDescription>
            </div>
          </DialogHeader>

          <div className="max-h-[62vh] overflow-y-auto px-4 pb-4 md:max-h-[66vh] md:px-6 md:pb-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs text-muted-foreground">Fichier CSV (exportation MT4/MT5)</label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept=".csv,.txt"
                    onChange={(e) => {
                      setImportFile(e.target.files?.[0] ?? null)
                      setImportParsed([])
                      setImportError("")
                    }}
                    disabled={importProgress !== null}
                  />
                  <Button
                    variant="outline"
                    onClick={handleImportParse}
                    disabled={!importFile || importProgress !== null}
                  >
                    Parser
                  </Button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Formats supportés : tab/point-virgule séparé (MT4 historique) et virgule séparé (MT5 export).
                </p>
              </div>

              {importError && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {importError}
                </p>
              )}

              {importSummary && (
                <p className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary">
                  {importSummary}
                </p>
              )}

              {importParsed.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {importParsed.length} trade{importParsed.length > 1 ? "s" : ""} détecté{importParsed.length > 1 ? "s" : ""} — vérifiez avant de confirmer l'import.
                  </p>
                  <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Date</TableHead>
                          <TableHead className="text-xs">Session</TableHead>
                          <TableHead className="text-xs">Symbole</TableHead>
                          <TableHead className="text-xs">Résultat</TableHead>
                          <TableHead className="text-xs">Profit</TableHead>
                          <TableHead className="text-xs">Pattern</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {importParsed.map((trade, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-xs">{formatDate(trade.date_time)}</TableCell>
                            <TableCell className="text-xs">{trade.session}</TableCell>
                            <TableCell className="text-xs">{trade.symbol || "-"}</TableCell>
                            <TableCell className="text-xs">
                              <Badge variant="outline" className="text-[10px]">{trade.resultat}</Badge>
                            </TableCell>
                            <TableCell
                              className="text-xs font-medium"
                              style={{
                                color: trade.profit > 0 ? "#27e6a3" : trade.profit < 0 ? "#f87171" : undefined,
                              }}
                            >
                              {trade.profit > 0 ? "+" : ""}{trade.profit.toFixed(2)}
                            </TableCell>
                            <TableCell className="text-xs">{trade.pattern}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {importProgress && (
                <p className="text-sm text-muted-foreground">
                  Importation {importProgress.done}/{importProgress.total}...
                </p>
              )}
            </div>
          </div>

          <div className="border-t border-border bg-background/95 px-4 py-3 md:px-6">
            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                onClick={handleImportClose}
                disabled={importProgress !== null}
              >
                {importSummary ? "Fermer" : "Annuler"}
              </Button>
              {!importSummary && (
                <Button
                  onClick={handleImportConfirm}
                  disabled={importParsed.length === 0 || importProgress !== null}
                >
                  {importProgress
                    ? `Importation ${importProgress.done}/${importProgress.total}...`
                    : `Importer ${importParsed.length} trade${importParsed.length > 1 ? "s" : ""}`}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
