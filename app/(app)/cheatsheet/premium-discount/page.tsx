import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function PremiumDiscountDiagram() {
  return (
    <div className="space-y-4">
      {/* Main PD diagram */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Zones Premium / Discount sur un swing</p>
        <svg viewBox="0 0 520 260" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Premium Discount zones">
          {/* Swing low at y=220, swing high at y=30 */}
          {/* Total range = 190px */}
          {/* Midpoint = 125 (50%) */}
          {/* OTE = 61.8% = 30 + 0.618*190 ≈ 147, 78.6% = 30 + 0.786*190 ≈ 179 */}

          {/* Premium zone (above midpoint = y < 125) — red shade */}
          <rect x="40" y="30" width="440" height="95" fill="#ff4d6d" fillOpacity="0.06" />
          <text x="50" y="55" fill="#ff4d6d" fontSize="11" fontWeight="bold" fontFamily="monospace" opacity="0.8">PREMIUM</text>
          <text x="50" y="69" fill="#ff4d6d" fontSize="9" fontFamily="monospace" opacity="0.6">Vendre / attendre un OB/FVG baissier</text>

          {/* Discount zone (below midpoint = y > 125) — green shade */}
          <rect x="40" y="125" width="440" height="95" fill="#27e6a3" fillOpacity="0.06" />
          <text x="50" y="195" fill="#27e6a3" fontSize="11" fontWeight="bold" fontFamily="monospace" opacity="0.8">DISCOUNT</text>
          <text x="50" y="209" fill="#27e6a3" fontSize="9" fontFamily="monospace" opacity="0.6">Acheter / attendre un OB/FVG haussier</text>

          {/* Swing high line */}
          <line x1="40" y1="30" x2="480" y2="30" stroke="#e5e7eb" strokeWidth="1.5" />
          <text x="485" y="34" fill="#e5e7eb" fontSize="9" fontFamily="monospace">HH (100%)</text>

          {/* Swing low line */}
          <line x1="40" y1="220" x2="480" y2="220" stroke="#e5e7eb" strokeWidth="1.5" />
          <text x="485" y="224" fill="#e5e7eb" fontSize="9" fontFamily="monospace">LL (0%)</text>

          {/* Midpoint line (50%) */}
          <line x1="40" y1="125" x2="480" y2="125" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="5 3" />
          <text x="485" y="129" fill="#9aa3b2" fontSize="9" fontFamily="monospace">50%</text>

          {/* OTE zone (61.8% to 78.6% from swing high — retracement INTO discount) */}
          {/* Price retraces FROM HH TO LL direction: 61.8% = 125 + 0.118*(190) ≈ 147, 78.6% = 125 + 0.286*(190) ≈ 179 */}
          <rect x="40" y="147" width="440" height="32" fill="#22d3ee" fillOpacity="0.12" />
          <line x1="40" y1="147" x2="480" y2="147" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="40" y1="179" x2="480" y2="179" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" />
          <text x="50" y="167" fill="#22d3ee" fontSize="10" fontWeight="bold" fontFamily="monospace">OTE  61.8% – 78.6%</text>
          <text x="485" y="151" fill="#22d3ee" fontSize="9" fontFamily="monospace">61.8%</text>
          <text x="485" y="183" fill="#22d3ee" fontSize="9" fontFamily="monospace">78.6%</text>

          {/* Fibonacci labels on left */}
          <text x="35" y="34" fill="#9aa3b2" fontSize="8" fontFamily="monospace" textAnchor="end">1.0</text>
          <text x="35" y="129" fill="#9aa3b2" fontSize="8" fontFamily="monospace" textAnchor="end">0.5</text>
          <text x="35" y="151" fill="#22d3ee" fontSize="8" fontFamily="monospace" textAnchor="end">0.618</text>
          <text x="35" y="183" fill="#22d3ee" fontSize="8" fontFamily="monospace" textAnchor="end">0.786</text>
          <text x="35" y="224" fill="#9aa3b2" fontSize="8" fontFamily="monospace" textAnchor="end">0.0</text>

          {/* Left bracket / graduation */}
          <line x1="38" y1="30" x2="38" y2="220" stroke="#1f2430" strokeWidth="2" />
        </svg>
      </div>

      {/* OTE example */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">OTE — Optimal Trade Entry sur retracement</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="OTE example">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Initial uptrend */}
          <line x1="40" y1="160" x2="40" y2="180" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="32" y="140" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="85" y1="130" x2="85" y2="155" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="77" y="112" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="130" y1="100" x2="130" y2="125" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="122" y="82" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="175" y1="55" x2="175" y2="90" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="167" y="38" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Swing high at y=38 */}
          <line x1="160" y1="38" x2="510" y2="38" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.5" />
          <text x="165" y="30" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Swing High</text>

          {/* Swing low at y=168 (from before) */}
          <line x1="10" y1="168" x2="200" y2="168" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.5" />
          <text x="15" y="180" fill="#e5e7eb" fontSize="8" fontFamily="monospace">Swing Low</text>

          {/* 50% midpoint */}
          {/* range: 38 to 168 = 130px. 50% = 103. 61.8% = 38+0.618*130 = 118. 78.6% = 38+0.786*130 = 140 */}
          <line x1="160" y1="103" x2="510" y2="103" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="3 2" opacity="0.5" />
          <text x="165" y="100" fill="#9aa3b2" fontSize="8" fontFamily="monospace">50%</text>

          {/* OTE zone */}
          <rect x="220" y="118" width="290" height="22" fill="#22d3ee" fillOpacity="0.12" />
          <line x1="220" y1="118" x2="510" y2="118" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="220" y1="140" x2="510" y2="140" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" />
          <text x="225" y="132" fill="#22d3ee" fontSize="9" fontWeight="bold" fontFamily="monospace">OTE</text>
          <text x="265" y="131" fill="#22d3ee" fontSize="8" fontFamily="monospace">61.8% – 78.6%</text>

          {/* Retracement candles */}
          <line x1="215" y1="45" x2="215" y2="95" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="207" y="50" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="255" y1="68" x2="255" y2="120" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="247" y="75" width="16" height="40" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="295" y1="90" x2="295" y2="138" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="287" y="100" width="16" height="30" rx="2" fill="#ff4d6d" opacity="0.6" />

          {/* Rejection in OTE zone */}
          <line x1="335" y1="115" x2="335" y2="148" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="327" y="115" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.9" stroke="#22d3ee" strokeWidth="1" />

          {/* Recovery */}
          <line x1="375" y1="90" x2="375" y2="130" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="367" y="70" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="415" y1="55" x2="415" y2="95" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="407" y="38" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />

          <text x="335" y="175" textAnchor="middle" fill="#22d3ee" fontSize="9" fontFamily="monospace">Entrée OTE</text>
          <line x1="335" y1="145" x2="335" y2="168" stroke="#22d3ee" strokeWidth="1" strokeDasharray="2 2" opacity="0.5" />
        </svg>
      </div>
    </div>
  )
}

export default function PremiumDiscountPage() {
  return (
    <ConceptLayout
      title="Premium / Discount"
      shortTitle="PD"
      color="text-success"
      bgColor="bg-success/5"
      borderColor="border-success/20"
      definition="Zones qui définissent si le prix est 'cher' (premium) ou 'bon marché' (discount) par rapport au milieu d'un swing. L'OTE (Optimal Trade Entry) à 61.8–78.6% est la zone d'entrée idéale."
      logic="Les institutions achètent en zone discount (bas du range) et vendent en zone premium (haut du range) — comme n'importe quel acteur rationnel. Le midpoint (50%) est la frontière entre les deux. Trader en zone premium contre la tendance = chercher à shorter. Trader en zone discount dans le sens haussier = chercher à longer. L'OTE de Fibonacci (61.8% à 78.6%) combine la logique premium/discount avec des niveaux de retracement précis — c'est la 'sweet spot' d'entrée après une impulsion."
      rules={[
        {
          title: "Définir les zones Premium / Discount",
          items: [
            "Identifie le swing high (SH) et swing low (SL) pertinents sur ton timeframe de référence.",
            "Trace le midpoint (50% du range SH–SL) — c'est la frontière Premium/Discount.",
            "PREMIUM : prix au-dessus du midpoint → zone chère, cherche à shorter ou évite les longs.",
            "DISCOUNT : prix en dessous du midpoint → zone bon marché, cherche à longer ou évite les shorts.",
            "Utilise l'outil Fibonacci de SL vers SH (ou inverse) pour tracer les niveaux.",
          ],
        },
        {
          title: "OTE — Optimal Trade Entry",
          items: [
            "Fibonacci de 61.8% à 78.6% dans la direction du retracement.",
            "Pour un long : trace de swing low à swing high, zone OTE = retracement entre 61.8% et 78.6%.",
            "Pour un short : trace de swing high à swing low, zone OTE = retracement entre 61.8% et 78.6%.",
            "La zone OTE est en discount pour un long, en premium pour un short.",
            "Combiner OTE avec un OB ou FVG dans la même zone = confluence forte.",
          ],
        },
        {
          title: "Contexte multi-timeframe",
          items: [
            "Niveau H4/D1 = définit le biais global (premium/discount sur swing majeur).",
            "Niveau H1/M15 = affine l'entrée dans la zone identifiée en HTF.",
            "N'entre pas en OTE si le HTF est en zone premium pour un long.",
          ],
        },
      ]}
      checklist={[
        { label: "Swing HH et LL identifiés" },
        { label: "Midpoint (50%) tracé" },
        { label: "Zone cohérente avec biais HTF", note: "Long en discount, Short en premium" },
        { label: "OTE entre 61.8% et 78.6%", note: "En zone discount pour long" },
        { label: "Confluence OB ou FVG dans la zone" },
        { label: "Structure confirmée sur LTF" },
      ]}
      mistakes={[
        "Trader un long en zone premium parce que 'le prix monte' — aller contre la logique institutionnelle.",
        "Mal identifier le swing pertinent — utiliser un swing trop petit ou trop grand.",
        "Confondre OTE de retracement (61.8–78.6%) avec extension de Fibonacci.",
        "Ignorer le biais HTF : si D1 est en premium, même un OTE H1 haussier sera risqué.",
        "Entrer exactement à 61.8% sans attendre de confirmation de réaction du prix.",
      ]}
      diagrams={<PremiumDiscountDiagram />}
      placeholderImages={[
        { label: "Zone discount H4 — entrée long" },
        { label: "Zone premium H1 — entrée short" },
        { label: "OTE avec OB dans la zone" },
        { label: "Multi-TF : D1 discount, H1 OTE" },
      ]}
    />
  )
}
