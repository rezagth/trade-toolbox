import { ConceptLayout } from "@/components/cheatsheet/concept-layout"

function InducementDiagram() {
  return (
    <div className="space-y-4">
      {/* IDM before a real bearish setup */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">IDM Baissier — faux CHoCH haussier avant le vrai move baissier</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Inducement baissier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Phase 1 — bearish trend on HTF */}
          <line x1="30" y1="35" x2="30" y2="70" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="22" y="38" width="16" height="28" rx="2" fill="#ff4d6d" opacity="0.7" />
          <line x1="68" y1="55" x2="68" y2="100" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="60" y="60" width="16" height="36" rx="2" fill="#ff4d6d" opacity="0.7" />

          {/* IDM — fake bullish CHoCH (small bounce that "looks" like reversal) */}
          <line x1="108" y1="70" x2="108" y2="120" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="100" y="72" width="16" height="40" rx="2" fill="#27e6a3" opacity="0.75" />
          <line x1="145" y1="55" x2="145" y2="95" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="137" y="58" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.75" />

          {/* IDM CHoCH level - breaks above the previous LH */}
          <line x1="60" y1="55" x2="300" y2="55" stroke="#ec4899" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <rect x="155" y="42" width="78" height="16" rx="3" fill="#ec4899" fillOpacity="0.15" />
          <text x="194" y="53" textAnchor="middle" fill="#ec4899" fontSize="9" fontFamily="monospace" fontWeight="bold">IDM — Faux CHoCH</text>

          {/* Traders go long here — then get trapped */}
          <text x="175" y="35" textAnchor="middle" fill="#ec4899" fontSize="8" fontFamily="monospace">Traders achètent ici...</text>
          <polygon points="175,37 171,46 179,46" fill="#ec4899" opacity="0.7" />

          {/* Price reverses strongly after IDM */}
          <line x1="182" y1="38" x2="182" y2="85" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="174" y="45" width="16" height="38" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="220" y1="55" x2="220" y2="130" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="212" y="62" width="16" height="62" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="258" y1="80" x2="258" y2="160" stroke="#ff4d6d" strokeWidth="2" />
          <rect x="250" y="90" width="16" height="66" rx="2" fill="#ff4d6d" opacity="0.9" />

          {/* Real OB — the last up candle before the real drop */}
          <rect x="137" y="58" width="16" height="32" rx="2" fill="#27e6a3" opacity="0 " />
          <rect x="127" y="42" width="36" height="14" rx="3" fill="#27e6a3" fillOpacity="0.15" />
          <text x="145" y="53" textAnchor="middle" fill="#27e6a3" fontSize="7" fontFamily="monospace">Vrai OB →</text>

          {/* Real OB zone */}
          <rect x="182" y="58" width="330" height="27" fill="#27e6a3" fillOpacity="0.06" />
          <line x1="182" y1="58" x2="510" y2="58" stroke="#27e6a3" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />
          <line x1="182" y1="85" x2="510" y2="85" stroke="#27e6a3" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />
          <text x="450" y="74" textAnchor="middle" fill="#27e6a3" fontSize="8" fontFamily="monospace" opacity="0.7">Vrai OB</text>

          {/* SSL target */}
          <line x1="200" y1="175" x2="510" y2="175" stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
          <text x="205" y="188" fill="#38bdf8" fontSize="8" fontFamily="monospace">Target : SSL</text>

          {/* Drop continues */}
          <line x1="296" y1="115" x2="296" y2="182" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="288" y="125" width="16" height="52" rx="2" fill="#ff4d6d" opacity="0.85" />
          <line x1="335" y1="140" x2="335" y2="182" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="327" y="148" width="16" height="32" rx="2" fill="#ff4d6d" opacity="0.75" />
        </svg>
      </div>

      {/* IDM before a real bullish setup */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">IDM Haussier — faux CHoCH baissier avant le vrai move haussier</p>
        <svg viewBox="0 0 520 210" className="w-full rounded-lg bg-[#0b0d12]" aria-label="Inducement haussier">
          {[40, 80, 120, 160].map((y) => (
            <line key={y} x1="10" y1={y} x2="510" y2={y} stroke="#1f2430" strokeWidth="1" />
          ))}

          {/* Phase 1 — bullish trend */}
          <line x1="30" y1="140" x2="30" y2="175" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="22" y="145" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.7" />
          <line x1="68" y1="105" x2="68" y2="148" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="60" y="108" width="16" height="32" rx="2" fill="#27e6a3" opacity="0.7" />

          {/* IDM — fake bearish CHoCH */}
          <line x1="108" y1="90" x2="108" y2="132" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="100" y="92" width="16" height="36" rx="2" fill="#ff4d6d" opacity="0.75" />
          <line x1="145" y1="108" x2="145" y2="148" stroke="#ff4d6d" strokeWidth="1.5" />
          <rect x="137" y="112" width="16" height="32" rx="2" fill="#ff4d6d" opacity="0.75" />

          {/* IDM CHoCH level */}
          <line x1="60" y1="148" x2="300" y2="148" stroke="#ec4899" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <rect x="155" y="150" width="78" height="16" rx="3" fill="#ec4899" fillOpacity="0.15" />
          <text x="194" y="161" textAnchor="middle" fill="#ec4899" fontSize="9" fontFamily="monospace" fontWeight="bold">IDM — Faux CHoCH</text>

          <text x="175" y="182" textAnchor="middle" fill="#ec4899" fontSize="8" fontFamily="monospace">Traders vendent ici...</text>
          <polygon points="175,180 171,170 179,170" fill="#ec4899" opacity="0.7" />

          {/* Price reverses bullish strongly after IDM */}
          <line x1="182" y1="112" x2="182" y2="158" stroke="#27e6a3" strokeWidth="2" />
          <rect x="174" y="118" width="16" height="38" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="220" y1="72" x2="220" y2="125" stroke="#27e6a3" strokeWidth="2" />
          <rect x="212" y="75" width="16" height="48" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="258" y1="42" x2="258" y2="88" stroke="#27e6a3" strokeWidth="2" />
          <rect x="250" y="45" width="16" height="42" rx="2" fill="#27e6a3" opacity="0.9" />

          {/* Vrai OB zone */}
          <rect x="182" y="118" width="330" height="30" fill="#ff4d6d" fillOpacity="0.06" />
          <line x1="182" y1="118" x2="510" y2="118" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />
          <line x1="182" y1="148" x2="510" y2="148" stroke="#ff4d6d" strokeWidth="1" strokeDasharray="3 2" opacity="0.4" />
          <text x="450" y="136" textAnchor="middle" fill="#ff4d6d" fontSize="8" fontFamily="monospace" opacity="0.7">Vrai OB</text>

          {/* BSL target */}
          <line x1="200" y1="28" x2="510" y2="28" stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 3" opacity="0.5" />
          <text x="205" y="22" fill="#38bdf8" fontSize="8" fontFamily="monospace">Target : BSL</text>

          <line x1="296" y1="22" x2="296" y2="55" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="288" y="22" width="16" height="30" rx="2" fill="#27e6a3" opacity="0.85" />
          <line x1="335" y1="18" x2="335" y2="48" stroke="#27e6a3" strokeWidth="1.5" />
          <rect x="327" y="18" width="16" height="26" rx="2" fill="#27e6a3" opacity="0.8" />
        </svg>
      </div>

      {/* IDM vs Real setup comparison */}
      <div>
        <p className="mb-2 text-xs font-medium text-muted-foreground">Comment distinguer IDM et vrai setup</p>
        <svg viewBox="0 0 520 110" className="w-full rounded-lg bg-[#0b0d12]" aria-label="IDM vs real setup">
          {/* Left side — IDM characteristics */}
          <rect x="10" y="8" width="240" height="95" rx="6" fill="#ec4899" fillOpacity="0.05" stroke="#ec4899" strokeWidth="0.5" opacity="0.7" />
          <text x="130" y="24" textAnchor="middle" fill="#ec4899" fontSize="9" fontFamily="monospace" fontWeight="bold">IDM — Signes caractéristiques</text>
          <text x="20" y="42" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Petit CHoCH, faible impulsion</text>
          <text x="20" y="56" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Structure interne (pas externe)</text>
          <text x="20" y="70" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Pas de FVG/OB associé solide</text>
          <text x="20" y="84" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Contre le biais HTF</text>
          <text x="20" y="98" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Juste avant une zone clé</text>

          {/* Right side — Real setup */}
          <rect x="266" y="8" width="244" height="95" rx="6" fill="#27e6a3" fillOpacity="0.05" stroke="#27e6a3" strokeWidth="0.5" opacity="0.7" />
          <text x="388" y="24" textAnchor="middle" fill="#27e6a3" fontSize="9" fontFamily="monospace" fontWeight="bold">Vrai Setup — Signes caractéristiques</text>
          <text x="276" y="42" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• BOS/CHoCH impulsif et net</text>
          <text x="276" y="56" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Structure externe cassée</text>
          <text x="276" y="70" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• OB/FVG solide dans la zone</text>
          <text x="276" y="84" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Aligné avec biais HTF</text>
          <text x="276" y="98" fill="#9aa3b2" fontSize="8" fontFamily="monospace">• Après sweep de liquidité</text>
        </svg>
      </div>
    </div>
  )
}

export default function InducementPage() {
  return (
    <ConceptLayout
      title="Inducement"
      shortTitle="IDM"
      color="text-pink-400"
      bgColor="bg-pink-400/5"
      borderColor="border-pink-400/20"
      definition="Mouvement délibéré du marché conçu pour piéger les traders dans une mauvaise direction avant le vrai setup. L'IDM est un faux CHoCH ou BOS qui déclenche les entrées retail, puis le marché repart dans le sens opposé."
      logic="Les institutions ont besoin de contreparties pour leurs ordres. L'Inducement est le mécanisme par lequel elles 'induisent' les traders retail à prendre position dans la mauvaise direction — créant ainsi les contreparties nécessaires. Un IDM ressemble à un vrai CHoCH ou BOS sur le LTF : le prix casse une structure interne, les traders entrent dans ce sens, leurs stops sont placés au-delà. Les institutions livrent dans le sens opposé, déclenchent ces stops (= liquidité), puis le vrai mouvement a lieu. L'IDM précède donc toujours le vrai setup — le reconnaître t'évite de te retrouver du mauvais côté."
      rules={[
        {
          title: "Comment identifier un Inducement",
          items: [
            "C'est un CHoCH ou BOS sur la structure INTERNE, pas externe — il ne casse pas les gros swings.",
            "L'impulsion est faible et courte — peu de momentum comparé à un vrai BOS.",
            "Il survient dans une zone clé (OB, FVG, premium/discount) juste AVANT la vraie réaction attendue.",
            "Il va contre le biais HTF : IDM haussier en contexte D1 baissier.",
            "Après l'IDM, le prix revient rapidement dans la direction initiale avec une impulsion forte.",
          ],
        },
        {
          title: "Utiliser l'IDM pour améliorer son entrée",
          items: [
            "Si tu identifies un IDM, attends la fin du faux mouvement avant d'entrer dans le vrai sens.",
            "Le retour après l'IDM crée souvent un OB ou FVG exploitable — c'est le 'real entry point'.",
            "L'IDM te confirme que la zone est toujours active et que les institutions y opèrent.",
            "Stratégie : laisser l'IDM se former, attendre le CHoCH LTF dans la vraie direction, entrer.",
            "Ne jamais entrer PENDANT l'IDM — attendre qu'il soit terminé et invalidé.",
          ],
        },
        {
          title: "IDM vs Vrai BOS/CHoCH",
          items: [
            "IDM : structure interne, faible impulsion, contre HTF, précède une zone majeure.",
            "Vrai BOS : structure externe cassée, forte impulsion, aligné HTF, suivi d'OB/FVG établi.",
            "Si tu n'es pas sûr : attends la confirmation HTF avant d'agir.",
          ],
        },
      ]}
      checklist={[
        { label: "Structure interne cassée (pas externe)" },
        { label: "Impulsion faible, courte" },
        { label: "Contre le biais HTF" },
        { label: "Zone clé présente (OB, FVG) près de l'IDM" },
        { label: "IDM terminé — prix revenu dans le vrai sens" },
        { label: "Entrée après confirmation du vrai CHoCH/BOS" },
      ]}
      mistakes={[
        "Entrer dans le sens de l'IDM en pensant que c'est le vrai setup — c'est LE piège.",
        "Confondre IDM et vrai CHoCH — vérifier toujours si la structure EXTERNE est cassée.",
        "Ne pas attendre la fin de l'IDM pour entrer — on entre après, pas pendant.",
        "Ignorer le contexte HTF — un IDM haussier en D1 baissier devrait te mettre en alerte.",
        "Trop analyser et voir des IDM partout — un IDM doit être clairement contre le contexte HTF.",
      ]}
      diagrams={<InducementDiagram />}
      placeholderImages={[
        { label: "IDM baissier avant vrai rally" },
        { label: "IDM haussier avant vrai dump" },
        { label: "Entrée après IDM — OB formé" },
        { label: "IDM vs vrai BOS — comparaison" },
      ]}
    />
  )
}
