import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function MitigationDiagram() {
  return (
    <div className="space-y-4">
      {/* Mitigation early */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Mitigation partielle — zone encore valide</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Mitigation Block partiel">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* OB candle — bearish before bullish impulse */}
          <line x1="50" y1="112" x2="50" y2="155" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="41" y="118" width="18" height="32" rx="2" fill="#ff4d6d" opacity="0.8" />
          <text x="50" y="172" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">OB</text>

          {/* Impulse up */}
          <line x1="95" y1="60" x2="95" y2="120" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="86" y="60" width="18" height="55" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="135" y1="30" x2="135" y2="75" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="126" y="30" width="18" height="45" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="175" y1="15" x2="175" y2="48" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="166" y="15" width="18" height="38" rx="2" fill="#27e6a3" opacity="0.75" />

          {/* OB zone extended */}
          <rect x="41" y="118" width="470" height="32" fill="#a855f7" fillOpacity="0.08" />
          <line x1="41" y1="118" x2="510" y2="118" stroke="#a855f7" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <line x1="41" y1="150" x2="510" y2="150" stroke="#a855f7" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <text x="420" y="137" fill="#a855f7" fontSize="9" fontFamily="monospace" opacity="0.8">Zone OB/Mitigation</text>

          {/* 50% mitigation line */}
          <line x1="41" y1="134" x2="510" y2="134" stroke="#a855f7" strokeWidth="1" strokeDasharray="2 2" opacity="0.4" />
          <text x="50" y="131" fill="#a855f7" fontSize="7" fontFamily="monospace" opacity="0.6">50%</text>

          {/* Pullback — partial fill (price reaches 50% and bounces) */}
          <line x1="215" y1="18" x2="215" y2="70" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="206" y="22" width="18" height="42" rx="2" fill="#ff4d6d" opacity="0.6" />
          <line x1="255" y1="45" x2="255" y2="110" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="246" y="52" width="18" height="52" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="295" y1="75" x2="295" y2="138" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="286" y="82" width="18" height="50" rx="2" fill="#ff4d6d" opacity="0.65" />

          {/* Price hits 50% = partial mitigation = still valid */}
          <text x="295" y="155" textAnchor="middle" fill="#a855f7" fontSize="8" fontFamily="monospace">Mitigation 50%</text>

          {/* Reaction at OB zone */}
          <line x1="340" y1="118" x2="340" y2="158" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="332" y="118" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.9" stroke="#a855f7" strokeWidth="1.5" />

          {/* Recovery */}
          <line x1="378" y1="88" x2="378" y2="130" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="370" y="70" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="416" y1="55" x2="416" y2="92" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="408" y="38" width="16" height="44" rx="2" fill="#27e6a3" opacity="0.85" />

          <text x="340" y="175" textAnchor="middle" fill="#a855f7" fontSize="9" fontFamily="monospace">Réaction nette</text>
        </svg>
      </div>

      {/* Mitigation invalidated */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Mitigation totale — zone invalidée (prix traverse entièrement)</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Mitigation Block invalidé">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* OB zone */}
          <rect x="41" y="110" width="470" height="35" fill="#ff4d6d" fillOpacity="0.07" />
          <line x1="41" y1="110" x2="510" y2="110" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />
          <line x1="41" y1="145" x2="510" y2="145" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />

          {/* OB candle */}
          <line x1="50" y1="108" x2="50" y2="148" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="41" y="112" width="18" height="30" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* Impulse */}
          <line x1="95" y1="55" x2="95" y2="115" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="86" y="55" width="18" height="55" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="135" y1="28" x2="135" y2="68" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="126" y="28" width="18" height="40" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Pullback — price goes all the way through the zone */}
          <line x1="195" y1="30" x2="195" y2="90" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="186" y="35" width="18" height="50" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="235" y1="55" x2="235" y2="125" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="226" y="62" width="18" height="58" rx="2" fill="#ff4d6d" opacity="0.65" />
          {/* This candle body closes BELOW the OB zone — zone traversée = invalidée */}
          <line x1="275" y1="80" x2="275" y2="160" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="266" y="90" width="18" height="65" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* X mark = invalidated */}
          <line x1="296" y1="105" x2="316" y2="125" stroke="#ff4d6d" strokeWidth="2" opacity="0.8" />
          <line x1="316" y1="105" x2="296" y2="125" stroke="#ff4d6d" strokeWidth="2" opacity="0.8" />
          <text x="306" y="145" textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace">Invalidée ✗</text>

          {/* No reaction, price continues down */}
          <line x1="335" y1="120" x2="335" y2="180" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="326" y="128" width="18" height="45" rx="2" fill="#ff4d6d" opacity="0.75" />
          <line x1="375" y1="140" x2="375" y2="185" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="366" y="145" width="18" height="38" rx="2" fill="#ff4d6d" opacity="0.75" />
          <text x="355" y="197" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Continue la baisse</text>
        </svg>
      </div>
    </div>
  )
}

export default function MitigationBlockPage() {
  return (
    <ConceptLayout
      title="Mitigation Block"
      shortTitle="MB"
      color="text-purple-400"
      bgColor="bg-purple-400/5"
      borderColor="border-purple-400/20"
      definition="OB ou FVG partiellement revisité par le prix, avec réaction nette observée. La zone reste valide tant qu'elle n'est pas traversée intégralement (corps de bougie)."
      logic="Quand le prix retourne sur un OB ou FVG, il 'mitigue' (comble) les ordres restants dans cette zone. S'il ne comble qu'une partie de la zone (50% ou moins) et repart avec une réaction nette, la zone reste valide — c'est un Mitigation Block. Le MB signifie que les institutions ont partiellement exécuté leurs ordres et qu'il en reste encore à combler. Ces ordres résiduels maintiennent la zone magnétique. On peut trader le MB lors du second retour sur la zone, avec une confirmation LTF. La zone est invalidée si le prix ferme (corps de bougie) de l'autre côté de la zone entière."
      rules={[
        {
          title: "Identifier un Mitigation Block",
          items: [
            "Part d'un OB ou FVG valide avec impulsion et BOS/CHoCH confirmé.",
            "Le prix retraite vers la zone et y entre partiellement (atteint 50% ou moins).",
            "Une bougie de réaction nette ferme à l'intérieur ou au-dessus/en-dessous de la zone — sans traverser complètement.",
            "La zone non atteinte reste 'en attente' — c'est le Mitigation Block.",
            "Lors du 2ème test de la zone, les ordres résiduels peuvent déclencher une nouvelle réaction.",
          ],
        },
        {
          title: "Entrée sur Mitigation Block",
          items: [
            "Attends le 2ème retour du prix sur la zone mitigée partiellement.",
            "Cherche une structure LTF dans la zone : CHoCH ou OB LTF confirmatoire.",
            "Stop loss : au-delà du low (ou high) de la zone entière (extrémité opposée).",
            "Confluence forte si le MB se superpose à un FVG ou an niveau de liquidité.",
            "Si le prix traverse toute la zone (corps fermé de l'autre côté) = zone invalidée, ne trade pas.",
          ],
        },
      ]}
      checklist={[
        { label: "OB ou FVG source identifié" },
        { label: "Impulsion + BOS/CHoCH confirmé" },
        { label: "Première visite partielle (≤ 50%)" },
        { label: "Réaction nette observée" },
        { label: "Zone non traversée intégralement" },
        { label: "2ème retour avec confirmation LTF" },
      ]}
      mistakes={[
        "Confondre MB et OB classique — le MB est un OB déjà partiellement visité avec réaction.",
        "Ignorer la limite : si le prix clôture un corps en dessous/au-dessus de toute la zone, elle est invalidée.",
        "Trader le MB sans confirmation LTF — la réaction doit être visible sur un TF inférieur.",
        "Attendre que le prix revienne exactement au même niveau que la première mitigation — il peut aller un peu plus loin.",
        "Ne pas surveiller l'invalidation et rester en position si la zone est cassée.",
      ]}
      diagrams={<MitigationDiagram />}
      placeholderImages={[
        { label: "MB haussier — premier test partiel" },
        { label: "MB — 2ème test avec réaction" },
        { label: "Zone mitigée et invalidée — exemple" },
        { label: "MB + FVG confluence" },
      ]}
    />
  )
}
