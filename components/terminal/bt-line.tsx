"use client"

import { BACKTEST, BT_PERIODS } from "@/lib/terminal/backtest-verdict"
import { fmtSigned, Pill } from "./ui"

const tone_ = (v: number) => (v > 0 ? "t-up" : v < 0 ? "t-down" : "")

/** Verdict du backtest 2019-2026 du setup sur ce marché. */
export function BtLineView({ symbol }: { symbol: string }) {
  const b = BACKTEST[symbol]
  const per = (p: [number, number, number]) => p.map((v, i) => `${BT_PERIODS[i]} ${fmtSigned(v, 2)} R`).join(" · ")
  if (!b) return <span className="t-dim t-sans" style={{ fontSize: 11 }}>Backtest 2019-2026 : marché non testé</span>
  return (
    <span className="t-sans" style={{ fontSize: 11, lineHeight: 1.4 }}
      title={`Backtest de ton setup (biais, CRT H4 dans un FVG, CISD M15), données minute de 2019 à novembre 2026, spread compris.\nCible côté opposé du range (règle du détecteur) : ${b.opposite.trades} trades, ${b.opposite.win} % gagnants, ${fmtSigned(b.opposite.avgR, 3)} R par trade (${per(b.opposite.periods)}).\nCible au milieu du range : ${b.mid.trades} trades, ${b.mid.win} % gagnants, ${fmtSigned(b.mid.avgR, 3)} R par trade (${per(b.mid.periods)}).\n${b.note}`}>
      <span className="t-dim">Backtest 2019-2026 : </span><b className={tone_(b.opposite.avgR)}>{fmtSigned(b.opposite.avgR, 2)} R</b>
      <span className="t-dim"> (cible milieu {fmtSigned(b.mid.avgR, 2)} R) </span>
      <Pill tone={b.label === "perdant" ? "down" : b.label === "légèrement perdant" ? "amber" : undefined}>{b.label}</Pill>
    </span>
  )
}
