"use client"

import { useEffect, useMemo, useState } from "react"
import { CRITERIA, lotSize, POINT_VALUE, prepWarnings, sessionOf, type CriterionKey, type PrepCtx, type PrepMarket } from "@/lib/terminal/prep-calc"
import type { SessionMarket } from "@/lib/terminal/session"
import { combinedRisk, type Position } from "@/lib/terminal/quant-calc"
import { againstFund, type Fund } from "@/lib/terminal/fundbias-calc"
import { BtLineView } from "./bt-line"
import { useCfd } from "./cfd"
import { fmt, money, postJson } from "./ui"

type Prop = { balance: number; dailyRoom: number | null; marginToFloor: number; riskMaxPct: number; maxTradesPerDay: number; todayTrades: number; lossesToday: number } | null
type Ev = { at: number; currency: string; event: string }

const PV_KEY = "ttb-point-values"
const RISK_KEY = "ttb-prep-risk-pct"
const isFx = (s: string) => s === "EURUSD" || s === "GBPUSD"

/** Fenêtre « Préparer un trade » : checklist du setup pré-remplie par le détecteur, taille de position, avertissements. */
type Corr = Record<string, Record<string, number | null>>
export function PrepModal({ m, prop, events, onClose, corr = {}, exposure = [] }: { m: SessionMarket & { fund?: Fund | null }; prop: Prop; events: Ev[]; onClose: () => void; corr?: Corr; exposure?: Position[] }) {
  const st = m.setup
  const market = m.symbol as PrepMarket
  const { px: cfdPx, off: cfdOff } = useCfd(m.symbol)
  const [dir, setDir] = useState<1 | -1>(st?.dir ?? (m.bias === -1 ? -1 : 1))
  const entry = st?.entry?.price ?? m.price ?? 0
  const initStop = st ? Math.abs(entry - st.extreme) : 0
  const unit = isFx(market) ? 10_000 : 1 // saisie en pips pour le forex
  const [stopTxt, setStopTxt] = useState(initStop ? (initStop * unit).toFixed(isFx(market) ? 1 : 2) : "")
  const rOpp = st && initStop ? ((st.targets.opposite - entry) * st.dir) / initStop : null
  const [checks, setChecks] = useState<Partial<Record<CriterionKey, boolean>>>({
    bias: !!st && m.bias === st.dir, fvg: !!st, crt: !!st, cisd: st?.state === "entree", room: rOpp != null && rOpp >= 2,
  })
  const [riskPct, setRiskPct] = useState(1)
  const [pv, setPv] = useState(POINT_VALUE[market])
  const [saved, setSaved] = useState<string | null>(null)
  useEffect(() => {
    try {
      const r = Number(localStorage.getItem(RISK_KEY)); if (r > 0) setRiskPct(r)
      const all = JSON.parse(localStorage.getItem(PV_KEY) ?? "{}") as Record<string, number>
      if (all[market] > 0) setPv(all[market])
    } catch { /* valeurs par défaut */ }
  }, [market])

  const stopDist = (Number(stopTxt.replace(",", ".")) || 0) / unit
  const balance = prop?.balance ?? 0
  const riskUsd = balance * (riskPct / 100)
  const lots = lotSize(riskUsd, stopDist, pv)
  const now = Date.now()
  const nextEv = events.filter((e) => e.at > now - 5 * 60_000).sort((a, b) => a.at - b.at)[0]
  const minutesToEvent = nextEv ? (nextEv.at - now) / 60_000 : null
  // Risque combiné avec les positions déjà prises (corrélations horaires sur 10 jours)
  const others = exposure.filter((p) => p.market !== market || p.dir !== dir)
  const combo = others.length ? combinedRisk([...others, { market, dir, riskUsd }], corr) : null
  const linkedLabels = combo ? combo.linked.filter((l) => l.a.market === market || l.b.market === market).map((l) => (l.a.market === market ? l.b : l.a).label ?? "") : []
  const linked = combo && linkedLabels.length ? { labels: linkedLabels, combined: combo.combined, alone: riskUsd } : null
  const warnings = useMemo(() => prepWarnings({
    market: m.symbol,
    checks, minutesToEvent, riskUsd, dailyRoom: prop?.dailyRoom ?? null, marginToFloor: prop?.marginToFloor ?? null,
    lossesToday: prop?.lossesToday ?? 0, tradesToday: prop?.todayTrades ?? 0, maxTradesPerDay: prop?.maxTradesPerDay ?? 99, lots, linked,
    againstFund: againstFund(m.fund, dir) ? m.fund!.label : null,
  }), [checks, minutesToEvent, riskUsd, prop, lots, linked, m.fund, dir, m.symbol])

  const save = async () => {
    try {
      localStorage.setItem(RISK_KEY, String(riskPct))
      const all = JSON.parse(localStorage.getItem(PV_KEY) ?? "{}"); all[market] = pv; localStorage.setItem(PV_KEY, JSON.stringify(all))
      const ctx: PrepCtx = {
        fund: !m.fund ? null : m.fund.dir === 0 ? "neutre" : m.fund.dir === dir ? "avec" : "contre",
        vol: m.vol?.regime ?? null,
        linked: !!linked,
        session: sessionOf(Date.now()),
        eventSoon: minutesToEvent != null && minutesToEvent >= -5 && minutesToEvent <= 30,
      }
      await postJson("/api/terminal/prep", { market, dir, checks, stopDist, riskUsd: +riskUsd.toFixed(2), lots, warnings, ctx })
      setSaved("Checklist enregistrée : elle sera reliée à ton trade à l'import.")
    } catch (e) { setSaved(`Échec : ${(e as Error).message}`) }
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.65)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>
      <div className="t-panel" style={{ width: 560, maxWidth: "95vw", maxHeight: "92vh", overflow: "auto", border: "1px solid var(--t-line2)" }} onClick={(e) => e.stopPropagation()}>
        <div className="t-ph"><span className="t-fn">PRÉPARER</span><span className="t-title">{m.label} · {dir === 1 ? "Achat" : "Vente"}</span><span style={{ flex: 1 }} /><button className="t-ico" onClick={onClose} aria-label="Fermer">✕</button></div>
        <div className="t-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="t-row" style={{ gap: 8 }}>
            <button className="t-btn" data-on={dir === 1 ? "1" : "0"} onClick={() => setDir(1)}>Achat</button>
            <button className="t-btn" data-on={dir === -1 ? "1" : "0"} onClick={() => setDir(-1)}>Vente</button>
            <span className="t-muted">Prix {fmt(m.price == null ? null : cfdPx(m.price), m.decimals)}{cfdOff != null ? " (CFD)" : ""}</span>
            {m.fund && <span className={`t-pill ${m.fund.dir === 1 ? "up" : m.fund.dir === -1 ? "down" : ""}`} title={m.fund.top.map((t) => `${t.label} : ${t.value}`).join("\n")}>Fond {m.fund.label}</span>}
          </div>
          <div>
            <div className="t-h">Checklist du setup</div>
            {CRITERIA.map(([k, label]) => (
              <label key={k} style={{ display: "flex", gap: 8, alignItems: "center", padding: "3px 0", cursor: "pointer" }}>
                <input type="checkbox" checked={!!checks[k]} onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))} />
                <span className={checks[k] ? "" : "t-down"}>{label}</span>
              </label>
            ))}
            <div className="t-dim" style={{ fontSize: 11 }}>Pré-cochée par le détecteur ; vérifie sur ton graphique.</div>
          </div>
          <div className="t-grid2" style={{ gap: 8 }}>
            <label>Stop ({isFx(market) ? "pips" : "points"})<input value={stopTxt} onChange={(e) => setStopTxt(e.target.value)} inputMode="decimal" style={{ width: "100%" }} /></label>
            <label>Risque (% du solde)<input type="number" step="0.1" min="0.1" max={prop?.riskMaxPct ?? 5} value={riskPct} onChange={(e) => setRiskPct(Number(e.target.value))} style={{ width: "100%" }} /></label>
            <label title="Gain ou perte en dollars pour 1 lot et un mouvement de 1 du prix (indices : 1 point)">Valeur de 1 {isFx(market) ? "(prix)" : "point"} pour 1 lot ($)<input type="number" value={pv} onChange={(e) => setPv(Number(e.target.value))} style={{ width: "100%" }} /></label>
            <div><span className="t-muted">Solde</span><div><b>{money(balance)}</b></div></div>
          </div>
          <div className="t-row" style={{ gap: 18, alignItems: "baseline" }}>
            <span>Risque <b className="t-amber">{money(riskUsd)}</b></span>
            <span>Taille <b className="t-amber" style={{ fontSize: 18 }}>{lots != null ? `${fmt(lots, 2)} lot` : "—"}</b></span>
            {riskPct > (prop?.riskMaxPct ?? 99) && <span className="t-down">au-dessus du risque max ({prop?.riskMaxPct} %)</span>}
          </div>
          {m.vol && stopDist > 0 && (() => {
            const room = dir === 1 ? m.vol.roomUp : m.vol.roomDown
            const ok = room >= 2 * stopDist
            return <div className="t-sans" style={{ fontSize: 12 }}><span className="t-muted">Amplitude restante dans ce sens (journée moyenne) :</span> <b className={ok ? "t-up" : "t-amber"}>{fmt(room * unit, isFx(market) ? 1 : 2)} {isFx(market) ? "pips" : "pts"}</b> <span className="t-muted">soit {fmt(room / stopDist, 1)} R · déjà {fmt(m.vol.usedPct, 0)} % de l&apos;amplitude moyenne fait aujourd&apos;hui</span></div>
          })()}
          <div><BtLineView symbol={m.symbol} /></div>
          {combo && <div className="t-sans" style={{ fontSize: 12 }}><span className="t-muted">Risque combiné avec tes {others.length} position(s) en cours :</span> <b className={linked ? "t-down" : "t-up"}>{money(combo.combined)}</b> <span className="t-muted">(somme brute {money(combo.sum)})</span></div>}
          {warnings.length > 0 ? (
            <div style={{ border: "1px solid var(--t-down)", background: "#2a0a0a", padding: 8 }}>
              {warnings.map((w) => <div key={w} className="t-down">⚠ {w}</div>)}
            </div>
          ) : <div className="t-up">Tous les critères sont réunis, rien ne bloque.</div>}
          <div className="t-row" style={{ gap: 8 }}>
            <button className="t-btn primary" onClick={save}>Enregistrer la checklist</button>
            <button className="t-btn" onClick={onClose}>Fermer</button>
            {saved && <span className="t-muted">{saved}</span>}
          </div>
          <div className="t-dim" style={{ fontSize: 11 }}>Le stop vient des prix des contrats à terme : reporte la distance, pas le niveau, sur ta plateforme. Rien n&apos;est bloqué, tu décides.</div>
        </div>
      </div>
    </div>
  )
}
