"use client"

import { useEffect, useMemo, useState } from "react"
import type { getCorrelation, getIntraday, getTech } from "@/lib/terminal/boards"
import type { Quote } from "@/lib/terminal/market"
import { BOARD, resolveSymbol } from "@/lib/terminal/symbols"
import { positionSize } from "@/lib/terminal/indicators"
import { ErrorBox, Flash, fmt, Kpi, Loading, Pct, postJson, SourceNote, Spark, Tabs, tone, useApi } from "./ui"

export type Go = (symbol: string, fn?: string) => void
type Tech = Awaited<ReturnType<typeof getTech>>
type Intra = Awaited<ReturnType<typeof getIntraday>>

const RATING_CLS: Record<string, string> = { "Achat fort": "t-up", Achat: "t-up", Neutre: "t-muted", Vente: "t-down", "Vente forte": "t-down" }

export function TechPanel({ symbol }: { symbol: string }) {
  const { data, error } = useApi<Tech>(`/api/terminal/data/tech?s=${encodeURIComponent(symbol)}`, 120_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const s = data.summary, d = data.decimals
  if (!s) return <ErrorBox error={data.error ?? "Historique insuffisant pour l'analyse"} />
  const L = s.levels
  return (
    <div>
      <SourceNote source={data.source} />
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div>
            <span className="t-big">{fmt(s.price, d)}</span> <Pct v={s.changePct} />
            <div className="t-muted">{data.name}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className={`t-big ${RATING_CLS[s.rating]}`}>{s.rating}</div>
            <div className="t-muted">Jour : tendance {s.trend.toLowerCase()} · Hebdo : <span className={RATING_CLS[data.weekly?.rating ?? "Neutre"]}>{data.weekly?.rating ?? "—"}</span></div>
          </div>
        </div>
        <div className="t-kpis" style={{ marginTop: 8 }}>
          <Kpi label="RSI 14" value={fmt(s.rsi, 1)} cls={s.rsi != null && s.rsi > 70 ? "t-down" : s.rsi != null && s.rsi < 30 ? "t-up" : ""} />
          <Kpi label="ADX 14" value={fmt(s.adx, 1)} sub={s.adx != null ? (s.adx > 25 ? "tendance" : "range") : undefined} />
          <Kpi label="ATR 14" value={fmt(L.atr, d)} sub={`${fmt(L.atrPct)} % du cours`} />
          <Kpi label="Volume / moy. 20" value={s.volRatio != null ? `×${fmt(s.volRatio, 2)}` : "—"} />
          <Kpi label="Du plus haut 52 s." value={<Pct v={L.fromHigh52Pct} d={1} />} />
          <Kpi label="Force rel. 3 mois" value={s.rs3m != null ? `${fmt(s.rs3m, 1)} pts` : "—"} cls={tone(s.rs3m)} sub={s.rs3m != null ? "contre SPY" : undefined} />
        </div>
        <div className="t-grid2" style={{ marginTop: 10 }}>
          <div>
            <div className="t-h">Signaux ({s.signals.filter((x) => x.vote > 0).length} haussiers / {s.signals.filter((x) => x.vote < 0).length} baissiers)</div>
            <table className="t-table">
              <tbody>
                {s.signals.map((x) => (
                  <tr key={x.label}><td className="l">{x.label}</td><td>{x.value}</td><td className={x.vote > 0 ? "t-up" : x.vote < 0 ? "t-down" : "t-muted"}>{x.vote > 0 ? "▲" : x.vote < 0 ? "▼" : "■"}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="t-h">Performance</div>
            <div className="t-kpis">
              <Kpi label="5 j" value={<Pct v={s.perf.d5} d={1} />} /><Kpi label="1 mois" value={<Pct v={s.perf.m1} d={1} />} /><Kpi label="3 mois" value={<Pct v={s.perf.m3} d={1} />} />
              <Kpi label="6 mois" value={<Pct v={s.perf.m6} d={1} />} /><Kpi label="1 an" value={<Pct v={s.perf.y1} d={1} />} />
            </div>
          </div>
          <div>
            <div className="t-h">Setups détectés</div>
            {s.setups.length ? s.setups.map((x) => (
              <div key={x.name} className="t-box" style={{ marginBottom: 4 }}>
                <span className={`t-pill ${x.side === "long" ? "t-up" : "t-down"}`}>{x.side === "long" ? "achat" : "vente"}</span> <b>{x.name}</b>
                <div className="t-muted">{x.detail}</div>
              </div>
            )) : <div className="t-muted">Aucun setup de swing net aujourd&apos;hui.</div>}
            <div className="t-h">Niveaux</div>
            <table className="t-table">
              <tbody>
                <tr><td className="l">Plus haut / bas 52 semaines</td><td>{fmt(L.high52, d)} / {fmt(L.low52, d)}</td></tr>
                <tr><td className="l">Plus haut / bas 20 séances</td><td>{fmt(L.swingHigh, d)} / {fmt(L.swingLow, d)}</td></tr>
                <tr><td className="l">MM20 · MM50 · MM200</td><td>{fmt(L.sma20, d)} · {fmt(L.sma50, d)} · {fmt(L.sma200, d)}</td></tr>
                <tr><td className="l">Stop d&apos;achat suggéré (1,5 ATR / swing)</td><td className="t-down">{fmt(L.stopLong, d)}</td></tr>
                <tr><td className="l">Stop de vente suggéré</td><td className="t-down">{fmt(L.stopShort, d)}</td></tr>
                <tr><td className="l">Profil de volume 3 mois : POC</td><td className="t-amber">{fmt(data.profile.poc, d)}</td></tr>
                <tr><td className="l">Zone de valeur (VAL – VAH)</td><td>{fmt(data.profile.val, d)} – {fmt(data.profile.vah, d)}</td></tr>
              </tbody>
            </table>
            {data.pivots.daily && (
              <>
                <div className="t-h">Pivots (jour / semaine)</div>
                <table className="t-table">
                  <thead><tr><th className="l">Niveau</th><th>Jour</th><th>Semaine</th></tr></thead>
                  <tbody>
                    {(["R3", "R2", "R1", "P", "S1", "S2", "S3"] as const).map((k) => (
                      <tr key={k}><td className={`l ${k.startsWith("R") ? "t-down" : k.startsWith("S") ? "t-up" : "t-amber"}`}>{k}</td><td>{fmt(data.pivots.daily!.classic[k], d)}</td><td>{fmt(data.pivots.weekly?.classic[k], d)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function IntradayPanel({ symbol }: { symbol: string }) {
  const [tf, setTf] = useState<"5m" | "15m">("5m")
  const { data, error } = useApi<Intra>(`/api/terminal/data/intraday?s=${encodeURIComponent(symbol)}&tf=${tf}`, 30_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  if ("error" in data && data.error && !("last" in data)) return <ErrorBox error={data.error} />
  const x = data as Extract<Intra, { last: number }>
  const d = x.decimals
  const rows: [string, number | null | undefined, string?][] = [
    ["Plus haut de la veille", x.prevDay.high, "t-down"], ["Clôture de la veille", x.prevDay.close], ["Plus bas de la veille", x.prevDay.low, "t-up"],
    ["Range d'ouverture : haut", x.openingRange?.high], ["Range d'ouverture : bas", x.openingRange?.low], ["VWAP de séance", x.vwap, "t-amber"],
    ["Pivot R2", x.pivots.classic.R2, "t-down"], ["Pivot R1", x.pivots.classic.R1, "t-down"], ["Pivot P", x.pivots.classic.P, "t-amber"], ["Pivot S1", x.pivots.classic.S1, "t-up"], ["Pivot S2", x.pivots.classic.S2, "t-up"],
    ["Camarilla H4 (cassure)", x.pivots.camarilla.H4], ["Camarilla H3 (retournement)", x.pivots.camarilla.H3], ["Camarilla L3 (retournement)", x.pivots.camarilla.L3], ["Camarilla L4 (cassure)", x.pivots.camarilla.L4],
  ]
  const sorted = rows.filter((r) => r[1] != null).sort((a, b) => (b[1] as number) - (a[1] as number))
  return (
    <div>
      <SourceNote source={x.source} />
      <div className="t-bar"><Tabs value={tf} options={[["5m", "5 min"], ["15m", "15 min"]]} onChange={setTf} /><span className="t-muted">Séance du {x.date} (UTC)</span></div>
      <div className="t-pad">
        <div className="t-box" style={{ marginBottom: 8 }}><b className={x.last > x.vwap ? "t-up" : "t-down"}>{x.bias}</b></div>
        <div className="t-kpis">
          <Kpi label="Dernier" value={fmt(x.last, d)} sub={<Pct v={x.changePct} />} />
          <Kpi label="Gap d'ouverture" value={<Pct v={x.gapPct} />} />
          <Kpi label="Vs VWAP" value={<Pct v={x.vsVwapPct} />} />
          <Kpi label="ADR consommé" value={`${fmt(x.rangeUsedPct, 0)} %`} sub={`ADR 14 j : ${fmt(x.adr, d)}`} cls={(x.rangeUsedPct ?? 0) > 90 ? "t-down" : ""} />
          <Kpi label="Volume relatif" value={x.relVolume != null ? `×${fmt(x.relVolume, 2)}` : "—"} sub="vs même heure, 10 j" />
          <Kpi label="Plage du jour" value={`${fmt(x.low, d)} – ${fmt(x.high, d)}`} />
        </div>
        {(x.rangeUsedPct ?? 0) > 90 && <div className="t-muted" style={{ marginTop: 6 }}>L&apos;essentiel du mouvement moyen du jour est fait : privilégie les retournements aux cassures.</div>}
        <div className="t-h" style={{ marginTop: 10 }}>Carte des niveaux (du plus haut au plus bas)</div>
        <table className="t-table">
          <tbody>
            {sorted.map(([label, v, cls], i) => {
              const nextBelow = sorted[i + 1]?.[1] as number | undefined
              const here = x.last <= (v as number) && (nextBelow == null || x.last > nextBelow)
              return (
                <tr key={label}>
                  <td className={`l ${cls ?? ""}`}>{label}</td><td>{fmt(v, d)}</td><td className="t-muted">{fmt((((v as number) / x.last) - 1) * 100, 2)} %</td>
                  <td className="t-amber">{here ? `◀ cours ${fmt(x.last, d)}` : ""}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function SizePanel({ symbol }: { symbol: string }) {
  const info = resolveSymbol(symbol)
  const { data } = useApi<Tech>(`/api/terminal/data/tech?s=${encodeURIComponent(symbol)}`)
  const s = data?.summary
  const [balance, setBalance] = useState(5000)
  const [riskPct, setRiskPct] = useState(0.5)
  const [side, setSide] = useState<"long" | "short">("long")
  const [entry, setEntry] = useState<string>("")
  const [stop, setStop] = useState<string>("")
  const [mult, setMult] = useState(1.5)
  const fx = info?.cls === "forex"
  const metal = info?.symbol === "XAUUSD"
  useEffect(() => { if (s && !entry) setEntry(String(+s.price.toFixed(data!.decimals))) }, [s, entry, data])
  const e = parseFloat(entry), st = parseFloat(stop)
  const atrStop = s?.levels.atr != null && Number.isFinite(e) ? (side === "long" ? e - mult * s.levels.atr : e + mult * s.levels.atr) : null
  const useStop = Number.isFinite(st) ? st : atrStop
  const risk = (balance * riskPct) / 100
  // Valeur en dollars d'un mouvement de 1 sur un lot : cotation en USD → taille du lot ; USD en base → divisé par le cours.
  const usdBase = fx && info!.symbol.startsWith("USD")
  const unit = fx ? (usdBase ? 100000 / (e || 1) : 100000) : metal ? 100 : 1
  const cross = fx && !usdBase && !info!.symbol.endsWith("USD")
  const qty = useStop != null && Number.isFinite(e) ? positionSize(risk, e, useStop, unit) : 0
  const lots = fx || metal ? risk / (Math.abs(e - (useStop ?? e)) * unit || 1) : null
  const dist = useStop != null ? Math.abs(e - useStop) : null
  return (
    <div className="t-pad">
      <div className="t-form">
        <label>Capital ($)<input type="number" value={balance} onChange={(x) => setBalance(+x.target.value)} /></label>
        <label>Risque par trade (%)<input type="number" step="0.1" value={riskPct} onChange={(x) => setRiskPct(+x.target.value)} /></label>
        <label>Sens<select value={side} onChange={(x) => setSide(x.target.value as "long" | "short")}><option value="long">Achat</option><option value="short">Vente</option></select></label>
        <label>Entrée<input value={entry} onChange={(x) => setEntry(x.target.value)} /></label>
        <label>Stop (vide = ATR)<input value={stop} onChange={(x) => setStop(x.target.value)} placeholder={atrStop != null ? atrStop.toFixed(data?.decimals ?? 2) : ""} /></label>
        <label>Multiple d&apos;ATR<input type="number" step="0.25" value={mult} onChange={(x) => setMult(+x.target.value)} /></label>
      </div>
      <div className="t-kpis" style={{ marginTop: 10 }}>
        <Kpi label="Montant risqué" value={`${fmt(risk)} $`} />
        <Kpi label="Distance du stop" value={fmt(dist, data?.decimals ?? 2)} sub={s?.levels.atr ? `${fmt((dist ?? 0) / s.levels.atr, 2)} ATR` : undefined} />
        {lots != null ? <Kpi label="Taille" value={`${fmt(lots, 2)} lots`} sub={cross ? "croisée : valeur approchée" : fx ? "lot standard 100 000" : "lot de 100 onces"} cls="t-amber" /> : <Kpi label="Quantité" value={`${fmt(qty, 0)} actions`} sub={`${fmt(qty * (e || 0))} $ engagés`} cls="t-amber" />}
        <Kpi label="Objectif 2R" value={useStop != null ? fmt(side === "long" ? e + 2 * (dist ?? 0) : e - 2 * (dist ?? 0), data?.decimals ?? 2) : "—"} cls="t-up" />
        <Kpi label="Objectif 3R" value={useStop != null ? fmt(side === "long" ? e + 3 * (dist ?? 0) : e - 3 * (dist ?? 0), data?.decimals ?? 2) : "—"} cls="t-up" />
      </div>
      <p className="t-muted" style={{ marginTop: 8 }}>Pour les CFD et les indices, la valeur du point dépend du courtier : vérifie la taille de contrat avant d&apos;envoyer l&apos;ordre. Les objectifs 2R et 3R se mesurent depuis l&apos;entrée.</p>
    </div>
  )
}

export function QuoteTable({ symbols, go, withTech = false }: { symbols: string[]; go: Go; withTech?: boolean }) {
  const { data, error } = useApi<Quote[]>(symbols.length ? `/api/terminal/data/quotes?s=${encodeURIComponent(symbols.join(","))}` : null, 30_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const demo = data.some((q) => q.source === "demo")
  return (
    <>
      {demo && <SourceNote source="demo" />}
      <table className="t-table">
        <thead><tr><th>Symbole</th><th className="l">Nom</th><th>Dernier</th><th>Var.</th><th>Var. %</th><th>Plus haut</th><th>Plus bas</th><th>30 jours</th>{withTech && <th />}</tr></thead>
        <tbody>
          {data.map((q) => (
            <tr key={q.symbol} data-click onClick={() => go(q.symbol, "GP")}>
              <td className="t-amber">{q.symbol}</td>
              <td className="l t-muted" style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }}>{q.name}</td>
              <td><Flash v={q.price} d={q.decimals} /></td>
              <td className={tone(q.change)}>{q.change == null ? (q.source ? "" : <span className="t-dim">indisponible</span>) : fmt(q.change, q.decimals)}</td>
              <td><Pct v={q.changePct} /></td>
              <td className="t-muted">{fmt(q.high, q.decimals)}</td>
              <td className="t-muted">{fmt(q.low, q.decimals)}</td>
              <td><Spark data={q.spark} /></td>
              {withTech && <td><button className="t-btn" onClick={(e) => { e.stopPropagation(); go(q.symbol, "TA") }}>TA</button></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function WorldPanel({ go }: { go: Go }) {
  const all = BOARD.flatMap((g) => g.symbols)
  const { data, error } = useApi<Quote[]>(`/api/terminal/data/quotes?s=${all.join(",")}`, 30_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const by = Object.fromEntries(data.map((q) => [q.symbol, q]))
  return (
    <div>
      {data.some((q) => q.source === "demo") && <SourceNote source="demo" />}
      {BOARD.map((g) => (
        <div key={g.group}>
          <div className="t-h" style={{ padding: "6px 8px 0" }}>{g.group}</div>
          <table className="t-table">
            <tbody>
              {g.symbols.map((s) => {
                const q = by[s]
                return (
                  <tr key={s} data-click onClick={() => go(s, "GP")}>
                    <td className="t-amber" style={{ width: 80 }}>{s}</td>
                    <td className="l t-muted">{q?.name}</td>
                    <td>{fmt(q?.price, q?.decimals)}</td>
                    <td><Pct v={q?.changePct} /></td>
                    <td style={{ width: 90 }}><Spark data={q?.spark ?? []} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

type WL = { id: string; name: string; symbols: string[] }

export function WatchPanel({ go, current }: { go: Go; current: string }) {
  const { data, error, reload } = useApi<WL[]>("/api/terminal/watchlists")
  const [sel, setSel] = useState<string>("")
  const [add, setAdd] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const list = useMemo(() => data?.find((w) => w.name === sel) ?? data?.[0], [data, sel])
  if (error) return <ErrorBox error={error} />
  if (!data || !list) return <Loading />
  const save = async (name: string, symbols: string[]) => {
    try { await postJson("/api/terminal/watchlists", { name, symbols }, "PUT"); setSel(name); setMsg(null); reload() } catch (e) { setMsg((e as Error).message) }
  }
  return (
    <div>
      <div className="t-bar">
        <Tabs value={list.name} options={data.map((w) => [w.name, w.name] as [string, string])} onChange={setSel} />
        <input placeholder="Ajouter (EURUSD, XAUUSD…)" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && add.trim()) { const s = resolveSymbol(add); if (!s) { setMsg("Symbole non reconnu"); return } save(list.name, [...list.symbols, s.symbol]); setAdd("") } }} style={{ width: 170 }} />
        {current && !list.symbols.includes(current) && <button className="t-btn" onClick={() => save(list.name, [...list.symbols, current])}>+ {current}</button>}
        <button className="t-btn" onClick={() => { const n = prompt("Nom de la nouvelle liste ?"); if (n?.trim()) save(n.trim(), []) }}>Nouvelle liste</button>
        {msg && <span className="t-down">{msg}</span>}
      </div>
      {list.symbols.length ? <QuoteTable symbols={list.symbols} go={go} withTech /> : <div className="t-msg">Liste vide : ajoute des symboles ci-dessus.</div>}
      {list.symbols.length > 0 && (
        <div className="t-pad t-row">
          <span className="t-muted">Retirer :</span>
          {list.symbols.map((s) => <button key={s} className="t-btn danger" onClick={() => save(list.name, list.symbols.filter((x) => x !== s))}>{s} ✕</button>)}
        </div>
      )}
    </div>
  )
}

export function CorrPanel({ go }: { go: Go }) {
  const presets: Record<string, string[]> = {
    "Forex et or": ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "XAUUSD", "DXY", "US10Y"],
    "Multi-actifs": ["SPX", "NAS100", "GER40", "VIX", "DXY", "XAUUSD", "USOIL", "US10Y", "BTCUSD"],
    "Méga-caps": ["AAPL", "MSFT", "NVDA", "AMZN", "META", "GOOGL", "TSLA", "SPY"],
  }
  const [p, setP] = useState("Forex et or")
  const [w, setW] = useState<"60" | "120">("60")
  const { data, error } = useApi<Awaited<ReturnType<typeof getCorrelation>>>(`/api/terminal/data/corr?s=${presets[p].join(",")}&w=${w}`)
  return (
    <div>
      <div className="t-bar"><Tabs value={p} options={Object.keys(presets).map((k) => [k, k] as [string, string])} onChange={setP} /><Tabs value={w} options={[["60", "60 j"], ["120", "120 j"]]} onChange={setW} /></div>
      {error ? <ErrorBox error={error} /> : !data ? <Loading /> : (
        <div className="t-pad">
          <table className="t-table">
            <thead><tr><th />{data.symbols.map((s) => <th key={s}>{s}</th>)}</tr></thead>
            <tbody>
              {data.symbols.map((a, i) => (
                <tr key={a}>
                  <td className="t-amber" data-click onClick={() => go(a, "GP")}>{a}</td>
                  {data.matrix[i].map((v, j) => (
                    <td key={j} style={{ textAlign: "center", background: v == null ? undefined : v >= 0 ? `rgba(49,209,124,${Math.abs(v) * 0.6})` : `rgba(255,82,82,${Math.abs(v) * 0.6})`, color: i === j ? "var(--t-dim)" : undefined }}>{v == null ? "—" : v.toFixed(2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-muted" style={{ marginTop: 8 }}>Corrélation des rendements journaliers. Au-delà de 0,7 en valeur absolue, deux positions sur ces actifs revient presque à doubler le même risque.</p>
        </div>
      )}
    </div>
  )
}
