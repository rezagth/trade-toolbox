"use client"

import { useState } from "react"
import { BreadthPanel, LiquidityPanel, RecessionPanel, TopicPanel } from "./panels-world"
import { Tabs } from "./ui"

type EcoTab = "inflation" | "labor" | "growth" | "housing"
type FinTab = "credit" | "liq" | "rec" | "breadth"

/** USEC : inflation, emploi, croissance et immobilier américains réunis en onglets. */
export function UsEconomyPanel({ initial = "inflation" }: { initial?: EcoTab }) {
  const [tab, setTab] = useState<EcoTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<EcoTab> value={tab} onChange={setTab} options={[["inflation", "Inflation"], ["labor", "Emploi"], ["growth", "Croissance"], ["housing", "Immobilier"]]} /></div>
      <TopicPanel key={tab} topic={tab} />
    </div>
  )
}

/** USFIN : crédit, liquidité de la Fed, risque de récession et largeur du marché réunis en onglets. */
export function UsFinancePanel({ initial = "credit" }: { initial?: FinTab }) {
  const [tab, setTab] = useState<FinTab>(initial)
  return (
    <div>
      <div className="t-bar"><Tabs<FinTab> value={tab} onChange={setTab} options={[["credit", "Crédit"], ["liq", "Liquidité de la Fed"], ["rec", "Récession"], ["breadth", "Largeur du marché"]]} /></div>
      {tab === "credit" ? <TopicPanel key="credit" topic="credit" /> : tab === "liq" ? <LiquidityPanel /> : tab === "rec" ? <RecessionPanel /> : <BreadthPanel />}
    </div>
  )
}
