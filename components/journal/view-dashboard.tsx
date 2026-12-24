"use client"

import { useMemo, useState } from "react"
import { TrendingDown, TrendingUp } from "lucide-react"
import { propProgress } from "@/lib/terminal/journal-calc"
import { equity, groupBy, insights, SESSIONS, shortDate, summarize, type Row } from "@/lib/journal/analytics"
import type { ViewProps } from "./journal-app"
import { Bars, Card, dateFr, Dot, Empty, LineChart, num, pct, perTrade, pf, plain$, result, rr, tone, usd, useJ, type Trade } from "./ui"
import { CalendarCard } from "./view-periods"
import { TradeDrawer } from "./view-trades"

const TONE = { up: "#45dca4", down: "#ff7f94", warn: "#f5b65f", info: "#7cc0f7" }
/** Couleurs des sessions, dans cet ordre (vérifiées pour les daltoniens sur ce fond). */
const TEINTES = ["#8b6cf0", "#1f9e8f", "#d08a1e", "#d4568f"]

/** Répartition des trades par session : la part est dans l'anneau, le résultat dans la légende. */
function Anneau({ rows }: { rows: Row[] }) {
  const g = useMemo(() => groupBy(rows, (x) => x.session, SESSIONS), [rows]), C = 2 * Math.PI * 58; let fait = 0
  return (
    <div className="j-anneau">
      <svg viewBox="0 0 158 158" role="img" aria-label={g.map((x) => `${x.key} : ${x.n} trades`).join(", ")}>
        <g transform="rotate(-90 79 79)" fill="none" strokeWidth="20">{g.map((x) => { const p = (x.n / rows.length) * C, o = fait; fait += p; return <circle key={x.key} cx="79" cy="79" r="58" stroke={TEINTES[SESSIONS.indexOf(x.key as (typeof SESSIONS)[number])]} strokeDasharray={`${Math.max(0.5, p - (g.length > 1 ? 3 : 0))} ${C}`} strokeDashoffset={-o}><title>{`${x.key} : ${x.n} trades, ${result(x)}`}</title></circle> })}</g>
        <text x="79" y="77" textAnchor="middle" fill="#faf5f2" fontSize="27" fontWeight="600" letterSpacing="-.03em">{rows.length}</text><text x="79" y="96" textAnchor="middle" fill="#cbc1c4" fontSize="12.5">trades</text>
      </svg>
      <ul>{g.map((x) => <li key={x.key}><i style={{ background: TEINTES[SESSIONS.indexOf(x.key as (typeof SESSIONS)[number])] }} /><span>{x.key}</span><b className={tone(x.useR ? x.totalR : x.net)}>{result(x)}</b><small>{x.n} trades · {num(x.winRate, 0)} % gagnants</small></li>)}</ul>
    </div>
  )
}

export function DashboardView({ rows, account, go }: ViewProps & { go: (v: "analyse" | "comptes" | "trades") => void }) {
  const { data } = useJ(), [ouvert, setOuvert] = useState<Trade | null>(null)
  const s = useMemo(() => summarize(rows), [rows])
  const curve = useMemo(() => equity(rows), [rows])
  const daily = useMemo(() => groupBy(rows, (x) => x.date).sort((a, b) => a.key.localeCompare(b.key)).slice(-30), [rows])
  const found = useMemo(() => insights(rows), [rows])
  const cotes = (["long", "short"] as const).map((k) => summarize(rows.filter((x) => x.t.side === k)))
  if (!data.accounts.length) return <Empty>Bienvenue dans ton journal. Commence par créer ton compte prop firm ou ton compte propre dans « Comptes », puis importe tes trades (TradeLocker, MT5, CSV, Atlas) ou ajoute-les à la main.</Empty>
  if (!rows.length) return <Empty>Aucun trade fermé sur cette période. Importe tes trades avec le bouton « Importer », ou choisis « Tout » dans la période.</Empty>
  const ddMax = s.useR ? rr(-(s.maxDDR ?? 0), 1) : usd(-s.maxDD)
  const comptes = (account ? [account] : data.accounts.filter((a) => !a.archived)).filter((a) => a.stages[a.stageIndex])
  return (
    <div className="j-col" style={{ gap: 16 }}>
      <div className="j-tb">
        <div>
          <section className="j-card j-heros">
            <div className="j-solde">
              <span className="j-lb">Résultat net</span>
              <b className={tone(s.net)}>{usd(s.net)}</b>
              <span className="j-sub" style={{ marginTop: 4, fontSize: 13.5 }}>{s.totalR != null ? `${rr(s.totalR, 1)} · ` : ""}{s.n} trade{s.n > 1 ? "s" : ""} · {pct(s.winRate)} gagnants</span>
              <div className="j-flex" style={{ marginTop: "auto", paddingTop: 18 }}><button className="j-btn" onClick={() => go("trades")}>Mes trades</button><button className="j-btn pri" onClick={() => go("analyse")}>Analyse</button></div>
            </div>
            <div className="j-reperes">
              <div><span>Gagné en moyenne par trade</span><b className={tone(s.useR ? s.avgR : s.expectancy)}>{perTrade(s)}</b></div>
              <div><span title="Total gagné divisé par total perdu">Facteur de profit</span><b>{pf(s.useR ? s.profitFactorR : s.profitFactor)}</b></div>
              <div><span>Gain moyen / perte moyenne</span><b title={`${usd(s.avgWin)} contre ${usd(s.avgLoss)}`}>{s.payoff != null ? num(s.payoff) : "—"}</b></div>
              <div><span>Plus grosse baisse</span><b className="j-down">{ddMax}</b></div>
              <div><span>Meilleure et pire série</span><b>{s.bestStreak} gains, {s.worstStreak} pertes</b></div>
              {s.nR < s.n && <div><span>Trades avec stop</span><b>{s.nR} / {s.n}</b></div>}
            </div>
          </section>

          <div className="j-duo">{(["Achats", "Ventes"] as const).map((n, i) => <section key={n} className="j-card"><div><div className="j-lb">{n}</div><div className={`j-big ${tone(cotes[i].useR ? cotes[i].totalR : cotes[i].net)}`} style={{ fontSize: 24, marginTop: 4 }}>{result(cotes[i])}</div><div className="j-sub">{cotes[i].n} trade{cotes[i].n > 1 ? "s" : ""}</div></div>{cotes[i].n > 0 && <span className="j-taux" data-n={i} title="Taux de réussite">{pct(cotes[i].winRate)} gagnants</span>}</section>)}</div>

          <div className="j-row">
            <Card title="Résultat par jour" sub={`${daily.filter((d) => (s.useR ? d.totalR ?? 0 : d.net) > 0).length} jours positifs sur les ${daily.length} dernières séances`} style={{ flex: "3 1 360px" }}>
              <Bars height={190} label="Résultat par jour" items={daily.map((d) => ({ label: d.key, value: s.useR && d.totalR != null ? d.totalR : d.net, title: `${shortDate(d.key)} : ${result(d)} · ${d.n} trades` }))} />
              <div className="j-axe"><span>{shortDate(daily[0].key)}</span>{daily.length > 1 && <span>{shortDate(daily[daily.length - 1].key)}</span>}</div>
            </Card>
            <Card title="Par session" style={{ flex: "2 1 300px" }}><Anneau rows={rows} /></Card>
          </div>

          <Card title="Courbe des résultats" sub={s.useR ? "en R cumulés" : "en $ cumulés"} right={<b className={tone(s.net)} style={{ fontSize: 18 }}>{result(s)}</b>}>
            <LineChart label="Courbe des résultats" series={[{ values: [0, ...curve.map((c) => (s.useR ? c.equityR : c.equity))], color: "#f5b65f", fill: true }]} labels={[shortDate(rows[0].date), shortDate(rows[rows.length - 1].date)]} />
          </Card>
          <Card title="Baisse depuis le plus haut" right={<b className="j-down" style={{ fontSize: 18 }}>{s.useR ? rr(curve.at(-1)?.ddR, 1) : usd(curve.at(-1)?.dd)}</b>}>
            <LineChart label="Drawdown" height={110} zero={false} series={[{ values: [0, ...curve.map((c) => (s.useR ? c.ddR : c.dd))], color: "#ff7f94", fill: true }]} labels={[shortDate(rows[0].date), `au pire ${ddMax}`]} />
          </Card>
        </div>

        <div>
          {comptes.length > 0 && <Card title="Mes comptes" right={<button className="j-btn sm" onClick={() => go("comptes")}>Détail</button>}>
            <div className="j-cartes">
              {comptes.map((a, i) => {
                const p = propProgress(a, data.trades.filter((t) => t.accountId === a.id)), serre = p.marginToFloor < p.stage.size * 0.015
                return (
                  <button key={a.id} className={`j-carte j-coul j-c${[2, 3, 4, 1][i % 4]}`} onClick={() => go("comptes")}>
                    <span className="j-between"><span style={{ fontWeight: 600 }}>{a.label}</span><span className="j-sub">{p.stage.name}</span></span>
                    <b>{plain$(p.balance)}</b>
                    {p.target ? <><span className="j-bar"><span style={{ width: `${p.progressPct ?? 0}%`, background: "#fff" }} /></span><span className="j-kv"><span>Reste à faire</span><span>{plain$(p.remaining)}</span></span></> : <span className="j-kv"><span>Résultat</span><span className={tone(p.pnl)}>{usd(p.pnl)}</span></span>}
                    <span className="j-kv"><span>Marge avant le plancher</span><span className={serre ? "j-down" : ""}>{plain$(p.marginToFloor)}{serre ? " · attention" : ""}</span></span>
                  </button>
                )
              })}
            </div>
          </Card>}

          <Card title="Derniers trades" right={<button className="j-btn sm" onClick={() => go("trades")}>Tout voir</button>}>
            <div className="j-liste">{rows.slice(-6).reverse().map((x) => <button key={x.t.id} onClick={() => setOuvert(x.t as Trade)}><i className={x.t.side === "long" ? "j-up" : "j-down"}>{x.t.side === "long" ? <TrendingUp size={18} /> : <TrendingDown size={18} />}</i><span><b>{x.t.symbol}</b><small>{x.t.side === "long" ? "Achat" : "Vente"} · {dateFr(x.t.closeTime!, true)}</small></span><b className={tone(x.net)}>{x.r != null ? rr(x.r) : usd(x.net)}</b></button>)}</div>
          </Card>

          <Card title="À retenir">
            <div className="j-col" style={{ gap: 13 }}>
              {found.slice(0, 4).map((i) => (
                <div key={i.title} className="j-flex" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                  <span style={{ marginTop: 6 }}><Dot c={TONE[i.tone]} /></span>
                  <div><b style={{ fontSize: 13.5 }}>{i.title}{i.weak ? <span className="j-dim" style={{ fontWeight: 400 }}> · échantillon faible</span> : null}</b><div className="j-note" style={{ marginTop: 2 }}>{i.text}</div></div>
                </div>
              ))}
              {!found.length && <div className="j-note">Pas encore assez de trades pour tirer des constats.</div>}
            </div>
          </Card>
        </div>
      </div>

      <CalendarCard rows={rows} />
      {ouvert && <TradeDrawer t={ouvert} onClose={() => setOuvert(null)} />}
    </div>
  )
}
