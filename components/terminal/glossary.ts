"use client"

import { useEffect } from "react"

/**
 * Définitions affichées au survol : titres de colonnes, libellés d'indicateurs et de cartes, dans tous les écrans.
 * Clé : mot ou expression cherchés dans le libellé (sans accents, en minuscules) ; la plus longue gagne.
 */
export const GLOSSARY: [string, string][] = [
  ["hurst", "Exposant de Hurst : 0,5 = marche au hasard ; au-dessus, les mouvements ont tendance à se prolonger ; en dessous, à se retourner."],
  ["demi-vie", "Temps moyen pour qu'un écart à la moyenne se réduise de moitié (modèle de retour à la moyenne)."],
  ["ratio de variance", "Rapport de la variance sur q jours à q fois la variance journalière : > 1 = tendance, < 1 = retour à la moyenne."],
  ["autocorrelation", "Corrélation d'un rendement avec les rendements précédents : positive = inertie, négative = retournements."],
  ["asymetrie", "Asymétrie de la distribution : négative = grosses baisses plus fréquentes que grosses hausses."],
  ["kurtosis", "Épaisseur des queues : au-dessus de 3, les mouvements extrêmes sont plus fréquents que dans une loi normale."],
  ["sharpe", "Rendement annualisé divisé par la volatilité annualisée : rendement obtenu par unité de risque."],
  ["calmar", "Rendement annuel divisé par la pire perte (drawdown) : capacité à gagner sans trop creuser."],
  ["drawdown", "Perte maximale depuis un plus haut, avant de revenir au plus haut."],
  ["perte maximale", "Perte maximale depuis un plus haut, avant de revenir au plus haut."],
  ["beta", "Sensibilité : variation moyenne de l'actif pour une variation de 1 de la référence."],
  ["bêta", "Sensibilité : variation moyenne de l'actif pour une variation de 1 de la référence."],
  ["r²", "Part des mouvements de l'actif expliquée par le facteur (0 à 100 %)."],
  ["correlation", "De −1 (sens opposés) à +1 (même sens) : à quel point deux actifs bougent ensemble."],
  ["z-score", "Écart à la moyenne exprimé en écarts-types : au-delà de ±2, la valeur est inhabituelle."],
  ["ecart-type", "Mesure de la dispersion : environ 68 % des valeurs sont à moins d'un écart-type de la moyenne."],
  ["σ", "Écart-type : au-delà de ±2 σ, la valeur est inhabituelle."],
  ["percentile", "Position dans l'historique : 90 % = plus haut que 90 % des valeurs passées."],
  ["rang", "Position dans l'historique : 100 % = plus haut de la période, 0 % = plus bas."],
  ["atr", "Average True Range : amplitude moyenne d'une bougie, mesure de la volatilité en prix."],
  ["rsi", "Relative Strength Index (0 à 100) : au-dessus de 70, hausse rapide récente ; sous 30, baisse rapide."],
  ["mm200", "Moyenne mobile des 200 dernières séances : repère de la tendance de fond."],
  ["mm50", "Moyenne mobile des 50 dernières barres."],
  ["mm20", "Moyenne mobile des 20 dernières barres."],
  ["vwap", "Prix moyen pondéré par les volumes depuis l'ouverture : prix moyen payé par le marché."],
  ["adr", "Amplitude journalière moyenne : distance moyenne entre plus haut et plus bas du jour."],
  ["volatilite implicite", "Volatilité annuelle que le prix des options anticipe ; à comparer à la volatilité réalisée."],
  ["vol. implicite", "Volatilité annuelle que le prix des options anticipe ; à comparer à la volatilité réalisée."],
  ["implicite", "Volatilité annuelle que le prix des options anticipe."],
  ["realisee", "Volatilité annualisée réellement observée sur les dernières séances."],
  ["prime de volatilite", "Implicite moins réalisée : positive, les options sont chères face aux mouvements récents."],
  ["skew", "Surcoût de volatilité des puts (protection) face aux calls à même distance : élevé = peur d'une baisse."],
  ["25δ", "Option de delta 25 % : environ une chance sur quatre de finir dans la monnaie."],
  ["25 delta", "Option de delta 25 % : environ une chance sur quatre de finir dans la monnaie."],
  ["sourire", "Volatilité implicite selon le prix d'exercice : sa forme montre où le marché paie la protection."],
  ["structure par terme", "Volatilité implicite selon l'échéance : croissante = normal, inversée = stress immédiat."],
  ["pente", "Différence de volatilité entre échéance lointaine et proche : négative = stress."],
  ["mouvement attendu", "Prix du straddle à la monnaie : amplitude que le marché paie jusqu'à l'échéance (≈ 68 % de chances d'y rester)."],
  ["put / call", "Volume (ou positions) de puts rapporté aux calls : élevé = forte demande de protection."],
  ["put/call", "Volume de puts rapporté aux calls : élevé = forte demande de protection."],
  ["gamma", "Sensibilité du delta : quand les teneurs de marché sont en gamma positif, ils freinent les mouvements ; en gamma négatif, ils les amplifient."],
  ["bascule", "Prix où le gamma des teneurs de marché change de signe : en dessous, les mouvements s'amplifient."],
  ["mur", "Prix d'exercice où se concentre le gamma des calls (résistance) ou des puts (support) selon les options ouvertes."],
  ["max pain", "Prix où les acheteurs d'options perdraient le plus à l'échéance."],
  ["vvix", "Volatilité du VIX : élevée = incertitude sur la peur elle-même."],
  ["skew (", "Indice SKEW du CBOE : prix des scénarios de krach ; au-dessus de 140, protection extrême recherchée."],
  ["move", "Indice MOVE : volatilité implicite des taux américains (le VIX des obligations)."],
  ["vix", "Volatilité implicite à 30 jours du S&P 500 : au-dessus de 20, marché nerveux ; au-dessus de 30, stress."],
  ["contango", "Courbe croissante : l'échéance lointaine est plus chère que la proche (situation normale)."],
  ["momentum", "Performance passée sur la période : les actifs qui ont monté ont tendance à continuer (prime de momentum)."],
  ["portage", "Écart de taux d'intérêt gagné en détenant la devise à haut taux face à celle à bas taux (carry)."],
  ["carry", "Écart de taux d'intérêt gagné en détenant la devise à haut taux (portage)."],
  ["valeur (ppa)", "Écart à la parité de pouvoir d'achat : positif = devise bon marché, appelée à remonter à long terme."],
  ["ppa", "Parité de pouvoir d'achat : taux de change qui égalise le prix d'un même panier de biens."],
  ["score composite", "Moyenne des scores standardisés de chaque facteur dans la classe d'actifs."],
  ["cointegration", "Deux prix liés à long terme : leur écart revient vers sa moyenne (test d'Engle-Granger)."],
  ["adf", "Test de Dickey-Fuller augmenté : plus la statistique est négative, plus l'écart revient vers sa moyenne (−3,34 = seuil de 5 %)."],
  ["rapport de couverture", "Quantité du second actif qui neutralise le premier dans la paire."],
  ["force relative", "Rapport entre deux actifs : s'il monte, le premier fait mieux que le second."],
  ["gdpnow", "Estimation de la Fed d'Atlanta de la croissance du trimestre en cours, mise à jour après chaque statistique."],
  ["cfnai", "Indice d'activité de la Fed de Chicago (85 indicateurs) : 0 = croissance normale, moyenne 3 mois sous −0,7 = récession."],
  ["stress financier", "Indice de la Fed de Saint-Louis : 0 = conditions normales, positif = tensions financières."],
  ["indice hebdomadaire", "Weekly Economic Index (Fed de New York) : croissance sur un an du PIB estimée chaque semaine."],
  ["surprise", "Écart entre le chiffre publié et la prévision des économistes, en écarts-types."],
  ["ecart a la tendance", "Dernier chiffre officiel face à sa tendance récente, en écarts-types (sans consensus)."],
  ["taux reel", "Taux d'intérêt moins l'inflation : ce que rapporte réellement l'argent placé."],
  ["courbe", "Taux selon l'échéance : inversée (court > long), elle a précédé la plupart des récessions."],
  ["cot", "Positions des spéculateurs sur les contrats à terme (CFTC) : aux extrêmes, le mouvement est souvent avancé."],
  ["gpr", "Indice de risque géopolitique de Caldara et Iacoviello (Fed) : part des articles parlant de tensions, 100 = moyenne 1985-2019."],
  ["ecart a la normale", "Niveau actuel face aux 36 mois précédents, en écarts-types : au-delà de +1,5, tensions inhabituelles."],
  ["intensite", "Nombre d'articles récents rapporté à la normale : × 2 = deux fois plus d'articles que d'habitude."],
  ["piotroski", "Score de solidité comptable de 0 à 9 : 8-9 = entreprise solide, 0-2 = fragile."],
  ["altman", "Score de risque de faillite : sous 1,8, zone de détresse ; au-dessus de 3, zone sûre."],
  ["beneish", "Score de détection de manipulation comptable : au-dessus de −1,78, comptes à vérifier."],
  ["roic", "Rentabilité du capital investi : au-dessus du coût du capital (≈ 8 %), l'entreprise crée de la valeur."],
  ["peg", "PER divisé par la croissance attendue : autour de 1, prix raisonnable pour la croissance."],
  ["dcf", "Valeur actualisée des flux de trésorerie futurs : estimation de la valeur intrinsèque."],
  ["bpa", "Bénéfice par action."],
  ["revisions", "Analystes ayant relevé ou abaissé leur estimation récemment : les hausses précèdent souvent de bonnes surprises."],
  ["objectif de cours", "Prix visé à 12 mois par les analystes, en moyenne."],
  ["expectancy", "Gain moyen par trade, en R."],
  ["espérance", "Gain moyen par trade, en R."],
  ["position dans le range", "0 % = au plus bas des 50 dernières barres, 100 % = au plus haut."],
  ["structure", "Suite des derniers sommets et creux : montants = tendance haussière, descendants = baissière."],
  ["liquidite", "Bilans cumulés des banques centrales : en hausse, ils soutiennent les actifs risqués."],
  ["largeur", "Part des actions au-dessus de leur moyenne : une hausse portée par peu de titres est fragile."],
]

const norm = (s: string) => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")} `
const KEYS = GLOSSARY.map(([k, v]) => [norm(k).trim(), v] as const).sort((a, b) => b[0].length - a[0].length)

const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// Mots courts : mot entier seulement (« rang » ne doit pas trouver « orange »). Le terme qui ouvre le libellé gagne,
// puis le plus long : « Skew 25 delta » se définit par le skew.
const MATCHERS = KEYS.map(([k, v]) => {
  const re = k.length <= 5 ? new RegExp(`(^|[^a-z0-9])${esc(k)}(?=[^a-z0-9]|$)`) : null
  return { k, v, at: (t: string) => { if (re) { const m = re.exec(t); return m ? m.index + m[1].length : -1 } return t.indexOf(k) } }
})

export function definitionFor(label: string): string | null {
  const t = norm(label)
  if (t.trim().length > 60) return null
  let best: { i: number; len: number; v: string } | null = null
  for (const m of MATCHERS) {
    const i = m.at(t)
    if (i < 0) continue
    if (!best || i < best.i || (i === best.i && m.k.length > best.len)) best = { i, len: m.k.length, v: m.v }
  }
  return best?.v ?? null
}

const SELECTOR = "th, .t-kpi > span, .t-label, .t-card-h > span:first-child, .t-meter-top > .t-label"

/** Ajoute la définition au survol (attribut title) et un soulignement pointillé aux libellés connus. */
export function useGlossaryHover() {
  useEffect(() => {
    const onOver = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(SELECTOR) as HTMLElement | null
      if (!el || el.dataset.gl) return
      el.dataset.gl = "1"
      if (el.title) return
      const def = definitionFor(el.textContent ?? "")
      if (def) { el.title = def; el.classList.add("t-term") }
    }
    document.addEventListener("mouseover", onOver, { passive: true })
    return () => document.removeEventListener("mouseover", onOver)
  }, [])
}
