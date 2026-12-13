"use client"

import { useState } from "react"
import { EcoPanel, RiskPanel } from "./panels-macro"
import { GlobalLiquidityPanel, SurpriseIndexPanel } from "./panels-macroadv"
import { BreadthPanel, LiquidityPanel, RecessionPanel, SentimentPanel, SurprisePanel, TopicPanel, VolPanel } from "./panels-world"
import { Tabs } from "./ui"

type Go = (s: string, fn?: string) => void
type EcoTab = "overview" | "inflation" | "labor" | "growth" | "housing"
type FinTab = "credit" | "liq" | "gliq" | "rec"
type SentTab = "risk" | "fg" | "vol" | "breadth"
type SurpTab = "ccy" | "us"

/** USEC : vue d'ensemble (ancien ECO), inflation, emploi, croissance et immobilier américains réunis en onglets. */
export function UsEconomyPanel({ initial = "overview" }: { initial?: EcoTab }) {
  const [tab, setTab] = useState<EcoTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<EcoTab> value={tab} onChange={setTab} options={[["overview", "Vue d'ensemble"], ["inflation", "Inflation"], ["labor", "Emploi"], ["growth", "Croissance"], ["housing", "Immobilier"]]} /></div>
      {tab === "overview" ? <EcoPanel /> : <TopicPanel key={tab} topic={tab} />}
    </div>
  )
}

/** USFIN : crédit, liquidité de la Fed, liquidité mondiale et risque de récession réunis en onglets. */
export function UsFinancePanel({ initial = "credit" }: { initial?: FinTab }) {
  const [tab, setTab] = useState<FinTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<FinTab> value={tab} onChange={setTab} options={[["credit", "Crédit"], ["liq", "Liquidité de la Fed"], ["gliq", "Liquidité mondiale"], ["rec", "Récession"]]} /></div>
      {tab === "credit" ? <TopicPanel key="credit" topic="credit" /> : tab === "liq" ? <LiquidityPanel /> : tab === "gliq" ? <GlobalLiquidityPanel /> : <RecessionPanel />}
    </div>
  )
}

/** SENT : risk-on / risk-off, peur et avidité, volatilité et largeur du marché réunis en onglets (anciens RISK, VOL, BRDT). */
export function MarketSentimentPanel({ initial = "risk" }: { initial?: SentTab }) {
  const [tab, setTab] = useState<SentTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<SentTab> value={tab} onChange={setTab} options={[["risk", "Risk-on / risk-off"], ["fg", "Peur et avidité"], ["vol", "Volatilité"], ["breadth", "Largeur du marché"]]} /></div>
      {tab === "risk" ? <RiskPanel /> : tab === "fg" ? <SentimentPanel /> : tab === "vol" ? <VolPanel /> : <BreadthPanel />}
    </div>
  )
}

/** ESI : surprises par devise et détail américain (ancien SURP) réunis en onglets. */
export function SurprisesPanel({ go, initial = "ccy" }: { go: Go; initial?: SurpTab }) {
  const [tab, setTab] = useState<SurpTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<SurpTab> value={tab} onChange={setTab} options={[["ccy", "Par devise"], ["us", "États-Unis, chiffre par chiffre"]]} /></div>
      {tab === "ccy" ? <SurpriseIndexPanel go={go} /> : <SurprisePanel />}
    </div>
  )
}
