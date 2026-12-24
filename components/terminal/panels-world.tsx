"use client"

import { useState } from "react"
import type { getBreadth, getCentralBanks, getLiquidity, getRecession, getSentiment, getSurprise, getTopic, getVol, getWorld } from "@/lib/terminal/world"
import type { getStatus } from "@/lib/terminal/sources"
import type { Go } from "./panels-market"
import { ago, Dial, ErrorBox, fmt, fmtSigned, Gauge, Kpi, LineChart, Loading, parisTime, Spark, StatusDot, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"

function Wrap<T>({ url, refresh = 3_600_000, wait = "Chargement…", children }: { url: string; refresh?: number; wait?: string; children: (d: T) => React.ReactNode }) {
  const { data, error } = useApi<T>(url, refresh)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text={wait} />
  return <>{children(data)}</>
}

// ─── ECOW ──────────────────────────────────────────────────────────────────
export function WorldEcoPanel({ go }: { go: Go }) {
  return (
    <Wrap<R<typeof getWorld>> url={`${D}world`} wait="BRI, OCDE, BCE, Banque mondiale… (jusqu'à 45 s la première fois)">
      {(d) => {
        const ranked = [...d.rows].filter((r) => r.realRate != null).sort((a, b) => b.realRate! - a.realRate!)
        return (
          <div className="t-pad">
            <table className="t-table">
              <thead><tr><th className="l">Économie</th><th>Taux directeur</th><th>Δ 6 mois</th><th>Inflation</th><th>Δ 3 mois</th><th>Taux réel</th><th>Chômage</th><th>PIB a/a</th><th>Indicateur avancé</th><th>Tendance</th><th>Dette / PIB</th></tr></thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.ccy} data-click="1" onClick={() => r.ccy !== "USD" && r.ccy !== "CNY" && go(r.ccy === "JPY" || r.ccy === "CHF" || r.ccy === "CAD" ? `USD${r.ccy}` : `${r.ccy}USD`, "FXF")}>
                    <td className="l">{r.flag} <b>{r.ccy}</b> <span className="t-muted">{r.name}</span> <span className="t-dim">{r.cb}</span></td>
                    <td className="t-amber">{fmt(r.rate, 2)} %</td>
                    <td className={r.rate6m == null ? "" : r.rate6m < 0 ? "t-up" : r.rate6m > 0 ? "t-down" : "t-dim"}>{r.rate6m ? fmtSigned(r.rate6m, 2) : r.rate6m === 0 ? "=" : "—"}</td>
                    <td title={r.cpiDate ?? ""}>{fmt(r.cpi, 1)} % <span className={r.cpiDate && Date.now() - Date.parse(`${r.cpiDate}-15`) > 120 * 86_400_000 ? "t-amber" : "t-dim"}>{r.cpiDate?.slice(2)}</span></td>
                    <td className={r.cpiChg3m == null ? "" : r.cpiChg3m > 0 ? "t-down" : "t-up"}>{fmtSigned(r.cpiChg3m, 1)}</td>
                    <td className={tone(r.realRate)}>{fmtSigned(r.realRate, 2)}</td>
                    <td title={r.uneDate ?? ""}>{fmt(r.unemployment, 1)} %{r.uneChg6m != null && <span className={r.uneChg6m > 0.2 ? "t-down" : "t-dim"}> {fmtSigned(r.uneChg6m, 1)}</span>}</td>
                    <td className={tone(r.gdp)}>{fmtSigned(r.gdp, 1)} %</td>
                    <td className={r.cliChg3m == null ? "" : r.cliChg3m > 0 ? "t-up" : "t-down"}>{fmt(r.cli, 1)} <span className="t-dim">{fmtSigned(r.cliChg3m, 2)}</span></td>
                    <td style={{ width: 70 }}><Spark data={r.cliSpark} w={64} /></td>
                    <td className="t-muted">{r.debt != null ? `${fmt(r.debt, 0)} % (${r.debtYear})` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="t-grid2" style={{ marginTop: 10 }}>
              <div className="t-box">
                <div className="t-h">Taux réels (taux directeur − inflation)</div>
                {ranked.map((r) => (
                  <div key={r.ccy} className="t-row" style={{ gap: 6 }}>
                    <span style={{ width: 40 }}>{r.ccy}</span>
                    <div style={{ flex: 1 }}><Gauge pct={50 + (r.realRate! * 10)} color={r.realRate! >= 0 ? "var(--t-up)" : "var(--t-down)"} /></div>
                    <b className={tone(r.realRate)} style={{ width: 54, textAlign: "right" }}>{fmtSigned(r.realRate, 2)}</b>
                  </div>
                ))}
                <p className="t-dim">Un taux réel élevé attire les capitaux vers la devise ; un taux réel négatif l&apos;affaiblit à moyen terme.</p>
              </div>
              <div className="t-box">
                <div className="t-h">Lecture</div>
                <ul className="t-md" style={{ margin: 0 }}>
                  {ranked[0] && <li>Devise la mieux rémunérée en termes réels : <b>{ranked[0].ccy}</b> ({fmtSigned(ranked[0].realRate, 2)} pt).</li>}
                  {ranked.at(-1) && <li>La moins bien rémunérée : <b>{ranked.at(-1)!.ccy}</b> ({fmtSigned(ranked.at(-1)!.realRate, 2)} pt) : candidate au financement des stratégies de portage.</li>}
                  {d.rows.filter((r) => (r.rate6m ?? 0) < 0).length > 0 && <li>Banques en phase de baisse de taux : {d.rows.filter((r) => (r.rate6m ?? 0) < 0).map((r) => r.cb).join(", ")}.</li>}
                  {d.rows.filter((r) => (r.rate6m ?? 0) > 0).length > 0 && <li>Banques en phase de hausse : {d.rows.filter((r) => (r.rate6m ?? 0) > 0).map((r) => r.cb).join(", ")}.</li>}
                  {d.rows.filter((r) => (r.cliChg3m ?? 0) > 0).length > 0 && <li>Économies qui accélèrent (indicateur avancé en hausse) : {d.rows.filter((r) => (r.cliChg3m ?? 0) > 0).map((r) => r.ccy).join(", ")}.</li>}
                </ul>
              </div>
            </div>
            <p className="t-dim" style={{ marginTop: 6 }}>Sources : BRI et FRED (taux directeurs), OCDE (inflation, chômage, PIB, indicateur avancé), BCE (zone euro), Banque mondiale (dette). Date en orange : dernier chiffre publié par la source vieux de plus de 4 mois ; une série arrêtée depuis plus d&apos;un an est masquée. Clique une ligne pour ouvrir les fondamentaux de la paire.</p>
          </div>
        )
      }}
    </Wrap>
  )
}

// ─── CB ────────────────────────────────────────────────────────────────────
export function CentralBanksPanel() {
  const [tab, setTab] = useState<"banks" | "fed" | "diff" | "feed">("banks")
  return (
    <Wrap<R<typeof getCentralBanks>> url={`${D}cb`} wait="Taux, calendrier et communiqués des banques centrales…">
      {(d) => (
        <div>
          <div className="t-bar"><Tabs value={tab} onChange={setTab} options={[["banks", "Banques centrales"], ["fed", "Trajectoire de la Fed"], ["diff", "Communiqué du FOMC"], ["feed", "Communiqués et discours"]]} /></div>
          <div className="t-pad">
            {tab === "banks" && (
              <table className="t-table">
                <thead><tr><th className="l">Banque</th><th>Taux</th><th>Dernier mouvement</th><th>Prochaine décision</th><th>Ton récent</th></tr></thead>
                <tbody>
                  {d.banks.map((b) => (
                    <tr key={b.ccy}>
                      <td className="l">{b.flag} <b>{b.cb}</b> <span className="t-muted">{b.cbName}</span></td>
                      <td className="t-amber">{fmt(b.rate, 2)} %</td>
                      <td>{b.lastChange ? <><span className={b.lastChange.to < b.lastChange.from ? "t-up" : "t-down"}>{b.lastChange.to < b.lastChange.from ? "Baisse" : "Hausse"} {fmt(Math.abs(b.lastChange.to - b.lastChange.from) * 100, 0)} pb</span> <span className="t-dim">{b.lastChange.date}</span></> : <span className="t-dim">aucun sur la période</span>}</td>
                      <td>{b.next ? <><b>{parisTime(b.next.at)}</b>{b.next.forecast && <span className="t-muted"> prévu {b.next.forecast}</span>}</> : <span className="t-dim">pas dans les 2 semaines</span>}</td>
                      <td>{b.tone ? <span className={b.tone.label === "Faucon" ? "t-down" : b.tone.label === "Colombe" ? "t-up" : "t-muted"}>{b.tone.label} <span className="t-dim">({b.items} textes)</span></span> : <span className="t-dim">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {tab === "fed" && (
              <div>
                <div className="t-kpis" style={{ marginBottom: 8 }}>
                  <Kpi label="Taux effectif des Fed funds" value={`${fmt(d.fedPath.policy, 2)} %`} />
                  {d.fedPath.points.map((p) => <Kpi key={p.label} label={`Taux attendu dans ${p.label}`} value={`${fmt(p.endRate, 2)} %`} sub={<span className={p.changeBp < 0 ? "t-up" : p.changeBp > 0 ? "t-down" : ""}>{p.changeBp > 0 ? "+" : ""}{p.changeBp} pb · {p.cuts25 > 0 ? `${fmt(p.cuts25, 1)} baisse(s) de 25 pb` : p.cuts25 < 0 ? `${fmt(-p.cuts25, 1)} hausse(s)` : "statu quo"}</span>} />)}
                </div>
                <p className="t-muted">Estimation déduite des taux des bons du Trésor (3 mois à 2 ans) comparés au taux actuel de la Fed : si le marché paie moins que le taux actuel, il anticipe des baisses. C&apos;est une approximation (primes de terme, effet de la demande de bons) : les contrats à terme sur les Fed funds donnent une mesure plus précise mais ne sont pas disponibles gratuitement.</p>
              </div>
            )}
            {tab === "diff" && (d.diff ? (
              <div>
                <div className="t-row" style={{ marginBottom: 6 }}>
                  <span>Comparaison de <a href={d.diff.previous.link} target="_blank" rel="noreferrer">{d.diff.previous.date?.slice(0, 10)}</a> à <a href={d.diff.current.link} target="_blank" rel="noreferrer">{d.diff.current.date?.slice(0, 10)}</a></span>
                  <span>Ton : <b>{d.diff.tonePrev.label}</b> → <b className={d.diff.toneNow.score > d.diff.tonePrev.score ? "t-down" : d.diff.toneNow.score < d.diff.tonePrev.score ? "t-up" : ""}>{d.diff.toneNow.label}</b> <span className="t-dim">({fmtSigned(d.diff.tonePrev.score, 2)} → {fmtSigned(d.diff.toneNow.score, 2)})</span></span>
                </div>
                <div className="t-box" style={{ lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                  {d.diff.segments.map((s, i) => s.type === "same" ? <span key={i}>{s.text} </span> : s.type === "add" ? <ins key={i} style={{ background: "var(--x0d2a18,#0d2a18)", color: "var(--t-up)", textDecoration: "none" }}>{s.text} </ins> : <del key={i} style={{ background: "var(--x2a0d0d,#2a0d0d)", color: "var(--t-down)" }}>{s.text} </del>)}
                </div>
                <p className="t-dim">En vert les mots ajoutés, en rouge les mots retirés. Les marchés réagissent souvent plus aux changements de formulation qu&apos;à la décision elle-même.</p>
              </div>
            ) : <div className="t-msg">Les deux derniers communiqués du FOMC n&apos;ont pas pu être lus pour l&apos;instant.</div>)}
            {tab === "feed" && (
              <table className="t-table">
                <tbody>
                  {d.feed.map((f, i) => (
                    <tr key={i}>
                      <td className="l t-dim" style={{ width: 120 }}>{f.date ? parisTime(Date.parse(f.date)) : ""}</td>
                      <td className="l"><span className="t-tag">{f.cb}</span><span className="t-tag">{f.kind}</span></td>
                      <td className="l" style={{ whiteSpace: "normal" }}><a href={f.link} target="_blank" rel="noreferrer">{f.title}</a></td>
                      <td className={f.tone.label === "Faucon" ? "t-down" : f.tone.label === "Colombe" ? "t-up" : "t-dim"}>{f.tone.hawk + f.tone.dove ? f.tone.label : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </Wrap>
  )
}

// ─── INFL / LAB / GROW / HOUS / CRED ───────────────────────────────────────
const COLORS = ["var(--xff9e1b,#ff9e1b)", "var(--x4ea4ff,#4ea4ff)", "var(--x31d17c,#31d17c)", "var(--xc58cff,#c58cff)"]
export function TopicPanel({ topic }: { topic: string }) {
  return (
    <Wrap<R<typeof getTopic>> url={`${D}topic?t=${topic}`} wait="Séries FRED…">
      {(d) => (
        <div className="t-pad">
          <LineChart series={d.chart.map((c, i) => ({ name: `${c!.label} (${c!.unit})`, color: COLORS[i], points: c!.points }))} />
          <table className="t-table" style={{ marginTop: 8 }}>
            <thead><tr><th className="l">Indicateur</th><th>Dernier</th><th>Précédent</th><th>Il y a 1 an</th><th>Date</th><th>2 ans</th></tr></thead>
            <tbody>
              {d.rows.map((i) => (
                <tr key={i.id}>
                  <td className="l">{i.label} <span className="t-dim">{i.id}</span></td>
                  <td className={i.tone > 0 ? "t-up" : i.tone < 0 ? "t-down" : ""}>{i.value == null ? <span className="t-dim">indisponible</span> : `${fmt(i.value, i.decimals ?? 2)} ${i.unit}`}</td>
                  <td className="t-muted">{fmt(i.prev, i.decimals ?? 2)}</td>
                  <td className="t-muted">{fmt(i.yearAgo, i.decimals ?? 2)}</td>
                  <td className="t-dim">{i.date}</td>
                  <td style={{ width: 90 }}><Spark data={i.spark} color="var(--t-amber)" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-dim" style={{ marginTop: 6 }}>Source : FRED. Vert ou rouge : évolution favorable ou défavorable à l&apos;économie et aux actifs risqués.</p>
        </div>
      )}
    </Wrap>
  )
}

// ─── LIQ ───────────────────────────────────────────────────────────────────
export function LiquidityPanel() {
  return (
    <Wrap<R<typeof getLiquidity>> url={`${D}liq`} wait="Bilan de la Fed, compte du Trésor, prises en pension…">
      {(d) => {
        const c = d.components
        return (
          <div className="t-pad">
            <div className="t-kpis">
              <Kpi label="Liquidité nette" value={`${fmt(d.net, 0)} Md$`} sub={d.date} cls="t-amber" />
              <Kpi label="Sur 4 semaines" value={`${fmtSigned(d.ch4w, 0)} Md$`} cls={tone(d.ch4w)} />
              <Kpi label="Sur 13 semaines" value={`${fmtSigned(d.ch13w, 0)} Md$`} cls={tone(d.ch13w)} />
              <Kpi label="Sur 1 an" value={`${fmtSigned(d.ch52w, 0)} Md$`} cls={tone(d.ch52w)} />
              <Kpi label="Corrélation avec le S&P 500" value={fmt(d.corrSpx, 2)} sub="variations hebdo, 2 ans" />
              <Kpi label="Avec le Nasdaq 100" value={fmt(d.corrNas, 2)} />
            </div>
            <div className="t-h" style={{ marginTop: 10 }}>Liquidité nette et S&P 500 (3 ans)</div>
            <LineChart series={[{ name: "Liquidité nette (Md$)", color: "var(--xff9e1b,#ff9e1b)", points: d.chart.net }, { name: "S&P 500", color: "var(--x4ea4ff,#4ea4ff)", points: d.chart.spx, right: true }]} />
            <table className="t-table" style={{ marginTop: 8 }}>
              <thead><tr><th className="l">Composante</th><th>Niveau</th><th>Sur 13 semaines</th><th className="l">Effet sur la liquidité</th></tr></thead>
              <tbody>
                <tr><td className="l">Bilan de la Fed (WALCL)</td><td>{fmt(c.balance, 0)} Md$</td><td className={tone(c.balance13w)}>{fmtSigned(c.balance13w, 0)}</td><td className="l t-muted">la réduction du bilan retire de la liquidité</td></tr>
                <tr><td className="l">Compte du Trésor à la Fed (TGA)</td><td>{fmt(c.tga, 0)} Md$</td><td className={tone(c.tga13w == null ? null : -c.tga13w)}>{fmtSigned(c.tga13w, 0)}</td><td className="l t-muted">quand le Trésor remplit son compte, il retire de la liquidité</td></tr>
                <tr><td className="l">Prises en pension inversées (RRP)</td><td>{fmt(c.rrp, 0)} Md$</td><td className={tone(c.rrp13w == null ? null : -c.rrp13w)}>{fmtSigned(c.rrp13w, 0)}</td><td className="l t-muted">l&apos;argent qui sort de la RRP revient dans le marché</td></tr>
                <tr><td className="l">Réserves des banques</td><td>{fmt(c.reserves, 0)} Md$</td><td></td><td className="l t-muted">sous ~3 000 Md$, risque de tensions sur le financement</td></tr>
                <tr><td className="l">Masse monétaire M2</td><td>{fmtSigned(c.m2yoy, 1)} % a/a</td><td></td><td className="l t-muted">croissance de la monnaie en circulation</td></tr>
              </tbody>
            </table>
            <p className="t-dim" style={{ marginTop: 6 }}>Liquidité nette = bilan de la Fed − compte du Trésor − prises en pension inversées. Quand elle monte, les actifs risqués (actions, crypto) sont généralement soutenus ; quand elle baisse, ils perdent un appui. Source : FRED.</p>
          </div>
        )
      }}
    </Wrap>
  )
}

// ─── REC ───────────────────────────────────────────────────────────────────
export function RecessionPanel() {
  return (
    <Wrap<R<typeof getRecession>> url={`${D}rec`} wait="Signaux avancés…">
      {(d) => (
        <div className="t-pad">
          <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
            <Dial value={d.score} label={d.label} invert />
            <div className="t-kpis" style={{ flex: 1 }}>
              <Kpi label="Probabilité de récession à 12 mois" value={d.probability != null ? `${fmt(d.probability * 100, 0)} %` : "—"} sub="modèle de la Fed de New York (pente 10 ans − 3 mois)" cls={d.probability != null && d.probability > 0.3 ? "t-down" : "t-up"} />
              <Kpi label="Signaux en alerte" value={d.signals.filter((s) => s.status === "alert").length} sub={`sur ${d.signals.length}`} cls="t-down" />
              <Kpi label="Signaux à surveiller" value={d.signals.filter((s) => s.status === "warn").length} cls="t-amber" />
            </div>
          </div>
          <table className="t-table" style={{ marginTop: 8 }}>
            <tbody>
              {d.signals.map((s) => (
                <tr key={s.label}>
                  <td className="l"><StatusDot s={s.status} />{s.label}</td>
                  <td><b>{s.value}</b></td>
                  <td className="l t-muted" style={{ whiteSpace: "normal" }}>{s.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="t-h" style={{ marginTop: 10 }}>Pente 10 ans − 3 mois et règle de Sahm (8 ans)</div>
          <LineChart zero series={[{ name: "Pente 10 ans − 3 mois (pt)", color: "var(--xff9e1b,#ff9e1b)", points: d.chart.spread }, { name: "Règle de Sahm (pt)", color: "var(--xff5252,#ff5252)", points: d.chart.sahm, right: true }]} />
        </div>
      )}
    </Wrap>
  )
}

// ─── SURP ──────────────────────────────────────────────────────────────────
export function SurprisePanel() {
  return (
    <Wrap<R<typeof getSurprise>> url={`${D}surp`} wait="Derniers chiffres…">
      {(d) => (
        <div className="t-pad">
          <div className="t-row" style={{ marginBottom: 8 }}>
            <span className="t-muted">Indice de surprise US</span>
            <b className={`t-big ${tone(d.us)}`}>{fmtSigned(d.us, 2)}</b>
            <span className="t-muted">{d.us == null ? "" : d.us > 0.3 ? "les chiffres sortent au-dessus de leur tendance : économie plus forte que prévu" : d.us < -0.3 ? "les chiffres déçoivent : économie plus faible que prévu" : "chiffres conformes à leur tendance"}</span>
          </div>
          <table className="t-table">
            <thead><tr><th className="l">Indicateur US</th><th>Dernière publication</th><th>Écart à la tendance</th><th style={{ width: 160 }}></th></tr></thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td className="l">{r.label} <span className="t-dim">{r.id}</span></td>
                  <td className="t-dim">{r.date}</td>
                  <td className={tone(r.signed)}>{fmtSigned(r.signed, 2)} σ</td>
                  <td><Gauge pct={50 + (r.signed ?? 0) * 16} color={(r.signed ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="t-h" style={{ marginTop: 10 }}>Autres économies (OCDE)</div>
          <table className="t-table">
            <thead><tr><th className="l">Économie</th><th>Inflation (σ)</th><th>Emploi (σ)</th></tr></thead>
            <tbody>
              {d.countries.map((c) => <tr key={c.ccy}><td className="l">{c.flag} {c.ccy} <span className="t-muted">{c.name}</span></td><td className={tone(c.inflation == null ? null : -c.inflation)}>{fmtSigned(c.inflation, 2)}</td><td className={tone(c.unemployment)}>{fmtSigned(c.unemployment, 2)}</td></tr>)}
            </tbody>
          </table>
          <p className="t-dim" style={{ marginTop: 6 }}>{d.note} Positif = meilleur que la tendance (pour l&apos;inflation : plus élevée que la tendance, ce qui pousse les banques centrales à durcir).</p>
        </div>
      )}
    </Wrap>
  )
}

// ─── VOL ───────────────────────────────────────────────────────────────────
export function VolPanel() {
  return (
    <Wrap<R<typeof getVol>> url={`${D}vol`} wait="Indices de volatilité…">
      {(d) => (
        <div className="t-pad">
          <div className="t-kpis">
            <Kpi label="VIX / VIX 3 mois" value={fmt(d.termStructure.ratio, 2)} sub={d.termStructure.state} cls={d.termStructure.ratio != null && d.termStructure.ratio > 1 ? "t-down" : "t-up"} />
            <Kpi label="Volatilité réalisée 20 j" value={`${fmt(d.realized.rv20, 1)} %`} />
            <Kpi label="Volatilité réalisée 60 j" value={`${fmt(d.realized.rv60, 1)} %`} />
            <Kpi label="Prime de volatilité" value={fmtSigned(d.realized.premium, 1)} sub="VIX − réalisée 20 j : positive = protection chère" />
          </div>
          <table className="t-table" style={{ marginTop: 8 }}>
            <thead><tr><th className="l">Indice</th><th>Niveau</th><th>Sur 5 jours</th><th>Rang sur 1 an</th><th>6 mois</th></tr></thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td className="l">{r.label} <span className="t-dim">{r.id}</span></td>
                  <td className="t-amber">{fmt(r.value, 2)}</td>
                  <td className={tone(r.ch5d == null ? null : -r.ch5d)}>{fmtSigned(r.ch5d, 2)}</td>
                  <td>{r.pct1y != null ? <span className={r.pct1y > 80 ? "t-down" : r.pct1y < 20 ? "t-up" : ""}>{fmt(r.pct1y, 0)} %</span> : "—"}</td>
                  <td style={{ width: 90 }}><Spark data={r.spark} color="var(--t-amber)" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="t-h" style={{ marginTop: 10 }}>VIX et VIX 3 mois (2 ans)</div>
          <LineChart series={[{ name: "VIX", color: "var(--xff5252,#ff5252)", points: d.chart.vix }, { name: "VIX 3 mois", color: "var(--x4ea4ff,#4ea4ff)", points: d.chart.vix3m, dashed: true }]} />
          <p className="t-dim">Quand le VIX passe au-dessus du VIX 3 mois (structure inversée), le marché craint les jours qui viennent plus que les mois suivants : typique des phases de stress. Source : FRED (Cboe).</p>
        </div>
      )}
    </Wrap>
  )
}

// ─── SENT ──────────────────────────────────────────────────────────────────
export function SentimentPanel() {
  return (
    <Wrap<R<typeof getSentiment>> url={`${D}sent`} wait="Calcul de l'indice…">
      {(d) => (
        <div className="t-pad">
          {d.demo && <div className="t-demo">Une partie des cours est simulée : l&apos;indice est indicatif.</div>}
          <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
            <Dial value={d.score} label={d.label} />
            <div style={{ flex: 1 }}>
              {d.components.map((c) => (
                <div key={c.label} className="t-row" style={{ gap: 6, marginBottom: 3 }}>
                  <span style={{ width: 290 }} className="t-muted">{c.label}</span>
                  <div style={{ flex: 1 }}><Gauge pct={c.score} color={c.score >= 60 ? "var(--t-up)" : c.score <= 40 ? "var(--t-down)" : "var(--t-amber)"} /></div>
                  <b style={{ width: 32, textAlign: "right" }}>{fmt(c.score, 0)}</b>
                  <span className="t-dim" style={{ width: 70, textAlign: "right" }}>{c.detail}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="t-dim" style={{ marginTop: 8 }}>Chaque composante est le rang de la valeur actuelle sur un an (0 = peur maximale, 100 = avidité maximale). Les extrêmes sont souvent contrariants : la peur extrême coïncide fréquemment avec des points bas, l&apos;avidité extrême avec des sommets.</p>
        </div>
      )}
    </Wrap>
  )
}

// ─── BRDT ──────────────────────────────────────────────────────────────────
export function BreadthPanel() {
  return (
    <Wrap<R<typeof getBreadth>> url={`${D}breadth`} wait="Analyse des grandes valeurs US…">
      {(d) => (
        <div className="t-pad">
          {d.demo && <div className="t-demo">Une partie des cours est simulée : résultats indicatifs.</div>}
          <div className="t-kpis">
            <Kpi label="Au-dessus de la MM50" value={`${fmt(d.above50, 0)} %`} cls={d.above50 >= 60 ? "t-up" : d.above50 <= 40 ? "t-down" : ""} />
            <Kpi label="Au-dessus de la MM200" value={`${fmt(d.above200, 0)} %`} cls={d.above200 >= 60 ? "t-up" : d.above200 <= 40 ? "t-down" : ""} />
            <Kpi label="Hausses / baisses du jour" value={`${d.advancers} / ${d.decliners}`} />
            <Kpi label="Près du plus haut 52 sem." value={`${fmt(d.nearHigh, 0)} %`} />
            <Kpi label="En tendance haussière" value={`${fmt(d.uptrend, 0)} %`} />
            <Kpi label="Surachat / survente" value={`${fmt(d.overbought, 0)} % / ${fmt(d.oversold, 0)} %`} />
          </div>
          <div className="t-h" style={{ marginTop: 10 }}>Par secteur</div>
          <table className="t-table">
            <thead><tr><th className="l">Secteur</th><th>Valeurs</th><th>&gt; MM50</th><th>&gt; MM200</th><th>Perf. 1 mois moyenne</th></tr></thead>
            <tbody>
              {d.bySector.map((s) => <tr key={s.sector}><td className="l">{s.sector}</td><td className="t-dim">{s.n}</td><td className={s.above50 >= 60 ? "t-up" : s.above50 <= 40 ? "t-down" : ""}>{fmt(s.above50, 0)} %</td><td>{fmt(s.above200, 0)} %</td><td className={tone(s.avg1m)}>{fmtSigned(s.avg1m, 1)} %</td></tr>)}
            </tbody>
          </table>
          <p className="t-dim" style={{ marginTop: 6 }}>Univers : {d.total} grandes valeurs US. Une hausse d&apos;indice portée par peu de valeurs (largeur faible) est fragile ; une largeur qui se dégrade alors que l&apos;indice monte est un signal d&apos;alerte classique.</p>
        </div>
      )}
    </Wrap>
  )
}

// ─── STAT ──────────────────────────────────────────────────────────────────
export function StatusPanel() {
  return (
    <Wrap<R<typeof getStatus>> url={`${D}status`} refresh={60_000}>
      {(rows) => (
        <div className="t-pad">
          <table className="t-table">
            <thead><tr><th className="l">Source</th><th className="l">Données</th><th>Dernière mise à jour</th><th>Éléments en cache</th><th className="l">État</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="l"><b>{r.label}</b> <span className="t-dim">{r.site}</span></td>
                  <td className="l t-muted" style={{ whiteSpace: "normal" }}>{r.what}</td>
                  <td>{r.at ? ago(new Date(r.at).toISOString()) : "—"}</td>
                  <td className="t-dim">{r.items || ""}</td>
                  <td className="l" style={{ whiteSpace: "normal" }}>
                    <StatusDot s={r.state === "à jour" ? "ok" : r.state.startsWith("en panne") || r.state === "clé manquante" ? "alert" : "warn"} />{r.state}
                    {r.missingKey && r.key && <span className="t-dim"> (variable {r.key})</span>}
                    {r.error && <div className="t-dim">{r.error}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-dim" style={{ marginTop: 6 }}>Toutes les sources sont gratuites. Les données sont gardées en base : si une source tombe, la dernière valeur connue reste servie. « Pas encore utilisée » : aucune fonction ne l&apos;a encore appelée depuis le démarrage.</p>
        </div>
      )}
    </Wrap>
  )
}
