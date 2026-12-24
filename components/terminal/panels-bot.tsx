"use client"

import type { BotState } from "@/lib/terminal/bot"
import { GROUP_REF } from "@/lib/terminal/bot-calc"
import type { getCryptoPaper } from "@/lib/terminal/crypto-paper"
import { DECISION, decisionFor, RISK_PCT } from "@/lib/terminal/exec-calc"
import type { StocksPaperState } from "@/lib/terminal/stocks-paper"
import type { getMonthlyReport } from "@/lib/terminal/exec"
import type { ShadowReport } from "@/lib/terminal/shadow"
import { ErrorBox, fmt, fmtSigned, Kpi, Loading, tone, useApi } from "./ui"
import { ExecSection } from "./panels-exec"
import { StocksExec } from "./panels-stocks-exec"
import { InvestorSheet } from "./panels-investor"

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

const VERDICT: Record<string, [string, string]> = {
  attendre: ["Trop tôt pour juger", "t-dim"], continuer: ["Continuer le test (zone d'incertitude)", "t-amber"],
  arrêter: ["Arrêter : le robot ne se comporte pas comme en backtest", "t-down"], "réel possible": ["Passage en réel envisageable (petit risque)", "t-up"],
}

/** Seuils de décision fixés le 15/12/2026, avant tout résultat (simulation des trades du backtest corrigé). */
function DecisionBox({ trades, exp }: { trades: number; exp: number | null }) {
  const d = decisionFor(trades, exp)
  const [label, cls] = VERDICT[d.verdict]
  return (
    <div className="t-box" style={{ borderColor: "var(--t-amber)", margin: "8px 0" }}>
      <b>Règle de décision, écrite avant les résultats</b> : <b className={cls}>{label}</b> ({trades} trades clôturés, espérance {r2(exp)}).
      <table className="t-table" style={{ marginTop: 4 }}>
        <thead><tr><th>Après</th><th>Arrêter si l&apos;espérance est sous</th><th>Réel envisageable si elle dépasse</th><th className="l">Entre les deux</th></tr></thead>
        <tbody>{DECISION.map((x) => <tr key={x.n} className={x.n === d.n && d.verdict !== "attendre" ? "t-amber" : undefined}><td>{x.n} trades</td><td>{r2(x.stop)}</td><td>{r2(x.go)}</td><td className="l t-dim">continuer le test</td></tr>)}</tbody>
      </table>
      <p className="t-dim" style={{ margin: "4px 0 0" }}>Le hasard pèse lourd : même si le robot vaut vraiment ≈ +0,085 R par trade, il a 17 % de chances d&apos;être négatif après 100 trades, et un robot sans aucun avantage dépasse +0,05 R une fois sur trois. Après 100 trades, le verdict le plus probable est donc « continuer » ; une décision nette demande en général 200 à 300 trades (6 à 9 mois).</p>
    </div>
  )
}

type CP = Awaited<ReturnType<typeof getCryptoPaper>>

/** Suivi sur papier de la tendance crypto (aucun ordre). */
function CryptoPaperBox() {
  const { data: c, error } = useApi<CP>("/api/terminal/data/cpaper", 1_800_000)
  return (
    <div className="t-box" style={{ margin: "8px 0" }}>
      <b>Piste à l&apos;essai, sur papier : tendance crypto</b> (recherche v14, la seule nouvelle piste qui tenait après 2021, mais ≈ trois fois moins forte que le robot). On détient BTC ou ETH quand sa moyenne 10 jours est au-dessus de la moyenne 50 jours, sinon on est dehors ; 0,10 % de frais par mouvement. <b>Aucun ordre n&apos;est passé.</b>
      {error ? <p className="t-down">Données crypto indisponibles : {error}</p> : !c ? <p className="t-dim">Chargement…</p> : (
        <>
          <table className="t-table" style={{ marginTop: 4 }}>
            <thead><tr><th className="l">Pièce</th><th>Dernière clôture</th><th className="l">Position de la règle</th><th>Depuis</th></tr></thead>
            <tbody>{c.coins.map((x) => <tr key={x.key}><td className="l t-amber">{x.key}</td><td>{x.close == null ? "—" : fmt(x.close, 2)}</td><td className={`l ${x.held ? "t-up" : "t-dim"}`}>{x.held ? "détenu" : "dehors"}</td><td>{frDate(x.since)}</td></tr>)}</tbody>
          </table>
          <p className="t-dim" style={{ margin: "4px 0 0" }}>Suivi commencé le {frDate(c.start)} ; {c.basket.days} jour(s) comptés. Panier : <b className={tone(c.basket.total)}>{fmtSigned(c.basket.total * 100, 1)} %</b>, pire baisse {fmt(c.basket.maxDD * 100, 1)} %. À revoir avec le robot à la fin du test.</p>
        </>
      )}
    </div>
  )
}

type MR = Awaited<ReturnType<typeof getMonthlyReport>>
const eur = (v: number) => `${fmtSigned(v, 2)} €`

function reportText(m: MR) {
  const L = [`Rapport du test démo — du ${frDate(m.start)} au ${frDate(m.asOf)}`, `Modèle : ${m.total.trades} trades, ${r2(m.total.exp)} par trade, total ${r2(m.total.total)}.`,
    `Règle de décision : ${VERDICT[m.decision.verdict][0]}.`, `Réel face au modèle : ${m.live.compared ? `${r2(m.live.live)} contre ${r2(m.live.model)} par trade (écart ${r2(m.live.gap)})` : "aucun trade fermé"}.`, "",
    "Mois | Trades modèle | R/trade | Total | Gagnants | Trades réels | Écart réel−modèle | Écart de prix | Frais | Cumul | Pire baisse"]
  for (const r of m.rows) L.push(`${r.month} | ${r.model.n} | ${r2(r.model.exp)} | ${r2(r.model.total)} | ${pct(r.model.hit)} | ${r.live.n} | ${r2(r.live.gap)} | ${r2(r.slipR)} | ${eur(r.fees.total)} | ${r2(r.cumR)} | ${fmt(r.ddR, 1)} R`)
  return L.join("\n")
}

/** Rapport mensuel du test démo, au format d'un comité de risque. */
function MonthlyReportBox() {
  const { data: m, error } = useApi<MR>("/api/terminal/data/botreport", 1_800_000)
  if (error) return <div className="t-box t-down" style={{ margin: "8px 0" }}>Rapport mensuel : {error}</div>
  if (!m) return null
  return (
    <div className="t-box" style={{ margin: "8px 0" }}>
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b>Rapport mensuel du test démo</b>
        <button className="t-btn" onClick={() => navigator.clipboard?.writeText(reportText(m))}>Copier le rapport</button>
      </div>
      {!m.rows.length ? <p className="t-dim">Aucun mois complet pour l&apos;instant : le premier rapport se remplira avec les premiers trades fermés.</p> : (
        <table className="t-table" style={{ marginTop: 4 }}>
          <thead><tr><th className="l">Mois</th><th>Trades modèle</th><th>R/trade</th><th>Total</th><th>Gagnants</th><th>Trades réels</th><th>Écart réel − modèle</th><th>Écart de prix</th><th>Frais réels</th><th>Cumul</th><th>Pire baisse</th></tr></thead>
          <tbody>{m.rows.map((r) => <tr key={r.month}><td className="l t-amber">{r.month}</td><td>{r.model.n}</td><td className={tone(r.model.exp)}>{r2(r.model.exp)}</td><td className={tone(r.model.total)}>{r2(r.model.total)}</td><td>{pct(r.model.hit)}</td><td>{r.live.n}</td><td className={tone(r.live.gap)}>{r2(r.live.gap)}</td><td className={tone(r.slipR == null ? null : -r.slipR)}>{r2(r.slipR)}</td><td className={tone(r.fees.total)}>{eur(r.fees.total)}</td><td className={tone(r.cumR)}>{r2(r.cumR)}</td><td>{fmt(r.ddR, 1)} R</td></tr>)}</tbody>
        </table>
      )}
      {m.txError && <p className="t-dim">Frais indisponibles : {m.txError}</p>}
    </div>
  )
}

/** Contrôle de la source de prix : mêmes règles recalculées sur les prix Capital.com, sans ordre. */
function ShadowBox() {
  const { data: s, error } = useApi<ShadowReport | null>("/api/terminal/data/shadow", 1_800_000)
  if (error) return <div className="t-box t-down" style={{ margin: "8px 0" }}>Contrôle de la source de prix : {error}</div>
  const c = s?.compare
  const building = s?.markets.filter((m) => m.error) ?? []
  return (
    <div className="t-box" style={{ margin: "8px 0" }}>
      <b>Contrôle de la source de prix</b> : le robot calcule sur les prix de Yahoo mais exécute chez Capital.com. Ici, les mêmes règles sont recalculées chaque soir sur les prix de Capital.com, sans aucun ordre, pour mesurer si les deux sources donnent les mêmes entrées.
      {!s ? <p className="t-dim">Premier calcul au prochain passage de la tâche planifiée (environ une heure pour constituer l&apos;historique).</p> : (
        <>
          <p style={{ margin: "4px 0" }}>
            Entrées depuis le {frDate(c!.from)} : <b>{c!.common}</b> communes, {c!.yahoo - c!.common} seulement avec Yahoo, {c!.capital - c!.common} seulement avec Capital.com.
            {" "}Accord : <b className={c!.agreement == null ? "t-dim" : c!.agreement >= 0.8 ? "t-up" : c!.agreement >= 0.6 ? "t-amber" : "t-down"}>{c!.agreement == null ? "—" : pct(c!.agreement)}</b>
            <span className="t-dim"> (au-dessus de 80 % : Yahoo suffit ; en dessous de 60 % : il faudra changer de source après le test).</span>
          </p>
          <p className="t-dim" style={{ margin: 0 }}>Écart absolu médian sur les signaux communs : entrée {c!.medianEntryGapPct == null ? "—" : `${fmt(c!.medianEntryGapPct, 3)} %`} ; stop {c!.medianStopGapPct == null ? "—" : `${fmt(c!.medianStopGapPct, 3)} %`}.</p>
          <p className="t-dim" style={{ margin: 0 }}>Signaux du soir du {frDate(s.asOf)} — Yahoo : {s.signalsYahoo.join(", ") || "aucun"} ; Capital.com : {s.signalsCapital.join(", ") || "aucun"}.{building.length ? ` Marchés pas encore comparés : ${building.map((m) => `${m.key} (${m.error})`).join(", ")}.` : ""} Calculé le {new Date(s.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}.</p>
        </>
      )}
    </div>
  )
}

export type VueRobot = "pilotage" | "signaux" | "regles" | "actions" | "suivi" | "investisseur"

/** Écrans du robot (app Quant) : un sujet par vue, sur les mêmes données. */
export function RobotVue({ vue }: { vue: VueRobot }) {
  const { data: d, error } = useApi<BotState>("/api/terminal/data/bot", 600_000)
  if (vue === "investisseur") return <div className="t-pad"><InvestorSheet /></div>
  if (error) return <div className="t-pad">{vue === "pilotage" && <ExecSection />}<ErrorBox error={error} /></div>
  if (!d) return <Loading text="Calcul des 35 règles sur 14 marchés…" />
  const bt = d.backtest
  const fw = d.forward
  const rp = d.replay
  const down = d.markets.filter((m) => m.error)
  if (vue === "pilotage") return (
    <div className="t-pad">
      <ExecSection />
      <div className="t-box" style={{ marginBottom: 8 }}>
        <b>Test sans argent du robot de swing</b> : 35 règles de retour à la moyenne sur 14 marchés, calculées chaque soir après la clôture de 17 h (heure de New York) sur les vrais prix.
        Le code est le même que celui du backtest. Repères recalculés le 15/12/2026 avec des journées coupées à 17 h (New York) toute l&apos;année, comme ici : ≈ +0,085 R par trade et ≈ 2,75 R par mois sur 2019–2026 (les anciens repères, +0,094 R, étaient un peu flattés par une erreur d&apos;heure l&apos;été).
        Test commencé le <b>{frDate(d.start?.date)}</b> ; dernier jour clôturé : <b>{frDate(d.asOf)}</b>.
        {" "}Aucun ordre n&apos;est passé : le robot note ce qu&apos;il aurait fait.
      </div>

      <p className="t-dim">
        Règles du backtest reprises telles quelles : risque de 1 % par trade (0,5 % conseillé au début en réel), stop 2 ou 3 ATR(10) touché en journée, spread et financement de nuit comptés,
        plus aucune nouvelle entrée dans un mois où les trades clôturés font −3 %. Ce suivi ne passe aucun ordre réel ; l&apos;exécution démo, plus haut, passe des ordres fictifs sur le compte démo. Rien ici ne constitue un conseil en investissement.
      </p>
    </div>
  )
  if (vue === "actions") return <div className="t-pad"><StocksPaper robot={d} /></div>
  if (vue === "signaux") return (
    <div className="t-pad">
      <div className="t-kpis">
        <Kpi label="Trades clôturés depuis le début" value={fw.trades} sub={`attendu ≈ ${fmt(bt.tradesPerMonth, 0)} par mois`} />
        <Kpi label="Gagnants" value={pct(fw.hit)} sub="backtest ≈ 70 %" />
        <Kpi label="Espérance par trade" value={r2(fw.exp)} cls={tone(fw.exp)} sub={`backtest ${r2(bt.exp)}`} />
        <Kpi label="Total" value={r2(fw.total)} cls={tone(fw.total)} sub={`à 1 % par trade : ${fmtSigned(fw.total, 1)} %`} />
        <Kpi label={`Ce mois-ci (${d.month.month})`} value={r2(d.month.realizedR)} cls={d.month.paused ? "t-down" : tone(d.month.realizedR)} sub={d.month.paused ? "PAUSE : −3 % atteint, plus d'entrée ce mois" : "pause à −3 R"} />
        <Kpi label="Positions ouvertes" value={d.open.length} sub={d.skipped ? `${d.skipped} signal(aux) ignoré(s) par la pause` : undefined} />
      </div>

      <div className="t-h">Signaux de ce soir ({frDate(d.asOf)}) : entrée à la clôture</div>
      {d.signals.length ? <TradeRows rows={d.signals} kind="signal" /> : <div className="t-msg">Aucun nouveau signal ce soir.</div>}

      <div className="t-h">Positions virtuelles ouvertes</div>
      {d.open.length ? <TradeRows rows={d.open} kind="open" /> : <div className="t-msg">Aucune position ouverte.</div>}

      <div className="t-h">Trades clôturés depuis le début du test</div>
      {d.closed.length ? <TradeRows rows={d.closed.slice(0, 60)} kind="closed" /> : <div className="t-msg">Aucun trade clôturé pour l&apos;instant.</div>}

    </div>
  )
  if (vue === "regles") return (
    <div className="t-pad">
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

      <LabRules rows={d.lab} />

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

    </div>
  )
  return (
    <div className="t-pad">
      <DecisionBox trades={fw.trades} exp={fw.exp} />
      <MonthlyReportBox />
      <ShadowBox />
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
      <CryptoPaperBox />
    </div>
  )
}

/** Règles promues depuis le labo : test sans argent à part, jamais exécutées ni mêlées aux 35 règles. */
function LabRules({ rows }: { rows: BotState["lab"] }) {
  if (!rows?.length) return null
  return (
    <>
      <div className="t-h">Règles du labo en test sans argent ({rows.length})</div>
      <p className="t-dim">Promues depuis le labo. Elles sont suivies à part : elles ne s&apos;ajoutent ni aux signaux, ni aux positions, ni à l&apos;exécution du robot. Le rejeu porte sur l&apos;historique disponible ; le test réel commence à la date de promotion.</p>
      <table className="t-table">
        <thead><tr><th className="l">Marché</th><th className="l">Règle</th><th>Depuis</th><th>Trades</th><th>Espérance</th><th>Total</th><th>Ouvertes</th><th>Rejeu : trades</th><th>Rejeu : espérance</th></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td className="l t-amber">{x.name}</td><td className="l">{x.label}{x.error ? <span className="t-down"> · {x.error}</span> : null}</td><td>{frDate(x.at.slice(0, 10))}</td>
              <td>{x.forward.trades}</td><td className={tone(x.forward.exp)}>{r2(x.forward.exp)}</td><td className={tone(x.forward.total)}>{r2(x.forward.total)}</td><td>{x.open.length}</td>
              <td>{x.replay.trades}</td><td className={tone(x.replay.exp)}>{r2(x.replay.exp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

type ST = StocksPaperState["open"][number]
const pc2 = (v: number | null | undefined) => (v == null ? "—" : `${fmtSigned(v, 2)} %`)

/**
 * Test sans argent n° 2 : IBS sur 99 grosses actions US, à côté du robot. Beaucoup de petits trades corrélés : le
 * tableau montre aussi les positions ouvertes en même temps et la pire journée, convertis en % du compte.
 */
function StocksPaper({ robot }: { robot: BotState }) {
  const { data: s, error } = useApi<StocksPaperState>("/api/terminal/data/stockspaper", 600_000)
  const head = <div className="t-h">Stratégie n° 2 : IBS sur 99 actions US (en plus du robot)</div>
  if (error) return <>{head}<ErrorBox error={error} /></>
  if (!s) return <>{head}<Loading text="Chargement de 99 historiques d'actions (la première fois, jusqu'à une minute)…" /></>
  const f = s.forward, r = s.replay
  const robotPm = robot.forward.perMonth, stockPm = f.perMonth
  const both = robotPm != null || stockPm != null ? (robotPm ?? 0) + (stockPm ?? 0) : null
  const bothPct = robotPm != null || stockPm != null ? (robotPm ?? 0) * RISK_PCT + (stockPm ?? 0) * s.riskPct : null
  const row = (t: ST, closed: boolean) => (
    <tr key={`${t.market}-${t.entryDate}`}>
      <td className="l t-amber">{t.market}</td><td>{frDate(t.entryDate)}</td><td>{px(t.entry)}</td><td>{px(t.stop)}</td>
      {closed ? <><td>{frDate(t.exitDate)}</td><td className={tone(t.r)}>{r2(t.r)}</td></> : <><td className={tone(t.r)}>{r2(t.r)}</td><td className="t-muted">{t.nights} j</td></>}
    </tr>
  )
  return (
    <>
      {head}
      <div className="t-box" style={{ marginBottom: 8 }}>
        Règle (recherche v12) : achat à la clôture quand elle est dans les 10 % bas de la bougie du jour (IBS &lt; 0,1), stop 2 ATR, sortie à la clôture qui dépasse le plus haut de la veille, 10 jours au plus.
        Même code que le robot ; frais : 0,10 % par trade et financement de nuit. Test commencé le <b>{frDate(s.start?.date)}</b> ; dernier jour clôturé : <b>{frDate(s.asOf)}</b> ; {s.universe.ok} actions sur {s.universe.total} chargées.
        {" "}Les chiffres ci-dessous sont ceux du <b>modèle</b> (clôtures définitives) ; les ordres réels sont dans le cadre suivant. Risque : <b>{fmt(s.riskPct, 2)} % par trade</b> (contre {fmt(RISK_PCT, 2)} % pour le robot), parce que les positions sont nombreuses et toutes sur Wall Street.
      </div>
      <StocksExec />
      <div className="t-kpis">
        <Kpi label="Trades clôturés depuis le début" value={f.trades} sub={`repère ≈ ${s.ref.tradesPerMonth} par mois`} />
        <Kpi label="Espérance par trade" value={r2(f.exp)} cls={tone(f.exp)} sub={`repère ${s.ref.period} : ${r2(s.ref.exp)}`} />
        <Kpi label="R par mois" value={r2(f.perMonth)} cls={tone(f.perMonth)} sub={`repère ≈ ${fmt(s.ref.rPerMonth, 1)} R · à ${fmt(s.riskPct, 2)} % : ${pc2(f.pctPerMonth)}`} />
        <Kpi label="Positions ouvertes" value={s.openRisk.positions} sub={`risque engagé ${fmt(s.openRisk.pct, 2)} % du compte`} />
        <Kpi label="Pire journée" value={r2(f.worstDayR)} cls="t-down" sub={`${pc2(f.worstDayPct)} du compte${f.worstDate ? ` · ${frDate(f.worstDate)}` : ""}`} />
        <Kpi label="Robot + actions, par mois" value={both == null ? "—" : r2(both)} cls={tone(both)} sub={bothPct == null ? "en attente de trades clos" : `${pc2(bothPct)} du compte (objectif : 5 R)`} />
      </div>
      <table className="t-table" style={{ marginTop: 8 }}>
        <thead><tr><th className="l">Rejeu sur l&apos;historique chargé (≈ 2 ans, même code)</th><th>Trades</th><th>Gagnants</th><th>Espérance</th><th>R / mois</th><th>% / mois</th><th>Pire baisse</th><th>Positions simultanées (max / moy.)</th><th>Pire journée</th></tr></thead>
        <tbody><tr>
          <td className="l t-muted">depuis le {frDate(r.from)}</td><td>{r.trades}</td><td>{pct(r.hit)}</td><td className={tone(r.exp)}>{r2(r.exp)}</td>
          <td className={tone(r.perMonth)}>{r2(r.perMonth)}</td><td className={tone(r.pctPerMonth)}>{pc2(r.pctPerMonth)}</td>
          <td className="t-down">{fmt(r.maxDrawdownR, 1)} R · {pc2(-r.maxDrawdownPct)}</td><td>{r.concurrency.max} / {fmt(r.concurrency.avg, 1)}</td><td className="t-down">{r2(r.worstDayR)} · {pc2(r.worstDayPct)}</td>
        </tr></tbody>
      </table>
      <p className="t-dim">Le rejeu porte sur des années que la recherche avait déjà vues : il vérifie le code, il ne prouve rien. La preuve, ce sont les mois de test à partir du {frDate(s.start?.date)}. À surveiller : le nombre de positions ouvertes en même temps et la pire journée.</p>
      {s.signals.length > 0 && <><div className="t-h">Signaux de ce soir ({s.signals.length})</div><table className="t-table"><thead><tr><th className="l">Action</th><th>Entrée</th><th>Prix</th><th>Stop</th><th>Latent</th><th>Durée</th></tr></thead><tbody>{s.signals.map((t) => row(t, false))}</tbody></table></>}
      <div className="t-h">Positions virtuelles ouvertes ({s.open.length})</div>
      {s.open.length ? <table className="t-table"><thead><tr><th className="l">Action</th><th>Entrée</th><th>Prix</th><th>Stop</th><th>Latent</th><th>Durée</th></tr></thead><tbody>{s.open.map((t) => row(t, false))}</tbody></table> : <div className="t-msg">Aucune position ouverte.</div>}
      {s.closed.length > 0 && <><div className="t-h">Derniers trades clos</div><table className="t-table"><thead><tr><th className="l">Action</th><th>Entrée</th><th>Prix</th><th>Stop</th><th>Sortie</th><th>Résultat</th></tr></thead><tbody>{s.closed.slice(0, 30).map((t) => row(t, true))}</tbody></table></>}
      {s.universe.errors.length > 0 && <p className="t-dim">Non chargées : {s.universe.errors.map((e) => e.symbol).join(", ")}.</p>}
    </>
  )
}
