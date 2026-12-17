# Recherche v16 — concepts ICT/SMC rendus mécaniques (pré-enregistrement)

Écrit le 17/12/2026 à 16 h 50 (Paris), **avant tout calcul**. Ne pas modifier après avoir vu un résultat.

## Question
Existe-t-il, parmi des concepts ICT/SMC jamais testés dans les recherches v4 à v15, une règle intraday qui, ajoutée au
robot, permette d'atteindre **au moins 5 R par mois** sans que l'avantage s'explique par la chance ?

Repère honnête : le robot fait 2,75 R/mois sur 2019-2026 (période où ses règles ont été choisies, chiffre flatté) et
environ 0,6 R/mois sur 2010-2018 (années jamais vues).

## Ce qui est exclu (déjà testé en v13, perdant après frais)
Cassure de la plage d'ouverture, momentum première/dernière demi-heure, frontière de bruit, écart d'ouverture, sessions
forex, or aux heures asiatiques, Gotobi, fixings. Le setup CRT H4 + FVG + CISD M15 (backtest du 13/12, perdant).

## Données et frais
- Minutes HistData corrigées (`data/v13/M1_<SYM>.parquet`, heure locale de New York), regroupées en bougies de 5 minutes.
- 7 marchés : NSXUSD, SPXUSD, UKXGBP, XAUUSD, EURUSD, GBPUSD, USDJPY. **Une règle s'applique aux 7 à la fois** (pas de choix marché par marché).
- Frais : écart achat/vente du robot payé une fois par trade (XAU 0,30 ; NSX 1,5 ; SPX 0,5 ; UKX 1,0 ; EUR 0,0001 ; GBP 0,00015 ; JPY 0,012). Pas de nuit : toute position est fermée à 16 h (New York).
- Stop touché dans une bougie : sortie au stop, ou à l'ouverture si la bougie s'ouvre au-delà. Si le stop et l'objectif sont dans la même bougie, **le stop compte** (prudent).
- Trade ignoré si le risque est inférieur à 5 fois l'écart achat/vente (les frais mangeraient tout).
- Un seul trade par marché, par jour et par variante (le premier signal).
- Jour de séance : de 17 h à 17 h (New York), comme le robot. Plus haut et plus bas de la veille (PDH/PDL) calculés sur cette séance.

## Les 3 familles (12 variantes au total)
**A. Balayage du plus haut / plus bas de la veille (« turtle soup »)** — pendant la fenêtre, le prix dépasse le PDH
(ou le PDL), puis une bougie de 5 min referme de l'autre côté : vente (ou achat). Stop au-delà de l'extrême du
balayage (+ 1 écart). Objectif en multiple du risque. Sortie forcée à 16 h.
Réglages : fenêtre {Londres 2 h-5 h, New York 8 h 30-11 h} × objectif {1,5 R ; 3 R} → 4 variantes.

**B. Balayage du range asiatique (« Judas swing »)** — range asiatique = plus haut et plus bas de 20 h à minuit
(New York). Pendant la fenêtre, balayage d'un côté puis clôture 5 min revenue dans le range : position vers l'autre
côté. Stop au-delà de l'extrême du balayage (+ 1 écart). Sortie forcée à 16 h.
Réglages : fenêtre {Londres 2 h-5 h ; 2 h-11 h} × objectif {côté opposé du range ; 2 R} → 4 variantes.

**C. FVG de 10 h-11 h (« silver bullet »)** — premier écart de juste valeur (3 bougies de 5 min) formé entre 10 h et
11 h ; entrée quand le prix revient dans l'écart (bord le plus proche), stop au-delà de la première bougie du motif,
objectif en multiple du risque, sortie forcée à 16 h.
Réglages : objectif {2 R ; 3 R} × filtre de sens {aucun ; dans le sens de l'écart entre le prix de 10 h et l'ouverture de minuit} → 4 variantes.

## Périodes et règle de décision (identiques à la v12)
- **Conception : 2010-2017** ; moitiés 2010-2013 et 2014-2017. **2018-2026 ouvert une seule fois**, à la fin, pour les candidats figés.
- Groupe (même famille, réglages différents) **stable** : au moins la moitié des réglages gagnent sur 2010-2017 et la médiane des Sharpe est positive.
- Dans un groupe stable, le meilleur réglage est **candidat** s'il gagne sur les deux moitiés avec au moins 100 trades.
- **Filtre anti-chance** : Sharpe dégonflé (Bailey et López de Prado) avec le total des essais = 679 + 12 = **691**, dispersion des Sharpe des recherches précédentes (variance journalière 0,003365). « Retenu strict » si ≥ 0,95.
- 2018-2026 : le candidat doit gagner (Sharpe > 0 et espérance par trade > 0, au moins 30 trades).
- **Objectif 5 R/mois** : mesuré sur 2018-2026, robot + candidats retenus, chaque trade à 1 R, avec la pire baisse. Un résultat au-dessus de 5 R/mois obtenu en ajoutant des candidats non retenus ne compte pas.
