import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function MarketStructureDiagram() {
  return (
    <div className="space-y-4">
      {/* Uptrend structure with BOS */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Structure haussière — Higher Highs / Higher Lows + BOS</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Structure haussière BOS">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* HL1 */}
          <circle cx="60" cy="160" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="60" y="178" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HL1</text>

          {/* HH1 */}
          <circle cx="140" cy="100" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="140" y="90" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HH1</text>
          <line x1="60" y1="160" x2="140" y2="100" stroke="#27e6a3" strokeWidth="1.5" />

          {/* HL1 → HL2 */}
          <circle cx="210" cy="138" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="210" y="155" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HL2</text>
          <line x1="140" y1="100" x2="210" y2="138" stroke="#27e6a3" strokeWidth="1.5" />

          {/* BOS — price breaks above HH1 */}
          <line x1="100" y1="100" x2="400" y2="100" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <text x="408" y="97" fill="#22d3ee" fontSize="9" fontFamily="monospace" fontWeight="bold">BOS</text>

          {/* HH2 after BOS */}
          <circle cx="310" cy="60" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="310" y="48" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HH2</text>
          <line x1="210" y1="138" x2="310" y2="60" stroke="#27e6a3" strokeWidth="1.5" />

          {/* HL3 */}
          <circle cx="390" cy="115" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="390" y="132" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HL3</text>
          <line x1="310" y1="60" x2="390" y2="115" stroke="#27e6a3" strokeWidth="1.5" />

          {/* HH3 */}
          <circle cx="470" cy="30" r="4" fill="#27e6a3" opacity="0.9" />
          <text x="470" y="20" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">HH3</text>
          <line x1="390" y1="115" x2="470" y2="30" stroke="#27e6a3" strokeWidth="1.5" />

          {/* BOS annotation */}
          <rect x="155" y="85" width="55" height="14" rx="3" fill="#22d3ee" fillOpacity="0.15" />
          <text x="182" y="96" textAnchor="middle" fill="#22d3ee" fontSize="9" fontFamily="monospace" fontWeight="bold">BOS ↑</text>

          {/* Trend label */}
          <text x="18" y="20" fill="#27e6a3" fontSize="10" fontFamily="monospace" fontWeight="bold">Trend ↑</text>
        </svg>
      </div>

      {/* CHoCH — Change of Character */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">CHoCH — Changement de caractère (retournement)</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="CHoCH structure">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Uptrend phase */}
          <circle cx="30" cy="170" r="3" fill="#27e6a3" opacity="0.8" />
          <text x="30" y="183" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace">HL</text>
          <line x1="30" y1="170" x2="90" y2="100" stroke="#27e6a3" strokeWidth="1.5" />
          <circle cx="90" cy="100" r="3" fill="#27e6a3" opacity="0.8" />
          <text x="90" y="90" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace">HH</text>
          <line x1="90" y1="100" x2="150" y2="138" stroke="#27e6a3" strokeWidth="1.5" />
          <circle cx="150" cy="138" r="3" fill="#27e6a3" opacity="0.8" />
          <text x="150" y="152" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace">HL</text>
          <line x1="150" y1="138" x2="220" y2="70" stroke="#27e6a3" strokeWidth="1.5" />
          <circle cx="220" cy="70" r="3" fill="#27e6a3" opacity="0.8" />
          <text x="220" y="60" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace">HH</text>

          {/* Divergence: LL instead of HL */}
          <line x1="220" y1="70" x2="285" y2="155" stroke="#ff4d6d" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="285" cy="155" r="3" fill="#ff4d6d" opacity="0.9" />
          <text x="285" y="170" textAnchor="middle" fill="#ff4d6d" fontSize="7" fontFamily="monospace">LL !</text>

          {/* CHoCH line — break of last HL */}
          <line x1="100" y1="138" x2="400" y2="138" stroke="#ff4d6d" strokeWidth="1.5" strokeDasharray="5 3" opacity="0.8" />
          <rect x="290" y="126" width="58" height="18" rx="3" fill="#ff4d6d" fillOpacity="0.2" />
          <text x="319" y="139" textAnchor="middle" fill="#ff4d6d" fontSize="10" fontFamily="monospace" fontWeight="bold">CHoCH ↓</text>

          {/* New downtrend starts */}
          <line x1="285" y1="155" x2="340" y2="110" stroke="#ff4d6d" strokeWidth="1.5" />
          <circle cx="340" cy="110" r="3" fill="#ff4d6d" opacity="0.8" />
          <text x="340" y="100" textAnchor="middle" fill="#ff4d6d" fontSize="7" fontFamily="monospace">LH</text>
          <line x1="340" y1="110" x2="400" y2="170" stroke="#ff4d6d" strokeWidth="1.5" />
          <circle cx="400" cy="170" r="3" fill="#ff4d6d" opacity="0.8" />
          <text x="400" y="183" textAnchor="middle" fill="#ff4d6d" fontSize="7" fontFamily="monospace">LL</text>
          <line x1="400" y1="170" x2="460" y2="135" stroke="#ff4d6d" strokeWidth="1.5" />
          <circle cx="460" cy="135" r="3" fill="#ff4d6d" opacity="0.8" />
          <text x="460" y="125" textAnchor="middle" fill="#ff4d6d" fontSize="7" fontFamily="monospace">LH</text>

          <text x="18" y="20" fill="#27e6a3" fontSize="9" fontFamily="monospace" fontWeight="bold">↑ Haussier</text>
          <text x="340" y="20" fill="#ff4d6d" fontSize="9" fontFamily="monospace" fontWeight="bold">Baissier ↓</text>
          <line x1="265" y1="10" x2="265" y2="200" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="3 2" opacity="0.3" />
        </svg>
      </div>

      {/* Multi-TF context */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Multi-Timeframe — HTF donne le biais, LTF affine l'entrée</p>
        <svg viewBox="0 0 520 130" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Multi-timeframe structure">
          {/* D1 box */}
          <rect x="10" y="15" width="145" height="100" rx="6" fill="#0b0d12" stroke="#27e6a3" strokeWidth="1" opacity="0.8" />
          <text x="82" y="32" textAnchor="middle" fill="#27e6a3" fontSize="10" fontFamily="monospace" fontWeight="bold">D1</text>
          <text x="82" y="48" textAnchor="middle" fill="#27e6a3" fontSize="9" fontFamily="monospace">BIAIS : HAUSSIER</text>
          <text x="82" y="65" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Structure HH/HL</text>
          <text x="82" y="80" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Prix en Discount</text>
          <text x="82" y="95" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">BOS haussier récent</text>

          {/* Arrow */}
          <polygon points="165,65 155,58 155,72" fill="#9aa3b2" opacity="0.6" />
          <text x="188" y="69" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">↓ confirme</text>

          {/* H4 box */}
          <rect x="185" y="15" width="145" height="100" rx="6" fill="#0b0d12" stroke="#22d3ee" strokeWidth="1" opacity="0.8" />
          <text x="257" y="32" textAnchor="middle" fill="#22d3ee" fontSize="10" fontFamily="monospace" fontWeight="bold">H4</text>
          <text x="257" y="48" textAnchor="middle" fill="#22d3ee" fontSize="9" fontFamily="monospace">CONTEXTE</text>
          <text x="257" y="65" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">OB H4 identifié</text>
          <text x="257" y="80" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">CHoCH H4 récent</text>
          <text x="257" y="95" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Zone Premium/Disc</text>

          {/* Arrow */}
          <polygon points="340,65 330,58 330,72" fill="#9aa3b2" opacity="0.6" />
          <text x="362" y="69" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">↓ affine</text>

          {/* H1/M15 box */}
          <rect x="360" y="15" width="150" height="100" rx="6" fill="#0b0d12" stroke="#f97316" strokeWidth="1" opacity="0.8" />
          <text x="435" y="32" textAnchor="middle" fill="#f97316" fontSize="10" fontFamily="monospace" fontWeight="bold">H1 / M15</text>
          <text x="435" y="48" textAnchor="middle" fill="#f97316" fontSize="9" fontFamily="monospace">ENTRÉE</text>
          <text x="435" y="65" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">CHoCH LTF</text>
          <text x="435" y="80" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">OB M15 dans zone</text>
          <text x="435" y="95" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">FVG confirmation</text>
        </svg>
      </div>
    </div>
  )
}

export default function MarketStructurePage() {
  return (
    <ConceptLayout
      title="Market Structure"
      shortTitle="MS"
      color="text-yellow-400"
      bgColor="bg-yellow-400/5"
      borderColor="border-yellow-400/20"
      definition="Analyse des swings (HH/HL en hausse, LH/LL en baisse) et des cassures de structure (BOS) ou changements de caractère (CHoCH) pour définir la direction et le contexte de marché."
      logic="Le marché progresse en formant des swings successifs. En tendance haussière : Higher Highs (HH) et Higher Lows (HL). En tendance baissière : Lower Highs (LH) et Lower Lows (LL). Le BOS (Break of Structure) confirme la continuation : price casse le dernier swing high/low dans la direction de la tendance. Le CHoCH (Change of Character) signale un possible retournement : price casse un swing high/low dans la direction OPPOSÉE à la tendance en cours. La multi-timeframe analysis est essentielle : le biais D1/H4 détermine la direction, H1/M15 affine le contexte, M5 confirme l'entrée."
      rules={[
        {
          title: "BOS — Break of Structure",
          items: [
            "BOS haussier : prix casse au-dessus du dernier HH → tendance haussière confirmée ou continuée.",
            "BOS baissier : prix casse en dessous du dernier LL → tendance baissière confirmée ou continuée.",
            "Un BOS est confirmé sur clôture de bougie (pas seulement une mèche).",
            "Après un BOS, cherche un OB ou FVG dans la zone du pullback pour entrer dans la direction du BOS.",
          ],
        },
        {
          title: "CHoCH — Change of Character",
          items: [
            "CHoCH haussier : en tendance baissière, price casse au-dessus d'un LH → indication de retournement.",
            "CHoCH baissier : en tendance haussière, price casse en dessous d'un HL → indication de retournement.",
            "Un CHoCH seul n'est pas suffisant — attends un BOS dans la nouvelle direction pour confirmer.",
            "Le CHoCH est plus puissant s'il est accompagné d'un FVG ou d'un OB dans la zone de cassure.",
          ],
        },
        {
          title: "Analyse multi-timeframe (MTF)",
          items: [
            "D1 : biais directionnaire global — ne trade que dans ce sens.",
            "H4 : contexte de la session — identifie les zones OB/FVG majeures, BOS/CHoCH récents.",
            "H1 : structure directe — identifie le setup, zone d'entrée, OB/FVG proche.",
            "M15/M5 : confirmation LTF — CHoCH, OB LTF dans la zone, déclencheur précis.",
            "Les 3 TF doivent être alignés pour un setup haute probabilité.",
          ],
        },
      ]}
      checklist={[
        { label: "Biais D1 identifié", note: "Hausse ou baisse sur swing majeur" },
        { label: "Structure H4 cohérente", note: "HH/HL ou LH/LL clairs" },
        { label: "BOS ou CHoCH identifié" },
        { label: "Confirmation sur clôture (pas mèche)" },
        { label: "OB ou FVG disponible dans le sens" },
        { label: "LTF confirme l'entrée (M15/M5)" },
      ]}
      mistakes={[
        "Confondre BOS et CHoCH : BOS = continuation, CHoCH = signal de retournement.",
        "Valider un BOS/CHoCH sur une simple mèche sans clôture — la bougie doit fermer de l'autre côté.",
        "Ignorer le biais HTF et trader un CHoCH sur H1 contre D1 en tendance forte.",
        "Multiplier les TF analysés sans ordre clair — définir D1→H4→H1→M15 et s'y tenir.",
        "Trader immédiatement après un CHoCH sans attendre un BOS confirmatoire dans la nouvelle direction.",
        "Appeler un CHoCH sur le moindre swing — cherche des swings significatifs, pas du microstructure.",
      ]}
      diagrams={<MarketStructureDiagram />}
      placeholderImages={[
        { label: "BOS haussier — H4 continuation" },
        { label: "CHoCH baissier — H1 retournement" },
        { label: "Multi-TF aligné — D1+H4+H1" },
        { label: "Faux CHoCH — mèche sans clôture" },
      ]}
    />
  )
}
