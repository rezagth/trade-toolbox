"use client"

import { useRef, useState } from "react"
import { EMOTIONS } from "@/lib/terminal/journal-calc"
import { FOLDED_GROUPS, groupsInOrder, FUNCTIONS } from "@/lib/terminal/functions"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { ErrorBox, fmt, Loading, Markdown, postJson, Tabs, useApi } from "./ui"

type Note = { id: string; kind: string; title: string; content: string; createdAt: string }
type Msg = { role: "user" | "assistant"; content: string }

export function AiPanel({ symbol }: { symbol: string }) {
  const notes = useApi<{ notes: Note[]; configured: boolean; engine?: "claude" | "rules" }>("/api/terminal/ai")
  const [mode, setMode] = useState<"brief" | "check" | "review" | "ask">("brief")
  const [syms, setSyms] = useState(() => [symbol || "EURUSD", "XAUUSD", "NAS100"].filter((v, i, a) => v && a.indexOf(v) === i).join(" "))
  const [out, setOut] = useState("")
  const [busy, setBusy] = useState(false)
  const [chat, setChat] = useState<Msg[]>([])
  const [q, setQ] = useState("")
  const [trade, setTrade] = useState({ symbol: symbol || "EURUSD", side: "long" as "long" | "short", entry: "", stop: "", target: "", setup: "", reason: "", emotion: "" })
  const abort = useRef<AbortController | null>(null)

  const run = async (body: Record<string, unknown>, onText: (t: string) => void) => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    let text = ""
    try {
      const res = await fetch("/api/terminal/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, accountId: localStorage.getItem("ttb-terminal-account") || null }), signal: ctl.signal })
      if (!res.ok || !res.body) { onText(`**Erreur : ${(await res.json().catch(() => ({}))).error ?? res.status}**`); return }
      const reader = res.body.getReader(), dec = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        text += dec.decode(value, { stream: true })
        onText(text)
      }
      notes.reload()
    } catch (e) {
      if ((e as Error).name !== "AbortError") onText(text + `\n\n**${(e as Error).message}**`)
    } finally {
      setBusy(false)
    }
    return text
  }
  const symbols = syms.split(/[\s,]+/).filter((s) => resolveSymbol(s)).slice(0, 10)
  const go = () => {
    setOut("")
    if (mode === "check") {
      const n = (v: string) => (v ? parseFloat(v.replace(",", ".")) : null)
      if (!n(trade.entry)) { setOut("**Indique au moins le prix d'entrée.**"); return }
      run({ mode, symbols, trade: { ...trade, entry: n(trade.entry), stop: n(trade.stop), target: n(trade.target), emotion: trade.emotion || null, setup: trade.setup || null, reason: trade.reason || null } }, setOut)
    } else run({ mode, symbols }, setOut)
  }
  const ask = async () => {
    if (!q.trim()) return
    const history = chat.slice(-10)
    const next: Msg[] = [...chat, { role: "user", content: q }, { role: "assistant", content: "" }]
    setChat(next)
    setQ("")
    await run({ mode: "ask", symbols, question: q, history }, (t) => setChat((c) => [...c.slice(0, -1), { role: "assistant", content: t }]))
  }
  const rr = (() => {
    const e = parseFloat(trade.entry), s = parseFloat(trade.stop), t = parseFloat(trade.target)
    return e && s && t ? Math.abs(t - e) / Math.abs(e - s) : null
  })()
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="t-bar">
        <Tabs value={mode} options={[["brief", "Briefing"], ["check", "Contrôle de trade"], ["review", "Bilan"], ["ask", "Question"]]} onChange={(m) => { setMode(m); setOut("") }} />
        <input value={syms} onChange={(e) => setSyms(e.target.value)} style={{ flex: 1, minWidth: 140 }} title="Symboles à analyser" />
        {busy && <button className="t-btn danger" onClick={() => abort.current?.abort()}>Arrêter</button>}
      </div>
      {notes.data && !notes.data.configured && <div className="t-pad t-muted" style={{ borderBottom: "1px solid var(--t-line, #222)" }}>Copilote <b className="t-amber">sans IA</b> : réponses calculées par règles à partir de tes données (gratuit). Avec une clé ANTHROPIC_API_KEY, Claude prend le relais et répond aussi aux questions libres.</div>}
      <div className="t-pb t-pad">
        {mode === "check" && (
          <div className="t-form" style={{ marginBottom: 8 }}>
            <label>Symbole<input value={trade.symbol} onChange={(e) => setTrade({ ...trade, symbol: e.target.value.toUpperCase() })} /></label>
            <label>Sens<select value={trade.side} onChange={(e) => setTrade({ ...trade, side: e.target.value as "long" | "short" })}><option value="long">Achat</option><option value="short">Vente</option></select></label>
            <label>Entrée<input value={trade.entry} onChange={(e) => setTrade({ ...trade, entry: e.target.value })} /></label>
            <label>Stop<input value={trade.stop} onChange={(e) => setTrade({ ...trade, stop: e.target.value })} /></label>
            <label>Objectif<input value={trade.target} onChange={(e) => setTrade({ ...trade, target: e.target.value })} /></label>
            <label>Setup<input value={trade.setup} onChange={(e) => setTrade({ ...trade, setup: e.target.value })} /></label>
            <label>Je me sens<select value={trade.emotion} onChange={(e) => setTrade({ ...trade, emotion: e.target.value })}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label>Gain / risque<input readOnly value={rr != null ? `${fmt(rr, 2)} R` : "—"} /></label>
            <label style={{ gridColumn: "1 / -1" }}>Pourquoi ce trade ?<textarea rows={2} value={trade.reason} onChange={(e) => setTrade({ ...trade, reason: e.target.value })} /></label>
          </div>
        )}
        {mode !== "ask" ? (
          <>
            <button className="t-btn primary" onClick={go} disabled={busy}>{busy ? "Analyse en cours…" : mode === "brief" ? "Générer le briefing" : mode === "check" ? "Contrôler le trade" : "Faire le bilan"}</button>
            {out && <div className="t-box" style={{ marginTop: 8 }}><Markdown text={out} /></div>}
            {!out && notes.data && notes.data.notes.filter((n) => n.kind === mode).length > 0 && (
              <>
                <div className="t-h" style={{ marginTop: 12 }}>Précédents</div>
                {notes.data.notes.filter((n) => n.kind === mode).slice(0, 8).map((n) => (
                  <details key={n.id} className="t-box" style={{ marginBottom: 4 }}>
                    <summary style={{ cursor: "pointer" }}><span className="t-muted">{new Date(n.createdAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" })}</span> {n.title}</summary>
                    <Markdown text={n.content} />
                  </details>
                ))}
              </>
            )}
          </>
        ) : (
          <>
            {chat.map((m, i) => (
              <div key={i} className="t-box" style={{ marginBottom: 6, borderColor: m.role === "user" ? "var(--t-amber)" : undefined }}>
                {m.role === "user" ? <b className="t-amber">{m.content}</b> : m.content ? <Markdown text={m.content} /> : <span className="t-muted">…</span>}
              </div>
            ))}
            {!chat.length && <div className="t-muted">Exemples : « Quel est mon pire créneau horaire et pourquoi ? », « Mon biais EURUSD tient-il avant le CPI américain ? », « Le contexte macro favorise-t-il l&apos;or cette semaine ? »</div>}
          </>
        )}
      </div>
      {mode === "ask" && (
        <div className="t-bar">
          <input style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && ask()} placeholder="Pose ta question au copilote…" />
          <button className="t-btn primary" onClick={ask} disabled={busy || !q.trim()}>Envoyer</button>
          {chat.length > 0 && <button className="t-btn" onClick={() => setChat([])}>Effacer</button>}
        </div>
      )}
    </div>
  )
}

type Alert = { id: string; symbol: string; kind: string; value: number; note: string | null; active: boolean; triggeredAt: string | null; lastValue: number | null; createdAt: string }

export function AlertsPanel({ symbol }: { symbol: string }) {
  const { data, error, reload } = useApi<{ alerts: Alert[]; kinds: Record<string, string>; telegram?: boolean }>("/api/terminal/alerts")
  const [f, setF] = useState({ symbol: symbol || "EURUSD", kind: "above", value: "", note: "" })
  const [msg, setMsg] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const create = async () => {
    try { await postJson("/api/terminal/alerts", { ...f, value: parseFloat(f.value.replace(",", ".")), note: f.note || null }); setF({ ...f, value: "", note: "" }); setMsg(null); reload(); window.dispatchEvent(new Event("ttb-alerte-creee")) } catch (e) { setMsg((e as Error).message) }
  }
  const del = async (id: string) => { await fetch(`/api/terminal/alerts?id=${id}`, { method: "DELETE" }); reload() }
  const rearm = async (id: string) => { await fetch(`/api/terminal/alerts?id=${id}`, { method: "PATCH" }); reload() }
  const askNotif = () => { if ("Notification" in window) Notification.requestPermission().then(() => reload()) }
  return (
    <div>
      <div className="t-pad t-muted" style={{ borderBottom: "1px solid var(--t-line, #222)" }}>
        Alertes vérifiées toutes les minutes tant que le terminal est ouvert (notification du navigateur), et toutes les 15 minutes par la tâche planifiée.{" "}
        {data.telegram ? <span className="t-up">Telegram actif : tu les reçois aussi sur ton téléphone.</span> : <span className="t-amber">Telegram non configuré : ajoute TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID sur Vercel pour les recevoir terminal fermé.</span>}
      </div>
      <div className="t-bar">
        <input value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value.toUpperCase() })} style={{ width: 90 }} />
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(data.kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} placeholder="valeur" style={{ width: 90 }} />
        <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="note (facultatif)" style={{ width: 160 }} />
        <button className="t-btn primary" onClick={create} disabled={!f.value}>Créer</button>
        {typeof window !== "undefined" && "Notification" in window && Notification.permission !== "granted" && <button className="t-btn" onClick={askNotif}>Activer les notifications</button>}
        {msg && <span className="t-down">{msg}</span>}
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Symbole</th><th className="l">Condition</th><th>Seuil</th><th>Dernière valeur</th><th className="l">État</th><th className="l">Note</th><th /></tr></thead>
        <tbody>
          {data.alerts.map((a) => (
            <tr key={a.id}>
              <td className="l t-amber">{a.symbol}</td><td className="l">{data.kinds[a.kind] ?? a.kind}</td><td>{a.value}</td><td className="t-muted">{fmt(a.lastValue, 4)}</td>
              <td className="l">{a.triggeredAt ? <span className="t-amber">déclenchée {new Date(a.triggeredAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" })}</span> : <span className="t-up">active</span>}</td>
              <td className="l t-muted">{a.note}</td>
              <td>{a.triggeredAt && <button className="t-btn" onClick={() => rearm(a.id)}>Réarmer</button>} <button className="t-btn danger" onClick={() => del(a.id)}>✕</button></td>
            </tr>
          ))}
          {!data.alerts.length && <tr><td colSpan={7} className="l t-muted">Aucune alerte.</td></tr>}
        </tbody>
      </table>
      <p className="t-dim t-pad">Les alertes sont vérifiées toutes les minutes tant que le terminal est ouvert (cours journaliers, données réelles uniquement).</p>
    </div>
  )
}

export function HelpPanel({ run }: { run: (cmd: string) => void }) {
  const groups = groupsInOrder()
  return (
    <div className="t-pad">
      <div className="t-box" style={{ borderColor: "var(--t-amber)", marginBottom: 8 }}>Tu ne sais pas quel écran ouvrir ? <a onClick={() => run("QA")} style={{ cursor: "pointer" }}><b className="t-amber">QA</b> : pose ta question</a> (« pourquoi le dollar monte ? », « le marché a-t-il peur ? »…). Au survol d&apos;un libellé souligné en pointillé, sa définition s&apos;affiche.</div>
      <div className="t-h">Ligne de commande</div>
      <p>Comme sur Bloomberg : un symbole seul (<code className="t-amber">NAS100</code>) ouvre sa fiche et le menu de ses fonctions ; un symbole suivi d&apos;une fonction l&apos;ouvre directement : <code className="t-amber">EURUSD GP 15M</code>, <code className="t-amber">XAUUSD DOSS</code>, <code className="t-amber">NAS100 NIV</code>, <code className="t-amber">GBPUSD FXF</code>, <code className="t-amber">AAPL FA</code>. Une fonction seule : <code className="t-amber">WB</code>, <code className="t-amber">WIRP</code>, <code className="t-amber">BOT</code>. Les touches de secteur (FX, IDX, EQ, CMD, GOVT, ECO, N, TECH, BIAS, QNT, PORT) ouvrent le menu d&apos;une classe d&apos;actifs. La commande s&apos;applique au panneau actif (bordure orange).</p>
      <div className="t-h">Raccourcis</div>
      <table className="t-table"><tbody>
        <tr><td className="l">/ ou Ctrl+K</td><td className="l">Aller à la ligne de commande</td></tr>
        <tr><td className="l">Alt+1 à Alt+4</td><td className="l">Choisir le panneau actif</td></tr>
        <tr><td className="l">Alt+M</td><td className="l">Agrandir ou réduire le panneau actif</td></tr>
        <tr><td className="l">↑ ↓ dans la ligne de commande</td><td className="l">Historique et suggestions</td></tr>
        <tr><td className="l">Carré de couleur du panneau</td><td className="l">Lier les panneaux : ceux de la même couleur suivent le même symbole</td></tr>
      </tbody></table>
      {groups.map((g) => {
        const table = (
          <table className="t-table"><tbody>
            {FUNCTIONS.filter((f) => f.group === g && !f.hidden).map((f) => (
              <tr key={f.code} data-click onClick={() => run(f.code)}><td className="t-amber" style={{ width: 50 }}>{f.code}</td><td className="l">{f.title}</td><td className="l t-muted">{f.help}{f.equityOnly ? " (actions US)" : ""}</td></tr>
            ))}
          </tbody></table>
        )
        return FOLDED_GROUPS.has(g) ? (
          <details key={g}><summary className="t-h" style={{ cursor: "pointer" }}>{g} ▸</summary>{table}</details>
        ) : <div key={g}><div className="t-h">{g}</div>{table}</div>
      })}
      <p className="t-dim">Raccourcis vers un onglet : INFL, EMPL, GROW, HOUS (USEC) ; LIQ, GLIQ, REC (USFIN) ; RISK, VOL, BRDT (SENT). Anciens codes : ECO ouvre USEC, SURP ouvre ESI, POST ouvre la fiche instrument. Le robot, le labo et les statistiques quant sont dans l&apos;app Quant (BOT, LABO ou QNT l&apos;ouvrent). Le terminal mesure et décrit ; il ne donne ni entrée, ni stop, ni objectif.</p>
    </div>
  )
}
