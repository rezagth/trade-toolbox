import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function SessionsDiagram() {
  return (
    <div className="space-y-4">
      {/* 24h timeline */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Timeline 24h — Sessions et Killzones (heure Paris / CET)</p>
        <svg viewBox="0 0 520 175" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Sessions timeline CET">
          {/* Background timeline bar */}
          <rect x="20" y="55" width="480" height="30" rx="4" fill="#12151c" />

          {/* Hour markers 0-24 (mapped to x=20 to x=500, so 480px / 24h = 20px per hour) */}
          {[0,2,4,6,8,10,12,14,16,18,20,22,24].map((h) => {
            const x = 20 + (h / 24) * 480
            return (
              <g key={h}>
                <line x1={x} y1="50" x2={x} y2="90" stroke="#1f2430" strokeWidth="1" />
                <text x={x} y="105" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace">{h}h</text>
              </g>
            )
          })}

          {/* Asian Session: 01:00 - 09:00 CET */}
          {(() => {
            const x1 = 20 + (1/24)*480; const w = (8/24)*480
            return (
              <>
                <rect x={x1} y="55" width={w} height="30" rx="2" fill="#6366f1" fillOpacity="0.35" />
                <text x={x1 + w/2} y="74" textAnchor="middle" fill="#a5b4fc" fontSize="9" fontFamily="monospace" fontWeight="bold">ASIA</text>
              </>
            )
          })()}

          {/* London Open KZ: 08:00 - 11:00 CET */}
          {(() => {
            const x1 = 20 + (8/24)*480; const w = (3/24)*480
            return (
              <>
                <rect x={x1} y="48" width={w} height="44" rx="2" fill="#22d3ee" fillOpacity="0.3" />
                <rect x={x1} y="48" width={w} height="3" rx="1" fill="#22d3ee" opacity="0.8" />
                <text x={x1 + w/2} y="72" textAnchor="middle" fill="#22d3ee" fontSize="8" fontFamily="monospace" fontWeight="bold">LDN KZ</text>
              </>
            )
          })()}

          {/* London Session full: 08:00 - 17:00 CET */}
          {(() => {
            const x1 = 20 + (8/24)*480; const w = (9/24)*480
            return (
              <rect x={x1} y="55" width={w} height="30" rx="2" fill="#22d3ee" fillOpacity="0.08" stroke="#22d3ee" strokeWidth="0.5" strokeDasharray="4 3" opacity="0.5" />
            )
          })()}

          {/* NY Open KZ: 13:30 - 16:00 CET */}
          {(() => {
            const x1 = 20 + (13.5/24)*480; const w = (2.5/24)*480
            return (
              <>
                <rect x={x1} y="48" width={w} height="44" rx="2" fill="#27e6a3" fillOpacity="0.3" />
                <rect x={x1} y="48" width={w} height="3" rx="1" fill="#27e6a3" opacity="0.8" />
                <text x={x1 + w/2} y="72" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace" fontWeight="bold">NY KZ</text>
              </>
            )
          })()}

          {/* NY Session full: 14:30 - 23:00 CET */}
          {(() => {
            const x1 = 20 + (14.5/24)*480; const w = (8.5/24)*480
            return (
              <rect x={x1} y="55" width={w} height="30" rx="2" fill="#27e6a3" fillOpacity="0.08" stroke="#27e6a3" strokeWidth="0.5" strokeDasharray="4 3" opacity="0.5" />
            )
          })()}

          {/* Silver Bullet 1: 09:00 - 10:00 CET */}
          {(() => {
            const x1 = 20 + (9/24)*480; const w = (1/24)*480
            return (
              <>
                <rect x={x1} y="44" width={w} height="52" rx="2" fill="#f59e0b" fillOpacity="0.3" stroke="#f59e0b" strokeWidth="1" />
                <text x={x1 + w/2} y="38" textAnchor="middle" fill="#f59e0b" fontSize="7" fontFamily="monospace">SB₁</text>
                <line x1={x1 + w/2} y1="40" x2={x1 + w/2} y2="44" stroke="#f59e0b" strokeWidth="1" />
              </>
            )
          })()}

          {/* Silver Bullet 2: 16:00 - 17:00 CET */}
          {(() => {
            const x1 = 20 + (16/24)*480; const w = (1/24)*480
            return (
              <>
                <rect x={x1} y="44" width={w} height="52" rx="2" fill="#f59e0b" fillOpacity="0.3" stroke="#f59e0b" strokeWidth="1" />
                <text x={x1 + w/2} y="38" textAnchor="middle" fill="#f59e0b" fontSize="7" fontFamily="monospace">SB₂</text>
                <line x1={x1 + w/2} y1="40" x2={x1 + w/2} y2="44" stroke="#f59e0b" strokeWidth="1" />
              </>
            )
          })()}

          {/* Silver Bullet 3: 20:00 - 21:00 CET */}
          {(() => {
            const x1 = 20 + (20/24)*480; const w = (1/24)*480
            return (
              <>
                <rect x={x1} y="44" width={w} height="52" rx="2" fill="#f59e0b" fillOpacity="0.3" stroke="#f59e0b" strokeWidth="1" />
                <text x={x1 + w/2} y="38" textAnchor="middle" fill="#f59e0b" fontSize="7" fontFamily="monospace">SB₃</text>
                <line x1={x1 + w/2} y1="40" x2={x1 + w/2} y2="44" stroke="#f59e0b" strokeWidth="1" />
              </>
            )
          })()}

          {/* Legend */}
          <rect x="22" y="120" width="10" height="8" rx="2" fill="#6366f1" fillOpacity="0.5" />
          <text x="38" y="128" fill="#a5b4fc" fontSize="8" fontFamily="monospace">Asie</text>
          <rect x="72" y="120" width="10" height="8" rx="2" fill="#22d3ee" fillOpacity="0.5" />
          <text x="88" y="128" fill="#22d3ee" fontSize="8" fontFamily="monospace">London KZ</text>
          <rect x="165" y="120" width="10" height="8" rx="2" fill="#27e6a3" fillOpacity="0.5" />
          <text x="181" y="128" fill="#27e6a3" fontSize="8" fontFamily="monospace">New York KZ</text>
          <rect x="262" y="120" width="10" height="8" rx="2" fill="#f59e0b" fillOpacity="0.5" />
          <text x="278" y="128" fill="#f59e0b" fontSize="8" fontFamily="monospace">Silver Bullet</text>

          {/* Note */}
          <text x="260" y="155" textAnchor="middle" fill="#9aa3b2" fontSize="8" fontFamily="monospace" opacity="0.7">Heures Paris (CET) — décaler -1h pour London, -6h pour NY (EST)</text>
          <text x="260" y="168" textAnchor="middle" fill="#9aa3b2" fontSize="7" fontFamily="monospace" opacity="0.5">En heure d'été (CEST) : London open = +1h</text>
        </svg>
      </div>

      {/* Session table */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Tableau des sessions et killzones détaillé</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Sessions table">
          {/* Header */}
          <rect x="10" y="8" width="500" height="24" rx="4" fill="#12151c" />
          <text x="80" y="24" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">Session</text>
          <text x="220" y="24" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">Heure CET</text>
          <text x="340" y="24" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">Heure NY (EST)</text>
          <text x="460" y="24" textAnchor="middle" fill="#9aa3b2" fontSize="9" fontFamily="monospace">Volatilité</text>

          {[
            { name: "Asian Session",     cet: "01:00 – 09:00",  ny: "19:00 – 03:00", vol: "Faible", color: "#6366f1", volColor: "#9aa3b2" },
            { name: "London KZ",         cet: "08:00 – 11:00",  ny: "02:00 – 05:00", vol: "Haute",  color: "#22d3ee", volColor: "#27e6a3" },
            { name: "London Close",      cet: "12:00 – 13:00",  ny: "06:00 – 07:00", vol: "Moyenne",color: "#22d3ee", volColor: "#fbbf24" },
            { name: "NY Open KZ",        cet: "13:30 – 16:00",  ny: "07:30 – 10:00", vol: "Très haute", color: "#27e6a3", volColor: "#f43f5e" },
            { name: "NY PM (après-midi)",cet: "16:00 – 22:00",  ny: "10:00 – 16:00", vol: "Moyenne",color: "#27e6a3", volColor: "#fbbf24" },
            { name: "Silver Bullet ×3",  cet: "09-10 / 16-17 / 20-21", ny: "03-04 / 10-11 / 14-15", vol: "Haute", color: "#f59e0b", volColor: "#27e6a3" },
          ].map((row, i) => {
            const y = 38 + i * 28
            const bg = i % 2 === 0 ? "#0b0d12" : "#0d1018"
            return (
              <g key={i}>
                <rect x="10" y={y} width="500" height="26" fill={bg} />
                <rect x="10" y={y} width="4" height="26" fill={row.color} />
                <text x="80" y={y + 17} textAnchor="middle" fill={row.color} fontSize="8.5" fontFamily="monospace">{row.name}</text>
                <text x="220" y={y + 17} textAnchor="middle" fill="#e5e7eb" fontSize="8.5" fontFamily="monospace">{row.cet}</text>
                <text x="340" y={y + 17} textAnchor="middle" fill="#9aa3b2" fontSize="8.5" fontFamily="monospace">{row.ny}</text>
                <text x="460" y={y + 17} textAnchor="middle" fill={row.volColor} fontSize="8.5" fontFamily="monospace">{row.vol}</text>
              </g>
            )
          })}

          <rect x="10" y="38" width="500" height="168" fill="none" stroke="#1f2430" strokeWidth="0.5" />
        </svg>
      </div>
    </div>
  )
}

export default function SessionsPage() {
  return (
    <ConceptLayout
      title="Sessions & Killzones"
      shortTitle="KZ"
      color="text-lime-400"
      bgColor="bg-lime-400/5"
      borderColor="border-lime-400/20"
      definition="Les Killzones ICT sont les fenêtres horaires où le marché est le plus susceptible de former des setups exploitables. En dehors de ces fenêtres, le marché manque de direction et de momentum institutionnel."
      logic="ICT enseigne que les grands acteurs institutionnels opèrent à des heures précises correspondant aux ouvertures des grandes bourses mondiales. Ces sessions créent de la liquidité, des moves directionnels et des confirmations de structure. En dehors des killzones, le prix range souvent sans conviction — c'est le biais 'no trade' d'ICT. Les 3 sessions principales sont : Asie (accumulation/range), London (manipulation + premier move), New York (distribution + trend). Les Silver Bullets sont des fenêtres encore plus précises identifiées par ICT."
      rules={[
        {
          title: "Sessions ICT — rôles distincts",
          items: [
            "Asie (01h–09h CET) : range et accumulation. Le marché pose le High et Low asiatique — ces niveaux seront des targets pour London et NY.",
            "London Open KZ (08h–11h CET) : manipulation fréquente du High ou Low asiatique (Asian Range Sweep), puis reversal ou continuation forte.",
            "London Close (12h–13h CET) : souvent un consolidation ou small move — peu d'intérêt pour la prise de position.",
            "NY Open KZ (13h30–16h CET) : session la plus volatile. Souvent le vrai move directionnel de la journée.",
            "NY PM (16h–22h CET) : continuation ou correction du move NY. Moins structuré, prudence.",
          ],
        },
        {
          title: "Silver Bullet — fenêtres précises ICT",
          items: [
            "Silver Bullet 1 : 09h–10h CET (London) — après l'ouverture London, cherche un FVG/OB sur M1 ou M5.",
            "Silver Bullet 2 : 16h–17h CET (NY open) — post ouverture NY, même logique.",
            "Silver Bullet 3 : 20h–21h CET — finales de session NY, souvent un dernier move ou reversal.",
            "Logique : ces fenêtres coïncident avec des moments de forte participation institutionnelle.",
            "La Silver Bullet cherche un FVG créé dans la fenêtre, avec entrée dans le FVG après sa formation.",
          ],
        },
        {
          title: "Asian High & Low comme niveaux clés",
          items: [
            "Note le High et Low de la session asiatique chaque jour.",
            "London sweepera souvent l'un des deux pour aller chercher la liquidité — puis le vrai move commence.",
            "NY sweepera parfois dans la direction opposée au move London pour un setup contre-tendance.",
            "Le sweep du Asian High/Low suivi d'un rejet = setup de haute probabilité pour la session suivante.",
          ],
        },
      ]}
      checklist={[
        { label: "On est dans une Killzone (LDN ou NY)" },
        { label: "Asian High/Low noté comme référence" },
        { label: "Pas de trade hors killzone (sauf overnight clair)" },
        { label: "Setup aligné avec le move de session attendu" },
        { label: "Silver Bullet : dans la fenêtre, FVG identifié" },
        { label: "Biais daily aligné avec la direction du trade" },
      ]}
      mistakes={[
        "Trader pendant la session asiatique (hors breakout clair) — le range est piégeux.",
        "Rater le London KZ et chercher à entrer en retard à la London Close.",
        "Ignorer l'Asian High/Low — ce sont les premiers levels de liquidité de la journée.",
        "Trader le NY PM sans setup clair — la volatilité baisse et les faux mouvements augmentent.",
        "Forcer un trade hors killzone parce que 'le setup est beau' — le timing est aussi important que le pattern.",
      ]}
      diagrams={<SessionsDiagram />}
      placeholderImages={[
        { label: "Asian High sweepé en London KZ" },
        { label: "NY Open setup — H1 avec FVG" },
        { label: "Silver Bullet 1 — FVG M5 en London" },
        { label: "No trade zone — session Asie range" },
      ]}
    />
  )
}
