"use client"

import { Fragment, useMemo, useState } from "react"
import type { getCalendar, getCommodities, getElections, getFxFundamentals, getGeo, getNews, getStrength } from "@/lib/terminal/fxgeo"
import type { Go } from "./panels-market"
import { releaseKey } from "@/lib/terminal/fxfund-calc"
import { ReactionCell, ReactionSheet, ReactionTable, useReactions } from "./panels-fxfund"
import { ago, Dial, ErrorBox, fmt, fmtSigned, Gauge, Kpi, LineChart, Loading, parisTime, SourceNote, Spark, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]

// ─── FXF ───────────────────────────────────────────────────────────────────
export function FxFundPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getFxFundamentals>>(`${D}fxf?s=${encodeURIComponent(symbol)}`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Taux, inflation, PPA, COT, saisonnalité…" />
  const side = (s: typeof d.base) => (
    <div className="t-box">
      <div className="t-h">{s.flag} {s.ccy} · {s.name}</div>
      <div className="t-kpis">
        <Kpi label={`Taux ${s.cb}`} value={`${fmt(s.rate, 2)} %`} sub={s.rate6m != null && s.rate != null ? `${fmtSigned(s.rate - s.rate6m, 2)} pt sur 6 mois` : undefined} />
        <Kpi label="Inflation" value={`${fmt(s.cpi, 1)} %`} sub={s.cpiDate ?? undefined} />
        <Kpi label="Taux réel" value={fmtSigned(s.realRate, 2)} cls={tone(s.realRate)} />
        <Kpi label="Indicateur avancé" value={fmt(s.cli, 1)} sub={s.cliChg3m != null ? `${fmtSigned(s.cliChg3m, 2)} sur 3 mois` : undefined} />
      </div>
    </div>
  )
  const maxAbs = Math.max(0.01, ...d.seasonality.months.map((m) => Math.abs(m.avg ?? 0)))
  return (
    <div className="t-pad">
      <SourceNote source={d.priceSource} />
      <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
        <Dial value={50 + d.score.score * 50} label={`${d.symbol} : ${d.score.label}`} />
        <div style={{ flex: 1 }}>
          <table className="t-table">
            <thead><tr><th className="l">Facteur</th><th>Valeur</th><th style={{ width: 120 }}>Vote</th><th className="l">Détail</th></tr></thead>
            <tbody>
              {d.score.factors.map((f) => (
                <tr key={f.label}>
                  <td className="l">{f.label}</td>
                  <td className={tone(f.vote)}>{f.value}</td>
                  <td><Gauge pct={50 + f.vote * 50} color={f.vote >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td>
                  <td className="l t-muted" style={{ whiteSpace: "normal" }}>{f.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="t-grid2" style={{ marginTop: 10 }}>{side(d.base)}{side(d.quote)}</div>
      <div className="t-kpis" style={{ marginTop: 10 }}>
        <Kpi label="Portage annuel (achat)" value={`${fmtSigned(d.carryAnnual, 2)} %`} cls={tone(d.carryAnnual)} sub="écart des taux directeurs" />
        <Kpi label="Valeur d'équilibre (PPA)" value={fmt(d.fair, 4)} sub={d.pppYear ? `Banque mondiale ${d.pppYear}` : undefined} />
        <Kpi label="Écart à la PPA" value={d.pppDeviation != null ? `${fmtSigned(d.pppDeviation, 0)} %` : "—"} sub={d.pppDeviation == null ? undefined : d.pppDeviation > 0 ? `${d.base.ccy} surévalué` : `${d.base.ccy} sous-évalué`} />
        <Kpi label="Index COT" value={d.cotIndex != null ? `${fmt(d.cotIndex, 0)}/100` : "—"} sub="positionnement des spéculateurs" />
        <Kpi label="Tendance 3 mois" value={`${fmtSigned(d.momentum3m, 1)} %`} cls={tone(d.momentum3m)} />
        <Kpi label="Anticipations de taux" value={d.pricing.gap != null ? `${fmtSigned(d.pricing.gap, 0)} pb` : "—"} cls={tone(d.pricing.gap)} sub={`${d.base.ccy} ${d.pricing.base.bias ?? "n/d"} · ${d.quote.ccy} ${d.pricing.quote.bias ?? "n/d"}`} />
        <Kpi label={d.spread ? `Écart de taux ${d.spread.tenor}` : "Écart de taux de marché"} value={d.spread?.last != null ? `${fmtSigned(d.spread.last, 2)} pt` : "—"} sub={d.spread?.chg3m != null ? `${fmtSigned(d.spread.chg3m, 2)} pt sur 3 mois (SPRD)` : undefined} cls={tone(d.spread?.chg3m)} />
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>Saisonnalité ({d.seasonality.years} ans de données hebdomadaires)</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 2, alignItems: "end", height: 90 }}>
        {d.seasonality.months.map((m) => (
          <div key={m.month} title={`${MONTHS[m.month]} : ${fmtSigned(m.avg, 2)} % en moyenne sur ${m.n} ans`} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%", outline: m.month === new Date().getMonth() ? "1px solid var(--t-amber)" : undefined }}>
            <div style={{ height: `${(Math.abs(m.avg ?? 0) / maxAbs) * 70}%`, background: (m.avg ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)" }} />
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 2 }}>{MONTHS.map((m) => <span key={m} className="t-dim" style={{ fontSize: 10, textAlign: "center" }}>{m}</span>)}</div>
      <p className="t-dim" style={{ marginTop: 6 }}>Chaque facteur vote de −1 (baissier pour {d.base.ccy}) à +1 (haussier). Les fondamentaux donnent la direction de fond sur des semaines ou des mois, pas le point d&apos;entrée : combine avec TA et GP. Sources : BRI, OCDE, Banque mondiale, CFTC, taux souverains (FRED, BCE, Banque d&apos;Angleterre, Trésor japonais, Banque du Canada).</p>
    </div>
  )
}

// ─── CSM ───────────────────────────────────────────────────────────────────
export function StrengthPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getStrength>>(`${D}csm`, 300_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Paires majeures…" />
  const periods = Object.keys(d.periods)
  const pair = (a: string, b: string) => {
    const order = ["EUR", "GBP", "AUD", "NZD", "USD", "CAD", "CHF", "JPY"]
    return order.indexOf(a) < order.indexOf(b) ? `${a}${b}` : `${b}${a}`
  }
  return (
    <div className="t-pad">
      {d.demo && <div className="t-demo">Une partie des cours est simulée : classement indicatif.</div>}
      <div className="t-grid2">
        {periods.map((p) => (
          <div key={p} className="t-box">
            <div className="t-h">{p}</div>
            {d.periods[p].map((c) => (
              <div key={c.ccy} className="t-row" style={{ gap: 6 }}>
                <b style={{ width: 36 }}>{c.ccy}</b>
                <div style={{ flex: 1 }}><Gauge pct={50 + c.score * (p === "1 jour" ? 40 : p === "1 semaine" ? 20 : p === "1 mois" ? 10 : 5)} color={c.score >= 0 ? "var(--t-up)" : "var(--t-down)"} /></div>
                <span className={tone(c.score)} style={{ width: 56, textAlign: "right" }}>{fmtSigned(c.score, 2)} %</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {d.ideas.length > 0 && (
        <div className="t-box" style={{ marginTop: 10 }}>
          <div className="t-h">Combinaisons les plus tendancielles sur 1 mois</div>
          {d.ideas.map((i) => {
            const p = pair(i.long, i.short)
            const longBase = p.startsWith(i.long)
            return <div key={p}><a onClick={() => go(p, "GP")} style={{ cursor: "pointer" }}><b>{p}</b></a> : {longBase ? "achat" : "vente"} ({i.long} fort contre {i.short} faible) <a onClick={() => go(p, "FXF")} style={{ cursor: "pointer" }} className="t-dim">fondamentaux</a></div>
          })}
        </div>
      )}
      <p className="t-dim" style={{ marginTop: 6 }}>Force relative de chaque devise reconstruite à partir des 7 paires majeures contre le dollar. Trader une devise forte contre une devise faible maximise les chances d&apos;un mouvement directionnel.</p>
    </div>
  )
}

// ─── CMDT ──────────────────────────────────────────────────────────────────
export function CommoditiesPanel() {
  const { data: d, error } = useApi<R<typeof getCommodities>>(`${D}cmdty`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Or, pétrole, gaz, cuivre…" />
  const inv = (label: string, x: typeof d.inventories.crude, unit: string) => x && (
    <Kpi label={label} value={`${fmt(x.value, 0)} ${unit}`} sub={<>{x.date} · <span className={tone(x.change == null ? null : -x.change)}>{fmtSigned(x.change, 0)}</span>{x.vs5y != null && <> · {fmtSigned(x.vs5y, 1)} % contre 5 ans</>}</>} />
  )
  return (
    <div className="t-pad">
      <SourceNote source={d.priceSource} />
      <div className="t-h">Or</div>
      <div className="t-kpis">
        <Kpi label="Cours" value={fmt(d.gold.price, 2)} cls="t-amber" />
        <Kpi label="Taux réel US 10 ans" value={`${fmt(d.gold.realRate, 2)} %`} />
        <Kpi label="Juste valeur (taux réels)" value={fmt(d.gold.fair, 0)} sub={d.gold.r2 != null ? `R² ${fmt(d.gold.r2, 2)} sur 3 ans` : undefined} />
        <Kpi label="Écart" value={d.gold.gap != null ? `${fmtSigned(d.gold.gap, 1)} %` : "—"} cls={d.gold.gap != null && Math.abs(d.gold.gap) > 15 ? "t-amber" : ""} sub={d.gold.gap == null ? undefined : d.gold.gap > 0 ? "plus cher que ne le justifient les taux réels" : "moins cher que ne le justifient les taux réels"} />
        <Kpi label="Dollar large (3 mois)" value={fmtSigned(d.gold.dollar3m, 2)} sub={`indice ${fmt(d.gold.dollar, 1)}`} />
      </div>
      <LineChart series={[{ name: "Or", color: "var(--xff9e1b,#ff9e1b)", points: d.gold.chart.gold }, { name: "Taux réel 10 ans (%)", color: "var(--x4ea4ff,#4ea4ff)", points: d.gold.chart.real, right: true }]} />
      <p className="t-dim">L&apos;or évolue habituellement à l&apos;inverse des taux réels. Depuis 2022, les achats des banques centrales ont décalé la relation vers le haut : un écart positif durable n&apos;est pas forcément une anomalie.</p>
      <div className="t-h" style={{ marginTop: 10 }}>Énergie</div>
      <div className="t-kpis">
        <Kpi label="WTI" value={`${fmt(d.oil.wti, 2)} $`} sub={<><span className={tone(d.oil.wti1m)}>{fmtSigned(d.oil.wti1m, 2)} $ sur 1 mois</span></>} />
        <Kpi label="Brent" value={`${fmt(d.oil.brent, 2)} $`} />
        <Kpi label="Écart Brent − WTI" value={`${fmt(d.oil.spread, 2)} $`} />
        <Kpi label="Gaz Henry Hub" value={`${fmt(d.oil.gas, 2)} $`} sub={<span className={tone(d.oil.gas1m)}>{fmtSigned(d.oil.gas1m, 2)} sur 1 mois</span>} />
        {inv("Stocks de brut US", d.inventories.crude, "M barils")}
        {inv("Stocks de gaz US", d.inventories.natgas, "Gpi³")}
      </div>
      {d.inventories.keyMissing && <p className="t-dim">Stocks hebdomadaires (EIA) : ajoute une clé gratuite EIA_API_KEY pour les afficher.</p>}
      <LineChart series={[{ name: "WTI (2 ans, $)", color: "var(--xff9e1b,#ff9e1b)", points: d.oil.chart }]} h={120} />
      <div className="t-h" style={{ marginTop: 10 }}>Ratios</div>
      <div className="t-kpis">
        <Kpi label="Cuivre / or (×1000)" value={fmt(d.ratios.copperGold, 2)} sub={<span className={tone(d.ratios.copperGold3m)}>{fmtSigned(d.ratios.copperGold3m, 2)} sur 3 mois</span>} />
        <Kpi label="Or / argent" value={fmt(d.ratios.goldSilver, 1)} sub={<span className={tone(d.ratios.goldSilver3m == null ? null : -d.ratios.goldSilver3m)}>{fmtSigned(d.ratios.goldSilver3m, 1)} sur 3 mois</span>} />
      </div>
      <LineChart series={[{ name: "Cuivre / or (3 ans)", color: "var(--x31d17c,#31d17c)", points: d.ratios.chart }]} h={120} />
      <p className="t-dim">Le ratio cuivre/or suit l&apos;optimisme sur la croissance mondiale et les taux longs : en hausse, il soutient les actifs cycliques et les devises liées aux matières premières (AUD, CAD, NZD).</p>
    </div>
  )
}

// ─── GEO ───────────────────────────────────────────────────────────────────
export function GeoPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getGeo>>(`${D}geo`, 120_000)
  const [open, setOpen] = useState<string | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Presse mondiale (GDELT)…" />
  return (
    <div className="t-pad">
      <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
        <Dial value={d.index != null ? Math.min(100, d.index) : null} label={d.indexLabel} invert />
        <div className="t-kpis" style={{ flex: 1 }}>
          <Kpi label="Incertitude politique US (7 jours)" value={fmt(d.epu.value, 0)} sub={d.epu.pct1y != null ? `rang ${fmt(d.epu.pct1y, 0)} % sur 1 an` : undefined} cls={(d.epu.pct1y ?? 0) > 80 ? "t-down" : ""} />
          <Kpi label="Incertitude politique mondiale" value={fmt(d.globalEpu.value, 0)} sub={d.globalEpu.date ?? undefined} />
          <Kpi label="Thèmes suivis" value={d.themes.length} sub={d.loading ? `${d.loading} en cours de collecte` : "à jour"} />
        </div>
      </div>
      {d.paused && <p className="t-down">GDELT a demandé de ralentir (une requête toutes les 5 secondes au plus) : la collecte reprend automatiquement, avec une pause qui s&apos;allonge tant que GDELT refuse.</p>}
      {d.loading > 0 && <p className="t-amber">GDELT est lent (une requête toutes les 5 secondes) : {d.loading} thème{d.loading > 1 ? "s" : ""} se rempli{d.loading > 1 ? "ssent" : "t"} en arrière-plan. Le panneau se met à jour tout seul.</p>}
      <table className="t-table" style={{ marginTop: 8 }}>
        <thead><tr><th className="l">Thème</th><th>Intensité 7 j / 23 j</th><th className="l">Tendance</th><th>Ton</th><th>30 jours</th><th className="l">Actifs exposés</th></tr></thead>
        <tbody>
          {d.themes.map((t) => (
            <Fragment key={t.id}>
              <tr data-click="1" onClick={() => setOpen(open === t.id ? null : t.id)}>
                <td className="l"><b>{t.label}</b></td>
                {t.loading ? <td colSpan={4} className="t-dim">{t.gheat ? <>Google Actualités : <b className={t.gheat.level.includes("hausse") ? "t-down" : ""}>{t.gheat.level}</b> ({t.gheat.n1} titres en 24 h, {t.gheat.n7} en 7 j) · GDELT en collecte</> : "collecte en cours…"}</td> : <>
                  <td className={(t.heat.ratio ?? 1) >= 1.2 ? "t-down" : (t.heat.ratio ?? 1) <= 0.8 ? "t-up" : ""}>×{fmt(t.heat.ratio, 2)}</td>
                  <td className="l">{t.heat.level}</td>
                  <td className={tone(t.toneChange)}>{fmt(t.tone, 1)} <span className="t-dim">({fmtSigned(t.toneChange, 1)})</span></td>
                  <td style={{ width: 90 }}><Spark data={t.volume} color="var(--t-amber)" /></td>
                </>}
                <td className="l">{t.assets.map((a) => <a key={a.symbol} className="t-tag" title={a.why} onClick={(e) => { e.stopPropagation(); go(a.symbol, "GP") }} style={{ cursor: "pointer" }}>{a.symbol} {a.dir === "up" ? "↑" : a.dir === "down" ? "↓" : "↕"}</a>)}</td>
              </tr>
              {open === t.id && t.loading && (
                <tr><td colSpan={6} className="l" style={{ whiteSpace: "normal", background: "var(--x0d0d0d,#0d0d0d)" }}>
                  {t.headlines.length ? t.headlines.map((a) => <div key={a.url}><span className="t-dim">{(a.date ?? "").slice(0, 16).replace("T", " ")} · Google Actualités</span> <a href={a.url} target="_blank" rel="noreferrer">{a.title}</a></div>) : <span className="t-dim">Titres en cours de collecte.</span>}
                </td></tr>
              )}
              {open === t.id && !t.loading && (
                <tr><td colSpan={6} className="l" style={{ whiteSpace: "normal", background: "var(--x0d0d0d,#0d0d0d)" }}>
                  {t.articles.length ? t.articles.map((a) => <div key={a.url}><span className="t-dim">{a.seendate.slice(0, 16).replace("T", " ")} · {a.domain}</span> <a href={a.url} target="_blank" rel="noreferrer">{a.title}</a></div>) : <span className="t-dim">Aucun article récent.</span>}
                  <div className="t-dim" style={{ marginTop: 4 }}>{t.assets.map((a) => `${a.symbol} : ${a.why}`).join(" · ")}</div>
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="t-h" style={{ marginTop: 10 }}>Incertitude politique mondiale (8 ans)</div>
      <LineChart series={[{ name: "Indice mondial d'incertitude politique et économique", color: "var(--xff5252,#ff5252)", points: d.globalEpu.chart }]} h={120} />
      <p className="t-dim">Intensité : nombre d&apos;articles des 7 derniers jours rapporté aux 23 jours précédents, dans la presse mondiale analysée par GDELT. Ton : négatif = couverture alarmiste. Clique un thème pour voir les articles. Sources : GDELT, indices d&apos;incertitude de Baker, Bloom et Davis (FRED).</p>
    </div>
  )
}

// ─── NEWS ──────────────────────────────────────────────────────────────────
export function NewsPanel({ symbol, go }: { symbol: string; go: Go }) {
  const [filter, setFilter] = useState<"sym" | "all">("all")
  const [impact, setImpact] = useState<"all" | "high">("all")
  const url = `${D}news${filter === "sym" && symbol ? `?s=${encodeURIComponent(symbol)}` : ""}`
  const { data: d, error } = useApi<R<typeof getNews>>(url, 300_000)
  if (error) return <ErrorBox error={error} />
  return (
    <div>
      <div className="t-bar">
        <Tabs value={filter} onChange={setFilter} options={[["all", "Tout"], ["sym", `Seulement ${symbol || "le symbole"}`]]} />
        <Tabs value={impact} onChange={setImpact} options={[["all", "Tous impacts"], ["high", "Impact fort"]]} />
        {d && <span className="t-dim">{d.items.length} titres</span>}
      </div>
      {!d ? <Loading text="Banques centrales et grande presse…" /> : (
        <div className="t-pad">
          {d.filteredEmpty && <p className="t-amber">Rien de spécifique à {symbol} : fil général affiché.</p>}
          {d.pressPending && <p className="t-dim">La grande presse (GDELT) se charge en arrière-plan : seuls les communiqués officiels sont affichés pour l&apos;instant. Le fil se met à jour toutes les 5 minutes.</p>}
          <table className="t-table">
            <tbody>
              {d.items.filter((i) => impact === "all" || i.impact === "high").map((i, k) => (
                <tr key={k}>
                  <td className="l t-dim" style={{ width: 90 }}>{ago(i.date)}</td>
                  <td className="l" style={{ width: 8 }}><span style={{ display: "inline-block", width: 6, height: 6, background: i.impact === "high" ? "var(--t-down)" : i.impact === "medium" ? "var(--t-alerte,var(--t-amber))" : "var(--x444,#444)" }} /></td>
                  <td className="l" style={{ whiteSpace: "normal" }}><a href={i.url} target="_blank" rel="noreferrer">{i.title}</a> <span className="t-dim">{i.source}</span>{i.official && <span className="t-pill t-amber" style={{ marginLeft: 4 }}>officiel</span>}</td>
                  <td className="l">{i.symbols.slice(0, 4).map((s) => <a key={s} className="t-tag" onClick={() => go(s, "GP")} style={{ cursor: "pointer" }}>{s}</a>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-dim" style={{ marginTop: 6 }}>Sources : flux officiels de la Fed, de la BCE et de la Banque d&apos;Angleterre ; grande presse internationale via GDELT. L&apos;impact et les actifs concernés sont estimés automatiquement à partir du titre.</p>
        </div>
      )}
    </div>
  )
}

// ─── ELEC ──────────────────────────────────────────────────────────────────
export function ElectionsPanel() {
  const { data: d, error } = useApi<R<typeof getElections>>(`${D}elec`, 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading />
  return (
    <div className="t-pad">
      <div className="t-h">Décisions de banques centrales (2 semaines)</div>
      {d.meetings.length ? (
        <table className="t-table"><tbody>{d.meetings.map((m) => <tr key={m.id}><td className="l">{parisTime(m.at)}</td><td className="l"><b>{m.currency}</b> {m.event}</td><td>{m.forecast ? `prévu ${m.forecast}` : ""}</td><td className="t-muted">{m.previous ? `précédent ${m.previous}` : ""}</td></tr>)}</tbody></table>
      ) : <p className="t-dim">Aucune décision dans les deux prochaines semaines.</p>}
      <div className="t-h" style={{ marginTop: 10 }}>Votes et rendez-vous politiques au calendrier</div>
      {d.votes.length ? (
        <table className="t-table"><tbody>{d.votes.map((m) => <tr key={m.id}><td className="l">{parisTime(m.at)}</td><td className="l"><b>{m.currency}</b> {m.event}</td></tr>)}</tbody></table>
      ) : <p className="t-dim">Aucun vote ni élection au calendrier économique des deux prochaines semaines.</p>}
      <div className="t-h" style={{ marginTop: 10 }}>Élections et politique dans la presse mondiale (3 derniers jours)</div>
      {d.articles.length ? (
        <table className="t-table"><tbody>{d.articles.map((a) => <tr key={a.url}><td className="l t-dim">{a.seendate ? parisTime(Date.parse(a.seendate)) : ""}</td><td className="l" style={{ whiteSpace: "normal" }}><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a> <span className="t-dim">{a.domain}</span></td></tr>)}</tbody></table>
      ) : <p className="t-dim">{d.paused ? "GDELT a demandé de ralentir : les titres reviennent automatiquement dès qu'il accepte de nouveau les requêtes." : d.pressPending ? "Titres en cours de collecte auprès de GDELT, ils s'affichent au prochain rafraîchissement." : "Aucun titre trouvé."}</p>}
      <p className="t-dim" style={{ marginTop: 6 }}>Sources : calendrier ForexFactory, presse mondiale analysée par GDELT. Aucune date n&apos;est saisie à la main.</p>
    </div>
  )
}

// ─── CAL ───────────────────────────────────────────────────────────────────
const CCYS = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNY"]
export function CalendarPanel() {
  const { data: d, error } = useApi<R<typeof getCalendar>>(`${D}calendar`, 600_000)
  const [impact, setImpact] = useState<"high" | "medium" | "all">("medium")
  const [ccy, setCcy] = useState<string>("all")
  const [showReact, setShowReact] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const react = useReactions()
  const rows = useMemo(() => (d?.items ?? []).filter((e) => (impact === "all" || (impact === "high" ? e.impact === "high" : e.impact !== "low")) && (ccy === "all" || e.currency === ccy)), [d, impact, ccy])
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Calendrier de la semaine et de la suivante…" />
  let day = ""
  const now = Date.now()
  // La source gratuite (ForexFactory) ne publie que prévisions et chiffres précédents : la colonne « Réel » n'apparaît que si une donnée existe.
  const hasActual = rows.some((e) => e.actual)
  const cols = hasActual ? 7 : 6
  return (
    <div>
      <div className="t-bar">
        <Tabs value={impact} onChange={setImpact} options={[["high", "Fort impact"], ["medium", "Moyen et fort"], ["all", "Tout"]]} />
        <select value={ccy} onChange={(e) => setCcy(e.target.value)}><option value="all">Toutes devises</option>{CCYS.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="t-btn" data-on={showReact ? "1" : "0"} onClick={() => setShowReact((v) => !v)}>Réaction moyenne</button>
        <span className="t-dim">heure de Paris · source ForexFactory{hasActual ? "" : " (prévisions seulement : le chiffre réel n'est pas fourni, voir ForexFactory ou ton courtier à la publication)"}</span>
      </div>
      {showReact && <ReactionTable r={react.data} error={react.error} />}
      <table className="t-table">
        <thead><tr><th className="l">Heure</th><th className="l">Devise</th><th className="l">Annonce</th>{hasActual && <th>Réel</th>}<th>Prévision</th><th>Précédent</th><th title="Mouvement médian de ton marché principal (US100 pour le dollar, EURUSD pour l'euro, GBPUSD pour la livre) dans l'heure et demie suivant les publications passées. Clique une ligne pour la fiche complète.">Réaction habituelle</th></tr></thead>
        <tbody>
          {rows.map((e) => {
            const dlabel = new Date(e.at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" })
            const head = dlabel !== day
            day = dlabel
            const past = e.at < now
            return (
              <Fragment key={e.id}>
                {head && <tr><td colSpan={cols} className="l t-amber" style={{ background: "var(--x111,#111)", textTransform: "capitalize" }}>{dlabel}</td></tr>}
                <tr style={{ opacity: past ? 0.55 : 1, cursor: releaseKey(e.event, e.currency) ? "pointer" : undefined }} onClick={() => { const k = releaseKey(e.event, e.currency); if (k) setOpen(open === e.id ? null : e.id) }}>
                  <td className="l">{new Date(e.at).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="l"><span style={{ display: "inline-block", width: 6, height: 6, marginRight: 4, background: e.impact === "high" ? "var(--t-down)" : e.impact === "medium" ? "var(--t-alerte,var(--t-amber))" : "var(--x555,#555)" }} />{e.currency}</td>
                  <td className="l" style={{ whiteSpace: "normal" }}>{e.event}</td>
                  {hasActual && <td><b>{e.actual ?? ""}</b></td>}
                  <td>{e.forecast ?? ""}</td>
                  <td className="t-muted">{e.previous ?? ""}</td>
                  <ReactionCell r={react.data} k={releaseKey(e.event, e.currency)} currency={e.currency} />
                </tr>
                {open === e.id && releaseKey(e.event, e.currency) && <tr><td colSpan={cols} className="l" style={{ padding: 0 }}><ReactionSheet r={react.data} k={releaseKey(e.event, e.currency)!} /></td></tr>}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {!rows.length && <div className="t-msg">Aucune annonce avec ces filtres.</div>}
    </div>
  )
}

