"use client"

import { useMemo, useState } from "react"
import { BACKTEST, BT_PERIODS } from "@/lib/terminal/backtest-verdict"
import { backtestReport, btRows, coverage, shortDate, compareToBacktest, enrich, expectedVsReal, groupBy, SESSIONS, slotStats, summarize, type Row, type Slot } from "@/lib/journal/analytics"
import { HourHeat } from "./view-analysis"
import type { ViewProps } from "./journal-app"
import { Bars, Card, Empty, Groups, Histogram, LineChart, Modal, num, pct, pf, postJson, rr, Seg, tone, useJ, type BtRun } from "./ui"

const ALL_ID = "__all"
const R_MODE: Record<string, string> = { file: "R lus dans le fichier", risk: "R = résultat ÷ risque par trade", avgloss: "R estimés (perte moyenne = 1 R)", none: "pas de R" }
const VERDICT_COLOR: Record<string, string> = { conforme: "var(--up)", "au-dessus": "var(--up)", "en retrait": "var(--warn)", décroche: "var(--down)", "échantillon faible": "var(--muted)" }
const ALIASES: Record<string, string[]> = { NAS100: ["NAS100", "US100", "USTEC", "NDX", "NQ"], US500: ["US500", "SPX500", "SPX", "ES"], XAUUSD: ["XAUUSD", "GOLD"], EURUSD: ["EURUSD"], GBPUSD: ["GBPUSD"] }

async function fileToCsv(f: File): Promise<string> {
  if (!/\.xlsx?$/i.test(f.name)) return f.text()
  const XLSX = await import("xlsx")
  const wb = XLSX.read(await f.arrayBuffer(), { type: "array" })
  const name = wb.SheetNames.find((n) => /list of trades|liste des (trades|transactions)/i.test(n)) ?? wb.SheetNames.find((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n]).toLowerCase().includes("trade #")) ?? wb.SheetNames[0]
  return XLSX.utils.sheet_to_csv(wb.Sheets[name])
}

/** « journal-XAUUSD-oanda_·_2026-11-04_18-00-2026-12-21 » devient « XAUUSD · replay du 04/11/2026 ». */
export function cleanName(raw: string) {
  const m = raw.match(/^journal-([A-Za-z0-9]+)-[A-Za-z]+[_\s·.-]*(\d{4})-(\d{2})-(\d{2})[_\s](\d{2})-\d{2}/)
  return m ? `${m[1].toUpperCase()} · replay du ${m[4]}/${m[3]}/${m[2]} ${m[5]}h` : raw
}

function RunForm({ run, onClose }: { run: BtRun | null; onClose: () => void }) {
  const { data, bt } = useJ()
  const [f, setF] = useState({ name: run?.name ?? "", setup: run?.setup ?? "", symbol: run?.symbol ?? "", timeframe: run?.timeframe ?? "", riskAmount: run?.riskAmount ? String(run.riskAmount) : "", notes: run?.notes ?? "", tz: "Europe/Paris" })
  const [text, setText] = useState("")
  const [file, setFile] = useState("")
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const set = (k: keyof typeof f, v: string) => setF((o) => ({ ...o, [k]: v }))
  const onFile = async (x: File | undefined) => {
    if (!x) return
    setErr(null); setFile(x.name)
    try { setText(await fileToCsv(x)); if (!f.name) set("name", x.name.replace(/\.(csv|xlsx?|txt)$/i, "")) } catch (e) { setErr(`Lecture impossible : ${(e as Error).message}`) }
  }
  const save = async () => {
    setBusy(true); setErr(null)
    const risk = parseFloat(f.riskAmount.replace(",", "."))
    const meta = { name: f.name.trim(), setup: f.setup || null, symbol: f.symbol || null, timeframe: f.timeframe || null, notes: f.notes || null, riskAmount: Number.isFinite(risk) && risk > 0 ? risk : null }
    try {
      if (run) { await bt({ action: "backtest.update", run: { id: run.id, ...meta } }); onClose() }
      else {
        const r = (await bt({ action: "backtest.import", run: { ...meta, text, tz: f.tz } })) as { trades: number; skipped: number; format: string; rMode: string; warnings: string[] }
        setDone(`${r.trades} trades importés (${r.format === "tradingview" ? "export TradingView" : "CSV"}${r.skipped ? `, ${r.skipped} lignes ignorées` : ""}) · ${R_MODE[r.rMode]}.${r.warnings.length ? ` ${r.warnings.join(" ")}` : ""}`)
      }
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Modal title={run ? `Réglages de « ${run.name} »` : "Importer un backtest"} onClose={onClose} width={720}>
      {!run && (<>
        <p className="j-note" style={{ margin: 0 }}>TradingView : testeur de stratégie › onglet « Liste des trades » › exporter (CSV ou XLSX). Ou ton propre CSV, une ligne par trade, avec une date et un résultat : colonne <span className="mo">r</span> (en R) ou <span className="mo">profit</span> (en $), et si possible <span className="mo">symbol</span>, <span className="mo">side</span>.</p>
        <label className="j-drop"><b>{file || "Choisir le fichier"}</b><span className="j-note">.csv ou .xlsx</span><input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={(e) => onFile(e.target.files?.[0])} /></label>
      </>)}
      <div className="j-form">
        <label><span>Nom</span><input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="CRT H1 · XAUUSD · 2023-2026" /></label>
        <label><span>Setup du journal</span><select value={f.setup} onChange={(e) => set("setup", e.target.value)}><option value="">— aucun —</option>{data.setups.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}</select></label>
        <label><span>Actif</span><input value={f.symbol} onChange={(e) => set("symbol", e.target.value.toUpperCase())} placeholder="XAUUSD" /></label>
        <label><span>Unité de temps</span><input value={f.timeframe} onChange={(e) => set("timeframe", e.target.value)} placeholder="H1 / M5" /></label>
        <label><span>Risque par trade (devise du backtest)</span><input inputMode="decimal" value={f.riskAmount} onChange={(e) => set("riskAmount", e.target.value)} placeholder="ex. 100 pour 1 R = 100 $" /></label>
        {!run && <label><span>Heure du fichier</span><select value={f.tz} onChange={(e) => set("tz", e.target.value)}><option value="Europe/Paris">Heure de Paris</option><option value="America/New_York">Heure de New York</option><option value="UTC">UTC</option></select></label>}
      </div>
      <label className="j-field"><span>Notes : règles testées, période, frais</span><textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></label>
      {done && <div className="j-up" style={{ fontSize: 13 }}>{done}</div>}
      {err && <div className="j-err">{err}</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>{done ? "Fermer" : "Annuler"}</button>{!done && <button className="j-btn pri" disabled={busy || !f.name.trim() || (!run && !text)} onClick={save}>{busy ? "Import…" : run ? "Enregistrer" : "Importer"}</button>}</div>
    </Modal>
  )
}

/** Réel contre backtest pour un backtest relié à un setup : écart, verdict, courbe attendue et sessions. */
function Comparison({ run, rows }: { run: BtRun; rows: Row[] }) {
  const [sameSymbol, setSameSymbol] = useState(false)
  const real = rows.filter((x) => x.t.setup === run.setup && x.r != null && (!sameSymbol || !run.symbol || x.t.symbol === run.symbol))
  const btR = run.trades.map((t) => t.r).filter((x): x is number => x != null)
  const c = compareToBacktest(btR, real.map((x) => x.r!))
  const curve = expectedVsReal(real, { [run.setup!]: c.btMean })
  const btRep = backtestReport(run.trades)
  const realBySession = groupBy(real, (x) => x.session, SESSIONS)
  return (
    <Card title={`Réel contre backtest · setup « ${run.setup} »`} sub={`${c.nReal} trades réels avec stop · ${c.nBt} trades de backtest`} right={run.symbol ? <label className="j-flex j-note"><input type="checkbox" checked={sameSymbol} onChange={(e) => setSameSymbol(e.target.checked)} />seulement {run.symbol}</label> : undefined}>
      {!c.nReal ? <div className="j-note">Aucun trade réel classé dans le setup « {run.setup} » avec un stop. Classe tes trades dans ce setup (fiche du trade) pour les comparer.</div> : (
        <div className="j-col" style={{ gap: 14 }}>
          <div className="j-kpis">
            <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Espérance backtest</div><div className={`mo ${tone(c.btMean)}`} style={{ marginTop: 6, fontSize: 18 }}>{rr(c.btMean)}</div><div className="j-sub mo">{pct(c.btWin)} de réussite</div></div>
            <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Espérance réelle</div><div className={`mo ${tone(c.realMean)}`} style={{ marginTop: 6, fontSize: 18 }}>{rr(c.realMean)}</div><div className="j-sub mo">{pct(c.realWin)} de réussite</div></div>
            <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Écart par trade</div><div className={`mo ${tone(c.diff)}`} style={{ marginTop: 6, fontSize: 18 }}>{rr(c.diff)}</div><div className="j-sub mo">réel de {rr(c.lo)} à {rr(c.hi)} (95 %)</div></div>
            <div className="j-card" style={{ padding: 12 }}><div className="j-lb">Verdict</div><div style={{ marginTop: 6, fontSize: 18, fontWeight: 600, color: VERDICT_COLOR[c.verdict] }}>{c.verdict === "conforme" ? "Conforme au backtest" : c.verdict === "au-dessus" ? "Au-dessus du backtest" : c.verdict === "en retrait" ? "En retrait" : c.verdict === "décroche" ? "Décroche du backtest" : "Échantillon faible"}</div><div className="j-sub">{c.verdict === "échantillon faible" ? `au moins 20 trades réels (${c.nReal} pour l'instant)` : c.verdict === "décroche" ? "l'espérance du backtest est hors de la fourchette du réel : exécution ou conditions à revoir" : "l'écart reste dans la marge d'erreur"}</div></div>
          </div>
          <div>
            <div className="j-flex j-note" style={{ marginBottom: 6 }}><span style={{ width: 14, height: 2, background: "#45dca4" }} />R réel cumulé<span style={{ width: 14, borderTop: "2px dashed #cbc1c4", marginLeft: 10 }} />attendu si chaque trade rapportait l&apos;espérance du backtest</div>
            <LineChart label="R réel contre attendu" series={[{ values: [0, ...curve.map((p) => p.real)], color: "#45dca4" }, { values: [0, ...curve.map((p) => p.expected)], color: "#cbc1c4", dash: true }]} />
          </div>
          <div className="j-scroll"><table className="j-t">
            <thead><tr><th style={{ width: "28%" }}>Session</th><th className="r" style={{ width: "18%" }}>Backtest · par trade</th><th className="r" style={{ width: "18%" }}>Réel · par trade</th><th className="r" style={{ width: "18%" }}>Écart</th><th className="r" style={{ width: "18%" }}>Trades réels</th></tr></thead>
            <tbody>{SESSIONS.map((sn) => {
              const b = btRep.bySession.find((g) => g.key === sn), r = realBySession.find((g) => g.key === sn)
              if (!b && !r) return null
              return <tr key={sn}><td>{sn}</td><td className={`r mo ${tone(b?.avgR)}`}>{rr(b?.avgR)}</td><td className={`r mo ${tone(r?.avgR)}`}>{rr(r?.avgR)}</td><td className={`r mo ${tone(r && b ? (r.avgR ?? 0) - (b.avgR ?? 0) : null)}`}>{r && b ? rr((r.avgR ?? 0) - (b.avgR ?? 0)) : "—"}</td><td className="r mo">{r?.n ?? 0}</td></tr>
            })}</tbody>
          </table></div>
          {c.needed != null && c.verdict === "échantillon faible" && <div className="j-note">Pour distinguer un écart de {rr(Math.abs(c.diff))} par trade de la chance, il faut environ {c.needed} trades réels.</div>}
        </div>
      )}
    </Card>
  )
}

function RunReport({ run, rows }: { run: BtRun; rows: Row[] }) {
  const { bt } = useJ()
  const [edit, setEdit] = useState(false)
  const rep = useMemo(() => backtestReport(run.trades), [run])
  const heat = useMemo(() => btRows(run.trades), [run])
  const s = rep.stats
  const [tab, setTab] = useState<"temps" | "contexte" | "heures">("heures")
  return (
    <div className="j-col" style={{ gap: 14 }}>
      <div className="j-between">
        <div><h2 style={{ margin: 0, fontSize: 18 }}>{run.name}</h2><div className="j-sub">{[run.setup && `setup ${run.setup}`, run.symbol, run.timeframe, R_MODE[run.rMode], run.id === ALL_ID ? null : run.source === "tradingview" ? "export TradingView" : "CSV"].filter(Boolean).join(" · ")}</div></div>
        {run.id !== ALL_ID && <div className="j-flex"><button className="j-btn" onClick={() => setEdit(true)}>Réglages</button><button className="j-btn danger" onClick={async () => { if (window.confirm(`Supprimer le backtest « ${run.name} » ?`)) await bt({ action: "backtest.delete", id: run.id }) }}>Supprimer</button></div>}
      </div>
      {run.notes && <p className="j-note" style={{ margin: 0, whiteSpace: "pre-line" }}>{run.notes}</p>}
      <div className="j-kpis">
        <div className="j-card" style={{ padding: 14 }}><div className="j-lb">Trades</div><div className="mo" style={{ fontSize: 20, marginTop: 6 }}>{s.n}</div><div className="j-sub mo">{pct(s.winRate)} de réussite</div></div>
        <div className="j-card" style={{ padding: 14 }}><div className="j-lb">Espérance</div><div className={`mo ${tone(s.avgR)}`} style={{ fontSize: 20, marginTop: 6 }}>{rr(s.avgR)}</div><div className="j-sub mo">par trade</div></div>
        <div className="j-card" style={{ padding: 14 }}><div className="j-lb">R total</div><div className={`mo ${tone(s.totalR)}`} style={{ fontSize: 20, marginTop: 6 }}>{rr(s.totalR, 1)}</div><div className="j-sub mo">fact. profit {pf(s.profitFactorR)}</div></div>
        <div className="j-card" style={{ padding: 14 }}><div className="j-lb">Drawdown max</div><div className="mo j-down" style={{ fontSize: 20, marginTop: 6 }}>{rr(-(s.maxDDR ?? 0), 1)}</div><div className="j-sub mo">pire série {s.worstStreak} pertes</div></div>
        <div className="j-card" style={{ padding: 14 }}><div className="j-lb">Années gagnantes</div><div className="mo" style={{ fontSize: 20, marginTop: 6 }}>{rep.byYear.filter((y) => (y.totalR ?? 0) > 0).length} / {rep.byYear.length}</div><div className="j-sub mo">mois gagnants {num((rep.byMonth.filter((m) => (m.totalR ?? 0) > 0).length / Math.max(1, rep.byMonth.length)) * 100, 0)} %</div></div>
      </div>
      <div className="j-row">
        <Card title="Courbe en R" style={{ flex: "3 1 440px" }}><LineChart label="Courbe du backtest" series={[{ values: [0, ...rep.curve.map((c) => c.equityR)], color: "#b48cff", fill: true }]} labels={rep.curve.length ? [rep.curve[0].date, rep.curve[rep.curve.length - 1].date] : undefined} /></Card>
        <Card title="Répartition des R" style={{ flex: "2 1 300px" }}><Histogram bins={rep.histogram} /></Card>
      </div>
      <EdgeSlots rep={rep} run={run} rows={rows} />
      <div className="j-flex"><Seg label="Découpage" value={tab} onChange={setTab} options={[["heures", "Heures et marchés"], ["contexte", "Sessions, jours, sens"], ["temps", "Années et mois"]]} /></div>
      {tab === "heures" ? (
        <div className="j-col" style={{ gap: 14 }}>
          <Card title="Résultat par jour et heure d'ouverture (Paris)" sub="Le chiffre dans chaque case est le nombre de trades ; la couleur, le résultat en R"><HourHeat rows={heat} useR={rep.stats.useR} /></Card>
          <div className="j-row">
            <Card title="Par heure d'ouverture (Paris)" style={{ flex: "2 1 420px" }}><Groups groups={rep.byHour} min={20} /></Card>
            <div className="j-col" style={{ flex: "1 1 300px", gap: 14 }}>
              <Card title="Par type de marché"><Groups groups={rep.byMarket} min={20} /></Card>
              <Card title="Par durée du trade"><Groups groups={rep.byDuration} min={20} empty="Pas d'heure de clôture dans ce fichier" /></Card>
            </div>
          </div>
        </div>
      ) : tab === "temps" ? (
        <div className="j-row">
          <Card title="Par année"><Groups groups={rep.byYear} min={20} /></Card>
          <Card title="R par mois" style={{ flex: "2 1 420px" }}><Bars label="R par mois" items={rep.byMonth.map((m) => ({ label: m.key, value: m.totalR ?? 0, title: `${m.key} : ${rr(m.totalR, 1)} · ${m.n} trades` }))} /></Card>
        </div>
      ) : (
        <div className="j-row">
          <Card title="Par session"><Groups groups={rep.bySession} min={20} /></Card>
          <Card title="Par killzone"><Groups groups={rep.byKillzone} min={20} /></Card>
          <Card title="Par jour"><Groups groups={rep.byWeekday} min={20} /></Card>
          <Card title="Achats / ventes"><Groups groups={rep.bySide} min={20} /></Card>
          {rep.bySymbol.length > 1 && <Card title="Par actif"><Groups groups={rep.bySymbol} min={20} /></Card>}
        </div>
      )}
      {run.setup ? <Comparison run={run} rows={rows} /> : <div className="j-note">Relie ce backtest à un setup du journal (Réglages) pour le comparer à tes trades réels.</div>}
      {edit && <RunForm run={run} onClose={() => setEdit(false)} />}
    </div>
  )
}

type BatchItem = { file: File; name: string; status: "attente" | "lecture" | "ok" | "doublon" | "erreur"; msg?: string }
const STATUS_LABEL: Record<BatchItem["status"], string> = { attente: "En attente", lecture: "Import…", ok: "Importé", doublon: "Déjà importé", erreur: "Erreur" }

/** Import de plusieurs fichiers d'un coup : un backtest par fichier, mêmes réglages pour tous. */
function BatchForm({ onClose }: { onClose: () => void }) {
  const { data, reload } = useJ()
  const [items, setItems] = useState<BatchItem[]>([])
  const [setup, setSetup] = useState("")
  const [tz, setTz] = useState("Europe/Paris")
  const [risk, setRisk] = useState("")
  const [busy, setBusy] = useState(false)
  const [ran, setRan] = useState(false)
  const upd = (i: number, p: Partial<BatchItem>) => setItems((o) => o.map((x, k) => (k === i ? { ...x, ...p } : x)))
  const add = (fl: FileList | null) => {
    if (!fl) return
    setItems((o) => {
      const known = new Set(o.map((i) => `${i.file.name}${i.file.size}`))
      return [...o, ...[...fl].filter((f) => /\.(csv|txt|xlsx?)$/i.test(f.name) && !known.has(`${f.name}${f.size}`)).map((file): BatchItem => ({ file, name: cleanName(file.name.replace(/\.(csv|xlsx?|txt)$/i, "")), status: "attente" }))]
    })
  }
  const start = async () => {
    setBusy(true); setRan(true)
    const r = parseFloat(risk.replace(",", "."))
    for (let i = 0; i < items.length; i++) {
      if (items[i].status === "ok" || items[i].status === "doublon") continue
      upd(i, { status: "lecture", msg: undefined })
      try {
        const text = await fileToCsv(items[i].file)
        if (text.length > 4_000_000) throw new Error("fichier trop gros (plus de 4 Mo une fois lu) : découpe-le en deux")
        const res = await postJson<{ trades: number; duplicate?: boolean; skipped?: number }>("/api/journal", { action: "backtest.import", run: { name: items[i].name.trim().slice(0, 80) || items[i].file.name.slice(0, 80), setup: setup || null, riskAmount: Number.isFinite(r) && r > 0 ? r : null, text, tz, skipExisting: true } })
        upd(i, res.duplicate ? { status: "doublon", msg: `${res.trades} trades, déjà dans tes backtests` } : { status: "ok", msg: `${res.trades} trades${res.skipped ? `, ${res.skipped} lignes ignorées` : ""}` })
      } catch (e) { upd(i, { status: "erreur", msg: (e as Error).message }) }
    }
    await reload()
    setBusy(false)
  }
  const ok = items.filter((i) => i.status === "ok").length, bad = items.filter((i) => i.status === "erreur").length
  const pending = items.some((i) => i.status === "attente" || i.status === "erreur")
  return (
    <Modal title="Importer plusieurs backtests" onClose={onClose} width={760}>
      <p className="j-note" style={{ margin: 0 }}>Choisis autant de fichiers que tu veux (.csv ou .xlsx, export TradingView ou journal). Chaque fichier devient un backtest, nommé comme le fichier. Les réglages ci-dessous s'appliquent à tous ; tu pourras renommer ou relier chaque backtest ensuite.</p>
      <label className="j-drop"><b>{items.length ? `${items.length} fichier${items.length > 1 ? "s" : ""} choisi${items.length > 1 ? "s" : ""} · ajouter d'autres` : "Choisir les fichiers"}</b><span className="j-note">sélection multiple : Cmd+A dans le dossier pour tout prendre</span><input type="file" multiple accept=".csv,.txt,.xlsx,.xls" disabled={busy} onChange={(e) => { add(e.target.files); e.target.value = "" }} /></label>
      <div className="j-form">
        <label><span>Setup du journal (pour tous)</span><select value={setup} onChange={(e) => setSetup(e.target.value)} disabled={busy}><option value="">— aucun —</option>{data.setups.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}</select></label>
        <label><span>Heure des fichiers</span><select value={tz} onChange={(e) => setTz(e.target.value)} disabled={busy}><option value="Europe/Paris">Heure de Paris</option><option value="America/New_York">Heure de New York</option><option value="UTC">UTC</option></select></label>
        <label><span>Risque par trade (si pas de colonne R)</span><input inputMode="decimal" value={risk} onChange={(e) => setRisk(e.target.value)} placeholder="ex. 100" disabled={busy} /></label>
      </div>
      {items.length > 0 && (
        <div className="j-scroll" style={{ maxHeight: 280, overflowY: "auto" }}><table className="j-t">
          <thead><tr><th>Fichier</th><th style={{ width: 130 }}>État</th><th /></tr></thead>
          <tbody>{items.map((it, i) => (
            <tr key={`${it.file.name}${it.file.size}`}>
              <td><input aria-label={`Nom du backtest ${it.file.name}`} value={it.name} disabled={busy || it.status === "ok" || it.status === "doublon"} onChange={(e) => upd(i, { name: e.target.value })} style={{ width: "100%" }} /><div className="j-dim" style={{ fontSize: 11 }}>{it.file.name}</div></td>
              <td className={it.status === "ok" ? "j-up" : it.status === "erreur" ? "j-down" : "j-muted"}>{STATUS_LABEL[it.status]}<div className="j-dim" style={{ fontSize: 11 }}>{it.msg}</div></td>
              <td className="r">{!busy && it.status !== "ok" && it.status !== "doublon" && <button className="j-btn" onClick={() => setItems((o) => o.filter((_, k) => k !== i))}>Retirer</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {ran && !busy && <div className={bad ? "j-err" : "j-up"} style={{ fontSize: 13 }}>{ok} backtest{ok > 1 ? "s" : ""} importé{ok > 1 ? "s" : ""}{bad ? `, ${bad} en erreur (corrige le fichier puis relance : les fichiers déjà importés sont ignorés)` : ""}.</div>}
      <div className="j-flex" style={{ justifyContent: "flex-end" }}><button className="j-btn" onClick={onClose}>{ran && !busy ? "Fermer" : "Annuler"}</button>{(!ran || (pending && !busy)) && <button className="j-btn pri" disabled={busy || !items.length} onClick={start}>{busy ? "Import en cours…" : ran ? "Relancer" : `Importer ${items.length || ""} fichier${items.length > 1 ? "s" : ""}`}</button>}</div>
    </Modal>
  )
}

const canon = (sym: string) => Object.entries(ALIASES).find(([, a]) => a.includes(sym.toUpperCase()))?.[0] ?? sym.toUpperCase()
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
const fr = (d: string) => `${shortDate(d)} ${d.slice(0, 4)}`

/** Ce que couvrent les backtests : jours, mois, marchés, et ce qu'il reste pour un jeu complet. */
function Coverage({ trades }: { trades: BtRun["trades"] }) {
  const cov = useMemo(() => coverage(trades.map((t) => ({ ...t, symbol: canon(t.symbol) })), Object.keys(BACKTEST)), [trades])
  const [sym, setSym] = useState("")
  const mx = Math.max(1, ...cov.years.flatMap((y) => MOIS.map((_, m) => cov.monthCount(sym || null, `${y}-${String(m + 1).padStart(2, "0")}`))))
  const todo = cov.checks.filter((c) => !c.done)
  return (
    <Card title="Couverture : ce que tu as testé, ce qu'il reste" sub={`${cov.n} trades sur ${cov.days} jour${cov.days > 1 ? "s" : ""} de marché${cov.first ? `, du ${fr(cov.first)} au ${fr(cov.last!)}` : ""} · ${cov.checks.length - todo.length} critères sur ${cov.checks.length} remplis`}>
      <div className="j-col" style={{ gap: 16 }}>
        <div className="j-scroll"><table className="j-t" style={{ minWidth: 640 }}>
          <thead><tr><th>Marché</th><th className="r">Trades</th><th className="r">Jours</th><th className="r">Mois</th><th>Années</th><th className="r">Du</th><th className="r">Au</th></tr></thead>
          <tbody>{cov.markets.map((m) => (
            <tr key={m.symbol}><td><b>{m.symbol}</b></td><td className="r mo">{m.n}</td><td className="r mo">{m.days}</td><td className="r mo">{m.months}</td><td className="mo">{m.years.join(" · ")}</td><td className="r mo j-dim">{fr(m.first)}</td><td className="r mo j-dim">{fr(m.last)}</td></tr>
          ))}
          {Object.keys(BACKTEST).filter((k) => !cov.markets.some((m) => m.symbol === k)).map((k) => <tr key={k}><td><b>{k}</b></td><td colSpan={6} className="j-down">Jamais testé</td></tr>)}</tbody>
        </table></div>
        <div>
          <div className="j-between" style={{ marginBottom: 8 }}><div className="j-lb">Mois couverts (nombre de trades par mois)</div>
            <select aria-label="Marché affiché" value={sym} onChange={(e) => setSym(e.target.value)} style={{ width: "auto" }}><option value="">Tous les marchés</option>{cov.markets.map((m) => <option key={m.symbol} value={m.symbol}>{m.symbol}</option>)}</select></div>
          <div className="j-scroll"><div style={{ display: "grid", gridTemplateColumns: "48px repeat(12, minmax(34px, 1fr))", gap: 3, minWidth: 520 }}>
            <div />{MOIS.map((m) => <div key={m} className="mo j-dim" style={{ fontSize: 10.5, textAlign: "center" }}>{m}</div>)}
            {cov.years.flatMap((y) => [<div key={y} className="mo j-muted" style={{ fontSize: 12, alignSelf: "center" }}>{y}</div>, ...MOIS.map((_, m) => {
              const n = cov.monthCount(sym || null, `${y}-${String(m + 1).padStart(2, "0")}`)
              return <div key={`${y}${m}`} title={`${MOIS[m]} ${y} : ${n} trade${n > 1 ? "s" : ""}`} className="mo" style={{ height: 24, borderRadius: 4, display: "grid", placeItems: "center", fontSize: 10, background: n ? `rgba(180,140,255,${(0.2 + (n / mx) * 0.6).toFixed(2)})` : "rgba(255,255,255,.045)" }}>{n || ""}</div>
            })])}
          </div></div>
        </div>
        <div>
          <div className="j-lb" style={{ marginBottom: 6 }}>Pour un backtest complet</div>
          {cov.checks.map((c) => (
            <div key={c.label + c.need} style={{ display: "flex", gap: 10, padding: "7px 0", borderTop: "1px solid #1b1d22", alignItems: "baseline" }}>
              <span style={{ width: 16, color: c.done ? "var(--up)" : "var(--warn)" }}>{c.done ? "✓" : "○"}</span>
              <div style={{ flex: 1, minWidth: 0 }}><b>{c.label}</b><div className="j-sub">{c.detail ?? ""}</div></div>
              <div className="mo" style={{ fontSize: 12, textAlign: "right" }}><span className={c.done ? "j-up" : ""}>{c.have}</span><div className="j-dim" style={{ fontSize: 11 }}>objectif : {c.need}</div></div>
            </div>
          ))}
        </div>
        <p className="j-note" style={{ margin: 0 }}>Ces objectifs sont des repères pour un jeu varié (plusieurs marchés, régimes et saisons), pas une garantie statistique. Plus il y a de marchés et d'années différents, plus le résultat a de chances de tenir dans le temps.</p>
      </div>
    </Card>
  )
}

/** Où est l'edge : les meilleurs et les pires créneaux du backtest, avec ce que tes trades réels y font. */
function EdgeSlots({ rep, run, rows }: { rep: ReturnType<typeof backtestReport>; run: BtRun; rows: Row[] }) {
  const { best, worst, minN, tested } = rep.slots
  const real = useMemo(() => rows.filter((x) => (!run.setup || x.t.setup === run.setup) && (!run.symbol || x.t.symbol === run.symbol)).map((x) => ({ ...x, symbol: x.t.symbol, side: x.t.side })), [rows, run])
  const unit = rep.stats.useR ? "R" : "$"
  const line = (g: Slot) => {
    const m = slotStats(real, g)
    const v = g.value
    return (
      <tr key={g.dim + g.key}>
        <td><b>{g.key}</b><div className="j-sub">{g.dim}</div></td>
        <td className="r mo">{g.n}</td>
        <td className="r mo">{num(g.winRate, 0)} %</td>
        <td className={`r mo ${v >= 0 ? "j-up" : "j-down"}`}>{v >= 0 ? "+" : ""}{num(v, 2)} {unit}</td>
        <td className="r mo j-dim">{m && m.n ? `${m.n} trade${m.n > 1 ? "s" : ""} · ${m.useR && m.avgR != null ? `${m.avgR >= 0 ? "+" : ""}${num(m.avgR, 2)} R` : `${num(m.expectancy, 0)} $`}` : "aucun"}</td>
      </tr>
    )
  }
  const head = <thead><tr><th>Créneau</th><th className="r">Trades</th><th className="r">Réussite</th><th className="r">Moyenne par trade</th><th className="r">Mes trades réels</th></tr></thead>
  if (!best.length && !worst.length) return <div className="j-note">Pas assez de trades pour classer les créneaux : il en faut au moins {minN} par créneau.</div>
  return (
    <Card title="Où est l'edge" sub={`${tested} créneaux testés (heure, session, killzone, jour, actif, marché, sens, durée, croisements) · seuls ceux avec au moins ${minN} trades sont classés`}>
      <div className="j-row">
        {best.length > 0 && <div style={{ flex: "1 1 460px", minWidth: 0 }}><div className="j-lb" style={{ marginBottom: 6 }}>Les plus rentables</div><div className="j-scroll"><table className="j-t" style={{ minWidth: 460 }}>{head}<tbody>{best.map(line)}</tbody></table></div></div>}
        {worst.length > 0 && <div style={{ flex: "1 1 460px", minWidth: 0 }}><div className="j-lb" style={{ marginBottom: 6 }}>À éviter</div><div className="j-scroll"><table className="j-t" style={{ minWidth: 460 }}>{head}<tbody>{worst.map(line)}</tbody></table></div></div>}
      </div>
      <p className="j-note" style={{ margin: "10px 0 0" }}>Plus on teste de créneaux, plus certains paraissent bons par hasard. Considère un créneau comme fiable seulement s'il reste bon d'une année à l'autre, ou s'il est confirmé par tes trades réels.</p>
    </Card>
  )
}

/** Référence : backtest de la stratégie CRT du dossier backtest-smc (v3), comparé à tes trades réels sur le même marché. */
function Reference({ rows }: { rows: Row[] }) {
  const { data } = useJ()
  const [setup, setSetup] = useState(() => data.setups.find((s) => /crt/i.test(s.name))?.name ?? "")
  return (
    <Card title="Référence : backtest CRT (backtest-smc v3)" sub={`biais Daily → CRT H4 + FVG → CISD M15 · 2019 à 2026 · périodes ${BT_PERIODS.join(", ")}`} right={<select aria-label="Setup réel comparé" value={setup} onChange={(e) => setSetup(e.target.value)} style={{ width: "auto" }}><option value="">Tous mes trades</option>{data.setups.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}</select>}>
      <div className="j-scroll"><table className="j-t" style={{ minWidth: 880 }}>
        <thead><tr><th style={{ width: "11%" }}>Marché</th><th className="r" style={{ width: "9%" }}>Trades</th><th className="r" style={{ width: "10%" }}>Réussite</th><th className="r" style={{ width: "12%" }}>R moyen (opposé)</th><th className="r" style={{ width: "12%" }}>R moyen (milieu)</th><th className="r" style={{ width: "12%" }}>Mes trades : R moyen</th><th style={{ width: "34%" }}>Verdict du backtest</th></tr></thead>
        <tbody>{Object.entries(BACKTEST).map(([m, b]) => {
          const mine = summarize(rows.filter((x) => ALIASES[m]?.some((a) => x.t.symbol.toUpperCase().startsWith(a)) && (!setup || x.t.setup === setup)))
          return (
            <tr key={m}>
              <td><b>{m}</b></td><td className="r mo">{b.opposite.trades}</td><td className="r mo">{b.opposite.win} %</td>
              <td className={`r mo ${tone(b.opposite.avgR)}`}>{rr(b.opposite.avgR, 3)}</td><td className={`r mo ${tone(b.mid.avgR)}`}>{rr(b.mid.avgR, 3)}</td>
              <td className={`r mo ${tone(mine.avgR)}`}>{mine.nR ? `${rr(mine.avgR)} · ${mine.nR}` : "—"}</td>
              <td style={{ whiteSpace: "normal" }}><span style={{ color: b.label === "perdant" ? "var(--down)" : b.label === "légèrement perdant" ? "var(--warn)" : "var(--muted)", fontWeight: 600 }}>{b.label}</span> <span className="j-muted">· {b.note}</span></td>
            </tr>
          )
        })}</tbody>
      </table></div>
    </Card>
  )
}

export function BacktestsView(_: ViewProps) {
  const { data, reload } = useJ()
  const [create, setCreate] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const ids = new Set(data.accounts.filter((a) => !a.archived).map((a) => a.id))
  const rows = useMemo(() => enrich(data.trades.filter((t) => ids.has(t.accountId))), [data.trades]) // eslint-disable-line react-hooks/exhaustive-deps
  const runs = data.backtests
  const [fSetup, setFSetup] = useState("")
  const [batch, setBatch] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [bulkSetup, setBulkSetup] = useState("")
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMsg, setBulkMsg] = useState<string | null>(null)
  const togglePick = (id: string) => setPicked((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const bulkUpdate = async (targets: BtRun[], patch: (r: BtRun) => { name?: string; setup?: string | null; symbol?: string | null }) => {
    setBulkBusy(true); setBulkMsg(null)
    let n = 0
    try {
      for (const r of targets) {
        const p = patch(r)
        const meta = { id: r.id, name: p.name ?? r.name, setup: p.setup !== undefined ? p.setup : r.setup, symbol: p.symbol !== undefined ? p.symbol : r.symbol, timeframe: r.timeframe, notes: r.notes, riskAmount: r.riskAmount }
        if (meta.name === r.name && meta.setup === r.setup && meta.symbol === r.symbol) continue
        await postJson("/api/journal", { action: "backtest.update", run: meta }); n++
      }
      await reload()
      setBulkMsg(n ? `${n} backtest${n > 1 ? "s" : ""} mis à jour.` : "Rien à changer.")
    } catch (e) { setBulkMsg(`Erreur : ${(e as Error).message}`) } finally { setBulkBusy(false) }
  }
  const tidy = () => bulkUpdate(runs, (r) => {
    const syms = [...new Set(r.trades.map((t) => t.symbol.toUpperCase()))]
    return { name: cleanName(r.name), symbol: r.symbol ?? (syms.length === 1 ? syms[0] : null) }
  })
  const all = sel === ALL_ID
  const pool = useMemo(() => runs.filter((r) => !fSetup || r.setup === fSetup), [runs, fSetup])
  const allRun = useMemo<BtRun>(() => ({ id: ALL_ID, name: fSetup ? `Tous les backtests · ${fSetup}` : "Tous les backtests", setup: fSetup || null, symbol: null, timeframe: null, source: "csv", riskAmount: null, rMode: "file", notes: null, createdAt: "", trades: pool.flatMap((r) => r.trades) }), [pool, fSetup])
  const cur = all ? allRun : runs.find((r) => r.id === sel) ?? runs[0]
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-between"><p className="j-note" style={{ margin: 0 }}>Importe tes backtests (TradingView ou CSV), analyse-les comme tes trades réels, et vérifie si ton exécution suit le backtest, setup par setup. La comparaison porte sur tous tes comptes actifs.</p><div className="j-flex"><button className="j-btn" onClick={() => setCreate(true)}>+ Un fichier</button><button className="j-btn pri" onClick={() => setBatch(true)}>+ Importer plusieurs fichiers</button></div></div>
      {runs.length > 0 && (
        <div className="j-flex" style={{ flexWrap: "wrap" }}>
          <button className="j-btn" disabled={bulkBusy} onClick={tidy}>Nettoyer les noms et les actifs</button>
          <label className="j-flex j-note">{picked.size ? `${picked.size} coché${picked.size > 1 ? "s" : ""} → setup` : "Coche des backtests → setup"}
            <select aria-label="Setup à appliquer" value={bulkSetup} onChange={(e) => setBulkSetup(e.target.value)} style={{ width: "auto" }}><option value="">— choisir —</option>{data.setups.map((x) => <option key={x.id} value={x.name}>{x.name}</option>)}</select></label>
          <button className="j-btn" disabled={bulkBusy || !picked.size || !bulkSetup} onClick={() => bulkUpdate(runs.filter((r) => picked.has(r.id)), () => ({ setup: bulkSetup }))}>Appliquer</button>
          <button className="j-btn" onClick={() => setPicked(picked.size === runs.length ? new Set() : new Set(runs.map((r) => r.id)))}>{picked.size === runs.length ? "Tout décocher" : "Tout cocher"}</button>
          {bulkMsg && <span className="j-note">{bulkMsg}</span>}
        </div>
      )}
      {runs.length > 1 && (
        <div className="j-flex" style={{ flexWrap: "wrap" }}>
          <button className={`j-btn${all ? " pri" : ""}`} onClick={() => setSel(all ? runs[0].id : ALL_ID)}>{all ? "Analyse globale ✓" : "Analyse globale de tous les backtests"}</button>
          {all && <label className="j-flex j-note">setup <select aria-label="Filtrer par setup" value={fSetup} onChange={(e) => setFSetup(e.target.value)} style={{ width: "auto" }}><option value="">tous</option>{[...new Set(runs.map((r) => r.setup).filter(Boolean))].map((n) => <option key={n!} value={n!}>{n}</option>)}</select> · {pool.length} backtest{pool.length > 1 ? "s" : ""}, {allRun.trades.length} trades</label>}
        </div>
      )}
      {!runs.length ? <Empty>Aucun backtest importé. Exporte la « Liste des trades » du testeur de stratégie TradingView, ou un CSV de ton moteur Python, puis relie-le au setup correspondant.</Empty> : (
        <section className="j-card" style={{ padding: 0, overflow: "hidden" }}>
          <div className="j-scroll"><table className="j-t" style={{ minWidth: 900 }}>
            <thead><tr><th style={{ width: "4%" }} /><th style={{ width: "24%" }}>Backtest</th><th style={{ width: "14%" }}>Setup</th><th className="r" style={{ width: "8%" }}>Trades</th><th className="r" style={{ width: "9%" }}>Réussite</th><th className="r" style={{ width: "10%" }}>Espérance</th><th className="r" style={{ width: "9%" }}>Fact. profit</th><th className="r" style={{ width: "11%" }}>R total</th><th className="r" style={{ width: "11%" }}>Drawdown</th></tr></thead>
            <tbody>{runs.map((r) => {
              const s = summarize(r.trades.map((t) => ({ net: t.profit, r: t.r })))
              return (
                <tr key={r.id} data-click onClick={() => setSel(r.id)} style={!all && cur?.id === r.id ? { background: "rgba(255,255,255,.06)" } : undefined}>
                  <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Cocher ${r.name}`} checked={picked.has(r.id)} onChange={() => togglePick(r.id)} /></td>
                  <td><b>{r.name}</b><div className="j-dim" style={{ fontSize: 11.5 }}>{[r.symbol, r.timeframe].filter(Boolean).join(" · ") || "—"}</div></td>
                  <td className="j-muted">{r.setup ?? "—"}</td><td className="r mo">{s.n}</td><td className="r mo">{pct(s.winRate)}</td><td className={`r mo ${tone(s.avgR)}`}>{rr(s.avgR)}</td><td className="r mo">{pf(s.profitFactorR)}</td><td className={`r mo ${tone(s.totalR)}`}>{rr(s.totalR, 1)}</td><td className="r mo j-down">{rr(-(s.maxDDR ?? 0), 1)}</td>
                </tr>
              )
            })}</tbody>
          </table></div>
        </section>
      )}
      {all && allRun.trades.length > 0 && <Coverage trades={allRun.trades} />}
      {cur && cur.trades.length > 0 && <RunReport key={`${cur.id}${fSetup}${pool.length}`} run={cur} rows={rows} />}
      <Reference rows={rows} />
      {create && <RunForm run={null} onClose={() => setCreate(false)} />}
      {batch && <BatchForm onClose={() => setBatch(false)} />}
    </div>
  )
}
