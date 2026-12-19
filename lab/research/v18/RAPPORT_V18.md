# Recherche v18 — audit quant du robot et meilleure stratégie (19 décembre 2026)

Rapport complet : onglet « Audit du robot (v18) » du document https://claude.ai/artifact/LxgZfjG1j1bXN763nMUnS1.
Protocole : PREENREGISTREMENT.md (commit 4201e56, avant tout calcul). 4 essais ajoutés : **713 au total**.

## La réponse
La meilleure stratégie trouvée est **le robot sans ses 13 règles forex** (22 règles : indices, or, argent, Brent).
À 1 % par trade, R réalisés : 2010-2018 (jamais vues) +0,99 %/mois, pire baisse −25 % (robot complet : +0,63 %, −57 %) ;
2019-2026 +1,98 %/mois, −26 % (complet : +2,77 %, −22 %) ; 2010-2026 +1,47 %/mois, Sharpe 1,15, Calmar 0,67
(complet : +1,64 %, Sharpe 1,07, Calmar 0,34, pire baisse −57 %).

## Règles une par une
18 robustes (gagnent sur 2010-2018 et 2019-2026), 16 fragiles (gagnent seulement sur leurs années de choix), 1 perdante
(FTSE RSI2). Indices US : 12 sur 12 robustes ; forex : 4 sur 13 ; autres marchés : 2 sur 10 (or NR7, Brent IBS).

## Améliorations (2010-2026)
| Variante | R/mois 2010-18 | R/mois 2019-26 | Sharpe | Calmar | Pire baisse |
|---|---|---|---|---|---|
| Robot (journalier) | 0,64 | 2,75 | 0,77 | 0,35 | 56 R |
| B1 volatilité pilotée | 0,44 | 2,75 | 0,76 | 0,30 | 61 R |
| B2 filtre de courbe | 0,16 | 1,80 | 0,52 | 0,20 | 56 R |
| Robot (R réalisés) | 0,63 | 2,77 | 1,07 | 0,34 | 57 R |
| B3 sans forex | 0,99 | 1,98 | 1,15 | 0,67 | 26 R |
| B4 règles robustes (en échantillon) | 1,16 | 1,60 | 1,21 | 0,59 | 28 R |

## Fichiers
audit.py · regles.csv · ameliorations.csv · fiche_robot_1pct.csv · fiche_comparee_1pct.csv · variantes_v18.json
