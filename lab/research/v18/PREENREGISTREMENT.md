# Recherche v18 — audit quant complet du robot et améliorations de dosage (écrit le 19/12/2026 vers 23 h 20, avant tout calcul)

Demande : vérifier toutes les règles et stratégies, chercher des améliorations jamais testées, analyse quant complète
avec ratios, et désigner la meilleure stratégie. Essais déjà faits : 709. Cette recherche ajoute **4 essais** (713).

Données : trades et série journalière du robot recalculés sur HistData, journée coupée à 17 h New York
(backtest-smc/results/v12/robot_hd_trades_17h_corrige.parquet et robot_hd_17h_corrige.parquet), frais du robot.
Deux périodes, toujours montrées séparément :
- U = 2010-01 → 2018-12 : jamais vues par la sélection des 35 règles ;
- S = 2019-02 → 2026-11 : années de choix et de vérification des règles (flatteuses).

## A. Audit (descriptif, aucun essai)
Par règle (35) et par période : trades, part de gagnants, espérance (R/trade), facteur de profit, rapport gain moyen /
perte moyenne, R total, pire baisse (R, sur les sorties), plus longue série de pertes.
Pour le robot entier, à 1 % de risque par trade : rendement par mois et par an, volatilité, Sharpe, Sortino, Calmar,
indice d'ulcère, pire baisse et sa durée, VaR et CVaR 95 % journalières, asymétrie, aplatissement, rapport de queue
(95e / 5e centile), pire jour, semaine, mois, année, part de mois positifs.
Classement des règles : « robuste » si espérance > 0 sur U ET sur S avec au moins 30 trades sur U ; « fragile » si > 0
sur S seulement ; « perdante » si ≤ 0 sur S.

## B. Améliorations de dosage (4 essais, aucun nouveau signal)
Mesurées sur U, sur S et sur 2010-2026, comparées au robot tel quel (même risque par trade) : R par mois, Sharpe,
Calmar, pire baisse, mois négatifs.
- B1 Volatilité pilotée : le R du jour est multiplié par min(2, max(0,5, σ_cible / σ_60j)), σ_60j = écart-type des
  60 derniers jours (jusqu'à la veille), σ_cible = médiane de σ_60j sur tout le passé disponible jusqu'à la veille.
- B2 Filtre de courbe : le R du jour ne compte que si la courbe cumulée du robot, la veille, est au-dessus de sa
  moyenne 100 jours (les trades continuent d'être suivis sur le papier).
- B3 Sans forex : on retire les 13 règles forex (GBPUSD, EURUSD, USDJPY, EURJPY, GBPJPY, CHFJPY, EURGBP).
- B4 Règles robustes seulement : on garde les règles « robustes » au sens du volet A.
B1 et B2 sont approchés sur le résultat journalier (positions de plusieurs jours) ; B3 et B4 sont calculés sur les R
réalisés à la date de sortie. B4 utilise U et S pour choisir : il est en échantillon partout, c'est un contrôle de
cohérence, pas une preuve. Aucun choix ne sera changé après avoir vu les résultats.
