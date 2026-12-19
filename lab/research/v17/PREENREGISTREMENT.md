# Recherche v17 — pré-enregistrement (écrit le 19/12/2026, avant tout calcul)

Objectif (demande du 19/12/2026) : faire le point, famille par famille, sur ce qui est réellement rentable et
réalisable : scalping et intraday, swing, crypto, investissement. Rendement exprimé en R (1 R = 0,25 % du compte,
le risque d'un trade du robot) et en % du compte par mois, toujours après frais.

Essais déjà faits : 691 (recherche 690 + labo 1). Cette recherche ajoute **15 essais**, soit **706** au total, utilisé
pour le seuil de chance (Sharpe dégonflé, Bailey et López de Prado).

## A. Le mur des frais (descriptif, ne compte pas comme essai)
7 marchés en minutes (HistData, heure de New York) : US Tech 100, US500, FTSE 100, or, EURUSD, GBPUSD, USDJPY.
Pour des horizons de 1, 5, 15, 60 et 240 minutes, pendant la séance principale de chaque marché : mouvement
absolu médian, comparé à l'écart achat/vente de Capital.com utilisé par le robot (NSX 1,5 ; SPX 0,5 ; UKX 1,0 ;
or 0,30 ; EURUSD 0,0001 ; GBPUSD 0,00015 ; USDJPY 0,012). Mesuré sur 2010-11 → 2017 seulement.

## B. Scalping sur bougies de 5 minutes (6 essais)
Séance de chaque marché (heure de New York) : indices US 9 h 30 → 16 h ; FTSE 3 h → 11 h 30 ; or et forex 3 h → 12 h.
Aucune position gardée après la fin de séance. Frais : un écart complet par aller-retour. Entrée au cours
d'ouverture de la bougie suivant le signal. Stop touché dans la bougie = sortie au stop (ou à l'ouverture si elle
est au-delà). Un trade à la fois par marché. R = résultat / distance du stop.
- B1 RSI(2) sur 5 min, dans le sens de la moyenne exponentielle 200 (5 min) : achat si RSI2 < 5 et cours > EMA200,
  vente si RSI2 > 95 et cours < EMA200 ; sortie quand RSI2 repasse 70 (achat) ou 30 (vente), ou après 12 bougies ;
  stop 1,5 ATR(14) 5 min. Réglages : seuils 5/95 (B1a) et 10/90 (B1b).
- B2 Bandes de Bollinger (20) sur 5 min, retour à la moyenne : achat sous la bande basse, vente au-dessus de la
  bande haute ; sortie au retour à la moyenne 20 ou après 12 bougies ; stop 1,5 ATR(14). Écarts : 2 (B2a), 2,5 (B2b).
- B3 Cassure dans le sens de la journée : achat quand la clôture 5 min dépasse le plus haut des N dernières minutes
  et que le cours est au-dessus de l'ouverture de séance (vente symétrique) ; sortie à la fin de séance ou au stop
  1,5 ATR(14) suiveur. N = 30 min (B3a), 60 min (B3b).
Période de choix : 2010-11 → 2017 (moitiés 2010-11 → 2013 et 2014 → 2017). Résultat mesuré sur les 7 marchés
ensemble, chaque marché au même risque par trade.
Critère pour ouvrir 2018-2026 : Sharpe annuel ≥ 0,5 après frais, les deux moitiés positives, et Sharpe dégonflé
≥ 0,95 avec 706 essais. Sinon 2018-2026 n'est pas ouvert pour cette famille.

## C. Crypto (aucun nouvel essai)
Les 66 essais crypto existent déjà (v12, v14). On reprend la meilleure règle de la v14 (croisement de moyennes
10/50 jours sur BTC et ETH) et on la compare à l'achat-conservation de BTC et d'ETH sur 2015 → 2026 : rendement
annuel, pire baisse, pire année. Descriptif.

## D. Investissement long terme (6 essais, réglages publiés, rien n'est optimisé)
D1 SPY conservé ; D2 QQQ conservé ; D3 60 % SPY / 40 % IEF rééquilibré chaque mois ; D4 SPY avec filtre de
moyenne 10 mois (Faber 2007 : SPY si clôture mensuelle > moyenne 10 mois, sinon SHY) ; D5 momentum double GEM
(Antonacci : SPY si son rendement 12 mois > celui de SHY et > celui d'EFA, EFA si EFA est le meilleur, sinon IEF) ;
D6 portefeuille permanent (25 % SPY, TLT, GLD, SHY, rééquilibré chaque année).
Période : de la première date où tous les ETF existent à 2026-11 ; sous-période 2018 → 2026 affichée à part.
Mesures : rendement annuel composé, volatilité, pire baisse, pire année, mois positifs. Frais : 0,1 % par
changement de position. Ce sont des stratégies connues : on mesure, on ne choisit pas un gagnant.

## E. Améliorer le swing par le portefeuille (3 essais, aucune nouvelle règle)
Séries existantes : robot (17 h New York), IBS ETF sectoriels, IBS 99 actions, VIX extrême, croisement crypto
10/50, or aux heures asiatiques, prime de volatilité de Cooper. Poids fixés UNIQUEMENT avec les années de
conception (≤ 2017 ; crypto ≤ 2020) : inverse de la volatilité, puis mise à l'échelle pour que la volatilité du
portefeuille égale celle du robot sur ces années.
- E1 robot + les 6 séries ; E2 robot + crypto ; E3 robot + IBS actions (le réglage en cours en démo).
Mesure sur 2019-02 → 2026-11 (crypto à partir de 2021) : R/mois, pire baisse, mois négatifs, Sharpe, comparés au
robot seul. Limite connue : ces séries ont été choisies en connaissant déjà leur 2018-2026 (v12-v14) : ce volet est
exploratoire, il ne prouve rien.

## Ce qui sera dit quoi qu'il arrive
Toutes les familles, gagnantes ou perdantes, apparaissent dans le rapport, avec leurs chiffres.

## Additif F (écrit le 19/12/2026 à 22 h 30, heure de Paris, avant tout calcul) — levier sur tendance (3 essais, 709 au total)
Demande : viser de gros rendements (7 % par mois). Famille publiée et très reprise sur GitHub et Reddit : ETF à effet
de levier quotidien, gardé seulement quand l'indice est au-dessus de sa moyenne 200 jours, liquidités sinon.
Levier simulé depuis 1999 à partir des rendements quotidiens de l'indice (rendement × levier − frais de gestion
0,95 %/an − coût d'emprunt (levier − 1) × taux court), pour inclure le krach de 2000-2002 ; contrôle sur TQQQ réel
depuis 2010. Décision à la clôture, appliquée le lendemain ; 0,1 % par changement.
- F1 Nasdaq 100 (QQQ) × 3 avec filtre 200 jours ; F2 QQQ × 2 avec filtre 200 jours ; F3 S&P 500 (SPY) × 3 avec filtre.
Mesures sur 2000 → 2026-11 et 2010 → 2026-11 : rendement par an, pire baisse, pire année, rendement moyen par mois.
Référence sans filtre (levier conservé) affichée pour comparaison, non comptée comme essai.
