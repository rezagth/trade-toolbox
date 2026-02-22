"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useStore, getNiveauxSummary } from "@/lib/store"
import { ChevronDown, ChevronUp, Download, Trash2 } from "lucide-react"

export function HistoryTable() {
  const { setups, removeSetup, clearSetups } = useStore()
  const [query, setQuery] = useState("")
  const [sessionFilter, setSessionFilter] = useState("all")
  const [paireFilter, setPaireFilter] = useState("all")
  const [patternFilter, setPatternFilter] = useState("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const [linkedSetupId, setLinkedSetupId] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    setLinkedSetupId(new URLSearchParams(window.location.search).get("setupId"))
  }, [])

  useEffect(() => {
    if (linkedSetupId && query !== linkedSetupId) {
      setQuery(linkedSetupId)
    }
  }, [linkedSetupId, query])

  const sessionOptions = useMemo(
    () => Array.from(new Set(setups.map((s) => s.session))),
    [setups]
  )
  const paireOptions = useMemo(
    () => Array.from(new Set(setups.map((s) => s.paire))),
    [setups]
  )
  const patternOptions = useMemo(
    () => Array.from(new Set(setups.map((s) => s.patternM5))),
    [setups]
  )

  const filtered = useMemo(() => {
    return setups.filter((s) => {
      if (sessionFilter !== "all" && s.session !== sessionFilter) return false
      if (paireFilter !== "all" && s.paire !== paireFilter) return false
      if (patternFilter !== "all" && s.patternM5 !== patternFilter) return false
      if (fromDate && s.date < fromDate) return false
      if (toDate && s.date > toDate) return false

      if (query.trim()) {
        const q = query.toLowerCase()
        const tags = (s.tags ?? []).join(" ").toLowerCase()
        const notes = (s.notes ?? "").toLowerCase()
        const haystack = `${s.id} ${s.linkedTrackerId ?? ""} ${s.session} ${s.paire} ${s.patternM5} ${getNiveauxSummary(s.niveaux)} ${tags} ${notes}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }

      return true
    })
  }, [setups, sessionFilter, paireFilter, patternFilter, fromDate, toDate, query])

  const exportCsv = () => {
    const rows = filtered.map((s) => ({
      date: s.date,
      session: s.session,
      paire: s.paire,
      pattern: s.patternM5,
      tracker: s.linkedTrackerId ?? "-",
      niveaux: getNiveauxSummary(s.niveaux),
      score: s.scoreNiveaux,
      dxy: s.dxyAligned ? "oui" : "non",
      tags: (s.tags ?? []).join(" | "),
      notes: s.notes ?? "",
      status: s.status,
    }))

    const header = Object.keys(rows[0] ?? {}).join(",")
    const csvBody = rows
      .map((r) =>
        Object.values(r)
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n")

    const csv = [header, csvBody].filter(Boolean).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `setups-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (setups.length === 0) {
    return (
      <div className="rounded-lg border border-border/80 bg-card/90 p-8 text-center shadow-[0_12px_30px_rgba(2,8,23,0.35)]">
        <p className="text-sm text-muted-foreground">
          Aucun setup enregistré pour le moment.
        </p>
      </div>
    )
  }

  const filterFields = (
    <>
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Recherche (tags, notes, paire, pattern...)"
        className="bg-secondary text-secondary-foreground border-border"
      />
      <Select value={sessionFilter} onValueChange={setSessionFilter}>
        <SelectTrigger className="bg-secondary text-secondary-foreground border-border">
          <SelectValue placeholder="Session" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toutes sessions</SelectItem>
          {sessionOptions.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={paireFilter} onValueChange={setPaireFilter}>
        <SelectTrigger className="bg-secondary text-secondary-foreground border-border">
          <SelectValue placeholder="Paire" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toutes paires</SelectItem>
          {paireOptions.map((p) => (
            <SelectItem key={p} value={p}>
              {p}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={patternFilter} onValueChange={setPatternFilter}>
        <SelectTrigger className="bg-secondary text-secondary-foreground border-border">
          <SelectValue placeholder="Pattern" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tous patterns</SelectItem>
          {patternOptions.map((p) => (
            <SelectItem key={p} value={p}>
              {p}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        type="date"
        value={fromDate}
        onChange={(e) => setFromDate(e.target.value)}
        className="bg-secondary text-secondary-foreground border-border"
      />
      <Input
        type="date"
        value={toDate}
        onChange={(e) => setToDate(e.target.value)}
        className="bg-secondary text-secondary-foreground border-border"
      />
    </>
  )

  return (
    <div className="rounded-lg border border-border/80 bg-card/90 overflow-x-auto shadow-[0_12px_30px_rgba(2,8,23,0.35)]">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <p className="text-xs text-muted-foreground">
          {filtered.length} setup{filtered.length > 1 ? "s" : ""} validé{filtered.length > 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={exportCsv}
            className="text-muted-foreground hover:text-foreground"
          >
            <Download className="mr-1 h-4 w-4" />
            Export CSV
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearSetups}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            Tout effacer
          </Button>
        </div>
      </div>
      <div className="border-b border-border px-4 py-3 md:hidden">
        <Collapsible open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
          <CollapsibleTrigger asChild>
            <Button
              variant="outline"
              className="w-full justify-between border-border bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              Filtres
              {mobileFiltersOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <div className="grid gap-3">{filterFields}</div>
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="hidden gap-3 border-b border-border px-4 py-3 md:grid md:grid-cols-2 xl:grid-cols-6">
        {filterFields}
      </div>
      <Table>
        <TableHeader>
          <TableRow className="border-border hover:bg-transparent">
            <TableHead className="text-muted-foreground">Date</TableHead>
            <TableHead className="text-muted-foreground">Session</TableHead>
            <TableHead className="text-muted-foreground">Paire</TableHead>
            <TableHead className="text-muted-foreground">Pattern M5</TableHead>
            <TableHead className="text-muted-foreground">Lien Tracker</TableHead>
            <TableHead className="text-muted-foreground">Niveaux clés</TableHead>
            <TableHead className="text-muted-foreground">Tags</TableHead>
            <TableHead className="text-muted-foreground">Notes</TableHead>
            <TableHead className="text-muted-foreground">Score</TableHead>
            <TableHead className="text-muted-foreground">Ratio</TableHead>
            <TableHead className="text-muted-foreground">Statut</TableHead>
            <TableHead className="text-muted-foreground sr-only">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.map((setup) => (
            <TableRow key={setup.id} className="border-border">
              <TableCell className="text-foreground text-xs">{setup.date}</TableCell>
              <TableCell className="text-foreground text-xs">{setup.session}</TableCell>
              <TableCell className="text-foreground text-xs font-mono">{setup.paire}</TableCell>
              <TableCell className="text-foreground text-xs">{setup.patternM5}</TableCell>
              <TableCell className="text-foreground text-xs">
                {setup.linkedTrackerId ? (
                  <Link href={`/dr-smt-tracker?setupId=${encodeURIComponent(setup.id)}`}>
                    <Badge variant="outline" className="border-primary/20 text-primary text-[10px] hover:bg-primary/5">
                      #{setup.linkedTrackerId.slice(0, 8)}
                    </Badge>
                  </Link>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="text-foreground text-xs max-w-[200px] truncate" title={getNiveauxSummary(setup.niveaux)}>
                {getNiveauxSummary(setup.niveaux)}
              </TableCell>
              <TableCell className="text-foreground text-xs">
                <div className="flex flex-wrap gap-1">
                  {(setup.tags ?? []).slice(0, 3).map((tag) => (
                    <Badge key={tag} variant="outline" className="border-primary/20 text-primary text-[10px]">
                      {tag}
                    </Badge>
                  ))}
                  {(setup.tags ?? []).length === 0 && <span className="text-muted-foreground">-</span>}
                </div>
              </TableCell>
              <TableCell className="text-foreground text-xs max-w-[220px] truncate" title={setup.notes || ""}>
                {setup.notes || "-"}
              </TableCell>
              <TableCell className="text-foreground text-xs">
                {(setup.scoreNiveaux % 1 === 0
                  ? setup.scoreNiveaux
                  : setup.scoreNiveaux.toFixed(1))}/3
              </TableCell>
              <TableCell className="text-foreground text-xs font-mono">{setup.rrRatio}</TableCell>
              <TableCell>
                <Badge className="bg-success/10 text-success border-success/20 hover:bg-success/20">
                  {setup.status}
                </Badge>
              </TableCell>
              <TableCell>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => removeSetup(setup.id)}
                  className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  aria-label={`Supprimer le setup du ${setup.date}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
