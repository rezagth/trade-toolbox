"use client"

import { Fragment, useMemo, useState } from "react"
import type { getOptions, getVolBoard } from "@/lib/terminal/options"
import type { getConsensus, getFactors, getMtf, getNowcast, getPair, getPairScan, getRelStrength } from "@/lib/terminal/pro"
import type { getChokepoints, getCountryRisk } from "@/lib/terminal/geo2"
import type { Traffic } from "@/lib/terminal/intel-calc"
import type { Go } from "./panels-market"
import { CHOKE_XY, COUNTRY_PATHS, MAP_H, MAP_W } from "@/lib/terminal/world-map"
import { Card, ErrorBox, fmt, fmtSigned, Gauge, heat, Kpi, LineChart, Loading, Spark, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const pct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${fmt(v * 100, d)} %`)
const spct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${fmtSigned(v * 100, d)} %`)
const frDay = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—")

// ─── Petits graphiques à abscisse numérique ─────────────────────────────────
function XYChart({ series, h = 160, xLabel, marker, yPct }: { series: { name: string; color: string; pts: { x: number; y: number }[]; dashed?: boolean }[]; h?: number; xLabel?: (x: number) => string; marker?: { x: number; label: string }; yPct?: boolean }) {
  const all = series.flatMap((s) => s.pts)
  if (all.length < 2) return <div className="t-dim">Pas assez de données pour le graphique.</div>
  const W = 640, pl = 44, pr = 10, pt = 8, pb = 18
  const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x))
  let y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y))
  const m = (y1 - y0) * 0.08 || Math.abs(y1) * 0.1 || 1; y0 -= m; y1 += m
  const X = (v: number) => pl + ((v - x0) / (x1 - x0 || 1)) * (W - pl - pr)
  const Y = (v: number) => pt + (1 - (v - y0) / (y1 - y0)) * (h - pt - pb)
  const yt = Array.from({ length: 4 }, (_, i) => y0 + ((i + 0.5) / 4) * (y1 - y0))
  const xt = Array.from({ length: 5 }, (_, i) => x0 + (i / 4) * (x1 - x0))
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${h}`} style={{ width: "100%", maxHeight: h + 40 }}>
        {yt.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={Y(v)} y2={Y(v)} stroke="var(--x1c1c1c,#1c1c1c)" /><text x={4} y={Y(v) + 3} fill="var(--x777,#777)" fontSize="10">{yPct ? `${(v * 100).toFixed(0)} %` : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)}</text></g>)}
        {xt.map((v) => <text key={v} x={X(v)} y={h - 4} fill="var(--x666,#666)" fontSize="10" textAnchor="middle">{xLabel ? xLabel(v) : v.toFixed(0)}</text>)}
        {y0 < 0 && y1 > 0 && <line x1={pl} x2={W - pr} y1={Y(0)} y2={Y(0)} stroke="var(--x444,#444)" />}
        {marker && marker.x >= x0 && marker.x <= x1 && <g><line x1={X(marker.x)} x2={X(marker.x)} y1={pt} y2={h - pb} stroke="var(--xff9e1b,#ff9e1b)" strokeDasharray="3 3" /><text x={X(marker.x) + 4} y={pt + 10} fill="var(--xff9e1b,#ff9e1b)" fontSize="10">{marker.label}</text></g>}
        {series.map((s) => s.pts.length > 1 && <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={1.5} strokeDasharray={s.dashed ? "4 3" : undefined} points={s.pts.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")} />)}
      </svg>
      {series.length > 1 && <div className="t-row" style={{ gap: 12 }}>{series.map((s) => <span key={s.name} className="t-muted"><i style={{ display: "inline-block", width: 10, height: 2, background: s.color, verticalAlign: "middle", marginRight: 4 }} />{s.name}</span>)}</div>}
    </div>
  )
}

function StrikeBars({ rows, spot, h = 170, marks }: { rows: { k: number; call: number; put: number }[]; spot: number; h?: number; marks: { k: number | null; label: string; color: string }[] }) {
  if (!rows.length) return <div className="t-dim">Aucune position ouverte proche du cours.</div>
  const W = 640, pl = 50, pr = 10, pt = 10, pb = 18
  const k0 = Math.min(...rows.map((r) => r.k)), k1 = Math.max(...rows.map((r) => r.k))
  const mx = Math.max(...rows.map((r) => Math.max(r.call, -r.put))) || 1
  const X = (k: number) => pl + ((k - k0) / (k1 - k0 || 1)) * (W - pl - pr)
  const mid = pt + (h - pt - pb) / 2, half = (h - pt - pb) / 2
  const bw = Math.max(1, ((W - pl - pr) / rows.length) * 0.7)
  const lab = (v: number) => (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(1)} Md$` : `${(v / 1e6).toFixed(0)} M$`)
  return (
    <svg viewBox={`0 0 ${W} ${h}`} style={{ width: "100%", maxHeight: h + 20 }}>
      <line x1={pl} x2={W - pr} y1={mid} y2={mid} stroke="var(--x444,#444)" />
      <text x={4} y={pt + 8} fill="var(--x31d17c,#31d17c)" fontSize="10">{lab(mx)}</text>
      <text x={4} y={h - pb} fill="var(--xff5252,#ff5252)" fontSize="10">−{lab(mx)}</text>
      {rows.map((r) => <g key={r.k}>
        <rect x={X(r.k) - bw / 2} y={mid - (r.call / mx) * half} width={bw} height={(r.call / mx) * half} fill="var(--x31d17c,#31d17c)" opacity={0.8} />
        <rect x={X(r.k) - bw / 2} y={mid} width={bw} height={(-r.put / mx) * half} fill="var(--xff5252,#ff5252)" opacity={0.8} />
      </g>)}
      {[{ k: spot, label: "cours", color: "var(--xff9e1b,#ff9e1b)" }, ...marks].filter((m) => m.k != null && m.k >= k0 && m.k <= k1).map((m, i) => (
        <g key={m.label}><line x1={X(m.k!)} x2={X(m.k!)} y1={pt} y2={h - pb} stroke={m.color} strokeDasharray="3 3" /><text x={X(m.k!) + 3} y={pt + 10 + i * 11} fill={m.color} fontSize="10">{m.label}</text></g>
      ))}
      {[k0, (k0 + k1) / 2, k1].map((k) => <text key={k} x={X(k)} y={h - 4} fill="var(--x666,#666)" fontSize="10" textAnchor="middle">{k.toFixed(0)}</text>)}
    </svg>
  )
}

// ─── OPT : options d'un sous-jacent ─────────────────────────────────────────
export function OptionsPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getOptions>>(`${D}options?s=${encodeURIComponent(symbol)}`, 1_200_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Chaînes d'options (plusieurs échéances)…" />
  const g = d.gex
  const regime = g.total >= 0 ? "Gamma positif : les teneurs de marché achètent les baisses et vendent les hausses, le marché tend à se calmer" : "Gamma négatif : les couvertures suivent le mouvement, les variations tendent à s'amplifier"
  return (
    <div className="t-pad">
      <p className="t-muted" style={{ marginTop: 0 }}><b className="t-amber">{d.symbol}</b> : {d.proxy.label}{d.proxy.inverse ? " ⚠ sens inverse" : ""} · sous-jacent {fmt(d.spot, 2)} · {d.count} contrats · {d.origin}, {new Date(d.asOf).toLocaleString("fr-FR")}</p>
      <div className="t-kpis">
        <Kpi label="Vol. implicite 30 j" value={pct(d.iv30)} sub={d.rank.pct != null ? `percentile ${fmt(d.rank.pct, 0)} % (${d.rankSource})` : "historique en constitution"} />
        <Kpi label="Vol. réalisée 20 j" value={pct(d.rv20)} sub={`60 j : ${pct(d.rv60)}`} />
        <Kpi label="Prime de volatilité" value={spct(d.ivRv)} cls={tone(d.ivRv)} sub="implicite − réalisée" />
        <Kpi label={`Mouvement attendu (${d.next ? frDay(d.next.exp) : "—"})`} value={d.next?.move != null ? `± ${fmt(d.next.move, 2)}` : "—"} sub={d.next?.movePct != null ? `± ${pct(d.next.movePct, 2)} (straddle)` : undefined} />
        <Kpi label="Skew 25 delta (≈ 30 j)" value={d.ref?.skew25 != null ? `${fmtSigned(d.ref.skew25 * 100, 1)} pts` : "—"} sub="put 25Δ − call 25Δ" cls={(d.ref?.skew25 ?? 0) > 0.05 ? "t-down" : ""} />
        <Kpi label="Put / call (volume)" value={fmt(d.putCallVol, 2)} sub={`intérêt ouvert : ${fmt(d.putCallOi, 2)}`} />
        <Kpi label="Gamma des teneurs de marché" value={`${fmtSigned(g.total / 1e9, 2)} Md$`} cls={tone(g.total)} sub="par mouvement de 1 %" />
        <Kpi label="Max pain" value={d.maxPain?.strike != null ? fmt(d.maxPain.strike, 0) : "—"} sub={d.maxPain ? frDay(d.maxPain.exp) : undefined} />
      </div>
      <p className={g.total >= 0 ? "t-up" : "t-down"} style={{ margin: "4px 0" }}>{regime}. Bascule du gamma : <b>{g.flip != null ? fmt(g.flip, 0) : "hors de ±10 %"}</b> · mur des calls : <b>{g.callWall ?? "—"}</b> · mur des puts : <b>{g.putWall ?? "—"}</b>.</p>
      <div className="t-grid2">
        <Card title="Structure par terme" sub="volatilité à la monnaie par échéance">
          <XYChart series={[{ name: "Vol. à la monnaie", color: "var(--xff9e1b,#ff9e1b)", pts: d.term.map((t) => ({ x: t.days, y: t.atmIv })) }, { name: "Put 25Δ", color: "var(--xff5252,#ff5252)", dashed: true, pts: d.term.filter((t) => t.put25 != null).map((t) => ({ x: t.days, y: t.put25! })) }, { name: "Call 25Δ", color: "var(--x31d17c,#31d17c)", dashed: true, pts: d.term.filter((t) => t.call25 != null).map((t) => ({ x: t.days, y: t.call25! })) }]} xLabel={(x) => `${x.toFixed(0)} j`} yPct />
          <p className="t-dim">{d.slope != null ? (d.slope > 0 ? `Pente positive (+${fmt(d.slope * 100, 1)} pts jusqu'à 3 mois) : situation normale.` : `Pente inversée (${fmt(d.slope * 100, 1)} pts) : le marché paie cher la protection immédiate, signe de stress.`) : ""}</p>
        </Card>
        <Card title={`Sourire de volatilité${d.ref ? ` (${frDay(d.ref.exp)})` : ""}`} sub="puts sous le cours, calls au-dessus">
          <XYChart series={[{ name: "Vol. implicite", color: "var(--x4ea4ff,#4ea4ff)", pts: d.smile.map((p) => ({ x: p.k, y: p.iv })) }]} marker={{ x: d.spot, label: "cours" }} yPct />
        </Card>
      </div>
      <Card title="Gamma par prix d'exercice (60 jours)" sub="vert : calls, rouge : puts, en $ par mouvement de 1 %">
        <StrikeBars rows={g.strikes} spot={d.spot} marks={[{ k: g.flip, label: "bascule", color: "var(--xd36bff,#d36bff)" }, { k: g.callWall, label: "mur calls", color: "var(--x31d17c,#31d17c)" }, { k: g.putWall, label: "mur puts", color: "var(--xff5252,#ff5252)" }]} />
      </Card>
      <table className="t-table" style={{ marginTop: 8 }}>
        <thead><tr><th className="l">Échéance</th><th>Jours</th><th>Vol. à la monnaie</th><th>Put 25Δ</th><th>Call 25Δ</th><th>Skew</th><th>Mouvement attendu</th></tr></thead>
        <tbody>{d.term.slice(0, 12).map((t) => (
          <tr key={t.exp}><td className="l">{frDay(t.exp)}</td><td>{fmt(t.days, 0)}</td><td>{pct(t.atmIv)}</td><td>{pct(t.put25)}</td><td>{pct(t.call25)}</td><td className={(t.skew25 ?? 0) > 0.05 ? "t-down" : ""}>{t.skew25 != null ? fmtSigned(t.skew25 * 100, 1) : "—"}</td><td>{t.movePct != null ? `± ${pct(t.movePct, 2)}` : "—"}</td></tr>
        ))}</tbody>
      </table>
      <p className="t-dim">{d.note} Mouvement attendu : prix du straddle à la monnaie, soit l&apos;amplitude que le marché paie jusqu&apos;à l&apos;échéance (environ 68 % de chances de rester dedans). Max pain : prix où les acheteurs d&apos;options perdraient le plus à l&apos;échéance mensuelle.</p>
    </div>
  )
}

// ─── VOLX : volatilité cross-asset ──────────────────────────────────────────
export function VolBoardPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getVolBoard>>(`${D}volboard`, 1_200_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Indices de volatilité et chaînes d'options…" />
  return (
    <div className="t-pad">
      <div className="t-grid2">
        <Card title="Structure par terme du VIX" sub={d.regime ?? undefined} tone={d.vixRatio != null && d.vixRatio > 1 ? "down" : d.vixRatio != null && d.vixRatio > 0.9 ? "amber" : "up"}>
          <XYChart series={[{ name: "VIX", color: "var(--xff9e1b,#ff9e1b)", pts: d.curve.map(([, v], i) => ({ x: i, y: v })) }]} xLabel={(x) => d.curve[Math.round(x)]?.[0] ?? ""} h={130} />
          <p className="t-dim">VIX 1 mois / VIX 3 mois : <b>{fmt(d.vixRatio, 2)}</b> (au-dessus de 1 : inversion, rare et associée aux phases de stress).</p>
        </Card>
        <Card title="Indices de volatilité">
          <table className="t-table">
            <thead><tr><th className="l">Indice</th><th>Niveau</th><th>5 j</th><th>Rang 1 an</th><th>6 mois</th></tr></thead>
            <tbody>{d.indices.map((x) => (
              <tr key={x.ticker}><td className="l">{x.label}</td><td>{fmt(x.value, 2)}</td><td className={tone(x.ch5d != null ? -x.ch5d : null)}>{fmtSigned(x.ch5d, 2)}</td><td><Gauge pct={x.pct1y ?? 0} color={(x.pct1y ?? 0) > 80 ? "var(--t-down)" : "var(--t-amber)"} /> <span className="t-dim">{fmt(x.pct1y, 0)} %</span></td><td style={{ width: 80 }}><Spark data={x.spark} /></td></tr>
            ))}</tbody>
          </table>
        </Card>
      </div>
      <div className="t-h" style={{ marginTop: 8 }}>Volatilité implicite 30 jours par classe d&apos;actifs</div>
      <table className="t-table">
        <thead><tr><th className="l">Marché</th><th>Implicite</th><th>Réalisée 20 j</th><th>Prime</th><th>Skew 25Δ</th><th>Pente</th><th>Put/call</th><th>Rang (relevé)</th></tr></thead>
        <tbody>{d.board.map((b) => (
          <tr key={b.cboe} data-click="1" onClick={() => go(b.symbol, "OPT")}>
            <td className="l"><b className="t-amber">{b.cboe}</b> {b.label}</td><td>{pct(b.iv30)}</td><td>{pct(b.rv20)}</td>
            <td className={(b.ivRv ?? 0) > 0.03 ? "t-down" : (b.ivRv ?? 0) < -0.02 ? "t-up" : ""}>{spct(b.ivRv)}</td>
            <td>{b.skew != null ? fmtSigned(b.skew * 100, 1) : "—"}</td><td className={tone(b.slope)}>{b.slope != null ? fmtSigned(b.slope * 100, 1) : "—"}</td>
            <td>{fmt(b.putCall, 2)}</td><td className="t-dim">{b.pct != null ? `${fmt(b.pct, 0)} %` : "en constitution"}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="t-dim">{d.note} Clique une ligne pour ouvrir ses options en détail. Pente : volatilité à 3 mois moins volatilité de la première échéance (négative = stress). Skew : surcoût des puts face aux calls (protection recherchée).</p>
    </div>
  )
}

// ─── FACT : facteurs cross-asset ────────────────────────────────────────────
export function FactorsPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getFactors>>(`${D}factors`, 3_600_000)
  const [cls, setCls] = useState("Forex")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Momentum, tendance, portage et valeur de 30 marchés…" />
  const g = d.byClass.find((x) => x.cls === cls) ?? d.byClass[0]
  const isFx = g.cls === "Forex"
  const cols: { k: "mom12" | "mom3" | "trend" | "vol" | "carry" | "value"; label: string; fmt: (v: number | null) => string }[] = [
    { k: "mom12", label: "Momentum 12-1 m", fmt: (v) => spct(v) }, { k: "mom3", label: "Momentum 3 m", fmt: (v) => spct(v) },
    { k: "trend", label: "Écart MM200", fmt: (v) => spct(v) }, { k: "vol", label: "Volatilité 60 j", fmt: (v) => pct(v) },
    ...(isFx ? [{ k: "carry" as const, label: "Portage (pts)", fmt: (v: number | null) => fmtSigned(v, 2) }, { k: "value" as const, label: "Valeur (PPA)", fmt: (v: number | null) => (v == null ? "—" : `${fmtSigned(v, 1)} %`) }] : []),
  ]
  return (
    <div className="t-pad">
      <Tabs value={g.cls} onChange={setCls} options={d.byClass.map((x) => [x.cls, x.cls] as [string, string])} />
      <table className="t-table" style={{ marginTop: 6 }}>
        <thead><tr><th className="l">Marché</th><th>Score composite</th>{cols.map((c) => <th key={c.k}>{c.label}</th>)}</tr></thead>
        <tbody>{g.rows.map((r) => (
          <tr key={r.symbol} data-click="1" onClick={() => go(r.symbol, "QNT")}>
            <td className="l"><b className="t-amber">{r.symbol}</b></td>
            <td style={{ background: heat(r.score, 1.5) }}><b>{fmtSigned(r.score, 2)}</b></td>
            {cols.map((c) => <td key={c.k} style={{ background: heat(r.z[c.k], 2.5) }}>{c.fmt(r[c.k] as number | null)}</td>)}
          </tr>
        ))}</tbody>
      </table>
      <p className="t-dim">{d.note} Couleur : score standardisé de la case (vert favorable, rouge défavorable). Clique un marché pour ses statistiques quant.</p>
    </div>
  )
}

// ─── PAIR : paires et cointégration ─────────────────────────────────────────
export function PairPanel({ go }: { go: Go }) {
  const [a, setA] = useState("XAUUSD"), [b, setB] = useState("XAGUSD")
  const [ia, setIa] = useState(a), [ib, setIb] = useState(b)
  const { data: d, error } = useApi<R<typeof getPair>>(`${D}pair?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, 0)
  const { data: scan } = useApi<R<typeof getPairScan>>(`${D}pairscan`, 3_600_000)
  const submit = () => { setA(ia.trim().toUpperCase()); setB(ib.trim().toUpperCase()) }
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 6 }}>
        <input className="t-input" style={{ width: 90 }} value={ia} onChange={(e) => setIa(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <span className="t-dim">contre</span>
        <input className="t-input" style={{ width: 90 }} value={ib} onChange={(e) => setIb(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <button className="t-btn" onClick={submit}>Tester</button>
      </div>
      {error && <ErrorBox error={error} />}
      {!d && !error && <Loading />}
      {d && <>
        <div className="t-kpis" style={{ marginTop: 6 }}>
          <Kpi label="Cointégration (Engle-Granger)" value={d.cointegrated ? `Oui, au seuil de ${d.level}` : d.level ? `Faible (seuil ${d.level})` : "Non"} cls={d.cointegrated ? "t-up" : "t-down"} sub={`statistique ADF ${fmt(d.adf, 2)} (5 % : −3,34)`} />
          <Kpi label="Écart actuel" value={`${fmtSigned(d.z, 2)} σ`} cls={Math.abs(d.z) >= 2 ? "t-amber" : ""} sub={`plus grand écart : ${fmt(d.zMax, 1)} σ`} />
          <Kpi label="Demi-vie" value={d.halfLife != null ? `${fmt(d.halfLife, 0)} séances` : "—"} sub="retour de l'écart à mi-chemin" />
          <Kpi label="Rapport de couverture" value={fmt(d.beta, 3)} sub={`log ${d.a} ≈ ${fmt(d.beta, 2)} × log ${d.b}`} />
          <Kpi label="Corrélation 1 an" value={fmt(d.corr1y, 2)} sub={`60 j : ${fmt(d.corr60, 2)}`} />
          <Kpi label="Séances" value={d.n} />
        </div>
        <LineChart series={[{ name: `Écart ${d.a} / ${d.b} (en écarts-types)`, color: "var(--xff9e1b,#ff9e1b)", points: d.chart }]} h={150} zero />
        <p className="t-dim">Une paire cointégrée garde un écart qui revient vers sa moyenne : à ±2 σ, l&apos;écart est historiquement tendu. Test sur 3 ans au plus ; une cointégration peut se rompre (changement de régime). Ce n&apos;est pas un signal d&apos;entrée.</p>
      </>}
      <div className="t-h" style={{ marginTop: 8 }}>Balayage de paires classiques</div>
      {!scan ? <Loading /> : (
        <table className="t-table">
          <thead><tr><th className="l">Paire</th><th>ADF</th><th className="l">Cointégration</th><th>Écart</th><th>Demi-vie</th><th>Corrélation 1 an</th></tr></thead>
          <tbody>{scan.rows.map((r) => (
            <tr key={`${r.a}${r.b}`} data-click="1" onClick={() => { setIa(r.a); setIb(r.b); setA(r.a); setB(r.b) }}>
              <td className="l"><b className="t-amber">{r.a}</b> / {r.b}</td><td>{fmt(r.adf, 2)}</td><td className={`l ${r.cointegrated ? "t-up" : "t-dim"}`}>{r.cointegrated ? `oui (${r.level})` : r.level ? `faible (${r.level})` : "non"}</td>
              <td className={Math.abs(r.z) >= 2 ? "t-amber" : ""}>{fmtSigned(r.z, 2)} σ</td><td>{r.halfLife != null ? `${fmt(r.halfLife, 0)} j` : "—"}</td><td>{fmt(r.corr1y, 2)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <p className="t-dim" style={{ marginTop: 4 }}><a onClick={() => go(a, "HRA")} style={{ cursor: "pointer" }}>Régression de {a} sur un facteur (HRA)</a></p>
    </div>
  )
}

// ─── MTF : confluence multi-unités de temps ─────────────────────────────────
export function MtfPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data: d, error } = useApi<R<typeof getMtf>>(`${D}mtf?s=${encodeURIComponent(symbol)}`, 300_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Six unités de temps…" />
  const dec = d.decimals
  return (
    <div className="t-pad">
      {d.agreement && <div className="t-row" style={{ gap: 16, alignItems: "center" }}>
        <b className={d.agreement.up === d.agreement.of ? "t-up" : d.agreement.down === d.agreement.of ? "t-down" : "t-amber"} style={{ fontSize: 15 }}>{d.summary}</b>
        <span className="t-dim">{d.agreement.up} haussière{d.agreement.up > 1 ? "s" : ""} · {d.agreement.neutral} neutre{d.agreement.neutral > 1 ? "s" : ""} · {d.agreement.down} baissière{d.agreement.down > 1 ? "s" : ""}</span>
      </div>}
      <table className="t-table" style={{ marginTop: 6 }}>
        <thead><tr><th className="l">Unité</th><th className="l">Tendance</th><th>Score</th><th>Cours / MM20</th><th>/ MM50</th><th>/ MM200</th><th>RSI 14</th><th className="l">Structure</th><th style={{ width: 110 }}>Position dans le range (50 barres)</th><th>ATR</th></tr></thead>
        <tbody>{d.rows.map((r) => {
          const s = r.state
          if (!s) return <tr key={r.tf}><td className="l">{r.label}</td><td colSpan={9} className="t-dim">historique insuffisant</td></tr>
          const rel = (m: number | null) => (m == null ? "—" : `${fmtSigned((s.last / m - 1) * 100, 2)} %`)
          return (
            <tr key={r.tf} data-click="1" onClick={() => go(d.symbol, "GP")}>
              <td className="l"><b>{r.label}</b></td>
              <td className={`l ${s.trend === "haussière" ? "t-up" : s.trend === "baissière" ? "t-down" : "t-muted"}`}>{s.trend}</td>
              <td style={{ background: heat(s.score, 1) }}>{fmtSigned(s.score, 2)}</td>
              <td className={tone(s.m20 != null ? s.last - s.m20 : null)}>{rel(s.m20)}</td><td className={tone(s.m50 != null ? s.last - s.m50 : null)}>{rel(s.m50)}</td><td className={tone(s.m200 != null ? s.last - s.m200 : null)}>{rel(s.m200)}</td>
              <td className={(s.rsi ?? 50) >= 70 ? "t-down" : (s.rsi ?? 50) <= 30 ? "t-up" : ""}>{fmt(s.rsi, 0)}</td>
              <td className="l t-dim">{s.structure}</td>
              <td title={`plus bas ${fmt(s.lo, dec)} · plus haut ${fmt(s.hi, dec)}`}><Gauge pct={s.rangePos ?? 0} /> <span className="t-dim">{fmt(s.rangePos, 0)} %</span></td>
              <td>{s.atrPct != null ? `${fmt(s.atrPct, 2)} %` : "—"}</td>
            </tr>
          )
        })}</tbody>
      </table>
      <p className="t-dim">Score de tendance de −1 à +1 : position du cours face aux moyennes 20, 50 et 200, croisement 50/200 et structure des derniers sommets et creux. Des faits, pas un signal. Clique une ligne pour le graphique.</p>
    </div>
  )
}

// ─── RS : force relative ────────────────────────────────────────────────────
export function RelStrengthPanel({ symbol }: { symbol: string }) {
  const [bench, setBench] = useState("")
  const { data: d, error } = useApi<R<typeof getRelStrength>>(`${D}rs?s=${encodeURIComponent(symbol)}${bench ? `&b=${encodeURIComponent(bench)}` : ""}`, 600_000)
  const opts = ["", "SPX", "NAS100", "DXY", "XAUUSD", "GER40", "BTCUSD", "US10Y", "USOIL"].filter((x) => x !== symbol)
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 6 }}>
        <span className="t-label">Référence</span>
        <select className="t-btn" value={bench} onChange={(e) => setBench(e.target.value)}>{opts.map((o) => <option key={o} value={o}>{o || "automatique"}</option>)}</select>
      </div>
      {error && <ErrorBox error={error} />}
      {!d && !error && <Loading />}
      {d && <>
        <div className="t-kpis" style={{ marginTop: 6 }}>
          <Kpi label="Sur 1 mois" value={spct(d.ch1m)} cls={tone(d.ch1m)} />
          <Kpi label="Sur 3 mois" value={spct(d.ch3m)} cls={tone(d.ch3m)} />
          <Kpi label="Sur 1 an" value={spct(d.ch1y)} cls={tone(d.ch1y)} />
          <Kpi label="Rang du rapport sur 1 an" value={`${fmt(d.pct1y, 0)} %`} />
          <Kpi label="Rapport / sa MM50" value={d.aboveMa == null ? "—" : d.aboveMa ? "au-dessus" : "en dessous"} cls={d.aboveMa ? "t-up" : "t-down"} />
          <Kpi label={`Bêta face à ${d.b}`} value={fmt(d.beta, 2)} />
        </div>
        <LineChart series={[{ name: `${d.a} / ${d.b} (base 100)`, color: "var(--xff9e1b,#ff9e1b)", points: d.chart }, { name: "Moyenne 50 jours", color: "var(--x4ea4ff,#4ea4ff)", points: d.ma, dashed: true }]} h={170} />
        <p className="t-dim">Un rapport qui monte : {d.a} fait mieux que {d.b}, quelle que soit la direction du marché. Rang : position du rapport dans son année (100 % = plus haut d&apos;un an).</p>
      </>}
    </div>
  )
}

// ─── NOWC : croissance en temps réel ────────────────────────────────────────
export function NowcastPanel() {
  const { data: d, error } = useApi<R<typeof getNowcast>>(`${D}nowcast`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="GDPNow, indice hebdomadaire, CFNAI…" />
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="GDPNow (trimestre en cours)" value={d.gdpnow ? `${fmt(d.gdpnow.value, 1)} %` : "—"} cls={tone(d.gdpnow?.value)} sub={d.gdpnow ? `trimestre du ${frDay(d.gdpnow.date)}` : undefined} />
        <Kpi label="Dernier PIB publié" value={d.gdp ? `${fmt(d.gdp.value, 1)} %` : "—"} sub={d.gdp ? `trimestre du ${frDay(d.gdp.date)}, annualisé` : undefined} />
        <Kpi label="Indice hebdomadaire (NY Fed)" value={d.wei ? `${fmt(d.wei.value, 2)} %` : "—"} sub={d.wei4 != null ? `moyenne 4 sem. ${fmt(d.wei4, 2)} %` : undefined} />
        <Kpi label="CFNAI (moyenne 3 mois)" value={fmt(d.cfnaiMa?.value, 2)} cls={(d.cfnaiMa?.value ?? 0) < -0.7 ? "t-down" : (d.cfnaiMa?.value ?? 0) < 0 ? "t-amber" : "t-up"} sub={(d.cfnaiMa?.value ?? 0) < -0.7 ? "zone de récession" : "0 = croissance tendancielle"} />
        <Kpi label="Stress financier" value={fmt(d.stlfsi?.value, 2)} cls={(d.stlfsi?.value ?? 0) > 1 ? "t-down" : (d.stlfsi?.value ?? 0) > 0 ? "t-amber" : "t-up"} sub="0 = normal" />
      </div>
      <div className="t-grid2">
        <Card title="Croissance du PIB : estimée et publiée" sub="% annualisé">
          <LineChart series={[{ name: "PIB publié", color: "var(--x4ea4ff,#4ea4ff)", points: d.charts.gdp }, { name: "GDPNow (dernière estimation de chaque trimestre)", color: "var(--xff9e1b,#ff9e1b)", points: d.charts.gdpnow, dashed: true }]} h={150} unitLeft=" %" zero />
        </Card>
        <Card title="Indice économique hebdomadaire" sub="croissance sur un an estimée chaque semaine">
          <LineChart series={[{ name: "WEI", color: "var(--x31d17c,#31d17c)", points: d.charts.wei }]} h={150} unitLeft=" %" zero />
        </Card>
      </div>
      <Card title="Activité nationale (CFNAI, moyenne 3 mois)" sub="seuil de récession : −0,7">
        <LineChart series={[{ name: "CFNAI MA3", color: "var(--xd36bff,#d36bff)", points: d.charts.cfnaiMa }]} h={120} zero />
      </Card>
      <p className="t-dim">{d.note}</p>
    </div>
  )
}

// ─── EST : consensus des analystes ──────────────────────────────────────────
export function ConsensusPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getConsensus>>(`${D}consensus?s=${encodeURIComponent(symbol)}`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Consensus des analystes…" />
  const t = d.target
  const votes = (t.buy ?? 0) + (t.hold ?? 0) + (t.sell ?? 0)
  const Fc = ({ rows, title }: { rows: typeof d.yearly; title: string }) => !rows.length ? null : (
    <Card title={title}>
      <table className="t-table">
        <thead><tr><th className="l">Période</th><th>BPA attendu</th><th>Fourchette</th><th>Analystes</th><th>Révisions ↑ / ↓ (4 sem.)</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.period}><td className="l">{r.period}</td><td><b>{fmt(r.eps, 2)}</b></td><td className="t-dim">{fmt(r.low, 2)} – {fmt(r.high, 2)}</td><td>{fmt(r.n, 0)}</td><td><span className="t-up">{fmt(r.up, 0)}</span> / <span className="t-down">{fmt(r.down, 0)}</span></td></tr>)}</tbody>
      </table>
    </Card>
  )
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Objectif de cours moyen" value={t.mean != null ? `${fmt(t.mean, 2)} $` : "—"} sub={t.low != null ? `de ${fmt(t.low, 0)} à ${fmt(t.high, 0)} $` : undefined} />
        <Kpi label="Recommandations" value={votes ? `${t.buy ?? 0} achat · ${t.hold ?? 0} conserver · ${t.sell ?? 0} vente` : "—"} />
        {votes > 0 && <Kpi label="Part à l'achat" value={`${fmt(((t.buy ?? 0) / votes) * 100, 0)} %`} />}
      </div>
      <div className="t-grid2">
        <Fc rows={d.quarterly} title="Bénéfice par action attendu, par trimestre" />
        <Fc rows={d.yearly} title="Bénéfice par action attendu, par année" />
      </div>
      {d.surprises.length > 0 && <Card title="Surprises des dernières publications">
        <table className="t-table">
          <thead><tr><th className="l">Trimestre</th><th className="l">Publié le</th><th>BPA réel</th><th>Consensus</th><th>Surprise</th></tr></thead>
          <tbody>{d.surprises.map((r) => <tr key={r.period}><td className="l">{r.period}</td><td className="l">{r.date}</td><td>{fmt(r.eps, 2)}</td><td>{fmt(r.consensus, 2)}</td><td className={tone(r.surprisePct)}>{r.surprisePct != null ? `${fmtSigned(r.surprisePct, 1)} %` : "—"}</td></tr>)}</tbody>
        </table>
      </Card>}
      <p className="t-dim">Source : {d.source}. Les révisions comptent les analystes qui ont relevé ou abaissé leur estimation récemment : des révisions à la hausse précèdent souvent de bonnes surprises.</p>
    </div>
  )
}

// ─── Carte du monde des tensions ────────────────────────────────────────────
function TensionMap({ countries, chokes }: { countries: { iso: string; name: string; z: number | null; value: number }[]; chokes: { id: string; name: string; level: string; n1: number }[] }) {
  const [hover, setHover] = useState<string | null>(null)
  const by = new Map(countries.map((c) => [c.iso, c]))
  const fill = (iso: string) => {
    const c = by.get(iso)
    if (!c || c.z == null) return "var(--x1a1a1a,#1a1a1a)"
    const a = Math.min(1, Math.max(0, c.z) / 3)
    return c.z <= 0 ? "var(--x22313a,#22313a)" : `rgba(255,${Math.round(150 - a * 110)},${Math.round(60 - a * 40)},${0.35 + a * 0.6})`
  }
  const lvl = (l: string) => (l === "En forte hausse" ? "var(--xff3b3b,#ff3b3b)" : l === "En hausse" ? "var(--xff9e1b,#ff9e1b)" : l === "Calme" ? "var(--x31d17c,#31d17c)" : "var(--xe0e0e0,#e0e0e0)")
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ width: "100%", background: "var(--x0a0d10,#0a0d10)", borderRadius: 4 }}>
        {COUNTRY_PATHS.map(([iso, d]) => (
          <path key={iso} d={d} fill={fill(iso)} stroke="var(--x0a0d10,#0a0d10)" strokeWidth={0.6} onMouseEnter={() => setHover(iso)} onMouseLeave={() => setHover(null)}>
            <title>{by.get(iso) ? `${by.get(iso)!.name} : ${fmtSigned(by.get(iso)!.z, 1)} σ face à la normale` : iso}</title>
          </path>
        ))}
        {chokes.map((c) => { const xy = CHOKE_XY[c.id]; if (!xy) return null; return (
          <g key={c.id}>
            <circle cx={xy[0]} cy={xy[1]} r={c.level === "En forte hausse" ? 7 : 5} fill="none" stroke={lvl(c.level)} strokeWidth={2} />
            <circle cx={xy[0]} cy={xy[1]} r={2} fill={lvl(c.level)}><title>{`${c.name} : actualité ${c.level.toLowerCase()} (${c.n1} titres en 24 h)`}</title></circle>
          </g>
        ) })}
      </svg>
      {hover && by.get(hover) && <div className="t-dim" style={{ position: "absolute", left: 8, bottom: 6, background: "var(--x000a,#000a)", padding: "2px 6px", borderRadius: 3 }}>{by.get(hover)!.name} : <b>{fmtSigned(by.get(hover)!.z, 1)} σ</b> · indice {fmt(by.get(hover)!.value, 2)}</div>}
      <div className="t-row" style={{ gap: 12, marginTop: 4, flexWrap: "wrap" }}>
        <span className="t-dim"><i style={{ display: "inline-block", width: 10, height: 10, background: "var(--x22313a,#22313a)", marginRight: 4 }} />sous la normale</span>
        <span className="t-dim"><i style={{ display: "inline-block", width: 10, height: 10, background: "rgba(255,113,49,0.6)", marginRight: 4 }} />au-dessus</span>
        <span className="t-dim"><i style={{ display: "inline-block", width: 10, height: 10, background: "rgba(255,40,20,0.95)", marginRight: 4 }} />très au-dessus (≥ 3 σ)</span>
        <span className="t-dim">◯ points de passage : <span style={{ color: "var(--x31d17c,#31d17c)" }}>calme</span> · <span style={{ color: "var(--xff9e1b,#ff9e1b)" }}>en hausse</span> · <span style={{ color: "var(--xff3b3b,#ff3b3b)" }}>forte</span></span>
        <span className="t-dim">gris : pays non couvert</span>
      </div>
    </div>
  )
}

// ─── GEOR : risque géopolitique par pays ────────────────────────────────────
export function CountryRiskPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getCountryRisk>>(`${D}geor`, 3_600_000)
  const { data: ch } = useApi<R<typeof getChokepoints>>(`${D}chok`, 900_000)
  const [region, setRegion] = useState("Tous")
  const regions = useMemo(() => ["Tous", ...new Set((d?.rows ?? []).map((r) => r.region))], [d])
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Indices de risque géopolitique de 44 pays…" />
  const rows = d.rows.filter((r) => region === "Tous" || r.region === region)
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 10, alignItems: "center" }}>
        <Tabs value={region} onChange={setRegion} options={regions.map((r) => [r, r] as [string, string])} />
        <span className="t-dim">Dernier mois : {d.month}</span>
      </div>
      <TensionMap countries={d.rows.map((r) => ({ iso: r.iso, name: r.name, z: r.stats!.z, value: r.stats!.value }))} chokes={(ch?.rows ?? []).map((c) => ({ id: c.id, name: c.name, level: c.heat.level, n1: c.heat.n1 }))} />
      {d.hot.length > 0 && <p className="t-down" style={{ margin: "6px 0" }}>Tensions nettement au-dessus de la normale : {d.rows.filter((r) => d.hot.includes(r.iso)).map((r) => `${r.flag} ${r.name}`).join(", ")}.</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
        {rows.map((r) => <div key={r.iso} title={`${r.name} : ${fmtSigned(r.stats!.z, 1)} σ`} style={{ background: heat(r.stats!.z != null ? -r.stats!.z : null, 3), padding: "3px 6px", borderRadius: 3, fontSize: 11 }}>{r.flag} {r.iso} <b>{fmtSigned(r.stats!.z, 1)}</b></div>)}
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Pays</th><th>Indice</th><th>Écart à la normale</th><th>Sur 3 mois</th><th>Rang depuis 2000</th><th>3 ans</th><th className="l">Actifs exposés</th></tr></thead>
        <tbody>{rows.map((r) => {
          const s = r.stats!
          return (
            <tr key={r.iso}>
              <td className="l">{r.flag} <b>{r.name}</b></td>
              <td>{fmt(s.value, 2)}</td>
              <td style={{ background: heat(s.z != null ? -s.z : null, 3) }}>{fmtSigned(s.z, 1)} σ</td>
              <td className={tone(s.chg3m != null ? -s.chg3m : null)}>{fmtSigned(s.chg3m, 2)}</td>
              <td><Gauge pct={s.pct ?? 0} color={(s.pct ?? 0) > 90 ? "var(--t-down)" : "var(--t-amber)"} /> <span className="t-dim">{fmt(s.pct, 0)} %</span></td>
              <td style={{ width: 80 }}><Spark data={s.spark} color="var(--t-down)" /></td>
              <td className="l">{r.assets.map((a) => <a key={a.symbol} className="t-tag" title={a.why} onClick={() => go(a.symbol, "GP")} style={{ cursor: "pointer" }}>{a.symbol}</a>)}</td>
            </tr>
          )
        })}</tbody>
      </table>
      <p className="t-dim">{d.note} L&apos;indice d&apos;un pays est la part des articles qui le citent avec des tensions (en % de l&apos;ensemble des articles). Voir aussi GPR (indice mondial quotidien), GEO (thèmes) et CHOK (points de passage).</p>
    </div>
  )
}

// ─── CHOK : points de passage stratégiques ──────────────────────────────────
export function ChokepointsPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getChokepoints>>(`${D}chok`, 900_000)
  const { data: tr } = useApi<Record<string, Traffic>>(`${D}traffic`, 3_600_000)
  const [open, setOpen] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Détroits, canaux et actualité…" />
  return (
    <div className="t-pad">
      <table className="t-table">
        <thead><tr><th className="l">Point de passage</th><th className="l">Intensité de l&apos;actualité</th><th>Titres 24 h / 7 j</th><th title="Moyenne des 7 derniers jours publiés, face aux 90 jours précédents (PortWatch, FMI)">Navires par jour</th><th className="l">Actifs exposés (variation du jour)</th></tr></thead>
        <tbody>{d.rows.map((c) => (
          <Fragment key={c.id}>
            <tr data-click="1" onClick={() => setOpen(open === c.id ? null : c.id)}>
              <td className="l"><b>{c.name}</b> <span className="t-dim">{c.region}</span></td>
              <td className={`l ${c.heat.level.includes("hausse") ? "t-down" : c.heat.level === "Calme" ? "t-up" : ""}`}>{c.heat.level}{c.heat.ratio != null ? ` (×${fmt(c.heat.ratio, 1)})` : ""}{c.heat.saturated && <span className="t-amber"> · couverture abondante</span>}</td>
              <td>{c.heat.n1} / {c.heat.n7}</td>
              <td title={tr?.[c.id] ? `Dernier jour publié : ${tr[c.id].date}` : "PortWatch n'a pas encore répondu"}>{tr?.[c.id] ? <>{fmt(tr[c.id].avg7, 0)} <span className={tr[c.id].chgPct <= -15 ? "t-down" : "t-dim"}>{fmtSigned(tr[c.id].chgPct, 0)} %</span></> : "—"}</td>
              <td className="l">{c.assets.map((a) => <a key={a.symbol} className="t-tag" title={a.why} onClick={(e) => { e.stopPropagation(); go(a.symbol, "GP") }} style={{ cursor: "pointer" }}>{a.symbol} <span className={tone(a.changePct)}>{a.changePct != null ? `${fmtSigned(a.changePct, 1)} %` : ""}</span></a>)}</td>
            </tr>
            {open === c.id && (
              <tr><td colSpan={5} className="l" style={{ whiteSpace: "normal", background: "var(--x0d0d0d,#0d0d0d)" }}>
                <div><b>Flux :</b> {c.flows}</div>
                <div><b>Risque :</b> {c.risk}</div>
                <div style={{ marginTop: 4 }}>{c.headlines.length ? c.headlines.map((h) => <div key={h.url}><span className="t-dim">{(h.date ?? "").slice(0, 16).replace("T", " ")}</span> <a href={h.url} target="_blank" rel="noreferrer">{h.title}</a></div>) : <span className="t-dim">Aucun titre récent.</span>}</div>
                <div className="t-dim" style={{ marginTop: 4 }}>{c.assets.map((a) => `${a.symbol} : ${a.why}`).join(" · ")}</div>
              </td></tr>
            )}
          </Fragment>
        ))}</tbody>
      </table>
      <p className="t-dim">{d.note} Clique une ligne pour les flux, le risque et les derniers titres. FRO : pétroliers ; ZIM : porte-conteneurs ; BDRY : fret de vrac sec.</p>
    </div>
  )
}

// ─── QA : questions → écrans ────────────────────────────────────────────────
type Q = { q: string; cmds: { cmd: string; why: string }[] }
const QUESTIONS: { domain: string; items: Q[] }[] = [
  { domain: "Pour commencer la journée", items: [
    { q: "Que s'est-il passé et que faut-il surveiller aujourd'hui ?", cmds: [{ cmd: "MKT", why: "tableau du matin" }, { cmd: "CAL", why: "annonces du jour" }, { cmd: "NEWS", why: "actualités" }] },
    { q: "Où en sont tous les marchés ?", cmds: [{ cmd: "IMAP", why: "carte des performances" }, { cmd: "WEI", why: "marchés mondiaux" }] },
    { q: "Pourquoi ce marché ne fait-il pas ce que j'attends ?", cmds: [{ cmd: "NAS100 VUE", why: "contexte, marchés liés, options, niveaux et flux réunis" }] },
    { q: "Quel est le plan de la semaine ?", cmds: [{ cmd: "WEEK", why: "top-down de tes marchés" }, { cmd: "BIAS", why: "biais de tous les actifs" }] },
  ] },
  { domain: "Macro", items: [
    { q: "Dans quel régime macro sommes-nous ?", cmds: [{ cmd: "REGM", why: "croissance et inflation par pays" }, { cmd: "NOWC", why: "croissance en temps réel" }] },
    { q: "L'économie américaine accélère-t-elle ou ralentit-elle ?", cmds: [{ cmd: "NOWC", why: "GDPNow, CFNAI" }, { cmd: "USEC", why: "inflation, emploi, croissance" }, { cmd: "ESI", why: "surprises" }] },
    { q: "Que vont faire les banques centrales ?", cmds: [{ cmd: "WIRP", why: "anticipations de taux" }, { cmd: "CB", why: "banques centrales" }] },
    { q: "Y a-t-il un risque de récession ?", cmds: [{ cmd: "REC", why: "risque de récession" }, { cmd: "NOWC", why: "CFNAI" }, { cmd: "GC", why: "courbe des taux" }] },
    { q: "Deux séries économiques sont-elles liées ?", cmds: [{ cmd: "DATA", why: "explorateur de données" }, { cmd: "ECNM", why: "économétrie, avec contrôle hors échantillon" }] },
    { q: "Où en est l'économie américaine dans son cycle ?", cmds: [{ cmd: "CYCL", why: "écart de production, productivité, dettes" }] },
    { q: "Quel chiffre connaissait-on à une date passée ?", cmds: [{ cmd: "VINT", why: "données d'époque et corrections" }] },
    { q: "Que perdrait mon portefeuille dans une crise ?", cmds: [{ cmd: "STRS", why: "crises passées et stress inversé" }, { cmd: "XACP", why: "forces communes et contagion" }, { cmd: "SCEN", why: "chocs de taux, d'inflation, de pétrole" }] },
    { q: "Combien vaut une obligation, et que perd-elle si les taux montent ?", cmds: [{ cmd: "OBLI", why: "calculette et courbe" }] },
    { q: "La liquidité soutient-elle les marchés ?", cmds: [{ cmd: "GLIQ", why: "bilans des banques centrales" }, { cmd: "CRED", why: "crédit et conditions financières" }] },
  ] },
  { domain: "Forex", items: [
    { q: "Pourquoi le dollar (ou une paire) monte-t-il ?", cmds: [{ cmd: "EURUSD FXF", why: "écart de taux, PPA, COT" }, { cmd: "EURUSD SPRD", why: "écart de taux et prix" }, { cmd: "DRV", why: "moteurs" }] },
    { q: "Quelle devise est forte ou faible ?", cmds: [{ cmd: "CSM", why: "force des devises" }, { cmd: "EURUSD JV", why: "juste valeur" }] },
    { q: "Quelle monnaie est chère sur le long terme ?", cmds: [{ cmd: "REER", why: "taux de change réel de 8 devises" }] },
  ] },
  { domain: "Géopolitique", items: [
    { q: "Où sont les tensions dans le monde ?", cmds: [{ cmd: "VIGI", why: "carte et alertes croisées" }, { cmd: "PAYS", why: "note de risque par pays" }, { cmd: "GEO", why: "thèmes de presse" }, { cmd: "GPR", why: "indice mondial" }] },
    { q: "Que disent les études des banques centrales ?", cmds: [{ cmd: "RSCH", why: "Fed, BCE, Banque d'Angleterre, BRI" }] },
    { q: "Quelle probabilité le marché donne-t-il à un événement ?", cmds: [{ cmd: "PRED", why: "marchés de prédiction" }, { cmd: "WIRP", why: "taux, par les contrats à terme" }] },
    { q: "Un détroit ou un canal menace-t-il le pétrole ou le fret ?", cmds: [{ cmd: "CHOK", why: "points de passage" }, { cmd: "CMDT", why: "matières premières" }] },
    { q: "Le pétrole manque-t-il ou y en a-t-il trop ?", cmds: [{ cmd: "FUT", why: "contrats à terme, bilan mondial, stocks" }] },
    { q: "Comment l'or et le pétrole réagissent-ils aux crises ?", cmds: [{ cmd: "GPR", why: "réaction après chaque pic" }] },
  ] },
  { domain: "Volatilité et options", items: [
    { q: "Le marché a-t-il peur ?", cmds: [{ cmd: "VOLX", why: "structure du VIX, MOVE, SKEW" }, { cmd: "SENT", why: "sentiment" }] },
    { q: "Quel mouvement le marché attend-il ? Où sont les murs d'options ?", cmds: [{ cmd: "SPX OPT", why: "options du S&P 500" }, { cmd: "NAS100 OPT", why: "options du Nasdaq" }] },
  ] },
  { domain: "Technique", items: [
    { q: "Les unités de temps sont-elles alignées ?", cmds: [{ cmd: "US500 MTF", why: "confluence 15 min → mensuel" }, { cmd: "US500 NIV", why: "carte des niveaux" }] },
    { q: "Cet actif fait-il mieux que le marché ?", cmds: [{ cmd: "NVDA RS", why: "force relative" }, { cmd: "SECT", why: "rotation sectorielle" }] },
    { q: "Quels marchés cassent ou se compressent ?", cmds: [{ cmd: "SCAN", why: "scanner toutes classes" }, { cmd: "EQS", why: "actions US" }] },
  ] },
  { domain: "Valeur et scénarios", items: [
    { q: "Que faut-il savoir sur l'or avant de trader ?", cmds: [{ cmd: "XAUUSD DOSS", why: "dossier complet" }, { cmd: "XAUUSD NIV", why: "zones clés" }] },
    { q: "Ce marché est-il cher ou bon marché face à ses moteurs ?", cmds: [{ cmd: "XAUUSD JV", why: "juste valeur" }, { cmd: "DRV", why: "moteurs" }] },
    { q: "Que se passe-t-il si les taux ou le pétrole montent d'un coup ?", cmds: [{ cmd: "SCEN", why: "chocs et vraies semaines semblables" }] },
    { q: "Comment cet actif réagit-il aux annonces et aux saisons ?", cmds: [{ cmd: "XAUUSD EVTS", why: "réaction aux annonces" }, { cmd: "XAUUSD SEAS", why: "saisonnalité" }] },
  ] },
  { domain: "Quant (application à part)", items: [
    { q: "Où en est le robot ? Une idée de règle à tester ?", cmds: [{ cmd: "BOT", why: "robot" }, { cmd: "ATELIER", why: "backtest instantané" }, { cmd: "LABO", why: "recherche" }] },
    { q: "Comment se comporte statistiquement cet actif ?", cmds: [{ cmd: "XAUUSD QNT", why: "distribution, Hurst, demi-vie" }, { cmd: "PAIR", why: "cointégration" }, { cmd: "CORR", why: "corrélations" }] },
  ] },
  { domain: "Actions", items: [
    { q: "Cette action est-elle chère ? De qualité ?", cmds: [{ cmd: "AAPL VAL", why: "valorisation" }, { cmd: "AAPL QUAL", why: "qualité" }, { cmd: "AAPL RV", why: "face au secteur" }] },
    { q: "Qu'attendent les analystes ?", cmds: [{ cmd: "AAPL EST", why: "consensus" }, { cmd: "AAPL ERN", why: "résultats" }] },
  ] },
]

export function QuestionsPanel({ run }: { run: (cmd: string) => void }) {
  const [q, setQ] = useState("")
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  const words = norm(q).split(/\s+/).filter((w) => w.length > 2)
  const groups = QUESTIONS.map((g) => ({ ...g, items: g.items.filter((it) => !words.length || words.every((w) => norm(`${g.domain} ${it.q} ${it.cmds.map((c) => c.why).join(" ")}`).includes(w))) })).filter((g) => g.items.length)
  return (
    <div className="t-pad">
      <input className="t-input" style={{ width: "100%", marginBottom: 8 }} autoFocus placeholder="Tape un mot : dollar, récession, pétrole, options, peur, analystes…" value={q} onChange={(e) => setQ(e.target.value)} />
      {groups.map((g) => (
        <div key={g.domain} style={{ marginBottom: 8 }}>
          <div className="t-h">{g.domain}</div>
          {g.items.map((it) => (
            <div key={it.q} className="t-row" style={{ gap: 8, padding: "3px 0", borderBottom: "1px solid var(--x1a1a1a,#1a1a1a)", alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 280px" }}>{it.q}</span>
              {it.cmds.map((c) => <button key={c.cmd} className="t-btn" title={c.why} onClick={() => run(c.cmd)}><b className="t-amber">{c.cmd}</b> <span className="t-dim">{c.why}</span></button>)}
            </div>
          ))}
        </div>
      ))}
      {!groups.length && <p className="t-dim">Aucune question ne correspond. Essaie un autre mot, ou tape directement un code dans la barre de commande (HELP pour la liste).</p>}
      <p className="t-dim">Survole un titre de colonne ou un indicateur souligné en pointillé dans n&apos;importe quel écran : sa définition s&apos;affiche.</p>
    </div>
  )
}
