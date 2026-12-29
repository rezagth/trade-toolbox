"use client"

import { useState } from "react"
import type { getScreener, getSectors } from "@/lib/terminal/boards"
import type { getCompany } from "@/lib/terminal/sec"
import type { Fundamentals, InsiderTx, Ratios } from "@/lib/terminal/sec-parse"
import { isEquity, resolveSymbol } from "@/lib/terminal/symbols"
import type { Go } from "./panels-market"
import { big, ErrorBox, fmt, heat, Kpi, Loading, Pct, Tabs, tone, useApi } from "./ui"

type Company = Awaited<ReturnType<typeof getCompany>> & { price: number | null; priceSource: string | null; ratios: Ratios; sector: string | null; peers: string[] }

function NeedEquity({ symbol }: { symbol: string }) {
  return <div className="t-msg">{symbol || "Ce symbole"} n&apos;est pas une action US. Saisis un ticker d&apos;action (AAPL DES, NVDA FA…).</div>
}

const pct = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${fmt(v * 100, d)} %`)

function useCompany(symbol: string) {
  return useApi<Company>(isEquity(resolveSymbol(symbol)) ? `/api/terminal/data/company?s=${encodeURIComponent(symbol)}` : null)
}

export function DesPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data, error } = useCompany(symbol)
  if (!isEquity(resolveSymbol(symbol))) return <NeedEquity symbol={symbol} />
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Lecture des comptes à la SEC…" />
  const r = data.ratios, f = data.facts, c = data.company
  const ttm = f.ttm
  return (
    <div className="t-pad">
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="t-big">{c.name}</div>
          <div className="t-muted">{c.industry} · {c.exchange} · exercice clos le {c.fiscalYearEnd?.slice(2)}/{c.fiscalYearEnd?.slice(0, 2)} · {c.category}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="t-big">{fmt(data.price)} $</div>
          <div className="t-muted">{data.priceSource === "demo" ? <span className="t-down">cours simulé</span> : "cours"} · capitalisation {big(r.marketCap)} $</div>
        </div>
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>Valorisation</div>
      <div className="t-kpis">
        <Kpi label="PER (12 mois)" value={fmt(r.pe, 1)} />
        <Kpi label="Cours / ventes" value={fmt(r.ps, 2)} />
        <Kpi label="Cours / actif net" value={fmt(r.pb, 2)} />
        <Kpi label="Rendement FCF" value={pct(r.fcfYield)} />
        <Kpi label="BPA 12 mois" value={fmt(ttm?.eps)} />
      </div>
      <div className="t-h">Croissance et rentabilité (12 mois glissants)</div>
      <div className="t-kpis">
        <Kpi label="Chiffre d'affaires" value={big(ttm?.revenue)} sub={<>sur 1 an : <span className={tone(r.revGrowth)}>{pct(r.revGrowth)}</span></>} />
        <Kpi label="Croissance du BPA" value={pct(r.epsGrowth)} cls={tone(r.epsGrowth)} />
        <Kpi label="Marge brute" value={pct(r.grossMargin)} />
        <Kpi label="Marge opérationnelle" value={pct(r.opMargin)} />
        <Kpi label="Marge nette" value={pct(r.netMargin)} />
        <Kpi label="Rentabilité des fonds propres" value={pct(r.roe)} />
      </div>
      <div className="t-h">Bilan ({f.balance.end})</div>
      <div className="t-kpis">
        <Kpi label="Trésorerie" value={big(f.balance.cash)} />
        <Kpi label="Dette long terme" value={big(f.balance.longDebt)} />
        <Kpi label="Trésorerie nette" value={big(r.netCash)} cls={tone(r.netCash)} />
        <Kpi label="Dette / fonds propres" value={fmt(r.debtToEquity, 2)} />
        <Kpi label="Actions en circulation" value={big(f.shares)} />
      </div>
      <div className="t-grid2" style={{ marginTop: 10 }}>
        <div>
          <div className="t-h">Score de qualité : {r.quality.score} / 6</div>
          {r.quality.checks.map((q) => <div key={q.label}><span className={q.ok ? "t-up" : "t-down"}>{q.ok ? "✔" : "✘"}</span> {q.label}</div>)}
        </div>
        <div>
          <div className="t-h">Calendrier</div>
          <div>Derniers résultats publiés : <b>{data.lastEarnings ?? "—"}</b></div>
          <div>Prochains résultats (estimation) : <b className="t-amber">{data.nextEarningsEstimate ?? "—"}</b></div>
          <div className="t-muted">Estimation à environ un trimestre du dernier 8-K « résultats » : vérifie la date officielle avant un swing.</div>
          {data.peers.length > 0 && (
            <>
              <div className="t-h">Secteur {data.sector}</div>
              <div className="t-row">{data.peers.map((p) => <button key={p} className="t-btn" onClick={() => go(p, "DES")}>{p}</button>)}</div>
            </>
          )}
        </div>
      </div>
      <p className="t-dim" style={{ marginTop: 10 }}>Source : comptes déposés à la SEC (XBRL). Le 4e trimestre est déduit du rapport annuel.</p>
    </div>
  )
}

type P = Fundamentals["annual"][number]
type Serie = { nom: string; c: string; v: (p: P) => number | null }
const ratio = (a: number | null, b: number | null) => (a != null && b ? (a / b) * 100 : null)
const FA_CHARTS: { titre: string; f: "big" | "eps" | "pct"; s: Serie[] }[] = [
  { titre: "Chiffre d'affaires et résultat opérationnel", f: "big", s: [{ nom: "Chiffre d'affaires", c: "#4f86f7", v: (p) => p.revenue }, { nom: "Résultat opérationnel", c: "#f0883e", v: (p) => p.operatingIncome }] },
  { titre: "Résultat net", f: "big", s: [{ nom: "Résultat net", c: "#d6a531", v: (p) => p.netIncome }] },
  { titre: "Trésorerie libre", f: "big", s: [{ nom: "Trésorerie libre", c: "#3fa873", v: (p) => p.fcf }] },
  { titre: "Marges", f: "pct", s: [{ nom: "Brute", c: "#4f86f7", v: (p) => ratio(p.grossProfit, p.revenue) }, { nom: "Opérationnelle", c: "#f0883e", v: (p) => ratio(p.operatingIncome, p.revenue) }, { nom: "Nette", c: "#d6a531", v: (p) => ratio(p.netIncome, p.revenue) }] },
  { titre: "Bénéfice par action", f: "eps", s: [{ nom: "BPA dilué", c: "#9a6cf0", v: (p) => p.eps }] },
  { titre: "Trésorerie produite et investie", f: "big", s: [{ nom: "Flux opérationnel", c: "#3fa873", v: (p) => p.ocf }, { nom: "Investissements", c: "#e0565b", v: (p) => p.capex }] },
]
/** Barres groupées, zéro toujours visible ; une valeur absente laisse un vide au lieu d'un zéro trompeur. */
function Barres({ titre, f, s, rows }: (typeof FA_CHARTS)[number] & { rows: P[] }) {
  const W = 420, H = 190, R = 52, B = 22, T = 8, all = rows.flatMap((p) => s.map((x) => x.v(p))).filter((v): v is number => v != null)
  const aff = (v: number) => (f === "big" ? big(v) : f === "pct" ? `${fmt(v, 0)} %` : fmt(v, 2))
  if (all.length < 2) return <div className="t-card"><div className="t-card-h"><span>{titre}</span></div><div className="t-card-b t-dim">Non publié à ce rythme : regarde l&apos;autre vue.</div></div>
  const hi = Math.max(0, ...all), lo = Math.min(0, ...all), y = (v: number) => T + ((hi - v) / (hi - lo || 1)) * (H - T - B), g = (W - R) / rows.length, w = (g * 0.74) / s.length
  const lab = (p: P) => (p.label.startsWith("FY") ? p.label.slice(2) : `${p.end.slice(5, 7)}/${p.end.slice(2, 4)}`), un = Math.ceil(rows.length / 7)
  return <div className="t-card"><div className="t-card-h"><span>{titre}</span></div><div className="t-card-b">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={titre} style={{ width: "100%", display: "block" }}>
      {[0, 1, 2, 3].map((i) => { const v = lo + ((hi - lo) * i) / 3; return <g key={i}><line x1={0} x2={W - R} y1={y(v)} y2={y(v)} stroke="#262a30" /><text x={W - R + 5} y={y(v) + 3} fontSize="10" fill="#8b929c">{aff(v)}</text></g> })}
      <line x1={0} x2={W - R} y1={y(0)} y2={y(0)} stroke="#5a6068" />
      {rows.map((p, i) => <g key={p.end}>{s.map((x, k) => { const v = x.v(p); return v == null ? null : <rect key={x.nom} x={i * g + g * 0.13 + k * w} width={Math.max(1, w - 1.5)} y={Math.min(y(0), y(v))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={x.c} rx={1.5}><title>{`${x.nom}, ${lab(p)} : ${aff(v)}`}</title></rect> })}{(rows.length - 1 - i) % un === 0 && <text x={i * g + g / 2} y={H - 7} fontSize="10" fill="#8b929c" textAnchor="middle">{lab(p)}</text>}</g>)}
    </svg>
    {s.length > 1 && <div className="t-row t-dim">{s.map((x) => <span key={x.nom}><i style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: x.c, marginRight: 5 }} />{x.nom}</span>)}</div>}
  </div></div>
}
function FaCharts({ rows, annual }: { rows: P[]; annual: boolean }) {
  return <div className="t-pad"><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 10 }}>{FA_CHARTS.map((c) => <Barres key={c.titre} {...c} rows={rows} />)}</div><p className="t-dim">Comptes déposés à la SEC, {annual ? "par exercice" : "par trimestre"}. Survole une barre pour sa valeur.</p></div>
}

export function FaPanel({ symbol }: { symbol: string }) {
  const { data, error } = useCompany(symbol)
  const [view, setView] = useState<"annual" | "quarterly">("annual"), [mode, setMode] = useState<"graph" | "table">("graph")
  if (!isEquity(resolveSymbol(symbol))) return <NeedEquity symbol={symbol} />
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Lecture des comptes à la SEC…" />
  const full = (view === "annual" ? data.facts.annual : data.facts.quarterly) as Fundamentals["annual"], rows = full.slice(-8)
  const lines: [string, (p: Fundamentals["annual"][number]) => number | null, "big" | "eps" | "pct"][] = [
    ["Chiffre d'affaires", (p) => p.revenue, "big"],
    ["Marge brute", (p) => p.grossProfit, "big"],
    ["Résultat opérationnel", (p) => p.operatingIncome, "big"],
    ["Résultat net", (p) => p.netIncome, "big"],
    ["BPA dilué", (p) => p.eps, "eps"],
    ["Marge opérationnelle", (p) => (p.operatingIncome != null && p.revenue ? p.operatingIncome / p.revenue : null), "pct"],
    ["Marge nette", (p) => (p.netIncome != null && p.revenue ? p.netIncome / p.revenue : null), "pct"],
    ["Flux de trésorerie opérationnel", (p) => p.ocf, "big"],
    ["Investissements", (p) => (p.capex != null ? -p.capex : null), "big"],
    ["Flux de trésorerie libre", (p) => p.fcf, "big"],
  ]
  const growth = (i: number, get: (p: Fundamentals["annual"][number]) => number | null) => {
    const back = view === "annual" ? 1 : 4
    const a = rows[i - back] ? get(rows[i - back]) : null, b = get(rows[i])
    return a && b != null && a > 0 ? (b / a - 1) * 100 : null
  }
  return (
    <div>
      <div className="t-bar"><Tabs value={view} options={[["annual", "Annuel"], ["quarterly", "Trimestriel"]]} onChange={setView} /><Tabs value={mode} options={[["graph", "Graphiques"], ["table", "Tableau"]]} onChange={setMode} /><span className="t-muted">{data.company.name} · en dollars</span></div>
      {mode === "graph" ? <FaCharts rows={full} annual={view === "annual"} /> : <><table className="t-table">
        <thead><tr><th className="l">Poste</th>{rows.map((p) => <th key={p.end}>{view === "annual" ? p.label : p.end.slice(0, 7)}</th>)}</tr></thead>
        <tbody>
          {lines.map(([label, get, kind]) => (
            <tr key={label}>
              <td className="l">{label}</td>
              {rows.map((p, i) => {
                const v = get(p)
                const g = kind === "big" && (label === "Chiffre d'affaires" || label === "Résultat net") ? growth(i, get) : null
                return <td key={p.end} className={kind !== "pct" && v != null && v < 0 ? "t-down" : ""}>{kind === "big" ? big(v) : kind === "eps" ? fmt(v) : pct(v)}{g != null && <div className={tone(g)} style={{ fontSize: 10 }}>{g > 0 ? "+" : ""}{fmt(g, 0)} %</div>}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim t-pad">Croissance sous le chiffre d&apos;affaires et le résultat net : sur un an (même trimestre de l&apos;année précédente en vue trimestrielle).</p></>}
    </div>
  )
}

type Peer = { symbol: string; name?: string; price?: number | null; ratios?: Ratios; error?: string }

export function RvPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data: c, error } = useCompany(symbol)
  const list = c ? [c.company.tickers[0] ?? symbol, ...c.peers].slice(0, 8) : []
  const { data, error: e2 } = useApi<Peer[]>(list.length ? `/api/terminal/data/peers?s=${list.join(",")}` : null)
  if (!isEquity(resolveSymbol(symbol))) return <NeedEquity symbol={symbol} />
  if (error || e2) return <ErrorBox error={(error || e2)!} />
  if (!c) return <Loading />
  if (!c.peers.length) return <div className="t-msg">Pas de groupe de comparaison pour {symbol} dans l&apos;univers du terminal.</div>
  if (!data) return <Loading text="Comptes des sociétés comparables…" />
  const cols: [string, (r: Ratios) => number | null, (v: number | null) => string][] = [
    ["Capi.", (r) => r.marketCap, big], ["PER", (r) => r.pe, (v) => fmt(v, 1)], ["C/CA", (r) => r.ps, (v) => fmt(v, 1)], ["Rdt FCF", (r) => r.fcfYield, (v) => pct(v)],
    ["Croiss. CA", (r) => r.revGrowth, (v) => pct(v)], ["Marge op.", (r) => r.opMargin, (v) => pct(v)], ["ROE", (r) => r.roe, (v) => pct(v)], ["Qualité", (r) => r.quality.score, (v) => (v == null ? "—" : `${v}/6`)],
  ]
  const ok = data.filter((p) => p.ratios)
  const median = (get: (r: Ratios) => number | null) => {
    const v = ok.map((p) => get(p.ratios!)).filter((x): x is number => x != null).sort((a, b) => a - b)
    return v.length ? v[Math.floor(v.length / 2)] : null
  }
  return (
    <div>
      <table className="t-table">
        <thead><tr><th>Ticker</th><th className="l">Société</th>{cols.map(([l]) => <th key={l}>{l}</th>)}</tr></thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.symbol} data-click onClick={() => go(p.symbol, "DES")} style={p.symbol === resolveSymbol(symbol)?.symbol ? { background: "var(--x1d1405,#1d1405)" } : undefined}>
              <td className="t-amber">{p.symbol}</td>
              <td className="l t-muted" style={{ maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name ?? p.error}</td>
              {cols.map(([l, get, f]) => <td key={l}>{p.ratios ? f(get(p.ratios)) : "—"}</td>)}
            </tr>
          ))}
          <tr><td className="t-muted">Médiane</td><td />{cols.map(([l, get, f]) => <td key={l} className="t-muted">{f(median(get))}</td>)}</tr>
        </tbody>
      </table>
    </div>
  )
}

export function InsPanel({ symbol }: { symbol: string }) {
  const { data, error } = useApi<InsiderTx[]>(isEquity(resolveSymbol(symbol)) ? `/api/terminal/data/insiders?s=${encodeURIComponent(symbol)}` : null)
  if (!isEquity(resolveSymbol(symbol))) return <NeedEquity symbol={symbol} />
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Lecture des formulaires 4…" />
  const buys = data.filter((t) => t.code === "P"), sells = data.filter((t) => t.code === "S")
  const sum = (l: InsiderTx[]) => l.reduce((a, t) => a + (t.value ?? 0), 0)
  return (
    <div>
      <div className="t-pad">
        <div className="t-kpis">
          <Kpi label="Achats sur le marché" value={buys.length} sub={`${big(sum(buys))} $`} cls={buys.length ? "t-up" : ""} />
          <Kpi label="Ventes sur le marché" value={sells.length} sub={`${big(sum(sells))} $`} cls={sells.length ? "t-down" : ""} />
        </div>
        <p className="t-muted" style={{ marginTop: 6 }}>Les achats de dirigeants avec leur propre argent sont le signal le plus parlant ; les ventes sont souvent programmées (plans 10b5-1) ou fiscales.</p>
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Date</th><th className="l">Initié</th><th className="l">Fonction</th><th className="l">Opération</th><th>Actions</th><th>Prix</th><th>Montant</th><th>Détenues après</th></tr></thead>
        <tbody>
          {data.map((t, i) => (
            <tr key={i}>
              <td className="l">{t.date}</td><td className="l">{t.owner}</td><td className="l t-muted" style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }}>{t.role}</td>
              <td className={`l ${t.code === "P" ? "t-up" : t.code === "S" ? "t-down" : "t-muted"}`}>{t.action}</td>
              <td className={tone(t.shares)}>{fmt(t.shares, 0)}</td><td>{fmt(t.price)}</td><td>{big(t.value)}</td><td className="t-muted">{big(t.after)}</td>
            </tr>
          ))}
          {!data.length && <tr><td className="l t-muted" colSpan={8}>Aucune transaction dans les derniers formulaires 4.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

export function CnPanel({ symbol }: { symbol: string }) {
  const { data, error } = useCompany(symbol)
  const [only, setOnly] = useState<"key" | "all">("key")
  if (!isEquity(resolveSymbol(symbol))) return <NeedEquity symbol={symbol} />
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const list = data.filings.filter((f) => only === "all" || ["10-K", "10-Q", "8-K", "S-1", "SC 13D", "DEF 14A", "6-K", "20-F"].includes(f.form))
  return (
    <div>
      <div className="t-bar">
        <Tabs value={only} options={[["key", "Événements clés"], ["all", "Tous les dépôts"]]} onChange={setOnly} />
        <span className="t-muted">Prochains résultats (estimation) : <b className="t-amber">{data.nextEarningsEstimate ?? "—"}</b></span>
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Date</th><th className="l">Type</th><th className="l">Nature</th><th className="l">Détail</th></tr></thead>
        <tbody>
          {list.slice(0, 60).map((f) => (
            <tr key={f.accession + f.doc}>
              <td className="l">{f.date}</td><td className="l t-amber">{f.form}</td><td className="l">{f.label}</td>
              <td className="l"><a href={f.url} target="_blank" rel="noopener noreferrer">{f.detail || "ouvrir"}</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type Screen = Awaited<ReturnType<typeof getScreener>>

export function ScreenerPanel({ go }: { go: Go }) {
  const [preset, setPreset] = useState("momentum")
  const { data, error, loading } = useApi<Screen>(`/api/terminal/data/screener?preset=${preset}`)
  const [sort, setSort] = useState<string>("rs3m")
  const rows = [...(data?.rows ?? [])].sort((a, b) => ((b as unknown as Record<string, number>)[sort] ?? -999) - ((a as unknown as Record<string, number>)[sort] ?? -999))
  const th = (k: string, l: string) => <th onClick={() => setSort(k)} style={{ cursor: "pointer", color: sort === k ? "var(--t-amber)" : undefined }}>{l}</th>
  return (
    <div>
      <div className="t-bar">
        <select value={preset} onChange={(e) => setPreset(e.target.value)}>
          {Object.entries(data?.presets ?? { momentum: "Momentum" }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {data && <span className="t-muted">{data.rows.length} résultats sur {data.total} valeurs</span>}
        {loading && <span className="t-dim">calcul en cours…</span>}
      </div>
      {data?.rows.some((r) => r.source === "demo") && <div className="t-demo">DONNÉES SIMULÉES (mode démonstration) : ne pas utiliser pour trader.</div>}
      {error ? <ErrorBox error={error} /> : !data ? <Loading text="Analyse de l'univers (60 valeurs)…" /> : (
        <table className="t-table">
          <thead>
            <tr><th>Ticker</th><th className="l">Secteur</th>{th("price", "Cours")}{th("changePct", "Jour")}{th("m1", "1 mois")}{th("m3", "3 mois")}{th("rs3m", "FR 3m")}{th("rsi", "RSI")}{th("adx", "ADX")}{th("atrPct", "ATR %")}{th("volRatio", "Vol.")}{th("fromHigh", "Du + haut")}{th("score", "Note")}<th className="l">Setups</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol} data-click onClick={() => go(r.symbol, "GP")}>
                <td className="t-amber">{r.symbol}</td><td className="l t-muted">{r.sector}</td><td>{fmt(r.price)}</td><td><Pct v={r.changePct} /></td>
                <td><Pct v={r.m1} d={1} /></td><td><Pct v={r.m3} d={1} /></td><td className={tone(r.rs3m)}>{fmt(r.rs3m, 1)}</td>
                <td>{fmt(r.rsi, 0)}</td><td>{fmt(r.adx, 0)}</td><td>{fmt(r.atrPct, 1)}</td><td className={(r.volRatio ?? 0) > 1.5 ? "t-amber" : ""}>{fmt(r.volRatio, 1)}</td>
                <td><Pct v={r.fromHigh} d={1} /></td><td className={r.score > 0 ? "t-up" : r.score < 0 ? "t-down" : ""}>{r.rating}</td>
                <td className="l">{r.setups.map((s) => <span key={s} className="t-tag">{s}</span>)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={14} className="l t-muted">Aucune valeur ne remplit ces critères aujourd&apos;hui.</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  )
}

export function SectorPanel({ go }: { go: Go }) {
  const { data, error } = useApi<Awaited<ReturnType<typeof getSectors>>>("/api/terminal/data/sectors", 300_000)
  const [h, setH] = useState<"d1" | "w1" | "m1" | "m3" | "m6">("m1")
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const sorted = [...data.sectors].sort((a, b) => (b[h] ?? -99) - (a[h] ?? -99))
  const quads = ["En tête", "S'essouffle", "Se redresse", "À la traîne"] as const
  return (
    <div>
      {data.sectors.some((s) => s.source === "demo") && <div className="t-demo">DONNÉES SIMULÉES (mode démonstration) : ne pas utiliser pour trader.</div>}
      <div className="t-bar"><Tabs value={h} options={[["d1", "1 j"], ["w1", "1 sem."], ["m1", "1 mois"], ["m3", "3 mois"], ["m6", "6 mois"]]} onChange={setH} /><span className="t-muted">S&amp;P 500 (SPY) : <Pct v={data.bench[h]} /></span></div>
      <div className="t-pad">
        <div className="t-heat" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>
          {sorted.map((s) => (
            <div key={s.symbol} style={{ background: heat(s[h], h === "d1" ? 2 : h === "w1" ? 4 : 10) }} onClick={() => go(s.symbol, "GP")}>
              <b>{s.name}</b>
              <div className="t-row" style={{ justifyContent: "space-between" }}><span className="t-muted">{s.symbol}</span><b>{fmt(s[h], 1)} %</b></div>
            </div>
          ))}
        </div>
        <div className="t-h" style={{ marginTop: 10 }}>Rotation face au S&amp;P 500 (force relative 3 mois et sa dynamique sur 1 mois)</div>
        <div className="t-grid2">
          {quads.map((q) => (
            <div key={q} className="t-box">
              <b className={q === "En tête" ? "t-up" : q === "À la traîne" ? "t-down" : "t-amber"}>{q}</b>
              <div>{data.sectors.filter((s) => s.quadrant === q).map((s) => <span key={s.symbol} className="t-tag" style={{ cursor: "pointer" }} onClick={() => go(s.symbol, "GP")}>{s.name} ({fmt(s.rs3, 1)})</span>)}</div>
            </div>
          ))}
        </div>
        <p className="t-muted" style={{ marginTop: 8 }}>En swing, cherche les meilleures actions des secteurs « En tête » et « Se redresse ».</p>
      </div>
    </div>
  )
}
