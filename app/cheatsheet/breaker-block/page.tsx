import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function BreakerDiagram() {
  return (
    <div className="space-y-4">
      {/* Bullish Breaker */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Breaker Baissier → devient Résistance</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Breaker Block baissier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Phase 1: OB bullish → impulse up */}
          {/* OB candle (last bearish before up) */}
          <line x1="50" y1="125" x2="50" y2="165" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="41" y="130" width="18" height="30" rx="2" fill="#ff4d6d" opacity="0.75" />
          <text x="50" y="185" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">OB</text>

          {/* Impulse up */}
          <line x1="95" y1="70" x2="95" y2="130" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="86" y="70" width="18" height="55" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="135" y1="40" x2="135" y2="80" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="126" y="40" width="18" height="40" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Swing high line */}
          <line x1="80" y1="40" x2="290" y2="40" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="4 3" opacity="0.4" />
          <text x="85" y="32" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Swing High</text>

          {/* Phase 2: Drop through the OB level = OB becomes Breaker */}
          <line x1="175" y1="38" x2="175" y2="100" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="166" y="38" width="18" height="55" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="215" y1="60" x2="215" y2="140" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="206" y="68" width="18" height="65" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="255" y1="80" x2="255" y2="165" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="246" y="90" width="18" height="68" rx="2" fill="#ff4d6d" opacity="0.85" />

          {/* CHoCH / BOS down — breaks below swing low */}
          <line x1="40" y1="158" x2="295" y2="158" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <text x="280" y="152" fill="#ff4d6d" fontSize="8" fontFamily="monospace">CHoCH ↓</text>

          {/* Breaker zone (where OB was) — now resistance */}
          <rect x="290" y="125" width="220" height="35" fill="#f97316" fillOpacity="0.10" />
          <line x1="290" y1="125" x2="510" y2="125" stroke="#f97316" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <line x1="290" y1="160" x2="510" y2="160" stroke="#f97316" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="300" y="147" fill="#f97316" fontSize="10" fontWeight="bold" fontFamily="monospace">BREAKER</text>
          <text x="385" y="147" fill="#f97316" fontSize="8" fontFamily="monospace">(Résistance)</text>

          {/* Pullback to breaker and rejection */}
          <line x1="310" y1="155" x2="310" y2="185" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="302" y="155" width="16" height="22" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="350" y1="135" x2="350" y2="162" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="342" y="135" width="16" height="22" rx="2" fill="#27e6a3" opacity="0.6" />

          {/* Rejection at breaker */}
          <line x1="390" y1="138" x2="390" y2="190" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="382" y="155" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.9" stroke="#f97316" strokeWidth="1.5" />
          <text x="390" y="205" textAnchor="middle" fill="#f97316" fontSize="8" fontFamily="monospace">Rejet ↓</text>
        </svg>
      </div>

      {/* Bullish Breaker */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Breaker Haussier → devient Support</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Breaker Block haussier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* OB bearish at top → impulse down */}
          <line x1="50" y1="38" x2="50" y2="78" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="41" y="40" width="18" height="28" rx="2" fill="#27e6a3" opacity="0.75" />
          <text x="50" y="95" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">OB</text>

          {/* Impulse down */}
          <line x1="95" y1="68" x2="95" y2="145" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="86" y="72" width="18" height="65" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="135" y1="100" x2="135" y2="172" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="126" y="108" width="18" height="58" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* Swing low line */}
          <line x1="80" y1="168" x2="290" y2="168" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="4 3" opacity="0.4" />
          <text x="85" y="180" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Swing Low</text>

          {/* Rally through OB level = CHoCH up */}
          <line x1="175" y1="60" x2="175" y2="168" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="166" y="60" width="18" height="80" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="215" y1="38" x2="215" y2="100" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="206" y="38" width="18" height="55" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="255" y1="22" x2="255" y2="80" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="246" y="22" width="18" height="52" rx="2" fill="#27e6a3" opacity="0.85" />

          <line x1="40" y1="42" x2="295" y2="42" stroke="#27e6a3" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <text x="280" y="36" fill="#27e6a3" fontSize="8" fontFamily="monospace">CHoCH ↑</text>

          {/* Breaker zone (where OB was) — now support */}
          <rect x="290" y="38" width="220" height="32" fill="#f97316" fillOpacity="0.10" />
          <line x1="290" y1="38" x2="510" y2="38" stroke="#f97316" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <line x1="290" y1="70" x2="510" y2="70" stroke="#f97316" strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          <text x="300" y="56" fill="#f97316" fontSize="10" fontWeight="bold" fontFamily="monospace">BREAKER</text>
          <text x="385" y="56" fill="#f97316" fontSize="8" fontFamily="monospace">(Support)</text>

          {/* Pullback to breaker */}
          <line x1="320" y1="32" x2="320" y2="60" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="312" y="40" width="16" height="20" rx="2" fill="#ff4d6d" opacity="0.6" />
          <line x1="360" y1="45" x2="360" y2="72" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="352" y="52" width="16" height="18" rx="2" fill="#ff4d6d" opacity="0.6" />

          {/* Rejection (bounce) at breaker */}
          <line x1="400" y1="22" x2="400" y2="68" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="392" y="22" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.9" stroke="#f97316" strokeWidth="1.5" />
          <text x="400" y="15" textAnchor="middle" fill="#f97316" fontSize="8" fontFamily="monospace">Bounce ↑</text>
        </svg>
      </div>
    </div>
  )
}

export default function BreakerBlockPage() {
  return (
    <ConceptLayout
      title="Breaker Block"
      shortTitle="BB"
      color="text-orange-400"
      bgColor="bg-orange-400/5"
      borderColor="border-orange-400/20"
      definition="Ancien Order Block qui a été cassé par une impulsion opposée et un CHoCH/BOS confirmé. La zone flip : ce qui était support devient résistance, et vice versa."
      logic="Quand le prix revient sur un OB et au lieu de réagir lui fait une cassure nette (CHoCH ou BOS dans le sens opposé), cet OB est 'cassé' — il devient un Breaker Block. La logique est celle du flip support/resistance classique appliquée aux zones institutionnelles. Les ordres des institutions qui étaient dans l'OB sont maintenant piégés du mauvais côté. Quand le prix revient sur la zone, ces positions piégées alimentent le mouvement opposé, et des nouveaux ordres institutionnels dans la nouvelle direction y entrent. Le Breaker Block est donc une zone à forte liquidité avec un double effet de moteur."
      rules={[
        {
          title: "Comment identifier un Breaker Block",
          items: [
            "Étape 1 : Identifie un OB valide (haussier ou baissier) avec impulsion confirmée.",
            "Étape 2 : Le prix revient sur cet OB mais au lieu de réagir, le traverse et ferme de l'autre côté.",
            "Étape 3 : Cette cassure doit être accompagnée d'un CHoCH ou BOS dans la direction opposée.",
            "La zone de l'ancien OB devient le Breaker Block — tu peux y attendre un pullback.",
            "Le Breaker baissier (ancien OB haussier cassé) = résistance. Le Breaker haussier = support.",
          ],
        },
        {
          title: "Critères d'entrée sur le Breaker",
          items: [
            "Attends le retour du prix sur la zone du Breaker Block après le CHoCH/BOS.",
            "Cherche une confirmation LTF dans la zone : CHoCH, OB, FVG sur M5/M15.",
            "Le Breaker doit être en confluence avec la structure HTF — Breaker en zone premium pour short, discount pour long.",
            "Invalidation : si le Breaker est cassé à son tour dans le sens original, la zone est invalidée.",
          ],
        },
      ]}
      checklist={[
        { label: "OB original identifié et valide" },
        { label: "OB cassé (prix ferme de l'autre côté)" },
        { label: "CHoCH ou BOS confirmé après" },
        { label: "Zone flip clairement définie" },
        { label: "Pullback sur la zone attendu" },
        { label: "Réaction confirmée en LTF" },
      ]}
      mistakes={[
        "Appeler un Breaker sans CHoCH/BOS confirmé — c'est juste un test de l'OB, pas un flip.",
        "Ne pas attendre le retour sur la zone et chasser le mouvement après le CHoCH.",
        "Ignorer la qualité de l'OB original — un OB faible donne un Breaker faible.",
        "Confondre Breaker Block et Mitigation Block — le Breaker est cassé et flippé, pas juste visité.",
        "Trader le Breaker contre la structure HTF.",
      ]}
      diagrams={<BreakerDiagram />}
      placeholderImages={[
        { label: "Breaker baissier — H1 résistance" },
        { label: "Breaker haussier — H4 support" },
        { label: "Confirmation LTF dans la zone" },
        { label: "Breaker invalidé — prix retransperce" },
      ]}
    />
  )
}
