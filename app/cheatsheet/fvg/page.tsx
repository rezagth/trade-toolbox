import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function FVGDiagram() {
  return (
    <div className="space-y-4">
      {/* Bullish FVG */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">FVG Haussier — Zone de déséquilibre non comblée</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="FVG haussier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Candle 1 (bearish/neutral — high used for gap) */}
          <line x1="130" y1="80" x2="130" y2="150" stroke="#e5e7eb" strokeWidth="1.5" />
          <rect x="121" y="100" width="18" height="40" rx="2" fill="#ff4d6d" opacity="0.75" />
          <text x="130" y="170" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C1</text>

          {/* FVG zone — between C1 high (80) and C3 low (~30) — wait no */}
          {/* FVG = gap between top of C1 and bottom of C3 */}
          {/* C1 high = 80, C3 low = 50 → gap = 50 to 80 */}
          <rect x="190" y="50" width="160" height="30" fill="#22d3ee" fillOpacity="0.12" />
          <line x1="190" y1="50" x2="510" y2="50" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <line x1="190" y1="80" x2="510" y2="80" stroke="#22d3ee" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />

          {/* FVG label */}
          <text x="270" y="67" textAnchor="middle" fill="#22d3ee" fontSize="10" fontWeight="bold" fontFamily="monospace">FVG</text>

          {/* C1 wick points up to 80 */}
          {/* Candle 2 — big bullish (the impulse) */}
          <line x1="190" y1="20" x2="190" y2="140" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="181" y="20" width="18" height="100" rx="2" fill="#27e6a3" opacity="0.85" />
          <text x="190" y="170" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C2</text>

          {/* Candle 3 — opens at C2 close, low is above C1 high */}
          <line x1="250" y1="15" x2="250" y2="60" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="241" y="15" width="18" height="35" rx="2" fill="#27e6a3" opacity="0.75" />
          <text x="250" y="170" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C3</text>

          {/* Arrows showing gap between C1 top and C3 bottom */}
          <line x1="360" y1="80" x2="360" y2="50" stroke="#22d3ee" strokeWidth="1" />
          <polygon points="360,50 356,62 364,62" fill="#22d3ee" opacity="0.8" />
          <polygon points="360,80 356,68 364,68" fill="#22d3ee" opacity="0.8" />
          <text x="375" y="70" fill="#22d3ee" fontSize="8" fontFamily="monospace">Gap</text>

          {/* C1 high annotation */}
          <text x="100" y="77" fill="#9aa3b2" fontSize="8" fontFamily="monospace" textAnchor="end">High C1</text>
          {/* C3 low annotation */}
          <text x="370" y="55" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Low C3</text>

          {/* Later candles, price comes back to fill FVG */}
          <line x1="390" y1="30" x2="390" y2="90" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="381" y="50" width="18" height="32" rx="2" fill="#ff4d6d" opacity="0.6" />
          <line x1="430" y1="45" x2="430" y2="100" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="421" y="45" width="18" height="40" rx="2" fill="#27e6a3" opacity="0.8" />

          <text x="410" y="115" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Revisit</text>
          <text x="490" y="40" fill="#27e6a3" fontSize="8" fontFamily="monospace" textAnchor="end">Réaction</text>
        </svg>
      </div>

      {/* Bearish FVG */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">FVG Baissier — 3 bougies sans overlap</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="FVG baissier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* C1 bullish */}
          <line x1="130" y1="40" x2="130" y2="120" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="121" y="40" width="18" height="60" rx="2" fill="#27e6a3" opacity="0.75" />
          <text x="130" y="170" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C1</text>

          {/* C2 big bearish */}
          <line x1="190" y1="50" x2="190" y2="170" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="181" y="60" width="18" height="100" rx="2" fill="#ff4d6d" opacity="0.85" />
          <text x="190" y="185" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C2</text>

          {/* C3 bearish — high is below C1 low */}
          <line x1="250" y1="120" x2="250" y2="175" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="241" y="130" width="18" height="38" rx="2" fill="#ff4d6d" opacity="0.75" />
          <text x="250" y="185" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">C3</text>

          {/* FVG zone — C1 low to C3 high */}
          <rect x="190" y="80" width="160" height="38" fill="#ff4d6d" fillOpacity="0.10" />
          <line x1="190" y1="80" x2="510" y2="80" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <line x1="190" y1="118" x2="510" y2="118" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <text x="270" y="103" textAnchor="middle" fill="#ff4d6d" fontSize="10" fontWeight="bold" fontFamily="monospace">FVG</text>

          <text x="118" y="122" fill="#9aa3b2" fontSize="8" fontFamily="monospace" textAnchor="end">Low C1</text>
          <text x="370" y="116" fill="#9aa3b2" fontSize="8" fontFamily="monospace">High C3</text>

          {/* Revisit from below */}
          <line x1="390" y1="110" x2="390" y2="155" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="381" y="110" width="18" height="35" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="430" y1="115" x2="430" y2="160" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="421" y="120" width="18" height="30" rx="2" fill="#ff4d6d" opacity="0.8" />
          <text x="410" y="175" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Revisit → Rejet</text>
        </svg>
      </div>
    </div>
  )
}

export default function FVGPage() {
  return (
    <ConceptLayout
      title="Fair Value Gap"
      shortTitle="FVG"
      color="text-primary"
      bgColor="bg-primary/5"
      borderColor="border-primary/20"
      definition="Zone laissée sans chevauchement entre 3 bougies consécutives après une impulsion forte. Elle représente un déséquilibre de prix que le marché cherche à combler."
      logic="Lors d'une impulsion forte, le marché avance si vite que les acheteurs et vendeurs ne trouvent pas d'accord dans une plage de prix donnée — il se crée une zone sans transactions (gap). Le FVG est l'espace entre le high de la première bougie et le low de la troisième (pour un FVG haussier). Les market makers cherchent ensuite à 'remplir' ce déséquilibre pour équilibrer les carnets d'ordres. Cette zone devient magnétique : le prix y retournera souvent pour offrir de la liquidité aux positions non exécutées."
      rules={[
        {
          title: "Comment identifier un FVG",
          items: [
            "Cherche 3 bougies consécutives : C1, C2 (impulsion), C3.",
            "FVG Haussier : le Low de C3 est STRICTEMENT au-dessus du High de C1 → l'écart entre les deux = le FVG.",
            "FVG Baissier : le High de C3 est STRICTEMENT en dessous du Low de C1 → l'écart entre les deux = le FVG.",
            "La bougie C2 est la bougie d'impulsion — souvent grande, peu de mèches.",
            "Plus la taille du FVG est grande, plus il contient de liquidité et plus il est signifi catif.",
          ],
        },
        {
          title: "Utilisation opérationnelle",
          items: [
            "Trade le FVG dans le sens de l'impulsion initiale — FVG haussier → attends le retour pour long.",
            "Zone d'entrée : entre le Low C3 et le High C1 (milieu du FVG = 50% = OTE potentiel).",
            "Un FVG partiellement comblé (50%) reste valide jusqu'à comblage total.",
            "Un FVG totalement comblé (prix traverse entièrement) est invalidé.",
            "Cherche des confluences : FVG + OB, FVG + niveau S/R, FVG en zone discount/premium.",
          ],
        },
      ]}
      checklist={[
        { label: "3 bougies identifiées : C1, C2, C3" },
        { label: "Pas de chevauchement C1/C3", note: "Low C3 > High C1 (haussier)" },
        { label: "FVG non comblé entièrement" },
        { label: "Direction = sens de l'impulsion" },
        { label: "Confluences présentes", note: "OB, niveau, zone PD" },
        { label: "Biais HTF aligné" },
      ]}
      mistakes={[
        "Identifier un FVG quand C1 et C3 se chevauchent légèrement — s'il y a overlap, ce n'est pas un FVG.",
        "Trader un FVG déjà totalement comblé (prix a traversé la zone de part en part).",
        "Trader un FVG isolé sans contexte de structure ni biais directionnel.",
        "Confondre un simple gap de weekend ou d'ouverture de marché avec un FVG ICT.",
        "Ne pas prendre en compte la taille du FVG — un micro-FVG sur M1 a peu de valeur sans contexte.",
      ]}
      diagrams={<FVGDiagram />}
      placeholderImages={[
        { label: "FVG haussier — H1 avec revisit" },
        { label: "FVG baissier — H4 non comblé" },
        { label: "FVG comblé à 50% — entrée au milieu" },
        { label: "FVG + OB confluence" },
      ]}
    />
  )
}
