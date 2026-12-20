"use client"

import { useMemo } from "react"
import { propProgress } from "@/lib/terminal/journal-calc"
import { equity, groupBy, insights, shortDate, summarize } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Bars, Card, Dot, Empty, Kpi, LineChart, num, pct, pf, plain$, result, rr, tone, usd, useJ } from "./ui"
import { CalendarCard } from "./view-periods"

const TONE = { up: "#2fd48a", down: "#ff6b73", warn: "#f5b546", info: "#5b9dff" }

export function DashboardView({ rows, account, go }: ViewProps & { go: (v: "analyse" | "comptes" | "trades") => void }) {
  const { data } = useJ()
  const s = useMemo(() => summarize(rows), [rows])
  const curve = useMemo(() => equity(rows), [rows])
  const daily = useMemo(() => groupBy(rows, (x) => x.date).sort((a, b) => a.key.localeCompare(b.key)).slice(-30), [rows])
  const found = useMemo(() => insights(rows), [rows])
  const long = summarize(rows.filter((x) => x.t.side === "long")), short = summarize(rows.filter((x) => x.t.side === "short"))
  if (!data.accounts.length) return <Empty>Bienvenue dans ton journal. Commence par créer ton compte prop firm ou ton compte propre dans « Comptes », puis importe tes trades (TradeLocker, MT5, CSV, Atlas) ou ajoute-les à la main.</Empty>
  if (!rows.length) return <Empty>Aucun trade fermé sur cette période. Importe tes trades avec le bouton « Importer », ou choisis « Tout » dans la période.</Empty>
  const ddMax = s.useR ? rr(-(s.maxDDR ?? 0), 1) : usd(-s.maxDD)
  const props = (account ? [account] : data.accounts.filter((a) => !a.archived)).filter((a) => a.stages[a.stageIndex]?.target)
  const mx = Math.max(s.avgWin, -s.avgLoss, 1)
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-kpis">
        <Kpi label="Taux de réussite" value={pct(s.winRate)} sub={`${s.wins} gagnants · ${s.losses} perdants`}>
          <div className="j-bar" style={{ marginTop: 14 }}><div style={{ width: `${s.winRate}%`, background: "var(--up)" }} /><div style={{ flex: 1, background: "var(--down)" }} /></div>
        </Kpi>
        <Kpi label="Gain / perte moyen" value={s.payoff != null ? num(s.payoff) : "—"} sub="ratio gain moyen / perte moyenne">
          <div className="j-kv"><div className="j-bar" style={{ flex: 1, alignSelf: "center" }}><div style={{ width: `${(s.avgWin / mx) * 100}%`, background: "var(--up)" }} /></div><span className="j-up">{usd(s.avgWin)}</span></div>
          <div className="j-kv"><div className="j-bar" style={{ flex: 1, alignSelf: "center" }}><div style={{ width: `${(-s.avgLoss / mx) * 100}%`, background: "var(--down)" }} /></div><span className="j-down">{usd(s.avgLoss)}</span></div>
        </Kpi>
        <Kpi label="Résultat net" value={usd(s.net)} cls={tone(s.net)} sub={`${rr(s.totalR, 1)} · ${s.n} trades`}>
          <div className="j-kv"><span>Achats</span><span className={tone(long.net)}>{result(long)}</span></div>
          <div className="j-kv"><span>Ventes</span><span className={tone(short.net)}>{result(short)}</span></div>
        </Kpi>
        <Kpi label="Espérance" value={s.useR ? rr(s.avgR) : usd(s.expectancy, 2)} cls={tone(s.useR ? s.avgR : s.expectancy)} sub="gagné en moyenne par trade">
          <div className="j-kv"><span>Facteur de profit</span><span>{pf(s.useR ? s.profitFactorR : s.profitFactor)}</span></div>
          <div className="j-kv"><span>Trades avec stop</span><span>{s.nR} / {s.n}</span></div>
        </Kpi>
        <Kpi label="Séries et drawdown" value={`${s.bestStreak} G`} sub="meilleure série gagnante">
          <div className="j-kv"><span>Pire série</span><span className="j-down">{s.worstStreak} P</span></div>
          <div className="j-kv"><span>Drawdown max</span><span className="j-down">{ddMax}</span></div>
        </Kpi>
      </div>

      {props.length > 0 && (
        <div className="j-row">
          {props.map((a) => {
            const p = propProgress(a, data.trades.filter((t) => t.accountId === a.id))
            return (
              <Card key={a.id} title={`${a.label} · ${p.stage.name}`} sub={`objectif ${plain$(p.target)} · plancher ${plain$(p.floor)}`} right={<button className="j-btn sm" onClick={() => go("comptes")}>Détail</button>}>
                <div className="j-between"><b className="mo" style={{ fontSize: 20 }}>{plain$(p.balance)}</b><span className={`mo ${tone(p.pnl)}`}>{usd(p.pnl)}</span></div>
                <div className="j-bar" style={{ height: 6, marginTop: 10 }}><div style={{ width: `${p.progressPct ?? 0}%`, background: p.passed ? "var(--up)" : "var(--blue)" }} /></div>
                <div className="j-kv"><span>Reste à faire</span><span>{plain$(p.remaining)}</span></div>
                <div className="j-kv"><span>Marge avant le plancher</span><span className={p.marginToFloor < p.stage.size * 0.015 ? "j-down" : ""}>{plain$(p.marginToFloor)}</span></div>
              </Card>
            )
          })}
        </div>
      )}

      <div className="j-row">
        <Card title="Courbe des résultats" sub={s.useR ? "en R cumulés" : "en $ cumulés"} style={{ flex: "3 1 460px" }} right={<b className={`mo ${tone(s.net)}`} style={{ fontSize: 18 }}>{result(s)}</b>}>
          <LineChart label="Courbe des résultats" series={[{ values: [0, ...curve.map((c) => (s.useR ? c.equityR : c.equity))], color: (s.useR ? s.totalR ?? 0 : s.net) >= 0 ? "#2fd48a" : "#ff6b73", fill: true }]} labels={[shortDate(rows[0].date), shortDate(rows[rows.length - 1].date)]} />
        </Card>
        <Card title="Drawdown" sub="écart au plus haut" style={{ flex: "2 1 300px" }} right={<b className="mo j-down" style={{ fontSize: 18 }}>{s.useR ? rr(curve.at(-1)?.ddR, 1) : usd(curve.at(-1)?.dd)}</b>}>
          <LineChart label="Drawdown" zero={false} series={[{ values: [0, ...curve.map((c) => (s.useR ? c.ddR : c.dd))], color: "#ff6b73", fill: true }]} labels={[shortDate(rows[0].date), `max ${ddMax}`]} />
        </Card>
      </div>

      <div className="j-row">
        <Card title="Résultat par jour" sub={`${daily.filter((d) => (s.useR ? d.totalR ?? 0 : d.net) > 0).length} / ${daily.length} jours positifs sur les 30 dernières séances`} style={{ flex: "3 1 460px" }}>
          <Bars height={190} label="Résultat par jour" items={daily.map((d) => ({ label: d.key, value: s.useR && d.totalR != null ? d.totalR : d.net, title: `${shortDate(d.key)} : ${result(d)} · ${d.n} trades` }))} />
        </Card>
        <Card title="À retenir" style={{ flex: "2 1 300px" }} right={<button className="j-btn sm" onClick={() => go("analyse")}>Toute l&apos;analyse →</button>}>
          <div className="j-col" style={{ gap: 12 }}>
            {found.slice(0, 4).map((i) => (
              <div key={i.title} className="j-flex" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <span style={{ marginTop: 6 }}><Dot c={TONE[i.tone]} /></span>
                <div><b style={{ fontSize: 13 }}>{i.title}{i.weak ? <span className="j-dim" style={{ fontWeight: 400 }}> · échantillon faible</span> : null}</b><div className="j-note" style={{ marginTop: 2 }}>{i.text}</div></div>
              </div>
            ))}
            {!found.length && <div className="j-note">Pas encore assez de trades pour tirer des constats.</div>}
          </div>
        </Card>
      </div>

      <CalendarCard rows={rows} />
    </div>
  )
}
