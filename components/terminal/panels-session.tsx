"use client"

import { useEffect, useMemo, useState } from "react"
import type { getSession, SessionMarket } from "@/lib/terminal/session"
import { nyShifted, type Signal } from "@/lib/terminal/setup-calc"
import { PriceChart, type ChartMarks } from "./chart"
import { PrepModal } from "./prep-modal"
import { ErrorBox, Flash, fmt, fmtSigned, Loading, money, tone, useApi } from "./ui"

export type SessionData = Awaited<ReturnType<typeof getSession>>

const isFx = (m: { symbol: string }) => m.symbol === "EURUSD" || m.symbol === "GBPUSD"
/** Distance lisible : pips pour le forex, points pour les indices et l'or. */
export const dist = (m: { symbol: string }, v: number | null | undefined) =>
  v == null || !Number.isFinite(v) ? "—" : isFx(m) ? `${fmt(v * 10_000, 1)} pips` : `${fmt(v, 2)} pts`
const hm = (ms: number) => new Date(ms).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })
const countdown = (ms: number) => {
  if (ms < 0) return "0:00"
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`
}

/** Prochaine clôture H4 (bougies alignées sur 17 h New York) et M15, en millisecondes. */
export function nextCloses(now: number) {
  const t = now / 1000, sh = nyShifted(t)
  const h4 = (t + (14_400 - (((sh % 14_400) + 14_400) % 14_400))) * 1000
  const m15 = Math.ceil((now + 1) / 900_000) * 900_000
  return { h4, m15 }
}

function useNow(stepMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), stepMs); return () => clearInterval(id) }, [stepMs])
  return now
}

/** Autorise les notifications du navigateur (alertes du setup quand le terminal est ouvert mais pas au premier plan). */
function NotifButton() {
  const [perm, setPerm] = useState<string>("granted")
  useEffect(() => { setPerm("Notification" in window ? Notification.permission : "unsupported") }, [])
  if (perm === "granted" || perm === "unsupported") return null
  if (perm === "denied") return <span className="t-dim" title="Autorise-les dans les réglages du site de ton navigateur">Notifications bloquées</span>
  return <button className="t-btn primary" onClick={async () => setPerm(await Notification.requestPermission())}>Activer les alertes</button>
}

type Stage = "on" | "watch" | "off" | "bad"
function Cell({ s, children, title }: { s: Stage; children: React.ReactNode; title?: string }) {
  const style: React.CSSProperties = s === "on"
    ? { background: "rgba(49,209,124,.16)", color: "var(--t-up)", fontWeight: 600 }
    : s === "watch" ? { background: "var(--t-amber-bg)", color: "var(--t-amber)" }
    : s === "bad" ? { color: "var(--t-down)" } : { color: "var(--t-dim)" }
  return <td className="l" style={style} title={title}>{children}</td>
}

/** Étapes du setup pour un marché : biais, prix dans un FVG H4, CRT H4, CISD M15. */
export function stages(m: SessionMarket) {
  const dirTxt = m.bias === 1 ? "▲ Haussier" : m.bias === -1 ? "▼ Baissier" : "Neutre"
  const st = m.setup
  return {
    bias: { s: (m.bias ? "on" : "off") as Stage, txt: dirTxt },
    fvg: m.fvg ? { s: (m.fvg.inside ? "on" : "off") as Stage, txt: m.fvg.inside ? "Prix dans le FVG" : `à ${dist(m, m.fvg.distPts)}` } : { s: "off" as Stage, txt: "aucun" },
    crt: st ? { s: "on" as Stage, txt: `${st.dir === 1 ? "Achat" : "Vente"} · ${hm(st.c2.t * 1000)}` } : { s: "off" as Stage, txt: "pas de CRT" },
    cisd: !st ? { s: "off" as Stage, txt: "—" }
      : st.state === "entree" ? { s: "on" as Stage, txt: `${hm(st.entry!.t * 1000)} à ${fmt(st.entry!.price, m.decimals)}` }
      : st.state === "attente" ? { s: "watch" as Stage, txt: st.cisdLevel != null ? `Surveille ${fmt(st.cisdLevel, m.decimals)}` : "Surveille le M15" }
      : { s: "bad" as Stage, txt: st.state === "annule" ? "Annulé" : "Expiré" },
    all: !!st && st.state === "entree",
  }
}

/** Stop et objectifs : depuis l'entrée si le CISD a clôturé, sinon « si entrée au prix actuel ». */
export function riskPlan(m: SessionMarket) {
  const st = m.setup
  if (!st || m.price == null) return null
  const entry = st.entry?.price ?? m.price
  const risk = Math.abs(entry - st.extreme)
  if (!(risk > 0)) return null
  const r = (tp: number) => ((tp - entry) * st.dir) / risk
  return { entry, risk, live: !st.entry, stop: st.extreme, mid: st.targets.mid, opp: st.targets.opposite, rMid: r(st.targets.mid), rOpp: r(st.targets.opposite), rr2: entry + st.dir * 2 * risk }
}

export function marksOf(m: SessionMarket): ChartMarks | null {
  const st = m.setup ?? m.recent[0] ?? null
  const lines: ChartMarks["lines"] = []
  let zone: ChartMarks["zone"] = null
  if (m.fvg && !st) zone = { top: m.fvg.zone.top, bottom: m.fvg.zone.bot, color: m.bias === 1 ? "rgba(49,209,124,.12)" : "rgba(255,82,82,.12)" }
  if (st) {
    zone = { top: st.fvg.top, bottom: st.fvg.bot, color: st.dir === 1 ? "rgba(49,209,124,.12)" : "rgba(255,82,82,.12)" }
    lines.push({ price: st.c1.h, label: "Haut bougie 1", color: "#8c8c8c", dashed: true }, { price: st.c1.l, label: "Bas bougie 1", color: "#8c8c8c", dashed: true })
    lines.push({ price: st.extreme, label: "Stop (mèche 2)", color: "#ff5252" })
    if (st.cisdLevel != null) lines.push({ price: st.cisdLevel, label: "CISD", color: "#ff9e1b" })
    lines.push({ price: st.targets.mid, label: "Milieu", color: "#4ea4ff", dashed: true })
    if (st.entry) {
      lines.push({ price: st.entry.price, label: "Entrée", color: "#e8e8e8" })
      if (st.targets.rr2 != null) lines.push({ price: st.targets.rr2, label: "2R", color: "#31d17c", dashed: true })
    }
  }
  return lines.length || zone ? { lines, zone } : null
}

function SignalRow({ m, s }: { m: SessionMarket; s: Signal }) {
  const when = new Date(s.c2.t * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })
  const label = s.state === "entree" ? `entrée ${fmt(s.entry!.price, m.decimals)}` : s.state === "attente" ? "en cours" : s.state === "annule" ? "annulé" : "expiré"
  return (
    <tr>
      <td className="l">{when}</td>
      <td className={s.dir === 1 ? "t-up" : "t-down"}>{s.dir === 1 ? "Achat" : "Vente"}</td>
      <td className="l">{label}</td>
      <td>{fmt(s.extreme, m.decimals)}</td>
      <td>{s.riskPts != null ? dist(m, s.riskPts) : "—"}</td>
    </tr>
  )
}

export function SessionPanel({ go }: { go: (s: string, fn?: string) => void }) {
  const { data, error, reload } = useApi<SessionData>("/api/terminal/data/session", 60_000)
  const now = useNow()
  const [sel, setSel] = useState<string | null>(null)
  const [prep, setPrep] = useState<SessionMarket | null>(null)
  const onPrepare = (m: SessionMarket) => setPrep(m)
  // Recharge juste après chaque clôture M15 (les données arrivent avec un peu de retard)
  const closes = nextCloses(now)
  useEffect(() => {
    const wait = closes.m15 - Date.now() + 45_000
    const id = setTimeout(reload, wait)
    return () => clearTimeout(id)
  }, [closes.m15, reload])

  const events = useMemo(() => data?.events ?? [], [data])
  const nt = data?.noTrade ?? { before: 600_000, after: 300_000 }
  const blocking = events.find((e) => now >= e.at - nt.before && now <= e.at + nt.after)
  const next = events.find((e) => e.at > now)
  const selected = data?.markets.find((m) => m.symbol === sel) ?? null
  const marks = useMemo(() => (selected ? marksOf(selected) : null), [selected])

  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <Loading text="Analyse des 6 marchés…" />
  const prop = data.prop

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="t-bar" style={{ gap: 16, flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>{new Date(now).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris" })}</b>
        <span className="t-muted">Paris</span>
        <span>Clôture M15 <b className="t-amber">{countdown(closes.m15 - now)}</b></span>
        <span>Clôture H4 <b className="t-amber">{countdown(closes.h4 - now)}</b> <span className="t-dim">({hm(closes.h4)})</span></span>
        <NotifButton />
        {next ? <span>Prochaine annonce forte : <b>{next.currency} {next.event}</b> à {hm(next.at)} <span className="t-amber">(dans {countdown(next.at - now)})</span></span> : <span className="t-muted">Aucune annonce forte USD, EUR ou GBP dans les 48 h</span>}
      </div>
      {blocking && (
        <div style={{ background: "#3a0b0b", color: "#ff8a8a", padding: "6px 10px", fontWeight: 700, borderBottom: "1px solid #ff5252" }}>
          PAS DE TRADE : {blocking.currency} {blocking.event} à {hm(blocking.at)} (de 10 min avant à 5 min après)
        </div>
      )}
      <div style={{ overflow: "auto", flex: selected ? "0 0 auto" : 1 }}>
        <table className="t-table">
          <thead>
            <tr><th className="l">Marché</th><th>Prix</th><th>24 h</th><th className="l">Biais Daily</th><th className="l">FVG H4</th><th className="l">CRT H4</th><th className="l">CISD M15</th><th className="l">Stop et objectifs</th><th /></tr>
          </thead>
          <tbody>
            {data.markets.map((m) => {
              const g = stages(m), rp = riskPlan(m)
              return (
                <tr key={m.symbol} data-click="1" onClick={() => setSel(sel === m.symbol ? null : m.symbol)} style={g.all ? { outline: "1px solid var(--t-up)", outlineOffset: -1 } : sel === m.symbol ? { background: "var(--t-panel2)" } : undefined}>
                  <td className="l"><b className={g.all ? "t-up" : "t-amber"}>{m.label}</b></td>
                  <td>{m.error ? <span className="t-down" title={m.error}>indispo.</span> : <Flash v={m.price} d={m.decimals} />}</td>
                  <td className={tone(m.changePct)}>{m.changePct == null ? "—" : `${fmtSigned(m.changePct)} %`}</td>
                  <Cell s={g.bias.s === "on" ? (m.bias === 1 ? "on" : "bad") : "off"}>{g.bias.txt}</Cell>
                  <Cell s={g.fvg.s}>{g.fvg.txt}</Cell>
                  <Cell s={g.crt.s}>{g.crt.txt}</Cell>
                  <Cell s={g.cisd.s}>{g.cisd.txt}</Cell>
                  <td className="l" style={{ whiteSpace: "nowrap" }}>
                    {rp ? <>
                      <span className="t-down">Stop {dist(m, rp.risk)}</span>
                      <span className="t-muted">{rp.rMid > 0 ? ` · milieu ${fmt(rp.rMid, 1)} R` : " · milieu dépassé"} · opposé {fmt(rp.rOpp, 1)} R</span>
                      {rp.live && <span className="t-dim" title="Pas encore d'entrée : distances calculées depuis le prix actuel"> *</span>}
                    </> : <span className="t-dim">—</span>}
                  </td>
                  <td>{!m.error && <button className={m.setup ? "t-btn primary" : "t-btn"} onClick={(e) => { e.stopPropagation(); onPrepare(m) }} title="Checklist et taille de position">Préparer</button>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <div className="t-dim" style={{ padding: "4px 10px", fontSize: 11 }}>
          Règles fixes du backtest : le détecteur montre des candidats, tu décides. Prix des contrats à terme (Yahoo), pas des CFD de ton courtier : regarde les distances, pas les niveaux exacts. Clique une ligne pour voir le graphique M15. * = pas encore d'entrée, distances depuis le prix actuel.
        </div>
      </div>
      {selected && (
        <div style={{ flex: 1, minHeight: 320, display: "flex", flexDirection: "column", borderTop: "1px solid var(--t-line)" }}>
          <div className="t-bar" style={{ gap: 10 }}>
            <b className="t-amber">{selected.label} M15</b>
            <span className="t-muted">FVG, bougies 1 et 2, niveau CISD, stop et objectifs</span>
            <span style={{ flex: 1 }} />
            <button className="t-btn" onClick={() => go(selected.symbol, "GP")}>Ouvrir dans GP</button>
            <button className="t-btn" onClick={() => setSel(null)}>Fermer</button>
          </div>
          <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
            <div style={{ flex: 3, minWidth: 0 }}><PriceChart symbol={selected.symbol} tf="15m" onTf={() => {}} decimals={selected.decimals} marks={marks} /></div>
            <div style={{ flex: 1, minWidth: 240, overflow: "auto", borderLeft: "1px solid var(--t-line)" }}>
              <div className="t-h" style={{ padding: "6px 10px" }}>Derniers setups</div>
              {selected.recent.length ? (
                <table className="t-table"><thead><tr><th className="l">Bougie 2</th><th>Sens</th><th className="l">État</th><th>Stop</th><th>Risque</th></tr></thead>
                  <tbody>{selected.recent.map((s) => <SignalRow key={s.c2.t} m={selected} s={s} />)}</tbody></table>
              ) : <div className="t-muted" style={{ padding: 10 }}>Aucun setup sur les 3 derniers mois.</div>}
            </div>
          </div>
        </div>
      )}
      {prep && <PrepModal m={prep} prop={prop} events={events} onClose={() => setPrep(null)} />}
      <div className="t-bar" style={{ gap: 18, borderTop: "1px solid var(--t-line)", flexWrap: "wrap" }}>
        {prop ? <>
          <span className="t-muted">{prop.account} · {prop.stage.name}</span>
          <span>Perte possible aujourd'hui : {prop.dailyRoom != null ? <b className={prop.dailyRoom < (prop.dailyLimit ?? 0) * 0.4 ? "t-down" : "t-up"}>{money(prop.dailyRoom)}</b> : <span className="t-dim">pas de limite journalière</span>}</span>
          <span>Avant la perte max du compte : <b className={prop.marginToFloor < prop.stage.size * 0.02 ? "t-down" : "t-up"}>{money(prop.marginToFloor)}</b></span>
          <span>Trades aujourd'hui : <b className={prop.todayTrades >= prop.maxTradesPerDay ? "t-down" : ""}>{prop.todayTrades} / {prop.maxTradesPerDay}</b></span>
          <span>Résultat du jour : <b className={tone(prop.todayPnl)}>{money(prop.todayPnl)}</b></span>
          {prop.lossesToday >= 2 && <b className="t-down">{prop.lossesToday} pertes aujourd&apos;hui</b>}
        </> : <span className="t-muted">Aucun compte dans le journal : ajoute-le dans JRNL pour voir tes limites ici.</span>}
      </div>
    </div>
  )
}
