"use client"

import { useState } from "react"
import type { getWeeklyPlan } from "@/lib/terminal/weekly-plan"
import { AlertBtn, Card, ErrorBox, fmt, fmtSigned, Loading, Pill, tone, useApi } from "./ui"
import { upcomingHolidays } from "@/lib/terminal/holidays"
import { useCfd } from "./cfd"

type Data = Awaited<ReturnType<typeof getWeeklyPlan>>
type Mkt = Data["markets"][number]

const day = (ms: number) => new Date(ms).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })

const outcomeTone = (o: string | null) => (o === "objectif atteint" ? "up" : o === "invalidé" ? "down" : o === "zone touchée, en cours" ? "amber" : undefined) as "up" | "down" | "amber" | undefined
const trendPill = (k: string, v: number) => <Pill tone={v === 1 ? "up" : v === -1 ? "down" : undefined}>{k} {v === 1 ? "▲" : v === -1 ? "▼" : "–"}</Pill>

/**
 * Échelle de prix verticale : zones FVG (bandes), niveaux (traits), zones des scénarios (cadre),
 * prix de clôture avant la semaine et, si la semaine a commencé, sa fourchette haut-bas.
 */
function Ladder({ m, near }: { m: Mkt; near: { top: number; bottom: number; side: string; tf: string; t: number }[] }) {
  const p = m.plan!, r = m.result, d = m.decimals, H = 250
  const { px } = useCfd(m.symbol)
  const prices = [p.price, ...p.levels.map((l) => l.price), ...near.flatMap((g) => [g.top, g.bottom]), ...(r ? [r.high, r.low] : []),
    ...(p.bull ? [p.bull.zone.top, p.bull.zone.bottom, ...(p.bull.target ? [p.bull.target.price] : [])] : []),
    ...(p.bear ? [p.bear.zone.top, p.bear.zone.bottom, ...(p.bear.target ? [p.bear.target.price] : [])] : [])]
  const lo = Math.min(...prices), hi = Math.max(...prices), pad = (hi - lo || 1) * 0.05
  const y = (v: number) => ((hi + pad - v) / (hi - lo + 2 * pad)) * H
  // Étiquettes de niveaux : on écarte celles qui se chevauchent
  const lab = [...p.levels].sort((a, b) => b.price - a.price).map((l) => ({ ...l, y: y(l.price) }))
  for (let i = 1; i < lab.length; i++) if (lab[i].y - lab[i - 1].y < 13) lab[i].y = lab[i - 1].y + 13
  const zone = (z: { top: number; bottom: number }, c: string, key: string, label?: string) => (
    <div key={key} style={{ position: "absolute", left: 0, right: 0, top: y(z.top), height: Math.max(2, y(z.bottom) - y(z.top)), background: c, borderRadius: 2 }}>{label && <span className="t-sans" style={{ position: "absolute", left: 10, top: 1, fontSize: 9.5, color: "var(--xd8d8d8,#d8d8d8)" }}>{label}</span>}</div>
  )
  return (
    <div style={{ position: "relative", height: H, margin: "4px 0 4px 0", display: "flex", gap: 0 }}>
      <div style={{ position: "relative", width: 110, flex: "none", borderRight: "1px solid var(--t-line)" }}>
        {near.map((g) => zone(g, g.side === "haussier" ? "rgba(47,210,127,.16)" : "rgba(255,90,95,.16)", `${g.tf}${g.t}`, `FVG ${g.tf}`))}
        {r && <div title="Fourchette de la semaine" style={{ position: "absolute", left: 2, width: 4, top: y(r.high), height: Math.max(2, y(r.low) - y(r.high)), background: "var(--t-blue)", borderRadius: 2 }} />}
      </div>
      <div style={{ position: "relative", flex: 1 }}>
        {p.bull && <div style={{ position: "absolute", left: 0, right: 0, top: y(p.bull.zone.top), height: Math.max(3, y(p.bull.zone.bottom) - y(p.bull.zone.top)), border: "1px solid var(--t-up)", background: "rgba(47,210,127,.08)", borderRadius: 3 }}><span className="t-sans t-up" style={{ position: "absolute", left: 5, top: 1, fontSize: 10, fontWeight: 600 }}>Zone d&apos;achat</span></div>}
        {p.bear && <div style={{ position: "absolute", left: 0, right: 0, top: y(p.bear.zone.top), height: Math.max(3, y(p.bear.zone.bottom) - y(p.bear.zone.top)), border: "1px solid var(--t-down)", background: "rgba(255,90,95,.08)", borderRadius: 3 }}><span className="t-sans t-down" style={{ position: "absolute", left: 5, top: 1, fontSize: 10, fontWeight: 600 }}>Zone de vente</span></div>}
        {lab.map((l) => (
          <div key={l.label}>
            <div style={{ position: "absolute", left: -110, right: 0, top: y(l.price), borderTop: "1px dashed var(--x454545,#454545)" }} />
            <span className="t-sans" style={{ position: "absolute", right: 4, top: l.y - 7, fontSize: 10.5, color: "var(--t-muted)", whiteSpace: "nowrap", background: "rgba(18,18,18,.85)", padding: "0 3px", borderRadius: 2 }}>{l.label} <span className="t-num" style={{ color: "var(--t-fg)" }}>{fmt(px(l.price), d)}</span></span>
          </div>
        ))}
        <div style={{ position: "absolute", left: -110, right: 0, top: y(p.price), borderTop: "2px solid var(--t-amber)" }} />
      </div>
      <span className="t-pill amber" style={{ position: "absolute", left: 104, transform: "translateX(-100%)", top: y(p.price) - 9, zIndex: 2 }}>Clôture {fmt(px(p.price), d)}</span>
    </div>
  )
}

function MarketPlan({ m }: { m: Mkt }) {
  const p = m.plan, r = m.result, d = m.decimals
  const { px, off } = useCfd(m.symbol)
  if (!p) return <Card title={m.label}><span className="t-muted">Données Daily indisponibles.</span></Card>
  const near = [...p.fvgW.map((g) => ({ ...g, tf: "hebdo" })), ...p.fvgD.map((g) => ({ ...g, tf: "Daily" }))]
    .sort((a, b) => Math.abs((a.top + a.bottom) / 2 - p.price) - Math.abs((b.top + b.bottom) / 2 - p.price)).slice(0, 4)
  const high = m.events.filter((e) => e.impact === "high")
  return (
    <Card
      title={<b className="t-amber" style={{ fontSize: 14 }}>{m.label}</b>}
      sub={<span style={{ display: "inline-flex", gap: 4 }}>{trendPill("M", p.trends.M)}{trendPill("H", p.trends.W)}{trendPill("D", p.trends.D)}</span>}
      right={p.main ? <Pill tone={p.main === "haussier" ? "up" : "down"}>Principal : {p.main}</Pill> : <Pill>Pas de scénario principal</Pill>}
      tone={p.main === "haussier" ? "up" : p.main === "baissier" ? "down" : undefined}
    >
      <Ladder m={m} near={near} />
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
        {[...(p.bull ? [{ label: "Zone d'achat (haut)", price: p.bull.zone.top }] : []), ...(p.bear ? [{ label: "Zone de vente (bas)", price: p.bear.zone.bottom }] : []), ...p.levels]
          .map((l) => <AlertBtn key={l.label} symbol={m.symbol} level={l.price} price={r?.close ?? p.price} note={`${l.label} ${m.label} (plan de la semaine)`} label={`${l.label} ${fmt(px(l.price), d)}`} />)}
        <span className="t-dim t-sans" style={{ fontSize: 10.5, alignSelf: "center" }}>{off != null ? "prix CFD" : "prix du contrat à terme (règle l'écart dans POST)"}</span>
      </div>
      <div className="t-sans" style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, marginTop: 6 }}>
        {p.bull ? <div><span className="t-up" style={{ fontWeight: 600 }}>▲ Haussier</span> <span className="t-muted">{p.bull.text}</span>{r?.bull && <> <Pill tone={outcomeTone(r.bull)}>{r.bull}</Pill></>}</div>
          : <div className="t-dim">▲ Pas de zone d&apos;achat sous le prix.</div>}
        {p.bear ? <div><span className="t-down" style={{ fontWeight: 600 }}>▼ Baissier</span> <span className="t-muted">{p.bear.text}</span>{r?.bear && <> <Pill tone={outcomeTone(r.bear)}>{r.bear}</Pill></>}</div>
          : <div className="t-dim">▼ Pas de zone de vente au-dessus du prix.</div>}
      </div>
      {high.length > 0 && (
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
          {high.slice(0, 6).map((e) => <Pill key={`${e.at}${e.event}`} tone="down">{day(e.at)} · {e.currency} {e.event}</Pill>)}
          {high.length > 6 && <span className="t-dim">+{high.length - 6}</span>}
        </div>
      )}
      {r && <div className="t-sans" style={{ borderTop: "1px solid var(--t-line)", paddingTop: 6, marginTop: 8, fontSize: 12 }}>Semaine ({r.days} j) : <b className={`t-num ${tone(r.changePct)}`}>{fmtSigned(r.changePct)} %</b> <span className="t-muted t-num">H {fmt(px(r.high), d)} · B {fmt(px(r.low), d)} · dernier {fmt(px(r.close), d)}</span></div>}
    </Card>
  )
}

/** Plan de la semaine : figé le dimanche soir (première ouverture), résultat recalculé jusqu'au vendredi. */
export function WeekPanel() {
  const [week, setWeek] = useState<string | null>(null)
  const { data, error } = useApi<Data>(`/api/terminal/data/wplan${week ? `?w=${week}` : ""}`, 10 * 60_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Plan de la semaine…" />
  const label = new Date(`${data.week}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
  return (
    <div>
      <div className="t-bar" style={{ gap: 10 }}>
        <button className="t-btn" onClick={() => setWeek(data.prevWeek)}>◀ Semaine précédente</button>
        <b>Semaine du {label}</b>
        {data.nextWeek && <button className="t-btn" onClick={() => setWeek(data.nextWeek)}>Semaine suivante ▶</button>}
        <span className="t-dim">Plan établi le {new Date(data.builtAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}, puis figé</span>
      </div>
      <div className="t-pad">
        {(() => { const hs = upcomingHolidays(data.week, 6); return hs.length ? (
          <div className="t-sans" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10, padding: "8px 10px", border: "1px solid rgba(255,90,95,.35)", background: "rgba(255,90,95,.06)", borderRadius: 5, fontSize: 12 }}>
            <b className="t-down">Jours spéciaux cette semaine :</b>
            {hs.map((h) => <span key={h.date}><Pill tone={h.severity === "fermé" ? "down" : "amber"}>{new Date(`${h.date}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })}</Pill> {h.text}</span>)}
          </div>
        ) : null })()}
        <div className="t-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(380px, 100%), 1fr))" }}>{data.markets.map((m) => <MarketPlan key={m.symbol} m={m} />)}</div>
        <p className="t-dim t-sans" style={{ marginTop: 10, fontSize: 11 }}>Barre bleue : fourchette de la semaine en cours. Seules les annonces fortes sont listées. Niveaux et FVG calculés sur les bougies Daily des contrats à terme (Yahoo) clôturées avant la semaine. Les scénarios donnent les zones où chercher ton setup (CRT H4 puis CISD M15), pas des ordres.</p>
      </div>
    </div>
  )
}
