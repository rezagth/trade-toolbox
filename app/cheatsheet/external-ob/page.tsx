import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function ExternalOBDiagram() {
  return (
    <div className="space-y-4">
      {/* Internal vs External structure overview */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Structure Interne vs Externe — comprendre les niveaux</p>
        <svg viewBox="0 0 520 220" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Structure interne et externe">
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* External swing high */}
          <line x1="10" y1="28" x2="510" y2="28" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="6 3" opacity="0.4" />
          <text x="14" y="21" fill="#e5e7eb" fontSize="8" fontFamily="monospace" opacity="0.7">Swing High Externe (SHE)</text>

          {/* External swing low */}
          <line x1="10" y1="192" x2="510" y2="192" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="6 3" opacity="0.4" />
          <text x="14" y="208" fill="#e5e7eb" fontSize="8" fontFamily="monospace" opacity="0.7">Swing Low Externe (SLE)</text>

          {/* Internal highs and lows */}
          {/* IHL1 at y=170 */}
          <circle cx="50" cy="192" r="3" fill="#9aa3b2" />
          <text x="50" y="185" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">SLE</text>

          {/* Up to IH1 at y=90 (internal high, not external) */}
          <line x1="50" y1="192" x2="120" y2="90" stroke="#27e6a3" strokeWidth="1.5" />
          <circle cx="120" cy="90" r="3" fill="#9aa3b2" />
          <text x="120" y="80" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">SHI₁</text>

          {/* Down to IL1 at y=145 (internal low) */}
          <line x1="120" y1="90" x2="180" y2="145" stroke="#ff4d6d" strokeWidth="1.5" />
          <circle cx="180" cy="145" r="3" fill="#9aa3b2" />
          <text x="180" y="160" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">SLI₁</text>

          {/* Up to IH2 at y=65 (another internal high, still below external) */}
          <line x1="180" y1="145" x2="260" y2="65" stroke="#27e6a3" strokeWidth="1.5" />
          <circle cx="260" cy="65" r="3" fill="#9aa3b2" />
          <text x="260" y="55" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">SHI₂</text>

          {/* Down to IL2 at y=130 */}
          <line x1="260" y1="65" x2="310" y2="130" stroke="#ff4d6d" strokeWidth="1.5" />
          <circle cx="310" cy="130" r="3" fill="#9aa3b2" />
          <text x="310" y="145" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">SLI₂</text>

          {/* BOS interne line */}
          <line x1="180" y1="90" x2="320" y2="90" stroke="#9aa3b2" strokeWidth="1" strokeDasharray="3 2" opacity="0.5" />
          <text x="185" y="103" fill="#9aa3b2" fontSize="7" fontFamily="monospace">BOS interne</text>

          {/* Displacement — price breaks EXTERNAL swing high */}
          <line x1="310" y1="130" x2="410" y2="22" stroke="#f43f5e" strokeWidth="2.5" />
          <circle cx="410" cy="22" r="5" fill="#f43f5e" opacity="0.9" />
          <text x="410" y="14" textAnchor="middle" fill="#f43f5e" fontSize="8" fontFamily="monospace" fontWeight="bold">BOS Externe !</text>

          {/* EOB candle — last candle before displacement */}
          <rect x="295" y="100" width="20" height="32" rx="2" fill="#ff4d6d" opacity="0.8" stroke="#f43f5e" strokeWidth="1.5" />
          <line x1="305" y1="95" x2="305" y2="135" stroke="#f43f5e" strokeWidth="1.5" />
          <rect x="286" y="82" width="36" height="14" rx="3" fill="#f43f5e" fillOpacity="0.2" />
          <text x="304" y="93" textAnchor="middle" fill="#f43f5e" fontSize="8" fontWeight="bold" fontFamily="monospace">EOB</text>

          {/* Label zones */}
          <rect x="15" y="32" width="80" height="156" rx="4" fill="#27e6a3" fillOpacity="0.03" stroke="#27e6a3" strokeWidth="0.5" strokeDasharray="4 3" opacity="0.5" />
          <text x="55" y="125" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace" opacity="0.6">Range interne</text>

          <text x="430" y="45" fill="#f43f5e" fontSize="8" fontFamily="monospace">Displacement</text>
          <text x="430" y="57" fill="#f43f5e" fontSize="7" fontFamily="monospace">vers l'externe</text>
        </svg>
      </div>

      {/* EOB haussier — pullback after external BOS */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">EOB Haussier — Entrée sur pullback après BOS externe</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="EOB haussier pullback">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Prior consolidation / range */}
          <rect x="10" y="75" width="175" height="90" fill="#27e6a3" fillOpacity="0.03" stroke="#27e6a3" strokeWidth="0.5" strokeDasharray="3 2" opacity="0.4" />
          <text x="97" y="175" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace">Range / Consolidation</text>

          {/* Range candles (ranging) */}
          {[[35, 100, 145], [70, 85, 130], [105, 110, 148], [140, 90, 140]].map(([x, open, close], i) => (
            <g key={i}>
              <line x1={x} y1={Math.min(open, close) - 8} x2={x} y2={Math.max(open, close) + 8} stroke={close < open ? "#ff4d6d" : "#27e6a3"} strokeWidth="1.2" />
              <rect x={x - 8} y={Math.min(open, close)} width="16" height={Math.abs(close - open)} rx="2" fill={close < open ? "#ff4d6d" : "#27e6a3"} opacity="0.6" />
            </g>
          ))}

          {/* External swing high */}
          <line x1="10" y1="75" x2="340" y2="75" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.4" />
          <text x="14" y="68" fill="#9aa3b2" fontSize="8" fontFamily="monospace">External SH</text>

          {/* EOB candle — last bearish before displacement */}
          <line x1="178" y1="110" x2="178" y2="160" stroke="#f43f5e" strokeWidth="1.5" />
          <rect x="169" y="115" width="18" height="38" rx="2" fill="#ff4d6d" opacity="0.8" stroke="#f43f5e" strokeWidth="1.5" />
          <rect x="160" y="96" width="36" height="14" rx="3" fill="#f43f5e" fillOpacity="0.2" />
          <text x="178" y="107" textAnchor="middle" fill="#f43f5e" fontSize="8" fontWeight="bold" fontFamily="monospace">EOB</text>

          {/* EOB zone extended right */}
          <rect x="187" y="115" width="325" height="38" fill="#f43f5e" fillOpacity="0.08" />
          <line x1="187" y1="115" x2="510" y2="115" stroke="#f43f5e" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <line x1="187" y1="153" x2="510" y2="153" stroke="#f43f5e" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />

          {/* Displacement — breaks External SH */}
          <line x1="218" y1="35" x2="218" y2="115" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="209" y="35" width="18" height="75" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="258" y1="18" x2="258" y2="60" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="249" y="18" width="18" height="45" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="298" y1="10" x2="298" y2="45" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="289" y="10" width="18" height="38" rx="2" fill="#27e6a3" opacity="0.85" />

          {/* BOS externe label */}
          <text x="255" y="8" textAnchor="middle" fill="#27e6a3" fontSize="9" fontWeight="bold" fontFamily="monospace">BOS Externe ↑</text>

          {/* Pullback to EOB zone */}
          <line x1="335" y1="18" x2="335" y2="80" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="326" y="24" width="18" height="52" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="373" y1="48" x2="373" y2="120" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="364" y="58" width="18" height="56" rx="2" fill="#ff4d6d" opacity="0.65" />

          {/* Reaction in EOB zone */}
          <line x1="413" y1="108" x2="413" y2="158" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="404" y="108" width="18" height="38" rx="2" fill="#27e6a3" opacity="0.9" stroke="#f43f5e" strokeWidth="1.5" />
          <text x="413" y="188" textAnchor="middle" fill="#f43f5e" fontSize="8" fontFamily="monospace">Entrée EOB</text>

          <line x1="453" y1="75" x2="453" y2="118" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="444" y="55" width="18" height="48" rx="2" fill="#27e6a3" opacity="0.85" />
        </svg>
      </div>

      {/* EOB baissier */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">EOB Baissier — Pullback après BOS externe baissier</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="EOB baissier pullback">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Range */}
          <rect x="10" y="40" width="175" height="95" fill="#ff4d6d" fillOpacity="0.03" stroke="#ff4d6d" strokeWidth="0.5" strokeDasharray="3 2" opacity="0.4" />
          {[[35, 65, 100], [70, 50, 95], [105, 72, 108], [140, 58, 98]].map(([x, open, close], i) => (
            <g key={i}>
              <line x1={x} y1={Math.min(open, close) - 8} x2={x} y2={Math.max(open, close) + 8} stroke={close > open ? "#ff4d6d" : "#27e6a3"} strokeWidth="1.2" />
              <rect x={x - 8} y={Math.min(open, close)} width="16" height={Math.abs(close - open)} rx="2" fill={close > open ? "#ff4d6d" : "#27e6a3"} opacity="0.6" />
            </g>
          ))}

          {/* External swing low */}
          <line x1="10" y1="135" x2="340" y2="135" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.4" />
          <text x="14" y="148" fill="#9aa3b2" fontSize="8" fontFamily="monospace">External SL</text>

          {/* EOB candle — last bullish before bearish displacement */}
          <line x1="178" y1="55" x2="178" y2="100" stroke="#f43f5e" strokeWidth="1.5" />
          <rect x="169" y="58" width="18" height="35" rx="2" fill="#27e6a3" opacity="0.8" stroke="#f43f5e" strokeWidth="1.5" />
          <rect x="160" y="40" width="36" height="14" rx="3" fill="#f43f5e" fillOpacity="0.2" />
          <text x="178" y="51" textAnchor="middle" fill="#f43f5e" fontSize="8" fontWeight="bold" fontFamily="monospace">EOB</text>

          {/* EOB zone */}
          <rect x="187" y="58" width="325" height="35" fill="#f43f5e" fillOpacity="0.08" />
          <line x1="187" y1="58" x2="510" y2="58" stroke="#f43f5e" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <line x1="187" y1="93" x2="510" y2="93" stroke="#f43f5e" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />

          {/* Bearish displacement below External SL */}
          <line x1="218" y1="72" x2="218" y2="155" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="209" y="75" width="18" height="72" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="258" y1="100" x2="258" y2="175" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="249" y="108" width="18" height="62" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="298" y1="120" x2="298" y2="188" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="289" y="128" width="18" height="58" rx="2" fill="#ff4d6d" opacity="0.85" />
          <text x="255" y="198" textAnchor="middle" fill="#ff4d6d" fontSize="9" fontWeight="bold" fontFamily="monospace">BOS Externe ↓</text>

          {/* Pullback to EOB zone */}
          <line x1="335" y1="150" x2="335" y2="90" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="326" y="90" width="18" height="52" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="373" y1="120" x2="373" y2="68" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="364" y="68" width="18" height="46" rx="2" fill="#27e6a3" opacity="0.6" />

          {/* EOB rejection */}
          <line x1="413" y1="58" x2="413" y2="105" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="404" y="62" width="18" height="38" rx="2" fill="#ff4d6d" opacity="0.9" stroke="#f43f5e" strokeWidth="1.5" />
          <text x="413" y="120" textAnchor="middle" fill="#f43f5e" fontSize="8" fontFamily="monospace">Entrée EOB</text>

          <line x1="453" y1="98" x2="453" y2="160" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="444" y="108" width="18" height="48" rx="2" fill="#ff4d6d" opacity="0.85" />
        </svg>
      </div>
    </div>
  )
}

export default function ExternalOBPage() {
  return (
    <ConceptLayout
      title="OB Externe"
      shortTitle="EOB"
      color="text-rose-400"
      bgColor="bg-rose-400/5"
      borderColor="border-rose-400/20"
      definition="Order Block qui se forme lors de la cassure d'un swing de structure EXTERNE. C'est la dernière bougie opposée avant le displacement qui sort du range — zone institutionnelle de haute priorité."
      logic="Le marché distingue deux niveaux de structure : la structure INTERNE (les swings à l'intérieur du range actuel) et la structure EXTERNE (les grands swing highs/lows qui délimitent le range). Un OB interne peut échouer ; un OB Externe marque le point où les institutions ont décidé de sortir le prix du range — c'est une décision majeure. Lors d'un BOS Externe (cassure du swing high ou low externe), la dernière bougie opposée à ce displacement est un OB Externe. Elle représente la dernière fois que le prix était vendu (pour un EOB haussier) avant que les institutionnels poussent le prix hors du range. Le pullback sur cette zone après le BOS Externe est l'une des entrées les plus légitimes du modèle ICT."
      rules={[
        {
          title: "Identifier la structure externe vs interne",
          items: [
            "Structure EXTERNE : le swing high le plus haut du range et le swing low le plus bas — les extrêmes.",
            "Structure INTERNE : les swings intermédiaires à l'intérieur du range (highs/lows successifs qui ne cassent pas les extrêmes).",
            "Un BOS Interne = continuation dans le range. Un BOS Externe = sortie du range = displacement.",
            "Le BOS Externe est souvent accompagné d'une bougie de displacement forte (grande corps, peu de mèches).",
          ],
        },
        {
          title: "Comment identifier un OB Externe",
          items: [
            "Repère le BOS Externe : cassure nette du swing high externe (EOB haussier) ou swing low externe (EOB baissier).",
            "Remonte la mèche/le corps qui a causé la cassure jusqu'à la dernière bougie opposée.",
            "Cette dernière bougie opposée = l'OB Externe.",
            "Pour un EOB haussier : dernière bougie baissière (ferme en-dessous de son ouverture) juste avant le displacement haussier.",
            "Pour un EOB baissier : dernière bougie haussière juste avant le displacement baissier.",
            "La zone est délimitée par le high et le low du corps de cette bougie.",
          ],
        },
        {
          title: "Entrée opérationnelle sur EOB",
          items: [
            "Attends le retour du prix sur la zone EOB après le BOS Externe — c'est le pullback.",
            "Cherche une confirmation LTF : CHoCH sur M5/M15 dans la zone, ou OB LTF + FVG.",
            "Stop loss : au-delà du low de l'EOB (haussier) ou high de l'EOB (baissier) — invalidation de la zone.",
            "TP1 : prochain swing high/low interne. TP2 : extension vers l'external liquidity.",
            "L'EOB est plus fiable s'il coïncide avec un FVG Externe dans la même zone.",
            "Timeframes de référence : identifier sur H4/H1, affiner sur M15/M5.",
          ],
        },
      ]}
      checklist={[
        { label: "Swing externe (SH ou SL) identifié" },
        { label: "BOS Externe confirmé sur clôture" },
        { label: "Dernière bougie opposée = EOB délimitée" },
        { label: "Zone non mitigée avant le test" },
        { label: "Pullback propre vers la zone" },
        { label: "Confirmation LTF dans la zone" },
        { label: "Biais HTF aligné avec le BOS Externe" },
      ]}
      mistakes={[
        "Confondre BOS Interne et BOS Externe — seul le BOS Externe crée un EOB légitime.",
        "Prendre un OB interne pendant le displacement et le confondre avec l'OB Externe.",
        "Identifier l'EOB sur la mauvaise bougie — ce doit être la DERNIÈRE bougie opposée avant le displacement.",
        "Ne pas vérifier que le displacement était bien vers l'externe et non un simple swing interne.",
        "Entrer sans confirmation LTF — le retour sur la zone ne garantit pas la réaction seul.",
        "Ignorer qu'un EOB mitigé (traversé) devient invalide comme tout OB classique.",
      ]}
      diagrams={<ExternalOBDiagram />}
      placeholderImages={[
        { label: "EOB haussier — BOS externe H4" },
        { label: "EOB baissier — displacement fort" },
        { label: "EOB + EFVG dans la même zone" },
        { label: "Confirmation M15 dans la zone EOB" },
      ]}
    />
  )
}
