"use client"

import type { BotState } from "@/lib/terminal/bot"
import { GROUP_REF } from "@/lib/terminal/bot-calc"
import { ErrorBox, fmt, fmtSigned, Kpi, Loading, tone, useApi } from "./ui"
import { ExecSection } from "./panels-exec"

type T = BotState["open"][number]
const frDate = (d: string | null | undefined) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—")
const pct = (v: number | null) => (v == null ? "—" : `${fmt(v * 100, 0)} %`)
const r2 = (v: number | null) => (v == null ? "—" : `${fmtSigned(v, 2)} R`)
const px = (v: number) => (Math.abs(v) >= 100 ? fmt(v, 2) : Math.abs(v) >= 10 ? fmt(v, 3) : fmt(v, 5))

function TradeRows({ rows, kind }: { rows: T[]; kind: "signal" | "open" | "closed" }) {
  return (
    <table className="t-table">
      <thead>
        <tr>
          <th className="l">Marché</th><th className="l">Règle</th><th>Sens</th><th>Entrée</th><th>Prix d&apos;entrée</th><th>Stop</th>
          {kind === "closed" ? <><th>Sortie</th><th>Prix de sortie</th><th>Résultat</th></> : <><th>Résultat latent</th><th className="l">Sortie prévue</th></>}
        </tr>
      </thead>
      <tbody>
        {rows.map((t, i) => (
          <tr key={`${t.market}-${t.label}-${t.entryDate}-${i}`}>
            <td className="l"><b className="t-amber">{t.name}</b></td>
            <td className="l">{t.label}</td>
            <td className={t.dir === 1 ? "t-up" : "t-down"}>{t.dir === 1 ? "Achat" : "Vente"}</td>
            <td>{frDate(t.entryDate)}</td>
            <td>{px(t.entry)}</td>
            <td>{px(t.stop)}</td>
            {kind === "closed"
              ? <><td>{frDate(t.exitDate)}</td><td>{t.exit != null ? px(t.exit) : "—"}</td><td className={tone(t.r)}>{r2(t.r)}</td></>
              : <><td className={tone(t.r)}>{kind === "signal" ? "—" : r2(t.r)}</td><td className="l t-dim" style={{ whiteSpace: "normal" }}>{t.exitHint}{t.daysLeft != null ? ` (encore ${t.daysLeft} j)` : ""}</td></>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function BotPanel() {
  const { data: d, error } = useApi<BotState>("/api/terminal/data/bot", 600_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Calcul des 35 règles sur 14 marchés…" />
  const bt = d.backtest
  const fw = d.forward
  const rp = d.replay
  const down = d.markets.filter((m) => m.error)
  return (
    <div className="t-pad">
      <ExecSection />
      <div className="t-box" style={{ marginBottom: 8 }}>
        <b>Test sans argent du robot de swing</b> : 35 règles de retour à la moyenne sur 14 marchés, calculées chaque soir après la clôture de 17 h (heure de New York) sur les vrais prix.
        Le code est le même que celui du backtest. Repères recalculés le 15/12/2026 avec des journées coupées à 17 h (New York) toute l&apos;année, comme ici : ≈ +0,085 R par trade et ≈ 2,75 R par mois sur 2019–2026 (les anciens repères, +0,094 R, étaient un peu flattés par une erreur d&apos;heure l&apos;été).
        Test commencé le <b>{frDate(d.start?.date)}</b> ; dernier jour clôturé : <b>{frDate(d.asOf)}</b>.
        {" "}Aucun ordre n&apos;est passé : le robot note ce qu&apos;il aurait fait.
      </div>

      <div className="t-kpis">
        <Kpi label="Trades clôturés depuis le début" value={fw.trades} sub={`attendu ≈ ${fmt(bt.tradesPerMonth, 0)} par mois`} />
        <Kpi label="Gagnants" value={pct(fw.hit)} sub="backtest ≈ 70 %" />
        <Kpi label="Espérance par trade" value={r2(fw.exp)} cls={tone(fw.exp)} sub={`backtest ${r2(bt.exp)}`} />
        <Kpi label="Total" value={r2(fw.total)} cls={tone(fw.total)} sub={`à 1 % par trade : ${fmtSigned(fw.total, 1)} %`} />
        <Kpi label={`Ce mois-ci (${d.month.month})`} value={r2(d.month.realizedR)} cls={d.month.paused ? "t-down" : tone(d.month.realizedR)} sub={d.month.paused ? "PAUSE : −3 % atteint, plus d'entrée ce mois" : "pause à −3 R"} />
        <Kpi label="Positions ouvertes" value={d.open.length} sub={d.skipped ? `${d.skipped} signal(aux) ignoré(s) par la pause` : undefined} />
      </div>

      {fw.trades < 30 && (
        <div className="t-box" style={{ borderColor: "var(--t-amber)", margin: "8px 0" }}>
          Le test vient de commencer. Comptez 2 à 3 mois (environ 60 à 100 trades) avant de juger : avec une espérance de {fmtSigned(bt.exp, 2)} R par trade, quelques dizaines de trades ne suffisent pas à distinguer un avantage réel de la chance.
          Signal d&apos;alarme à surveiller : une espérance négative après 100 trades, ou des gagnants nettement sous 60 %.
        </div>
      )}

      <div className="t-h">Forex contre indices et métaux (la question à trancher à la fin du test)</div>
      <table className="t-table">
        <thead><tr><th className="l">Groupe</th><th>Trades</th><th>Gagnants</th><th>Espérance</th><th>Total</th><th>Rejeu : espérance</th><th>Backtest 2010-18 (jamais vu)</th><th>Backtest 2019-26</th></tr></thead>
        <tbody>
          {(["forex", "autres"] as const).map((g) => {
            const f = d.forwardByGroup[g], r = d.replay.byGroup[g], ref = GROUP_REF[g]
            return (
              <tr key={g}>
                <td className="l"><b className="t-amber">{ref.label}</b></td>
                <td>{f.trades}</td><td>{pct(f.hit)}</td><td className={tone(f.exp)}>{r2(f.exp)}</td><td className={tone(f.total)}>{r2(f.total)}</td>
                <td className={tone(r.exp)}>{r2(r.exp)}</td><td className={tone(ref.unseen)}>{r2(ref.unseen)}</td><td className={tone(ref.recent)}>{r2(ref.recent)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="t-dim">
        Sur 2010-2018, années que leur sélection n&apos;avait jamais vues, les règles forex perdaient et les autres gagnaient ; sur 2019-2026, période où les règles ont été choisies, les deux gagnent.
        Si le forex reste nettement sous les autres pendant le test, le robot réduit (sans forex) est le choix le plus sûr : même rendement par unité de risque sur 17 ans, pire baisse deux fois plus petite.
      </p>

      <div className="t-h">Signaux de ce soir ({frDate(d.asOf)}) : entrée à la clôture</div>
      {d.signals.length ? <TradeRows rows={d.signals} kind="signal" /> : <div className="t-msg">Aucun nouveau signal ce soir.</div>}

      <div className="t-h">Positions virtuelles ouvertes</div>
      {d.open.length ? <TradeRows rows={d.open} kind="open" /> : <div className="t-msg">Aucune position ouverte.</div>}

      <div className="t-h">Trades clôturés depuis le début du test</div>
      {d.closed.length ? <TradeRows rows={d.closed.slice(0, 60)} kind="closed" /> : <div className="t-msg">Aucun trade clôturé pour l&apos;instant.</div>}

      <div className="t-h">Rejeu des 35 règles sur les prix disponibles (depuis le {frDate(rp.from)})</div>
      <p className="t-dim">
        Même code, prix Yahoo (contrats à terme et comptant) au lieu des CFD du backtest. Ces mois étaient déjà dans le backtest :
        le rejeu vérifie que les données et le code se comportent comme prévu, il ne prouve pas l&apos;avantage. Seul le test depuis le {frDate(d.start?.date)} est neuf.
      </p>
      <div className="t-kpis">
        <Kpi label="Trades" value={rp.trades} sub={`${rp.months} mois`} />
        <Kpi label="Gagnants" value={pct(rp.hit)} />
        <Kpi label="Espérance" value={r2(rp.exp)} cls={tone(rp.exp)} sub={`backtest ${r2(bt.exp)}`} />
        <Kpi label="Par mois" value={r2(rp.perMonth)} cls={tone(rp.perMonth)} sub={`backtest ${r2(bt.perMonth)} (sans la pause)`} />
        <Kpi label="Mois positifs" value={pct(rp.positiveMonths)} />
      </div>
      <table className="t-table">
        <thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Trades (rejeu)</th><th>Gagnants</th><th>Espérance (rejeu)</th><th>Espérance (backtest)</th><th>Trades (backtest)</th></tr></thead>
        <tbody>
          {rp.perRule.map((r, i) => (
            <tr key={i}>
              <td className="l">{r.name}</td>
              <td className="l">{r.label}</td>
              <td>{r.n}</td>
              <td>{pct(r.hit)}</td>
              <td className={tone(r.exp)}>{r2(r.exp)}</td>
              <td className="t-dim">{r2(r.btExp)}</td>
              <td className="t-dim">{r.btTrades}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="t-h">Données et contrôle</div>
      <table className="t-table">
        <thead><tr><th className="l">Marché</th><th>Dernier jour</th><th>Clôture</th><th>Jours d&apos;historique</th><th className="l">Remarque</th></tr></thead>
        <tbody>
          {d.markets.map((m) => (
            <tr key={m.key}>
              <td className="l">{m.name}</td>
              <td>{frDate(m.lastDate)}</td>
              <td>{m.lastClose != null ? px(m.lastClose) : "—"}</td>
              <td>{m.days}</td>
              <td className={`l ${m.error ? "t-down" : "t-dim"}`} style={{ whiteSpace: "normal" }}>{m.error ?? m.approx ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim">
        {d.snapshots} soir(s) figé(s) : chaque soir, les signaux sont enregistrés tels quels ; s&apos;ils disparaissaient ensuite du calcul (prix corrigés), l&apos;écart serait signalé ici.
        {d.mismatches.length ? <b className="t-down"> {d.mismatches.length} écart(s) : {d.mismatches.slice(0, 5).map((x) => `${x.market} ${x.rule} (${x.date})`).join(", ")}.</b> : " Aucun écart."}
        {down.length ? <b className="t-down"> {down.length} marché(s) indisponible(s) ce soir : leurs règles sont suspendues.</b> : null}
      </p>
      <p className="t-dim">
        Règles du backtest reprises telles quelles : risque de 1 % par trade (0,5 % conseillé au début en réel), stop 2 ou 3 ATR(10) touché en journée, spread et financement de nuit comptés,
        plus aucune nouvelle entrée dans un mois où les trades clôturés font −3 %. Ce suivi ne passe aucun ordre réel ; l&apos;exécution démo, en haut, passe des ordres fictifs sur le compte démo. Rien ici ne constitue un conseil en investissement.
      </p>
    </div>
  )
}
