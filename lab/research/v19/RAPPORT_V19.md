# Recherche v19 — diversification hors actions US et coût d'exécution (20 décembre 2026)

Protocole : PREENREGISTREMENT.md (commit d488823, avant tout calcul). 3 essais ajoutés : **716 au total**.

## Diversification : aucun complément retenu
Critère fixé avant calcul : robot + complément doit avoir un Sharpe au moins égal à celui du robot seul sur 2010-2018
ET sur 2019-2026, avec une corrélation mensuelle inférieure à 0,3 sur les deux périodes.

| Complément (moitié de la volatilité du robot) | Corr. 2010-18 | Corr. 2019-26 | Sharpe ensemble 2010-18 (robot 0,79) | Sharpe ensemble 2019-26 (robot 1,50) | Pire baisse 2019-26 (robot 26 %) | Verdict |
|---|---|---|---|---|---|---|
| H1 tendance 12 mois, 10 lignes hors actions US | 0,01 | −0,13 | 0,71 | 1,56 | 22 % | non retenu |
| H2 tendance 1-3-12 mois | 0,02 | −0,10 | 0,65 | 1,46 | 24 % | non retenu |
| H3 or au-dessus de sa moyenne 10 mois | 0,21 | 0,41 | 0,71 | 1,52 | 30 % | non retenu |

La tendance multi-actifs est bien décorrélée du robot et l'améliore sur 2019-2026, mais elle ne rapportait rien sur
2010-2018 (Sharpe seul ≈ 0) : l'ensemble faisait alors moins bien que le robot seul.

## Exécution : coût d'un trade selon l'instrument (descriptif)
Conditions 2025-2026 (prix et ATR médians), stops et durées du robot ; frais de mémoire, à vérifier chez le courtier.

| Instrument | Coût moyen par trade | Remarque |
|---|---|---|
| CFD Capital.com (actuel) | ≈ 0,024 R | Écart ≈ 0,003 R + financement de nuit ≈ 0,021 R ; fonctionne dès 1 000 € |
| Micro-contrats à terme (MNQ, MES, MGC, SIL, MCL) | ≈ 0,015 R | Il faut ≈ 90 000 $ (MES) à 200 000 $ (MNQ) pour rester à 1 % par contrat ; pas de contrepartie du courtier |
| ETF (QQQ, SPY, GLD, SLV) | ≈ 0,003 R | 13 à 38 % du compte par position, achats seulement, séance américaine uniquement |

Espérance du robot ≈ 0,07 R par trade (déjà nette des frais CFD) : passer aux micro-contrats ajouterait ≈ 0,009 R par
trade (≈ +12 %), mais seulement avec un compte d'environ 200 000 $.

## Fichiers
diversif.py · diversification.csv · execution.py · execution.csv · variantes_v19.json
