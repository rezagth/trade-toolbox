# Recherche v19 — diversification du robot hors actions américaines (écrit le 20/12/2026, avant tout calcul)

Question : un complément peu lié aux actions américaines améliore-t-il le robot sans forex (22 règles, 1 % par trade) ?
Essais déjà faits : 713. Cette recherche ajoute **3 essais** (716).

Données : ETF et changes Yahoo ajustés (lab/data/v12) ; robot sans forex = R réalisés à la sortie (v18, trades 17 h New York).
Périodes montrées séparément : U = 2010-2018 (jamais vues par les règles du robot), S = 2019-02 → 2026-11.

Panier hors actions US (10 lignes) : GLD (or), SLV (argent), DBC (matières premières), USO (pétrole), IEF (Trésor 7-10 ans),
TLT (Trésor 20 ans et +), UUP (dollar), EURUSD, USDJPY, AUDUSD.

- H1 Tendance 12 mois (Moskowitz, Ooi, Pedersen 2012) : à chaque fin de mois, achat si le rendement des 12 derniers mois
  est positif, vente sinon ; chaque ligne pèse (10 % / volatilité annualisée des 60 derniers jours) / 10, plafonnée à
  2 fois ; positions gardées le mois suivant ; frais 0,05 % du montant échangé.
- H2 Même chose avec un signal moyen des tendances 1, 3 et 12 mois (moyenne des signes, de −1 à +1).
- H3 Or seul (GLD) acheté au-dessus de sa moyenne 10 mois, liquidités sinon (Faber), frais 0,1 % par mouvement.

Mise à l'échelle fixée sans regarder S : la volatilité du complément est mise à la moitié de celle du robot, mesurée sur U.
Mesures sur U et sur S : Sharpe du complément seul, corrélation mensuelle avec le robot, et robot + complément contre robot
seul (R par mois au risque du robot, Sharpe, pire baisse, mois positifs).
Critère pour passer en test sans argent dans BOT : Sharpe de l'ensemble supérieur ou égal à celui du robot seul sur U ET
sur S, et corrélation mensuelle inférieure à 0,3 sur les deux périodes. Aucun réglage ne sera changé après les résultats.
