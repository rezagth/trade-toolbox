"use client"

import { useState } from "react"
import type { getDividends, getEarnings, getFundScreener, getHolders, getQuality, getShortVolume, getValuation } from "@/lib/terminal/fund"
import type { Go } from "./panels-market"
import { big, Dial, ErrorBox, fmt, fmtSigned, Gauge, Kpi, Loading, SourceNote, Spark, StatusDot, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const pc = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${fmt(v * 100, d)} %`)
const pcs = (v: number | null | undefined, d = 1) => (v == null ? "—" : `${fmtSigned(v * 100, d)} %`)

function useSym<T>(fn: string, symbol: string, extra = "") {
  return useApi<T>(symbol ? `${D}${fn}?s=${encodeURIComponent(symbol)}${extra}` : null, 6 * 3_600_000)
}

// ─── VAL ───────────────────────────────────────────────────────────────────
export function ValuationPanel({ symbol }: { symbol: string }) {
  const [g, setG] = useState(""), [r, setR] = useState(""), [tg, setTg] = useState("")
  const [applied, setApplied] = useState("")
  const { data: d, error } = useSym<R<typeof getValuation>>("val", symbol, applied)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Comptes SEC sur 10 ans et cours…" />
  const multiples: [string, "pe" | "ps" | "pfcf" | "evEbitda"][] = [["Cours / bénéfice", "pe"], ["Cours / chiffre d'affaires", "ps"], ["Cours / flux libre", "pfcf"], ["VE / EBITDA", "evEbitda"]]
  return (
    <div className="t-pad">
      <SourceNote source={d.priceSource} />
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <div><b className="t-amber t-big">{d.symbol}</b> <span className="t-muted">{d.name} · comptes {d.fy}</span></div>
        <div className={d.upside == null ? "t-muted" : d.upside > 0.2 ? "t-up" : d.upside < -0.2 ? "t-down" : ""}><b>{d.verdict}</b>{d.upside != null && ` (${pcs(d.upside, 0)})`}</div>
      </div>
      <div className="t-kpis" style={{ marginTop: 8 }}>
        <Kpi label="Cours" value={fmt(d.price, 2)} />
        {d.scenarios.map((s) => <Kpi key={s.name} label={`DCF ${s.name.toLowerCase()}`} value={fmt(s.perShare, 2)} sub={`croissance ${pc(s.growth)} · actualisation ${pc(s.discount)}`} cls={s.perShare != null && d.price != null ? (s.perShare > d.price ? "t-up" : "t-down") : ""} />)}
        <Kpi label="Croissance implicite (DCF inversé)" value={pc(d.impliedGrowth)} sub="par an sur 5 ans, ce que le prix suppose" cls="t-amber" />
        <Kpi label="Nombre de Graham" value={fmt(d.graham, 2)} sub={`valeur comptable / action ${fmt(d.bvps, 2)}`} />
        <Kpi label="PEG" value={fmt(d.peg, 2)} sub={`BPA ${pcs(d.inputs.epsCagr)} / an sur ${d.inputs.years} ans`} cls={d.peg == null ? "" : d.peg < 1 ? "t-up" : d.peg > 2 ? "t-down" : ""} />
      </div>
      <div className="t-box" style={{ marginTop: 8 }}>
        <div className="t-h">Hypothèses du DCF central</div>
        <div className="t-row">
          <span className="t-muted">Flux de trésorerie libre moyen 3 ans <b>{big(d.inputs.fcf)}</b> · trésorerie nette <b>{big(d.inputs.netCash)}</b> · {big(d.inputs.shares)} actions · croissance du chiffre d&apos;affaires {pcs(d.inputs.revCagr)} / an · taux sans risque {fmt(d.inputs.rf, 2)} %</span>
        </div>
        <div className="t-row" style={{ marginTop: 6 }}>
          <label className="t-muted">Croissance 5 ans (%) <input value={g} onChange={(e) => setG(e.target.value)} placeholder={fmt(d.inputs.growth * 100, 1)} style={{ width: 60 }} /></label>
          <label className="t-muted">Actualisation (%) <input value={r} onChange={(e) => setR(e.target.value)} placeholder={fmt(d.inputs.discount * 100, 1)} style={{ width: 60 }} /></label>
          <label className="t-muted">Croissance perpétuelle (%) <input value={tg} onChange={(e) => setTg(e.target.value)} placeholder={fmt(d.inputs.terminal * 100, 1)} style={{ width: 60 }} /></label>
          <button className="t-btn" onClick={() => setApplied(`${g ? `&g=${encodeURIComponent(g.replace(",", "."))}` : ""}${r ? `&r=${encodeURIComponent(r.replace(",", "."))}` : ""}${tg ? `&tg=${encodeURIComponent(tg.replace(",", "."))}` : ""}`)}>Recalculer</button>
          {applied && <button className="t-btn" onClick={() => { setG(""); setR(""); setTg(""); setApplied("") }}>Hypothèses par défaut</button>}
        </div>
        <p className="t-dim">Croissance pendant 5 ans, puis convergence vers la croissance perpétuelle sur 5 ans. Actualisation = taux 10 ans US + 5 points de prime de risque. Part de la valeur terminale dans le DCF central : {pc(d.scenarios.find((s) => s.name === "Central")?.terminalShare, 0)}.</p>
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>Multiples face à leur historique</div>
      <table className="t-table">
        <thead><tr><th className="l">Multiple</th><th>Aujourd&apos;hui</th><th>Médiane historique</th><th>Écart</th>{d.history.map((h) => <th key={h.fy}>{h.fy}</th>)}</tr></thead>
        <tbody>
          {multiples.map(([label, k]) => {
            const now = d.now[k], med = d.median[k]
            const gap = now != null && med ? now / med - 1 : null
            return (
              <tr key={k}>
                <td className="l">{label}</td>
                <td className="t-amber">{fmt(now, 1)}</td>
                <td>{fmt(med, 1)}</td>
                <td className={tone(gap == null ? null : -gap)}>{pcs(gap, 0)}</td>
                {d.history.map((h) => <td key={h.fy} className="t-muted">{fmt(h[k], 1)}</td>)}
              </tr>
            )
          })}
          <tr><td className="l">Rendement du flux libre</td><td></td><td></td><td></td>{d.history.map((h) => <td key={h.fy} className="t-muted">{pc(h.fcfYield)}</td>)}</tr>
        </tbody>
      </table>
      <p className="t-dim" style={{ marginTop: 6 }}>Multiples calculés au cours de clôture de chaque fin d&apos;exercice. Un DCF dépend fortement de ses hypothèses : le DCF inversé est souvent plus utile (le marché suppose-t-il une croissance réaliste ?). Source : comptes déposés à la SEC.</p>
    </div>
  )
}

// ─── QUAL ──────────────────────────────────────────────────────────────────
export function QualityPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useSym<R<typeof getQuality>>("qual", symbol)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Analyse des comptes…" />
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
        <Dial value={(d.piotroski.score / 9) * 100} label={`Piotroski ${d.piotroski.score}/9 · ${d.piotroski.label}`} />
        <div className="t-kpis" style={{ flex: 1 }}>
          <Kpi label="Z d'Altman" value={fmt(d.altman?.z, 2)} sub={d.altman?.zone ?? "non calculable"} cls={!d.altman ? "" : d.altman.z > 2.99 ? "t-up" : d.altman.z < 1.81 ? "t-down" : "t-amber"} />
          <Kpi label="M de Beneish" value={fmt(d.beneish?.m, 2)} sub={d.beneish?.label ?? "données insuffisantes"} cls={d.beneish?.flag ? "t-down" : "t-up"} />
          <Kpi label="ROIC" value={pc(d.returns.roic)} cls={(d.returns.roic ?? 0) > 0.15 ? "t-up" : (d.returns.roic ?? 0) < 0.06 ? "t-down" : ""} sub="rentabilité du capital investi" />
          <Kpi label="ROE" value={pc(d.returns.roe)} />
          <Kpi label="Conversion en flux libre" value={pc(d.returns.fcfConversion, 0)} sub="flux libre / résultat net" />
          <Kpi label="Accruals" value={pc(d.returns.accruals)} sub="résultat − trésorerie, / actifs" cls={(d.returns.accruals ?? 0) > 0.1 ? "t-down" : ""} />
          <Kpi label="Couverture des intérêts" value={d.returns.interestCover != null ? `${fmt(d.returns.interestCover, 1)}×` : "—"} />
          <Kpi label="Actions en circulation" value={pcs(d.sharesCagr3y)} sub="par an sur 3 ans" cls={tone(d.sharesCagr3y == null ? null : -d.sharesCagr3y)} />
        </div>
      </div>
      {d.flags.length > 0 && <div className="t-box" style={{ marginTop: 8, borderColor: "var(--t-down)" }}>{d.flags.map((f) => <div key={f}><StatusDot s="alert" />{f}</div>)}</div>}
      <div className="t-grid2" style={{ marginTop: 10 }}>
        <div>
          <div className="t-h">Les 9 tests de Piotroski ({d.fy})</div>
          {d.piotroski.tests.map((t) => <div key={t.label}><StatusDot s={t.ok == null ? "warn" : t.ok ? "ok" : "alert"} />{t.label} <span className="t-dim">{t.detail}{t.ok == null ? " · donnée manquante" : ""}</span></div>)}
        </div>
        <div>
          <div className="t-h">Tendance sur 10 ans</div>
          <table className="t-table">
            <thead><tr><th className="l">Exercice</th><th>Marge brute</th><th>Marge op.</th><th>Marge nette</th><th>ROIC</th></tr></thead>
            <tbody>{[...d.trend].reverse().map((t) => <tr key={t.fy}><td className="l">{t.fy}</td><td>{pc(t.grossMargin)}</td><td>{pc(t.opMargin)}</td><td>{pc(t.netMargin)}</td><td className={(t.roic ?? 0) > 0.15 ? "t-up" : ""}>{pc(t.roic)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <p className="t-dim" style={{ marginTop: 6 }}>Piotroski : 7 à 9 = société solide qui s&apos;améliore. Altman : risque de faillite à 2 ans (peu adapté aux banques). Beneish : au-dessus de −1,78, les comptes présentent des caractéristiques fréquentes chez les sociétés ayant manipulé leurs résultats ; c&apos;est un signal à creuser, pas une preuve.</p>
    </div>
  )
}

// ─── ERN ───────────────────────────────────────────────────────────────────
export function EarningsPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useSym<R<typeof getEarnings>>("ern", symbol)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Trimestres et réactions du cours…" />
  return (
    <div className="t-pad">
      <SourceNote source={d.priceSource} />
      <div className="t-kpis">
        <Kpi label="Dernière publication" value={d.lastEarnings ?? "—"} />
        <Kpi label="Prochaine (estimation)" value={d.nextEarningsEstimate ?? "—"} sub="environ un trimestre plus tard" cls="t-amber" />
        <Kpi label="Mouvement moyen à la publication" value={d.avgAbsMove != null ? `± ${fmt(d.avgAbsMove, 1)} %` : "—"} sub="à prévoir dans la taille de position" />
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>Trimestres</div>
      <table className="t-table">
        <thead><tr><th className="l">Fin de trimestre</th><th>Chiffre d&apos;affaires</th><th>a/a</th><th>Résultat net</th><th>BPA</th><th>a/a</th><th>Marge brute</th><th>Marge op.</th></tr></thead>
        <tbody>
          {d.quarters.map((q) => (
            <tr key={q.end}>
              <td className="l">{q.end}</td><td>{big(q.revenue)}</td><td className={tone(q.revYoY)}>{pcs(q.revYoY)}</td><td>{big(q.netIncome)}</td><td>{fmt(q.eps, 2)}</td><td className={tone(q.epsYoY)}>{pcs(q.epsYoY)}</td><td>{pc(q.grossMargin)}</td><td>{pc(q.opMargin)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="t-h" style={{ marginTop: 10 }}>Réaction du cours aux publications</div>
      <table className="t-table">
        <thead><tr><th className="l">Date du dépôt</th><th>Ouverture suivante</th><th>Séance suivante</th><th>5 séances</th></tr></thead>
        <tbody>{d.reactions.map((r) => <tr key={r.date}><td className="l"><a href={r.url} target="_blank" rel="noreferrer">{r.date}</a></td><td className={tone(r.gap)}>{fmtSigned(r.gap, 1)} %</td><td className={tone(r.move)}><b>{fmtSigned(r.move, 1)} %</b></td><td className={tone(r.move5)}>{fmtSigned(r.move5, 1)} %</td></tr>)}</tbody>
      </table>
      <p className="t-dim" style={{ marginTop: 6 }}>Les consensus d&apos;analystes ne sont pas disponibles gratuitement : la croissance sur un an et la réaction du cours servent de mesure de la surprise. Source : SEC (8-K « résultats », comptes XBRL).</p>
    </div>
  )
}

// ─── HDS ───────────────────────────────────────────────────────────────────
export function HoldersPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useSym<R<typeof getHolders>>("hds", symbol)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading />
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Déclarations 13D (activistes)" value={d.big.filter((b) => b.activist).length} cls={d.big.some((b) => b.activist) ? "t-amber" : ""} />
        <Kpi label="Déclarations 13G (passives)" value={d.big.filter((b) => !b.activist).length} />
        <Kpi label="Projets de vente d'initiés (144)" value={d.sales144.length} sub={d.sales144[0] ? `dernier ${d.sales144[0].date}` : undefined} />
        <Kpi label="Émissions de titres" value={d.offerings.length} />
      </div>
      <div className="t-grid2" style={{ marginTop: 10 }}>
        <div>
          <div className="t-h">Franchissements de 5 %</div>
          <table className="t-table"><tbody>{d.big.map((b) => <tr key={b.url}><td className="l">{b.date}</td><td className="l"><a href={b.url} target="_blank" rel="noreferrer">{b.form}</a></td><td className="l">{b.activist ? <span className="t-amber">investisseur actif</span> : <span className="t-muted">passif</span>}{b.amendment && <span className="t-dim"> · mise à jour</span>}</td></tr>)}</tbody></table>
          {!d.big.length && <p className="t-dim">Aucune déclaration récente.</p>}
        </div>
        <div>
          <div className="t-h">Projets de ventes d&apos;initiés (formulaire 144)</div>
          <table className="t-table"><tbody>{d.sales144.map((s) => <tr key={s.url}><td className="l">{s.date}</td><td className="l"><a href={s.url} target="_blank" rel="noreferrer">voir le dépôt</a></td></tr>)}</tbody></table>
          <div className="t-h" style={{ marginTop: 10 }}>Émissions de titres</div>
          <table className="t-table"><tbody>{d.offerings.map((o) => <tr key={o.url}><td className="l">{o.date}</td><td className="l"><a href={o.url} target="_blank" rel="noreferrer">{o.form}</a></td><td className="l t-muted">{o.label}</td></tr>)}</tbody></table>
        </div>
      </div>
      <p className="t-dim" style={{ marginTop: 6 }}>{d.note} Voir INS pour les achats et ventes déjà réalisés par les dirigeants.</p>
    </div>
  )
}

// ─── SI ────────────────────────────────────────────────────────────────────
export function ShortPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useSym<R<typeof getShortVolume>>("si", symbol)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Fichiers quotidiens FINRA…" />
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Dernier jour" value={pc(d.last)} />
        <Kpi label="Moyenne 5 jours" value={pc(d.avg5)} cls={d.avg5 != null && d.avg20 != null && d.avg5 > d.avg20 * 1.15 ? "t-down" : ""} />
        <Kpi label="Moyenne 20 jours" value={pc(d.avg20)} />
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 90, marginTop: 10 }}>
        {d.rows.map((r) => <div key={r.date} title={`${r.date} : ${pc(r.ratio)}`} style={{ flex: 1, height: `${(r.ratio ?? 0) * 100}%`, background: (r.ratio ?? 0) > 0.55 ? "var(--t-down)" : "var(--t-amber)" }} />)}
      </div>
      <div className="t-row" style={{ justifyContent: "space-between" }}><span className="t-dim">{d.rows[0]?.date}</span><span className="t-dim">{d.rows.at(-1)?.date}</span></div>
      {d.peers.length > 0 && <>
        <div className="t-h" style={{ marginTop: 10 }}>Même secteur (dernier jour)</div>
        {d.peers.sort((a, b) => b.ratio! - a.ratio!).map((p) => <div key={p.symbol} className="t-row" style={{ gap: 6 }}><span style={{ width: 60 }} className={p.symbol === d.symbol ? "t-amber" : ""}>{p.symbol}</span><div style={{ flex: 1 }}><Gauge pct={p.ratio! * 100} /></div><span style={{ width: 50, textAlign: "right" }}>{pc(p.ratio)}</span></div>)}
      </>}
      <p className="t-dim" style={{ marginTop: 6 }}>{d.note}</p>
    </div>
  )
}

// ─── DVD ───────────────────────────────────────────────────────────────────
export function DividendPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useSym<R<typeof getDividends>>("dvd", symbol)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading />
  return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Rendement du dividende" value={pc(d.yield, 2)} cls="t-amber" />
        <Kpi label="Rendement des rachats" value={pc(d.buybackYield, 2)} />
        <Kpi label="Rendement total actionnaire" value={pc(d.shareholderYield, 2)} sub="dividendes + rachats / capitalisation" />
        <Kpi label="Croissance du dividende" value={pcs(d.growth5)} sub="par an sur 5 ans" />
        <Kpi label="Années de hausse d'affilée" value={d.streak} />
        <Kpi label="Distribution / bénéfice" value={pc(d.payout, 0)} cls={(d.payout ?? 0) > 0.8 ? "t-down" : ""} />
        <Kpi label="Distribution / flux libre" value={pc(d.fcfPayout, 0)} cls={(d.fcfPayout ?? 0) > 0.8 ? "t-down" : ""} />
      </div>
      <table className="t-table" style={{ marginTop: 10 }}>
        <thead><tr><th className="l">Exercice</th><th>Dividende / action</th><th>BPA</th><th>Distribution</th><th>Dividendes versés</th><th>Rachats</th><th>Flux libre</th></tr></thead>
        <tbody>{[...d.rows].reverse().map((r) => <tr key={r.fy}><td className="l">{r.fy}</td><td>{fmt(r.dps, 2)}</td><td>{fmt(r.eps, 2)}</td><td>{pc(r.payout, 0)}</td><td>{big(r.paid)}</td><td>{big(r.buyback)}</td><td>{big(r.fcf)}</td></tr>)}</tbody>
      </table>
      <div className="t-h" style={{ marginTop: 10 }}>Nombre d&apos;actions</div>
      <Spark data={d.sharesTrend.map((s) => s.shares ?? 0).filter(Boolean)} w={300} h={40} />
      <p className="t-dim" style={{ marginTop: 6 }}>Une distribution supérieure à 80 % du bénéfice ou du flux libre laisse peu de marge en cas de baisse des résultats. Source : comptes déposés à la SEC.</p>
    </div>
  )
}

// ─── FSCR ──────────────────────────────────────────────────────────────────
export function FundScreenerPanel({ go }: { go: Go }) {
  const [preset, setPreset] = useState("all")
  const { data: d, error } = useApi<R<typeof getFundScreener>>(`${D}fscr?preset=${preset}`, 0)
  return (
    <div>
      <div className="t-bar">
        <select value={preset} onChange={(e) => setPreset(e.target.value)}>{Object.entries(d?.presets ?? { all: "Toutes les sociétés" }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {d && <span className="t-dim">{d.rows.length} sur {d.total}</span>}
      </div>
      {error ? <ErrorBox error={error} /> : !d ? <Loading text="Comptes SEC des grandes valeurs US (la première fois, plusieurs minutes)…" /> : (
        <table className="t-table">
          <thead><tr><th className="l">Symbole</th><th className="l">Secteur</th><th>Capitalisation</th><th>P/E</th><th>PEG</th><th>Rdt flux libre</th><th>ROIC</th><th>Piotroski</th><th>Croiss. BPA</th><th>Dividende</th><th>Altman</th></tr></thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.symbol} data-click="1" onClick={() => go(r.symbol, "VAL")}>
                <td className="l"><b className="t-amber">{r.symbol}</b> <span className="t-dim">{r.name.slice(0, 22)}</span></td>
                <td className="l t-muted">{r.sector}</td>
                <td>{big(r.cap)}</td><td>{fmt(r.pe, 1)}</td><td className={r.peg != null && r.peg < 1 ? "t-up" : ""}>{fmt(r.peg, 2)}</td>
                <td className={(r.fcfYield ?? 0) > 0.05 ? "t-up" : ""}>{pc(r.fcfYield)}</td><td className={(r.roic ?? 0) > 0.15 ? "t-up" : ""}>{pc(r.roic)}</td>
                <td className={r.piotroski >= 7 ? "t-up" : r.piotroski <= 3 ? "t-down" : ""}>{r.piotroski}</td><td className={tone(r.epsGrowth)}>{pcs(r.epsGrowth)}</td>
                <td>{pc(r.divYield)}</td><td className={(r.altman ?? 9) < 1.81 ? "t-down" : ""}>{fmt(r.altman, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

