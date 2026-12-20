/** Registre des fonctions du terminal (mnémoniques façon Bloomberg) et lecture de la ligne de commande. */

import { resolveSymbol } from "./symbols"

export type FnCode =
  | "OV" | "MENU" | "MKT" | "IMAP" | "WEI" | "W"
  | "FXF" | "CCY" | "CSM" | "SPRD"
  | "SECT" | "SENT" | "RISK" | "VOL" | "BRDT"
  | "DES" | "FA" | "RV" | "VAL" | "QUAL" | "ERN" | "DVD" | "INS" | "HDS" | "SI" | "CN" | "FSCR" | "EQS"
  | "CMDT"
  | "WB" | "GC" | "WIRP" | "CRED"
  | "ECOW" | "CB" | "USEC" | "USFIN" | "INFL" | "LAB" | "GROW" | "HOUS" | "LIQ" | "REC" | "GLIQ" | "REGM" | "ESI" | "CAL"
  | "NEWS" | "GEO" | "GPR" | "ELEC"
  | "GP" | "TA" | "DAY" | "SCAN" | "HOUR" | "SEAS"
  | "BIAS" | "THES" | "THJ" | "WEEK" | "COT"
  | "QNT" | "HRA" | "CORR" | "DRV" | "EVTS" | "LAB" | "BTST" | "BOT" | "RSIM"
  | "JRNL" | "PROP" | "PSY" | "REV" | "SETP" | "SIZE" | "ALRT" | "SMT" | "LIQM" | "ICT"
  | "AI" | "STAT" | "HELP"
  | "OPT" | "VOLX" | "FACT" | "PAIR" | "MTF" | "RS" | "NOWC" | "EST" | "GEOR" | "CHOK" | "QA"

export type FnDef = { code: FnCode; title: string; group: string; symbol: boolean; equityOnly?: boolean; hidden?: boolean; help: string }

export const FUNCTIONS: FnDef[] = [
  // ─── Vue d'ensemble ───
  { code: "OV", title: "Fiche instrument", group: "Vue d'ensemble", symbol: true, help: "Tout un instrument sur un écran : cours, performances de 1 jour à 1 an, volatilité, biais, prochaines annonces, actualités et toutes les fonctions disponibles pour lui. S'ouvre quand on tape un symbole seul" },
  { code: "MKT", title: "Tableau du matin", group: "Vue d'ensemble", symbol: false, help: "Points clés du jour : sentiment, liquidité, récession, géopolitique, devises, annonces et banques centrales" },
  { code: "QA", title: "Questions", group: "Vue d'ensemble", symbol: false, help: "Pose ta question (« pourquoi le dollar monte ? », « quel régime macro ? »…) : le terminal ouvre les bons écrans" },
  { code: "IMAP", title: "Carte des marchés", group: "Vue d'ensemble", symbol: false, help: "Performances de toutes les classes d'actifs sur 1 jour à 3 mois et depuis janvier" },
  { code: "WEI", title: "Marchés mondiaux", group: "Vue d'ensemble", symbol: false, help: "Indices, devises, taux, matières premières, crypto" },
  { code: "W", title: "Listes de suivi", group: "Vue d'ensemble", symbol: false, help: "Tes listes avec cours et variation" },
  { code: "MENU", title: "Menu d'une classe d'actifs", group: "Vue d'ensemble", symbol: false, hidden: true, help: "Toutes les fonctions d'une classe d'actifs (touches de la barre de secteurs)" },
  // ─── Forex ───
  { code: "FXF", title: "Fondamentaux d'une paire", group: "Forex", symbol: true, help: "Écart de taux, anticipations, taux réels, inflation, indicateur avancé, PPA, COT, saisonnalité de la paire" },
  { code: "CCY", title: "Fiche devise", group: "Forex", symbol: true, help: "Taux, anticipations, inflation, emploi, croissance, balance courante, banque centrale, annonces, points clés" },
  { code: "CSM", title: "Force des devises", group: "Forex", symbol: false, help: "Classement des 8 devises majeures sur 1 jour à 3 mois" },
  { code: "SPRD", title: "Écart de taux et prix", group: "Forex", symbol: true, help: "Écart de taux à 2 ans entre les deux pays superposé au prix de la paire" },
  // ─── Indices ───
  { code: "SECT", title: "Rotation sectorielle", group: "Indices", symbol: false, help: "Performance des secteurs et position face au S&P 500" },
  { code: "SENT", title: "Sentiment et volatilité", group: "Indices", symbol: false, help: "Onglets risk-on / risk-off, peur et avidité, volatilité (VIX et structure par terme) et largeur du marché" },
  { code: "RISK", title: "Risk-on / risk-off", group: "Indices", symbol: false, hidden: true, help: "Onglet risk-on / risk-off de SENT" },
  { code: "VOL", title: "Volatilité", group: "Indices", symbol: false, hidden: true, help: "Onglet volatilité de SENT" },
  { code: "BRDT", title: "Largeur du marché", group: "Indices", symbol: false, hidden: true, help: "Onglet largeur du marché de SENT" },
  { code: "VOLX", title: "Volatilité cross-asset", group: "Indices", symbol: false, help: "Structure par terme du VIX, VVIX, SKEW, MOVE, volatilités implicites 30 jours de toutes les classes d'actifs face à leur réalisée" },
  { code: "OPT", title: "Options et volatilité implicite", group: "Indices", symbol: true, help: "Structure par terme, skew 25 delta, sourire, mouvement attendu, put/call, positionnement gamma (murs, bascule), max pain (chaînes CBOE)" },
  // ─── Actions ───
  { code: "DES", title: "Description société", group: "Actions", symbol: true, equityOnly: true, help: "Profil, valorisation, rentabilité, santé financière, score de qualité" },
  { code: "FA", title: "Analyse financière", group: "Actions", symbol: true, equityOnly: true, help: "Comptes annuels et trimestriels, marges, flux de trésorerie (SEC)" },
  { code: "RV", title: "Valeur relative", group: "Actions", symbol: true, equityOnly: true, help: "Comparaison avec les sociétés du même secteur" },
  { code: "VAL", title: "Valorisation", group: "Actions", symbol: true, equityOnly: true, help: "DCF en trois scénarios, DCF inversé, nombre de Graham, PEG, multiples face à leur historique" },
  { code: "QUAL", title: "Qualité et santé", group: "Actions", symbol: true, equityOnly: true, help: "Piotroski, Altman, Beneish, ROIC, qualité des bénéfices, dilution" },
  { code: "ERN", title: "Résultats", group: "Actions", symbol: true, equityOnly: true, help: "Trimestres, croissance sur un an, marges, réaction du cours aux publications" },
  { code: "EST", title: "Consensus des analystes", group: "Actions", symbol: true, equityOnly: true, help: "Bénéfices attendus par trimestre et par an, révisions, surprises passées, objectifs de cours et recommandations" },
  { code: "DVD", title: "Dividendes et rachats", group: "Actions", symbol: true, equityOnly: true, help: "Rendement, croissance, années de hausse, taux de distribution, rachats d'actions" },
  { code: "INS", title: "Initiés", group: "Actions", symbol: true, equityOnly: true, help: "Achats et ventes des dirigeants (formulaires 4 de la SEC)" },
  { code: "HDS", title: "Actionnaires", group: "Actions", symbol: true, equityOnly: true, help: "Franchissements de 5 % (13D, 13G), ventes d'initiés prévues (144), émissions de titres" },
  { code: "SI", title: "Ventes à découvert", group: "Actions", symbol: true, equityOnly: true, help: "Part quotidienne du volume vendu à découvert (FINRA), comparaison au secteur" },
  { code: "CN", title: "Dépôts et événements", group: "Actions", symbol: true, equityOnly: true, help: "Dépôts SEC récents : résultats, 8-K, rapports, prochains résultats estimés" },
  { code: "FSCR", title: "Screener fondamental", group: "Actions", symbol: false, help: "Décote, qualité, croissance raisonnable, rendement, points d'alerte" },
  { code: "EQS", title: "Screener technique", group: "Actions", symbol: false, help: "Momentum, replis, cassures, compressions, survente sur les grandes valeurs US" },
  // ─── Matières premières ───
  { code: "CMDT", title: "Matières premières", group: "Matières premières", symbol: false, help: "Or contre taux réels, pétrole, gaz, cuivre/or, or/argent, stocks (EIA)" },
  // ─── Taux et obligations ───
  { code: "WB", title: "Obligations souveraines", group: "Taux et obligations", symbol: false, help: "Taux à 2 et 10 ans de 9 pays (quotidiens pour les États-Unis, la zone euro, le Royaume-Uni, le Japon et le Canada), pente 2-10 ans, écarts face aux États-Unis et à la zone euro, variations sur 1 semaine, 1 mois et 1 an" },
  { code: "GC", title: "Courbe des taux US", group: "Taux et obligations", symbol: false, help: "Courbe US aujourd'hui, il y a un mois et un an, pentes" },
  { code: "WIRP", title: "Anticipations de taux", group: "Taux et obligations", symbol: false, help: "Ce que le marché attend des 8 banques centrales, et probabilités réunion par réunion de la Fed" },
  { code: "CRED", title: "Crédit et conditions financières", group: "Taux et obligations", symbol: false, help: "Écarts de crédit high yield, investment grade et CCC, stress financier, conditions de prêt, M2" },
  // ─── Macro ───
  { code: "ECOW", title: "Économie mondiale", group: "Macro", symbol: false, help: "Taux directeurs, inflation, chômage, croissance, indicateur avancé, taux réels et dette des 9 grandes économies" },
  { code: "CB", title: "Banques centrales", group: "Macro", symbol: false, help: "Taux, dernier mouvement, prochaine réunion, ton, trajectoire de la Fed, communiqué du FOMC comparé au précédent" },
  { code: "USEC", title: "Économie américaine", group: "Macro", symbol: false, help: "Onglets vue d'ensemble, inflation, emploi, croissance et immobilier" },
  { code: "USFIN", title: "Conditions financières US", group: "Macro", symbol: false, help: "Onglets crédit, liquidité de la Fed, liquidité mondiale et récession" },
  { code: "INFL", title: "Inflation US", group: "Macro", symbol: false, hidden: true, help: "Onglet inflation de USEC" },
  { code: "LAB", title: "Emploi US", group: "Macro", symbol: false, hidden: true, help: "Onglet emploi de USEC" },
  { code: "GROW", title: "Croissance US", group: "Macro", symbol: false, hidden: true, help: "Onglet croissance de USEC" },
  { code: "HOUS", title: "Immobilier US", group: "Macro", symbol: false, hidden: true, help: "Onglet immobilier de USEC" },
  { code: "LIQ", title: "Liquidité de la Fed", group: "Macro", symbol: false, hidden: true, help: "Onglet liquidité de USFIN" },
  { code: "REC", title: "Risque de récession", group: "Macro", symbol: false, hidden: true, help: "Onglet récession de USFIN" },
  { code: "GLIQ", title: "Liquidité mondiale", group: "Macro", symbol: false, hidden: true, help: "Onglet liquidité mondiale de USFIN" },
  { code: "REGM", title: "Régimes macro", group: "Macro", symbol: false, help: "Croissance et inflation par pays : goldilocks, surchauffe, stagflation, ralentissement" },
  { code: "ESI", title: "Surprises économiques", group: "Macro", symbol: false, help: "Statistiques comparées à leur tendance, chiffre par chiffre" },
  { code: "CAL", title: "Calendrier économique", group: "Macro", symbol: false, help: "Annonces de la semaine et de la suivante, prévisions, précédent, impact" },
  { code: "NOWC", title: "Croissance en temps réel", group: "Macro", symbol: false, help: "GDPNow de la Fed d'Atlanta, indice économique hebdomadaire, activité de la Fed de Chicago (CFNAI), stress financier" },
  // ─── Actualités et géopolitique ───
  { code: "NEWS", title: "Actualités", group: "Actualités et géopolitique", symbol: false, help: "Banques centrales et presse financière, filtrées par actif" },
  { code: "GEO", title: "Géopolitique", group: "Actualités et géopolitique", symbol: false, help: "Thèmes suivis dans la presse mondiale (GDELT), intensité, ton, actifs exposés" },
  { code: "GPR", title: "Risque géopolitique (GPR)", group: "Actualités et géopolitique", symbol: false, help: "Indice quotidien de la Fed et réaction des actifs après chaque pic" },
  { code: "GEOR", title: "Risque géopolitique par pays", group: "Actualités et géopolitique", symbol: false, help: "44 pays : niveau, écart à la normale, variation sur 3 mois, rang historique et actifs exposés (indices de la Fed)" },
  { code: "CHOK", title: "Points de passage stratégiques", group: "Actualités et géopolitique", symbol: false, help: "Ormuz, mer Rouge, Suez, Malacca, Taïwan, Bosphore, Panama… : flux, intensité de l'actualité, actifs exposés et leur réaction" },
  { code: "ELEC", title: "Agenda politique", group: "Actualités et géopolitique", symbol: false, help: "Élections et décisions de banques centrales à venir" },
  // ─── Analyse technique ───
  { code: "GP", title: "Graphique", group: "Analyse technique", symbol: true, help: "Bougies multi-unités de temps, moyennes, Bollinger, VWAP, RSI, MACD, structure ICT, FVG, sessions, profil de volume, tracés" },
  { code: "TA", title: "Niveaux techniques", group: "Analyse technique", symbol: true, help: "Tendance, moyennes, RSI, ATR, plus hauts et plus bas, pivots, profil de volume : des faits, sans note ni signal" },
  { code: "MTF", title: "Confluence multi-unités de temps", group: "Analyse technique", symbol: true, help: "Du 15 minutes au mensuel : tendance, moyennes, RSI, structure, position dans le range, alignement" },
  { code: "RS", title: "Force relative", group: "Analyse technique", symbol: true, help: "Rapport de l'actif à une référence (S&P 500, dollar…) : tendance du rapport, rang sur un an, bêta" },
  { code: "DAY", title: "Tableau intraday", group: "Analyse technique", symbol: true, help: "Gap, ADR consommé, VWAP, range d'ouverture, niveaux de la veille" },
  { code: "SCAN", title: "Scanner technique", group: "Analyse technique", symbol: false, help: "Tendance, régime, structure, cassures, divergences et compressions sur toutes les classes d'actifs" },
  { code: "HOUR", title: "Statistiques horaires", group: "Analyse technique", symbol: true, help: "Amplitude moyenne par heure et par jour sur 2 ans" },
  { code: "SEAS", title: "Saisonnalité", group: "Analyse technique", symbol: true, help: "Rendement moyen par mois, par jour de la semaine et par heure, grille année par mois" },
  // ─── Biais et positionnement ───
  { code: "BIAS", title: "Biais directionnel", group: "Biais et positionnement", symbol: false, help: "Biais de tous les actifs : macro 45 %, technique 40 %, positionnement 15 %, désaccords signalés" },
  { code: "THES", title: "Fiche de biais et thèse", group: "Biais et positionnement", symbol: true, help: "Tous les facteurs du biais d'un actif ; écris ta thèse, le terminal la vérifie à l'échéance" },
  { code: "THJ", title: "Journal des thèses", group: "Biais et positionnement", symbol: false, help: "Tes thèses, leur résultat, et le taux de réussite du biais du terminal" },
  { code: "WEEK", title: "Plan de la semaine", group: "Biais et positionnement", symbol: false, help: "Top-down de tes marchés : structure mensuelle, hebdo et Daily, niveaux encore valides, annonces, scénarios" },
  { code: "COT", title: "Positions COT", group: "Biais et positionnement", symbol: false, help: "Positionnement des spéculateurs (CFTC) et extrêmes" },
  // ─── Quant et algo ───
  { code: "QNT", title: "Statistiques quant", group: "Quant et algo", symbol: true, help: "Distribution des rendements, volatilité réalisée et son rang, asymétrie, queues, pertes maximales, autocorrélation, ratio de variance, exposant de Hurst, demi-vie de retour à la moyenne, rendements par jour et par session" },
  { code: "HRA", title: "Régression", group: "Quant et algo", symbol: true, help: "Régression des rendements d'un actif sur un facteur (dollar, taux, VIX, indice…) : bêta, alpha, R², corrélation glissante, résidu" },
  { code: "FACT", title: "Facteurs cross-asset", group: "Quant et algo", symbol: false, help: "Momentum, tendance, volatilité, portage et valeur de 30 marchés, scores standardisés par classe d'actifs" },
  { code: "PAIR", title: "Paires et cointégration", group: "Quant et algo", symbol: false, help: "Test d'Engle-Granger, rapport de couverture, demi-vie, écart en écarts-types ; balayage de paires classiques" },
  { code: "CORR", title: "Corrélations", group: "Quant et algo", symbol: false, help: "Matrice de corrélation des rendements journaliers" },
  { code: "DRV", title: "Moteurs des marchés", group: "Quant et algo", symbol: false, help: "Corrélation de tes marchés avec leurs moteurs (écarts de taux, dollar, taux réels, VIX, géopolitique) et résultats des poids lourds" },
  { code: "EVTS", title: "Étude d'événements", group: "Quant et algo", symbol: true, help: "Réaction de l'actif aux décisions de la Fed et à l'emploi américain, plus grosses séances" },
  { code: "LAB", title: "Labo de backtest", group: "Quant et algo", symbol: false, help: "Ton historique de recherche (715 variantes, 716 essais, rapports v12 à v19) et de nouveaux tests lancés sur GitHub Actions avec ton moteur Python : grille de réglages, filtre anti-chance, ouverture unique de 2018-2026, suivi sans argent dans BOT" },
  { code: "BTST", title: "Backtests", group: "Quant et algo", symbol: false, help: "Résultats des backtests de tes stratégies par marché et par période (contrôle, sélection, validation)" },
  { code: "BOT", title: "Robot algorithmique", group: "Quant et algo", symbol: false, help: "Règles de retour à la moyenne calculées chaque soir, exécutées sur le compte démo Capital.com hors forex (forex suivi sans argent), stratégie IBS sur 99 actions US, plan de risque, fiche investisseur" },
  { code: "RSIM", title: "Simulateur Monte-Carlo", group: "Quant et algo", symbol: false, help: "Réussite, R, risque par trade : probabilité de passer ou de casser le compte" },
  // ─── Journal et compte ───
  { code: "JRNL", title: "Journal de trading", group: "Journal et compte", symbol: false, help: "Trades, import The5ers, rapport MT5, CSV et Atlas, stop, R, setups, émotions" },
  { code: "PROP", title: "Prop firm et stats", group: "Journal et compte", symbol: false, help: "Progression d'étape, limites, statistiques détaillées" },
  { code: "PSY", title: "Psychologie", group: "Journal et compte", symbol: false, help: "État du jour, alertes comportementales, résultats par émotion" },
  { code: "REV", title: "Revue", group: "Journal et compte", symbol: false, help: "Bilan du jour et revue de la semaine" },
  { code: "SETP", title: "Setups", group: "Journal et compte", symbol: false, hidden: true, help: "Classement de tes trades par setup et résultats de chacun" },
  { code: "SIZE", title: "Taille de position", group: "Journal et compte", symbol: true, help: "Calcul de la taille selon le risque, le stop et l'ATR" },
  { code: "ALRT", title: "Alertes de prix", group: "Journal et compte", symbol: true, help: "Alertes de cours, RSI et variation, dans le navigateur et sur Telegram" },
  { code: "SMT", title: "Tracker SMT", group: "Journal et compte", symbol: false, hidden: true, help: "Suivi et post-mortem des setups SMT" },
  { code: "LIQM", title: "Carte de liquidité", group: "Journal et compte", symbol: false, hidden: true, help: "Plus hauts et plus bas de session" },
  { code: "ICT", title: "Antisèche ICT/SMC", group: "Journal et compte", symbol: false, help: "Order blocks, FVG, structure, PD arrays, sessions, SMT, Power of 3" },
  // ─── Outils ───
  { code: "AI", title: "Copilote IA", group: "Outils", symbol: false, help: "Briefing, questions libres (Claude). Nécessite ANTHROPIC_API_KEY" },
  { code: "STAT", title: "État des sources", group: "Outils", symbol: false, help: "Fraîcheur et état de chaque source de données, clés manquantes" },
  { code: "HELP", title: "Aide", group: "Outils", symbol: false, help: "Liste des fonctions et raccourcis" },
]

/** Touches de secteur (façon Bloomberg) : une touche ouvre le menu de sa classe d'actifs. */
export const SECTORS: { key: string; label: string; group: string }[] = [
  { key: "GO", label: "Accueil", group: "Vue d'ensemble" },
  { key: "FX", label: "Forex", group: "Forex" },
  { key: "IDX", label: "Indices", group: "Indices" },
  { key: "EQ", label: "Actions", group: "Actions" },
  { key: "CMD", label: "Mat. premières", group: "Matières premières" },
  { key: "GOVT", label: "Taux", group: "Taux et obligations" },
  { key: "ECO", label: "Macro", group: "Macro" },
  { key: "N", label: "Actu", group: "Actualités et géopolitique" },
  { key: "TECH", label: "Technique", group: "Analyse technique" },
  { key: "BIAS", label: "Biais", group: "Biais et positionnement" },
  { key: "QNT", label: "Quant", group: "Quant et algo" },
  { key: "PORT", label: "Compte", group: "Journal et compte" },
]

/** Symboles phares de chaque classe d'actifs, proposés dans son menu. */
export const SECTOR_SYMBOLS: Record<string, string[]> = {
  "Forex": ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "EURGBP", "EURJPY", "GBPJPY", "DXY"],
  "Indices": ["US500", "NAS100", "US30", "RUT", "GER40", "FRA40", "UK100", "STOXX50", "JP225", "HK50", "AUS200", "VIX"],
  "Actions": ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "JPM", "BRK.B"],
  "Matières premières": ["XAUUSD", "XAGUSD", "PLATINUM", "COPPER", "USOIL", "UKOIL", "NATGAS", "WHEAT", "CORN", "SOYBEAN", "COFFEE", "SUGAR", "COCOA"],
  "Taux et obligations": ["US2Y", "US5Y", "US10Y", "US30Y", "US3M", "ZT", "ZN", "ZB"],
}

/** Ordre d'affichage des groupes. */
export const GROUP_ORDER = SECTORS.map((s) => s.group).concat(["Outils"])
export const FOLDED_GROUPS = new Set<string>()
export const groupsInOrder = () => [...new Set([...GROUP_ORDER, ...FUNCTIONS.map((f) => f.group)])].filter((g) => FUNCTIONS.some((f) => f.group === g && !f.hidden))

/** Fonctions qui s'appliquent à un symbole donné (menu de la fiche instrument). */
export function functionsFor(cls: string | null | undefined): FnDef[] {
  return FUNCTIONS.filter((f) => f.symbol && !f.hidden && f.code !== "OV" && (!f.equityOnly || cls === "action" || cls === "etf"))
    .filter((f) => !(["FXF", "SPRD"].includes(f.code) && cls !== "forex"))
}

export const FN: Record<FnCode, FnDef> = Object.fromEntries(FUNCTIONS.map((f) => [f.code, f])) as Record<FnCode, FnDef>

const NOISE = new Set(["US", "EQUITY", "CURNCY", "INDEX", "COMDTY", "GO", "<GO>"])
const ALIASES: Record<string, FnCode> = { DRIVERS: "DRV", MOTEURS: "DRV", SEMAINE: "WEEK", WPLAN: "WEEK", SEANCE: "OV", POST: "OV", FICHEINSTR: "OV", DESCRIPTION: "OV", BONDS: "WB", OBLIG: "WB", OBLIGATIONS: "WB", WORLDBONDS: "WB", TAUX: "WB", RATES: "WB", QUANT: "QNT", STATS: "QNT", HVOL: "QNT", HVT: "QNT", REGRESSION: "HRA", BETA: "HRA", BACKTEST: "LAB", BT: "BTST", LABO: "LAB", RECHERCHE: "LAB", RESEARCH: "LAB", ALGO: "BOT", ECO: "USEC", SURP: "ESI", MENUS: "MENU", SECTEURS: "MENU", ROBOT: "BOT", SWING: "BOT", PAPER: "BOT", CHART: "GP", G: "GP", GIP: "GP", JOURNAL: "JRNL", J: "JRNL", SETUP: "SETP", TRACKER: "SMT", SIM: "RSIM", SIMU: "RSIM", CHEAT: "ICT", SMC: "ICT", LIQMAP: "LIQM", SETUPS: "SETP", PLAYBOOK: "SETP", ATLAS: "JRNL", MACRO: "USEC", SCREEN: "EQS", SCREENER: "EQS", ALERT: "ALRT", ALERTS: "ALRT", IA: "AI", BRIEF: "AI", "?": "HELP", AIDE: "HELP", WATCH: "W", MON: "W", YC: "GC", SECTORS: "SECT", INTRADAY: "DAY", INSIDERS: "INS", PEERS: "RV", COMP: "RV",
  STATUS: "STAT", SOURCES: "STAT", MORNING: "MKT", MATIN: "MKT", HEAT: "IMAP", HEATMAP: "IMAP", WORLD: "ECOW", MONDE: "ECOW", WECO: "ECOW", BC: "CB", FED: "CB",
  CPI: "INFL", INFLATION: "INFL", JOBS: "LAB", NFP: "LAB", EMPLOI: "LAB", GDP: "GROW", PIB: "GROW", HOUSING: "HOUS", CREDIT: "CRED",
  LIQUIDITY: "LIQ", RECESSION: "REC", FEAR: "SENT", FG: "SENT", BREADTH: "BRDT", RISKON: "SENT", SENTIMENT: "SENT", BRDTH: "BRDT", FX: "FXF", FXFUND: "FXF", STRENGTH: "CSM",
  CMDTY: "CMDT", COMMO: "CMDT", GEOPO: "GEO", GEOPOL: "GEO", TOP: "NEWS", ELECTIONS: "ELEC", EVENTS: "EVTS", SEASON: "SEAS",
  DEVISE: "CCY", CURRENCY: "CCY", FICHE: "CCY", FEDWATCH: "WIRP", PRICING: "WIRP", ANTICIPATIONS: "WIRP", SPREAD: "SPRD", ECART: "SPRD", DIFF: "SPRD", BIAIS: "BIAS", SCORE: "BIAS", THESE: "THES", THESIS: "THES", PLAN: "THES", FICHEBIAIS: "THES", THESES: "THJ", SCANNER: "SCAN", SCREENTECH: "SCAN", HEURES: "HOUR", HOURS: "HOUR", KILLZONE: "HOUR", SESSIONS: "HOUR", SURPRISES: "ESI", ECOUS: "USEC", MACROUS: "USEC", FINUS: "USFIN", CONDITIONS: "USFIN", CESI: "ESI", LIQUIDITE: "GLIQ", GLOBALLIQ: "GLIQ", REGIME: "REGM", REGIMES: "REGM", QUADRANT: "REGM",
  DCF: "VAL", VALUATION: "VAL", PIOTROSKI: "QUAL", QUALITY: "QUAL", EARNINGS: "ERN", HOLDERS: "HDS", SHORT: "SI", DIV: "DVD", DVDS: "DVD", FUND: "FSCR",
  QUESTIONS: "QA", QUESTION: "QA", Q: "QA", POURQUOI: "QA", OPTIONS: "OPT", OMON: "OPT", OVDV: "OPT", GAMMA: "OPT", GEX: "OPT", SKEW: "OPT", IV: "OPT", VOLS: "VOLX", VIXCURVE: "VOLX", MOVE: "VOLX", FACTEURS: "FACT", FACTORS: "FACT", CARRY: "FACT", MOMENTUM: "FACT", PAIRS: "PAIR", PAIRES: "PAIR", COINT: "PAIR", COINTEGRATION: "PAIR", MULTI: "MTF", CONFLUENCE: "MTF", UT: "MTF", RELATIVE: "RS", FORCE: "RS", RATIO: "RS", NOWCAST: "NOWC", GDPNOW: "NOWC", CFNAI: "NOWC", CONSENSUS: "EST", ESTIMATES: "EST", ANALYSTES: "EST", TARGET: "EST", OBJECTIFS: "EST", PAYS: "GEOR", COUNTRY: "GEOR", GPRC: "GEOR", DETROITS: "CHOK", CHOKEPOINTS: "CHOK", ORMUZ: "CHOK", HORMUZ: "CHOK", SUEZ: "CHOK", SHIPPING: "CHOK" }
const TFS = new Set(["5M", "15M", "1H", "4H", "1D", "1W", "1WK"])

export type Command = { fn?: FnCode; symbol?: string; tf?: string }

/** « AAPL DES », « DES AAPL », « EURUSD GP 1H », « AAPL US Equity GP <GO> », « ECO » … */
export function parseCommand(input: string): Command | null {
  const tokens = input.trim().toUpperCase().split(/\s+/).filter((t) => t && !NOISE.has(t))
  if (!tokens.length) return null
  const out: Command = {}
  for (const t of tokens) {
    const fn = (FN[t as FnCode] ? (t as FnCode) : ALIASES[t]) as FnCode | undefined
    if (fn && !out.fn) { out.fn = fn; continue }
    if (TFS.has(t) && !out.tf) { out.tf = t === "1W" || t === "1WK" ? "1wk" : t.toLowerCase(); continue }
    const s = resolveSymbol(t)
    if (s && !out.symbol) { out.symbol = s.symbol; continue }
    return null
  }
  return out.fn || out.symbol ? out : null
}

/** Suggestions pour la ligne de commande. */
export function suggest(input: string, known: string[]): { label: string; value: string; hint: string }[] {
  const q = input.trim().toUpperCase()
  if (!q) return []
  const last = q.split(/\s+/).pop() ?? ""
  const head = q.slice(0, q.length - last.length)
  const fns = FUNCTIONS.filter((f) => !f.hidden || f.code === last).filter((f) => f.code.startsWith(last) || f.title.toUpperCase().includes(last)).map((f) => ({ label: `${head}${f.code}`, value: `${head}${f.code}`, hint: f.title }))
  const syms = known.filter((s) => s.startsWith(last) && s !== last).slice(0, 6).map((s) => ({ label: `${head}${s}`, value: `${head}${s}`, hint: resolveSymbol(s)?.name ?? "" }))
  return [...syms, ...fns].slice(0, 8)
}
