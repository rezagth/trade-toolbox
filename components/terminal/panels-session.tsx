"use client"

import { useEffect, useMemo, useState } from "react"
import type { getSession, SessionMarket } from "@/lib/terminal/session"
import { nyShifted, type Signal } from "@/lib/terminal/setup-calc"
import { PriceChart, type ChartMarks } from "./chart"
import { PrepModal } from "./prep-modal"
import { combinedRisk } from "@/lib/terminal/quant-calc"
import { againstFund, type Fund } from "@/lib/terminal/fundbias-calc"
import { upcomingHolidays } from "@/lib/terminal/holidays"
import { BtLineView } from "./bt-line"
import { CfdChip, useCfd } from "./cfd"
import { activeOffset } from "@/lib/terminal/cfd-calc"
import { useTerminal } from "@/lib/terminal/store"
import { AlertBtn, Card, ErrorBox, Flash, fmt, fmtSigned, Loading, Meter, money, Pill, Spark, tone, useApi } from "./ui"

export type SessionData = Awaited<ReturnType<typeof getSession>>
type PostMarket = SessionData["markets"][number]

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
/** Étapes du setup pour un marché : biais, prix dans un FVG H4, CRT H4, CISD M15. */
export function stages(m: SessionMarket, px: (v: number) => number = (v) => v) {
  const dirTxt = m.bias === 1 ? "▲ Haussier" : m.bias === -1 ? "▼ Baissier" : "Neutre"
  const st = m.setup
  return {
    bias: { s: (m.bias ? "on" : "off") as Stage, txt: dirTxt },
    fvg: m.fvg ? { s: (m.fvg.inside ? "on" : "off") as Stage, txt: m.fvg.inside ? "Prix dans le FVG" : `à ${dist(m, m.fvg.distPts)}` } : { s: "off" as Stage, txt: "aucun" },
    crt: st ? { s: "on" as Stage, txt: `${st.dir === 1 ? "Achat" : "Vente"} · ${hm(st.c2.t * 1000)}` } : { s: "off" as Stage, txt: "pas de CRT" },
    cisd: !st ? { s: "off" as Stage, txt: "—" }
      : st.state === "entree" ? { s: "on" as Stage, txt: `${hm(st.entry!.t * 1000)} à ${fmt(px(st.entry!.price), m.decimals)}` }
      : st.state === "attente" ? { s: "watch" as Stage, txt: st.cisdLevel != null ? `Surveille ${fmt(px(st.cisdLevel), m.decimals)}` : "Surveille le M15" }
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

const parisHM = (ms: number) => { const p = new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Paris", hour12: false }).split(":").map(Number); return p[0] + p[1] / 60 + p[2] / 3600 }
const nyH = (ms: number) => { const p = new Date(ms).toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour12: false }).split(":").map(Number); return p[0] + p[1] / 60 }

/**
 * Frise de la journée (heure de Paris) : killzones Asie, Londres et New York, clôtures H4, annonces fortes,
 * repère « maintenant ». Les séances sont définies à l'heure de New York et converties (heures d'été comprises).
 */
function SessionTimeline({ now, events }: { now: number; events: { at: number; currency: string; event: string }[] }) {
  const ph = parisHM(now)
  const start = now - ph * 3_600_000
  const shift = ((Math.round(ph - nyH(now)) % 24) + 24) % 24 // Paris − New York (5 ou 6 h)
  const pos = (h: number) => `${(((h % 24) + 24) % 24) / 24 * 100}%`
  const zones = [
    { k: "Asie", a: 20 + shift, b: 24 + shift, c: "rgba(78,164,255,.22)" },
    { k: "Londres", a: 2 + shift, b: 5 + shift, c: "rgba(255,158,27,.22)" },
    { k: "New York", a: 7 + shift, b: 10 + shift, c: "rgba(47,210,127,.22)" },
  ]
  const h4 = [17, 21, 1, 5, 9, 13].map((h) => h + shift)
  const today = events.filter((e) => e.at >= start && e.at < start + 86_400_000)
  return (
    <div style={{ position: "relative", height: 40, margin: "6px 12px 2px", fontFamily: "var(--t-sans)" }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 6, height: 18, background: "#121212", border: "1px solid var(--t-line)", borderRadius: 4, overflow: "hidden" }}>
        {zones.flatMap((z) => {
          const a = ((z.a % 24) + 24) % 24, b = a + (z.b - z.a)
          const parts = b <= 24 ? [[a, b]] : [[a, 24], [0, b - 24]]
          return parts.map(([x, y], j) => (
            <div key={z.k + j} title={`${z.k} (killzone)`} style={{ position: "absolute", left: `${(x / 24) * 100}%`, width: `${((y - x) / 24) * 100}%`, top: 0, bottom: 0, background: z.c, fontSize: 10, color: "#d8d8d8", paddingLeft: 4, lineHeight: "18px", whiteSpace: "nowrap", overflow: "hidden" }}>{j === 0 ? z.k : ""}</div>
          ))
        })}
        {h4.map((h) => <div key={h} title="Clôture H4" style={{ position: "absolute", left: pos(h), top: 0, bottom: 0, width: 1, background: "rgba(255,255,255,.18)" }} />)}
        {today.map((e) => <div key={e.at + e.event} title={`${hm(e.at)} ${e.currency} ${e.event}`} style={{ position: "absolute", left: pos(parisHM(e.at)), top: 0, bottom: 0, width: 3, marginLeft: -1, background: "var(--t-down)" }} />)}
        <div style={{ position: "absolute", left: pos(ph), top: -2, bottom: -2, width: 2, background: "var(--t-amber)", boxShadow: "0 0 6px var(--t-amber)" }} />
      </div>
      {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => <span key={h} style={{ position: "absolute", left: pos(h), top: 26, fontSize: 9.5, color: "var(--t-dim)" }}>{String(h).padStart(2, "0")} h</span>)}
    </div>
  )
}

const STEP_LABELS = ["Biais", "FVG", "CRT", "CISD"] as const
function Steps({ list }: { list: Stage[] }) {
  return (
    <div className="t-steps">
      {list.map((s, i) => (
        <span key={i} style={{ display: "contents" }}>
          {i > 0 && <span className="t-step-line" data-on={list[i - 1] === "on" && s === "on" ? "1" : "0"} />}
          <span className="t-step" data-s={s}><i />{STEP_LABELS[i]}</span>
        </span>
      ))}
    </div>
  )
}

/** Carte d'un marché : prix, mini-courbe du jour, étapes du setup, risque et objectifs, score du détecteur. */
function MarketCard({ m, selected, onSelect, onPrepare }: { m: PostMarket; selected: boolean; onSelect: () => void; onPrepare: () => void }) {
  const { px, off } = useCfd(m.symbol)
  const g = stages(m, px), rp = riskPlan(m), st = m.setup
  const tone = g.all ? (st!.dir === 1 ? "up" : "down") : st?.state === "attente" ? "amber" : undefined
  const biasStage: Stage = m.bias ? "on" : "off"
  const sc = m.score
  return (
    <div className="t-card" data-tone={tone} style={{ cursor: "pointer", outline: selected ? "1px solid var(--t-amber)" : undefined }} onClick={onSelect}>
      <div className="t-card-h" style={{ flexWrap: "wrap", rowGap: 4 }}>
        <b style={{ fontSize: 14, color: "var(--t-amber)" }}>{m.label}</b>
        {m.bias !== 0 && <Pill tone={m.bias === 1 ? "up" : "down"}>{m.bias === 1 ? "▲ Daily" : "▼ Daily"}</Pill>}
        <FundPill f={m.fund} />
        <span style={{ flex: 1 }} />
        <CfdChip symbol={m.symbol} label={m.label} price={m.price} decimals={m.decimals} />
        <span className="t-num" style={{ fontSize: 15, fontWeight: 600 }} title={off != null && m.price != null ? `Prix CFD estimé (contrat à terme ${fmt(m.price, m.decimals)})` : "Prix du contrat à terme"}>{m.error ? <span className="t-down">indispo.</span> : <Flash v={m.price == null ? null : px(m.price)} d={m.decimals} />}</span>
        <span className={`t-num ${m.changePct != null && m.changePct >= 0 ? "t-up" : "t-down"}`} style={{ fontSize: 11.5, whiteSpace: "nowrap" }}>{m.changePct == null ? "" : `${fmtSigned(m.changePct)} %`}</span>
      </div>
      <div className="t-card-b" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Spark data={m.spark} w={300} h={36} fluid area />
        {m.vol && <VolLine m={m} />}
        <Steps list={[biasStage, g.fvg.s, g.crt.s, g.cisd.s]} />
        {st && againstFund(m.fund, st.dir) ? (
          <div className="t-sans" style={{ fontSize: 11.5, color: "var(--t-amber)", background: "var(--t-amber-bg)", padding: "4px 8px", borderRadius: 3 }}>⚠ {st.dir === 1 ? "Achat" : "Vente"} contre le fond {m.fund!.label} : taille réduite ou objectif plus court.</div>
        ) : !st && m.bias && againstFund(m.fund, m.bias) ? (
          <div className="t-sans t-dim" style={{ fontSize: 11 }}>Biais Daily et fond opposés : setups moins fiables dans ce sens.</div>
        ) : null}
        <div className="t-sans" style={{ fontSize: 12, minHeight: 32 }}>
          {st ? (
            <>
              <div><b className={st.dir === 1 ? "t-up" : "t-down"}>{st.dir === 1 ? "Achat" : "Vente"}</b> <span className="t-muted">· bougie 2 de {hm(st.c2.t * 1000)} · </span>
                <span className={g.cisd.s === "on" ? "t-up" : g.cisd.s === "watch" ? "t-amber" : "t-down"}>{g.cisd.s === "on" ? `CISD clôturé ${g.cisd.txt}` : g.cisd.txt}</span></div>
              {rp && (
                <div style={{ display: "flex", gap: 6, marginTop: 5, flexWrap: "wrap" }}>
                  <Pill tone="down">Stop {dist(m, rp.risk)}</Pill>
                  {rp.rMid > 0 && <Pill>Milieu {fmt(rp.rMid, 1)} R</Pill>}
                  <Pill tone={rp.rOpp >= 2 ? "up" : undefined}>Opposé {fmt(rp.rOpp, 1)} R</Pill>
                  <Pill>2R {dist(m, rp.risk * 2)}</Pill>
                  {rp.live && <span className="t-dim" style={{ fontSize: 10.5, alignSelf: "center" }}>depuis le prix actuel</span>}
                </div>
              )}
            </>
          ) : (
            <span className="t-muted">{m.fvg ? (m.fvg.inside ? "Prix dans un FVG H4 : attends un CRT H4." : `FVG H4 le plus proche à ${dist(m, m.fvg.distPts)}.`) : m.bias ? "Pas de FVG H4 dans le sens du biais." : "Pas de biais Daily clair."}</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--t-line)", paddingTop: 7 }}>
          <EdgeLine m={m} />
          <BtLineView symbol={m.symbol} />
          <span style={{ flex: 1 }} />
          {st?.state === "attente" && st.cisdLevel != null && <AlertBtn symbol={m.symbol} level={st.cisdLevel} price={m.price} note={`CISD ${m.label} (${st.dir === 1 ? "achat" : "vente"})`} label="CISD" />}
          {!m.error && <button className={st ? "t-btn primary" : "t-btn"} onClick={(e) => { e.stopPropagation(); onPrepare() }}>Préparer</button>}
        </div>
      </div>
    </div>
  )
}
const tone_ = (v: number | null) => (v == null ? "" : v > 0 ? "t-up" : v < 0 ? "t-down" : "")

function SignalRow({ m, s }: { m: SessionMarket; s: SessionMarket["recent"][number] }) {
  const when = new Date(s.c2.t * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })
  const { px } = useCfd(m.symbol)
  const label = s.state === "entree" ? `entrée ${fmt(px(s.entry!.price), m.decimals)}` : s.state === "attente" ? "en cours" : s.state === "annule" ? "annulé" : "expiré"
  const r = s.result
  return (
    <tr>
      <td className="l">{when}</td>
      <td className="l"><Pill tone={s.dir === 1 ? "up" : "down"}>{s.dir === 1 ? "Achat" : "Vente"}</Pill></td>
      <td className="l t-muted">{label}</td>
      <td>{s.riskPts != null ? dist(m, s.riskPts) : "—"}</td>
      <td className={r ? (r.r > 0 ? "pos" : "neg") : "t-dim"}>{r ? `${fmtSigned(r.r, 2)} R` : s.state === "entree" ? "en cours" : "—"}</td>
    </tr>
  )
}

export function SessionPanel({ go }: { go: (s: string, fn?: string) => void }) {
  const { data, error, reload } = useApi<SessionData>("/api/terminal/data/session", 60_000)
  const now = useNow()
  const [sel, setSel] = useState<string | null>(null)
  const [prep, setPrep] = useState<PostMarket | null>(null)
  const closes = nextCloses(now)
  // Recharge juste après chaque clôture M15 (les données arrivent avec un peu de retard)
  useEffect(() => {
    const id = setTimeout(reload, closes.m15 - Date.now() + 45_000)
    return () => clearTimeout(id)
  }, [closes.m15, reload])

  const events = useMemo(() => data?.events ?? [], [data])
  const nt = data?.noTrade ?? { before: 600_000, after: 300_000 }
  const blocking = events.find((e) => now >= e.at - nt.before && now <= e.at + nt.after)
  const next = events.find((e) => e.at > now)
  // Par défaut : le marché le plus avancé dans son setup
  const ranked = useMemo(() => [...(data?.markets ?? [])].sort((a, b) => rank(b) - rank(a)), [data])
  const selected = data?.markets.find((m) => m.symbol === sel) ?? (ranked[0] && rank(ranked[0]) >= 2 ? ranked[0] : null)
  const marks = useMemo(() => (selected ? marksOf(selected) : null), [selected])
  const cfdMap = useTerminal((s) => s.cfd)
  const selCfd = selected ? activeOffset(cfdMap[selected.symbol]) : null

  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <Loading text="Analyse des 6 marchés…" />
  const prop = data.prop
  const lossCap = prop ? prop.stage.size - prop.floor : 0
  const upcoming = events.filter((e) => e.at > now - nt.after).slice(0, 8)

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100%" }}>
      <div className="t-bar" style={{ gap: 14, flexWrap: "wrap", padding: "8px 12px" }}>
        <span className="t-num" style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.01em" }}>{new Date(now).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris" })}</span>
        <span className="t-label">Paris</span>
        <Pill tone="amber">M15 dans {countdown(closes.m15 - now)}</Pill>
        <Pill tone="amber">H4 dans {countdown(closes.h4 - now)} · {hm(closes.h4)}</Pill>
        <span style={{ flex: 1 }} />
        <NotifButton />
        {next ? <span className="t-sans">Prochaine annonce : <b>{next.currency} {next.event}</b> <span className="t-muted">à {hm(next.at)}</span> <Pill tone={next.at - now < 3_600_000 ? "down" : undefined}>dans {countdown(next.at - now)}</Pill></span> : <span className="t-muted t-sans">Aucune annonce forte USD, EUR ou GBP dans les 48 h</span>}
      </div>
      {blocking && (
        <div className="t-sans" style={{ background: "linear-gradient(90deg,#4a0d10,#2a0a0c)", color: "#ffb1b3", padding: "8px 12px", fontWeight: 700, borderBottom: "1px solid var(--t-down)", letterSpacing: ".02em" }}>
          ⛔ PAS DE TRADE : {blocking.currency} {blocking.event} à {hm(blocking.at)} (de 10 min avant à 5 min après)
        </div>
      )}
      <HolidayBar now={now} />
      <LinkedSetups markets={data.markets} corr={data.corr} />
      <SessionTimeline now={now} events={events} />
      <div className="t-post-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div className="t-post-cards">
            {data.markets.map((m) => <MarketCard key={m.symbol} m={m} selected={selected?.symbol === m.symbol} onSelect={() => setSel(m.symbol)} onPrepare={() => setPrep(m)} />)}
          </div>
          {selected && (
            <Card title={`${selected.label} · M15`} sub="FVG, bougies 1 et 2, CISD, stop et objectifs" right={<><button className="t-btn" onClick={() => go(selected.symbol, "GP")}>Ouvrir dans GP</button><button className="t-btn" onClick={() => setSel("__none")}>Fermer</button></>} bodyStyle={{ padding: 0 }}>
              {marks && marks.lines.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", padding: "6px 10px", borderBottom: "1px solid var(--t-line)" }}>
                  <span className="t-label">Alerte sur un niveau</span>
                  {marks.lines.map((l) => <AlertBtn key={l.label} symbol={selected.symbol} level={l.price} price={selected.price} note={`${l.label} ${selected.label}`} label={`${l.label} ${fmt(l.price + (selCfd ?? 0), selected.decimals)}`} />)}
                  <span className="t-dim t-sans" style={{ fontSize: 10.5 }}>{selCfd != null ? `prix CFD (écart ${fmtSigned(selCfd, selected.decimals)})` : "prix du contrat à terme · règle l'écart avec « CFD ? »"}</span>
                </div>
              )}
              <div className="t-post-chart" style={{ display: "flex", minHeight: 380 }}>
                <div style={{ flex: 3, minWidth: 0, height: 380 }}><PriceChart symbol={selected.symbol} tf="15m" onTf={() => {}} decimals={selected.decimals} marks={marks} /></div>
                <div style={{ flex: 1, minWidth: 250, maxHeight: 380, overflow: "auto", borderLeft: "1px solid var(--t-line)" }}>
                  <div className="t-h" style={{ margin: "8px 10px" }}>Derniers setups</div>
                  {selected.recent.length ? (
                    <table className="t-table zebra"><thead><tr><th className="l">Bougie 2</th><th className="l">Sens</th><th className="l">État</th><th>Risque</th><th>Résultat</th></tr></thead>
                      <tbody>{selected.recent.map((s) => <SignalRow key={s.c2.t} m={selected} s={s} />)}</tbody></table>
                  ) : <div className="t-muted" style={{ padding: 10 }}>Aucun setup sur le dernier mois.</div>}
                </div>
              </div>
            </Card>
          )}
          <div className="t-dim t-sans" style={{ fontSize: 11 }}>
            Règles fixes du backtest : le détecteur montre des candidats, tu décides. Prix des contrats à terme (Yahoo), pas des CFD de ton courtier : reporte les distances, pas les niveaux exacts.
          </div>
        </div>
        <div className="t-post-side" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Card title="Compte" sub={prop ? `${prop.account} · ${prop.stage.name}` : undefined}>
            {prop ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div><span className="t-label">Solde</span><div className="t-hero t-num">{money(prop.balance)}</div><span className={`t-num ${tone(prop.todayPnl)}`}>{money(prop.todayPnl)} aujourd&apos;hui</span></div>
                {prop.dailyLimit != null
                  ? <Meter label="Perte du jour utilisée" value={`${money(prop.dailyLimit - (prop.dailyRoom ?? 0))} / ${money(prop.dailyLimit)}`} pct={((prop.dailyLimit - (prop.dailyRoom ?? 0)) / prop.dailyLimit) * 100} tone={(prop.dailyRoom ?? 0) < prop.dailyLimit * 0.4 ? "down" : "up"} />
                  : <div className="t-muted t-sans" style={{ fontSize: 11.5 }}>Pas de limite de perte journalière sur ce compte.</div>}
                <Meter label="Marge avant le plancher" value={money(prop.marginToFloor)} pct={lossCap ? (prop.marginToFloor / lossCap) * 100 : 0} tone={prop.marginToFloor < lossCap * 0.35 ? "down" : prop.marginToFloor < lossCap * 0.6 ? "amber" : "up"} />
                <Meter label="Trades du jour" value={`${prop.todayTrades} / ${prop.maxTradesPerDay}`} pct={(prop.todayTrades / Math.max(1, prop.maxTradesPerDay)) * 100} tone={prop.todayTrades >= prop.maxTradesPerDay ? "down" : "amber"} />
                {data.exposure.length > 0 && (() => { const c = combinedRisk(data.exposure, data.corr); return (
                  <Meter label={`Risque engagé (${data.exposure.map((e) => e.label).join(", ")})`} value={`${money(c.combined)}${c.linked.length ? " · liées" : ""}`} pct={(c.combined / Math.max(1, prop.marginToFloor)) * 100} tone={c.combined > prop.marginToFloor * 0.5 ? "down" : c.linked.length ? "amber" : "up"} />
                ) })()}
                {prop.lossesToday >= 2 && <Pill tone="down">{prop.lossesToday} pertes aujourd&apos;hui : stop pour la journée ?</Pill>}
              </div>
            ) : <span className="t-muted">Ajoute ton compte dans JRNL pour voir tes limites ici.</span>}
          </Card>
          <NewsCard />
          <CorrCard markets={data.markets} corr={data.corr} />
          <Card title="Annonces fortes" sub="USD · EUR · GBP">
            {upcoming.length ? upcoming.map((e) => {
              const live = now >= e.at - nt.before && now <= e.at + nt.after
              return (
                <div key={e.at + e.event} style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "4px 0", borderBottom: "1px solid var(--t-line)" }}>
                  <span className="t-num t-muted" style={{ width: 70, flex: "none", fontSize: 11 }}>{new Date(e.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  <Pill tone={live ? "down" : undefined}>{e.currency}</Pill>
                  <span className="t-sans" style={{ fontSize: 12, flex: 1 }}>{e.event}</span>
                </div>
              )
            }) : <span className="t-muted">Rien dans les 48 h.</span>}
          </Card>
          <DayReview review={data.review} />
        </div>
      </div>
      {prep && <PrepModal m={prep} prop={prop} events={events} corr={data.corr} exposure={data.exposure} onClose={() => setPrep(null)} />}
    </div>
  )
}

/** Rang d'avancement du setup (pour ouvrir d'office le graphique du marché le plus avancé). */
function rank(m: SessionMarket) {
  const st = m.setup
  if (!st) return (m.bias ? 1 : 0) + (m.fvg?.inside ? 1 : 0)
  return st.state === "entree" ? 4 : st.state === "attente" ? 3 : 1
}

const LABEL: Record<string, string> = { NAS100: "US100", XAUUSD: "Or" }
/** Revue des 7 derniers jours : setups pris, setups ratés, trades hors setup, checklist complète ou non. */
function DayReview({ review }: { review: SessionData["review"] }) {
  const items = review.items.slice(0, 12)
  const nTrades = review.taken + review.outside
  return (
    <Card title="Revue" sub="7 derniers jours">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 8 }}>
        <div className="t-kpi"><span>Setups pris</span><b className="t-up">{review.taken}</b></div>
        <div className="t-kpi"><span>Ratés</span><b className="t-amber">{review.missed}</b></div>
        <div className="t-kpi"><span>Hors setup</span><b className={review.outside ? "t-down" : ""}>{review.outside}</b></div>
      </div>
      {nTrades > 0 && <Meter label="Trades avec checklist complète" value={`${review.withChecklist} / ${nTrades}`} pct={(review.withChecklist / nTrades) * 100} tone={review.withChecklist / nTrades >= 0.8 ? "up" : review.withChecklist / nTrades >= 0.5 ? "amber" : "down"} />}
      <div style={{ marginTop: 8 }}>
        {items.length ? items.map((i, k) => (
          <div key={k} style={{ display: "flex", gap: 6, alignItems: "center", padding: "4px 0", borderBottom: "1px solid var(--t-line)", fontSize: 11.5 }} className="t-sans">
            <span className="t-num t-muted" style={{ width: 74, flex: "none", fontSize: 10.5, whiteSpace: "nowrap" }}>{new Date(i.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>
            <Pill tone={i.kind === "pris" ? "up" : i.kind === "rate" ? "amber" : "down"}>{i.kind === "pris" ? "Pris" : i.kind === "rate" ? "Raté" : "Hors setup"}</Pill>
            <span style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{LABEL[i.market] ?? i.market} <span className={i.dir === 1 ? "t-up" : "t-down"}>{i.dir === 1 ? "▲" : "▼"}</span>{"checklist" in i && !i.checklist && <span className="t-dim"> · sans checklist</span>}</span>
            <span className={`t-num ${tone_("tradeR" in i ? i.tradeR : i.setupR)}`}>{"tradeR" in i ? (i.tradeR == null ? (i.open ? "ouvert" : "sans stop") : `${fmtSigned(i.tradeR, 1)} R`) : i.setupR == null ? "—" : `${fmtSigned(i.setupR, 1)} R`}</span>
          </div>
        )) : <span className="t-muted">Aucun setup ni trade sur 7 jours.</span>}
      </div>
      <div className="t-dim t-sans" style={{ fontSize: 10.5, marginTop: 6 }}>Raté : R qu&apos;aurait donné le setup. Pris et hors setup : R de ton trade.</div>
    </Card>
  )
}

type Corr = SessionData["corr"]
const shortLabel = (sym: string) => ({ NAS100: "US100", XAUUSD: "Or" } as Record<string, string>)[sym] ?? sym
const tinyLabel = (sym: string) => ({ US500: "500", NAS100: "100", US30: "30", EURUSD: "EU", GBPUSD: "GU", XAUUSD: "Or" } as Record<string, string>)[sym] ?? sym

/** Volatilité du jour : régime (rang de l'amplitude récente sur 3 mois) et part de l'amplitude moyenne déjà faite. */
function VolLine({ m }: { m: SessionMarket }) {
  const v = m.vol!
  const unit = m.symbol === "EURUSD" || m.symbol === "GBPUSD" ? 10_000 : 1
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }} title={`Amplitude moyenne sur 20 jours : ${fmt(v.adr * unit, 1)} ${unit > 1 ? "pips" : "pts"}. Amplitude récente au rang ${fmt(v.pctile * 100, 0)} % des 3 derniers mois.`}>
      <Pill tone={v.regime === "agité" ? "down" : v.regime === "calme" ? undefined : "amber"}>Vol. {v.regime}</Pill>
      <div style={{ flex: 1 }}><div className="t-gauge"><i style={{ width: `${Math.min(100, v.usedPct)}%`, background: v.usedPct >= 100 ? "var(--t-down)" : v.usedPct >= 75 ? "var(--t-amber)" : "var(--t-up)" }} /></div></div>
      <span className="t-num t-muted" style={{ fontSize: 10.5, whiteSpace: "nowrap" }}>{fmt(v.usedPct, 0)} % de l&apos;ADR</span>
    </div>
  )
}

/** Solidité du détecteur sur ce marché : R moyen, marge d'erreur, verdict, et R moyen par régime de volatilité. */
function EdgeLine({ m }: { m: SessionMarket }) {
  const e = m.edge
  if (!e) return <span className="t-dim t-sans" style={{ fontSize: 11 }}>1 mois : pas assez de setups terminés</span>
  const reg = m.byRegime.filter((r) => r.n > 0).map((r) => `${r.regime} ${r.avgR == null ? "—" : fmtSigned(r.avgR, 2)} R (${r.n})`).join(" · ")
  return (
    <span className="t-sans" style={{ fontSize: 11, lineHeight: 1.4 }} title={`Setups du dernier mois (données M15) : R moyen ${fmtSigned(e.mean, 2)}, marge d'erreur à 95 % de ${fmtSigned(e.lo, 2)} à ${fmtSigned(e.hi, 2)} R. Probabilité que la vraie moyenne soit positive : ${fmt(e.pPositive * 100, 0)} %.${e.missing ? ` Il faudrait environ ${e.needed} setups pour conclure.` : ""}\nPar régime de volatilité : ${reg || "—"}`}>
      <span className="t-dim">1 mois : {e.n} setups · </span><b className={tone_(e.mean)}>{fmtSigned(e.mean, 2)} R</b>
      <span className="t-dim"> [{fmtSigned(e.lo, 1)} ; {fmtSigned(e.hi, 1)}]</span>{" "}
      <Pill tone={e.verdict === "avantage probable" ? "up" : e.verdict === "perte probable" ? "down" : undefined}>{e.verdict}</Pill>
    </span>
  )
}

/** Setups en cours dans le même sens effectif sur des marchés liés : c'est un seul pari. */
function LinkedSetups({ markets, corr }: { markets: SessionMarket[]; corr: Corr }) {
  const live = markets.filter((m) => m.setup && (m.setup.state === "attente" || m.setup.state === "entree"))
  if (live.length < 2) return null
  const groups: SessionMarket[][] = []
  for (const m of live) {
    const g = groups.find((g) => g.every((x) => ((corr[x.symbol]?.[m.symbol] ?? 0) * x.setup!.dir * m.setup!.dir) >= 0.6))
    if (g) g.push(m); else groups.push([m])
  }
  const big = groups.filter((g) => g.length > 1)
  if (!big.length) return null
  return (
    <>
      {big.map((g) => {
        const rhos = g.flatMap((a, i) => g.slice(i + 1).map((b) => Math.abs(corr[a.symbol]?.[b.symbol] ?? 0)))
        const avg = rhos.reduce((x, y) => x + y, 0) / rhos.length
        const risk = combinedRisk(g.map((m) => ({ market: m.symbol, dir: m.setup!.dir, riskUsd: 1 })), corr)
        return (
          <div key={g.map((m) => m.symbol).join()} className="t-sans" style={{ background: "linear-gradient(90deg, rgba(255,158,27,.16), rgba(255,158,27,.04))", borderBottom: "1px solid rgba(255,158,27,.4)", padding: "7px 12px", fontSize: 12.5 }}>
            <b className="t-amber">⚠ Même pari :</b> {g.map((m) => m.label).join(", ")} ont un setup dans le même sens et sont corrélés à {fmt(avg, 2)}. Les prendre tous revient à risquer ≈ <b>{fmt(risk.combined, 1)} fois</b> ton risque par trade : prends le plus propre, ou divise le risque.
          </div>
        )
      })}
    </>
  )
}

/** Matrice des corrélations horaires sur 10 jours entre les 6 marchés. */
function CorrCard({ markets, corr }: { markets: SessionMarket[]; corr: Corr }) {
  const syms = markets.map((m) => m.symbol).filter((s) => corr[s])
  if (syms.length < 2) return null
  const cell = (v: number | null) => {
    if (v == null) return { background: "#141414", color: "var(--t-dim)" }
    const a = Math.min(1, Math.abs(v)) * 0.75
    return { background: v >= 0 ? `rgba(78,164,255,${a})` : `rgba(255,158,27,${a})`, color: Math.abs(v) > 0.5 ? "#fff" : "var(--t-muted)" }
  }
  return (
    <Card title="Corrélations" sub="horaires, 10 jours">
      <div style={{ display: "grid", gridTemplateColumns: `44px repeat(${syms.length}, 1fr)`, gap: 2 }}>
        <span />
        {syms.map((s) => <span key={s} className="t-sans t-dim" style={{ fontSize: 9.5, textAlign: "center" }} title={shortLabel(s)}>{tinyLabel(s)}</span>)}
        {syms.map((a) => (
          <span key={a} style={{ display: "contents" }}>
            <span className="t-sans t-muted" style={{ fontSize: 10, alignSelf: "center" }}>{shortLabel(a)}</span>
            {syms.map((b) => { const v = corr[a]?.[b] ?? null; return <span key={b} className="t-num" title={`${shortLabel(a)} / ${shortLabel(b)} : ${v == null ? "—" : fmtSigned(v, 2)}`} style={{ ...cell(a === b ? null : v), fontSize: 9.5, textAlign: "center", padding: "4px 0", borderRadius: 2 }}>{a === b ? "" : v == null ? "—" : fmt(v, 2)}</span> })}
          </span>
        ))}
      </div>
      <div className="t-dim t-sans" style={{ fontSize: 10.5, marginTop: 6 }}>Bleu : bougent ensemble · orange : en sens inverse. Au-dessus de 0,6, deux trades dans le même sens font un seul pari.</div>
    </Card>
  )
}

/** Biais fondamental résumé (macro et positionnement), facteurs principaux au survol ; détail dans THES. */
function FundPill({ f }: { f: Fund | null | undefined }) {
  if (!f) return null
  const title = `Fond ${f.label} (score ${fmtSigned(f.score, 2)}, macro et positionnement, horizon de quelques semaines)\n${f.top.map((t) => `${t.vote > 0 ? "▲" : "▼"} ${t.label} : ${t.value}`).join("\n")}\nDétail : THES`
  return <span title={title}><Pill tone={f.dir === 1 ? "up" : f.dir === -1 ? "down" : undefined}>Fond {f.dir === 1 ? "▲" : f.dir === -1 ? "▼" : "="} {f.label}</Pill></span>
}

/** Jours fériés et séances raccourcies : bandeau si aujourd'hui est concerné, sinon rappel des 10 prochains jours. */
function HolidayBar({ now }: { now: number }) {
  const today = new Date(now).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" })
  const list = upcomingHolidays(today, 10)
  if (!list.length) return null
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })
  const names = (ms: string[]) => ms.map(shortLabel).join(", ")
  const cur = list.find((h) => h.date === today)
  const next = list.filter((h) => h.date > today).slice(0, 3)
  return (
    <div className="t-sans" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "6px 12px", borderBottom: "1px solid var(--t-line)", fontSize: 12, background: cur ? "rgba(255,90,95,.08)" : undefined }}>
      {cur && <><Pill tone={cur.severity === "faible" ? "amber" : "down"}>Aujourd&apos;hui</Pill><b>{cur.text}</b><span className="t-muted">· {names(cur.markets)}</span></>}
      {next.length > 0 && <span className="t-muted" style={{ marginLeft: cur ? 12 : 0 }}>À venir :</span>}
      {next.map((h) => <span key={h.date} title={`${h.text} · ${names(h.markets)}`}><Pill tone={h.severity === "fermé" ? "down" : "amber"}>{day(h.date)}</Pill> <span className="t-muted">{h.text}</span></span>)}
    </div>
  )
}

type WatchedNews = { title: string; url: string; source: string; impact: "high" | "medium" | "low"; official: boolean; markets: string[]; keywords: string[]; at: number | null }
/** Fil d'actualité filtré sur les marchés tradés ; mots-clés modifiables (alerte dans le navigateur). */
function NewsCard() {
  const { myMarkets, newsKeywords, setNewsKeywords } = useTerminal()
  const url = `/api/terminal/data/newswatch?m=${encodeURIComponent(myMarkets.join(","))}&k=${encodeURIComponent(newsKeywords.join(","))}`
  const { data } = useApi<{ now: number; pending: boolean; items: WatchedNews[] }>(url, 5 * 60_000)
  const [edit, setEdit] = useState(false)
  const ago = (t: number | null) => { if (t == null || !data) return ""; const m = Math.round((data.now - t) / 60_000); return m < 60 ? `${m} min` : `${Math.round(m / 60)} h` }
  return (
    <Card title="Actualités de tes marchés" right={<button className="t-btn" style={{ fontSize: 11, padding: "0 6px" }} onClick={() => setEdit((e) => !e)}>Mots-clés</button>}>
      {edit && (
        <div style={{ marginBottom: 8 }}>
          <input style={{ width: "100%", background: "#050505", border: "1px solid var(--t-line2)", color: "var(--t-fg)", padding: "4px 6px", fontSize: 12, fontFamily: "var(--t-sans)" }} defaultValue={newsKeywords.join(", ")} placeholder="Powell, Lagarde, tariff…"
            onBlur={(e) => setNewsKeywords(e.target.value.split(",").map((k) => k.trim()).filter(Boolean).slice(0, 20))} />
          <div className="t-dim t-sans" style={{ fontSize: 11, marginTop: 3 }}>Séparés par des virgules, en anglais (la presse est en anglais). Un titre qui en contient un déclenche une alerte.</div>
        </div>
      )}
      {!data ? <Loading /> : !data.items.length ? <p className="t-dim t-sans" style={{ fontSize: 12 }}>{data.pending ? "Presse mondiale en cours de chargement." : "Rien sur tes marchés depuis 24 h."}</p> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 300, overflowY: "auto" }}>
          {data.items.slice(0, 12).map((n) => (
            <a key={n.url + n.title} href={n.url} target="_blank" rel="noreferrer" className="t-sans" style={{ fontSize: 12, lineHeight: 1.35, color: "inherit", textDecoration: "none", borderLeft: `2px solid ${n.keywords.length ? "var(--t-amber)" : n.impact === "high" ? "var(--t-down)" : "var(--t-line2)"}`, paddingLeft: 7 }}>
              <div>{n.title}</div>
              <div className="t-dim" style={{ fontSize: 10.5, marginTop: 1 }}>
                {ago(n.at)} · {n.source}{n.markets.length ? ` · ${n.markets.map(shortLabel).join(", ")}` : ""}{n.keywords.length ? <b className="t-amber"> · {n.keywords.join(", ")}</b> : null}
              </div>
            </a>
          ))}
        </div>
      )}
    </Card>
  )
}

