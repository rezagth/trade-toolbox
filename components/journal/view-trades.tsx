"use client"

import { useMemo, useState } from "react"
import { EMOTIONS, MISTAKES, netOf, riskAmount, rMultiple } from "@/lib/terminal/journal-calc"
import { BIAS_LABEL, GRADES, ORDERFLOW_LABEL, sessionOf } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { dateFr, Empty, Modal, num, pct, plain$, rr, Seg, tone, usd, useJ, type Trade } from "./ui"

const sideTxt = (s: string) => (s === "long" ? "↗ Achat" : "↘ Vente")
const sideStyle = (s: string) => (s === "long" ? { background: "rgba(91,157,255,.12)", color: "#8fbaff" } : { background: "rgba(180,140,255,.12)", color: "#c9adff" })

export function TradesView({ trades }: ViewProps) {
  const { data, accountLabel } = useJ()
  const [filter, setFilter] = useState<"all" | "win" | "loss" | "long" | "short" | "nosl" | "todo">("all")
  const [sym, setSym] = useState("")
  const [setup, setSetup] = useState("")
  const [q, setQ] = useState("")
  const [open, setOpen] = useState<Trade | null>(null)
  const [limit, setLimit] = useState(150)
  const symbols = useMemo(() => [...new Set(trades.map((t) => t.symbol))].sort(), [trades])
  const setups = useMemo(() => [...new Set([...data.setups.map((s) => s.name), ...trades.map((t) => t.setup).filter(Boolean)])] as string[], [data.setups, trades])
  const list = useMemo(() => trades.filter((t) => {
    const n = netOf(t)
    return (filter === "all" || (filter === "win" && n > 0) || (filter === "loss" && n < 0) || filter === t.side || (filter === "nosl" && !t.stopLoss) || (filter === "todo" && (!t.setup || !t.htfBias)))
      && (!sym || t.symbol === sym) && (!setup || t.setup === setup)
      && (!q || `${t.symbol} ${t.setup ?? ""} ${t.tags ?? ""} ${t.notes ?? ""} ${t.comment ?? ""}`.toLowerCase().includes(q.toLowerCase()))
  }).slice().reverse(), [trades, filter, sym, setup, q])
  const color = (name: string | null | undefined) => data.setups.find((s) => s.name === name)?.color ?? "#6b717d"
  if (!data.accounts.length) return <Empty>Crée d&apos;abord un compte (écran « Comptes »), puis importe tes trades ou ajoute-les à la main.</Empty>
  return (
    <div className="j-col" style={{ gap: 14 }}>
      <div className="j-flex">
        <Seg label="Filtre" value={filter} onChange={setFilter} options={[["all", "Tous"], ["win", "Gagnants"], ["loss", "Perdants"], ["long", "Achats"], ["short", "Ventes"], ["nosl", "Sans stop"], ["todo", "À annoter"]]} />
        <select aria-label="Actif" value={sym} onChange={(e) => setSym(e.target.value)} style={{ width: "auto" }}><option value="">Tous les actifs</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Setup" value={setup} onChange={(e) => setSetup(e.target.value)} style={{ width: "auto" }}><option value="">Tous les setups</option>{setups.map((s) => <option key={s}>{s}</option>)}</select>
        <input aria-label="Rechercher" placeholder="Rechercher (notes, étiquettes…)" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
      </div>
      <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="j-scroll">
          <table className="j-t" style={{ minWidth: 1120 }}>
            <thead><tr>
              <th style={{ width: "11%" }}>Ouverture (Paris)</th><th style={{ width: "9%" }}>Actif</th><th style={{ width: "8%" }}>Sens</th><th style={{ width: "11%" }}>Setup</th><th style={{ width: "8%" }}>Session</th><th style={{ width: "11%" }}>Compte</th>
              <th className="r" style={{ width: "8%" }}>Entrée</th><th className="r" style={{ width: "8%" }}>Sortie</th><th className="r" style={{ width: "6%" }}>R</th><th className="r" style={{ width: "8%" }}>Net</th><th style={{ width: "12%" }}>Biais · OF · note</th>
            </tr></thead>
            <tbody>
              {list.slice(0, limit).map((t) => {
                const r = rMultiple(t), n = netOf(t)
                return (
                  <tr key={t.id} data-click onClick={() => setOpen(t)}>
                    <td className="mo j-muted">{dateFr(t.openTime, true)}</td>
                    <td><button onClick={(e) => { e.stopPropagation(); setOpen(t) }} style={{ fontWeight: 600 }}>{t.symbol}</button></td>
                    <td><span className="j-pill" style={sideStyle(t.side)}>{sideTxt(t.side)}</span></td>
                    <td>{t.setup ? <span className="j-flex" style={{ gap: 6, flexWrap: "nowrap" }}><span style={{ width: 7, height: 7, borderRadius: 7, background: color(t.setup), flex: "none" }} />{t.setup}</span> : <span className="j-dim">à classer</span>}</td>
                    <td className="j-muted">{sessionOf(t.openTime)}</td>
                    <td className="j-muted">{accountLabel(t.accountId)}</td>
                    <td className="r mo">{t.openPrice}</td><td className="r mo">{t.closePrice ?? "—"}</td>
                    <td className={`r mo ${tone(r)}`}>{r != null ? rr(r) : "—"}</td>
                    <td className={`r mo ${tone(n)}`} style={{ fontWeight: 600 }}>{usd(n, 2)}</td>
                    <td className="j-muted" style={{ fontSize: 12 }}>{[t.htfBias ? { aligned: "Aligné", counter: "Contre", neutral: "Neutre" }[t.htfBias] : null, t.orderFlow ? { confirmed: "OF ✓", none: "OF —", against: "OF ✗" }[t.orderFlow] : null, t.grade].filter(Boolean).join(" · ") || "—"}{t.mistakes.length ? <span className="j-warn"> · {t.mistakes.length} erreur{t.mistakes.length > 1 ? "s" : ""}</span> : null}</td>
                  </tr>
                )
              })}
              {!list.length && <tr><td colSpan={11} className="j-muted">Aucun trade{trades.length ? " pour ce filtre" : " sur cette période : importe tes trades ou ajoute-en un"}.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {list.length > limit && <button className="j-btn" style={{ alignSelf: "center" }} onClick={() => setLimit((l) => l + 300)}>Afficher plus ({list.length - limit} restants)</button>}
      {open && <TradeDrawer t={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** Fiche d'un trade : chiffres, annotations (setup, biais HTF, order flow, note, émotions, checklist, erreurs) et notes. */
export function TradeDrawer({ t, onClose }: { t: Trade; onClose: () => void }) {
  const { data, act, accountLabel } = useJ()
  const [x, setX] = useState(t)
  const [err, setErr] = useState<string | null>(null)
  const set = <K extends keyof Trade>(k: K, v: Trade[K]) => setX((o) => ({ ...o, [k]: v }))
  const acc = data.accounts.find((a) => a.id === t.accountId)
  const size = acc ? acc.stages[acc.stageIndex]?.size || acc.size : 0
  const r = rMultiple(x), risk = riskAmount(x), n = netOf(x)
  const lib = data.setups.find((s) => s.name === x.setup)
  const save = async () => {
    try {
      await act({ action: "trade.update", trade: { id: x.id, stopLoss: x.stopLoss || null, takeProfit: x.takeProfit || null, setup: x.setup || null, style: x.style || null, emotionBefore: x.emotionBefore || null, emotionAfter: x.emotionAfter || null, confidence: x.confidence || null, planFollowed: x.planFollowed ?? null, mistakes: x.mistakes, checklist: x.checklist, tags: x.tags || null, notes: x.notes || null, htfBias: x.htfBias || null, orderFlow: x.orderFlow || null, grade: x.grade || null } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  const del = async () => { if (window.confirm("Supprimer ce trade du journal ?")) { await act({ action: "trade.delete", id: x.id }); onClose() } }
  return (
    <Modal title={`${x.symbol} · ${x.side === "long" ? "achat" : "vente"} · ${x.volume} lots`} onClose={onClose}>
      <div className="j-between"><span className="j-sub mo">{accountLabel(x.accountId)} · ticket {x.ticket} · {dateFr(x.openTime, true)} → {x.closeTime ? dateFr(x.closeTime, true) : "ouvert"} · {sessionOf(x.openTime)}</span><b className={`mo ${tone(n)}`} style={{ fontSize: 20 }}>{usd(n, 2)}</b></div>
      <div className="j-kpis">
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Entrée → sortie</div><div className="mo" style={{ marginTop: 6 }}>{x.openPrice} → {x.closePrice ?? "—"}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Risque</div><div className={`mo ${risk && size && (risk / size) * 100 > (acc?.riskMaxPct ?? 100) ? "j-down" : ""}`} style={{ marginTop: 6 }}>{risk ? `${plain$(risk)} · ${pct(size ? (risk / size) * 100 : null, 2)}` : "stop à saisir"}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Résultat en R</div><div className={`mo ${tone(r)}`} style={{ marginTop: 6 }}>{r != null ? rr(r) : "—"}</div></div>
        <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Durée</div><div className="mo" style={{ marginTop: 6 }}>{x.closeTime ? `${num((Date.parse(x.closeTime) - Date.parse(x.openTime)) / 60000, 0)} min` : "—"}</div></div>
      </div>
      <div className="j-form">
        <label><span>Stop loss</span><input type="number" step="any" value={x.stopLoss ?? ""} onChange={(e) => set("stopLoss", e.target.value ? +e.target.value : null)} /></label>
        <label><span>Take profit</span><input type="number" step="any" value={x.takeProfit ?? ""} onChange={(e) => set("takeProfit", e.target.value ? +e.target.value : null)} /></label>
        <label><span>Setup</span><input list="jr-setups" value={x.setup ?? ""} onChange={(e) => set("setup", e.target.value)} placeholder="choisis ou écris" /></label>
        <label><span>Qualité du setup</span><select value={x.grade ?? ""} onChange={(e) => set("grade", e.target.value || null)}><option value="">—</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select></label>
        <label><span>Biais de fond (HTF)</span><select value={x.htfBias ?? ""} onChange={(e) => set("htfBias", e.target.value || null)}><option value="">—</option>{Object.entries(BIAS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Order flow</span><select value={x.orderFlow ?? ""} onChange={(e) => set("orderFlow", e.target.value || null)}><option value="">—</option>{Object.entries(ORDERFLOW_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Style</span><select value={x.style ?? ""} onChange={(e) => set("style", e.target.value || null)}><option value="">—</option><option value="day">Day trading</option><option value="swing">Swing</option></select></label>
        <label><span>Plan respecté</span><select value={x.planFollowed == null ? "" : x.planFollowed ? "1" : "0"} onChange={(e) => set("planFollowed", e.target.value === "" ? null : e.target.value === "1")}><option value="">—</option><option value="1">Oui</option><option value="0">Non</option></select></label>
        <label><span>Émotion avant</span><select value={x.emotionBefore ?? ""} onChange={(e) => set("emotionBefore", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label><span>Émotion après</span><select value={x.emotionAfter ?? ""} onChange={(e) => set("emotionAfter", e.target.value || null)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label><span>Confiance (1 à 5)</span><input type="number" min={1} max={5} value={x.confidence ?? ""} onChange={(e) => set("confidence", e.target.value ? +e.target.value : null)} /></label>
        <label><span>Étiquettes</span><input value={x.tags ?? ""} onChange={(e) => set("tags", e.target.value)} placeholder="ex. london-open, news" /></label>
      </div>
      <datalist id="jr-setups">{data.setups.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      {x.comment && <div className="j-note">Commentaire du courtier : {x.comment}</div>}
      {lib && lib.checklist.length > 0 && (
        <div className="j-col" style={{ gap: 6 }}>
          <div className="j-lb">Checklist « {lib.name} » · {lib.checklist.filter((c) => x.checklist.includes(c)).length}/{lib.checklist.length}</div>
          {lib.checklist.map((c) => <label key={c} className="j-flex" style={{ fontSize: 13 }}><input type="checkbox" checked={x.checklist.includes(c)} onChange={() => set("checklist", x.checklist.includes(c) ? x.checklist.filter((y) => y !== c) : [...x.checklist, c])} />{c}</label>)}
        </div>
      )}
      <div className="j-col" style={{ gap: 6 }}>
        <div className="j-lb">Erreurs commises</div>
        <div className="j-flex">{Object.entries(MISTAKES).map(([k, l]) => <button key={k} className="j-chip" data-on={x.mistakes.includes(k) ? "1" : "0"} aria-pressed={x.mistakes.includes(k)} onClick={() => set("mistakes", x.mistakes.includes(k) ? x.mistakes.filter((m) => m !== k) : [...x.mistakes, k])}>{l}</button>)}</div>
      </div>
      <label className="j-field"><span>Notes : pourquoi l&apos;entrée, gestion, leçon</span><textarea rows={5} value={x.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></label>
      {err && <div className="j-err">{err}</div>}
      <div className="j-between"><button className="j-btn danger" onClick={del}>Supprimer</button><div className="j-flex"><button className="j-btn" onClick={onClose}>Annuler</button><button className="j-btn pri" onClick={save}>Enregistrer</button></div></div>
    </Modal>
  )
}

const nowLocal = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }

/** Saisie manuelle d'un trade, avec calcul du R en direct et les annotations du journal. */
export function AddTradeModal({ defaultAccount, onClose }: { defaultAccount: string; onClose: () => void }) {
  const { data, act } = useJ()
  const accounts = data.accounts.filter((a) => !a.archived)
  const [f, setF] = useState({ accountId: defaultAccount, symbol: "XAUUSD", side: "long", volume: "1", openTime: nowLocal(), closeTime: nowLocal(), openPrice: "", closePrice: "", stopLoss: "", takeProfit: "", profit: "", commission: "0", setup: "", grade: "", htfBias: "", orderFlow: "", emotionBefore: "", notes: "" })
  const [mistakes, setMistakes] = useState<string[]>([])
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }))
  const n = (v: string) => { const x = parseFloat(v.replace(",", ".")); return Number.isFinite(x) ? x : null }
  // Commission saisie comme un coût positif ; stockée négative, et le profit brut = net + frais (net = profit + commission)
  const fee = Math.abs(n(f.commission) ?? 0)
  const preview = { symbol: f.symbol, side: f.side as "long" | "short", volume: n(f.volume) ?? 1, openPrice: n(f.openPrice) ?? 0, closePrice: n(f.closePrice), openTime: f.openTime, closeTime: f.closeTime, stopLoss: n(f.stopLoss), commission: -fee, swap: 0, profit: (n(f.profit) ?? 0) + fee }
  const r = rMultiple(preview)
  const save = async () => {
    setErr(null)
    if (!f.accountId || !n(f.openPrice) || n(f.profit) == null) { setErr("Renseigne le compte, le prix d'entrée et le résultat en $."); return }
    try {
      await act({ action: "trade.create", trade: {
        accountId: f.accountId, symbol: f.symbol, side: f.side, volume: n(f.volume) ?? 1, openPrice: n(f.openPrice), closePrice: n(f.closePrice), openTime: new Date(f.openTime).toISOString(), closeTime: f.closeTime ? new Date(f.closeTime).toISOString() : null,
        stopLoss: n(f.stopLoss), takeProfit: n(f.takeProfit), commission: -fee, swap: 0, profit: (n(f.profit) ?? 0) + fee,
        setup: f.setup || null, grade: f.grade || null, htfBias: f.htfBias || null, orderFlow: f.orderFlow || null, emotionBefore: f.emotionBefore || null, mistakes, notes: f.notes || null,
      } })
      onClose()
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <Modal title="Ajouter un trade" onClose={onClose}>
      <div className="j-form">
        <label><span>Compte</span><select value={f.accountId} onChange={(e) => set("accountId", e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        <label><span>Actif</span><input list="jr-symbols" value={f.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase())} /></label>
        <label><span>Sens</span><select value={f.side} onChange={(e) => set("side", e.target.value)}><option value="long">Achat</option><option value="short">Vente</option></select></label>
        <label><span>Lots</span><input inputMode="decimal" value={f.volume} onChange={(e) => set("volume", e.target.value)} /></label>
        <label><span>Ouverture</span><input type="datetime-local" value={f.openTime} onChange={(e) => set("openTime", e.target.value)} /></label>
        <label><span>Fermeture</span><input type="datetime-local" value={f.closeTime} onChange={(e) => set("closeTime", e.target.value)} /></label>
        <label><span>Prix d&apos;entrée</span><input inputMode="decimal" value={f.openPrice} onChange={(e) => set("openPrice", e.target.value)} /></label>
        <label><span>Stop loss</span><input inputMode="decimal" value={f.stopLoss} onChange={(e) => set("stopLoss", e.target.value)} /></label>
        <label><span>Prix de sortie</span><input inputMode="decimal" value={f.closePrice} onChange={(e) => set("closePrice", e.target.value)} /></label>
        <label><span>Take profit</span><input inputMode="decimal" value={f.takeProfit} onChange={(e) => set("takeProfit", e.target.value)} /></label>
        <label><span>Résultat net ($)</span><input inputMode="decimal" value={f.profit} onChange={(e) => set("profit", e.target.value)} placeholder="ex. 250 ou -100" /></label>
        <label><span>Frais ($, déjà dans le net)</span><input inputMode="decimal" value={f.commission} onChange={(e) => set("commission", e.target.value)} /></label>
        <label><span>Setup</span><input list="jr-setups2" value={f.setup} onChange={(e) => set("setup", e.target.value)} /></label>
        <label><span>Qualité</span><select value={f.grade} onChange={(e) => set("grade", e.target.value)}><option value="">—</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select></label>
        <label><span>Biais HTF</span><select value={f.htfBias} onChange={(e) => set("htfBias", e.target.value)}><option value="">—</option>{Object.entries(BIAS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Order flow</span><select value={f.orderFlow} onChange={(e) => set("orderFlow", e.target.value)}><option value="">—</option>{Object.entries(ORDERFLOW_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span>Émotion avant</span><select value={f.emotionBefore} onChange={(e) => set("emotionBefore", e.target.value)}><option value="">—</option>{EMOTIONS.map((m) => <option key={m}>{m}</option>)}</select></label>
      </div>
      <datalist id="jr-setups2">{data.setups.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      <datalist id="jr-symbols">{[...new Set(data.trades.map((t) => t.symbol))].map((s) => <option key={s} value={s} />)}</datalist>
      <div className="j-flex">{Object.entries(MISTAKES).map(([k, l]) => <button key={k} className="j-chip" data-on={mistakes.includes(k) ? "1" : "0"} aria-pressed={mistakes.includes(k)} onClick={() => setMistakes((m) => (m.includes(k) ? m.filter((y) => y !== k) : [...m, k]))}>{l}</button>)}</div>
      <label className="j-field"><span>Notes</span><textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Contexte, raison de l'entrée, émotions…" /></label>
      <div className="j-between">
        <span className="mo j-muted">Session : <b style={{ color: "var(--text)" }}>{f.openTime ? sessionOf(new Date(f.openTime)) : "—"}</b> · Résultat : <b className={tone(r)}>{r != null ? rr(r) : "R calculé avec le stop et la sortie"}</b></span>
        {err && <span className="j-err">{err}</span>}
      </div>
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>Annuler</button><button className="j-btn pri" onClick={save}>Enregistrer le trade</button></div>
    </Modal>
  )
}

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

type Fmt = "tradelocker" | "paste" | "mt5" | "csv" | "atlas"
const HELP: Record<Fmt, string> = {
  tradelocker: "Dans TradeLocker, exporte en CSV « Trades History » et « Orders History » (qui porte les stops), puis choisis les deux fichiers. Réimporter ne crée aucun doublon et complète les stops manquants.",
  paste: "Dans l'historique The5ers, sélectionne tout le tableau des trades (avec la ligne « Trades: »), copie et colle ici. Ce tableau n'a pas les stops : importe ensuite le rapport MT5 pour les ajouter.",
  mt5: "MetaTrader 5 : onglet Historique, vue « Positions », clic droit › Rapport › HTML. Stops, objectifs et commentaires sont repris ; un commentaire qui contient le code d'un setup classe le trade tout seul.",
  csv: "Export MT4/MT5, cTrader ou maison : colonnes Symbol, Type, Volume, Open Time, Open Price, S/L, T/P, Close Time, Close Price, Commission, Swap, Profit.",
  atlas: "Dans Atlas Journal, « Envoyer au terminal », puis colle ici : comptes, trades, setups, émotions, notes et revues sont repris, sans doublon.",
}

export function ImportModal({ defaultAccount, onClose }: { defaultAccount: string; onClose: () => void }) {
  const { data, act } = useJ()
  const accounts = data.accounts.filter((a) => !a.archived)
  const [accountId, setAccountId] = useState(defaultAccount)
  const [format, setFormat] = useState<Fmt>(accounts.length ? "tradelocker" : "atlas")
  const [text, setText] = useState("")
  const [names, setNames] = useState("")
  const [tl, setTl] = useState<{ trades?: string; orders?: string }>({})
  const [serverTz, setServerTz] = useState<"ny" | "paris">("ny")
  const [msg, setMsg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reset = (f: Fmt) => { setFormat(f); setText(""); setNames(""); setTl({}); setMsg(null); setErr(null) }
  const onFile = async (file: File | undefined, kind?: "trades" | "orders") => {
    if (!file) return
    setMsg(null); setErr(null)
    if (format === "tradelocker" && kind) {
      const next = { ...tl, [kind]: await file.text() }
      setTl(next); setNames((s) => [s, file.name].filter(Boolean).join(" + "))
      setText([next.trades, next.orders].filter(Boolean).join("\n<<<FICHIER>>>\n"))
    } else { setNames(file.name); setText(format === "mt5" ? decodeReport(await file.arrayBuffer()) : await file.text()) }
  }
  const run = async () => {
    setBusy(true); setErr(null)
    try {
      if (format === "atlas") {
        const r = (await act({ action: "atlas.import", text })) as { accounts: { label: string; added: number; updated: number }[]; setupsAdded: number; reviews: number }
        setMsg(`${r.accounts.map((a) => `${a.label} : ${a.added} ajoutés, ${a.updated} mis à jour`).join(" · ")} · ${r.setupsAdded} setups, ${r.reviews} revues.`)
      } else {
        const r = (await act({ action: "trades.import", accountId, text, format, tz: "Europe/Paris", serverTz })) as { found: number; added: number; duplicates: number; completed?: number; expected: number | null }
        setMsg(`${r.found} trades lus, ${r.added} ajoutés, ${r.duplicates} déjà présents${r.completed ? ` (${r.completed} complétés)` : ""}.${r.expected != null && r.expected > r.found ? ` Le relevé en annonce ${r.expected} : vérifie que tout le tableau a été copié.` : ""}`)
      }
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const isFile = format !== "paste" && format !== "atlas"
  return (
    <Modal title="Importer des trades" onClose={onClose} width={720}>
      <Seg label="Format" value={format} onChange={reset} options={[["tradelocker", "TradeLocker (The5ers)"], ["paste", "Coller depuis The5ers"], ["mt5", "Rapport MT5"], ["csv", "CSV"], ["atlas", "Atlas"]]} />
      <p className="j-note" style={{ margin: 0 }}>{HELP[format]}</p>
      {format !== "atlas" && <label className="j-field"><span>Compte</span><select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.label} · {a.login}</option>)}</select></label>}
      {format !== "atlas" && !accounts.length && <div className="j-warn">Crée d&apos;abord un compte dans l&apos;écran « Comptes ».</div>}
      {isFile ? (
        <div className="j-row">
          {format === "tradelocker" ? (<>
            <label className="j-drop"><b>1. Historique des trades</b><span className="j-note">Trades History (.csv)</span><input type="file" accept=".csv" onChange={(e) => onFile(e.target.files?.[0], "trades")} /></label>
            <label className="j-drop"><b>2. Historique des ordres</b><span className="j-note">Orders History (.csv), pour les stops</span><input type="file" accept=".csv" onChange={(e) => onFile(e.target.files?.[0], "orders")} /></label>
          </>) : <label className="j-drop"><b>Choisir le fichier</b><span className="j-note">{format === "mt5" ? "Rapport HTML de MT5" : "Fichier .csv"}</span><input type="file" accept={format === "mt5" ? ".html,.htm" : ".csv,.txt"} onChange={(e) => onFile(e.target.files?.[0])} /></label>}
        </div>
      ) : <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Colle ici…" />}
      {format === "mt5" && <label className="j-field"><span>Heure du rapport</span><select value={serverTz} onChange={(e) => setServerTz(e.target.value as "ny" | "paris")}><option value="ny">Heure serveur MT5 (UTC+2, +3 en été)</option><option value="paris">Heure de Paris</option></select></label>}
      {names && <div className="j-note">Fichier : {names}</div>}
      {msg && <div className="j-up" style={{ fontSize: 13 }}>{msg}</div>}
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>Fermer</button><button className="j-btn pri" onClick={run} disabled={busy || !text.trim() || (format !== "atlas" && !accountId)}>{busy ? "Import…" : "Importer"}</button></div>
    </Modal>
  )
}
