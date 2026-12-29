"use client"

import type { getFedPath, getGlobalLiquidity, getMacroRegimes, getSurpriseIndex } from "@/lib/terminal/macro-adv"
import type { Go } from "./panels-market"
import { ErrorBox, fmt, fmtSigned, Gauge, Kpi, LineChart, Loading, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const FLAGS: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧", JPY: "🇯🇵", CHF: "🇨🇭", CAD: "🇨🇦", AUD: "🇦🇺", NZD: "🇳🇿", CNY: "🇨🇳" }
const frDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })

// ─── Chemin de la Fed (intégré à WIRP) ──────────────────────────────────────
/** Taux attendu (ligne, axe de gauche) et nombre cumulé de mouvements de 25 pb (barres, axe de droite) après chaque réunion. */
function FedPathChart({ start, steps }: { start: number; steps: { date: string; after: number }[] }) {
  const W = 640, H = 210, L = 46, Rr = 40, T = 14, B = 24
  const pts = [{ l: "Actuel", r: start }, ...steps.map((s) => ({ l: `${s.date.slice(8, 10)}/${s.date.slice(5, 7)}`, r: s.after }))].map((p) => ({ ...p, m: (p.r - start) / 0.25 }))
  // Les deux axes disent la même chose (un mouvement = 25 pb) : ils partagent donc la même échelle
  const lo = Math.min(-1, Math.floor(Math.min(...pts.map((p) => p.m)))), hi = Math.max(1, Math.ceil(Math.max(...pts.map((p) => p.m)))), y = (m: number) => T + ((hi - m) / (hi - lo)) * (H - T - B)
  const bw = (W - L - Rr) / pts.length, x = (i: number) => L + bw * (i + 0.5), step = Math.max(1, Math.ceil((hi - lo) / 6)), ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  return (
    <div style={{ marginTop: 10 }}>
      <div className="t-h">Taux attendu et nombre de mouvements anticipés</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Taux attendu de la Fed après chaque réunion" style={{ width: "100%", maxHeight: 280 }}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - Rr} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#5a6068" : "#24282e"} strokeDasharray={t === 0 ? undefined : "2 3"} /><text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#8b929c">{fmt(start + t * 0.25, 2)}</text><text x={W - Rr + 6} y={y(t) + 3} fontSize="10" fill="#8b929c">{t > 0 ? `+${t}` : t}</text></g>)}
        {pts.map((p, i) => <g key={i}>{i > 0 && <rect x={x(i) - bw * 0.32} width={bw * 0.64} y={Math.min(y(0), y(p.m))} height={Math.max(1, Math.abs(y(p.m) - y(0)))} fill="var(--t-amber)" opacity={0.8}><title>{`${p.l} : ${fmtSigned(p.m, 1)} mouvement(s) de 25 pb`}</title></rect>}<text x={x(i)} y={H - 7} textAnchor="middle" fontSize="10" fill="#8b929c">{p.l}</text></g>)}
        <polyline fill="none" stroke="var(--t-blue)" strokeWidth={2} points={pts.map((p, i) => `${x(i)},${y(p.m)}`).join(" ")} />
        {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.m)} r={3} fill="var(--t-blue)" stroke="#0a0a0a"><title>{`${p.l} : ${fmt(p.r, 2)} %`}</title></circle>)}
      </svg>
      <div className="t-row t-dim"><span><i style={{ display: "inline-block", width: 10, height: 3, background: "var(--t-blue)", marginRight: 5, verticalAlign: "middle" }} />taux attendu, en % (gauche)</span><span><i style={{ display: "inline-block", width: 10, height: 9, background: "var(--t-amber)", marginRight: 5 }} />mouvements de 25 pb cumulés (droite)</span></div>
    </div>
  )
}

export function FedPathTable() {
  const { data: d, error } = useApi<R<typeof getFedPath>>(`${D}fedpath`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Contrats à terme fed funds…" />
  if (!d.steps.length) return <div className="t-msg">Contrats à terme fed funds indisponibles pour le moment.</div>
  return (
    <div className="t-pad">
      <div className="t-h">🇺🇸 Fed : probabilités par réunion (contrats à terme fed funds)</div>
      <table className="t-table">
        <thead><tr><th className="l">Réunion</th><th>Taux implicite</th><th>Variation</th><th className="l">Scénario le plus probable</th><th style={{ width: 120 }}>Probabilité d&apos;un mouvement</th><th>Cumul depuis aujourd&apos;hui</th></tr></thead>
        <tbody>
          {d.steps.map((s) => (
            <tr key={s.date}>
              <td className="l">{frDate(s.date)}</td>
              <td>{fmt(s.after, 3)} %</td>
              <td className={tone(s.changeBp)}>{fmtSigned(s.changeBp, 0)} pb</td>
              <td className={`l ${s.dir === "hausse" ? "t-up" : s.dir === "baisse" ? "t-down" : "t-muted"}`}>{s.dir === "statu quo" ? "Statu quo" : `${s.dir === "hausse" ? "Hausse" : "Baisse"} de 25 pb${Math.abs(s.moves) > 1 ? ` (voire ${Math.ceil(Math.abs(s.moves))} mouvements)` : ""}`}</td>
              <td><Gauge pct={s.probMove * 100} color={s.dir === "baisse" ? "var(--t-down)" : "var(--t-up)"} /> <span className="t-dim">{fmt(s.probMove * 100, 0)} %</span></td>
              <td className={tone(s.cumBp)}>{fmtSigned(s.cumBp, 0)} pb</td>
            </tr>
          ))}
        </tbody>
      </table>
      {d.start != null && <FedPathChart start={d.start} steps={d.steps} />}
      <p className="t-dim">Taux effectif actuel {fmt(d.start, 2)} % ({d.startDate}). {d.note}</p>
    </div>
  )
}

// ─── ESI : surprises économiques par devise ─────────────────────────────────
export function SurpriseIndexPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getSurpriseIndex>>(`${D}esi`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Archive du calendrier…" />
  const sorted = [...d.rows].sort((a, b) => (b.index ?? b.trend ?? -9) - (a.index ?? a.trend ?? -9))
  return (
    <div className="t-pad">
      {d.total < 30 && <div className="t-box" style={{ borderColor: "var(--t-amber)", marginBottom: 8 }}>Indice « réel contre prévision » en construction : {d.total} annonce{d.total > 1 ? "s" : ""} soldée{d.total > 1 ? "s" : ""}{d.pending != null ? `, ${d.pending} prévision${d.pending > 1 ? "s" : ""} en attente de leur chiffre` : ""}. La source gratuite (ForexFactory) donne le réel avec l&apos;annonce suivante : il s&apos;accumule chaque semaine. En attendant, la colonne « Écart à la tendance » mesure les derniers chiffres officiels face à leur tendance récente.</div>}
      <table className="t-table">
        <thead><tr><th className="l">Devise</th><th style={{ width: 140 }}>Indice de surprises</th><th>Valeur</th><th>Annonces (120 j)</th><th title="Derniers chiffres officiels (inflation, chômage ; toutes les statistiques suivies pour les États-Unis) face à leur tendance, en écarts-types">Écart à la tendance</th><th className="l">Dernières surprises</th></tr></thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.ccy} data-click="1" onClick={() => go(r.ccy === "USD" ? "USDEUR" : `${r.ccy}USD`, "CCY")}>
              <td className="l">{FLAGS[r.ccy]} <b className="t-amber">{r.ccy}</b></td>
              <td>{r.index != null ? <Gauge pct={50 + (r.index / 2) * 50} color={r.index >= 0 ? "var(--t-up)" : "var(--t-down)"} /> : "—"}</td>
              <td className={tone(r.index)}>{r.index != null ? fmtSigned(r.index, 2) : "—"}</td>
              <td>{r.n}</td>
              <td className={tone(r.trend)}>{r.trend != null ? fmtSigned(r.trend, 2) : "—"}</td>
              <td className="l" style={{ whiteSpace: "normal" }}>{r.recent.slice(0, 4).map((x, i) => <span key={i} className={x.z > 0.3 ? "t-up" : x.z < -0.3 ? "t-down" : "t-muted"}>{i ? " · " : ""}{x.event} {fmtSigned(x.z, 1)}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">Positif : les chiffres battent les prévisions (bon pour la devise). Chaque surprise est mesurée en écarts-types de l&apos;annonce, signée (un chômage plus haut que prévu compte négativement), avec une demi-vie de 30 jours ; les annonces fortes comptent double. {d.note}</p>
    </div>
  )
}

// ─── GLIQ : liquidité mondiale ──────────────────────────────────────────────
export function GlobalLiquidityPanel() {
  const { data: d, error } = useApi<R<typeof getGlobalLiquidity>>(`${D}gliq`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Bilans de la Fed, de la BCE et de la BoJ…" />
  const p = (v: number | null | undefined) => (v == null ? "—" : `${fmtSigned(v * 1000, 0)} Md$`)
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Bilans cumulés" value={d.last ? `${fmt(d.last.total, 2)} k Md$` : "—"} sub={d.last?.date} />
        <Kpi label="Sur 13 semaines" value={p(d.ch13w)} cls={tone(d.ch13w)} />
        <Kpi label="Sur 1 an" value={p(d.ch52w)} cls={tone(d.ch52w)} />
        <Kpi label="Fed (13 sem.)" value={p(d.parts?.fed13w)} cls={tone(d.parts?.fed13w)} sub={d.last ? `${fmt(d.last.fed, 2)} k Md$` : undefined} />
        <Kpi label="BCE (13 sem.)" value={p(d.parts?.ecb13w)} cls={tone(d.parts?.ecb13w)} sub={d.last ? `${fmt(d.last.ecb, 2)} k Md$` : undefined} />
        <Kpi label="BoJ (13 sem.)" value={p(d.parts?.boj13w)} cls={tone(d.parts?.boj13w)} sub={d.last ? `${fmt(d.last.boj, 2)} k Md$` : undefined} />
        <Kpi label="Corrélation S&P 500" value={fmt(d.corrSpx, 2)} sub="variations hebdomadaires, 3 ans" />
        <Kpi label="Corrélation bitcoin" value={fmt(d.corrBtc, 2)} />
      </div>
      <LineChart series={[
        { name: "Total", color: "var(--xff9e1b,#ff9e1b)", points: d.chart.map((x) => ({ date: x.date, value: x.total })) },
        { name: "Fed", color: "var(--x4ea4ff,#4ea4ff)", points: d.chart.map((x) => ({ date: x.date, value: x.fed })), dashed: true },
        { name: "BCE", color: "var(--x31d17c,#31d17c)", points: d.chart.map((x) => ({ date: x.date, value: x.ecb })), dashed: true },
        { name: "BoJ", color: "var(--xd36bff,#d36bff)", points: d.chart.map((x) => ({ date: x.date, value: x.boj })), dashed: true },
      ]} unitLeft=" k Md$" />
      <p className="t-dim">Quand les banques centrales gonflent leur bilan, la liquidité abonde et soutient les actifs risqués (actions, crypto) ; quand elles le réduisent, le vent est contraire. Une partie des variations vient du taux de change (bilans convertis en dollars). {d.note}</p>
    </div>
  )
}

// ─── REGM : régimes macro ───────────────────────────────────────────────────
export function RegimePanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getMacroRegimes>>(`${D}regime`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Croissance et inflation par pays…" />
  const quad = [
    { key: "reflation", label: "Surchauffe", sub: "croissance ↑ inflation ↑" },
    { key: "goldilocks", label: "Goldilocks", sub: "croissance ↑ inflation ↓" },
    { key: "stagflation", label: "Stagflation", sub: "croissance ↓ inflation ↑" },
    { key: "ralentissement", label: "Ralentissement", sub: "croissance ↓ inflation ↓" },
  ]
  return (
    <div className="t-pad">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {quad.map((q) => {
          const rows = d.rows.filter((r) => r.regime?.key === q.key)
          const sample = d.rows.find((r) => r.regime?.key === q.key)?.regime
          return (
            <div key={q.key} className="t-box">
              <div className="t-h">{q.label} <span className="t-dim">· {q.sub}</span></div>
              <div className="t-row">{rows.length ? rows.map((r) => <button key={r.ccy} className="t-btn" onClick={() => r.ccy !== "CNY" && go(r.ccy === "USD" ? "USDEUR" : `${r.ccy}USD`, "CCY")}>{FLAGS[r.ccy]} {r.ccy}</button>) : <span className="t-dim">aucun pays</span>}</div>
              {sample && <p className="t-dim" style={{ whiteSpace: "normal" }}>{sample.assets}</p>}
            </div>
          )
        })}
      </div>
      <table className="t-table" style={{ marginTop: 10 }}>
        <thead><tr><th className="l">Pays</th><th>Indicateur avancé</th><th>Croissance (sens)</th><th>Inflation</th><th>Sur 3 mois</th><th>Taux réel</th><th className="l">Régime</th></tr></thead>
        <tbody>
          {d.rows.map((r) => (
            <tr key={r.ccy}>
              <td className="l">{FLAGS[r.ccy]} {r.name}</td>
              <td>{fmt(r.cli, 1)}</td>
              <td className={tone(r.cliChg3m)}>{fmtSigned(r.cliChg3m, 2)}</td>
              <td>{r.cpi != null ? `${fmt(r.cpi, 1)} %` : "—"}</td>
              <td className={tone(r.cpiChg3m != null ? -r.cpiChg3m : null)}>{fmtSigned(r.cpiChg3m, 2)}</td>
              <td className={tone(r.realRate)}>{fmtSigned(r.realRate, 2)}</td>
              <td className="l" title={[r.growthSrc && `Croissance : ${r.growthSrc}`, r.inflSrc && `Inflation : ${r.inflSrc}`].filter(Boolean).join(" · ")}>{r.regime?.label ?? <span className="t-dim">{r.partial ?? "données incomplètes"}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">{d.note}</p>
    </div>
  )
}

// ─── GPR : risque géopolitique ──────────────────────────────────────────────
export function GprPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof import("@/lib/terminal/gpr").getGpr>>(`${D}gpr`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Indice de risque géopolitique (fichier de la Fed)…" />
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Indice GPR (dernier jour)" value={fmt(d.last.gpr, 0)} sub={d.last.date} />
        <Kpi label="Moyenne 7 jours" value={fmt(d.ma7, 0)} sub={d.trend ? `tendance ${d.trend}` : undefined} cls={d.trend === "en hausse" ? "t-down" : d.trend === "en baisse" ? "t-up" : ""} />
        <Kpi label="Moyenne 30 jours" value={fmt(d.ma30, 0)} />
        <Kpi label="Centile sur 3 ans" value={`${fmt(d.percentile3y, 0)}e`} sub="100e = record" cls={d.percentile3y >= 90 ? "t-down" : ""} />
        <Kpi label="Actes (7 j)" value={fmt(d.acts7, 0)} sub="guerres, attaques" />
        <Kpi label="Menaces (7 j)" value={fmt(d.threats7, 0)} sub="tensions, ultimatums" />
      </div>
      <LineChart series={[{ name: "Indice GPR quotidien", color: "var(--xff5252,#ff5252)", points: d.chart }]} />
      <div className="t-h" style={{ marginTop: 10 }}>Que font les marchés après un pic ? ({d.spikes.length} pics sur 2 ans)</div>
      <table className="t-table">
        <thead><tr><th className="l">Actif</th><th className="l">Logique</th><th>Après 1 séance</th><th>Après 5 séances</th><th>Hausse à 5 séances</th><th>Pics mesurés</th></tr></thead>
        <tbody>
          {d.reactions.map((r) => (
            <tr key={r.symbol} data-click="1" onClick={() => go(r.symbol, "THES")}>
              <td className="l"><b className="t-amber">{r.symbol}</b></td>
              <td className="l t-muted">{r.why}</td>
              <td className={tone(r.d1)}>{r.d1 != null ? `${fmtSigned(r.d1, 2)} %` : "—"}</td>
              <td className={tone(r.d5)}>{r.d5 != null ? `${fmtSigned(r.d5, 2)} %` : "—"}</td>
              <td>{r.up5 != null ? `${fmt(r.up5 * 100, 0)} %` : "—"}</td>
              <td>{r.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">Pics : moyenne sur 3 jours au-dessus du 95e centile des 3 années précédentes, un seul par épisode. Dates : {d.spikes.map(frDate).join(", ") || "aucune"}. Peu de pics : ce sont des tendances, pas des règles. {d.note}</p>
    </div>
  )
}
