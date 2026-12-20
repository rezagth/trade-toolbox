"use client"

import { useEffect, useMemo, useState } from "react"
import { enrich, mondayOf, summarize } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Kpi, num, pct, result, rr, Seg, tone, usd, useJ, type Review } from "./ui"

const todayParis = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

export function ReviewsView(_: ViewProps) {
  const { data, act } = useJ()
  const [kind, setKind] = useState<"day" | "week">("day")
  const [date, setDate] = useState(todayParis)
  const key = kind === "week" ? mondayOf(date) : date
  const saved = data.reviews.find((r) => r.kind === kind && r.date === key)
  const [form, setForm] = useState<Partial<Review>>({})
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { setForm(saved ?? {}); setMsg(null) }, [saved, key, kind])
  const ids = new Set(data.accounts.filter((a) => !a.archived).map((a) => a.id))
  const rows = useMemo(() => enrich(data.trades.filter((t) => ids.has(t.accountId))).filter((x) => (kind === "day" ? x.date === key : x.week === key)), [data.trades, kind, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const s = summarize(rows)
  const fields: [keyof Review, string, string][] = kind === "day"
    ? [["plan", "Plan avant la séance", "Biais, niveaux, scénarios, ce que je ne ferai pas"], ["recap", "Bilan de la séance", "Ce qui s'est passé, respect du plan"], ["good", "Ce qui a marché", ""], ["fix", "À corriger demain", ""]]
    : [["good", "Ce qui a marché cette semaine", ""], ["fix", "À corriger la semaine prochaine", ""], ["plan", "Plan de la semaine prochaine", "Actifs, événements, objectifs de process"], ["recap", "Notes libres", ""]]
  const save = async () => {
    try { await act({ action: "review.save", review: { kind, date: key, plan: form.plan ?? null, recap: form.recap ?? null, good: form.good ?? null, fix: form.fix ?? null, mood: form.mood ?? null } }); setMsg("Enregistré") } catch (e) { setMsg((e as Error).message) }
  }
  const recent = data.reviews.filter((r) => r.kind === kind).slice(0, 12)
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-flex">
        <Seg label="Type de revue" value={kind} onChange={setKind} options={[["day", "Jour"], ["week", "Semaine"]]} />
        <button className="j-btn sm" aria-label="Précédent" onClick={() => setDate(addDays(date, kind === "week" ? -7 : -1))}>‹</button>
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: "auto" }} />
        <button className="j-btn sm" aria-label="Suivant" onClick={() => setDate(addDays(date, kind === "week" ? 7 : 1))}>›</button>
        {kind === "week" && <span className="j-note">semaine du {key}</span>}
      </div>
      <div className="j-kpis">
        <Kpi label="Trades" value={s.n} sub={`${s.wins} G · ${s.losses} P`} />
        <Kpi label="Résultat" value={result(s)} cls={tone(s.useR ? s.totalR : s.net)} sub={usd(s.net)} />
        <Kpi label="Réussite" value={pct(s.winRate)} />
        <Kpi label="R total" value={rr(s.totalR, 1)} cls={tone(s.totalR)} sub={`${s.nR} trades avec stop`} />
        <Kpi label="Erreurs notées" value={rows.filter((x) => x.t.mistakes?.length).length} cls={rows.some((x) => x.t.mistakes?.length) ? "j-warn" : "j-up"} />
      </div>
      <div className="j-row">
        {fields.map(([k, label, ph]) => (
          <label key={k} className="j-field" style={{ flex: "1 1 380px" }}><span>{label}</span><textarea rows={6} value={(form[k] as string) ?? ""} placeholder={ph} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></label>
        ))}
      </div>
      <div className="j-flex">
        <span className="j-muted">Humeur</span>
        <div className="j-seg" role="group" aria-label="Humeur">{[1, 2, 3, 4, 5].map((n) => <button key={n} data-on={form.mood === n ? "1" : "0"} aria-pressed={form.mood === n} onClick={() => setForm((f) => ({ ...f, mood: n }))}>{n}</button>)}</div>
        <button className="j-btn pri" onClick={save}>Enregistrer la revue</button>
        {msg && <span className={msg === "Enregistré" ? "j-up" : "j-err"}>{msg}</span>}
      </div>
      {recent.length > 0 && (
        <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="j-scroll"><table className="j-t">
            <thead><tr><th style={{ width: "16%" }}>{kind === "day" ? "Jour" : "Semaine du"}</th><th style={{ width: "10%" }}>Humeur</th><th style={{ width: "74%" }}>{kind === "day" ? "À corriger" : "À corriger la semaine suivante"}</th></tr></thead>
            <tbody>{recent.map((r) => <tr key={r.date} data-click onClick={() => setDate(r.date)}><td className="mo">{r.date}</td><td className="mo">{r.mood ? `${num(r.mood, 0)}/5` : "—"}</td><td className="j-muted" style={{ whiteSpace: "normal" }}>{(r.fix || r.recap || "—").slice(0, 180)}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </div>
  )
}
