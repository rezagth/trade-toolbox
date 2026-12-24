# Trade Toolbox · Terminal

Terminal de trading façon Bloomberg pour le day trading et le swing (Forex, indices, matières premières, crypto, actions US), avec journal de trading, suivi prop firm et psychologie, plus les outils historiques de la toolbox (War Room, playbooks, cockpit…).

Ouvrir `/terminal` une fois connecté.

## Le terminal

Ligne de commande en haut (raccourci `/` ou `Ctrl+K`), comme sur Bloomberg : un symbole seul (`NAS100`) ouvre sa **fiche instrument** et le menu de ses fonctions ; un symbole suivi d'une fonction l'ouvre directement (`EURUSD GP 15M`, `XAUUSD DOSS`, `AAPL FA`) ; une fonction seule ouvre un écran global (`WB`, `WIRP`, `SCEN`). Sous le bandeau, les **touches de secteur** ouvrent le menu d'une classe d'actifs. Jusqu'à 4 panneaux, liés par couleur. `Alt+1…4` choisit le panneau, `Alt+M` l'agrandit, `Alt+←` / `Alt+→` (ou ◀ ▶ dans l'en-tête) reviennent à l'écran précédent ou suivant du panneau. Le code orange de l'en-tête ouvre un sélecteur de fonction avec recherche ; le champ symbole propose les symboles connus. Les séparateurs entre panneaux se glissent à la souris (double-clic : moitié-moitié). Un écran déjà vu s'affiche tout de suite depuis le cache du navigateur puis se met à jour ; les écrans lents sont préchargés pendant les temps morts. Chaque panneau est isolé : une erreur n'affecte pas les autres. La pastille de la barre d'état résume l'état des sources (clic : `STAT`). Espaces de travail prêts : Matin, Macro, Analyse, Quant, Revue.

**Deux styles** : Bloomberg (d'origine) et moderne. On passe de l'un à l'autre avec le bouton « Style moderne » en haut, « Style Bloomberg » en bas de la barre latérale, ou la commande `THEME` ; le choix est gardé dans le navigateur. Le style moderne ajoute une barre latérale, un bandeau de prix, une palette de commandes (`⌘K` ou `/`) et des graphiques interactifs (survol, périodes). Les écrans et les calculs sont les mêmes. Il vit dans `app/terminal/moderne.css`, `components/terminal/moderne.tsx`, `theme.tsx` et `courbe.tsx` ; `terminal.css` n'est pas concerné. Une couleur écrite dans un écran passe par `var(--xRRVVBB,#RRVVBB)` : ajouter son équivalent dans `moderne.css` (un test le vérifie). Graphiques : TradingView Lightweight Charts™.

**Principe** : le terminal mesure et décrit (données, niveaux, statistiques, biais directionnel) ; il ne donne ni entrée, ni stop, ni objectif. Le poste de signaux (POST), la checklist « Préparer » et les alertes de setup ont été retirés : le backtest 2019-2026 du setup CRT/SMC ne montre pas d'avantage (voir l'app Quant, Statistiques › Backtests).

| Touche | Classe d'actifs | Fonctions |
| --- | --- | --- |
| `GO` | Vue d'ensemble | `OV` fiche instrument (cours, performances 1 semaine à 1 an, range 52 semaines, volatilité et son rang, ATR, moyennes 50 et 200 jours, biais, annonces fortes à 72 h, actualités, menu des fonctions) · `MKT` tableau du matin · `IMAP` carte des performances · `WEI` marchés mondiaux · `W` listes de suivi |
| `FOND` | Fondamental | `DOSS` dossier d'analyse d'un actif (piliers confrontés, scénarios haussier et baissier, ce qui ferait changer d'avis) · `JV` juste valeur par les moteurs, avec test de ce qui a suivi les grands écarts · `SCEN` chocs sur les taux, le dollar, le VIX, le pétrole, les actions et le crédit, et vraies semaines semblables · `DRV` moteurs des marchés · `EVTS` étude d'événements |
| `FX` | Forex | `FXF` fondamentaux d'une paire · `CCY` fiche devise · `CSM` force des devises · `SPRD` écart de taux à 2 ans et prix |
| `IDX` | Indices | `SECT` rotation sectorielle · `SENT` risk-on/risk-off, peur et avidité, volatilité, largeur du marché · indices US, européens, asiatiques (US500, NAS100, US30, RUT, GER40, FRA40, UK100, STOXX50, CH20, JP225, HK50, AUS200, VIX) |
| `EQ` | Actions US | `DES` `FA` `RV` `VAL` `QUAL` `ERN` `DVD` `INS` `HDS` `SI` `CN` (SEC, FINRA) · `FSCR` screener fondamental · `EQS` screener technique |
| `CMD` | Matières premières | `CMDT` or contre taux réels, pétrole, gaz, cuivre/or, or/argent, stocks EIA · or, argent, platine, palladium, WTI, Brent, gaz, cuivre, blé, maïs, soja, café, sucre, cacao |
| `GOVT` | Taux et obligations | `WB` obligations souveraines (2 et 10 ans de 13 pays, quotidiens pour US, zone euro, Royaume-Uni, Japon, Canada ; pente 2-10 ans ; écarts face aux US et au Bund ; variations 1 semaine, 1 mois, 1 an) · `GC` courbe US · `WIRP` anticipations de taux des 8 banques centrales · `CRED` crédit · contrats US2Y, ZT, ZF, ZN, ZB |
| `ECO` | Macro | `ECOW` 9 grandes économies · `CB` banques centrales · `USEC` économie US (onglets `INFL`, `EMPL`, `GROW`, `HOUS`) · `USFIN` conditions financières (`LIQ`, `GLIQ`, `REC`) · `REGM` régimes · `ESI` surprises · `CAL` calendrier |
| `N` | Actualités | `NEWS` · `GEO` géopolitique · `GPR` indice de risque géopolitique · `ELEC` agenda politique |
| `TECH` | Analyse technique | `GP` graphique (ICT, FVG, structure, sessions, profil de volume, tracés) · `NIV` carte des niveaux (zones de repères superposés, chances d'être touchées, test de leur tenue) · `TA` niveaux techniques (sans note ni signal) · `DAY` intraday · `SCAN` scanner · `HOUR` statistiques horaires · `SEAS` saisonnalité |
| `BIAS` | Biais et positionnement | `BIAS` biais directionnel de tous les actifs · `THES` fiche de biais et thèse datée · `THJ` journal des thèses · `WEEK` plan top-down de la semaine · `COT` positions CFTC |
| `PORT` | Journal et compte | `JRNL` journal · `PROP` prop firm · `PSY` psychologie · `REV` revue · `SIZE` taille de position · `ALRT` alertes de prix · `ICT` antisèche |
| | Outils | `AI` copilote · `STAT` état des sources · `HELP` aide |

Les anciennes pages (tableau de bord, rapports, war room, playbooks, risk manager…) ont été remplacées par ses fonctions.

**Reprendre ses données** : `JRNL` › Importer › Depuis Atlas (bouton « Envoyer au terminal » d'Atlas Journal, à refaire quand on veut, sans doublon) ; `SETP` › « Reprendre mes anciens playbooks et notes » pour les playbooks et le journal quotidien de l'ancienne version.

## Accueil (`/`) et habillage

L'accueil du bureau montre l'heure, les sessions de marché, les prochaines annonces, les accès rapides, une liste « À faire » (décochée chaque matin), des notes, le frein du jour, les derniers trades et un minuteur avec un son de vent. Liste et notes restent dans le navigateur. `⌘K` cherche une app, un écran ou un marché. Le rail de gauche reste visible ; la maison range les fenêtres.

Journal, Quant et le style moderne du terminal partagent le même habillage : verre sombre sur des dégradés chauds, cartes de couleur. Quant utilise `moderne.css` (`data-theme="moderne"`). **Bloomberg n'a pas bougé.** Le fond `public/os/montagnes.webp` est une image de synthèse calculée pour ce projet, sans droits à payer ; il se change dans Réglages.

## Quant (`/quant`)

Robot, labo et statistiques, sortis du terminal. Les anciennes commandes (`BOT`, `LABO`, `QNT`, `HRA`, `PAIR`…) tapées au terminal ouvrent directement le bon écran ici (`/quant?go=QNT&s=XAUUSD`).

- **Poste** : le test du robot face à ce qui était prévu, les contrôles, les signaux du soir, le climat des 14 marchés.
- **Robot** : pilotage du compte démo, signaux, règles, actions US, suivi, fiche investisseur, et **Santé** (test séquentiel, détecteur de rupture, nombre de trades encore nécessaires).
- **Atelier** : backtest instantané dans le navigateur, avec le code du robot (`lib/terminal/bot-calc.ts`) sur dix ans de prix journaliers. Sept épreuves (Sharpe dégonflé, surapprentissage, marche avant, frais doublés…) et une réserve de 35 % à n'ouvrir qu'une fois. Il sert à explorer ; le labo sert à décider.
- **Labo** : moteur Python sur GitHub Actions (voir `lab/README.md`), inchangé.
- **Portefeuille** : répartition du risque entre marchés (cinq méthodes jouées sans connaître la suite), et robot marché par marché.
- **Risque** : simulateur de compte prop firm à partir du robot, du journal, d'un backtest importé ou de ses propres chiffres ; plan de risque robot et actions.
- **Statistiques** : profil d'un marché, régimes et volatilité (GARCH, deux régimes cachés), régression, corrélations, facteurs, paires, backtests.
- **Code** : calculs purs dans `lib/quant` (tests `quant-calc` et `quant-atelier`), écrans dans `components/quant`, historique par `/api/quant` (lecture seule). Les routes `/api/terminal/exec`, `/api/terminal/lab` et les tâches planifiées n'ont pas bougé.

## Order Flow (`/orderflow`)

Lecture de l'order flow en direct sur les indices, l'or et le forex : footprint, carnet, heatmap de liquidité, delta et CVD, profil de volume, gamma des options, points de liquidité, absorption, icebergs, acteurs. **Aucun ordre n'est envoyé.**

- **Flux en direct** : ouverts par le navigateur, gratuits et sans clé : Hyperliquid (perpétuels indices, or, devises), Binance (XAUUSDT, EURUSDT), Bybit (XAUUSDT), Kraken (devises au comptant). Le volume est réel, mais c'est celui de ces places, pas celui du CME.
- **Volume du CME** : bougies d'une minute des contrats à terme (Yahoo, différées), route `/api/orderflow`.
- **Gamma** : chaînes d'options du terminal (`/api/terminal/data/options`), ramenées au prix du marché suivi.
- **Mémoire** : footprint (5 jours) et signaux (120 jours) restent dans le navigateur (IndexedDB). Le détail n'existe que pour les moments où l'app était ouverte.
- **Code** : calculs purs et moteur dans `lib/orderflow` (testés dans `tests/orderflow.test.ts`), écran dans `components/orderflow`.

## Décisions (bouton « Trade »)

Présent dans le terminal, l'order flow, le journal et le bureau (Alt+T, ou `TRADE` dans le terminal). Tu notes une occasion, prise **ou refusée** : le contexte (biais, unités de temps, order flow, zones, juste valeur, annonces, session) est enregistré avec elle.

- **Mesure** : pris et refusés sont suivis de la même façon, jusqu'au stop ou à la cible, sur des bougies réelles (jamais sur les données de démonstration). Stop et cible dans la même bougie : compté perdu. Au bout de 5 jours sans réponse : résultat du moment.
- **Frein** : prévient après 2 pertes d'affilée ou 5 trades dans la journée (réglable). Il n'empêche rien, il demande une confirmation et note que tu es passé outre.
- **Taille de position** : dès que le stop est saisi, lots à prendre sur chaque compte au risque du plan (« Mes objectifs »), et ce qu'une perte laisserait avant la limite du compte et du jour (trades ouverts non comptés). Valeur d'un lot : saisie à la main, sinon lue dans les trades du compte, sinon standard (forex en dollars, or, argent) ; pour un indice sans trade, elle est demandée. Code : `lib/decision/taille.ts`.
- **Lien avec le journal** : un trade importé (même marché, même sens, à 20 minutes près) est relié à la décision. Seules ses cases vides (stop, cible, biais, order flow, setup) sont complétées.
- **Analyse** : Journal → Décisions. Pas de verdict sur le tri avant 30 trades pris et 30 refusés terminés.

Code : `lib/decision/` (calculs, serveur), `components/decision/`, `app/api/decision/`. Stocké dans `cacheEntry`, sans migration.

## Et si ? (Journal)

Rejoue tes trades fermés, ou tes backtests, avec d'autres règles : stop après N pertes, maximum par jour, stop du jour en R, pause, heures, un seul trade à la fois, risque réduit, perte plafonnée, et tout ce que tu veux enlever (jour, session, marché, setup, biais, order flow…).

- Une règle ne connaît que ce qui était fermé avant l'entrée, et un trade évité ne compte plus pour la suite.
- **Part du hasard** : les résultats sont mélangés entre les trades 400 fois et la règle rejouée. Sous 5 %, et avec un gain dans les deux moitiés de l'historique, l'écart est dit « net ».
- **Cherche pour moi** : chaque règle essayée seule, avec correction du nombre d'essais.
- Sans stop connu, 1 R vaut la perte moyenne du compte. On ne peut pas rejouer un autre stop ou une autre cible : le journal ne contient pas le chemin du prix.

Code : `lib/journal/etsi.ts` (tests `etsi`), `components/journal/view-etsi.tsx`. Rien n'est écrit en base.

## Mon parcours (Journal)

La route vers « vivre du trading » : comptes prop firm en cours, premier payout, remboursement des comptes achetés, capital propre, trois mois de suite au revenu visé. Les étapes avancent seules avec les trades importés.

- **Plan suivi** : part des 20 derniers trades qui respectent le risque, l'arrêt après pertes et le maximum par jour (réglages du frein), sans erreur de discipline notée. Un trade copié sur deux comptes compte une fois. Sans stop, le risque n'est pas vérifiable et c'est écrit.
- **Argent réel** : payouts moins achats, comptes perdus compris (saisis à la main).
- **Racheter un compte ?** : plan suivi à 90 %, 50 trades avec 80 % de chances d'une moyenne positive, une leçon par compte perdu, deux semaines d'attente.
- **Vivre du trading** : capital nécessaire selon le gain mensuel, puis au rythme réel des 100 derniers trades.

Code : `lib/journal/parcours.ts` (tests `parcours`), `app/api/parcours`, `components/journal/view-parcours.tsx`. Stocké dans `cacheEntry`, sans migration.

## Sources de données

- **Cours** : Yahoo Finance, puis Twelve Data (`TWELVEDATA_API_KEY`, 8 appels par minute en offre gratuite), puis le dernier cache en base.
- **Macro** : FRED (CSV public, ou API si `FRED_API_KEY`), BRI (taux directeurs), OCDE (inflation, chômage, PIB, indicateurs avancés), BCE, Banque mondiale (dette, PPA), ForexFactory (calendrier), flux RSS de la Fed, de la BCE et de la Banque d'Angleterre, GDELT (presse mondiale, géopolitique), FINRA (volume vendu à découvert), EIA (stocks, facultatif). Tout est gratuit et gardé en base : si une source tombe, la dernière valeur reste servie (`STAT`). **COT** : CFTC. **Fondamentaux** : SEC EDGAR (`SEC_USER_AGENT` obligatoire).
- **Mode démonstration** : `MARKET_DATA_DEMO=1` remplace une source indisponible par des données simulées, toujours signalées par un bandeau rouge « DONNÉES SIMULÉES ». À ne jamais activer pour trader.

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | PostgreSQL |
| `AUTH_SECRET` | Signature des sessions, 32 caractères aléatoires minimum (`openssl rand -hex 32`). Obligatoire en production. |
| `ALLOW_REGISTRATION` | `1` pour autoriser de nouveaux comptes. Sinon, seul le premier compte peut être créé. |
| `SEC_USER_AGENT` | Exigé par la SEC : un nom d'application et un e-mail de contact, par exemple `TradeToolbox contact@exemple.fr` |
| `TWELVEDATA_API_KEY` | Cours de secours et intraday (facultatif) |
| `TWELVEDATA_PER_MIN` | Limite d'appels Twelve Data par minute (8 par défaut) |
| `FRED_API_KEY` | API FRED (facultatif, le CSV public suffit) |
| `ANTHROPIC_API_KEY` | Copilote IA (Claude Opus 5.5) |
| `EIA_API_KEY` | Stocks hebdomadaires de pétrole et de gaz (clé gratuite EIA, facultatif) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Alertes et brief du matin sur téléphone (bot créé avec @BotFather, facultatif) |
| `CRON_SECRET` | Protège `/api/cron` (16 caractères minimum). `?task=setup` (ancienne alerte de setup) ne fait plus rien : la tâche peut être retirée de cron-job.org. Le même secret, avec `APP_URL`, va dans les secrets GitHub Actions : le workflow `terminal-cron` vérifie les alertes toutes les 15 minutes, relève le biais du jour et envoie le brief à 7 h 15 (rédigé par Claude si `ANTHROPIC_API_KEY` est renseignée, sinon par règles) |
| `LAB_GITHUB_TOKEN` | Labo de backtest (`LAB`) : jeton GitHub *fine-grained* limité à ce dépôt, permission Actions en lecture et écriture, pour lancer le workflow `lab-backtest` (voir `lab/README.md`). Facultatifs : `LAB_GITHUB_REPO`, `LAB_GITHUB_REF` |
| `MARKET_DATA_DEMO` | `1` pour le mode démonstration (développement uniquement) |

## Développement

```bash
pnpm install
pnpm prisma migrate deploy
pnpm dev
pnpm test        # tests unitaires (indicateurs, SEC, macro, journal, sessions)
pnpm typecheck
```

Les migrations PostgreSQL sont dans `prisma/migrations` (`0_init` décrit la base existante, `1_terminal` ajoute les tables du terminal). Sur une base de production déjà créée avec `db push`, marquer d'abord la base comme initialisée : `pnpm prisma migrate resolve --applied 0_init`, puis `pnpm prisma migrate deploy`.
