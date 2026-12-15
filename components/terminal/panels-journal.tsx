"use client"

import { useEffect, useMemo, useState } from "react"
import { computeStats, detectFlags, EMOTIONS, localParts, MISTAKES, netOf, PROGRAMS, propProgress, readiness, riskAmount, rMultiple, type AccountLike, type TradeLike } from "@/lib/terminal/journal-calc"
import { Card, ErrorBox, fmt, fmtSigned, Gauge, Kpi, Loading, money, Pill, postJson, Spark, Tabs, tone, useApi } from "./ui"
import { edgeStats, passProbability } from "@/lib/terminal/quant-calc"

type Account = AccountLike & { id: string; login: string; label: string; firm: string | null; program: string | null; currency: string; size: number }
type Trade = TradeLike & { id: string; ticket: string; openTime: string; closeTime: string | null; emotionAfter: string | null; confidence: number | null; tags: string | null; notes: string | null; checklist: string[]; mistakes: string[]; createdAt?: string }
type Review = { kind: "day" | "week"; date: string; plan: string | null; recap: string | null; good: string | null; fix: string | null; mood: number | null }
type WarRoom = { date: string; session: string; sleepScore: number | null; focusScore: number | null; stressScore: number | null; decision: string | null }
type Setup = { id: string; name: string; code: string | null; color: string | null; description: string | null; checklist: string[] }
type Rule = { id: string; text: string; active: boolean }
type Journal = { accounts: Account[]; accountId: string | null; trades: (Trade & { comment: string | null })[]; reviews: Review[]; warRoom: WarRoom[]; setups: Setup[]; rules: Rule[]; legacy: { playbooks: number; notes: number } }

const ACC_KEY = "ttb-terminal-account"

/** Données du journal partagées entre les panneaux (rechargées quand un panneau modifie quelque chose). */
function useJournal() {
  const [acc, setAcc] = useState<string>("")
  useEffect(() => { setAcc(localStorage.getItem(ACC_KEY) ?? "") }, [])
  const api = useApi<Journal>(`/api/terminal/journal${acc ? `?account=${acc}` : ""}`)
  const { reload } = api
  useEffect(() => {
    const h = () => reload()
    window.addEventListener("ttb-journal", h)
    return () => window.removeEventListener("ttb-journal", h)
  }, [reload])
  const choose = (id: string) => { localStorage.setItem(ACC_KEY, id); setAcc(id) }
  const account = api.data?.accounts.find((a) => a.id === api.data?.accountId) ?? null
  return { ...api, account, choose }
}
const changed = () => window.dispatchEvent(new Event("ttb-journal"))
const action = async (body: Record<string, unknown>) => { const r = await postJson("/api/terminal/journal", body); changed(); return r }

function AccountBar({ j, extra }: { j: ReturnType<typeof useJournal>; extra?: React.ReactNode }) {
  const [edit, setEdit] = useState<Account | "new" | null>(null)
  return (
    <div className="t-bar">
      {j.data && j.data.accounts.length > 0 && (
        <select value={j.data.accountId ?? ""} onChange={(e) => j.choose(e.target.value)}>
          {j.data.accounts.map((a) => <option key={a.id} value={a.id}>{a.label} · {a.login}</option>)}
        </select>
      )}
      {j.account && <button className="t-btn" onClick={() => setEdit(j.account)}>Compte</button>}
      <button className="t-btn" onClick={() => setEdit("new")}>+ Compte</button>
      {extra}
      {edit && <AccountModal initial={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function AccountModal({ initial, onClose }: { initial: Account | null; onClose: () => void }) {
  const [a, setA] = useState(() => initial ?? { id: "", login: "", label: "", firm: "The5ers", program: "BOOTCAMP", currency: "USD", size: 5000, stageIndex: 0, stages: PROGRAMS.BOOTCAMP.stages.map(([name, size, target]) => ({ name, size, target })), stageFrom: null, maxLossPct: 5, dailyLossPct: null, riskMaxPct: 2, maxTradesPerDay: 5, slRequired: true })
  const [err, setErr] = useState<string | null>(null)
  const applyProgram = (k: string) => {
    const p = PROGRAMS[k]
    setA((x) => ({ ...x, program: k, firm: p.firm || x.firm, maxLossPct: p.maxLossPct, dailyLossPct: p.dailyLossPct, slRequired: p.slRequired, riskMaxPct: p.riskMaxPct, stageIndex: 0, stages: p.stages.map(([name, size, target]) => ({ name, size: size || x.size, target })) }))
  }
  const set = (k: string, v: unknown) => setA((x) => ({ ...x, [k]: v }))
  const save = async () => {
    try {
      const stage = a.stages[a.stageIndex]
      await action({ action: "account.save", account: { ...a, id: a.id || undefined, size: stage?.size || a.size, dailyLossPct: a.dailyLossPct || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-h">{initial ? "Modifier le compte" : "Nouveau compte de trading"}</div>
        <div className="t-form">
          <label>Programme<select value={a.program ?? ""} onChange={(e) => applyProgram(e.target.value)}>{Object.entries(PROGRAMS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></label>
          <label>Numéro de compte<input value={a.login} onChange={(e) => set("login", e.target.value)} /></label>
          <label>Nom<input value={a.label} onChange={(e) => set("label", e.target.value)} placeholder="Bootcamp 20K (5K)" /></label>
          <label>Société<input value={a.firm ?? ""} onChange={(e) => set("firm", e.target.value)} /></label>
          <label>Perte max (% du capital)<input type="number" value={a.maxLossPct} onChange={(e) => set("maxLossPct", +e.target.value)} /></label>
          <label>Perte max du jour (%, vide = aucune)<input type="number" value={a.dailyLossPct ?? ""} onChange={(e) => set("dailyLossPct", e.target.value ? +e.target.value : null)} /></label>
          <label>Risque max par trade (%)<input type="number" step="0.1" value={a.riskMaxPct} onChange={(e) => set("riskMaxPct", +e.target.value)} /></label>
          <label>Trades max par jour<input type="number" value={a.maxTradesPerDay} onChange={(e) => set("maxTradesPerDay", +e.target.value)} /></label>
          <label>Stop loss obligatoire<select value={a.slRequired ? "1" : "0"} onChange={(e) => set("slRequired", e.target.value === "1")}><option value="1">Oui</option><option value="0">Non</option></select></label>
          <label>Étape en cours<select value={a.stageIndex} onChange={(e) => set("stageIndex", +e.target.value)}>{a.stages.map((s, i) => <option key={i} value={i}>{s.name}</option>)}</select></label>
          <label>Début de l&apos;étape (vide = tout l&apos;historique)<input type="date" value={a.stageFrom?.slice(0, 10) ?? ""} onChange={(e) => set("stageFrom", e.target.value || null)} /></label>
        </div>
        <div className="t-h">Étapes</div>
        <table className="t-table">
          <thead><tr><th className="l">Étape</th><th>Capital ($)</th><th>Objectif (%)</th></tr></thead>
          <tbody>
            {a.stages.map((s, i) => (
              <tr key={i}>
                <td className="l"><input value={s.name} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ width: 160 }} /></td>
                <td><input type="number" value={s.size} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, size: +e.target.value } : x)))} /></td>
                <td><input type="number" value={s.target} onChange={(e) => set("stages", a.stages.map((x, j) => (j === i ? { ...x, target: +e.target.value } : x)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="t-muted">Valeurs du programme à vérifier selon ton offre exacte.</p>
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
          <button className="t-btn" onClick={onClose}>Annuler</button>
          <button className="t-btn primary" onClick={save} disabled={!a.login || !a.label}>Enregistrer</button>
        </div>
      </div>
    </div>
  )
}

type ImportRes = { found: number; added: number; duplicates: number; completed?: number; expected: number | null; skipped: number; withStop?: number; ordersFile?: boolean }
type AtlasRes = { accounts: { login: string; label: string; created: boolean; found: number; added: number; duplicates: number; updated: number }[]; setupsAdded: number; reviews: number; classified: number }

/** Les rapports MT5 sont souvent en UTF-16 : on détecte l'encodage avant de lire. */
function decodeReport(buf: ArrayBuffer) {
  const b = new Uint8Array(buf)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b)
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b)
  let zeros = 0
  const n = Math.min(b.length, 400)
  for (let i = 1; i < n; i += 2) if (b[i] === 0) zeros++
  return new TextDecoder(zeros > n / 4 ? "utf-16le" : "utf-8").decode(b)
}

function ImportModal({ accountId, onClose }: { accountId: string | null; onClose: () => void }) {
  const [format, setFormat] = useState<"tradelocker" | "paste" | "csv" | "mt5" | "atlas">(accountId ? "tradelocker" : "atlas")
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState("")
  const [serverTz, setServerTz] = useState<"ny" | "paris">("ny")
  const [res, setRes] = useState<ImportRes | null>(null)
  const [atlas, setAtlas] = useState<AtlasRes | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setErr(null); setBusy(true)
    try {
      if (format === "atlas") setAtlas((await action({ action: "atlas.import", text })) as AtlasRes)
      else setRes((await action({ action: "trades.import", accountId, text, format, tz: "Europe/Paris", serverTz })) as ImportRes)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const file = async (f: File | undefined) => {
    if (!f) return
    setFileName(f.name); setRes(null)
    setText(format === "mt5" ? decodeReport(await f.arrayBuffer()) : await f.text())
  }
  const [tl, setTl] = useState<{ trades?: { name: string; text: string }; orders?: { name: string; text: string } }>({})
  const tlFile = async (kind: "trades" | "orders", f: File | undefined) => {
    if (!f) return
    const next = { ...tl, [kind]: { name: f.name, text: await f.text() } }
    setTl(next); setRes(null); setErr(null)
    setFileName([next.trades?.name, next.orders?.name].filter(Boolean).join(" + "))
    setText([next.trades?.text, next.orders?.text].filter(Boolean).join("\n<<<FICHIER>>>\n"))
  }
  const tabs: [typeof format, string][] = accountId ? [["tradelocker", "TradeLocker (The5ers)"], ["paste", "Coller depuis The5ers"], ["mt5", "Rapport MT5"], ["csv", "Fichier CSV"], ["atlas", "Depuis Atlas"]] : [["atlas", "Depuis Atlas"]]
  const isFile = format === "csv" || format === "mt5" || format === "tradelocker"
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-h">Importer des trades</div>
        <div className="t-row" style={{ marginBottom: 6 }}>
          <Tabs value={format} options={tabs} onChange={(f) => { setFormat(f); setText(""); setFileName(""); setTl({}); setRes(null); setAtlas(null); setErr(null) }} />
        </div>
        <p className="t-muted">{{
          tradelocker: "Dans TradeLocker, exporte en CSV l'historique des trades (« Trades History ») ET l'historique des ordres (« Orders History »), puis choisis-les ci-dessous (un bouton par fichier). Le second fichier porte les stops : le stop retenu est celui posé à l'entrée, qui donne le vrai risque et le résultat en R. Tu peux réimporter à tout moment : rien n'est créé en double et les stops manquants sont complétés.",
          paste: "Dans l'historique de ton compte The5ers, sélectionne tout le tableau des trades (avec la ligne « Trades: »), copie, puis colle ici. Les heures sont lues à l'heure de Paris. Ce tableau ne contient pas les stops : importe ensuite le rapport MT5 pour les ajouter.",
          mt5: "Dans MetaTrader 5 : onglet Historique, vue « Positions », clic droit › Rapport › HTML. Le stop loss, le take profit et le commentaire de chaque trade sont repris ; un trade dont le commentaire contient le code d'un setup est classé tout seul.",
          csv: "Export MT4/MT5, cTrader ou maison : colonnes reconnues par leur intitulé (Symbol, Type, Volume, Open Time, Open Price, S/L, T/P, Close Time, Close Price, Commission, Swap, Profit).",
          atlas: "Dans Atlas Journal, clique sur « Envoyer au terminal », puis colle ici. Comptes, trades, stops, setups, émotions, notes et revues sont repris. Tu peux recommencer à tout moment : rien n'est créé en double, et ce que tu as rempli dans Atlas remplace l'ancienne valeur (une case vide dans Atlas n'efface rien).",
        }[format]}</p>
        {isFile ? (
          <div className="t-row">
            {format === "tradelocker" ? (
              <>
                <label className="t-row">1. Historique des trades<input type="file" accept=".csv" onChange={(e) => tlFile("trades", e.target.files?.[0])} /></label>
                <label className="t-row">2. Historique des ordres (stops)<input type="file" accept=".csv" onChange={(e) => tlFile("orders", e.target.files?.[0])} /></label>
              </>
            ) : <input type="file" accept={format === "mt5" ? ".html,.htm" : ".csv,.txt"} onChange={(e) => file(e.target.files?.[0])} />}
            {format === "mt5" && <label className="t-row">Heure du rapport<select value={serverTz} onChange={(e) => setServerTz(e.target.value as "ny" | "paris")}><option value="ny">Heure serveur MT5 (UTC+2, +3 en été)</option><option value="paris">Heure de Paris</option></select></label>}
            {fileName && <span className="t-muted">{fileName}</span>}
          </div>
        ) : (
          <textarea rows={12} style={{ width: "100%" }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Colle ici…" />
        )}
        {res && (
          <div className="t-box" style={{ marginTop: 6 }}>
            {res.found} trades lus, <b className="t-up">{res.added} ajoutés</b>, {res.duplicates} déjà présents{res.completed ? ` (dont ${res.completed} complétés : stop, objectif ou commentaire)` : ""}{res.skipped ? `, ${res.skipped} lignes ignorées` : ""}.
            {res.withStop != null && <div className={res.ordersFile ? "t-dim" : "t-amber"}>{res.ordersFile ? `${res.withStop} trade(s) sur ${res.found} avec leur stop d'origine.` : "Historique des ordres absent : ajoute le fichier « Orders History » pour récupérer les stops."}</div>}
            {res.expected != null && res.expected > res.found && <div className="t-amber">Le relevé annonce {res.expected} trades : il en manque {res.expected - res.found}. Vérifie que tout le tableau a été copié (pages suivantes comprises).</div>}
          </div>
        )}
        {atlas && (
          <div className="t-box" style={{ marginTop: 6 }}>
            {atlas.accounts.map((a) => (
              <div key={a.login}>{a.label} · {a.login}{a.created ? " (compte créé)" : ""} : {a.found} trades lus, <b className="t-up">{a.added} ajoutés</b>, {a.updated} mis à jour, {a.duplicates - a.updated} inchangés.</div>
            ))}
            <div className="t-muted">{atlas.setupsAdded} setup{atlas.setupsAdded > 1 ? "s" : ""} ajouté{atlas.setupsAdded > 1 ? "s" : ""}, {atlas.reviews} revue{atlas.reviews > 1 ? "s" : ""} reprise{atlas.reviews > 1 ? "s" : ""}{atlas.classified ? `, ${atlas.classified} trades classés par leur code` : ""}.</div>
          </div>
        )}
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
          <button className="t-btn" onClick={onClose}>Fermer</button>
          <button className="t-btn primary" onClick={run} disabled={!text.trim() || busy}>{busy ? "Import…" : "Importer"}</button>
        </div>
      </div>
    </div>
  )
}

function TradeDrawer({ t, account, setups, onClose }: { t: Trade & { comment?: string | null }; account: Account; setups: Setup[]; onClose: () => void }) {
  const [x, setX] = useState(t)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof Trade, v: unknown) => setX((o) => ({ ...o, [k]: v }))
  const save = async () => {
    try {
      await action({ action: "trade.update", trade: { id: x.id, stopLoss: x.stopLoss || null, takeProfit: x.takeProfit || null, setup: x.setup || null, style: x.style || null, emotionBefore: x.emotionBefore || null, emotionAfter: x.emotionAfter || null, confidence: x.confidence || null, planFollowed: x.planFollowed ?? null, mistakes: x.mistakes, checklist: x.checklist, tags: x.tags || null, notes: x.notes || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  const r = rMultiple(x), risk = riskAmount(x), size = account.stages[account.stageIndex]?.size || account.size
  const lib = setups.find((s) => s.name === x.setup)
  return (
    <div className="t-modal" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div className="t-h">{x.symbol} · {x.side === "long" ? "achat" : "vente"} · {x.volume} lots · ticket {x.ticket}</div>
          <b className={tone(netOf(x))}>{money(netOf(x))}</b>
        </div>
        <div className="t-kpis">
          <Kpi label="Entrée → sortie" value={`${x.openPrice} → ${x.closePrice ?? "ouvert"}`} />
          <Kpi label="Risque" value={risk ? `${money(risk)} · ${fmt((risk / size) * 100)} %` : "stop à saisir"} cls={risk && (risk / size) * 100 > account.riskMaxPct ? "t-down" : ""} />
          <Kpi label="Multiple de R" value={r != null ? `${fmtSigned(r)} R` : "—"} cls={tone(r)} />
          <Kpi label="Durée" value={x.closeTime ? `${Math.round((Date.parse(x.closeTime) - Date.parse(x.openTime)) / 60000)} min` : "—"} />
        </div>
        <div className="t-form" style={{ marginTop: 8 }}>
          <label>Stop loss<input type="number" step="any" value={x.stopLoss ?? ""} onChange={(e) => set("stopLoss", e.target.value ? +e.target.value : null)} /></label>
          <label>Take profit<input type="number" step="any" value={x.takeProfit ?? ""} onChange={(e) => set("takeProfit", e.target.value ? +e.target.value : null)} /></label>
          <label>Setup<input value={x.setup ?? ""} onChange={(e) => set("setup", e.target.value)} list="ttb-setups" placeholder={setups.length ? "choisis ou écris" : "écris le nom"} /></label>
          <label>Style<select value={x.style ?? ""} onChange={(e) => set("style", e.target.value || null)}><option value="">—</option><option value="day">Day trading</option><option value="swing">Swing</option></select></label>
          <label>Émotion avant<select value={x.emotionBefore ?? ""} onChange={(e) => set("emotionBefore", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Émotion après<select value={x.emotionAfter ?? ""} onChange={(e) => set("emotionAfter", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Confiance (1 à 5)<input type="number" min={1} max={5} value={x.confidence ?? ""} onChange={(e) => set("confidence", e.target.value ? +e.target.value : null)} /></label>
          <label>Plan respecté<select value={x.planFollowed == null ? "" : x.planFollowed ? "1" : "0"} onChange={(e) => set("planFollowed", e.target.value === "" ? null : e.target.value === "1")}><option value="">—</option><option value="1">Oui</option><option value="0">Non</option></select></label>
        </div>
        {x.comment && <p className="t-muted">Commentaire MT5 : {x.comment}</p>}
        {lib && lib.checklist.length > 0 && (
          <>
            <div className="t-h">Checklist « {lib.name} » ({lib.checklist.filter((c) => x.checklist.includes(c)).length}/{lib.checklist.length})</div>
            <div className="t-col">
              {lib.checklist.map((c) => (
                <label key={c} className="t-row"><input type="checkbox" checked={x.checklist.includes(c)} onChange={() => set("checklist", x.checklist.includes(c) ? x.checklist.filter((y) => y !== c) : [...x.checklist, c])} />{c}</label>
              ))}
            </div>
          </>
        )}
        <div className="t-h">Erreurs</div>
        <div className="t-row">
          {Object.entries(MISTAKES).map(([k, l]) => (
            <button key={k} className="t-btn" data-on={x.mistakes.includes(k) ? "1" : "0"} onClick={() => set("mistakes", x.mistakes.includes(k) ? x.mistakes.filter((m) => m !== k) : [...x.mistakes, k])}>{l}</button>
          ))}
        </div>
        <label className="t-col" style={{ marginTop: 8 }}><span className="t-muted">Étiquettes</span><input value={x.tags ?? ""} onChange={(e) => set("tags", e.target.value)} placeholder="ex. london-open, A+" /></label>
        <label className="t-col" style={{ marginTop: 6 }}><span className="t-muted">Notes (pourquoi l&apos;entrée, gestion, leçon)</span><textarea rows={5} value={x.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></label>
        {err && <div className="t-err">{err}</div>}
        <div className="t-row" style={{ marginTop: 10, justifyContent: "space-between" }}>
          <button className="t-btn danger" onClick={async () => { if (confirm("Supprimer ce trade du journal ?")) { await action({ action: "trade.delete", id: x.id }); onClose() } }}>Supprimer</button>
          <div className="t-row"><button className="t-btn" onClick={onClose}>Annuler</button><button className="t-btn primary" onClick={save}>Enregistrer</button></div>
        </div>
      </div>
    </div>
  )
}

/** Rappel d'import : le journal se remplit après coup, par import des fichiers du courtier. */
function ImportReminder({ trades, onImport }: { trades: Trade[]; onImport: () => void }) {
  const last = Math.max(0, ...trades.map((t) => Date.parse(t.createdAt ?? "") || 0))
  const lastTrade = Math.max(0, ...trades.map((t) => Date.parse(t.closeTime ?? t.openTime) || 0))
  if (!last) return null
  const days = Math.floor((Date.now() - last) / 86_400_000)
  const old = days >= 7
  return (
    <div className={old ? "t-msg t-amber" : "t-dim"} style={{ padding: "3px 8px" }}>
      Dernier import {days === 0 ? "aujourd'hui" : days === 1 ? "hier" : `il y a ${days} jours`}
      {lastTrade ? ` · dernier trade le ${new Date(lastTrade).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}` : ""}
      {old && <> · pense à réimporter tes deux fichiers (trades et ordres) <button className="t-btn" onClick={onImport} style={{ marginLeft: 6 }}>Importer</button></>}
    </div>
  )
}

export function JournalPanel() {
  const j = useJournal()
  const [imp, setImp] = useState(false)
  const [open, setOpen] = useState<Trade | null>(null)
  const [filter, setFilter] = useState<"all" | "win" | "loss" | "nosl" | "long" | "short">("all")
  const [q, setQ] = useState("")
  const [sym, setSym] = useState("")
  const [setupF, setSetupF] = useState("")
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const acc = j.account
  const trades = j.data.trades.filter((t) =>
    (filter === "all" || (filter === "win" && netOf(t) > 0) || (filter === "loss" && netOf(t) < 0) || (filter === "nosl" && !t.stopLoss) || filter === t.side) &&
    (!sym || t.symbol === sym) && (!setupF || (setupF === "__none__" ? !t.setup : t.setup === setupF)) &&
    (!q || `${t.symbol} ${t.setup ?? ""} ${t.tags ?? ""} ${t.notes ?? ""} ${t.comment ?? ""}`.toLowerCase().includes(q.toLowerCase())))
  const setups = [...new Set([...j.data.setups.map((s) => s.name), ...j.data.trades.map((t) => t.setup).filter(Boolean)])] as string[]
  const symbols = [...new Set(j.data.trades.map((t) => t.symbol))].sort()
  const todo = j.data.trades.filter((t) => !t.setup).length
  const color = (name: string | null) => j.data!.setups.find((s) => s.name === name)?.color ?? undefined
  const saveSl = async (t: Trade, k: "stopLoss" | "takeProfit", v: string) => {
    const n = v ? parseFloat(v.replace(",", ".")) : null
    if (n === (t[k] ?? null) || (n != null && !(n > 0))) return
    await action({ action: "trade.update", trade: { id: t.id, [k]: n } })
  }
  const size = acc ? acc.stages[acc.stageIndex]?.size || acc.size : 0
  // Avec un seul setup, classer n'apprend rien : la colonne et le filtre n'apparaissent que si les trades en utilisent au moins deux.
  const showSetup = new Set(j.data.trades.map((t) => t.setup).filter(Boolean)).size > 1
  const showEmotion = j.data.trades.some((t) => t.emotionBefore || t.mistakes.length)
  const nCols = 11 + (showSetup ? 1 : 0) + (showEmotion ? 1 : 0)
  return (
    <div>
      <AccountBar j={j} extra={<><button className="t-btn primary" onClick={() => setImp(true)}>Importer</button>{acc && <>
        <Tabs value={filter} options={[["all", "Tous"], ["win", "Gagnants"], ["loss", "Perdants"], ["long", "Achats"], ["short", "Ventes"], ["nosl", "Stop à saisir"]]} onChange={setFilter} />
        <select value={sym} onChange={(e) => setSym(e.target.value)}><option value="">Tous les actifs</option>{symbols.map((x) => <option key={x}>{x}</option>)}</select>
        {showSetup && <select value={setupF} onChange={(e) => setSetupF(e.target.value)}><option value="">Tous les setups</option>{setups.map((x) => <option key={x}>{x}</option>)}<option value={"__none__"}>À classer ({todo})</option></select>}
        <input placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 120 }} /></>}</>} />
      <datalist id="ttb-setups">{setups.map((s) => <option key={s} value={s} />)}</datalist>
      {acc && <ImportReminder trades={j.data.trades} onImport={() => setImp(true)} />}
      {!acc ? <div className="t-msg">Clique sur « Importer › Depuis Atlas » pour reprendre ton journal Atlas, ou crée ton compte (« + Compte ») puis importe tes trades depuis The5ers, MT5 ou un CSV.</div> : (
        <table className="t-table">
          <thead><tr><th className="l">Ouverture (Paris)</th><th className="l">Symbole</th><th className="l">Sens</th><th>Lots</th><th>Entrée</th><th>Sortie</th><th>Stop loss</th><th>Take profit</th><th>Risque %</th><th>R</th><th>Net</th>{showSetup && <th className="l">Setup</th>}{showEmotion && <th className="l">Émotion</th>}</tr></thead>
          <tbody>
            {trades.map((t) => {
              const r = rMultiple(t), risk = riskAmount(t), lp = localParts(t.openTime)
              const over = risk && (risk / size) * 100 > acc.riskMaxPct
              return (
                <tr key={t.id} data-click onClick={() => setOpen(t)}>
                  <td className="l">{lp.date.slice(5)} {String(lp.hour).padStart(2, "0")}:{new Date(t.openTime).toISOString().slice(14, 16)}</td>
                  <td className="l t-amber">{t.symbol}</td>
                  <td className={`l ${t.side === "long" ? "t-up" : "t-down"}`}>{t.side === "long" ? "Achat" : "Vente"}</td>
                  <td>{t.volume}</td><td>{t.openPrice}</td><td>{t.closePrice ?? "—"}</td>
                  <td onClick={(e) => e.stopPropagation()}><input defaultValue={t.stopLoss ?? ""} placeholder={acc.slRequired ? "requis" : ""} style={!t.stopLoss && acc.slRequired ? { borderColor: "var(--t-down)" } : undefined} onBlur={(e) => saveSl(t, "stopLoss", e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                  <td onClick={(e) => e.stopPropagation()}><input defaultValue={t.takeProfit ?? ""} onBlur={(e) => saveSl(t, "takeProfit", e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} /></td>
                  <td className={over ? "t-down" : "t-muted"}>{risk ? fmt((risk / size) * 100) : "—"}</td>
                  <td className={tone(r)}>{r != null ? fmtSigned(r) : "—"}</td>
                  <td className={tone(netOf(t))}>{fmtSigned(netOf(t))}</td>
                  {showSetup && <td className="l">{t.setup ? <span><i style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, marginRight: 4, background: color(t.setup) ?? "var(--t-dim)" }} />{t.setup}</span> : <span className="t-dim">à classer</span>}</td>}
                  {showEmotion && <td className="l t-muted">{t.emotionBefore ?? ""}{t.mistakes.length ? <span className="t-down"> · {t.mistakes.length} erreur{t.mistakes.length > 1 ? "s" : ""}</span> : ""}</td>}
                </tr>
              )
            })}
            {!trades.length && <tr><td colSpan={nCols} className="l t-muted">Aucun trade{j.data.trades.length ? " pour ce filtre" : " : clique sur « Importer »"}.</td></tr>}
          </tbody>
        </table>
      )}
      {imp && <ImportModal accountId={acc?.id ?? null} onClose={() => setImp(false)} />}
      {open && acc && <TradeDrawer t={open} account={acc} setups={j.data.setups} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Courbe du capital : axes, objectif, plancher, zone de drawdown (écart au plus haut) et remplissage. */
function Curve({ points, base, floor, target }: { points: { t: number; equity: number }[]; base: number; floor?: number; target?: number | null }) {
  const W = 1000, H = 220, PADL = 0
  if (!points.length) return <div className="t-muted" style={{ padding: 12 }}>Aucun trade clôturé sur la période.</div>
  const vals = [base, ...points.map((p) => p.equity), ...(floor ? [floor] : []), ...(target ? [target] : [])]
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || 1) * 0.06
  const min = lo - pad, max = hi + pad, r = max - min
  const y = (v: number) => H - ((v - min) / r) * H
  const yp = (v: number) => `${(1 - (v - min) / r) * 100}%`
  const xs = (i: number) => PADL + (i / Math.max(1, points.length)) * (W - PADL)
  const eq = [base, ...points.map((p) => p.equity)]
  const line = eq.map((v, i) => `${xs(i)},${y(v)}`).join(" ")
  // Drawdown : entre le plus haut atteint et la courbe
  let peak = -Infinity
  const peaks = eq.map((v) => (peak = Math.max(peak, v)))
  const dd = [...eq.map((v, i) => `${xs(i)},${y(v)}`), ...peaks.map((v, i) => `${xs(i)},${y(v)}`).reverse()].join(" ")
  const last = eq[eq.length - 1], up = last >= base
  const ticks = Array.from({ length: 5 }, (_, i) => min + pad + ((hi - lo) * i) / 4)
  const dates = [0, Math.floor(points.length / 2), points.length - 1].map((i) => points[i])
  return (
    <div style={{ position: "relative", height: H, margin: "4px 64px 22px 0", background: "linear-gradient(#0f0f0f, #0b0b0b)", border: "1px solid var(--t-line)", borderRadius: 5 }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        <defs><linearGradient id="t-eq" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={up ? "#2fd27f" : "#ff5a5f"} stopOpacity=".28" /><stop offset="1" stopColor={up ? "#2fd27f" : "#ff5a5f"} stopOpacity="0" /></linearGradient></defs>
        {ticks.map((v) => <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="#222222" vectorEffect="non-scaling-stroke" />)}
        <polygon points={`${xs(0)},${H} ${line} ${xs(eq.length - 1)},${H}`} fill="url(#t-eq)" />
        <polygon points={dd} fill="rgba(255,90,95,.18)" />
        {target && <line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke="#2fd27f" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
        {floor && <line x1={0} x2={W} y1={y(floor)} y2={y(floor)} stroke="#ff5a5f" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
        <line x1={0} x2={W} y1={y(base)} y2={y(base)} stroke="#454545" vectorEffect="non-scaling-stroke" />
        <polyline points={line} fill="none" stroke={up ? "#2fd27f" : "#ff5a5f"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      {ticks.map((v) => <span key={v} className="t-num t-dim" style={{ position: "absolute", right: -60, top: yp(v), transform: "translateY(-50%)", fontSize: 10 }}>{fmt(v, 0)}</span>)}
      {target && <span className="t-pill up" style={{ position: "absolute", left: 8, top: yp(target), transform: "translateY(-50%)" }}>Objectif {fmt(target, 0)}</span>}
      {floor && <span className="t-pill down" style={{ position: "absolute", left: 8, top: yp(floor), transform: "translateY(-50%)" }}>Plancher {fmt(floor, 0)}</span>}
      <span className={`t-pill ${up ? "up" : "down"}`} style={{ position: "absolute", right: -62, top: yp(last), transform: "translateY(-50%)" }}>{fmt(last, 0)}</span>
      {dates.map((p, i) => p && <span key={i} className="t-dim t-num" style={{ position: "absolute", bottom: -18, left: i === 0 ? 0 : i === 1 ? "50%" : undefined, right: i === 2 ? 0 : undefined, transform: i === 1 ? "translateX(-50%)" : undefined, fontSize: 10 }}>{new Date(p.t).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })}</span>)}
    </div>
  )
}

/** Répartition des trades par multiple de R (classes de 0,5 R). */
function RHistogram({ rs }: { rs: number[] }) {
  if (rs.length < 3) return <div className="t-muted t-sans">Il faut au moins 3 trades avec un stop. Saisis le stop de tes trades dans JRNL pour voir la répartition de tes R.</div>
  const bins = new Map<number, number>()
  for (const r of rs) { const b = Math.max(-3, Math.min(4, Math.floor(r * 2) / 2)); bins.set(b, (bins.get(b) ?? 0) + 1) }
  const keys = Array.from({ length: 15 }, (_, i) => -3 + i * 0.5)
  const max = Math.max(...bins.values())
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 120 }}>
        {keys.map((k) => { const n = bins.get(k) ?? 0; return (
          <div key={k} title={`${fmtSigned(k, 1)} à ${fmtSigned(k + 0.5, 1)} R : ${n} trade(s)`} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", height: "100%" }}>
            {n > 0 && <span className="t-num t-dim" style={{ fontSize: 9.5 }}>{n}</span>}
            <div style={{ width: "100%", height: `${(n / max) * 88}%`, minHeight: n ? 2 : 0, background: k >= 0 ? "var(--t-up)" : "var(--t-down)", opacity: 0.85, borderRadius: "2px 2px 0 0" }} />
          </div>
        ) })}
      </div>
      <div style={{ display: "flex", gap: 3, borderTop: "1px solid var(--t-line2)", paddingTop: 3 }}>
        {keys.map((k) => <span key={k} className="t-num t-dim" style={{ flex: 1, textAlign: "center", fontSize: 9 }}>{Number.isInteger(k) ? (k === -3 ? "≤−3" : k === 4 ? "≥4" : fmtSigned(k, 0)) : ""}</span>)}
      </div>
    </div>
  )
}

/** Carte de chaleur jour × heure d'ouverture (Paris) : résultat net par case. */
function HourHeat({ trades }: { trades: TradeLike[] }) {
  const cells = new Map<string, { n: number; net: number }>()
  const hours = new Set<number>()
  for (const t of trades) {
    if (!t.closeTime) continue
    const { hour, weekday } = localParts(t.openTime)
    if (weekday > 4) continue
    hours.add(hour)
    const k = `${weekday}-${hour}`, c = cells.get(k) ?? { n: 0, net: 0 }
    c.n++; c.net += netOf(t); cells.set(k, c)
  }
  if (!hours.size) return <div className="t-muted">Aucun trade clôturé.</div>
  const hs = [...hours].sort((a, b) => a - b)
  const max = Math.max(...[...cells.values()].map((c) => Math.abs(c.net)), 1)
  const days = ["Lun", "Mar", "Mer", "Jeu", "Ven"]
  return (
    <div style={{ display: "grid", gridTemplateColumns: `36px repeat(${hs.length}, minmax(34px, 1fr))`, gap: 3 }}>
      <span />
      {hs.map((h) => <span key={h} className="t-num t-dim" style={{ textAlign: "center", fontSize: 10 }}>{h} h</span>)}
      {days.map((d, wd) => (
        <span key={d} style={{ display: "contents" }}>
          <span className="t-sans t-muted" style={{ fontSize: 11, alignSelf: "center" }}>{d}</span>
          {hs.map((h) => { const c = cells.get(`${wd}-${h}`); const a = c ? 0.15 + (Math.abs(c.net) / max) * 0.6 : 0; return (
            <div key={h} title={c ? `${d} ${h} h : ${c.n} trade(s), ${fmtSigned(c.net)} $` : `${d} ${h} h : aucun trade`} style={{ height: 30, borderRadius: 3, background: c ? (c.net >= 0 ? `rgba(47,210,127,${a})` : `rgba(255,90,95,${a})`) : "#141414", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10 }} className="t-num">
              {c ? fmtSigned(c.net, 0) : ""}
            </div>
          ) })}
        </span>
      ))}
    </div>
  )
}

function Buckets({ title, rows }: { title: string; rows: { key: string; n: number; net: number; winRate: number; avgR?: number | null; nR?: number }[] }) {
  if (!rows.length) return null
  const max = Math.max(...rows.map((r) => Math.abs(r.net)), 1)
  return (
    <div>
      <div className="t-h">{title}</div>
      <table className="t-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="l">{r.key}</td><td className="t-muted">{r.n}</td><td className="t-muted">{fmt(r.winRate, 0)} %</td>
              <td className={r.avgR == null ? "t-dim" : tone(r.avgR)} title={r.nR ? `R moyen sur ${r.nR} trade(s) avec stop${r.nR < 20 ? " : trop peu pour conclure" : ""}` : "aucun stop"}>{r.avgR == null ? "—" : `${fmtSigned(r.avgR, 2)} R`}{r.nR != null && r.nR > 0 && r.nR < 20 ? <span className="t-dim">*</span> : null}</td>
              <td style={{ width: "35%" }}><div style={{ height: 8, width: `${(Math.abs(r.net) / max) * 100}%`, background: r.net >= 0 ? "var(--t-up)" : "var(--t-down)", marginLeft: r.net >= 0 ? 0 : "auto" }} /></td>
              <td className={tone(r.net)}>{fmtSigned(r.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PropPanel() {
  const j = useJournal()
  const [range, setRange] = useState<"stage" | "all" | "30">("stage")
  const acc = j.account
  const trades = useMemo(() => j.data?.trades ?? [], [j.data])
  const since = acc?.stageFrom ? Date.parse(acc.stageFrom) : 0
  const scoped = trades.filter((t) => range === "all" ? true : range === "30" ? Date.parse(t.openTime) > Date.now() - 30 * 86_400_000 : Date.parse(t.closeTime ?? t.openTime) >= since)
  const size = acc ? acc.stages[acc.stageIndex]?.size || acc.size : 0
  const s = useMemo(() => computeStats(scoped, size), [scoped, size])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  if (!acc) return <><AccountBar j={j} /><div className="t-msg">Aucun compte.</div></>
  const p = propProgress(acc, trades)
  const pf = s.profitFactor === Infinity ? "∞" : fmt(s.profitFactor)
  return (
    <div>
      <AccountBar j={j} extra={<Tabs value={range} options={[["stage", "Étape en cours"], ["30", "30 jours"], ["all", "Tout"]]} onChange={setRange} />} />
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div><span className="t-muted">{acc.firm} · {acc.label} · #{acc.login}</span><div className="t-big">{money(p.balance)}</div></div>
          <div style={{ textAlign: "right" }}>
            <div>Étape <b className="t-amber">{p.stage.name}</b> ({p.stage.index + 1}/{p.stage.count})</div>
            <div className={tone(p.todayPnl)}>Aujourd&apos;hui : {money(p.todayPnl)} ({p.todayTrades} trades)</div>
          </div>
        </div>
        {p.target != null && (
          <div style={{ margin: "8px 0" }}>
            <div className="t-row" style={{ justifyContent: "space-between" }}><span>{money(p.pnl)} gagnés sur {money(p.target - p.stage.size)}</span><span className="t-amber">reste {money(p.remaining)}</span></div>
            <Gauge pct={p.progressPct ?? 0} color={p.passed ? "var(--t-up)" : undefined} />
            {p.passed && p.stage.index < p.stage.count - 1 && <button className="t-btn primary" style={{ marginTop: 6 }} onClick={() => action({ action: "stage.next", id: acc.id })}>Objectif atteint : passer à l&apos;étape suivante</button>}
          </div>
        )}
        <div className="t-kpis">
          <Kpi label="Plancher (perte max)" value={money(p.floor)} sub={<>marge <b className={p.marginToFloor < p.stage.size * 0.015 ? "t-down" : ""}>{money(p.marginToFloor)}</b></>} />
          <Kpi label="Perte du jour autorisée" value={p.dailyLimit != null ? money(p.dailyRoom) : "aucune limite"} cls={p.dailyRoom != null && p.dailyRoom < p.stage.size * 0.01 ? "t-down" : ""} />
          <Kpi label="Trades" value={s.count} sub={`${s.wins} gagnants · ${s.losses} perdants`} />
          <Kpi label="Taux de réussite" value={`${fmt(s.winRate, 1)} %`} />
          <Kpi label="Facteur de profit" value={pf} cls={s.profitFactor >= 1 ? "t-up" : "t-down"} />
          <Kpi label="Espérance / trade" value={money(s.expectancy)} cls={tone(s.expectancy)} />
          <Kpi label="Gain moyen / perte moyenne" value={`${fmt(s.avgWin)} / ${fmt(s.avgLoss)}`} sub={s.payoff != null ? `ratio ${fmt(s.payoff)}` : undefined} />
          <Kpi label="R moyen" value={s.avgR != null ? fmtSigned(s.avgR) : "—"} sub={`${s.withSl}/${s.count} avec stop`} />
          <Kpi label="Drawdown max" value={money(s.maxDD)} sub={`${fmt(s.maxDDPct)} %`} cls="t-down" />
          <Kpi label="Séries" value={`${s.bestStreak} G · ${s.worstStreak} P`} sub={`en cours : ${s.currentStreak > 0 ? `${s.currentStreak} G` : s.currentStreak < 0 ? `${-s.currentStreak} P` : "—"}`} />
          <Kpi label="Durée moyenne" value={`${fmt(s.avgDurationMin, 0)} min`} />
          <Kpi label="R total" value={s.totalR != null ? `${fmtSigned(s.totalR, 1)} R` : "—"} sub={s.nR ? `sur ${s.nR} trade(s) avec stop` : "aucun stop"} cls={tone(s.totalR)} />
          <Kpi label="Frais" value={money(s.fees)} />
          <Kpi label="Discipline" value={`${fmt(s.discipline, 0)} %`} sub="stop + plan + sans erreur" />
          <Kpi label="Meilleur / pire jour" value={`${fmtSigned(s.bestDay?.net)} / ${fmtSigned(s.worstDay?.net)}`} sub={`${s.bestDay?.key ?? ""} · ${s.worstDay?.key ?? ""}`} />
        </div>
        <QuantBox trades={scoped as unknown as TradeLike[]} acc={acc} p={p} />
        <PrepStats />
        <div className="t-h">Courbe des résultats</div>
        <Curve points={s.curve} base={size} floor={range === "stage" ? p.floor : undefined} target={range === "stage" ? p.target : null} />
        <div className="t-grid2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(380px, 100%), 1fr))", marginTop: 4 }}>
          <div><div className="t-h">Répartition des R</div><RHistogram rs={scoped.map((t) => rMultiple(t as unknown as TradeLike)).filter((r): r is number => r != null)} /></div>
          <div><div className="t-h">Résultat par jour et heure (Paris)</div><HourHeat trades={scoped as unknown as TradeLike[]} /></div>
        </div>
        <p className="t-dim" style={{ marginTop: 6 }}>Colonnes : trades, réussite, R moyen (trades avec stop), barre et résultat net. * = moins de 20 trades : simple indice, pas une conclusion.</p>
        <div className="t-grid2">
          <Buckets title="Par symbole" rows={s.bySymbol} />
          <Buckets title="Rang du trade dans la journée" rows={s.byRank} />
          <Buckets title="Trade suivant" rows={s.byAfter} />
          {s.bySetup.length > 1 && <Buckets title="Par setup" rows={s.bySetup} />}
          <Buckets title="Par heure d'ouverture (Paris)" rows={s.byHour} />
          <Buckets title="Par jour de la semaine" rows={s.byWeekday} />
          <Buckets title="Achats / ventes" rows={s.bySide} />
          <Buckets title="Day trading / swing" rows={s.byStyle} />
        </div>
      </div>
    </div>
  )
}

type PrepAgg = { n: number; total: number; avg: number | null; wins: number }
/** Checklists « Préparer un trade » reliées aux trades importés : R des setups complets contre incomplets. */
function PrepStats() {
  const { data } = useApi<{ stats: { complete: PrepAgg; incomplete: PrepAgg; unmatched: number }; ctx?: { dim: string; rows: { key: string; n: number; avgR: number | null; nR: number; net: number; wins: number }[] }[] }>("/api/terminal/prep")
  if (!data) return null
  const { complete: c, incomplete: i, unmatched } = data.stats
  if (!c.n && !i.n && !unmatched) return <p className="t-dim">Checklists : prépare tes trades depuis POST (bouton « Préparer ») pour comparer ici les setups complets et incomplets.</p>
  const row = (label: string, a: PrepAgg) => (
    <tr><td className="l">{label}</td><td>{a.n}</td><td>{a.n ? `${fmt((a.wins / a.n) * 100, 0)} %` : "—"}</td><td className={tone(a.avg)}>{a.avg != null ? `${fmtSigned(a.avg)} R` : "—"}</td><td className={tone(a.total)}>{fmtSigned(a.total, 1)} R</td></tr>
  )
  return (
    <div style={{ margin: "8px 0" }}>
      <div className="t-h">Setups complets ou incomplets (checklists reliées aux trades)</div>
      <table className="t-table"><thead><tr><th className="l">Checklist</th><th>Trades</th><th>Réussite</th><th>R moyen</th><th>R total</th></tr></thead>
        <tbody>{row("Les 5 critères cochés", c)}{row("Au moins un critère manquant", i)}</tbody></table>
      {unmatched > 0 && <p className="t-dim">{unmatched} checklist(s) pas encore reliée(s) à un trade (importe tes trades, ou le trade n&apos;a pas été pris).{(c.n + i.n) < 20 ? " Moins de 20 trades : simple indice." : ""}</p>}
      {data.ctx && data.ctx.length > 0 && (
        <>
          <div className="t-h">Résultats selon le contexte au moment du trade</div>
          <div className="t-grid2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))" }}>
            {data.ctx.map((d) => (
              <div key={d.dim}>
                <div className="t-label" style={{ marginBottom: 4 }}>{d.dim}</div>
                <table className="t-table zebra"><tbody>{d.rows.map((r) => (
                  <tr key={r.key}><td className="l">{r.key}</td><td className="t-muted">{r.n}</td><td className="t-muted">{fmt((r.wins / r.n) * 100, 0)} %</td>
                    <td className={tone(r.avgR)} title={r.nR ? `R moyen sur ${r.nR} trade(s) avec stop` : "aucun stop saisi"}>{r.avgR == null ? "—" : `${fmtSigned(r.avgR, 2)} R`}</td><td className={tone(r.net)}>{fmtSigned(r.net, 0)} $</td></tr>
                ))}</tbody></table>
              </div>
            ))}
          </div>
          <p className="t-dim t-sans" style={{ fontSize: 11 }}>Contexte noté automatiquement à l&apos;enregistrement de chaque checklist. Moins de 20 trades par ligne : simple indice.</p>
        </>
      )}
    </div>
  )
}

export function PsyPanel() {
  const j = useJournal()
  const today = new Date().toISOString().slice(0, 10)
  const war = j.data?.warRoom.find((w) => w.date === today)
  const [self, setSelf] = useState<{ sleep: number | null; focus: number | null; stress: number | null; emotion: string | null }>({ sleep: null, focus: null, stress: null, emotion: null })
  useEffect(() => { if (war) setSelf((s) => ({ ...s, sleep: s.sleep ?? war.sleepScore, focus: s.focus ?? war.focusScore, stress: s.stress ?? war.stressScore })) }, [war])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const acc = j.account
  if (!acc) return <><AccountBar j={j} /><div className="t-msg">Crée un compte pour suivre ta psychologie de trading.</div></>
  const trades = j.data.trades
  const r = readiness(acc, trades, self)
  const flags = detectFlags(acc, trades).slice(0, 40)
  const s = computeStats(trades, acc.size)
  const color = r.level === "green" ? "var(--t-up)" : r.level === "yellow" ? "var(--t-amber)" : "var(--t-down)"
  const scale = (k: "sleep" | "focus" | "stress", label: string, hint: string) => (
    <div className="t-row" style={{ flexWrap: "nowrap" }}>
      <span style={{ width: 110 }}>{label}</span>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} className="t-btn" data-on={self[k] === n ? "1" : "0"} onClick={() => setSelf((x) => ({ ...x, [k]: n }))}>{n}</button>)}
      <span className="t-dim">{hint}</span>
    </div>
  )
  const days = s.days.slice(-30)
  return (
    <div>
      <AccountBar j={j} />
      <div className="t-pad">
        <div className="t-grid2">
          <div className="t-box" style={{ borderColor: color }}>
            <div className="t-muted">État du jour</div>
            <div className="t-row" style={{ alignItems: "baseline" }}><span className="t-big" style={{ color, fontSize: 34 }}>{r.score}</span><span className="t-muted">/ 100</span></div>
            <b style={{ color }}>{r.verdict}</b>
            {r.reasons.length > 0 && <ul style={{ margin: "6px 0 0 16px", listStyle: "square" }}>{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>}
          </div>
          <div className="t-box">
            <div className="t-muted" style={{ marginBottom: 4 }}>Check-in {war ? "(repris du War Room, modifiable)" : "(non enregistré : War Room pour le garder)"}</div>
            <div className="t-col">
              {scale("sleep", "Sommeil", "1 mauvais · 5 excellent")}
              {scale("focus", "Concentration", "1 dispersé · 5 très concentré")}
              {scale("stress", "Sérénité", "1 très stressé · 5 serein")}
              <div className="t-row"><span style={{ width: 110 }}>Émotion</span><select value={self.emotion ?? ""} onChange={(e) => setSelf((x) => ({ ...x, emotion: e.target.value || null }))}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></div>
              <div className="t-row"><button className="t-btn primary" onClick={() => action({ action: "checkin.save", checkin: { date: today, sleep: self.sleep, focus: self.focus, stress: self.stress, decision: r.level } })}>Enregistrer le check-in</button><span className="t-dim">{war ? "check-in du jour enregistré, le copilote en tient compte" : "le copilote en tient compte une fois enregistré"}</span></div>
            </div>
          </div>
        </div>
        <RulesBox rules={j.data.rules} />
        <div className="t-h" style={{ marginTop: 10 }}>Calendrier des 30 derniers jours tradés</div>
        <div className="t-heat" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))" }}>
          {days.map((d) => <div key={d.key} style={{ minHeight: 40, background: d.net >= 0 ? `rgba(49,209,124,${0.15 + Math.min(0.6, Math.abs(d.net) / (acc.size * 0.02))})` : `rgba(255,82,82,${0.15 + Math.min(0.6, Math.abs(d.net) / (acc.size * 0.02))})` }}><span className="t-muted">{d.key.slice(5)}</span><b>{fmtSigned(d.net, 0)}</b></div>)}
        </div>
        <div className="t-grid2" style={{ marginTop: 6 }}>
          <Buckets title="Résultat selon l'émotion à l'entrée" rows={s.byEmotion} />
          <Buckets title="Coût des erreurs" rows={s.byMistake} />
        </div>
        {!s.byEmotion.length && <p className="t-muted">Renseigne l&apos;émotion à l&apos;entrée dans tes trades (journal) pour voir dans quel état tu gagnes et perds.</p>}
        <div className="t-h">Alertes comportementales</div>
        <table className="t-table">
          <tbody>
            {flags.map((f, i) => (
              <tr key={i}><td className="l">{f.date}</td><td className={`l ${f.severity === 3 ? "t-down" : f.severity === 2 ? "t-amber" : "t-muted"}`}>{"●".repeat(f.severity)} {f.label}</td><td className="l t-muted">{f.detail}</td></tr>
            ))}
            {!flags.length && <tr><td className="l t-up">Aucun comportement à risque détecté. Continue comme ça.</td></tr>}
          </tbody>
        </table>
        <p className="t-dim" style={{ marginTop: 6 }}>Détection : revanche (entrée moins de 15 min après une perte avec une taille ×1,5), surtrading, série de 3 pertes, risque au-dessus de la limite, absence de stop, trade après la limite de perte du jour, émotion à risque.</p>
      </div>
    </div>
  )
}

const mondayOf = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10) }

export function ReviewPanel() {
  const j = useJournal()
  const [kind, setKind] = useState<"day" | "week">("day")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const key = kind === "week" ? mondayOf(new Date(date)) : date
  const saved = j.data?.reviews.find((r) => r.kind === kind && r.date === key)
  const [form, setForm] = useState<Partial<Review>>({})
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { setForm(saved ?? {}); setMsg(null) }, [saved, key, kind])
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const inRange = (t: Trade) => { const d = localParts(t.openTime).date; return kind === "day" ? d === key : d >= key && d < new Date(Date.parse(key) + 7 * 86_400_000).toISOString().slice(0, 10) }
  const trades = j.data.trades.filter(inRange)
  const s = computeStats(trades, 0)
  const flags = j.account ? detectFlags(j.account, j.data.trades).filter((f) => (kind === "day" ? f.date === key : f.date >= key && f.date < new Date(Date.parse(key) + 7 * 86_400_000).toISOString().slice(0, 10))) : []
  const fields: [keyof Review, string, string][] = kind === "day"
    ? [["plan", "Plan avant la séance", "Biais, niveaux, scénarios, ce que je ne ferai pas"], ["recap", "Bilan de la séance", "Ce qui s'est passé, respect du plan"], ["good", "Ce qui a marché", ""], ["fix", "À corriger demain", ""]]
    : [["good", "Ce qui a marché cette semaine", ""], ["fix", "À corriger la semaine prochaine", ""], ["plan", "Plan de la semaine prochaine", "Actifs, événements, objectifs de process"], ["recap", "Notes libres", ""]]
  const save = async () => {
    try { await action({ action: "review.save", review: { kind, date: key, plan: form.plan ?? null, recap: form.recap ?? null, good: form.good ?? null, fix: form.fix ?? null, mood: form.mood ?? null } }); setMsg("Enregistré") } catch (e) { setMsg((e as Error).message) }
  }
  const shift = (n: number) => setDate(new Date(Date.parse(date) + n * (kind === "week" ? 7 : 1) * 86_400_000).toISOString().slice(0, 10))
  return (
    <div>
      <div className="t-bar">
        <Tabs value={kind} options={[["day", "Jour"], ["week", "Semaine"]]} onChange={setKind} />
        <button className="t-btn" onClick={() => shift(-1)}>◀</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <button className="t-btn" onClick={() => shift(1)}>▶</button>
        {kind === "week" && <span className="t-muted">semaine du {key}</span>}
      </div>
      <div className="t-pad">
        <div className="t-kpis">
          <Kpi label="Trades" value={s.count} />
          <Kpi label="Résultat net" value={money(s.net)} cls={tone(s.net)} />
          <Kpi label="Réussite" value={`${fmt(s.winRate, 0)} %`} />
          <Kpi label="R total" value={s.totalR != null ? fmtSigned(s.totalR) : "—"} cls={tone(s.totalR)} />
          <Kpi label="Discipline" value={`${fmt(s.discipline, 0)} %`} />
          <Kpi label="Alertes" value={flags.length} cls={flags.length ? "t-down" : "t-up"} />
        </div>
        {s.curve.length > 1 && <div style={{ marginTop: 6 }}><Spark data={s.curve.map((c) => c.equity)} w={300} h={36} /></div>}
        {flags.length > 0 && <div className="t-box" style={{ marginTop: 6 }}>{flags.map((f, i) => <div key={i} className="t-down">● {f.label} <span className="t-muted">{f.detail}</span></div>)}</div>}
        <div className="t-grid2" style={{ marginTop: 8 }}>
          {fields.map(([k, label, ph]) => (
            <label key={k} className="t-col"><span className="t-amber">{label}</span><textarea rows={5} value={(form[k] as string) ?? ""} placeholder={ph} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></label>
          ))}
        </div>
        <div className="t-row" style={{ marginTop: 6 }}>
          <span className="t-muted">Humeur</span>
          {[1, 2, 3, 4, 5].map((n) => <button key={n} className="t-btn" data-on={form.mood === n ? "1" : "0"} onClick={() => setForm((f) => ({ ...f, mood: n }))}>{n}</button>)}
          <button className="t-btn primary" onClick={save}>Enregistrer</button>
          {msg && <span className={msg === "Enregistré" ? "t-up" : "t-down"}>{msg}</span>}
        </div>
      </div>
    </div>
  )
}

const PALETTE = ["#5b9cf0", "#25b07d", "#e2a94b", "#b48cf2", "#ef6f6c", "#4cc3c9", "#d98cc4", "#a0a0a0"]

function SetupForm({ initial, count, onClose }: { initial: Setup | null; count: number; onClose: () => void }) {
  const [s, setS] = useState({ name: initial?.name ?? "", code: initial?.code ?? "", color: initial?.color ?? PALETTE[count % PALETTE.length], description: initial?.description ?? "", checklist: (initial?.checklist ?? []).join("\n") })
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    try {
      const r = (await action({ action: "setup.save", setup: { id: initial?.id, name: s.name, code: s.code || null, color: s.color, description: s.description || null, checklist: s.checklist.split("\n").map((x) => x.trim()).filter(Boolean) } })) as { classified: number }
      if (r.classified) alert(`${r.classified} trade${r.classified > 1 ? "s" : ""} classé${r.classified > 1 ? "s" : ""} grâce au code « ${s.code.toUpperCase()} ».`)
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <div className="t-box">
      <div className="t-h">{initial ? "Modifier le setup" : "Nouveau setup"}</div>
      <div className="t-form">
        <label>Nom<input value={s.name} maxLength={60} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="Cassure de range" /></label>
        <label>Code dans le commentaire MT5<input value={s.code} maxLength={12} onChange={(e) => setS({ ...s, code: e.target.value })} placeholder="CASS" /></label>
        <label>Couleur<input type="color" value={s.color} onChange={(e) => setS({ ...s, color: e.target.value })} /></label>
      </div>
      <label className="t-col" style={{ marginTop: 6 }}><span className="t-muted">Description (contexte, déclencheur, gestion)</span><textarea rows={3} maxLength={600} value={s.description} onChange={(e) => setS({ ...s, description: e.target.value })} /></label>
      <label className="t-col" style={{ marginTop: 6 }}><span className="t-muted">Checklist avant d&apos;entrer (une condition par ligne)</span><textarea rows={4} value={s.checklist} onChange={(e) => setS({ ...s, checklist: e.target.value })} placeholder={"Tendance H4 claire\nNiveau tracé avant la séance\nStop loss placé avant l'entrée"} /></label>
      {err && <div className="t-err">{err}</div>}
      <div className="t-row" style={{ marginTop: 8, justifyContent: "flex-end" }}>
        <button className="t-btn" onClick={onClose}>Annuler</button>
        <button className="t-btn primary" onClick={save} disabled={!s.name.trim()}>Enregistrer</button>
      </div>
    </div>
  )
}

/** SETP : bibliothèque de setups, résultats de chacun et respect de sa checklist. */
export function SetupsPanel() {
  const j = useJournal()
  const [edit, setEdit] = useState<Setup | "new" | null>(null)
  if (j.error) return <ErrorBox error={j.error} />
  if (!j.data) return <Loading />
  const { setups, trades } = j.data
  const rows = [...setups.map((s) => ({ s, list: trades.filter((t) => t.setup === s.name) })), ...[...new Set(trades.map((t) => t.setup).filter((x): x is string => !!x && !setups.some((s) => s.name === x)))].map((name) => ({ s: { id: "", name, code: null, color: null, description: null, checklist: [] } as Setup, list: trades.filter((t) => t.setup === name) }))]
  const todo = trades.filter((t) => !t.setup)
  return (
    <div>
      <div className="t-bar">
        <button className="t-btn primary" onClick={() => setEdit("new")}>+ Setup</button>
        <span className="t-muted">{setups.length} setup{setups.length > 1 ? "s" : ""} · {todo.length} trade{todo.length > 1 ? "s" : ""} à classer sur ce compte</span>
        {(j.data.legacy.playbooks > 0 || j.data.legacy.notes > 0) && <button className="t-btn" onClick={async () => { const r = (await action({ action: "legacy.import" })) as { setups: number; reviews: number }; alert(`${r.setups} playbook${r.setups > 1 ? "s" : ""} repris en setups, ${r.reviews} note${r.reviews > 1 ? "s" : ""} du journal quotidien reprise${r.reviews > 1 ? "s" : ""} dans REV.`) }}>Reprendre mes anciens playbooks ({j.data.legacy.playbooks}) et notes ({j.data.legacy.notes})</button>}
      </div>
      {edit && <SetupForm initial={edit === "new" ? null : edit} count={setups.length} onClose={() => setEdit(null)} />}
      {!rows.length && !edit && <div className="t-msg">Aucun setup. Crée ton premier setup : donne-lui un code (ex. CASS) et écris ce code dans le commentaire de tes ordres MT5, chaque trade sera classé tout seul à l&apos;import.</div>}
      {rows.length > 0 && (
        <table className="t-table">
          <thead><tr><th className="l">Setup</th><th className="l">Code</th><th>Trades</th><th>Réussite</th><th>Net</th><th>Moyenne</th><th>R moyen</th><th>Profit factor</th><th>Checklist</th><th /></tr></thead>
          <tbody>
            {rows.map(({ s, list }) => {
              const st = computeStats(list)
              const chk = s.checklist.length && list.length ? list.reduce((a, t) => a + s.checklist.filter((c) => t.checklist.includes(c)).length / s.checklist.length, 0) / list.length * 100 : null
              return (
                <tr key={s.name}>
                  <td className="l"><i style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, marginRight: 6, background: s.color ?? "var(--t-dim)" }} />{s.name}{!s.id && <span className="t-dim"> (hors bibliothèque)</span>}{s.description && <div className="t-muted" style={{ whiteSpace: "normal", maxWidth: 360 }}>{s.description}</div>}</td>
                  <td className="l t-amber">{s.code ?? ""}</td>
                  <td>{st.count}</td>
                  <td>{st.count ? `${fmt(st.winRate, 0)} %` : "—"}</td>
                  <td className={tone(st.net)}>{st.count ? fmtSigned(st.net) : "—"}</td>
                  <td className={tone(st.expectancy)}>{st.count ? fmtSigned(st.expectancy) : "—"}</td>
                  <td className={tone(st.avgR)}>{st.avgR != null ? `${fmtSigned(st.avgR)} R` : "—"}</td>
                  <td>{st.count ? (Number.isFinite(st.profitFactor) ? fmt(st.profitFactor) : "∞") : "—"}</td>
                  <td className={chk == null ? "t-dim" : chk >= 80 ? "t-up" : chk >= 50 ? "t-amber" : "t-down"}>{chk == null ? "—" : `${fmt(chk, 0)} %`}</td>
                  <td>{s.id ? <span className="t-row"><button className="t-btn" onClick={() => setEdit(s)}>Modifier</button><button className="t-btn danger" onClick={async () => { if (confirm(`Supprimer le setup « ${s.name} » ? Les trades gardent leur étiquette.`)) await action({ action: "setup.delete", id: s.id }) }}>×</button></span> : <button className="t-btn" onClick={() => setEdit({ ...s })}>Ajouter</button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="t-muted">Checklist : part moyenne des conditions cochées sur les trades du setup. Un setup qui gagne quand la checklist est respectée et perd sinon, c&apos;est ta discipline qui coûte, pas le setup.</p>
    </div>
  )
}

/** Règles de trading personnelles : relues avant la séance, transmises au copilote. */
function RulesBox({ rules }: { rules: Rule[] }) {
  const [text, setText] = useState("")
  const add = async () => { if (text.trim()) { await action({ action: "rule.save", rule: { text } }); setText("") } }
  return (
    <div style={{ marginTop: 10 }}>
      <div className="t-h">Mes règles de trading</div>
      {rules.map((r) => (
        <div key={r.id} className="t-row" style={{ flexWrap: "nowrap" }}>
          <input type="checkbox" checked={r.active} title="Règle active" onChange={() => action({ action: "rule.save", rule: { id: r.id, text: r.text, active: !r.active } })} />
          <span className={r.active ? "" : "t-dim"} style={{ flex: 1 }}>{r.text}</span>
          <button className="t-btn danger" onClick={() => action({ action: "rule.delete", id: r.id })}>×</button>
        </div>
      ))}
      <div className="t-row"><input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="ex. Pas plus de 2 pertes par jour, puis j'arrête" style={{ flex: 1 }} /><button className="t-btn" onClick={add} disabled={!text.trim()}>Ajouter</button></div>
    </div>
  )
}

/**
 * Lecture quant des résultats : l'avantage est-il prouvé (marge d'erreur, rééchantillonnage) ?
 * Et quelle est la probabilité d'atteindre l'objectif avant le plancher, selon le risque par trade ?
 */
function QuantBox({ trades, acc, p }: { trades: TradeLike[]; acc: AccountLike & { dailyLossPct?: number | null }; p: ReturnType<typeof propProgress> }) {
  const closed = useMemo(() => trades.filter((t) => t.closeTime), [trades])
  const rs = useMemo(() => closed.map((t) => rMultiple(t)).filter((r): r is number => r != null), [closed])
  const pnls = useMemo(() => closed.map((t) => netOf(t)), [closed])
  const useR = rs.length >= 10
  const edge = useMemo(() => edgeStats(useR ? rs : pnls), [useR, rs, pnls])
  const days = new Set(closed.map((t) => localParts(t.openTime).date)).size
  const perDay = days ? Math.max(1, Math.round(closed.length / days)) : 2
  const sim = useMemo(() => passProbability({
    balance: p.balance, size: p.stage.size, target: p.target, floor: p.floor, dailyLimitPct: acc.dailyLossPct ?? null,
    maxTradesPerDay: acc.maxTradesPerDay, tradesPerDay: perDay, rs: useR ? rs : undefined, pnls,
  }), [p.balance, p.stage.size, p.target, p.floor, acc.dailyLossPct, acc.maxTradesPerDay, perDay, useR, rs, pnls])
  const unit = useR ? " R" : " $"
  const pct = (v: number) => `${fmt(v * 100, 0)} %`
  return (
    <div className="t-grid2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", marginTop: 12 }}>
      <Card title="Chance ou avantage ?" sub={useR ? "sur tes R" : "sur tes résultats en $ (pas assez de stops pour les R)"} right={edge && <Pill tone={edge.verdict === "avantage probable" ? "up" : edge.verdict === "perte probable" ? "down" : undefined}>{edge.verdict}</Pill>}>
        {edge ? (
          <div className="t-sans" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <EdgeBar lo={edge.lo} hi={edge.hi} mean={edge.mean} unit={unit} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              <div className="t-kpi"><span>Moyenne par trade</span><b className={tone(edge.mean)}>{fmtSigned(edge.mean, useR ? 2 : 2)}{unit}</b></div>
              <div className="t-kpi"><span>Proba. moyenne &gt; 0</span><b className={edge.pPositive >= 0.9 ? "t-up" : edge.pPositive <= 0.3 ? "t-down" : "t-amber"}>{pct(edge.pPositive)}</b></div>
              <div className="t-kpi"><span>Trades pour conclure</span><b>{edge.needed == null ? "—" : edge.missing ? `≈ ${edge.needed}` : "atteint"}</b>{edge.missing ? <small>encore {edge.missing}</small> : null}</div>
            </div>
            <div className="t-muted" style={{ fontSize: 11.5 }}>
              Sur {edge.n} trades, la vraie moyenne se situe à 95 % entre <b className="t-num">{fmtSigned(edge.lo, 2)}</b> et <b className="t-num">{fmtSigned(edge.hi, 2)}{unit}</b>.
              {edge.verdict === "pas encore prouvé" ? " Cet intervalle contient zéro : ton résultat peut encore venir de la chance, dans un sens comme dans l'autre." : edge.verdict === "avantage probable" ? " Même la borne basse est positive : l'avantage est peu probablement dû à la chance." : " Même la borne haute est négative : la méthode perd, la chance n'explique pas tout."}
            </div>
          </div>
        ) : <span className="t-muted">Il faut au moins 2 trades clôturés.</span>}
      </Card>
      <Card title="Probabilité de passer l'étape" sub={`${p.stage.name} · Monte-Carlo sur tes vrais trades`}>
        {p.target == null ? <span className="t-muted">Pas d&apos;objectif sur cette étape.</span> : !sim.rows.length ? <span className="t-muted">Il faut au moins 5 trades clôturés.</span> : sim.mode === "R" ? (
          <div className="t-sans">
            <table className="t-table zebra">
              <thead><tr><th className="l">Risque par trade</th><th>Objectif atteint</th><th>Compte cassé</th><th>Pas fini (200 trades)</th><th>Trades (médiane)</th></tr></thead>
              <tbody>{sim.rows.map((r) => (
                <tr key={r.riskPct} style={r === sim.best ? { outline: "1px solid var(--t-up)" } : undefined}>
                  <td className="l">{fmt(r.riskPct, 2)} %{r === sim.best && <> <Pill tone="up">meilleur</Pill></>}{r.riskPct! > acc.riskMaxPct && <> <Pill tone="down">au-dessus de ta règle</Pill></>}</td>
                  <td><ProbCell v={r.pass} good /></td><td><ProbCell v={r.bust} /></td><td className="t-muted">{pct(r.open)}</td><td className="t-muted">{r.medianTrades ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
            {sim.zeroEdge && <div className="t-sans" style={{ fontSize: 12, marginTop: 6 }}>Sans avantage (même dispersion, moyenne 0) à {fmt(sim.best!.riskPct!, 2)} % : <ProbCell v={sim.zeroEdge.pass} good /> d&apos;objectif, <ProbCell v={sim.zeroEdge.bust} /> de casse.</div>}
            <div className="t-muted" style={{ fontSize: 11, marginTop: 4 }}>Chaque simulation rééchantillonne tes {rs.length} R (la moyenne varie donc d&apos;une simulation à l&apos;autre), puis enchaîne {perDay} trade(s) par jour depuis ton solde actuel, jusqu&apos;à l&apos;objectif ({money(p.target)}) ou au plancher ({money(p.floor)}){acc.dailyLossPct ? " ou à la perte du jour" : ""}.</div>
          </div>
        ) : (
          <div className="t-sans" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              <div className="t-kpi"><span>Objectif atteint</span><b className="t-up">{pct(sim.rows[0].pass)}</b>{sim.rows[0].medianTrades && <small>en ≈ {sim.rows[0].medianTrades} trades</small>}</div>
              <div className="t-kpi"><span>Compte cassé</span><b className="t-down">{pct(sim.rows[0].bust)}</b></div>
              <div className="t-kpi"><span>Pas fini (200 trades)</span><b>{pct(sim.rows[0].open)}</b></div>
            </div>
            <div style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden" }}>
              <div style={{ width: pct(sim.rows[0].pass), background: "var(--t-up)" }} /><div style={{ width: pct(sim.rows[0].open), background: "#343434" }} /><div style={{ width: pct(sim.rows[0].bust), background: "var(--t-down)" }} />
            </div>
            {sim.zeroEdge && <div className="t-sans" style={{ fontSize: 12 }}>Si tu n&apos;avais aucun avantage (mêmes gains et pertes, moyenne ramenée à 0) : <ProbCell v={sim.zeroEdge.pass} good /> d&apos;objectif, <ProbCell v={sim.zeroEdge.bust} /> de casse. L&apos;écart entre les deux, c&apos;est ce que vaut ton avantage, s&apos;il est réel.</div>}
            <div className="t-muted" style={{ fontSize: 11.5 }}>Chaque simulation rééchantillonne tes {pnls.length} résultats en $ (la moyenne varie donc d&apos;une simulation à l&apos;autre), avec ta taille de position actuelle. Saisis le stop de tes trades dans JRNL : avec au moins 10 R, ce tableau compare les risques de 0,25 % à 2 % et indique le meilleur.</div>
          </div>
        )}
      </Card>
    </div>
  )
}

function ProbCell({ v, good }: { v: number; good?: boolean }) {
  const c = good ? (v >= 0.6 ? "t-up" : v >= 0.35 ? "t-amber" : "t-down") : v >= 0.4 ? "t-down" : v >= 0.2 ? "t-amber" : "t-up"
  return <b className={`t-num ${c}`}>{fmt(v * 100, 0)} %</b>
}

/** Intervalle de confiance à 95 % de la moyenne, avec le zéro. */
function EdgeBar({ lo, hi, mean, unit }: { lo: number; hi: number; mean: number; unit: string }) {
  const span = Math.max(Math.abs(lo), Math.abs(hi), 1e-9) * 1.15
  const x = (v: number) => `${((v + span) / (2 * span)) * 100}%`
  return (
    <div style={{ position: "relative", height: 34 }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 12, height: 8, background: "#121212", borderRadius: 4, border: "1px solid var(--t-line)" }} />
      <div style={{ position: "absolute", left: x(lo), width: `calc(${x(hi)} - ${x(lo)})`, top: 12, height: 8, background: lo > 0 ? "rgba(47,210,127,.5)" : hi < 0 ? "rgba(255,90,95,.5)" : "rgba(255,158,27,.45)", borderRadius: 4 }} />
      <div style={{ position: "absolute", left: x(0), top: 6, height: 20, width: 1, background: "#d8d8d8" }} />
      <div style={{ position: "absolute", left: x(mean), top: 9, width: 14, height: 14, marginLeft: -7, borderRadius: "50%", background: mean >= 0 ? "var(--t-up)" : "var(--t-down)", border: "2px solid #0d0d0d" }} />
      <span className="t-num t-dim" style={{ position: "absolute", left: x(lo), top: -3, transform: "translateX(-50%)", fontSize: 10 }}>{fmtSigned(lo, 2)}</span>
      <span className="t-num t-dim" style={{ position: "absolute", left: x(hi), top: -3, transform: "translateX(-50%)", fontSize: 10 }}>{fmtSigned(hi, 2)}{unit}</span>
      <span className="t-dim" style={{ position: "absolute", left: x(0), top: 24, transform: "translateX(-50%)", fontSize: 9.5 }}>0</span>
    </div>
  )
}
