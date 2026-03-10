import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function LiquidityDiagram() {
  return (
    <div className="space-y-4">
      {/* Buy-side and sell-side pools on a range */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">BSL / SSL sur un range — où se trouvent les stops</p>
        <svg viewBox="0 0 520 230" className="w-full rounded-lg bg-[#0b0d12]" aria-label="BSL SSL sur range">
          {[50, 90, 130, 170, 210].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* BSL zone above range */}
          <rect x="10" y="22" width="500" height="28" fill="#38bdf8" fillOpacity="0.08" />
          <line x1="10" y1="22" x2="510" y2="22" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.7" />
          <text x="260" y="40" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="bold" fontFamily="monospace">BSL — Buy-Side Liquidity</text>
          <text x="260" y="52" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.7">Stops des shorts + stops des longs breakout piégés</text>

          {/* SSL zone below range */}
          <rect x="10" y="185" width="500" height="30" fill="#38bdf8" fillOpacity="0.08" />
          <line x1="10" y1="215" x2="510" y2="215" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.7" />
          <text x="260" y="198" textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="bold" fontFamily="monospace">SSL — Sell-Side Liquidity</text>
          <text x="260" y="211" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.7">Stops des longs + stops des shorts breakout piégés</text>

          {/* Range candles */}
          {[
            [60,  130, 165], [95,  120, 158], [130, 135, 172], [165, 115, 152],
            [200, 128, 168], [235, 110, 148], [270, 130, 165], [305, 118, 155],
            [340, 125, 162], [375, 112, 150],
          ].map(([x, open, close]) => (
            <g key={x}>
              <line x1={x} y1={Math.min(open, close) - 6} x2={x} y2={Math.max(open, close) + 6} stroke={close < open ? "#ff4d6d" : "#27e6a3"} strokeWidth="1.2" />
              <rect x={x - 8} y={Math.min(open, close)} width="16" height={Math.abs(close - open) || 4} rx="2" fill={close < open ? "#ff4d6d" : "#27e6a3"} opacity="0.65" />
            </g>
          ))}

          {/* Range box */}
          <rect x="50" y="100" width="340" height="90" fill="none" stroke="#9aa3b2" strokeWidth="0.5" strokeDasharray="4 3" opacity="0.3" />
          <text x="220" y="222" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace" opacity="0.5">Consolidation / Range</text>

          {/* Arrows showing where stops sit */}
          <line x1="450" y1="110" x2="450" y2="50" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" opacity="0.5" />
          <polygon points="450,28 446,42 454,42" fill="#38bdf8" opacity="0.7" />
          <text x="470" y="85" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.8">Stops</text>
          <text x="470" y="97" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.8">shorts</text>

          <line x1="450" y1="180" x2="450" y2="210" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 2" opacity="0.5" />
          <polygon points="450,213 446,200 454,200" fill="#38bdf8" opacity="0.7" />
          <text x="470" y="192" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.8">Stops</text>
          <text x="470" y="204" fill="#38bdf8" fontSize="8" fontFamily="monospace" opacity="0.8">longs</text>
        </svg>
      </div>

      {/* Price delivery — SSL to BSL */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Delivery ICT — Le marché se déplace de liquidité en liquidité</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Liquidity delivery cycle">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* SSL pool 1 */}
          <rect x="10" y="160" width="120" height="20" fill="#38bdf8" fillOpacity="0.1" />
          <line x1="10" y1="160" x2="130" y2="160" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="65" y="178" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">SSL₁</text>

          {/* Price sweeps SSL1, bounces */}
          <line x1="50" y1="140" x2="50" y2="172" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="42" y="155" width="16" height="15" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="80" y1="125" x2="80" y2="162" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="72" y="110" width="16" height="40" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Arrow label */}
          <text x="50" y="190" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">① Sweep SSL</text>

          {/* BSL pool 1 — next target */}
          <rect x="100" y="28" width="120" height="20" fill="#38bdf8" fillOpacity="0.1" />
          <line x1="100" y1="28" x2="220" y2="28" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="160" y="20" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">BSL₁</text>

          {/* Rally from SSL1 to BSL1 */}
          <line x1="120" y1="72" x2="120" y2="108" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="112" y="55" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="160" y1="42" x2="160" y2="78" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="152" y="25" width="16" height="40" rx="2" fill="#27e6a3" opacity="0.85" />

          {/* Arrow */}
          <line x1="100" y1="135" x2="155" y2="55" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="2 2" opacity="0.4" />
          <text x="115" y="100" fill="#9aa3b2" fontSize="7" fontFamily="monospace" opacity="0.7">② Rally</text>
          <text x="150" y="50" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">③ Sweep BSL</text>

          {/* SSL pool 2 — further down */}
          <rect x="230" y="155" width="120" height="20" fill="#38bdf8" fillOpacity="0.1" />
          <line x1="230" y1="155" x2="350" y2="155" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="290" y="185" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">SSL₂</text>

          {/* Drop from BSL1 to SSL2 */}
          <line x1="200" y1="30" x2="200" y2="75" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="192" y="38" width="16" height="35" rx="2" fill="#ff4d6d" opacity="0.75" />
          <line x1="240" y1="55" x2="240" y2="120" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="232" y="62" width="16" height="55" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="280" y1="90" x2="280" y2="162" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="272" y="100" width="16" height="58" rx="2" fill="#ff4d6d" opacity="0.8" />

          <text x="255" y="118" fill="#9aa3b2" fontSize="7" fontFamily="monospace" opacity="0.7">④ Drop</text>
          <text x="295" y="180" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">⑤ Sweep SSL</text>

          {/* BSL pool 2 */}
          <rect x="355" y="22" width="110" height="20" fill="#38bdf8" fillOpacity="0.1" />
          <line x1="355" y1="22" x2="465" y2="22" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="410" y="15" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">BSL₂</text>

          {/* Recovery */}
          <line x1="330" y1="105" x2="330" y2="165" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="322" y="80" width="16" height="45" rx="2" fill="#27e6a3" opacity="0.75" />
          <line x1="370" y1="55" x2="370" y2="100" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="362" y="32" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="410" y1="28" x2="410" y2="65" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="402" y="18" width="16" height="35" rx="2" fill="#27e6a3" opacity="0.85" />

          <text x="370" y="15" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">⑥ Sweep BSL</text>

          {/* Cycle arrow */}
          <text x="260" y="205" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace" opacity="0.6">Le prix se déplace toujours vers la prochaine liquidité disponible</text>
        </svg>
      </div>
    </div>
  )
}

export default function LiquidityPage() {
  return (
    <ConceptLayout
      title="Liquidité BSL/SSL"
      shortTitle="LIQ"
      color="text-sky-400"
      bgColor="bg-sky-400/5"
      borderColor="border-sky-400/20"
      definition="Le marché ICT se déplace en permanence de pool de liquidité en pool de liquidité. La Buy-Side Liquidity (BSL) se trouve au-dessus des highs; la Sell-Side Liquidity (SSL) se trouve en-dessous des lows."
      logic="Les institutions ont besoin de contreparties pour entrer en position — elles ne peuvent pas acheter 1 milliard sans qu'un vendeur existe. Ces contreparties sont les traders retail dont les stop losses se déclenchent au même endroit. La BSL (stops des shorts + stops des longs en breakout attendu) est au-dessus des highs visibles. La SSL (stops des longs + stops des shorts en faux breakdown) est en-dessous des lows visibles. Le marché est donc attiré par ces zones comme un aimant — les institutions y vont pour se faire remplir, puis ils font reverser le prix. Comprendre où est la liquidité = comprendre la prochaine direction probable."
      rules={[
        {
          title: "Localiser la BSL et la SSL",
          items: [
            "BSL : au-dessus de chaque swing high, EQH, previous day high, previous week high, Asian high.",
            "SSL : en-dessous de chaque swing low, EQL, previous day low, previous week low, Asian low.",
            "Les niveaux HTF (weekly, daily) contiennent plus de liquidité que les niveaux intraday.",
            "Identifie la pool de liquidité la plus proche dans la direction du biais — c'est souvent la prochaine cible.",
            "La liquidité 'non touchée' (untapped) est plus magnétique que celle déjà sweepée.",
          ],
        },
        {
          title: "Liquidity run — comment ça se passe",
          items: [
            "Le prix monte pour aller chercher la BSL voisine (raids les stops courts, déclenche les acheteurs breakout).",
            "Après le sweep, les institutions ont leur contrepartie — elles peuvent reverser ou continuer.",
            "Si le biais est baissier : le sweep de BSL est suivi d'une distribution (vente) forte.",
            "Si le biais est haussier : le sweep de SSL est suivi d'une accumulation (achat) forte.",
            "Toujours regarder la liquidité dans les deux sens : où est la BSL ? où est la SSL ?",
          ],
        },
        {
          title: "Types de pools de liquidité",
          items: [
            "Equal Highs/Lows (EQH/EQL) : liquidité la plus visible — cible prioritaire.",
            "Previous Day/Week High-Low (PDH/PDL, PWH/PWL) : liquidity institutionnelle majeure.",
            "Asian Session High/Low : souvent sweepée pendant London ou NY.",
            "Swing highs/lows évidents : tout niveau que TOUS les traders voient = liquidité concentrée.",
            "Stop raid : mouvement rapide vers la liquidité suivi d'un retournement — signature institutionnelle.",
          ],
        },
      ]}
      checklist={[
        { label: "BSL identifiée au-dessus (swing highs, EQH, PDH)" },
        { label: "SSL identifiée en-dessous (swing lows, EQL, PDL)" },
        { label: "Biais HTF déterminé (vers BSL ou SSL)" },
        { label: "Pool de liquidité la plus proche = prochaine cible" },
        { label: "Sweep observé (mèche au-delà, clôture en-dessous)" },
        { label: "Réaction après sweep = signal d'entrée" },
      ]}
      mistakes={[
        "Trader dans la direction du sweep sans attendre le rejet — le sweep est un signal de contre-direction.",
        "Ignorer la liquidité HTF : la PDH peut être la vraie cible alors que tu fixes le swing H1.",
        "Confondre continuation et liquidity run — un vrai breakout ne revient pas rapidement en zone.",
        "Ne pas identifier la liquidité dans les deux directions avant de trader.",
        "Oublier que la liquidité une fois sweepée est consommée — ne compte plus comme pool active.",
      ]}
      diagrams={<LiquidityDiagram />}
      placeholderImages={[
        { label: "BSL sweepée — reversal H4" },
        { label: "SSL sweepée — continuation haussière" },
        { label: "PDH/PDL comme target de liquidité" },
        { label: "Asian high sweepé en London session" },
      ]}
    />
  )
}
