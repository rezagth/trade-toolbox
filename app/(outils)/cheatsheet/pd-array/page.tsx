import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function PDArrayDiagram() {
  const buyArray = [
    { rank: 1, name: "OB Externe (EOB)", color: "#f43f5e", note: "Le plus fort" },
    { rank: 2, name: "Order Block (OB)", color: "#fb923c" },
    { rank: 3, name: "Breaker Block", color: "#f97316" },
    { rank: 4, name: "Mitigation Block", color: "#a855f7" },
    { rank: 5, name: "FVG Externe (EFVG)", color: "#14b8a6" },
    { rank: 6, name: "FVG Interne (IFVG)", color: "#22d3ee" },
    { rank: 7, name: "Volume Imbalance / BPR", color: "#6366f1", note: "Le moins fort" },
  ]

  return (
    <div className="space-y-4">
      {/* Hierarchy visual */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Hiérarchie en zone Discount (acheter) — du plus fort au moins fort</p>
        <svg viewBox="0 0 520 320" className="w-full rounded-lg bg-[#0b0d12]" aria-label="PD Array hierarchy buy side">
          {buyArray.map((item, i) => {
            const y = 20 + i * 40
            const barWidth = 440 - i * 40
            const alpha = 1 - i * 0.1
            return (
              <g key={item.rank}>
                {/* Rank number */}
                <circle cx="32" cy={y + 14} r="12" fill={item.color} fillOpacity="0.2" stroke={item.color} strokeWidth="1" opacity={alpha} />
                <text x="32" y={y + 19} textAnchor="middle" fill={item.color} fontSize="10" fontWeight="bold" fontFamily="monospace" opacity={alpha}>
                  {item.rank}
                </text>
                {/* Bar */}
                <rect x="52" y={y + 4} width={barWidth} height="20" rx="4" fill={item.color} fillOpacity={0.12 * alpha} />
                <rect x="52" y={y + 4} width="4" height="20" rx="2" fill={item.color} fillOpacity="0.8" />
                {/* Label */}
                <text x="62" y={y + 18} fill="#e5e7eb" fontSize="10" fontFamily="monospace" opacity={alpha}>
                  {item.name}
                </text>
                {/* Note */}
                {item.note && (
                  <text x={52 + barWidth + 6} y={y + 18} fill={item.color} fontSize="8" fontFamily="monospace" opacity={alpha}>
                    ← {item.note}
                  </text>
                )}
              </g>
            )
          })}

          {/* Priority arrow */}
          <line x1="14" y1="18" x2="14" y2="298" stroke="#9aa3b2" strokeWidth="1.5" opacity="0.3" />
          <polygon points="14,302 10,290 18,290" fill="#9aa3b2" opacity="0.3" />
          <text x="8" y="165" fill="#9aa3b2" fontSize="8" fontFamily="monospace" opacity="0.4" transform="rotate(-90,8,165)">Priorité décroissante</text>
        </svg>
      </div>

      {/* Where each zone sits on a chart */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Comment appliquer la hiérarchie — choisir la zone la plus forte</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Applying PD array hierarchy">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Discount zone */}
          <rect x="10" y="120" width="500" height="70" fill="#27e6a3" fillOpacity="0.04" />
          <text x="15" y="138" fill="#27e6a3" fontSize="9" fontFamily="monospace" opacity="0.6">DISCOUNT</text>

          {/* Premium zone */}
          <rect x="10" y="10" width="500" height="60" fill="#ff4d6d" fillOpacity="0.04" />
          <text x="15" y="42" fill="#ff4d6d" fontSize="9" fontFamily="monospace" opacity="0.6">PREMIUM</text>

          {/* Midpoint */}
          <line x1="10" y1="85" x2="510" y2="85" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="4 3" opacity="0.4" />
          <text x="490" y="82" textAnchor="end" fill="#9aa3b2" fontSize="8" fontFamily="monospace" opacity="0.5">50%</text>

          {/* EOB in discount — highest priority */}
          <rect x="35" y="148" width="100" height="22" fill="#f43f5e" fillOpacity="0.2" rx="3" />
          <rect x="35" y="148" width="4" height="22" fill="#f43f5e" rx="2" />
          <text x="45" y="163" fill="#f43f5e" fontSize="8" fontFamily="monospace" fontWeight="bold">① EOB</text>
          <text x="45" y="175" fill="#f43f5e" fontSize="7" fontFamily="monospace" opacity="0.7">plus forte</text>

          {/* OB in discount */}
          <rect x="155" y="138" width="85" height="22" fill="#fb923c" fillOpacity="0.18" rx="3" />
          <rect x="155" y="138" width="4" height="22" fill="#fb923c" rx="2" />
          <text x="165" y="153" fill="#fb923c" fontSize="8" fontFamily="monospace" fontWeight="bold">② OB</text>

          {/* FVG in discount */}
          <rect x="260" y="130" width="70" height="18" fill="#22d3ee" fillOpacity="0.15" rx="3" />
          <rect x="260" y="130" width="4" height="18" fill="#22d3ee" rx="2" />
          <text x="270" y="143" fill="#22d3ee" fontSize="8" fontFamily="monospace">⑥ FVG</text>

          {/* Multiple zones note */}
          <rect x="345" y="115" width="155" height="70" rx="4" fill="#0b0d12" stroke="#1f2430" />
          <text x="422" y="130" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Si plusieurs zones :</text>
          <text x="355" y="145" fill="#9aa3b2" fontSize="8" fontFamily="monospace">→ Choisis la plus haute</text>
          <text x="355" y="158" fill="#9aa3b2" fontSize="8" fontFamily="monospace">   dans la hiérarchie</text>
          <text x="355" y="171" fill="#9aa3b2" fontSize="8" fontFamily="monospace">→ EOB + OB = EOB prime</text>
          <text x="355" y="183" fill="#27e6a3" fontSize="8" fontFamily="monospace">→ Confluence = force ↑</text>

          {/* Price sweep and target */}
          <line x1="30" y1="168" x2="30" y2="80" stroke="#27e6a3" strokeWidth="2" opacity="0.6" strokeDasharray="5 3" />
          <polygon points="30,75 26,88 34,88" fill="#27e6a3" opacity="0.6" />
          <text x="18" y="72" fill="#27e6a3" fontSize="8" fontFamily="monospace">Target</text>
        </svg>
      </div>

      {/* Confluence = strength */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Confluence entre zones — plus il y en a, plus la zone est forte</p>
        <svg viewBox="0 0 520 90" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Confluence strength">
          {/* Weak zone */}
          <rect x="10" y="10" width="140" height="70" rx="6" fill="#0b0d12" stroke="#ff4d6d" strokeWidth="0.5" strokeDasharray="3 2" opacity="0.6" />
          <text x="80" y="30" textAnchor="middle" fill="#ff4d6d" fontSize="9" fontFamily="monospace">Zone faible</text>
          <text x="80" y="48" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">1 seule zone</text>
          <text x="80" y="63" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Ex: FVG seul</text>
          <text x="80" y="76" textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace">⚠ peu fiable</text>

          {/* Medium zone */}
          <rect x="165" y="10" width="155" height="70" rx="6" fill="#0b0d12" stroke="#fbbf24" strokeWidth="0.5" opacity="0.8" />
          <text x="242" y="30" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="monospace">Zone moyenne</text>
          <text x="242" y="48" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">2 zones — OB + FVG</text>
          <text x="242" y="63" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">ou niveau PD</text>
          <text x="242" y="76" textAnchor="middle" fill="#fbbf24" fontSize="8" fontFamily="monospace">→ tradeable</text>

          {/* Strong zone */}
          <rect x="335" y="10" width="175" height="70" rx="6" fill="#0b0d12" stroke="#27e6a3" strokeWidth="1" />
          <text x="422" y="30" textAnchor="middle" fill="#27e6a3" fontSize="9" fontFamily="monospace">Zone forte</text>
          <text x="422" y="45" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">EOB + OB + FVG + discount</text>
          <text x="422" y="59" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">+ EQL sweepée</text>
          <text x="422" y="74" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">✓ haute probabilité</text>
        </svg>
      </div>
    </div>
  )
}

export default function PDArrayPage() {
  return (
    <ConceptLayout
      title="PD Array Hierarchy"
      shortTitle="PDA"
      color="text-indigo-400"
      bgColor="bg-indigo-400/5"
      borderColor="border-indigo-400/20"
      definition="Classement des zones institutionnelles ICT par ordre de priorité. Quand plusieurs zones se superposent, la plus haute dans la hiérarchie prime — et la confluence entre zones renforce la probabilité d'une réaction."
      logic="Toutes les zones ICT ne sont pas égales. Un OB Externe formé lors d'un BOS de structure majeur est plus significatif qu'un simple FVG interne sur M15. La hiérarchie PD Array (Price Delivery Array) te permet de choisir la zone la plus solide lorsque plusieurs zones se chevauchent dans une même région de prix. En pratique : si tu as un EOB, un OB classique et un FVG dans la même zone en discount, tu priorises l'EOB. Si tu n'as qu'un FVG seul sans autre confluence, la zone est moins fiable. La confluence (superposition de plusieurs zones) multiplie la probabilité de réaction."
      rules={[
        {
          title: "Hiérarchie de priorité (du plus fort au moins fort)",
          items: [
            "① OB Externe (EOB) — formé lors d'un BOS de structure externe. Priorité absolue.",
            "② Order Block (OB) — zone institutionnelle classique avec BOS/CHoCH confirmé.",
            "③ Breaker Block — ancien OB flippé après un CHoCH. Très légitime.",
            "④ Mitigation Block — OB partiellement visité avec réaction prouvée.",
            "⑤ FVG Externe (EFVG) — gap créé pendant le displacement externe.",
            "⑥ FVG Interne (IFVG) — gap créé à l'intérieur du range.",
            "⑦ Volume Imbalance / BPR — zones de déséquilibre moins définies. Utilisées en confluence.",
          ],
        },
        {
          title: "Comment utiliser la hiérarchie",
          items: [
            "Identifie toutes les zones présentes dans le range de prix qui t'intéresse.",
            "Si plusieurs zones se chevauchent, retiens uniquement la plus haute dans la hiérarchie.",
            "La confluence (2+ zones au même endroit) renforce la zone : OB + FVG = plus fort que OB seul.",
            "La zone doit être dans le bon contexte (discount pour long, premium pour short).",
            "Si deux zones de rang identique existent, choisis celle avec le plus de confluence et le meilleur contexte HTF.",
          ],
        },
        {
          title: "Cas pratique — que choisir",
          items: [
            "EOB + EFVG dans la même zone → trade l'EOB (rang 1), EFVG est une confirmation supplémentaire.",
            "OB seul vs FVG seul à niveaux proches → trade l'OB (rang 2 > rang 6).",
            "FVG seul sans autre confluence → prudence, attends une confirmation LTF supplémentaire.",
            "Breaker + OB qui se chevauchent → trade la zone commune, la plus haute = Breaker.",
          ],
        },
      ]}
      checklist={[
        { label: "Toutes les zones identifiées dans le range" },
        { label: "Zone la plus haute dans la hiérarchie sélectionnée" },
        { label: "Confluence comptée (bonus + zones = + fort)" },
        { label: "Zone dans le bon contexte PD (premium/discount)" },
        { label: "Biais HTF aligné" },
        { label: "Confirmation LTF avant l'entrée" },
      ]}
      mistakes={[
        "Trader une zone de rang bas (FVG seul) alors qu'un OB est présent à proximité.",
        "Ignorer la confluence — une zone isolée reste tradeable mais moins fiable.",
        "Confondre nombre de zones avec qualité — 5 FVGs faibles valent moins qu'un EOB propre.",
        "Appliquer la hiérarchie mécaniquement sans regarder le contexte HTF.",
        "Trader un EOB dans un contexte HTF opposé — la hiérarchie s'applique DANS le biais, pas contre.",
      ]}
      diagrams={<PDArrayDiagram />}
      placeholderImages={[
        { label: "EOB + OB confluents — entrée forte" },
        { label: "FVG seul — entrée moins fiable" },
        { label: "Breaker + FVG — zone composite" },
        { label: "Choix entre OB et FVG superposés" },
      ]}
    />
  )
}
