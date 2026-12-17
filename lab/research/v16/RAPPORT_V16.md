# Recherche v16 — concepts ICT/SMC rendus mécaniques (17 décembre 2026)

## La réponse
**Aucune des 12 variantes ne gagne, et aucune ne s'approche de 5 R par mois.** Les trois familles perdent sur
2010-2017, sur les deux moitiés et avec tous les réglages. Selon la règle fixée d'avance, il n'y a aucun candidat :
2018-2026 n'a pas été ouvert. Total des essais : **691**.

## Ce qui a été testé
Règles fixées avant tout calcul (`PREENREGISTREMENT.md`), sur 7 marchés à la fois (US Tech 100, US500, FTSE, or,
EURUSD, GBPUSD, USDJPY), bougies de 5 minutes, frais du robot, positions fermées à 16 h (New York) :

| Famille | Idée | Réglages |
|---|---|---|
| A. Balayage du plus haut / plus bas de la veille | le prix dépasse le PDH (PDL), puis referme de l'autre côté : position inverse | Londres 2 h-5 h ou New York 8 h 30-11 h ; objectif 1,5 R ou 3 R |
| B. Balayage du range asiatique (« Judas swing ») | range de 20 h à minuit ; balayage d'un côté puis retour dans le range | Londres 2 h-5 h ou 2 h-11 h ; objectif côté opposé ou 2 R |
| C. FVG de 10 h-11 h (« silver bullet ») | premier écart de juste valeur formé entre 10 h et 11 h, entrée au retour dans l'écart | objectif 2 R ou 3 R ; avec ou sans filtre de sens depuis minuit |

## Résultats sur 2010-2017 (frais compris)

| Famille | Réglages gagnants | Sharpe médian | Gain moyen par trade | Trades |
|---|---|---|---|---|
| A. Balayage PDH/PDL | 0 sur 4 | −1,0 | −0,063 R | 13 586 |
| B. Range asiatique | 0 sur 4 | −1,9 | −0,109 R | 20 214 |
| C. FVG 10 h-11 h | 0 sur 4 | −1,9 | −0,128 R | 19 070 |

Le moins mauvais : balayage du PDH/PDL à Londres, objectif 3 R, à −0,039 R par trade (−1,2 R par mois).

## Pourquoi
- **Les frais pèsent lourd.** Le stop est proche (quelques points), donc l'écart achat/vente représente 0,04 à 0,13 R par trade.
- **Même avant frais, il n'y a pas d'avantage.** Les taux de réussite (31 à 43 %) correspondent à peu près à ce que donne le
  hasard avec ces objectifs (1,5 à 3 R). Le motif ne prédit pas mieux qu'une pièce.
- C'est cohérent avec la v13 (cassures d'ouverture, sessions, momentum intraday) et avec le backtest du setup CRT : en
  intraday, sur CFD, les petits avantages sont plus petits que les frais.

## À ne pas faire
- **Retenir un marché après coup.** Le balayage de Londres gagne sur le S&P 500 seul (+0,13 R par trade), mais choisir le
  marché qui a gagné, c'est choisir avec la réponse sous les yeux. La règle s'appliquait aux 7 marchés.
- **Inverser les règles parce qu'elles perdent.** Ce serait une nouvelle série d'essais, à déclarer d'avance, et l'écart
  avant frais est trop petit pour que l'inverse gagne une fois les frais payés deux fois.

## Ce que ça dit de l'objectif de 5 R par mois
- 5 R par mois demandent environ 60 trades par mois à +0,085 R, soit deux fois le robot avec la même qualité, ou un
  avantage deux fois plus fort que le sien. Après 691 essais (v12 à v16), rien de tel n'a été trouvé.
- Le chiffre qui compte pour une prop firm est le **% par mois rapporté à la pire baisse**, pas le nombre de R. Le robot
  fait 2,75 R par mois sur 2019-2026 (période de choix de ses règles) et environ 0,6 R par mois sur 2010-2018.
- La seule voie honnête vers plus : laisser tourner le test sans argent du robot jusqu'à la date de bilan, puis ajuster
  le risque par trade selon la pire baisse observée et les règles de la prop firm.

## Fichiers
`PREENREGISTREMENT.md` (règles fixées avant calcul), `engine.py` (moteur), `variantes_is.csv` (résultats).
