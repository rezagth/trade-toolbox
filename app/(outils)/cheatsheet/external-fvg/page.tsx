import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function ExternalFVGDiagram() {
  return (
    <div className="space-y-4">
      {/* External FVG vs Internal FVG concept */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">FVG Interne vs FVG Externe — où se forment-ils ?</p>
        <svg viewBox="0 0 520 220" className="w-full rounded-lg bg-[#0b0d12]" aria-label="FVG interne vs externe">
          {[40, 80, 120, 160, 200].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* External range boundary */}
          <line x1="10" y1="32" x2="510" y2="32" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="6 4" opacity="0.35" />
          <text x="14" y="25" fill="#e5e7eb" fontSize="7" fontFamily="monospace" opacity="0.6">SHE</text>
          <line x1="10" y1="188" x2="510" y2="188" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="6 4" opacity="0.35" />
          <text x="14" y="200" fill="#e5e7eb" fontSize="7" fontFamily="monospace" opacity="0.6">SLE</text>

          {/* Range bracket */}
          <rect x="10" y="32" width="260" height="156" rx="4" fill="none" stroke="#9aa3b2" strokeWidth="0.5" strokeDasharray="3 2" opacity="0.3" />
          <text x="140" y="215" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace" opacity="0.5">Range interne</text>

          {/* Internal move with IFVG */}
          {/* Candles 1-2-3 internal */}
          <line x1="50" y1="155" x2="50" y2="180" stroke="#ff4d6d" strokeWidth="1.2" />
          <rect x="42" y="158" width="16" height="18" rx="2" fill="#ff4d6d" opacity="0.7" />

          <line x1="90" y1="108" x2="90" y2="162" stroke="#27e6a3" strokeWidth="1.2" />
          <rect x="82" y="108" width="16" height="48" rx="2" fill="#27e6a3" opacity="0.8" />

          <line x1="130" y1="90" x2="130" y2="130" stroke="#27e6a3" strokeWidth="1.2" />
          <rect x="122" y="92" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.7" />

          {/* IFVG zone — C1 high to C3 low, inside range */}
          <rect x="82" y="130" width="130" height="28" fill="#22d3ee" fillOpacity="0.12" />
          <line x1="82" y1="130" x2="272" y2="130" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <line x1="82" y1="158" x2="272" y2="158" stroke="#22d3ee" strokeWidth="1" strokeDasharray="3 2" opacity="0.6" />
          <text x="147" y="147" textAnchor="middle" fill="#22d3ee" fontSize="8" fontFamily="monospace">IFVG</text>
          <text x="147" y="157" textAnchor="middle" fill="#22d3ee" fontSize="6" fontFamily="monospace" opacity="0.7">(interne)</text>

          {/* More internal candles staying in range */}
          <line x1="165" y1="75" x2="165" y2="110" stroke="#ff4d6d" strokeWidth="1.2" />
          <rect x="157" y="79" width="16" height="26" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="205" y1="95" x2="205" y2="145" stroke="#ff4d6d" strokeWidth="1.2" />
          <rect x="197" y="100" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.65" />

          {/* Displacement candles BREAKING external SHE */}
          {/* C1 of external displacement */}
          <line x1="278" y1="90" x2="278" y2="160" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="270" y="95" width="18" height="58" rx="2" fill="#ff4d6d" opacity="0.5" />

          {/* Big displacement C2 — breaks external */}
          <line x1="318" y1="22" x2="318" y2="100" stroke="#27e6a3" strokeWidth="2" />
          <rect x="310" y="22" width="18" height="75" rx="2" fill="#27e6a3" opacity="0.9" />

          {/* C3 external — high is above SHE */}
          <line x1="358" y1="10" x2="358" y2="45" stroke="#27e6a3" strokeWidth="2" />
          <rect x="350" y="10" width="18" height="35" rx="2" fill="#27e6a3" opacity="0.85" />

          {/* EFVG zone — between SHE (y=32) and C3 low (y=45) — OUTSIDE the range */}
          <rect x="310" y="32" width="200" height="13" fill="#14b8a6" fillOpacity="0.18" />
          <line x1="310" y1="32" x2="510" y2="32" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <line x1="310" y1="45" x2="510" y2="45" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <text x="430" y="42" textAnchor="middle" fill="#14b8a6" fontSize="9" fontWeight="bold" fontFamily="monospace">EFVG</text>
          <text x="430" y="52" textAnchor="middle" fill="#14b8a6" fontSize="6" fontFamily="monospace" opacity="0.8">(externe — hors range)</text>

          <text x="320" y="17" fill="#27e6a3" fontSize="8" fontFamily="monospace">BOS Externe ↑</text>
        </svg>
      </div>

      {/* EFVG bullish — revisit and reaction */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">EFVG Haussier — Displacement + Pullback sur la zone externe</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="EFVG haussier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* External SH */}
          <line x1="10" y1="75" x2="340" y2="75" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.4" />
          <text x="14" y="68" fill="#9aa3b2" fontSize="8" fontFamily="monospace">SHE</text>

          {/* Setup candles before */}
          {[[35, 115, 145], [70, 98, 132], [110, 108, 150]].map(([x, open, close]) => (
            <g key={x}>
              <line x1={x} y1={Math.min(open, close) - 7} x2={x} y2={Math.max(open, close) + 7} stroke={close < open ? "#ff4d6d" : "#27e6a3"} strokeWidth="1.2" />
              <rect x={x - 8} y={Math.min(open, close)} width="16" height={Math.abs(close - open)} rx="2" fill={close < open ? "#ff4d6d" : "#27e6a3"} opacity="0.65" />
            </g>
          ))}

          {/* 3 displacement candles — C1, C2 (through SHE), C3 */}
          {/* C1 */}
          <line x1="148" y1="100" x2="148" y2="148" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="140" y="105" width="16" height="36" rx="2" fill="#ff4d6d" opacity="0.7" />

          {/* C2 — big, breaks SHE */}
          <line x1="188" y1="22" x2="188" y2="112" stroke="#27e6a3" strokeWidth="2" />
          <rect x="180" y="22" width="16" height="88" rx="2" fill="#27e6a3" opacity="0.9" />

          {/* C3 — high above SHE, low above C1 high */}
          <line x1="228" y1="10" x2="228" y2="52" stroke="#27e6a3" strokeWidth="2" />
          <rect x="220" y="10" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.85" />

          {/* EFVG zone between C1 high (100) and C3 low (52) */}
          <rect x="188" y="52" width="322" height="48" fill="#14b8a6" fillOpacity="0.12" />
          <line x1="188" y1="52" x2="510" y2="52" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <line x1="188" y1="100" x2="510" y2="100" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <text x="350" y="80" textAnchor="middle" fill="#14b8a6" fontSize="11" fontWeight="bold" fontFamily="monospace">EFVG</text>
          <text x="192" y="48" fill="#14b8a6" fontSize="7" fontFamily="monospace">Low C3</text>
          <text x="192" y="115" fill="#14b8a6" fontSize="7" fontFamily="monospace">High C1</text>

          {/* Pullback into EFVG */}
          <line x1="268" y1="15" x2="268" y2="65" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="260" y="20" width="16" height="42" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="308" y1="38" x2="308" y2="88" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="300" y="45" width="16" height="40" rx="2" fill="#ff4d6d" opacity="0.65" />
          <line x1="348" y1="58" x2="348" y2="103" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="340" y="65" width="16" height="35" rx="2" fill="#ff4d6d" opacity="0.6" />

          {/* Reaction inside EFVG */}
          <line x1="390" y1="52" x2="390" y2="100" stroke="#27e6a3" strokeWidth="2" />
          <rect x="382" y="52" width="16" height="40" rx="2" fill="#27e6a3" opacity="0.95" stroke="#14b8a6" strokeWidth="1.5" />
          <text x="390" y="120" textAnchor="middle" fill="#14b8a6" fontSize="8" fontWeight="bold" fontFamily="monospace">Entrée EFVG</text>

          <line x1="430" y1="28" x2="430" y2="70" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="422" y="15" width="16" height="43" rx="2" fill="#27e6a3" opacity="0.9" />
          <line x1="470" y1="10" x2="470" y2="38" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="462" y="10" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.85" />
        </svg>
      </div>

      {/* EFVG bearish */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">EFVG Baissier — Displacement sous SLE + Pullback</p>
        <svg viewBox="0 0 520 200" className="w-full rounded-lg bg-[#0b0d12]" aria-label="EFVG baissier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* External SL */}
          <line x1="10" y1="128" x2="340" y2="128" stroke="#e5e7eb" strokeWidth="1" strokeDasharray="5 3" opacity="0.4" />
          <text x="14" y="141" fill="#9aa3b2" fontSize="8" fontFamily="monospace">SLE</text>

          {[[35, 55, 90], [70, 68, 106], [110, 52, 85]].map(([x, open, close]) => (
            <g key={x}>
              <line x1={x} y1={Math.min(open, close) - 7} x2={x} y2={Math.max(open, close) + 7} stroke={close > open ? "#ff4d6d" : "#27e6a3"} strokeWidth="1.2" />
              <rect x={x - 8} y={Math.min(open, close)} width="16" height={Math.abs(close - open)} rx="2" fill={close > open ? "#ff4d6d" : "#27e6a3"} opacity="0.65" />
            </g>
          ))}

          {/* C1 bullish */}
          <line x1="148" y1="52" x2="148" y2="102" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="140" y="57" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.7" />

          {/* C2 bearish displacement — breaks SLE */}
          <line x1="188" y1="82" x2="188" y2="172" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="180" y="88" width="16" height="80" rx="2" fill="#ff4d6d" opacity="0.9" />

          {/* C3 — low below SLE, high below C1 low */}
          <line x1="228" y1="148" x2="228" y2="185" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="220" y="152" width="16" height="30" rx="2" fill="#ff4d6d" opacity="0.85" />

          {/* EFVG zone between C1 low (102) and C3 high (148) */}
          <rect x="188" y="102" width="322" height="46" fill="#14b8a6" fillOpacity="0.10" />
          <line x1="188" y1="102" x2="510" y2="102" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <line x1="188" y1="148" x2="510" y2="148" stroke="#14b8a6" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.8" />
          <text x="350" y="130" textAnchor="middle" fill="#14b8a6" fontSize="11" fontWeight="bold" fontFamily="monospace">EFVG</text>
          <text x="192" y="99" fill="#14b8a6" fontSize="7" fontFamily="monospace">Low C1</text>
          <text x="192" y="162" fill="#14b8a6" fontSize="7" fontFamily="monospace">High C3</text>

          {/* Pullback up into EFVG */}
          <line x1="268" y1="140" x2="268" y2="185" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="260" y="148" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="308" y1="115" x2="308" y2="155" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="300" y="118" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.6" />
          <line x1="348" y1="100" x2="348" y2="140" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="340" y="102" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.6" />

          {/* Rejection at EFVG */}
          <line x1="390" y1="102" x2="390" y2="148" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="382" y="105" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.95" stroke="#14b8a6" strokeWidth="1.5" />
          <text x="390" y="168" textAnchor="middle" fill="#14b8a6" fontSize="8" fontWeight="bold" fontFamily="monospace">Entrée EFVG</text>

          <line x1="430" y1="128" x2="430" y2="175" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="422" y="135" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.9" />
          <line x1="470" y1="150" x2="470" y2="190" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="462" y="155" width="16" height="34" rx="2" fill="#ff4d6d" opacity="0.85" />
        </svg>
      </div>
    </div>
  )
}

export default function ExternalFVGPage() {
  return (
    <ConceptLayout
      title="FVG Externe"
      shortTitle="EFVG"
      color="text-teal-400"
      bgColor="bg-teal-400/5"
      borderColor="border-teal-400/20"
      definition="Fair Value Gap créé lors du displacement qui casse la structure EXTERNE. Il se forme hors du range actuel, dans l'espace ouvert après la cassure du swing high ou low extérieur."
      logic="Quand un displacement est assez puissant pour casser la structure externe (BOS Externe), les bougies qui composent ce mouvement laissent souvent des FVGs. Ces FVGs sont 'externes' car ils se trouvent au-delà du précédent swing high/low — dans un territoire de prix non fréquenté récemment. Contrairement aux FVGs internes (formés dans le range), le FVG Externe signale que les institutions ont agi avec urgence en dehors de la zone d'équilibre précédente. Ces zones sont magnétiques lors du pullback post-BOS : le prix revient les combler avant de reprendre la nouvelle tendance. L'EFVG est souvent plus fiable que l'IFVG car il est aligné avec le déséquilibre de structure majeur."
      rules={[
        {
          title: "Structure externe et formation de l'EFVG",
          items: [
            "Identifie le swing high externe (SHE) ou swing low externe (SLE) — les extrêmes du range.",
            "Lors du displacement haussier : cherche les 3 bougies (C1-C2-C3) qui composent l'impulsion qui casse le SHE.",
            "L'EFVG haussier = gap entre le High de C1 et le Low de C3, situé au-dessus du SHE.",
            "L'EFVG baissier = gap entre le Low de C1 et le High de C3, situé en-dessous du SLE.",
            "La bougie C2 est souvent la bougie de displacement elle-même — grande, impulsive.",
          ],
        },
        {
          title: "Différence IFVG vs EFVG",
          items: [
            "IFVG (interne) : FVG formé DANS le range, entre SHE et SLE — pendant les oscillations internes.",
            "EFVG (externe) : FVG formé EN DEHORS du range, lors du displacement qui casse SHE ou SLE.",
            "L'EFVG est priorisé : il est lié au BOS Externe et reflète un déséquilibre institutionnel majeur.",
            "Un IFVG peut être comblé sans suite ; un EFVG non comblé indique souvent un retour imminant vers cette zone avant la continuation.",
          ],
        },
        {
          title: "Trading de l'EFVG",
          items: [
            "Attends le pullback post-BOS Externe vers la zone EFVG.",
            "Zone d'entrée : de High C1 à Low C3 (haussier) — tu peux viser le milieu (50% du FVG).",
            "Cherche une confluence : EOB dans la même zone, niveau de liquidité, premium/discount aligné.",
            "Stop loss : au-delà du low de C1 pour un EFVG haussier (invalide le gap).",
            "Si le pullback entre dans l'EFVG mais n'y réagit pas, surveille la clôture : clôture sous C1 = zone compromise.",
            "TP : liquidity externe suivant, ou prochain EFVG/EOB sur le chemin.",
          ],
        },
      ]}
      checklist={[
        { label: "SHE ou SLE identifié clairement" },
        { label: "Displacement casse la structure externe" },
        { label: "3 bougies C1-C2-C3 du displacement identifiées" },
        { label: "Gap entre High C1 et Low C3 (haussier) vérifié" },
        { label: "EFVG situé hors du range précédent" },
        { label: "Pullback propre vers la zone" },
        { label: "Confluence EOB ou niveau dans la zone" },
      ]}
      mistakes={[
        "Confondre IFVG et EFVG — l'EFVG doit être situé EN DEHORS du range (au-delà du SHE ou SLE).",
        "Identifier un EFVG sur un simple BOS interne — seul le BOS Externe crée un EFVG.",
        "Prendre l'entrée sur le premier retour sans vérifier la clôture dans la zone.",
        "Oublier que l'EFVG peut être partiellement comblé (Mitigation) et rester valide.",
        "Trader un EFVG contre le biais HTF — l'EFVG haussier n'est pertinent qu'en contexte haussier HTF.",
        "Ne pas surveiller si le prix clôture corps entier sous/au-dessus de la zone — signe d'invalidation.",
      ]}
      diagrams={<ExternalFVGDiagram />}
      placeholderImages={[
        { label: "EFVG haussier — exemple H4" },
        { label: "EFVG baissier — displacement + retour" },
        { label: "EFVG + EOB dans la même zone" },
        { label: "IFVG vs EFVG — comparaison annotée" },
      ]}
    />
  )
}
