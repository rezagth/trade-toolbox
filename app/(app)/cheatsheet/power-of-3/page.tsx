import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function PowerOf3Diagram() {
  return (
    <div className="space-y-4">
      {/* AMD Bullish day */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">AMD Journée Haussière — Accumulation → Manipulation → Distribution</p>
        <svg viewBox="0 0 520 220" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Power of 3 bullish">
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Open price line */}
          <line x1="10" y1="148" x2="510" y2="148" stroke="#e5e7eb" strokeWidth="1.5" strokeDasharray="6 3" opacity="0.6" />
          <text x="14" y="140" fill="#e5e7eb" fontSize="9" fontFamily="monospace">Open</text>

          {/* Phase A — Accumulation */}
          <rect x="20" y="185" width="140" height="12" rx="2" fill="#6366f1" fillOpacity="0.3" />
          <text x="90" y="195" textAnchor="middle" fill="#a5b4fc" fontSize="8" fontFamily="monospace" fontWeight="bold">A — Accumulation</text>
          <text x="90" y="208" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">Asie / pré-market</text>

          {/* Accumulation candles — ranging near open */}
          {[[40, 148, 155], [70, 140, 150], [100, 148, 158], [130, 142, 152], [155, 147, 155]].map(([x, o, c]) => (
            <g key={x}>
              <line x1={x} y1={Math.min(o,c)-5} x2={x} y2={Math.max(o,c)+5} stroke="#9aa3b2" strokeWidth="1" />
              <rect x={x-7} y={Math.min(o,c)} width="14" height={Math.max(Math.abs(c-o),3)} rx="1" fill={c<o?"#ff4d6d":"#27e6a3"} opacity="0.6" />
            </g>
          ))}

          {/* Phase M — Manipulation (price drops to grab SSL) */}
          <rect x="170" y="185" width="140" height="12" rx="2" fill="#ec4899" fillOpacity="0.25" />
          <text x="240" y="195" textAnchor="middle" fill="#ec4899" fontSize="8" fontFamily="monospace" fontWeight="bold">M — Manipulation</text>
          <text x="240" y="208" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">London — spike baissier / SSL sweep</text>

          {/* SSL target during manipulation */}
          <line x1="160" y1="178" x2="310" y2="178" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <text x="165" y="175" fill="#38bdf8" fontSize="7" fontFamily="monospace">SSL</text>

          {/* Manipulation candles — drop below open */}
          <line x1="185" y1="140" x2="185" y2="162" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="177" y="142" width="16" height="18" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="220" y1="148" x2="220" y2="175" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="212" y="152" width="16" height="22" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="255" y1="155" x2="255" y2="182" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="247" y="160" width="16" height="20" rx="2" fill="#ff4d6d" opacity="0.7" />
          {/* Sweep label */}
          <text x="255" y="200" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">Sweep SSL</text>
          <polygon points="255,202 251,208 259,208" fill="#38bdf8" opacity="0.5" />

          {/* Phase D — Distribution (real bullish move) */}
          <rect x="320" y="185" width="180" height="12" rx="2" fill="#27e6a3" fillOpacity="0.2" />
          <text x="410" y="195" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace" fontWeight="bold">D — Distribution</text>
          <text x="410" y="208" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">NY session — vrai move haussier</text>

          {/* Distribution candles — strong rally */}
          <line x1="295" y1="128" x2="295" y2="172" stroke="#27e6a3" strokeWidth="2" />
          <rect x="287" y="130" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="330" y1="98" x2="330" y2="138" stroke="#27e6a3" strokeWidth="2" />
          <rect x="322" y="100" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.9" />
          <line x1="365" y1="70" x2="365" y2="108" stroke="#27e6a3" strokeWidth="2" />
          <rect x="357" y="72" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.9" />
          <line x1="400" y1="48" x2="400" y2="82" stroke="#27e6a3" strokeWidth="2" />
          <rect x="392" y="50" width="16" height="34" rx="2" fill="#27e6a3" opacity="0.9" />
          <line x1="435" y1="32" x2="435" y2="62" stroke="#27e6a3" strokeWidth="2" />
          <rect x="427" y="32" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.9" />

          {/* BSL target at the top */}
          <line x1="320" y1="25" x2="510" y2="25" stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
          <text x="325" y="19" fill="#38bdf8" fontSize="7" fontFamily="monospace">BSL target</text>

          {/* Close near high */}
          <text x="460" y="32" fill="#27e6a3" fontSize="8" fontFamily="monospace">Close ≈ High</text>
        </svg>
      </div>

      {/* AMD Bearish day */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">AMD Journée Baissière — Manipulation sur BSL puis Distribution baissière</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Power of 3 bearish">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Open */}
          <line x1="10" y1="80" x2="510" y2="80" stroke="#e5e7eb" strokeWidth="1.5" strokeDasharray="6 3" opacity="0.5" />
          <text x="14" y="72" fill="#e5e7eb" fontSize="9" fontFamily="monospace">Open</text>

          {/* A — ranging near open */}
          {[[40,78,85],[70,80,88],[100,75,82],[130,78,86],[155,80,87]].map(([x,o,c]) => (
            <g key={x}>
              <line x1={x} y1={Math.min(o,c)-5} x2={x} y2={Math.max(o,c)+5} stroke="#9aa3b2" strokeWidth="1" />
              <rect x={x-7} y={Math.min(o,c)} width="14" height={Math.max(Math.abs(c-o),3)} rx="1" fill={c<o?"#ff4d6d":"#27e6a3"} opacity="0.6" />
            </g>
          ))}
          <text x="90" y="105" textAnchor="middle" fill="#a5b4fc" fontSize="8" fontFamily="monospace">A</text>

          {/* BSL target above for manipulation */}
          <line x1="160" y1="38" x2="310" y2="38" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <text x="165" y="34" fill="#38bdf8" fontSize="7" fontFamily="monospace">BSL</text>

          {/* Manipulation — spike up */}
          <line x1="185" y1="55" x2="185" y2="82" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="177" y="58" width="16" height="22" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="220" y1="40" x2="220" y2="76" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="212" y="42" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="255" y1="32" x2="255" y2="68" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="247" y="35" width="16" height="25" rx="2" fill="#27e6a3" opacity="0.7" />
          <text x="240" y="105" textAnchor="middle" fill="#ec4899" fontSize="8" fontFamily="monospace">M</text>
          <text x="255" y="28" textAnchor="middle" fill="#38bdf8" fontSize="7" fontFamily="monospace">Sweep BSL</text>

          {/* Distribution — strong drop */}
          <line x1="293" y1="45" x2="293" y2="92" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="285" y="55" width="16" height="36" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="330" y1="70" x2="330" y2="130" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="322" y="80" width="16" height="44" rx="2" fill="#ff4d6d" opacity="0.9" />
          <line x1="367" y1="100" x2="367" y2="158" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="359" y="110" width="16" height="44" rx="2" fill="#ff4d6d" opacity="0.9" />
          <line x1="404" y1="128" x2="404" y2="178" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="396" y="138" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.9" />
          <line x1="441" y1="152" x2="441" y2="188" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="433" y="155" width="16" height="30" rx="2" fill="#ff4d6d" opacity="0.85" />

          {/* SSL target below */}
          <line x1="290" y1="195" x2="510" y2="195" stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
          <text x="295" y="205" fill="#38bdf8" fontSize="7" fontFamily="monospace">SSL target</text>
          <text x="410" y="105" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">D</text>
          <text x="458" y="155" fill="#ff4d6d" fontSize="8" fontFamily="monospace">Close ≈ Low</text>
        </svg>
      </div>

      {/* Weekly AMD */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">AMD Hebdomadaire — structure sur 5 jours</p>
        <svg viewBox="0 0 520 110" className="w-full rounded-lg bg-[#0b0d12]" aria-label="AMD weekly">
          {/* Days */}
          {["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"].map((day, i) => {
            const x = 20 + i * 96
            return (
              <g key={day}>
                <rect x={x} y="8" width="86" height="95" rx="4"
                  fill={i === 0 ? "#6366f1" : i <= 1 ? "#ec4899" : "#27e6a3"}
                  fillOpacity="0.06"
                  stroke={i === 0 ? "#6366f1" : i <= 1 ? "#ec4899" : "#27e6a3"}
                  strokeWidth="0.5" opacity="0.6" />
                <text x={x + 43} y="24" textAnchor="middle"
                  fill={i === 0 ? "#a5b4fc" : i <= 1 ? "#ec4899" : "#27e6a3"}
                  fontSize="9" fontFamily="monospace" fontWeight="bold">{day}</text>
                <text x={x + 43} y="42" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">
                  {i === 0 ? "Accumulation" : i === 1 ? "Manipulation" : i === 2 ? "Direction" : i === 3 ? "Distribution" : "Clôture"}
                </text>
                <text x={x + 43} y="58" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">
                  {i === 0 ? "Range/Setup" : i === 1 ? "Faux move" : i === 2 ? "Vrai move" : i === 3 ? "Extension" : "Fin de move"}
                </text>
                <text x={x + 43} y="90" textAnchor="middle"
                  fill={i === 0 ? "#a5b4fc" : i <= 1 ? "#ec4899" : "#27e6a3"}
                  fontSize="8" fontFamily="monospace">
                  {i === 0 ? "A" : i === 1 ? "M" : i === 2 ? "D" : i === 3 ? "D" : "D"}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

export default function PowerOf3Page() {
  return (
    <ConceptLayout
      title="Power of 3"
      shortTitle="AMD"
      color="text-violet-400"
      bgColor="bg-violet-400/5"
      borderColor="border-violet-400/20"
      definition="Modèle de delivery ICT en 3 phases : Accumulation (range / construction), Manipulation (faux move qui grab la liquidité), Distribution (vrai move directionnel). S'applique sur chaque timeframe : daily, weekly, monthly."
      logic="ICT enseigne que les institutions livrent le prix en 3 phases distinctes sur chaque période. En journalier : le marché ouvre, range un peu (Accumulation), puis fait un mouvement trompeur dans la direction opposée à l'intention finale (Manipulation — souvent un sweep de SSL pour un jour haussier), avant de délivrer le vrai move vers la target (Distribution). Ce modèle explique pourquoi le prix revient souvent au niveau de l'open avant de partir, et pourquoi le move London est souvent contraire au move NY. Identifier quelle phase tu es dans change radicalement comment tu interprètes le marché."
      rules={[
        {
          title: "Les 3 phases et leurs caractéristiques",
          items: [
            "Accumulation : range autour du open price. Volume faible. Souvent la session asiatique. Patience — pas de trade.",
            "Manipulation : spike contra-directionnel. Sweep de SSL (pour un jour haussier) ou BSL (pour un jour baissier). C'est l'IDM. Souvent Londres matin.",
            "Distribution : vrai move impulsif vers la target. Fort momentum. Session NY principalement.",
            "Jour haussier : Open → Manipulation baissière (grab SSL) → Fort rally → Close près du high.",
            "Jour baissier : Open → Manipulation haussière (grab BSL) → Fort dump → Close près du low.",
          ],
        },
        {
          title: "Utilisation pratique",
          items: [
            "Note l'Open price chaque jour — c'est ta référence A/D pour classer les moves.",
            "Si le marché drop en dessous de l'open en London : c'est probablement la manipulation → cherche le long après le sweep.",
            "Si le marché monte au-dessus de l'open en London : c'est probablement la manipulation → cherche le short après le sweep.",
            "Ne pas trader la phase de manipulation dans son sens — c'est un piège.",
            "La Distribution (vrai move) se fait souvent pendant la NY KZ — c'est là qu'on entre.",
          ],
        },
        {
          title: "AMD hebdomadaire",
          items: [
            "Lundi : Accumulation. Range/indécision. Peu de trades.",
            "Mardi : souvent la Manipulation. Faux move pour piéger.",
            "Mercredi/Jeudi : Distribution. Le vrai move de la semaine.",
            "Vendredi : clôture positions, souvent reversal ou range.",
            "Application : cherche le lundi/mardi range, entre dans le sens du move Mercredi après confirmation.",
          ],
        },
      ]}
      checklist={[
        { label: "Open journalier / hebdomadaire noté" },
        { label: "Phase identifiée : A, M, ou D ?" },
        { label: "Phase M reconnue = ne pas trader dans son sens" },
        { label: "Triple confirmation : sweepé SSL/BSL + CHoCH + zone PD" },
        { label: "On est en phase D (NY) pour l'entrée principale" },
        { label: "Close target identifiée (BSL ou SSL suivant)" },
      ]}
      mistakes={[
        "Entrer dans le sens de la Manipulation en pensant que c'est le vrai move.",
        "Oublier de noter l'Open price — c'est la référence AMD de base.",
        "Trader la phase d'Accumulation (Asie) agressivement — c'est la phase 'no trade'.",
        "Chercher des trades en NY qui vont contre le move London si Londres était déjà en Distribution.",
        "Appliquer AMD mécaniquement sans confirmation de structure (CHoCH, sweep, OB).",
      ]}
      diagrams={<PowerOf3Diagram />}
      placeholderImages={[
        { label: "AMD haussier complet sur daily chart" },
        { label: "Manipulation London → Distribution NY" },
        { label: "AMD weekly — Lundi range, Mercredi move" },
        { label: "Open price comme référence AMD" },
      ]}
    />
  )
}
