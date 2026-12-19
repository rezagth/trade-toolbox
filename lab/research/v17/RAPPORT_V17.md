# Recherche v17 — ce qui est réellement rentable : scalping, swing, crypto, investissement, levier (19 décembre 2026)

Rapport complet (graphiques et recommandations) : document « Rapport de recherche : quelles stratégies sont réellement
rentables », https://claude.ai/artifact/LxgZfjG1j1bXN763nMUnS1. Protocole : PREENREGISTREMENT.md (commits 8b44ec9 et 396555d,
écrits avant tout calcul). 18 essais ajoutés : **709 au total**.

## La réponse
Aucune stratégie testée ne tient 5 à 7 % par mois sans risque de tout perdre. Réaliste : ≈ 2 R par mois pour robot + IBS
actions (≈ 0,5 % du compte par mois), 7 à 15 % par an en ETF, et 2 à 3 % par mois en moyenne avec le Nasdaq ×3 filtré
depuis 2010, qui a pourtant perdu 94 % entre 2000 et 2003.

## Résultats
| Volet | Résultat |
|---|---|
| A. Mur des frais (2010-2017) | L'écart de Capital.com coûte en médiane 120 % du mouvement à 1 min, 60 % à 5 min, 30 % à 15 min, 15 % à 1 h, 7 % à 4 h |
| B. Scalping 5 min (6 essais) | −0,11 à −0,16 R par trade après frais (+0,01 à +0,06 sans frais), sur les 7 marchés et les deux moitiés : 2018-2026 non ouvert |
| C. Crypto (descriptif) | Croisement 10/50 BTC+ETH : +32 %/an sur 2021-2026, pire baisse −39 % ; BTC conservé +13 %/an, −73 % |
| D. Investissement (6 essais) | 2005-2026 : QQQ +14,5 %/an (−50 %), SPY +10,5 % (−51 %), filtre 10 mois +8,3 % (−25 %), 60/40 +7,8 % (−30 %), GEM +7,6 % (−27 %), permanent +6,8 % (−17 %) |
| E. Portefeuilles (3 essais, exploratoire) | 2021-2026 : robot seul 3,17 R/mois (Sharpe 1,49) ; robot + 6 séries 3,42 (1,54) ; robot + crypto 3,16 (1,49). Robot + IBS actions : 2,18 contre 2,75 en 2019-2026, mais 1,31 contre 0,88 en 2010-2017 |
| F. Levier + filtre 200 j (3 essais) | QQQ ×3 : +26,6 %/an 2010-2026 (−58 %), +9,8 %/an 2000-2026 (−95 %) ; QQQ ×2 : +20,1 % / +9,8 % ; SPY ×3 : +20,3 % / +11,1 %. Simulation = TQQQ réel depuis 2010 (+27,5 %/an) |

## Point important sur le robot
Ses 35 règles ont été choisies sur 2023-2024 et vérifiées sur 2019-2026 : les 2,75 R/mois sont mesurés sur ses années de
choix. Sur 2009-2017, jamais vues : +0,73 R/mois (règles forex négatives, autres règles +0,05 R/trade). Estimation
réaliste robot + IBS actions : ≈ 2 R/mois (fourchette 1 à 4).

## Fichiers
intraday.py, mur_des_frais.csv, metrics.py (A, B) · invest.py, investissement_crypto.csv (C, D) · portfolio.py,
portefeuilles.csv (E) · levier.py, levier.csv (F) · variants.py, variantes_v17.json (ajoutés à l'historique du labo).
Les fichiers de trades du scalping (≈ 600 000 trades) ne sont pas versionnés : `python intraday.py run` les recrée.
