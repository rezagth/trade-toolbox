import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function EQHEQLDiagram() {
  return (
    <div className="space-y-4">
      {/* EQH — double top liquidity */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Equal Highs (EQH) — BSL concentrée au-dessus</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Equal Highs">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* EQH level */}
          <line x1="60" y1="55" x2="460" y2="55" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="5 3" />
          <text x="465" y="59" fill="#fbbf24" fontSize="9" fontFamily="monospace" fontWeight="bold">EQH</text>

          {/* BSL zone above */}
          <rect x="10" y="30" width="500" height="25" fill="#fbbf24" fillOpacity="0.07" />
          <text x="260" y="45" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="monospace">BSL — Stops acheteurs piégés ici</text>

          {/* Price movement — first test */}
          <line x1="50" y1="160" x2="50" y2="180" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="42" y="140" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="90" y1="120" x2="90" y2="155" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="82" y="100" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="130" y1="70" x2="130" y2="110" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="122" y="50" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Rejection at EQH — first touch */}
          <line x1="170" y1="45" x2="170" y2="90" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="162" y="58" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* Pullback */}
          <line x1="210" y1="75" x2="210" y2="125" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="202" y="82" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="250" y1="100" x2="250" y2="155" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="242" y="108" width="16" height="42" rx="2" fill="#ff4d6d" opacity="0.65" />

          {/* Second rally to same EQH level */}
          <line x1="290" y1="75" x2="290" y2="135" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="282" y="58" width="16" height="40" rx="2" fill="#27e6a3" opacity="0.75" />
          <line x1="330" y1="48" x2="330" y2="88" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="322" y="48" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Equal touch annotation */}
          <line x1="130" y1="55" x2="130" y2="42" stroke="#fbbf24" strokeWidth="1" />
          <circle cx="130" cy="55" r="3" fill="#fbbf24" opacity="0.9" />
          <line x1="330" y1="55" x2="330" y2="42" stroke="#fbbf24" strokeWidth="1" />
          <circle cx="330" cy="55" r="3" fill="#fbbf24" opacity="0.9" />
          <line x1="130" y1="42" x2="330" y2="42" stroke="#fbbf24" strokeWidth="1" strokeDasharray="3 2" />
          <text x="230" y="37" textAnchor="middle" fill="#fbbf24" fontSize="8" fontFamily="monospace">Equal level</text>

          {/* Sweep — price spikes above EQH, grabs BSL, then reverses */}
          <line x1="370" y1="25" x2="370" y2="58" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="362" y="35" width="16" height="20" rx="2" fill="#ff4d6d" opacity="0.3" />
          <line x1="408" y1="22" x2="408" y2="75" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="400" y="58" width="16" height="22" rx="2" fill="#ff4d6d" opacity="0.9" />

          <text x="388" y="15" textAnchor="middle" fill="#ff4d6d" fontSize="9" fontFamily="monospace" fontWeight="bold">Sweep BSL !</text>
          <polygon points="388,18 384,28 392,28" fill="#ff4d6d" opacity="0.8" />

          {/* Reversal after sweep */}
          <line x1="445" y1="55" x2="445" y2="110" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="437" y="62" width="16" height="42" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="483" y1="85" x2="483" y2="155" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="475" y="95" width="16" height="55" rx="2" fill="#ff4d6d" opacity="0.85" />

          <text x="465" y="170" textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace">Reversal ↓</text>
        </svg>
      </div>

      {/* EQL — sell-side sweep */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Equal Lows (EQL) — SSL concentrée en-dessous</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Equal Lows">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* EQL level */}
          <line x1="60" y1="148" x2="460" y2="148" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="5 3" />
          <text x="465" y="152" fill="#fbbf24" fontSize="9" fontFamily="monospace" fontWeight="bold">EQL</text>

          {/* SSL zone below */}
          <rect x="10" y="148" width="500" height="30" fill="#fbbf24" fillOpacity="0.07" />
          <text x="260" y="168" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="monospace">SSL — Stops vendeurs piégés ici</text>

          {/* First decline to EQL */}
          <line x1="50" y1="40" x2="50" y2="60" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="42" y="38" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="90" y1="60" x2="90" y2="95" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="82" y="62" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="130" y1="90" x2="130" y2="135" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="122" y="95" width="16" height="40" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* First touch at EQL */}
          <circle cx="138" cy="148" r="3" fill="#fbbf24" opacity="0.9" />

          {/* Bounce */}
          <line x1="170" y1="110" x2="170" y2="152" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="162" y="115" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.75" />
          <line x1="210" y1="88" x2="210" y2="125" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="202" y="92" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />

          {/* Second decline to same EQL */}
          <line x1="250" y1="105" x2="250" y2="142" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="242" y="108" width="16" height="30" rx="2" fill="#ff4d6d" opacity="0.75" />
          <line x1="290" y1="120" x2="290" y2="152" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="282" y="122" width="16" height="26" rx="2" fill="#ff4d6d" opacity="0.8" />

          <circle cx="298" cy="148" r="3" fill="#fbbf24" opacity="0.9" />
          <line x1="138" y1="155" x2="298" y2="155" stroke="#fbbf24" strokeWidth="1" strokeDasharray="3 2" />
          <text x="218" y="165" textAnchor="middle" fill="#fbbf24" fontSize="8" fontFamily="monospace">Equal level</text>

          {/* Sweep below EQL */}
          <line x1="338" y1="138" x2="338" y2="172" stroke="#27e6a3" strokeWidth="2" />
          <rect x="330" y="148" width="16" height="22" rx="2" fill="#27e6a3" opacity="0.3" />
          <line x1="375" y1="130" x2="375" y2="172" stroke="#27e6a3" strokeWidth="2" />
          <rect x="367" y="120" width="16" height="22" rx="2" fill="#27e6a3" opacity="0.9" />

          <text x="357" y="188" textAnchor="middle" fill="#27e6a3" fontSize="9" fontFamily="monospace" fontWeight="bold">Sweep SSL !</text>

          {/* Reversal up */}
          <line x1="413" y1="95" x2="413" y2="148" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="405" y="75" width="16" height="48" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="451" y1="58" x2="451" y2="105" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="443" y="45" width="16" height="48" rx="2" fill="#27e6a3" opacity="0.85" />

          <text x="432" y="32" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace">Reversal ↑</text>
        </svg>
      </div>

      {/* Turtle soup */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Turtle Soup — Le sweep rapide suivi d'un rejet immédiat</p>
        <svg viewBox="0 0 520 160" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Turtle Soup">
          {[40, 80, 120].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* EQH */}
          <line x1="10" y1="48" x2="510" y2="48" stroke="#fbbf24" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <text x="14" y="40" fill="#fbbf24" fontSize="8" fontFamily="monospace">EQH / BSL</text>

          {/* Price up to EQH */}
          <line x1="50" y1="100" x2="50" y2="135" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="42" y="80" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="90" y1="75" x2="90" y2="105" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="82" y="58" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />

          {/* Fake breakout candle — wick goes above, body stays below */}
          <line x1="130" y1="28" x2="130" y2="80" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="122" y="50" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.85" />
          <text x="130" y="20" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="monospace" fontWeight="bold">Faux breakout</text>
          <polygon points="130,23 126,33 134,33" fill="#fbbf24" opacity="0.8" />

          {/* Strong rejection */}
          <line x1="170" y1="40" x2="170" y2="100" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="162" y="50" width="16" height="44" rx="2" fill="#ff4d6d" opacity="0.9" />
          <line x1="210" y1="60" x2="210" y2="128" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="202" y="68" width="16" height="55" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="250" y1="85" x2="250" y2="145" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="242" y="95" width="16" height="48" rx="2" fill="#ff4d6d" opacity="0.85" />

          <text x="210" y="152" textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace">Distribution / Reversal fort</text>

          {/* Annotations */}
          <text x="350" y="55" fill="#fbbf24" fontSize="8" fontFamily="monospace">Stops acheteurs déclenchés</text>
          <text x="350" y="68" fill="#9aa3b2" fontSize="7" fontFamily="monospace">→ institutions récupèrent la liquidité</text>
          <text x="350" y="85" fill="#9aa3b2" fontSize="7" fontFamily="monospace">→ retournement ou correction forte</text>
        </svg>
      </div>
    </div>
  )
}

export default function EqualHighsLowsPage() {
  return (
    <ConceptLayout
      title="Equal Highs / Equal Lows"
      shortTitle="EQH/EQL"
      color="text-amber-400"
      bgColor="bg-amber-400/5"
      borderColor="border-amber-400/20"
      definition="Niveaux de prix touchés (presque) exactement deux fois ou plus. Ces zones concentrent les stops des traders — elles représentent de la liquidité que les institutions vont chercher avant de reverser ou continuer."
      logic="Les traders retail placent leurs stop losses juste au-dessus des EQH (stops acheteurs = Buy-Side Liquidity) et juste en-dessous des EQL (stops vendeurs = Sell-Side Liquidity). Ces pools de stops sont prévisibles et visibles sur le chart. Les institutions ont besoin de cette liquidité pour remplir leurs ordres massifs : elles font donc monter (ou descendre) le prix jusqu'à ces zones pour déclencher les stops, exécuter leurs ordres à contre-courant, puis repart dans la direction voulue. Le sweep d'un EQH/EQL suivi d'un rejet net est l'un des setups ICT les plus lisibles — c'est le 'Turtle Soup' en ICT."
      rules={[
        {
          title: "Identifier des EQH / EQL valides",
          items: [
            "EQH : deux (ou plus) swing highs au même niveau ± quelques pips — les mèches touchent la même zone.",
            "EQL : deux (ou plus) swing lows au même niveau — les mèches touchent la même zone.",
            "Plus le niveau est testé souvent, plus la liquidité est dense — et plus le sweep sera puissant.",
            "Les EQH/EQL sur H4 et D1 sont les plus significatifs. M5/M15 pour l'entrée.",
            "Le niveau doit être clairement visible — si tu dois forcer l'identification, il n'est pas pertinent.",
          ],
        },
        {
          title: "Trading du sweep (Turtle Soup)",
          items: [
            "Attends que le prix dépasse légèrement le niveau EQH/EQL (sweep = la mèche dépasse).",
            "Le signal : bougie qui perce le niveau mais referme de l'autre côté (de préférence avec un corps fort).",
            "Cherche une confirmation LTF immédiatement après le sweep : CHoCH, OB, FVG.",
            "La réaction doit être rapide — si le prix consolide au-delà du niveau, ce n'est plus un sweep.",
            "TP : prochain niveau de liquidité opposé (EQL pour un sweep d'EQH, ou OB/FVG sur le trajet).",
          ],
        },
        {
          title: "BSL vs SSL",
          items: [
            "BSL (Buy-Side Liquidity) : stops acheteurs au-dessus des EQH et swing highs visibles.",
            "SSL (Sell-Side Liquidity) : stops vendeurs en-dessous des EQL et swing lows visibles.",
            "Le marché se déplace de BSL en SSL et de SSL en BSL — c'est le principe de delivery de liquidité.",
            "Identifie la SSL/BSL la plus proche dans le biais HTF : c'est souvent la prochaine cible.",
          ],
        },
      ]}
      checklist={[
        { label: "Deux swings highs/lows au même niveau" },
        { label: "Niveau visible et clair (pas forcé)" },
        { label: "Contexte HTF : biais directionnel aligné" },
        { label: "Sweep de la zone (mèche au-delà)" },
        { label: "Clôture de bougie de l'autre côté" },
        { label: "Confirmation LTF immédiate après sweep" },
      ]}
      mistakes={[
        "Prendre des niveaux qui ne sont qu'approximativement égaux — il faut une précision évidente.",
        "Trader le retour au niveau sans attendre le sweep — sans sweep, pas de signal.",
        "Confondre un vrai breakout avec un sweep — après un vrai BOS, le prix consolidera au-dessus/en-dessous.",
        "Ignorer le contexte HTF : sweeper du SSL en zone premium D1 = trap potentiel.",
        "Ne pas gérer la position si le prix ne rejette pas immédiatement — le stop doit être au-delà du sweep.",
      ]}
      diagrams={<EQHEQLDiagram />}
      placeholderImages={[
        { label: "EQH sweepé — H4 reversal" },
        { label: "EQL sweepé — H1 continuation" },
        { label: "Double EQH + OB dans la zone" },
        { label: "Turtle Soup — M15 confirmation" },
      ]}
    />
  )
}
