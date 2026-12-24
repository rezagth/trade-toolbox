"use client"

import { Bot, Boxes, Dices, FlaskConical, Gauge, Layers, Sigma } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { RobotVue } from "@/components/terminal/panels-bot"
import { LabPanel, type LabPrefill } from "@/components/terminal/panels-lab"
import { CorrPanel } from "@/components/terminal/panels-market"
import { FactorsPanel, PairPanel } from "@/components/terminal/panels-pro"
import { BacktestPanel, QuantStatsPanel, RegressionPanel } from "@/components/terminal/panels-quant"
import { PanelBoundary, SymbolInput } from "@/components/terminal/chrome"
import { fmt } from "@/components/terminal/ui"
import { useGlossaryHover } from "@/components/terminal/glossary"
import { ThemeCtx } from "@/components/terminal/theme"
import type { TradeR } from "@/lib/quant/calc"
import { inOs, openApp } from "@/lib/os/bridge"
import { lireAdresse, SECTIONS, VUES } from "@/lib/quant/vues"
import { resolveSymbol } from "@/lib/terminal/symbols"
import { Atelier } from "./atelier"
import { ecris, lis, R } from "./kit"
import { PortefeuilleMarches, PortefeuilleRobot } from "./portefeuille"
import { Regimes } from "./regimes"
import { PlanRisque, Simulateur } from "./risque"
import { Poste, Sante, useBot, useExec } from "./robot"

const ICONES: Record<string, ReactNode> = { poste: <Gauge size={16} />, robot: <Bot size={16} />, atelier: <FlaskConical size={16} />, labo: <Layers size={16} />, portefeuille: <Boxes size={16} />, risque: <Dices size={16} />, stats: <Sigma size={16} /> }

function Etat() {
  const { data: d } = useBot(), { data: s } = useExec()
  return <div className="q-etat">
    <span><span className="t-dot" data-on={s && s.config.configured && !s.paused && !s.halt ? "1" : "0"} />Robot <b>{!s ? "…" : !s.config.configured ? "non configuré" : s.halt ? "arrêt automatique" : s.paused ? "arrêté" : "actif"}</b></span>
    {s?.broker && <span>Démo <b>{fmt(s.broker.balance, 0)} {s.broker.currency}</b></span>}
    {d && <><span>Ouvertes <b>{d.open.length}</b></span><span>Ce mois <b className={d.month.realizedR < 0 ? "t-down" : "t-up"}>{R(d.month.realizedR, 1)}</b></span><span>Test <b>{d.forward.trades} trades</b></span></>}
  </div>
}

export function Quant() {
  const [vue, setVue] = useState<string | null>(null), [sym, setSym] = useState("XAUUSD"), [envoi, setEnvoi] = useState<{ nom: string; t: TradeR[] } | null>(null), [pre, setPre] = useState<LabPrefill | null>(null)
  useGlossaryHover()
  const lu = useRef(false)
  useEffect(() => { if (lu.current) return; lu.current = true; const a = lireAdresse(window.location.search), v = a?.vue ?? lis("vue", "poste"); setVue(VUES[v] ? v : "poste"); setSym(resolveSymbol(a?.sym ?? lis("sym", "XAUUSD"))?.symbol ?? "XAUUSD"); if (window.location.search) window.history.replaceState(null, "", window.location.pathname) }, [])
  useEffect(() => { if (vue) { ecris("vue", vue); ecris("sym", sym) } }, [vue, sym])
  const aller = useCallback((v: string) => { setVue(v); document.querySelector(".q-defile")?.scrollTo(0, 0) }, [])
  // Un clic sur un marché dans un tableau : les écrans quant restent ici, le reste s'ouvre dans le terminal
  const go = useCallback((s: string, fn?: string) => { const a = lireAdresse(`?go=${fn ?? "QNT"}&s=${s}`); if (a) { if (a.sym) setSym(a.sym); aller(a.vue) } else openApp("terminal", `/terminal?go=${encodeURIComponent(`${s} ${fn}`)}`, true) }, [aller])
  if (!vue) return <div className="t-root q-root" data-theme="moderne" />
  const sec = vue.split(".")[0], S = SECTIONS.find((x) => x.id === sec)!, avecSym = ["stats.profil", "stats.regimes", "stats.regression"].includes(vue)
  const corps = (() => {
    switch (vue) {
      case "poste": return <Poste aller={aller} />
      case "robot.sante": return <Sante />
      case "robot.pilotage": case "robot.signaux": case "robot.regles": case "robot.actions": case "robot.suivi": case "robot.investisseur": return <RobotVue vue={vue.slice(6) as "pilotage"} />
      case "atelier": return <Atelier simuler={(nom, t) => { setEnvoi({ nom, t }); aller("risque.compte") }} labo={(p) => { setPre(p); aller("labo") }} />
      case "labo": return <LabPanel key={pre ? JSON.stringify(pre) : "vide"} prefill={pre} />
      case "portefeuille.marches": return <PortefeuilleMarches />
      case "portefeuille.robot": return <PortefeuilleRobot />
      case "risque.compte": return <Simulateur envoi={envoi} />
      case "risque.plan": return <PlanRisque />
      case "stats.profil": return <QuantStatsPanel symbol={sym} />
      case "stats.regimes": return <Regimes sym={sym} />
      case "stats.regression": return <RegressionPanel symbol={sym} />
      case "stats.correlations": return <CorrPanel go={go} />
      case "stats.facteurs": return <FactorsPanel go={go} />
      case "stats.paires": return <PairPanel go={go} />
      default: return <BacktestPanel go={go} />
    }
  })()
  return (<ThemeCtx.Provider value="moderne">
    <div className="t-root q-root" data-theme="moderne">
      <header className="q-top"><div className="q-marque"><i>Σ</i>Quant</div><Etat />{!inOs() && <a className="t-btn" href="/">Bureau</a>}</header>
      <div className="q-corps">
        <nav className="q-rail" aria-label="Sections">{SECTIONS.map((x) => <button key={x.id} data-on={x.id === sec ? "1" : "0"} aria-current={x.id === sec ? "page" : undefined} onClick={() => aller(lis(`sous:${x.id}`, "") && VUES[lis(`sous:${x.id}`, "")] ? lis(`sous:${x.id}`, "") : x.vues[0][0])}>{ICONES[x.id]}<span>{x.nom}</span></button>)}<small>Le robot ne trade que sur le compte démo. Ces mesures décrivent le passé, elles ne garantissent rien.</small></nav>
        <div className="q-vue">
          {S.vues.length > 1 && <div className="q-sous" role="tablist">{S.vues.map(([k, n]) => <button key={k} role="tab" aria-selected={k === vue} data-on={k === vue ? "1" : "0"} onClick={() => { ecris(`sous:${sec}`, k); aller(k) }}>{n}</button>)}</div>}
          {avecSym && <div className="t-bar"><span className="t-muted">Marché</span><SymbolInput value={sym} onCommit={(s) => setSym(resolveSymbol(s)?.symbol ?? sym)} />{["XAUUSD", "NAS100", "US500", "US30", "EURUSD", "GBPUSD"].map((s) => <button key={s} className="q-puce" data-on={s === sym ? "1" : "0"} onClick={() => setSym(s)}>{s}</button>)}</div>}
          <div className="q-defile t-pb"><PanelBoundary key={`${vue}:${avecSym ? sym : ""}`} label={VUES[vue]}>{corps}</PanelBoundary></div>
        </div>
      </div>
    </div>
  </ThemeCtx.Provider>)
}
