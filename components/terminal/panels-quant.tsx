"use client"

import { useState } from "react"
import type { getQuantStats, getRegression } from "@/lib/terminal/quant-stats"
import type { BotState } from "@/lib/terminal/bot"
import { BACKTEST, BT_PERIODS } from "@/lib/terminal/backtest-verdict"
import { Card, ErrorBox, fmt, fmtSigned, Kpi, LineChart, Loading, Pill, SourceNote, Tabs, tone, useApi } from "./ui"
import type { Go } from "./panels-market"

type Q = Awaited<ReturnType<typeof getQuantStats>>
type H = Awaited<ReturnType<typeof getRegression>>
const pc = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${fmtSigned(v * 100, d)} %`)
const p0 = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${fmt(v * 100, d)} %`)

/** Lecture en une phrase d'un exposant de Hurst ou d'un ratio de variance. */
const persistence = (v: number | null | undefined, mid: number, band: number) =>
  v == null ? "—" : v > mid + band ? "persistant (les mouvements ont tendance à se prolonger)" : v < mid - band ? "antipersistant (les mouvements ont tendance à se corriger)" : "proche d'une marche aléatoire"

export function QuantStatsPanel({ symbol }: { symbol: string }) {
  const { data, error } = useApi<Q>(`/api/terminal/data/qnt?s=${encodeURIComponent(symbol)}`, 0)
  const [per, setPer] = useState<"0" | "1" | "2">("1")
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Calcul sur 10 ans d'historique…" />
  const p = data.periods[+per]
  const vrNote = data.varianceRatios.map((v) => `${v!.q} j : ${fmt(v!.vr, 2)} (z ${fmtSigned(v!.z, 1)})`).join(" · ")
  const sig = data.autocorr.lags.filter((l) => Math.abs(l.rho) > data.autocorr.band)
  const maxCount = Math.max(...data.hist.map((h) => Math.max(h.count, h.normal)), 1)
  return (
    <div>
      <SourceNote source={data.source} />
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between" }}>
          <div><b className="t-amber">{data.symbol}</b> <span className="t-muted">{data.name} · {data.from} → {data.to} · {data.days} séances</span></div>
          <Tabs value={per} options={[["0", "1 an"], ["1", "3 ans"], ["2", "Tout"]]} onChange={setPer} />
        </div>
        {data.warning && <p className="t-dim">{data.warning}</p>}
        <div className="t-h">Distribution des rendements journaliers ({p.label})</div>
        <div className="t-kpis">
          <Kpi label="Rendement annualisé" value={pc(p.annReturn, 1)} cls={tone(p.annReturn)} />
          <Kpi label="Volatilité annualisée" value={p0(p.annVol)} />
          <Kpi label="Rendement / volatilité" value={fmt(p.sharpe, 2)} sub="sans taux sans risque" />
          <Kpi label="Asymétrie" value={fmt(p.skew, 2)} sub={p.skew < -0.3 ? "grosses baisses plus fréquentes" : p.skew > 0.3 ? "grosses hausses plus fréquentes" : "à peu près symétrique"} />
          <Kpi label="Excès de kurtosis" value={fmt(p.kurt, 1)} sub={p.kurt > 1 ? "queues épaisses : les extrêmes sont plus fréquents qu'une loi normale" : "proche d'une loi normale"} />
          <Kpi label="Jours en hausse" value={p0(p.upShare, 0)} />
          <Kpi label="VaR 95 % (1 jour)" value={pc(p.var95)} cls="t-down" sub="1 jour sur 20 fait pire" />
          <Kpi label="VaR 99 %" value={pc(p.var99)} cls="t-down" sub="1 jour sur 100 fait pire" />
          <Kpi label="Perte moyenne au-delà de la VaR 95" value={pc(p.cvar95)} cls="t-down" />
          <Kpi label="Pire / meilleur jour" value={<span><span className="t-down">{pc(p.worst, 1)}</span> / <span className="t-up">{pc(p.best, 1)}</span></span>} />
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <Card title="Histogramme (3 ans)" sub="barres : réel · ligne : loi normale de même volatilité">
            <svg viewBox="0 0 400 120" style={{ width: "100%" }}>
              {data.hist.map((h, i) => {
                const w = 400 / data.hist.length
                return <rect key={i} x={i * w + 0.5} width={w - 1} y={120 - (h.count / maxCount) * 110} height={(h.count / maxCount) * 110} fill={h.x < 0 ? "var(--t-down)" : "var(--t-up)"} opacity={0.55} />
              })}
              <polyline fill="none" stroke="var(--t-amber)" strokeWidth={1.2} points={data.hist.map((h, i) => `${(i + 0.5) * (400 / data.hist.length)},${120 - (h.normal / maxCount) * 110}`).join(" ")} />
            </svg>
            <div className="t-row t-dim" style={{ justifyContent: "space-between", fontSize: 10 }}><span>{fmt(data.hist[0]?.x, 1)} %</span><span>0</span><span>{fmt(data.hist.at(-1)?.x, 1)} %</span></div>
          </Card>
          <Card title="Volatilité réalisée 20 jours" sub={data.vol.rank20 != null ? `rang ${data.vol.rank20} / 100 sur l'historique` : undefined}>
            <div className="t-kpis" style={{ marginBottom: 6 }}>
              <Kpi label="20 jours" value={p0(data.vol.v20)} /><Kpi label="60 jours" value={p0(data.vol.v60)} /><Kpi label="1 an" value={p0(data.vol.v250)} />
            </div>
            <LineChart series={[{ name: "Volatilité 20 j annualisée", color: "#f5a623", points: data.vol.series }]} h={120} unitLeft=" %" />
          </Card>
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <Card title="Perte maximale">
            <table className="t-table"><tbody>
              <tr><td className="l">Plus forte baisse depuis un plus haut</td><td className="t-down">{pc(data.drawdown.max, 1)}</td></tr>
              <tr><td className="l">Période</td><td>{data.drawdown.from} → {data.drawdown.to}</td></tr>
              <tr><td className="l">Plus longue période sous un plus haut</td><td>{data.drawdown.longestDays} séances</td></tr>
              <tr><td className="l">Écart actuel au plus haut</td><td className={tone(data.drawdown.current)}>{pc(data.drawdown.current, 1)}</td></tr>
            </tbody></table>
          </Card>
          <Card title="Dépendance des rendements (3 ans)">
            <table className="t-table"><tbody>
              <tr><td className="l">Exposant de Hurst</td><td>{fmt(data.hurst.y3, 2)}</td><td className="l t-muted">{persistence(data.hurst.y3, 0.55, 0.05)}</td></tr>
              <tr><td className="l">Ratios de variance</td><td colSpan={2} className="l">{vrNote || "—"}</td></tr>
              <tr><td className="l">Autocorrélations significatives</td><td colSpan={2} className="l">{sig.length ? sig.map((l) => `décalage ${l.lag} : ${fmtSigned(l.rho, 3)}`).join(" · ") : `aucune au-delà de ±${fmt(data.autocorr.band, 3)}`}</td></tr>
            </tbody></table>
            <p className="t-dim" style={{ marginTop: 6 }}>Ratio de variance : 1 = marche aléatoire, au-dessus = les mouvements se prolongent, en dessous = ils se corrigent. Un |z| supérieur à 2 rend l&apos;écart à 1 significatif. L&apos;exposant de Hurst calculé par R/S est un peu surestimé sur échantillon court : compare-le entre actifs.</p>
          </Card>
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <Card title="Retour à la moyenne">
            <table className="t-table"><tbody>
              <tr><td className="l">Demi-vie sur 1 an</td><td>{data.meanReversion.halfLife1y != null ? `${fmt(data.meanReversion.halfLife1y, 0)} séances` : "aucune"}</td><td className="t-muted">t {fmt(data.meanReversion.t1y, 1)}</td></tr>
              <tr><td className="l">Demi-vie sur 3 ans</td><td>{data.meanReversion.halfLife3y != null ? `${fmt(data.meanReversion.halfLife3y, 0)} séances` : "aucune"}</td><td className="t-muted">t {fmt(data.meanReversion.t3y, 1)}</td></tr>
              <tr><td className="l">Écart à la moyenne 20 j (z)</td><td className={tone(data.meanReversion.z20)}>{fmtSigned(data.meanReversion.z20, 2)}</td><td /></tr>
              <tr><td className="l">Écart à la moyenne 60 j (z)</td><td className={tone(data.meanReversion.z60)}>{fmtSigned(data.meanReversion.z60, 2)}</td><td /></tr>
            </tbody></table>
            <p className="t-dim" style={{ marginTop: 6 }}>Demi-vie : nombre de séances pour qu&apos;un écart à la moyenne se réduise de moitié (modèle d&apos;Ornstein-Uhlenbeck). Un |t| sous 2 veut dire que l&apos;effet n&apos;est pas distinguable du hasard.</p>
          </Card>
          <Card title="Effets calendaires et sessions">
            <table className="t-table">
              <thead><tr><th className="l">Jour (3 ans)</th><th>Moyenne</th><th>t</th><th>Hausse</th></tr></thead>
              <tbody>{data.weekdays.map((w) => <tr key={w.day}><td className="l">{w.day}</td><td className={tone(w.mean)}>{pc(w.mean, 3)}</td><td className={Math.abs(w.t) >= 2 ? "t-amber" : "t-muted"}>{fmt(w.t, 1)}</td><td>{p0(w.up, 0)}</td></tr>)}</tbody>
            </table>
            {data.sessions && (
              <table className="t-table" style={{ marginTop: 6 }}>
                <thead><tr><th className="l">Session (2 ans)</th><th>Moy. (pb/h)</th><th>Ampl. (pb/h)</th><th>Part de la variance</th></tr></thead>
                <tbody>{data.sessions.map((s) => <tr key={s.session}><td className="l" title={s.hours}>{s.session}</td><td className={tone(s.meanBp)}>{fmtSigned(s.meanBp, 2)}</td><td>{fmt(s.absBp, 1)}</td><td>{p0(s.varShare, 0)}</td></tr>)}</tbody>
              </table>
            )}
            <p className="t-dim" style={{ marginTop: 6 }}>Un |t| d&apos;au moins 2 (en orange) est le seuil usuel ; avec 5 jours testés, un faux positif reste possible.</p>
          </Card>
        </div>
      </div>
    </div>
  )
}

export function RegressionPanel({ symbol }: { symbol: string }) {
  const [factor, setFactor] = useState(symbol === "DXY" ? "US500" : "DXY")
  const [win, setWin] = useState(60)
  const { data, error } = useApi<H>(`/api/terminal/data/hra?s=${encodeURIComponent(symbol)}&f=${encodeURIComponent(factor)}&w=${win}`, 0)
  const bar = (
    <div className="t-row" style={{ gap: 6 }}>
      <span className="t-label">Facteur</span>
      <select className="t-btn" value={factor} onChange={(e) => setFactor(e.target.value)}>
        {(data?.factors ?? ["DXY", "US10Y", "US2Y", "VIX", "US500", "NAS100", "XAUUSD", "USOIL", "EURUSD", "USDJPY", "BTCUSD", "COPPER"]).filter((f) => f !== symbol).map((f) => <option key={f} value={f}>{f}</option>)}
      </select>
      <span className="t-label">Fenêtre glissante</span>
      <Tabs value={String(win)} options={[["20", "20 j"], ["60", "60 j"], ["120", "120 j"], ["250", "1 an"]]} onChange={(v) => setWin(+v)} />
    </div>
  )
  if (error) return <div className="t-pad">{bar}<ErrorBox error={error} /></div>
  if (!data) return <div className="t-pad">{bar}<Loading /></div>
  const unit = data.factorIsRate ? "pour +1 point de taux" : "pour +1 % du facteur"
  return (
    <div className="t-pad">
      {bar}
      <p className="t-muted" style={{ marginTop: 6 }}>Rendements journaliers de <b className="t-amber">{data.symbol}</b> expliqués par {data.factorIsRate ? "la variation" : "les rendements"} de <b>{data.factor}</b> ({data.factorName}), {data.from} → {data.to}.</p>
      <table className="t-table">
        <thead><tr><th className="l">Période</th><th>Bêta</th><th>t</th><th>Corrélation</th><th>R²</th><th>Alpha annualisé</th><th>Séances</th></tr></thead>
        <tbody>
          {[...data.windows, { label: `${data.window} dernières séances`, ...data.recent }].map((w) => (
            <tr key={w.label}><td className="l">{w.label}</td><td>{fmt(w.beta, 3)}</td><td className={Math.abs(w.t) >= 2 ? "t-amber" : "t-muted"}>{fmt(w.t, 1)}</td><td className={tone(w.corr)}>{fmtSigned(w.corr, 2)}</td><td>{p0(w.r2, 0)}</td><td className={tone(w.alphaAnn)}>{pc(w.alphaAnn, 1)}</td><td>{w.n}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">Bêta : variation moyenne de {data.symbol} en % {unit}. R² : part des mouvements de {data.symbol} expliquée par {data.factor}. Alpha : rendement annuel non expliqué par le facteur.</p>
      <div className="t-grid2" style={{ marginTop: 8 }}>
        <Card title={`Corrélation et bêta glissants (${data.window} j)`}>
          <LineChart series={[{ name: "Corrélation", color: "#f5a623", points: data.rolling.map((r) => ({ date: r.date, value: r.corr })) }, { name: "Bêta", color: "#4ea1ff", points: data.rolling.map((r) => ({ date: r.date, value: r.beta })), right: true }]} h={150} zero />
        </Card>
        <Card title="Résidu cumulé" sub="rendement non expliqué par le facteur">
          <LineChart series={[{ name: "Résidu cumulé", color: "#31d17c", points: data.resid }]} h={150} unitLeft=" %" zero />
        </Card>
      </div>
    </div>
  )
}

export function BacktestPanel({ go }: { go: Go }) {
  const { data, error } = useApi<BotState>("/api/terminal/data/bot", 0)
  const [tab, setTab] = useState<"bot" | "crt">("bot")
  const cls = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "t-up" : v < 0 ? "t-down" : "")
  return (
    <div className="t-pad">
      <Tabs value={tab} options={[["bot", "Robot (35 règles)"], ["crt", "Setup CRT/SMC"]]} onChange={setTab} />
      {tab === "crt" ? (
        <>
          <p className="t-muted" style={{ marginTop: 6 }}>Biais Daily → CRT H4 dont la mèche touche un FVG → CISD M15 ; données minute 2019 → novembre 2026, spread compris. Contrôle {BT_PERIODS[0]}, sélection {BT_PERIODS[1]}, validation {BT_PERIODS[2]}.</p>
          <table className="t-table">
            <thead><tr><th className="l">Marché</th><th>Trades</th><th>Gagnants</th><th>R / trade</th>{BT_PERIODS.map((p) => <th key={p}>{p}</th>)}<th>Cible milieu</th><th className="l">Verdict</th></tr></thead>
            <tbody>
              {Object.entries(BACKTEST).map(([m, b]) => (
                <tr key={m} data-click onClick={() => go(m, "QNT")}>
                  <td className="l t-amber">{m}</td><td>{b.opposite.trades}</td><td>{b.opposite.win} %</td><td className={cls(b.opposite.avgR)}>{fmtSigned(b.opposite.avgR, 3)}</td>
                  {b.opposite.periods.map((v, i) => <td key={i} className={cls(v)}>{fmtSigned(v, 2)}</td>)}
                  <td className={cls(b.mid.avgR)}>{fmtSigned(b.mid.avgR, 3)}</td>
                  <td className="l"><Pill tone={b.label === "perdant" ? "down" : b.label === "légèrement perdant" ? "amber" : undefined}>{b.label}</Pill> <span className="t-muted">{b.note}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-dim">Aucun marché ne montre d&apos;avantage net et stable sur les trois périodes : c&apos;est pour cela que le terminal ne détecte plus ce setup en direct.</p>
        </>
      ) : error ? <ErrorBox error={error} /> : !data ? <Loading text="Rejeu des 35 règles…" /> : (
        <>
          <div className="t-kpis" style={{ marginTop: 6 }}>
            <Kpi label="Backtest 2019-2026" value={`${fmtSigned(data.backtest.exp, 3)} R / trade`} sub={`${data.backtest.trades} trades · ${fmt(data.backtest.tradesPerMonth, 1)} par mois · ${fmtSigned(data.backtest.perMonth, 2)} R / mois`} />
            <Kpi label={`Rejeu depuis ${data.replay.from ?? "—"}`} value={`${fmtSigned(data.replay.exp, 3)} R / trade`} cls={cls(data.replay.exp)} sub={`${data.replay.trades} trades · ${data.replay.hit != null ? fmt(data.replay.hit * 100, 0) : "—"} % gagnants`} />
            <Kpi label={`Test réel depuis ${data.start?.date ?? "—"}`} value={`${fmtSigned(data.forward.exp, 3)} R / trade`} cls={cls(data.forward.exp)} sub={`${data.forward.trades} trades clos · total ${fmtSigned(data.forward.total, 1)} R`} />
          </div>
          <table className="t-table" style={{ marginTop: 8 }}>
            <thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Backtest (R)</th><th>Trades</th><th>Rejeu (R)</th><th>Trades</th><th>Écart</th></tr></thead>
            <tbody>
              {data.replay.perRule.map((r, i) => {
                const gap = r.exp != null ? r.exp - r.btExp : null
                return (
                  <tr key={i}>
                    <td className="l t-amber">{r.name}</td><td className="l">{r.label}</td><td className={cls(r.btExp)}>{fmtSigned(r.btExp, 3)}</td><td>{r.btTrades}</td>
                    <td className={cls(r.exp)}>{r.exp != null ? fmtSigned(r.exp, 3) : "—"}</td><td>{r.n}</td><td className={gap != null && r.n >= 10 && gap < -0.1 ? "t-down" : "t-muted"}>{gap != null ? fmtSigned(gap, 3) : "—"}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="t-dim">Écart en rouge : la règle fait nettement moins bien qu&apos;au backtest sur au moins 10 trades rejoués. Le détail des positions et l&apos;exécution sont dans Robot.</p>
        </>
      )}
    </div>
  )
}
