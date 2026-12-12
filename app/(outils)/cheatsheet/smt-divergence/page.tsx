import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function SMTDiagram() {
  return (
    <div className="space-y-4">
      {/* SMT Bearish — two correlated pairs diverge at high */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">SMT Baissier — EUR/USD fait nouveau high, GBP/USD échoue</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="SMT divergence bearish">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Chart 1 — EUR/USD (makes new high) */}
          <text x="14" y="24" fill="#22d3ee" fontSize="9" fontFamily="monospace" fontWeight="bold">EUR/USD</text>

          {/* First high */}
          <line x1="55" y1="130" x2="55" y2="170" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="47" y="110" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="90" y1="95" x2="90" y2="135" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="82" y="78" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="125" y1="58" x2="125" y2="98" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="117" y="42" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.8" />
          {/* First high point */}
          <circle cx="133" cy="42" r="3" fill="#22d3ee" opacity="0.9" />

          {/* Pullback */}
          <line x1="160" y1="60" x2="160" y2="105" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="152" y="65" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="195" y1="82" x2="195" y2="130" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="187" y="88" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.6" />

          {/* Second high — EUR/USD makes new high (higher) */}
          <line x1="230" y1="42" x2="230" y2="88" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="222" y="25" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="265" y1="20" x2="265" y2="58" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="257" y="18" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />
          {/* New high — higher than first */}
          <circle cx="273" cy="18" r="3" fill="#22d3ee" opacity="0.9" />
          <text x="215" y="13" fill="#22d3ee" fontSize="8" fontFamily="monospace">Nouveau HH ↑</text>

          {/* Line connecting first and second highs of EUR */}
          <line x1="133" y1="42" x2="273" y2="18" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 2" opacity="0.5" />

          {/* Separator */}
          <line x1="310" y1="5" x2="310" y2="205" stroke="#1f2430" strokeWidth="1" strokeDasharray="3 2" />

          {/* Chart 2 — GBP/USD (fails to make new high) */}
          <text x="320" y="24" fill="#f97316" fontSize="9" fontFamily="monospace" fontWeight="bold">GBP/USD</text>

          {/* First high */}
          <line x1="360" y1="130" x2="360" y2="172" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="352" y="112" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="395" y1="95" x2="395" y2="135" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="387" y="78" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="428" y1="62" x2="428" y2="95" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="420" y="46" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />
          <circle cx="436" cy="46" r="3" fill="#f97316" opacity="0.9" />

          {/* Pullback */}
          <line x1="455" y1="65" x2="455" y2="108" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="447" y="70" width="16" height="36" rx="2" fill="#ff4d6d" opacity="0.65" />

          {/* Second high — GBP fails to reach first high (lower high) */}
          <line x1="490" y1="70" x2="490" y2="110" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="482" y="60" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.65" />
          <circle cx="498" cy="60" r="3" fill="#f97316" opacity="0.9" />
          <text x="380" y="55" fill="#f97316" fontSize="8" fontFamily="monospace">LH — Échec ↓</text>

          {/* Line connecting first and second highs of GBP — going DOWN */}
          <line x1="436" y1="46" x2="498" y2="60" stroke="#f97316" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.7" />

          {/* SMT label */}
          <rect x="320" y="155" width="180" height="40" rx="4" fill="#f43f5e" fillOpacity="0.1" stroke="#f43f5e" strokeWidth="0.5" />
          <text x="410" y="172" textAnchor="middle" fill="#f43f5e" fontSize="9" fontFamily="monospace" fontWeight="bold">SMT DIVERGENCE !</text>
          <text x="410" y="186" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Signal de faiblesse → Reversal</text>
        </svg>
      </div>

      {/* SMT Bullish */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">SMT Haussier — GBP/USD fait nouveau low, EUR/USD tient</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="SMT divergence bullish">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* EUR/USD — holds higher low */}
          <text x="14" y="18" fill="#22d3ee" fontSize="9" fontFamily="monospace" fontWeight="bold">EUR/USD — Tient (HL)</text>

          <line x1="45" y1="68" x2="45" y2="40" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="37" y="55" width="16" height="25" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="82" y1="95" x2="82" y2="62" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="74" y="80" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="118" y1="120" x2="118" y2="88" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="110" y="108" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.8" />
          {/* First low */}
          <circle cx="118" cy="138" r="3" fill="#22d3ee" opacity="0.9" />

          {/* Bounce */}
          <line x1="150" y1="115" x2="150" y2="145" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="142" y="100" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.65" />
          <line x1="185" y1="90" x2="185" y2="118" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="177" y="78" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.65" />

          {/* Second decline — EUR holds = Higher Low */}
          <line x1="220" y1="110" x2="220" y2="140" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="212" y="118" width="16" height="26" rx="2" fill="#ff4d6d" opacity="0.75" />
          <line x1="255" y1="120" x2="255" y2="148" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="247" y="128" width="16" height="22" rx="2" fill="#ff4d6d" opacity="0.7" />
          {/* Second low — HIGHER than first = HL */}
          <circle cx="263" cy="148" r="3" fill="#22d3ee" opacity="0.9" />
          <text x="235" y="168" textAnchor="middle" fill="#22d3ee" fontSize="8" fontFamily="monospace">HL — Tient ↑</text>

          {/* Line EUR: going UP (HL) */}
          <line x1="118" y1="138" x2="263" y2="148" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.6" />

          {/* Separator */}
          <line x1="310" y1="5" x2="310" y2="200" stroke="#1f2430" strokeWidth="1" strokeDasharray="3 2" />

          {/* GBP/USD — makes lower low */}
          <text x="320" y="18" fill="#f97316" fontSize="9" fontFamily="monospace" fontWeight="bold">GBP/USD — Échoue (LL)</text>

          <line x1="350" y1="68" x2="350" y2="40" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="342" y="55" width="16" height="25" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="387" y1="95" x2="387" y2="62" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="379" y="80" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="422" y1="120" x2="422" y2="88" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="414" y="108" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.8" />
          <circle cx="422" cy="138" r="3" fill="#f97316" opacity="0.9" />

          <line x1="450" y1="112" x2="450" y2="140" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="442" y="100" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.65" />

          {/* GBP makes new LL — lower than first low */}
          <line x1="487" y1="128" x2="487" y2="162" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="479" y="140" width="16" height="26" rx="2" fill="#ff4d6d" opacity="0.85" />
          <circle cx="487" cy="168" r="3" fill="#f97316" opacity="0.9" />
          <text x="448" y="182" textAnchor="middle" fill="#f97316" fontSize="8" fontFamily="monospace">LL — Plus bas ↓</text>

          {/* Line GBP: going DOWN (LL) */}
          <line x1="422" y1="138" x2="487" y2="168" stroke="#f97316" strokeWidth="1.5" strokeDasharray="4 2" opacity="0.7" />

          {/* SMT label */}
          <rect x="320" y="22" width="175" height="32" rx="4" fill="#27e6a3" fillOpacity="0.1" stroke="#27e6a3" strokeWidth="0.5" />
          <text x="407" y="36" textAnchor="middle" fill="#27e6a3" fontSize="9" fontFamily="monospace" fontWeight="bold">SMT DIVERGENCE</text>
          <text x="407" y="48" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Signal de force → Reversal ↑</text>
        </svg>
      </div>

      {/* Correlation pairs */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Paires corrélées utilisées pour le SMT</p>
        <svg viewBox="0 0 520 110" className="w-full rounded-lg bg-[#0b0d12]" aria-label="SMT correlated pairs">
          {[
            { a: "EUR/USD", b: "GBP/USD", rel: "Corrélés ↑↑", color: "#22d3ee" },
            { a: "EUR/USD", b: "DXY",     rel: "Inversés ↑↓", color: "#f97316" },
            { a: "NAS100",  b: "SP500",   rel: "Corrélés ↑↑", color: "#27e6a3" },
            { a: "GOLD",    b: "DXY",     rel: "Inversés ↑↓", color: "#fbbf24" },
          ].map((pair, i) => {
            const x = 10 + i * 128
            return (
              <g key={i}>
                <rect x={x} y="8" width="118" height="95" rx="6" fill="#0b0d12" stroke={pair.color} strokeWidth="0.5" opacity="0.8" />
                <text x={x + 59} y="28" textAnchor="middle" fill={pair.color} fontSize="9" fontFamily="monospace" fontWeight="bold">{pair.a}</text>
                <text x={x + 59} y="44" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">vs</text>
                <text x={x + 59} y="60" textAnchor="middle" fill={pair.color} fontSize="9" fontFamily="monospace" fontWeight="bold">{pair.b}</text>
                <rect x={x + 20} y="68" width="78" height="16" rx="3" fill={pair.color} fillOpacity="0.15" />
                <text x={x + 59} y="80" textAnchor="middle" fill={pair.color} fontSize="8" fontFamily="monospace">{pair.rel}</text>
                <text x={x + 59} y="98" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">
                  {pair.rel.includes("Corrélés") ? "même direction" : "directions opposées"}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

export default function SMTDivergencePage() {
  return (
    <ConceptLayout
      title="SMT Divergence"
      shortTitle="SMT"
      color="text-fuchsia-400"
      bgColor="bg-fuchsia-400/5"
      borderColor="border-fuchsia-400/20"
      definition="Smart Money Technique Divergence : deux instruments corrélés (EUR/USD et GBP/USD par exemple) divergent — l'un fait un nouveau high/low tandis que l'autre échoue. Signal de faiblesse du mouvement en cours et de retournement potentiel."
      logic="Si deux marchés sont corrélés, ils devraient se comporter de la même façon — faire les mêmes highs et les mêmes lows ensemble. Quand l'un d'eux échoue à confirmer un swing, les institutions sont en train de distribuer (vendre) sur le marché qui fait le nouveau high, en utilisant la faiblesse de son corrélé comme signal. La SMT divergence est une signature des smart money : ils poussent l'un des marchés pour créer de la liquidité pendant que l'autre révèle la vraie direction. En trading : SMT bearish = un corrélé fait HH mais l'autre fait LH → affaiblissement, cherche le short. SMT bullish = un corrélé fait LL mais l'autre fait HL → force cachée, cherche le long."
      rules={[
        {
          title: "Identifier une SMT Divergence",
          items: [
            "Ouvre deux graphiques de paires corrélées côte à côte (ex: EUR/USD et GBP/USD en H1).",
            "SMT Baissier : EUR/USD fait un nouveau high (HH) → GBP/USD fait un high plus bas (LH) = divergence.",
            "SMT Haussier : GBP/USD fait un nouveau low (LL) → EUR/USD fait un low plus haut (HL) = divergence.",
            "Pour les indices : NAS100 fait HH mais SP500 fait LH = SMT baissier.",
            "Pour le Forex avec DXY : si EUR monte (DXY baisse attendu) mais DXY ne baisse pas = SMT.",
            "Le swing doit être clairement visible sur le même timeframe sur les deux charts.",
          ],
        },
        {
          title: "Utilisation opérationnelle",
          items: [
            "La SMT seule n'est pas un signal d'entrée — c'est une confirmation.",
            "Combine SMT avec : zone OB/FVG dans la zone de divergence, CHoCH LTF, killzone actif.",
            "Exemple : EUR/USD en zone OB + SMT baissier visible avec GBP/USD = confirmation forte pour le short.",
            "La divergence doit être sur le même timeframe d'analyse — SMT en H4 confirmé en H1.",
            "Plus la SMT est visible sur un HTF (H4, D1), plus elle est significative.",
          ],
        },
        {
          title: "Paires corrélées à surveiller",
          items: [
            "EUR/USD & GBP/USD : corrélation positive forte — doivent bouger ensemble.",
            "EUR/USD & DXY : corrélation inverse — si EUR monte, DXY doit baisser.",
            "NAS100 & SP500 : corrélation positive — indices US doivent bouger ensemble.",
            "Gold & DXY : corrélation inverse — or vs dollar.",
            "En Crypto : BTC & ETH corrélés — divergence = signal sur l'un des deux.",
          ],
        },
      ]}
      checklist={[
        { label: "Deux instruments corrélés ouverts" },
        { label: "Même timeframe sur les deux charts" },
        { label: "Divergence clairement visible (HH vs LH ou LL vs HL)" },
        { label: "Zone PD présente sur le marché principal" },
        { label: "Killzone active au moment de la divergence" },
        { label: "CHoCH LTF confirmatoire" },
      ]}
      mistakes={[
        "Trader la SMT seule sans zone PDA ni contexte de structure.",
        "Comparer des timeframes différents sur les deux charts — la comparaison doit be identique.",
        "Forcer une divergence quand les deux charts sont quasiment identiques — si c'est limite, ce n'est pas une SMT.",
        "Oublier que la corrélation peut changer en période de risk-off/risk-on fort.",
        "Utiliser la SMT pour rentrer dans le sens de la divergence (ex: acheter le marché qui chute alors que le corrélé tient) — la force est du côté du marché qui TIENT, pas de celui qui chute.",
      ]}
      diagrams={<SMTDiagram />}
      placeholderImages={[
        { label: "SMT baissier EUR/USD vs GBP/USD H1" },
        { label: "SMT haussier NAS100 vs SP500 H4" },
        { label: "SMT + OB zone — entrée confluente" },
        { label: "SMT avec DXY inverse — exemple Forex" },
      ]}
    />
  )
}
