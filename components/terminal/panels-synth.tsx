"use client"

import { useEffect, useState } from "react"
import type { getEventStudy, getHeatmap, getMarketBrief, getSeasonality } from "@/lib/terminal/synth"
import type { getAssetBias } from "@/lib/terminal/bias"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { useTerminal } from "@/lib/terminal/store"
import type { Go } from "./panels-market"
import { Dial, ErrorBox, Flash, fmt, fmtSigned, Gauge, heat, Kpi, Loading, parisTime, Pct, SourceNote, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"

// ─── MKT ───────────────────────────────────────────────────────────────────
/** Une carte par marché suivi : cours, biais combiné, désaccord macro/technique, prochaine annonce forte. */
function MyMarketCard({ symbol, go }: { symbol: string; go: Go }) {
  const { data: b, error } = useApi<R<typeof getAssetBias>>(`${D}abias?s=${encodeURIComponent(symbol)}`, 900_000)
  const cls = !b ? "" : b.score >= 0.2 ? "t-up" : b.score <= -0.2 ? "t-down" : "t-amber"
  const ev = b?.events?.[0]
  return (
    <div className="t-box" data-click onClick={() => go(symbol, "THES")} style={{ cursor: "pointer" }} title="Ouvrir la fiche de biais">
      <div className="t-row" style={{ justifyContent: "space-between" }}><b className="t-amber">{symbol}</b>{b && <span>{fmt(b.price, b.decimals)} <Pct v={b.changePct} /></span>}</div>
      {error ? <div className="t-dim">indisponible</div> : !b ? <div className="t-dim">calcul du biais…</div> : <>
        <div className={cls} style={{ fontWeight: 700 }}>{b.label} <span className="t-dim" style={{ fontWeight: 400 }}>({fmtSigned(b.score * 100, 0)})</span></div>
        {b.conflict && <div className="t-amber" style={{ fontSize: 11 }}>Macro et technique en désaccord</div>}
        <div className="t-dim" style={{ fontSize: 11 }}>{ev ? <>Annonce : <b>{parisTime(ev.at)}</b> {ev.currency} {ev.event}</> : "Pas d'annonce forte sous 72 h"}</div>
      </>}
    </div>
  )
}

function MyMarkets({ go }: { go: Go }) {
  const markets = useTerminal((s) => s.myMarkets)
  const setMarkets = useTerminal((s) => s.setMyMarkets)
  const [edit, setEdit] = useState(false)
  const [text, setText] = useState("")
  const save = () => {
    const list = [...new Set(text.toUpperCase().split(/[\s,;]+/).map((x) => resolveSymbol(x)?.symbol).filter((x): x is string => !!x))].slice(0, 8)
    if (list.length) setMarkets(list)
    setEdit(false)
  }
  return (
    <div style={{ marginBottom: 8 }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <div className="t-h" style={{ margin: 0 }}>Mes marchés</div>
        {edit
          ? <span className="t-row"><input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} style={{ width: 260 }} aria-label="Marchés suivis, séparés par des virgules" /><button className="t-btn" onClick={save}>OK</button></span>
          : <button className="t-btn" onClick={() => { setText(markets.join(", ")); setEdit(true) }} title="Changer les marchés suivis">Modifier</button>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 6, marginTop: 4 }}>
        {markets.map((m) => <MyMarketCard key={m} symbol={m} go={go} />)}
      </div>
    </div>
  )
}

export function MarketBriefPanel({ go }: { go: Go }) {
  const { data: d, error, reload } = useApi<R<typeof getMarketBrief>>(`${D}mkt`, 300_000)
  const preparedAt = d && "preparedAt" in d ? (d as { preparedAt: number }).preparedAt : null
  const stale = preparedAt != null && Date.now() - preparedAt > 15 * 60_000
  // Synthèse ancienne servie tout de suite : le serveur la recalcule, l'écran la recharge 40 s plus tard.
  useEffect(() => {
    if (!stale) return
    const t = setTimeout(reload, 40_000)
    return () => clearTimeout(t)
  }, [stale, d, reload])
  if (error) return <ErrorBox error={error} />
  if (!d) return <div className="t-pad"><MyMarkets go={go} /><Loading text="Synthèse de toutes les sources (jusqu'à une minute la première fois)…" /></div>
  const g = d.gauges
  // Le résumé est préparé à l'avance (jusqu'à 15 min) : les annonces déjà publiées sont retirées ici.
  const upcoming = d.events.filter((e) => e.at > Date.now() - 5 * 60_000)
  const rs = g.risk?.score ?? null, se = g.sentiment?.score ?? null, rec = g.recession?.score ?? null, geo = g.geo ? Math.min(100, g.geo.score) : null
  const riskHint = rs == null ? undefined : rs > 0.25 ? "Appétit pour le risque : indices, AUD et NZD soutenus ; JPY, CHF et or délaissés." : rs < -0.25 ? "Fuite du risque : JPY, CHF et or recherchés ; indices, AUD et NZD sous pression." : "Pas de vent dominant : le biais vient de chaque actif."
  const sentHint = se == null ? undefined : se <= 20 ? "Peur extrême : sur les indices, souvent proche d'un point bas (signal contrariant)." : se >= 80 ? "Avidité extrême : prudence sur les achats d'indices." : "Zone normale : pas de signal."
  const recHint = rec == null ? undefined : rec >= 55 ? "Récession probable : défavorable aux indices et au dollar à terme." : rec >= 30 ? "Risque à surveiller, sans alerte." : "Risque faible : pas d'effet sur le biais."
  const geoHint = geo == null ? undefined : geo >= 60 ? "Tensions fortes : or, CHF et JPY recherchés, pétrole nerveux." : "Pas de tension notable."
  return (
    <div className="t-pad">
      <MyMarkets go={go} />
      {stale && <div className="t-box t-amber" style={{ marginBottom: 6 }}>Synthèse de {new Date(preparedAt!).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })} : mise à jour en cours, elle s&apos;affichera d&apos;elle-même dans moins d&apos;une minute.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 6 }}>
        <Dial value={rs == null ? null : 50 + rs * 50} label={`Sentiment : ${g.risk?.label ?? "—"}`} scale={["fuite", "appétit"]} hint={riskHint} />
        <Dial value={se} label={g.sentiment?.label ?? "Peur / avidité"} scale={["peur", "avidité"]} hint={sentHint} />
        <Dial value={rec} label={`Récession : ${g.recession?.label.toLowerCase() ?? "—"}`} invert scale={["faible", "probable"]} hint={recHint} />
        <Dial value={geo} label={`Géopolitique : ${g.geo?.label.toLowerCase() ?? "—"}`} invert scale={["calme", "tendu"]} hint={geoHint} />
      </div>
      <div className="t-grid2" style={{ marginTop: 8 }}>
        <div className="t-box">
          <div className="t-h">Points clés</div>
          {d.points.map((p, i) => <div key={i} style={{ marginBottom: 3 }}><span className={p.tone === "pos" ? "t-up" : p.tone === "neg" ? "t-down" : "t-amber"}>■</span> {p.text}</div>)}
        </div>
        <div className="t-box">
          <div className="t-h">Annonces à fort impact à venir (36 h)</div>
          {upcoming.length ? upcoming.slice(0, 10).map((e) => <div key={e.id}><b>{parisTime(e.at)}</b> <span className="t-amber">{e.currency}</span> {e.event} {e.forecast && <span className="t-dim">prévu {e.forecast}</span>}</div>) : <div className="t-dim">Aucune.</div>}
          <div className="t-h" style={{ marginTop: 8 }}>Prochaines décisions de taux</div>
          {d.meetings.length ? d.meetings.map((m) => <div key={m.cb}>{m.flag} <b>{m.cb}</b> {parisTime(m.at)} <span className="t-dim">taux actuel {fmt(m.rate, 2)} %</span></div>) : <div className="t-dim">Aucune dans les deux semaines.</div>}
        </div>
      </div>
      <div className="t-h" style={{ marginTop: 8 }}>Marchés</div>
      <div className="t-marches" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 1, background: "var(--t-line)" }}>
        {d.quotes.map((q) => (
          <div key={q.symbol} onClick={() => go(q.symbol, "GP")} style={{ background: heat(q.changePct, 2), padding: 5, cursor: "pointer" }}>
            <div className="t-muted" style={{ fontSize: 10 }}>{q.symbol}{q.source === "demo" && " · sim."}</div>
            <b><Flash v={q.price} d={q.decimals ?? (q.price != null && q.price < 10 ? 5 : 2)} /></b> <Pct v={q.changePct} />
          </div>
        ))}
      </div>
      {d.strength.length > 0 && <>
        <div className="t-h" style={{ marginTop: 8 }}>Force des devises (1 semaine)</div>
        <div className="t-row">{d.strength.map((c) => <span key={c.ccy} className="t-tag"><b className={tone(c.score)}>{c.ccy}</b> {fmtSigned(c.score, 2)} %</span>)}</div>
      </>}
      {d.regime && <p className="t-muted" style={{ marginTop: 8 }}>Régime macro US : <b className="t-amber">{d.regime.name}</b>. {d.regime.text}</p>}
      {"preparedAt" in d && <p className="t-dim">Synthèse calculée à {new Date((d as { preparedAt: number }).preparedAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}, recalculée toutes les 15 minutes.</p>}
      <p className="t-dim">Pour aller plus loin : ECOW (monde), CB (banques centrales), SENT (sentiment), USFIN (liquidité, récession), GEO, NEWS, CAL.</p>
    </div>
  )
}

// ─── IMAP ──────────────────────────────────────────────────────────────────
export function HeatmapPanel({ go }: { go: Go }) {
  const [p, setP] = useState<"d1" | "w1" | "m1" | "m3" | "ytd">("d1")
  const { data: d, error } = useApi<R<typeof getHeatmap>>(`${D}imap`, 300_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Toutes les classes d'actifs…" />
  const scale = { d1: 2, w1: 4, m1: 8, m3: 15, ytd: 25 }[p]
  const demo = d.groups.some((g) => g.items.some((i) => i.demo))
  return (
    <div>
      <div className="t-bar"><Tabs value={p} onChange={setP} options={[["d1", "1 jour"], ["w1", "1 semaine"], ["m1", "1 mois"], ["m3", "3 mois"], ["ytd", "Depuis janvier"]]} /></div>
      {demo && <SourceNote source="demo" />}
      <div className="t-pad">
        {d.groups.map((g) => (
          <div key={g.group}>
            <div className="t-h">{g.group}</div>
            <div className="t-heat" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))" }}>
              {g.items.map((i) => (
                <div key={i.symbol} style={{ background: heat(i[p], scale) }} onClick={() => go(i.symbol, "GP")} title={i.name}>
                  <b>{i.symbol}</b>
                  <span className="t-muted" style={{ fontSize: 10, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{i.name}</span>
                  <span>{i[p] == null ? "—" : `${fmtSigned(i[p], p === "d1" ? 2 : 1)} %`}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <p className="t-dim" style={{ marginTop: 6 }}>Taux : variation du rendement en %, pas du prix de l&apos;obligation.</p>
      </div>
    </div>
  )
}

// ─── EVTS ──────────────────────────────────────────────────────────────────
export function EventStudyPanel({ symbol, go }: { symbol: string; go: Go }) {
  const [k, setK] = useState<"fomc" | "nfp">("fomc")
  const { data: d, error } = useApi<R<typeof getEventStudy>>(`${D}evts?s=${encodeURIComponent(symbol)}&k=${k}`, 3_600_000)
  return (
    <div>
      <div className="t-bar"><Tabs value={k} onChange={setK} options={[["fomc", "Décisions de la Fed"], ["nfp", "Emploi américain"]]} /></div>
      {error ? <ErrorBox error={error} /> : !d ? <Loading /> : (
        <div className="t-pad">
          <SourceNote source={d.source} />
          <div className="t-kpis">
            <Kpi label="Événements analysés" value={d.n} sub={d.label} />
            <Kpi label="Mouvement moyen" value={`${fmtSigned(d.avgMove, 2)} %`} cls={tone(d.avgMove)} />
            <Kpi label="Mouvement absolu moyen" value={`± ${fmt(d.avgAbs, 2)} %`} />
            <Kpi label="Séances en hausse" value={`${fmt(d.up, 0)} %`} />
            <Kpi label="Amplitude ce jour-là" value={d.rangeRatio != null ? `${fmt(d.rangeRatio, 2)}×` : "—"} sub={`la normale (${fmt(d.normalRange, 2)} %)`} cls={(d.rangeRatio ?? 1) > 1.3 ? "t-amber" : ""} />
          </div>
          <div className="t-grid2" style={{ marginTop: 10 }}>
            <div>
              <div className="t-h">Détail</div>
              <table className="t-table">
                <thead><tr><th className="l">Date</th><th>Jour</th><th>Amplitude</th><th>Lendemain</th><th>Semaine</th></tr></thead>
                <tbody>{d.rows.map((r) => <tr key={r.date}><td className="l">{r.date}</td><td className={tone(r.day)}>{fmtSigned(r.day, 2)} %</td><td>{fmt(r.range, 2)} %</td><td className={tone(r.next)}>{fmtSigned(r.next, 2)} %</td><td className={tone(r.week)}>{fmtSigned(r.week, 2)} %</td></tr>)}</tbody>
              </table>
            </div>
            <div>
              <div className="t-h">Plus fortes hausses</div>
              {d.big.up.map((m) => <div key={m.date} className="t-row" style={{ gap: 6 }}><a onClick={() => go(d.symbol, "GP")} style={{ width: 90, cursor: "pointer" }}>{m.date}</a><div style={{ flex: 1 }}><Gauge pct={Math.min(100, Math.abs(m.move) * 10)} color="var(--t-up)" /></div><span className="t-up">{fmtSigned(m.move, 2)} %</span></div>)}
              <div className="t-h" style={{ marginTop: 8 }}>Plus fortes baisses</div>
              {d.big.down.map((m) => <div key={m.date} className="t-row" style={{ gap: 6 }}><span style={{ width: 90 }}>{m.date}</span><div style={{ flex: 1 }}><Gauge pct={Math.min(100, Math.abs(m.move) * 10)} color="var(--t-down)" /></div><span className="t-down">{fmtSigned(m.move, 2)} %</span></div>)}
            </div>
          </div>
          <p className="t-dim" style={{ marginTop: 6 }}>Calculé sur les barres journalières disponibles. Si l&apos;amplitude dépasse nettement la normale, réduis la taille ou évite d&apos;être en position pendant l&apos;annonce.</p>
        </div>
      )}
    </div>
  )
}

// ─── SEAS ──────────────────────────────────────────────────────────────────
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
export function SeasonalityPanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getSeasonality>>(`${D}seas?s=${encodeURIComponent(symbol)}`, 6 * 3_600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading />
  const max = Math.max(0.1, ...d.months.map((m) => Math.abs(m.avg ?? 0)))
  const cur = d.current
  return (
    <div className="t-pad">
      <SourceNote source={d.source} />
      <div className="t-kpis">
        <Kpi label={`Ce mois-ci (${cur.label})`} value={`${fmtSigned(cur.avg, 2)} %`} cls={tone(cur.avg)} sub={`en hausse ${fmt(cur.up, 0)} % des années · ${cur.n} ans`} />
        <Kpi label="Meilleur mois" value={[...d.months].sort((a, b) => (b.avg ?? -99) - (a.avg ?? -99))[0]?.label ?? "—"} />
        <Kpi label="Pire mois" value={[...d.months].sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99))[0]?.label ?? "—"} />
        <Kpi label="Historique" value={`${d.years} ans`} />
      </div>
      <div className="t-h" style={{ marginTop: 10 }}>Rendement moyen par mois</div>
      <table className="t-table">
        <thead><tr><th className="l">Mois</th><th>Moyenne</th><th>Médiane</th><th>% en hausse</th><th style={{ width: 200 }}></th></tr></thead>
        <tbody>{d.months.map((m) => <tr key={m.month} style={m.month === cur.month ? { outline: "1px solid var(--t-amber)" } : undefined}><td className="l">{m.label}</td><td className={tone(m.avg)}>{fmtSigned(m.avg, 2)} %</td><td className={tone(m.median)}>{fmtSigned(m.median, 2)} %</td><td>{fmt(m.up, 0)} %</td><td><Gauge pct={50 + ((m.avg ?? 0) / max) * 50} color={(m.avg ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td></tr>)}</tbody>
      </table>
      <div className="t-h" style={{ marginTop: 10 }}>Année par mois</div>
      <table className="t-table">
        <thead><tr><th className="l">Année</th>{MONTHS.map((m, i) => <th key={i}>{m}</th>)}</tr></thead>
        <tbody>{[...d.grid].reverse().map((y) => <tr key={y.year}><td className="l">{y.year}</td>{y.months.map((v, i) => <td key={i} style={{ background: heat(v, 6), textAlign: "center" }}>{v == null ? "" : fmt(v, 1)}</td>)}</tr>)}</tbody>
      </table>
      <div className="t-grid2" style={{ marginTop: 10 }}>
        <div>
          <div className="t-h">Par jour de la semaine</div>
          {d.dow.map((x) => <div key={x.label} className="t-row" style={{ gap: 6 }}><span style={{ width: 40 }}>{x.label}</span><div style={{ flex: 1 }}><Gauge pct={50 + (x.avg ?? 0) * 100} color={(x.avg ?? 0) >= 0 ? "var(--t-up)" : "var(--t-down)"} /></div><span className={tone(x.avg)} style={{ width: 60, textAlign: "right" }}>{fmtSigned(x.avg, 3)} %</span><span className="t-dim" style={{ width: 50, textAlign: "right" }}>{fmt(x.up, 0)} %↑</span></div>)}
        </div>
        {d.hours.length > 0 && (
          <div>
            <div className="t-h">Par heure (UTC) : amplitude moyenne</div>
            {d.hours.map((h) => <div key={h.hour} className="t-row" style={{ gap: 6 }}><span style={{ width: 40 }}>{String(h.hour).padStart(2, "0")} h</span><div style={{ flex: 1 }}><Gauge pct={Math.min(100, (h.range ?? 0) * 200)} /></div><span style={{ width: 54, textAlign: "right" }}>{fmt(h.range, 3)} %</span><span className={tone(h.avg)} style={{ width: 60, textAlign: "right" }}>{fmtSigned(h.avg, 3)} %</span></div>)}
          </div>
        )}
      </div>
      <p className="t-dim" style={{ marginTop: 6 }}>La saisonnalité est une tendance statistique, pas une règle : à utiliser comme filtre en plus de l&apos;analyse technique, jamais seule. L&apos;heure aide à choisir quand trader (amplitude) et quand éviter.</p>
    </div>
  )
}
