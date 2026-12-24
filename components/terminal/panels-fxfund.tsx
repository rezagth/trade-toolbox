"use client"

import { useEffect, useState } from "react"
import type { getBiasBoard, getCurrencyProfile, getEventReactions, getRateSpread, getRatePricing } from "@/lib/terminal/fxfund"
import type { Go } from "./panels-market"
import { FedPathTable } from "./panels-macroadv"
import { Dial, ErrorBox, fmt, fmtSigned, Gauge, Kpi, LineChart, Loading, parisTime, SourceNote, Spark, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const CCYS = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"]
const FLAGS: Record<string, string> = { USD: "🇺🇸", EUR: "🇪🇺", GBP: "🇬🇧", JPY: "🇯🇵", CHF: "🇨🇭", CAD: "🇨🇦", AUD: "🇦🇺", NZD: "🇳🇿" }
/** Symbole dont la devise de base est `ccy` : sert à ouvrir la fiche devise depuis un autre écran. */
export const ccySymbol = (ccy: string) => (ccy === "USD" ? "USDEUR" : `${ccy}USD`)
const bp = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v} pb`)
const pct2 = (v: number | null | undefined, d = 2) => (v == null ? "—" : `${fmt(v, d)} %`)
const toneOf = (t: number) => (t > 0 ? "t-up" : t < 0 ? "t-down" : "t-muted")

// ─── CCY : fiche devise ─────────────────────────────────────────────────────
export function CurrencyPanel({ symbol, go }: { symbol: string; go: Go }) {
  const fromSymbol = /^[A-Z]{6}$/.test(symbol) && CCYS.includes(symbol.slice(0, 3)) ? symbol.slice(0, 3) : "USD"
  const [ccy, setCcy] = useState(fromSymbol)
  useEffect(() => setCcy(fromSymbol), [fromSymbol])
  const { data: d, error } = useApi<R<typeof getCurrencyProfile>>(`${D}ccy?c=${ccy}`, 1_800_000)
  const bar = (
    <div className="t-bar">
      {CCYS.map((c) => <button key={c} className="t-btn" data-on={c === ccy ? "1" : "0"} onClick={() => setCcy(c)}>{FLAGS[c]} {c}</button>)}
    </div>
  )
  if (error) return <div>{bar}<ErrorBox error={error} /></div>
  if (!d) return <div>{bar}<Loading text="Taux, anticipations, inflation, emploi, croissance, banque centrale…" /></div>
  const m = d.macro
  const series = [
    { name: "Taux directeur", color: "var(--xff9e1b,#ff9e1b)", points: d.curves.policy },
    ...(d.curves.y2 ? [{ name: `2 ans (${d.curves.y2.freq})`, color: "var(--x4ea4ff,#4ea4ff)", points: d.curves.y2.obs }] : []),
    ...(d.curves.m3 ? [{ name: `3 mois (${d.curves.m3.freq})`, color: "var(--x00d1c1,#00d1c1)", points: d.curves.m3.obs, dashed: true }] : []),
    ...(d.curves.y10 ? [{ name: `10 ans (${d.curves.y10.freq})`, color: "var(--xd36bff,#d36bff)", points: d.curves.y10.obs, dashed: true }] : []),
  ]
  const pairs = ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "EURJPY", "GBPJPY", "EURCHF", "AUDJPY", "CADJPY", "EURAUD", "GBPAUD", "AUDNZD"].filter((p) => p.includes(ccy))
  return (
    <div>
      {bar}
      <div className="t-pad">
        <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
          <Dial value={50 + d.verdict.score * 50} label={`${d.flag} ${d.ccy} : ${d.verdict.label}`} />
          <div style={{ flex: 1, minWidth: 280 }}>
            <div className="t-h">Points clés pour le {d.ccy}</div>
            {d.points.map((p, i) => (
              <div key={i} style={{ display: "flex", gap: 8, padding: "3px 0", borderBottom: "1px solid var(--t-line)" }}>
                <b className={toneOf(p.tone)} style={{ width: 14 }}>{p.tone > 0 ? "▲" : p.tone < 0 ? "▼" : "•"}</b>
                <span style={{ whiteSpace: "normal" }}>{p.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="t-kpis" style={{ marginTop: 10 }}>
          <Kpi label={`Taux ${d.cb}`} value={pct2(d.bank.policy)} sub={d.lastChange ? `${fmtSigned((d.lastChange.to - d.lastChange.from) * 100, 0)} pb le ${d.lastChange.date}` : undefined} />
          <Kpi label="Anticipations" value={d.bank.bias ?? "—"} cls={d.bank.bias === "hausse" ? "t-up" : d.bank.bias === "baisse" ? "t-down" : ""} sub={d.bank.label} />
          <Kpi label="Taux à 3 mois" value={pct2(d.bank.m3)} sub={d.bank.near != null ? `${bp(d.bank.near)} hors prime habituelle` : d.curves.m3 ? d.curves.m3.source : "non publié"} />
          <Kpi label="Taux à 2 ans" value={pct2(d.bank.y2)} sub={d.bank.y2Chg1m != null ? `${fmtSigned(d.bank.y2Chg1m, 2)} pt sur 1 mois` : "pas de série quotidienne"} cls={tone(d.bank.y2Chg1m)} />
          <Kpi label="Inflation" value={pct2(m?.cpi, 1)} sub={m?.cpiDate ?? undefined} />
          <Kpi label="Taux réel" value={fmtSigned(m?.realRate, 2)} cls={tone(m?.realRate)} />
          <Kpi label="Chômage" value={pct2(m?.unemployment, 1)} sub={m?.uneChg6m != null ? `${fmtSigned(m.uneChg6m, 1)} pt sur 6 mois` : m?.uneDate ?? undefined} />
          <Kpi label="Croissance (PIB)" value={pct2(m?.gdp, 1)} sub={m?.gdpDate ? `sur un an, ${m.gdpDate}` : undefined} />
          <Kpi label="Indicateur avancé" value={fmt(m?.cli, 1)} sub={m?.cliChg3m != null ? `${fmtSigned(m.cliChg3m, 2)} sur 3 mois` : undefined} cls={tone(m?.cliChg3m)} />
          <Kpi label="Balance courante" value={d.currentAccount.length ? `${fmtSigned(d.currentAccount.at(-1)!.value, 1)} % du PIB` : "—"} sub={d.currentAccount.at(-1)?.date.slice(0, 4)} />
          <Kpi label="Dette publique" value={m?.debt != null ? `${fmt(m.debt, 0)} % du PIB` : "—"} sub={m?.debtYear ?? undefined} />
          <Kpi label="COT" value={d.cot != null ? `${fmt(d.cot, 0)}/100` : "—"} sub="spéculateurs acheteurs de la devise" />
        </div>

        {d.official && (
          <>
            <div className="t-h" style={{ marginTop: 10 }}>Chiffres officiels détaillés ({d.official.source})</div>
            <table className="t-table">
              <thead><tr><th className="l">Indicateur</th><th>Dernier</th><th className="l">Période</th><th>Précédent</th><th>Sur 3 publications</th><th className="l">Tendance</th></tr></thead>
              <tbody>{d.official.indicators.map((i) => (
                <tr key={i.key}>
                  <td className="l">{i.label}{i.note ? <span className="t-dim"> · {i.note}</span> : null}</td>
                  <td><b>{i.last != null ? `${fmt(i.last, 1)} %` : "—"}</b></td>
                  <td className="l t-dim">{i.date ?? "indisponible"}</td>
                  <td className="t-muted">{i.prev != null ? `${fmt(i.prev, 1)} %` : "—"}</td>
                  <td className={i.chg3 == null ? "" : i.key === "une" ? tone(-i.chg3) : tone(i.chg3)}>{i.chg3 != null ? `${fmtSigned(i.chg3, 1)} pt` : "—"}</td>
                  <td className="l"><Spark data={i.spark} /></td>
                </tr>
              ))}</tbody>
            </table>
          </>
        )}

        <div className="t-h" style={{ marginTop: 10 }}>Taux directeur et taux de marché</div>
        <LineChart series={series} unitLeft="%" />
        <p className="t-dim">Quand le taux à 2 ans passe nettement au-dessus du taux directeur, le marché anticipe des hausses ; en dessous, des baisses. Sources : {[d.curves.y2?.source, d.curves.m3?.source, "BRI"].filter(Boolean).join(", ")}.</p>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <div className="t-box">
            <div className="t-h">Prochaines annonces ({d.ccy})</div>
            {d.events.length ? (
              <table className="t-table"><tbody>
                {d.events.map((e) => (
                  <tr key={e.id} style={{ opacity: e.at < Date.now() ? 0.55 : 1 }}>
                    <td className="l">{parisTime(e.at)}</td>
                    <td className="l" style={{ whiteSpace: "normal" }}><span className={e.impact === "high" ? "t-down" : "t-amber"}>●</span> {e.event}</td>
                    <td>{e.actual ?? e.forecast ?? ""}</td>
                  </tr>
                ))}
              </tbody></table>
            ) : <div className="t-msg">Aucune annonce importante cette semaine ni la suivante.</div>}
          </div>
          <div className="t-box">
            <div className="t-h">{d.cbName} : derniers communiqués</div>
            {d.feed.length ? d.feed.map((f) => (
              <div key={f.link} style={{ padding: "3px 0", borderBottom: "1px solid var(--t-line)" }}>
                <a href={f.link} target="_blank" rel="noreferrer" className="t-href">{f.title}</a>
                <div className="t-dim">{f.date?.slice(0, 10)} · ton <span className={f.tone.score > 0.15 ? "t-up" : f.tone.score < -0.15 ? "t-down" : ""}>{f.tone.label.toLowerCase()}</span></div>
              </div>
            )) : <div className="t-msg">{d.ccy === "AUD" ? "La RBA bloque les accès automatisés à ses communiqués." : "Aucun communiqué récent."}</div>}
          </div>
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <div className="t-box">
            <div className="t-h">Force relative du {d.ccy}</div>
            <table className="t-table"><tbody>
              {d.strength.map((s) => <tr key={s.period}><td className="l">{s.period}</td><td>{s.rank ? `${s.rank}e / ${s.of}` : "—"}</td><td className={tone(s.score)}>{fmtSigned(s.score, 2)} %</td></tr>)}
            </tbody></table>
          </div>
          <div className="t-box">
            <div className="t-h">Paires à analyser</div>
            <div className="t-row">{pairs.map((p) => <button key={p} className="t-btn" onClick={() => go(p, "SPRD")}>{p}</button>)}</div>
            <p className="t-dim">Ouvre l&apos;écart de taux de la paire face à son prix (SPRD).</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── WIRP : anticipations de taux ───────────────────────────────────────────
export function RatePricingPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getRatePricing>>(`${D}wirp`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Taux directeurs, taux à 3 mois et à 2 ans des 8 banques centrales…" />
  return (
    <div>
      <table className="t-table">
        <thead><tr>
          <th className="l">Banque centrale</th><th>Taux directeur</th><th>3 mois</th><th>2 ans</th><th>Court terme</th><th style={{ width: 90 }}>Probabilité</th><th>Horizon 2 ans</th><th className="l">Lecture</th><th>2 ans sur 1 mois</th><th>Tendance</th><th className="l">Prochaine réunion</th>
        </tr></thead>
        <tbody>
          {d.banks.map((b) => (
            <tr key={b.ccy} data-click="1" onClick={() => go(ccySymbol(b.ccy), "CCY")}>
              <td className="l">{b.flag} <b className="t-amber">{b.cb}</b> <span className="t-dim">{b.ccy}</span></td>
              <td>{pct2(b.policy)}</td>
              <td title={b.m3Date ? `${b.m3Freq}, ${b.m3Date}` : undefined}>{pct2(b.m3)}{b.m3Freq === "mensuel" && <span className="t-dim"> m</span>}</td>
              <td>{pct2(b.y2)}</td>
              <td className={tone(b.near)}>{bp(b.near)}</td>
              <td>{b.prob != null ? <Gauge pct={b.prob * 100} color={(b.near ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)"} /> : "—"}</td>
              <td className={tone(b.far)}>{bp(b.far)}{b.moves != null && <span className="t-dim"> ({fmtSigned(b.moves, 1)})</span>}</td>
              <td className="l" style={{ whiteSpace: "normal" }}><span className={b.bias === "hausse" ? "t-up" : b.bias === "baisse" ? "t-down" : "t-muted"}>{b.label}</span></td>
              <td className={tone(b.y2Chg1m)}>{b.y2Chg1m != null ? `${fmtSigned(b.y2Chg1m * 100, 0)} pb` : "—"}</td>
              <td>{b.y2Spark.length > 5 ? <Spark data={b.y2Spark} /> : "—"}</td>
              <td className="l">{b.next ? <>{parisTime(b.next.at)}<span className="t-dim"> {b.next.forecast ? `prévu ${b.next.forecast}` : ""}</span></> : <span className="t-dim">pas cette semaine ni la suivante</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <FedPathTable />
      <div className="t-pad">
        <p className="t-dim">
          <b>Court terme</b> : taux à 3 mois moins taux directeur, après retrait de la prime habituelle de chaque marché (mesurée quand la banque centrale n&apos;a pas bougé ensuite). Au-delà de 25 pb, un mouvement à la prochaine réunion est presque entièrement anticipé.
          {" "}<b>Horizon 2 ans</b> : taux à 2 ans moins taux directeur, entre parenthèses en nombre de mouvements de 25 pb ; il inclut une prime de terme, à lire comme une tendance.
          {" "}Ce sont des estimations à partir des taux publiés : les contrats à terme sur taux (source des outils professionnels) ne sont pas disponibles gratuitement.
        </p>
        <p className="t-dim">Taux à 2 ans quotidiens : FRED, BCE, Banque d&apos;Angleterre, Trésor japonais, Banque du Canada. Suisse, Australie et Nouvelle-Zélande ne publient pas de taux à 2 ans accessible : taux à 3 mois mensuel de l&apos;OCDE (« m »). Clic sur une ligne : fiche devise.</p>
      </div>
    </div>
  )
}

// ─── SPRD : écart de taux contre prix ───────────────────────────────────────
export function RateSpreadPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data: d, error } = useApi<R<typeof getRateSpread>>(`${D}sprd?s=${encodeURIComponent(symbol)}`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Taux de marché des deux pays et prix de la paire…" />
  const s = d.stats
  const dec = d.quote === "JPY" ? 2 : 4
  return (
    <div className="t-pad">
      <SourceNote source={d.priceSource} />
      <div className="t-kpis">
        <Kpi label={`Écart ${d.tenor} ${d.base} − ${d.quote}`} value={`${fmtSigned(d.spread.last, 2)} pt`} sub={d.spread.date ?? undefined} />
        <Kpi label="Écart sur 1 mois" value={`${fmtSigned(d.spread.chg1m, 2)} pt`} cls={tone(d.spread.chg1m)} />
        <Kpi label="Écart sur 3 mois" value={`${fmtSigned(d.spread.chg3m, 2)} pt`} cls={tone(d.spread.chg3m)} />
        <Kpi label={`${d.symbol} sur 3 mois`} value={`${fmtSigned(d.price.chg3m, 1)} %`} cls={tone(d.price.chg3m)} />
        <Kpi label="Prix justifié par l'écart" value={fmt(s?.fair, dec)} sub={s?.gapPct != null ? `prix actuel ${fmtSigned(s.gapPct, 1)} %` : undefined} />
        <Kpi label="Écart au prix justifié" value={s?.z != null ? `${fmtSigned(s.z, 1)} σ` : "—"} cls={s?.z != null && Math.abs(s.z) > 1.5 ? (s.z > 0 ? "t-down" : "t-up") : ""} sub="en écarts-types" />
        <Kpi label="Corrélation des variations" value={fmt(s?.corrChanges, 2)} sub="sur 20 séances, 1 an" />
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>{d.symbol} (gauche) et écart de taux {d.tenor} (droite, {d.freq})</div>
      <LineChart series={[{ name: d.symbol, color: "var(--xff9e1b,#ff9e1b)", points: d.chart.price }, { name: `Écart ${d.tenor}`, color: "var(--x4ea4ff,#4ea4ff)", points: d.chart.spread, right: true }]} unitRight=" pt" h={220} />
      <div className="t-box" style={{ marginTop: 10 }}>
        <div className="t-h">Lecture</div>
        {d.reading.map((r, i) => <p key={i} style={{ margin: "4px 0", whiteSpace: "normal" }}>{r}</p>)}
      </div>
      <div className="t-grid2" style={{ marginTop: 10 }}>
        {([["base", d.base], ["quote", d.quote]] as const).map(([k, c]) => {
          const p = d.bases[k]
          return (
            <div className="t-box" key={k} data-click="1" onClick={() => go(ccySymbol(c), "CCY")}>
              <div className="t-h">{FLAGS[c]} {c} · anticipations</div>
              <div className="t-kpis">
                <Kpi label="Taux directeur" value={pct2(p.policy)} />
                <Kpi label="2 ans" value={pct2(p.y2)} />
                <Kpi label="Lecture" value={p.bias ?? "—"} sub={p.label} cls={p.bias === "hausse" ? "t-up" : p.bias === "baisse" ? "t-down" : ""} />
              </div>
            </div>
          )
        })}
      </div>
      <p className="t-dim" style={{ marginTop: 6 }}>Quand l&apos;écart de taux monte, la devise de base devient plus rémunératrice et la paire a tendance à suivre. Un prix très éloigné de ce que l&apos;écart justifie se résorbe souvent, mais pas toujours : vérifie la corrélation récente. Sources : {d.source}.</p>
    </div>
  )
}

// ─── BIAS : biais fondamental par paire ─────────────────────────────────────
export function BiasPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getBiasBoard>>(`${D}bias`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Score fondamental des 16 paires (taux, anticipations, inflation, COT, PPA, tendance)…" />
  const j = d.journal
  const line = (label: string, s: NonNullable<typeof j>["aligned"]) => (
    <tr><td className="l">{label}</td><td>{s.n}</td><td>{s.winRate != null ? `${fmt(s.winRate * 100, 0)} %` : "—"}</td><td className={tone(s.total)}>{fmtSigned(s.total, 2)}</td><td className={tone(s.avg)}>{fmtSigned(s.avg, 2)}</td></tr>
  )
  return (
    <div>
      <table className="t-table">
        <thead><tr><th className="l">Paire</th><th style={{ width: 110 }}>Score</th><th className="l">Biais</th><th>Portage</th><th>Anticipations</th><th>Écart 3 mois</th><th>COT</th><th>Tendance 3 mois</th><th className="l">Facteurs principaux</th></tr></thead>
        <tbody>
          {d.rows.map((r) => (
            <tr key={r.pair} data-click="1" onClick={() => go(r.pair, "FXF")}>
              <td className="l"><b className="t-amber">{r.pair}</b></td>
              <td><Gauge pct={50 + r.score * 50} color={r.score >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td>
              <td className={`l ${r.label === "Haussier" ? "t-up" : r.label === "Baissier" ? "t-down" : "t-muted"}`}>{r.label} <span className="t-dim">{fmtSigned(r.score * 100, 0)}</span></td>
              <td className={tone(r.carry)}>{fmtSigned(r.carry, 2)} %</td>
              <td className={tone(r.pricingGap)}>{bp(r.pricingGap)}</td>
              <td className={tone(r.spreadChg3m)}>{r.spreadChg3m != null ? `${fmtSigned(r.spreadChg3m, 2)} pt` : "—"}<span className="t-dim">{r.spreadTenor ? ` ${r.spreadTenor}` : ""}</span></td>
              <td>{r.cot != null ? fmt(r.cot, 0) : "—"}</td>
              <td className={tone(r.momentum3m)}>{fmtSigned(r.momentum3m, 1)} %</td>
              <td className="l" style={{ whiteSpace: "normal" }}>{r.reasons.map((x, i) => <span key={i} className={x.vote > 0 ? "t-up" : x.vote < 0 ? "t-down" : "t-muted"}>{i ? " · " : ""}{x.label} {x.value}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="t-pad">
        <p className="t-dim">Score de −100 (fondamentaux baissiers pour la devise de base) à +100 (haussiers), moyenne des facteurs de FXF : écart et évolution des taux directeurs, taux réels, anticipations de taux, écart de taux de marché sur 3 mois, indicateur avancé, COT, PPA, tendance. Clic : détail dans FXF. Le biais donne la direction de fond, pas l&apos;entrée.</p>
        <div className="t-box" style={{ marginTop: 8 }}>
          <div className="t-h">Tes trades face à l&apos;écart de taux</div>
          {j ? (
            <>
              <table className="t-table">
                <thead><tr><th className="l">Trades</th><th>Nombre</th><th>Réussite</th><th>Total</th><th>Moyenne</th></tr></thead>
                <tbody>
                  {line("Dans le sens de l'écart de taux (3 mois avant l'ouverture)", j.aligned)}
                  {line("À contre-sens", j.against)}
                  {j.flat.n > 0 && line("Écart stable", j.flat)}
                </tbody>
              </table>
              <p className="t-dim">{j.trades} trades forex du journal sur {j.pairs} paire{j.pairs > 1 ? "s" : ""} couverte{j.pairs > 1 ? "s" : ""}. Un achat est « dans le sens » quand l&apos;écart de taux (base − cotation) montait dans les 3 mois précédents, une vente quand il baissait. {j.aligned.n + j.against.n < 20 ? "Moins de 20 trades classés : à confirmer avec plus d'historique." : ""}</p>
            </>
          ) : <div className="t-msg">Aucun trade forex dans le journal pour le moment.</div>}
        </div>
      </div>
    </div>
  )
}

// ─── Réaction aux annonces (utilisée dans le calendrier) ────────────────────
export type Reactions = R<typeof getEventReactions>

export function useReactions() {
  return useApi<Reactions>(`${D}calreact`, 0)
}

/** Marché principal touché par une annonce selon sa devise. */
export const MAIN_FOR: Record<string, string> = { USD: "NAS100", EUR: "EURUSD", GBP: "GBPUSD" }
const SHORT: Record<string, string> = { US500: "US500", NAS100: "US100", US30: "US30", EURUSD: "EURUSD", GBPUSD: "GBPUSD", XAUUSD: "Or" }
type RA = NonNullable<Reactions["releases"][number]["byAsset"][string]>
const pts = (a: RA, pct: number | null) => (pct == null || a.price == null ? null : (pct / 100) * a.price)
const ptsTxt = (sym: string, v: number | null) => (v == null ? "—" : /USD$/.test(sym) && sym !== "XAUUSD" ? `${fmt(v * 10_000, 0)} pips` : `${fmt(v, sym === "XAUUSD" ? 1 : 0)} pts`)

export function ReactionCell({ r, k, currency }: { r: Reactions | null; k: string | null; currency?: string }) {
  if (!k || !r) return <td className="t-dim">{k && !r ? "…" : ""}</td>
  const rel = r.releases.find((x) => x.key === k)
  const sym = MAIN_FOR[currency ?? "USD"] ?? "NAS100"
  const e = rel?.byAsset[sym]
  if (!e) return <td className="t-dim" title="Pas encore assez de publications mesurées">—</td>
  return <td title={`${SHORT[sym]} : ${ptsTxt(sym, pts(e, e.medAbsPct))} en 1 h 30 (médiane sur ${e.n} publications, ${fmt(e.ratio, 1)} fois une heure normale) · clique la ligne pour les 6 marchés`}><b className={(e.ratio ?? 0) >= 4 ? "t-down" : (e.ratio ?? 0) >= 2 ? "t-amber" : ""}>{ptsTxt(sym, pts(e, e.medAbsPct))}</b> <span className="t-dim">{SHORT[sym]} ×{fmt(e.ratio, 1)}</span></td>
}

/** Fiche d'une annonce : réaction de tes 6 marchés sur 1 h 30 et 4 h, et effet de la surprise. */
export function ReactionSheet({ r, k }: { r: Reactions | null; k: string }) {
  const rel = r?.releases.find((x) => x.key === k)
  if (!r) return <Loading text="Deux ans d'historique horaire…" />
  if (!rel) return null
  const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)} %`)
  return (
    <div className="t-sans" style={{ padding: "8px 10px", background: "var(--x0b0b0b,#0b0b0b)", borderLeft: "2px solid var(--t-amber)" }}>
      <div style={{ marginBottom: 6 }}><b>{rel.label}</b> <span className="t-dim">· {rel.count} publication(s) mesurée(s) · {rel.time}</span></div>
      <table className="t-table" style={{ maxWidth: 900 }}>
        <thead><tr><th className="l">Marché</th><th>En 1 h 30 (médiane)</th><th>En 4 h (médiane)</th><th>Face à une heure normale</th><th>Hausse après</th><th title="Calculé sur les publications archivées par le terminal, avec réel et prévision">Si le chiffre bat la prévision</th><th>S&apos;il la manque</th></tr></thead>
        <tbody>{r.assets.map((a) => {
          const e = rel.byAsset[a]
          if (!e) return <tr key={a}><td className="l">{SHORT[a]}</td><td colSpan={6} className="t-dim l">pas assez de données</td></tr>
          const sp = e.surprise
          return (
            <tr key={a}>
              <td className="l"><b>{SHORT[a]}</b></td>
              <td><b>{ptsTxt(a, pts(e, e.medAbsPct))}</b> <span className="t-dim">{fmt(e.medAbsPct, 2)} %</span></td>
              <td>{ptsTxt(a, pts(e, e.medAbs4Pct))}</td>
              <td className={(e.ratio ?? 0) >= 4 ? "t-down" : (e.ratio ?? 0) >= 2 ? "t-amber" : ""}>×{fmt(e.ratio, 1)}</td>
              <td>{pct(e.upShare)}</td>
              <td>{sp.nBeat >= 3 ? <>hausse {pct(sp.upIfBeat)} <span className="t-dim">({sp.nBeat})</span></> : <span className="t-dim">{sp.nBeat} cas</span>}</td>
              <td>{sp.nMiss >= 3 ? <>hausse {pct(sp.upIfMiss)} <span className="t-dim">({sp.nMiss})</span></> : <span className="t-dim">{sp.nMiss} cas</span>}</td>
            </tr>
          )
        })}</tbody>
      </table>
      <p className="t-dim" style={{ fontSize: 11.5, margin: "6px 0 0" }}>Mouvement en valeur absolue depuis l&apos;ouverture de la bougie horaire de l&apos;annonce. L&apos;effet de la surprise se remplit à mesure que le terminal archive les chiffres{r.archiveSince ? ` (archive depuis le ${new Date(r.archiveSince + "T12:00:00Z").toLocaleDateString("fr-FR")})` : ""} : moins de 3 cas, pas de pourcentage.{r.missingKey ? " Sans FRED_API_KEY, les dates passées des statistiques américaines (sauf la Fed) ne sont pas connues : seule l'archive compte." : ""}</p>
    </div>
  )
}

export function ReactionTable({ r, error }: { r: Reactions | null; error: string | null }) {
  if (error) return <ErrorBox error={error} />
  if (!r) return <Loading text="Deux ans d'historique horaire et dates officielles de publication…" />
  return (
    <div className="t-pad">
      <div className="t-h">Réaction moyenne aux annonces américaines</div>
      <table className="t-table">
        <thead><tr><th className="l">Annonce</th><th className="l">Heure</th><th>Publications</th>{r.assets.map((a) => <th key={a}>{a}</th>)}</tr></thead>
        <tbody>
          {r.releases.map((rel) => (
            <tr key={rel.key}>
              <td className="l">{rel.label}</td>
              <td className="l t-dim">{rel.time}</td>
              <td>{rel.count || "—"}</td>
              {r.assets.map((a) => {
                const e = rel.byAsset[a]
                return <td key={a}>{e ? <><b className={(e.ratio ?? 0) >= 4 ? "t-down" : (e.ratio ?? 0) >= 2 ? "t-amber" : ""}>{fmt(e.medAbsPct, 2)} %</b> <span className="t-dim">×{fmt(e.ratio, 1)} · ↑{fmt(e.upShare * 100, 0)} %</span></> : <span className="t-dim">—</span>}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">Mouvement médian en valeur absolue, « ×N » : combien de fois un mouvement horaire habituel, « ↑ » : part des publications suivies d&apos;une hausse. {r.note} Historique horaire : {Object.entries(r.sources).map(([a, s]) => `${a} ${s ?? "indisponible"}`).join(", ")}.{r.missingKey ? " Les dates passées des statistiques américaines viennent de l'API FRED : sans FRED_API_KEY, seules les décisions du FOMC sont mesurées." : ""} Les annonces hors États-Unis n&apos;ont pas d&apos;historique de dates accessible gratuitement.</p>
    </div>
  )
}

