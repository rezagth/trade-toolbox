"use client"

import { useEffect, useMemo, useState } from "react"
import { detectFlags, EMOTIONS, readiness } from "@/lib/terminal/journal-calc"
import { breakdowns } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Card, Empty, Groups, useJ } from "./ui"

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

function Rules() {
  const { data, act } = useJ()
  const [text, setText] = useState("")
  const add = async () => { if (text.trim()) { await act({ action: "rule.save", rule: { text } }); setText("") } }
  return (
    <Card title="Mes règles de trading" sub="cochées = actives">
      <div className="j-col" style={{ gap: 8 }}>
        {data.rules.map((r) => (
          <div key={r.id} className="j-flex" style={{ flexWrap: "nowrap" }}>
            <input type="checkbox" aria-label={`Règle active : ${r.text}`} checked={r.active} onChange={() => act({ action: "rule.save", rule: { id: r.id, text: r.text, active: !r.active } })} />
            <span style={{ flex: 1, color: r.active ? "var(--text)" : "var(--dim)" }}>{r.text}</span>
            <button className="j-btn sm danger" aria-label={`Supprimer la règle ${r.text}`} onClick={() => act({ action: "rule.delete", id: r.id })}>✕</button>
          </div>
        ))}
        <div className="j-flex" style={{ flexWrap: "nowrap" }}><input aria-label="Nouvelle règle" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="ex. Après 2 pertes dans la journée, j'arrête" /><button className="j-btn" onClick={add} disabled={!text.trim()}>Ajouter</button></div>
      </div>
    </Card>
  )
}

export function PsyView({ rows, account }: ViewProps) {
  const { data, act } = useJ()
  const accounts = data.accounts.filter((a) => !a.archived)
  const [accId, setAccId] = useState(account?.id ?? accounts[0]?.id ?? "")
  const acc = accounts.find((a) => a.id === accId) ?? null
  const day = today()
  const war = data.warRoom.find((w) => w.date === day)
  const [self, setSelf] = useState<{ sleep: number | null; focus: number | null; stress: number | null; emotion: string | null }>({ sleep: null, focus: null, stress: null, emotion: null })
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (war) setSelf((s) => ({ ...s, sleep: s.sleep ?? war.sleepScore, focus: s.focus ?? war.focusScore, stress: s.stress ?? war.stressScore })) }, [war])
  const accTrades = useMemo(() => (acc ? data.trades.filter((t) => t.accountId === acc.id) : []), [acc, data.trades])
  const b = useMemo(() => breakdowns(rows), [rows])
  if (!acc) return <Empty>Crée un compte pour suivre ta psychologie de trading.</Empty>
  const r = readiness(acc, accTrades, self)
  const flags = detectFlags(acc, accTrades).slice(0, 40)
  const c = r.level === "green" ? "var(--up)" : r.level === "yellow" ? "var(--warn)" : "var(--down)"
  const scale = (k: "sleep" | "focus" | "stress", label: string, hint: string) => (
    <div className="j-flex"><span style={{ width: 110 }}>{label}</span><div className="j-seg" role="group" aria-label={label}>{[1, 2, 3, 4, 5].map((n) => <button key={n} data-on={self[k] === n ? "1" : "0"} aria-pressed={self[k] === n} onClick={() => setSelf((x) => ({ ...x, [k]: n }))}>{n}</button>)}</div><span className="j-note">{hint}</span></div>
  )
  return (
    <div className="j-col" style={{ gap: 16 }}>
      {accounts.length > 1 && <select aria-label="Compte suivi" value={accId} onChange={(e) => setAccId(e.target.value)} style={{ width: "auto", alignSelf: "flex-start" }}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>}
      <div className="j-row">
        <section className="j-card" style={{ borderColor: c }}>
          <div className="j-lb">État du jour · {acc.label}</div>
          <div className="j-flex" style={{ alignItems: "baseline", marginTop: 8 }}><span className="mo" style={{ fontSize: 40, fontWeight: 600, color: c }}>{r.score}</span><span className="j-muted">/ 100</span></div>
          <b style={{ color: c }}>{r.verdict}</b>
          {r.reasons.length > 0 && <ul style={{ margin: "8px 0 0 18px", padding: 0, lineHeight: 1.7, color: "var(--muted)" }}>{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </section>
        <Card title="Check-in avant la séance" sub={war ? "check-in du jour enregistré" : "pas encore enregistré aujourd'hui"}>
          <div className="j-col">
            {scale("sleep", "Sommeil", "1 mauvais · 5 excellent")}
            {scale("focus", "Concentration", "1 dispersé · 5 très concentré")}
            {scale("stress", "Sérénité", "1 très stressé · 5 serein")}
            <div className="j-flex"><span style={{ width: 110 }}>Émotion</span><select aria-label="Émotion" value={self.emotion ?? ""} onChange={(e) => setSelf((x) => ({ ...x, emotion: e.target.value || null }))} style={{ width: "auto" }}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></div>
            <div className="j-flex"><button className="j-btn pri" onClick={async () => { await act({ action: "checkin.save", checkin: { date: day, sleep: self.sleep, focus: self.focus, stress: self.stress, decision: r.level } }); setSaved(true) }}>Enregistrer le check-in</button>{saved && <span className="j-up">Enregistré</span>}</div>
          </div>
        </Card>
      </div>
      <Rules />
      <div className="j-row">
        <Card title="Résultat selon l'émotion à l'entrée"><Groups groups={b.emotion} empty="Renseigne l'émotion à l'entrée dans la fiche de tes trades" /></Card>
        <Card title="Coût des erreurs"><Groups groups={b.mistake} empty="Aucune erreur notée" /></Card>
        <Card title="Après une perte ou un gain"><Groups groups={b.after} /></Card>
        <Card title="Rang du trade dans la journée"><Groups groups={b.rank} /></Card>
      </div>
      <Card title="Alertes comportementales" sub="revanche, surtrading, série de pertes, risque trop élevé, stop absent, trade après la limite du jour, émotion à risque">
        <div className="j-scroll"><table className="j-t">
          <tbody>
            {flags.map((f, i) => <tr key={i}><td className="mo j-muted" style={{ width: 110 }}>{f.date}</td><td style={{ color: f.severity === 3 ? "var(--down)" : f.severity === 2 ? "var(--warn)" : "var(--muted)" }}>{"●".repeat(f.severity)} {f.label}</td><td className="j-muted" style={{ whiteSpace: "normal" }}>{f.detail}</td></tr>)}
            {!flags.length && <tr><td className="j-up">Aucun comportement à risque détecté.</td></tr>}
          </tbody>
        </table></div>
      </Card>
    </div>
  )
}
