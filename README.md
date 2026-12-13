# Trade Toolbox · Terminal

Terminal de trading façon Bloomberg pour le day trading et le swing (Forex, indices, matières premières, crypto, actions US), avec journal de trading, suivi prop firm et psychologie, plus les outils historiques de la toolbox (War Room, playbooks, cockpit…).

Ouvrir `/terminal` une fois connecté.

## Le terminal

Ligne de commande en haut (raccourci `/` ou `Ctrl+K`) : `AAPL DES`, `EURUSD GP 15M`, `NVDA FA`, `ECO`, `JRNL`, `HELP`. Jusqu'à 4 panneaux, liés par couleur (les panneaux de la même couleur suivent le même symbole). `Alt+1…4` choisit le panneau, `Alt+M` l'agrandit.

| Groupe | Fonctions |
| --- | --- |
| Biais et thèses | `BIAS` biais de tous les actifs (forex, indices, matières premières, crypto, actions : macro 45 %, technique 40 %, positionnement 15 %, désaccord macro/technique signalé) · `THES` fiche de biais d'un actif et thèse datée (entrée, invalidation, objectif, horizon) · `THJ` journal des thèses suivies dans le temps, juste ou fausse, avec ou contre le terminal, et taux de réussite du biais du terminal (relevé chaque jour, vérifié 5 séances plus tard, par force et par classe d'actifs) |
| Synthèse | `MKT` tableau du matin (points clés, jauges, annonces, décisions de taux) · `IMAP` carte des performances de toutes les classes d'actifs · `EVTS` réaction d'un actif aux décisions de la Fed et à l'emploi US · `SEAS` saisonnalité par mois, jour et heure |
| Marchés | `GP` graphique (bougies de 1 minute au mois, MM20/50/200, EMA21, Bollinger, VWAP, pivots, volume, RSI, MACD, niveaux ICT du jour, FVG, BOS/CHoCH, sessions, profil de volume de la partie visible avec POC, lignes horizontales, obliques et zones tracées à la main) · `SCAN` scanner technique multi-actifs (tendance, régime, structure, cassures, divergences, croisements, compressions) · `HOUR` amplitude par heure et par jour sur 2 ans · `TA` synthèse technique et setups swing · `DAY` plan intraday (gap, VWAP, range d'ouverture, niveaux de la veille, pivots, ADR) · `SIZE` taille de position · `WEI` marchés mondiaux · `W` listes de suivi · `CORR` corrélations · `RISK` baromètre risk-on / risk-off |
| Actions US | `DES` fiche société · `FA` états financiers (SEC) · `RV` comparables · `VAL` valorisation (DCF trois scénarios, DCF inversé, Graham, PEG, multiples face à leur historique) · `QUAL` Piotroski, Altman, Beneish, ROIC, qualité des bénéfices · `ERN` trimestres et réaction du cours aux résultats · `DVD` dividendes et rachats · `HDS` franchissements de 5 %, formulaires 144, émissions · `INS` achats et ventes des dirigeants (Form 4) · `SI` volume vendu à découvert (FINRA) · `CN` dépôts SEC · `FSCR` screener fondamental · `EQS` screener swing · `SECT` rotation sectorielle |
| Macro mondiale | `ECOW` 9 grandes économies (taux directeurs, inflation, chômage, PIB, indicateur avancé, taux réels, dette) · `CB` banques centrales (dernier mouvement, prochaine décision, ton, trajectoire anticipée de la Fed, communiqué du FOMC comparé au précédent) · `GLIQ` liquidité mondiale (Fed, BCE, BoJ en dollars) · `REGM` régimes croissance/inflation par pays · `ESI` surprises réel contre prévision des 8 devises (archive construite par le terminal) · `SURP` surprises face à la tendance · `VOL` volatilité · `SENT` peur et avidité |
| Macro US | `ECO` indicateurs FRED et régime macro · `USEC` économie (onglets inflation, emploi, croissance, immobilier ; `INFL`, `LAB`, `GROW`, `HOUS` y mènent) · `USFIN` conditions financières (onglets crédit, liquidité de la Fed, récession, largeur du marché ; `CRED`, `LIQ`, `REC`, `BRDT` y mènent) · `GC` courbe des taux · `COT` positions des spéculateurs (CFTC) · `CAL` calendrier économique (2 semaines) |
| Analyse fondamentale forex | `BIAS` biais fondamental de 16 paires et tes trades face à l'écart de taux · `CCY` fiche devise (taux, anticipations, inflation, emploi, croissance, balance courante, banque centrale, annonces, points clés) · `WIRP` anticipations de taux des 8 banques centrales, et probabilités réunion par réunion de la Fed tirées des contrats à terme fed funds · `SPRD` écart de taux à 2 ans superposé au prix d'une paire · `CAL` réaction moyenne de l'EURUSD, de l'USDJPY et de l'or aux annonces américaines |
| Forex et matières premières | `FXF` fondamentaux d'une paire (écarts de taux, anticipations, écart de taux de marché, taux réels, indicateur avancé, PPA, COT, saisonnalité, score) · `CSM` force des devises · `CMDT` or contre taux réels, pétrole, gaz, cuivre/or, or/argent, stocks EIA |
| Géopolitique | `GPR` indice quotidien de risque géopolitique (Caldara et Iacoviello, Fed) et réaction de l'or, du pétrole, du yen, du franc, du S&P 500 et du bitcoin après chaque pic · `GEO` 11 thèmes (dont sanctions, droits de douane, détroits et transport maritime) suivis dans la presse mondiale, intensité, ton, actifs exposés, incertitude politique · `NEWS` fil des banques centrales et de la grande presse, filtrable par actif · `ELEC` votes, scrutins et décisions de taux de la semaine (calendrier ForexFactory) et presse électorale (GDELT) |
| Journal | `JRNL` journal (import The5ers, rapport MT5 HTML, CSV et Atlas Journal, stop, setup, émotions, erreurs, filtres par actif et par setup) · `SETP` bibliothèque de setups (code de classement dans le commentaire MT5, checklist, résultats) · `PROP` progression prop firm et statistiques · `PSY` état du jour (check-in enregistré), alertes comportementales, résultats par émotion, règles de trading · `REV` revue du jour et de la semaine |
| Méthode ICT/SMC | `SMT` tracker SMT et post-mortem · `LIQM` carte de liquidité · `RSIM` simulateur de risque · `ICT` antisèche (order blocks, FVG, structure, PD arrays, sessions, Power of 3) |
| Outils | `AI` copilote (briefing, contrôle de trade avant entrée avec banques centrales, fondamentaux, sentiment et géopolitique, bilan, questions) · `ALRT` alertes de prix et de RSI, envoyées aussi sur Telegram si configuré · `STAT` état des sources de données |

L'adresse `/` ouvre directement le terminal : les anciennes pages (tableau de bord, rapports, war room, playbooks, risk manager…) ont été remplacées par ses fonctions.

**Reprendre ses données** : `JRNL` › Importer › Depuis Atlas (bouton « Envoyer au terminal » d'Atlas Journal, à refaire quand on veut, sans doublon) ; `SETP` › « Reprendre mes anciens playbooks et notes » pour les playbooks et le journal quotidien de l'ancienne version.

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
| `CRON_SECRET` | Protège `/api/cron` (16 caractères minimum). Le même secret, avec `APP_URL`, va dans les secrets GitHub Actions : le workflow `terminal-cron` vérifie les alertes toutes les 15 minutes, relève le biais du jour et envoie le brief à 7 h 15 (rédigé par Claude si `ANTHROPIC_API_KEY` est renseignée, sinon par règles) |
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
