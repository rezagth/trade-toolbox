import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function OBDiagram() {
  return (
    <div className="space-y-4">
      {/* Bullish OB */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">OB Haussier — Pullback sur la zone</p>
        <svg viewBox="0 0 520 190" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Order Block haussier">
          {/* Grid lines */}
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* OB Zone rectangle — shaded */}
          <rect x="160" y="90" width="350" height="40" fill="#ff4d6d" fillOpacity="0.10" />
          <line x1="160" y1="90" x2="510" y2="90" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <line x1="160" y1="130" x2="510" y2="130" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />

          {/* Bearish candles (prior move) */}
          {/* Candle 1 */}
          <line x1="50" y1="35" x2="50" y2="75" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="42" y="45" width="16" height="22" rx="2" fill="#ff4d6d" opacity="0.85" />
          {/* Candle 2 */}
          <line x1="100" y1="48" x2="100" y2="88" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="92" y="56" width="16" height="24" rx="2" fill="#ff4d6d" opacity="0.85" />
          {/* Candle 3 */}
          <line x1="150" y1="60" x2="150" y2="100" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="142" y="68" width="16" height="25" rx="2" fill="#ff4d6d" opacity="0.85" />

          {/* OB Candle — last bearish before impulse, highlighted */}
          <rect x="195" y="88" width="20" height="2" fill="none" />
          <line x1="205" y1="78" x2="205" y2="135" stroke="#22d3ee" strokeWidth="1.5" />
          <rect x="195" y="88" width="20" height="40" rx="2" fill="#ff4d6d" opacity="0.7" stroke="#22d3ee" strokeWidth="1.5" />
          {/* OB label */}
          <rect x="188" y="62" width="34" height="14" rx="3" fill="#22d3ee" fillOpacity="0.15" />
          <text x="205" y="73" textAnchor="middle" fill="#22d3ee" fontSize="9" fontWeight="bold" fontFamily="monospace">OB</text>

          {/* Bullish impulse candles */}
          {/* Candle after OB */}
          <line x1="255" y1="60" x2="255" y2="135" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="246" y="60" width="18" height="60" rx="2" fill="#27e6a3" opacity="0.8" />
          {/* Next bullish */}
          <line x1="303" y1="30" x2="303" y2="95" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="294" y="30" width="18" height="55" rx="2" fill="#27e6a3" opacity="0.8" />
          {/* Next bullish */}
          <line x1="351" y1="18" x2="351" y2="60" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="342" y="18" width="18" height="40" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* BOS line — horizontal at swing high of prior bearish move */}
          <line x1="10" y1="45" x2="240" y2="45" stroke="#22d3ee" strokeWidth="1" strokeDasharray="5 3" opacity="0.5" />
          <text x="245" y="48" fill="#22d3ee" fontSize="8" fontFamily="monospace">BOS</text>

          {/* Pullback arrow */}
          <line x1="400" y1="18" x2="430" y2="110" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="3 2" />
          <text x="410" y="75" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Pullback</text>
          <polygon points="430,110 425,98 437,100" fill="#9aa3b2" opacity="0.7" />

          {/* Pullback candles */}
          <line x1="448" y1="95" x2="448" y2="135" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="440" y="100" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.6" />
          <line x1="487" y1="88" x2="487" y2="130" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="479" y="88" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* Label: Zone OB */}
          <text x="516" y="110" fill="#ff4d6d" fontSize="8" fontFamily="monospace" textAnchor="end" opacity="0.8">Zone OB</text>
        </svg>
      </div>

      {/* Bearish OB */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">OB Baissier — Pullback sur la zone</p>
        <svg viewBox="0 0 520 190" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Order Block baissier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* OB Zone */}
          <rect x="160" y="45" width="350" height="40" fill="#27e6a3" fillOpacity="0.08" />
          <line x1="160" y1="45" x2="510" y2="45" stroke="#27e6a3" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />
          <line x1="160" y1="85" x2="510" y2="85" stroke="#27e6a3" strokeWidth="1" strokeDasharray="4 3" opacity="0.6" />

          {/* Bullish candles prior */}
          <line x1="50" y1="100" x2="50" y2="140" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="42" y="100" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="100" y1="80" x2="100" y2="120" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="92" y="80" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />
          <line x1="150" y1="60" x2="150" y2="100" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="142" y="60" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.8" />

          {/* OB Candle — last bullish before bearish impulse */}
          <line x1="205" y1="42" x2="205" y2="90" stroke="#22d3ee" strokeWidth="1.5" />
          <rect x="195" y="45" width="20" height="38" rx="2" fill="#27e6a3" opacity="0.7" stroke="#22d3ee" strokeWidth="1.5" />
          <rect x="188" y="28" width="34" height="14" rx="3" fill="#22d3ee" fillOpacity="0.15" />
          <text x="205" y="39" textAnchor="middle" fill="#22d3ee" fontSize="9" fontWeight="bold" fontFamily="monospace">OB</text>

          {/* Bearish impulse */}
          <line x1="255" y1="40" x2="255" y2="120" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="246" y="40" width="18" height="70" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="303" y1="55" x2="303" y2="145" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="294" y="55" width="18" height="75" rx="2" fill="#ff4d6d" opacity="0.8" />
          <line x1="351" y1="70" x2="351" y2="155" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="342" y="70" width="18" height="72" rx="2" fill="#ff4d6d" opacity="0.8" />

          {/* BOS line */}
          <line x1="10" y1="130" x2="240" y2="130" stroke="#22d3ee" strokeWidth="1" strokeDasharray="5 3" opacity="0.5" />
          <text x="245" y="133" fill="#22d3ee" fontSize="8" fontFamily="monospace">BOS</text>

          {/* Pullback */}
          <line x1="400" y1="155" x2="430" y2="65" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="3 2" />
          <polygon points="430,65 425,77 437,75" fill="#9aa3b2" opacity="0.7" />
          <text x="408" y="115" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Pullback</text>
          <line x1="448" y1="48" x2="448" y2="90" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="440" y="50" width="16" height="28" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="487" y1="55" x2="487" y2="95" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="479" y="55" width="16" height="30" rx="2" fill="#ff4d6d" opacity="0.8" />

          <text x="516" y="67" fill="#27e6a3" fontSize="8" fontFamily="monospace" textAnchor="end" opacity="0.8">Zone OB</text>
        </svg>
      </div>
    </div>
  )
}

export default function OrderBlockPage() {
  return (
    <ConceptLayout
      title="Order Block"
      shortTitle="OB"
      color="text-red-400"
      bgColor="bg-red-400/5"
      borderColor="border-red-400/20"
      definition="Zone où les grandes institutions ont placé des ordres massifs avant de déclencher une impulsion forte. Prix y retourne pour combler les ordres non exécutés."
      logic="Les institutions ne peuvent pas entrer en position d'un coup — elles laissent des ordres en attente dans une zone spécifique. Quand le prix revient sur cette zone (pullback), les ordres institutionnels sont exécutés et le mouvement repart dans le sens initial. L'OB est donc la trace visible de leur activité. Plus l'impulsion après l'OB est forte et le BOS confirmé, plus l'OB est légitime."
      rules={[
        {
          title: "Comment reconnaître un OB",
          items: [
            "C'est la DERNIÈRE bougie dans la direction opposée avant l'impulsion — pour un OB haussier : dernière bougie baissière avant la montée.",
            "L'impulsion qui suit doit être nette : au moins 2-3 bougies dans la même direction avec peu de chevauchement.",
            "Un BOS (Break of Structure) ou un CHoCH (Change of Character) doit être confirmé après l'impulsion.",
            "La zone ne doit pas avoir été mitigée (revisitée et comblée intégralement) avant d'y trader.",
            "Cherche à confirmer sur plusieurs timeframes : l'OB H4 est plus fiable qu'un OB M5.",
          ],
        },
        {
          title: "Critères de validation opérationnelle",
          items: [
            "Context aligné : trade dans le sens du biais HTF (H4/D1 haussier = cherche OB haussier sur H1/M15).",
            "Zone précise : délimite le corps de la bougie OB (high/low), les mèches sont secondaires.",
            "Volume : si tu as accès au volume, un volume élevé sur l'OB renforce la zone.",
            "Entrée sur le test : attends le retour du prix sur la zone, ne poursuis pas l'impulsion.",
            "Invalidation : si le prix ferme (body) en dessous/au-dessus de l'OB, la zone est invalidée.",
          ],
        },
      ]}
      checklist={[
        { label: "Dernière bougie valide", note: "Opposée à l'impulsion qui suit" },
        { label: "Impulsion forte après", note: "≥ 2 bougies nettes, peu d'overlap" },
        { label: "BOS / CHoCH confirmé" },
        { label: "Zone non mitigée", note: "Prix n'est pas revenu dessus" },
        { label: "Biais HTF aligné" },
        { label: "Context multi-TF cohérent" },
      ]}
      mistakes={[
        "Prendre n'importe quelle bougie opposée comme OB — l'OB doit être la DERNIÈRE avant l'impulsion.",
        "Trader un OB déjà mitigé (revisité une fois) sans réaction nette.",
        "Ignorer le biais HTF et trader un OB contre la tendance principale.",
        "Confondre l'OB avec la zone entière de la consolidation — c'est une seule bougie.",
        "Ne pas attendre le retour sur la zone et entrer en cours d'impulsion.",
        "Valider un OB sans BOS/CHoCH après — une impulsion seule ne suffit pas.",
      ]}
      diagrams={<OBDiagram />}
      placeholderImages={[
        { label: "OB haussier — exemple réel H1" },
        { label: "OB baissier — exemple réel H4" },
        { label: "OB avec volume confirmé" },
        { label: "OB invalidé — prix clôture dessous" },
      ]}
    />
  )
}
