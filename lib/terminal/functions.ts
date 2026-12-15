/** Registre des fonctions du terminal (mnémoniques façon Bloomberg) et lecture de la ligne de commande. */

import { resolveSymbol } from "./symbols"

export type FnCode =
  | "GP" | "TA" | "DAY" | "DES" | "FA" | "RV" | "INS" | "CN" | "EQS" | "SECT" | "WEI" | "W" | "CORR" | "SIZE"
  | "ECO" | "GC" | "COT" | "RISK" | "CAL" | "JRNL" | "SETP" | "SMT" | "LIQM" | "RSIM" | "ICT" | "PSY" | "PROP" | "REV" | "AI" | "ALRT" | "HELP"
  | "POST" | "WEEK" | "DRV" | "MKT" | "IMAP" | "ECOW" | "CB" | "INFL" | "LAB" | "GROW" | "HOUS" | "CRED" | "LIQ" | "REC" | "SURP" | "VOL" | "SENT" | "BRDT"
  | "FXF" | "CSM" | "CMDT" | "GEO" | "NEWS" | "ELEC" | "EVTS" | "SEAS" | "CCY" | "WIRP" | "SPRD" | "BIAS" | "THES" | "THJ" | "SCAN" | "HOUR" | "ESI" | "GLIQ" | "REGM" | "GPR" | "USEC" | "USFIN" | "BOT"
  | "VAL" | "QUAL" | "ERN" | "HDS" | "SI" | "DVD" | "FSCR" | "STAT"

export type FnDef = { code: FnCode; title: string; group: string; symbol: boolean; equityOnly?: boolean; hidden?: boolean; help: string }

export const FUNCTIONS: FnDef[] = [
  { code: "POST", title: "Poste de séance", group: "Séance", symbol: false, help: "Ton setup sur US500, US100, US30, EURUSD, GBPUSD et l'or : biais Daily, prix dans un FVG H4, CRT H4, CISD M15 clôturé, stop et objectifs ; horloge, clôtures H4 et M15, annonces fortes (bande « pas de trade ») et limites de ton compte de prop firm" },
  { code: "WEEK", title: "Plan de la semaine", group: "Séance", symbol: false, help: "Top-down de tes 6 marchés, établi le dimanche soir : structure mensuelle, hebdo et Daily, FVG et niveaux encore valides, annonces de la semaine, scénario haussier et baissier avec invalidation, résultat le vendredi" },
  { code: "DRV", title: "Moteurs et résultats", group: "Séance", symbol: false, help: "Corrélation sur 20 séances de tes marchés avec leurs moteurs (écarts de taux 2 ans, dollar, taux réels, taux 10 ans, VIX, risque, géopolitique) et dates de résultats des poids lourds des indices US avec le mouvement moyen de l'indice ces jours-là" },
  { code: "MKT", title: "Tableau du matin", group: "Synthèse", symbol: false, help: "Points clés du jour : sentiment, liquidité, récession, géopolitique, devises, annonces et banques centrales" },
  { code: "IMAP", title: "Carte des marchés", group: "Synthèse", symbol: false, help: "Performances de toutes les classes d'actifs sur 1 jour à 3 mois et depuis janvier" },
  { code: "EVTS", title: "Réaction aux événements", group: "Synthèse", symbol: true, help: "Comment l'actif réagit aux décisions de la Fed et à l'emploi américain, plus grosses séances" },
  { code: "SEAS", title: "Saisonnalité", group: "Synthèse", symbol: true, help: "Rendement moyen par mois, par jour de la semaine et par heure, grille année par mois" },
  { code: "GP", title: "Graphique", group: "Analyse technique", symbol: true, help: "Bougies multi-unités de temps, moyennes, Bollinger, VWAP, RSI, MACD, niveaux" },
  { code: "SCAN", title: "Scanner technique", group: "Analyse technique", symbol: false, help: "Tendance, régime, structure, cassures, divergences et compressions sur forex, indices, matières premières, crypto et actions" },
  { code: "HOUR", title: "Statistiques horaires", group: "Analyse technique", symbol: true, help: "Amplitude moyenne par heure et par jour sur 2 ans, niveaux ICT du jour" },
  { code: "TA", title: "Synthèse technique", group: "Analyse technique", symbol: true, help: "Note globale, signaux, setups de swing, pivots, profil de volume, stops ATR" },
  { code: "DAY", title: "Tableau intraday", group: "Analyse technique", symbol: true, help: "Day trading : gap, ADR consommé, VWAP, range d'ouverture, niveaux de la veille" },
  { code: "SIZE", title: "Taille de position", group: "Analyse technique", symbol: true, help: "Calcul de la taille selon le risque, le stop et l'ATR" },
  { code: "DES", title: "Description société", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Profil, valorisation, rentabilité, santé financière, score de qualité" },
  { code: "FA", title: "Analyse financière", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Comptes annuels et trimestriels, marges, flux de trésorerie" },
  { code: "RV", title: "Valeur relative", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Comparaison avec les sociétés du même secteur" },
  { code: "INS", title: "Initiés", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Achats et ventes des dirigeants (formulaires 4 de la SEC)" },
  { code: "CN", title: "Dépôts et événements", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Dépôts SEC récents : résultats, 8-K, rapports, prochains résultats estimés" },
  { code: "VAL", title: "Valorisation", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "DCF en trois scénarios, DCF inversé, nombre de Graham, PEG, multiples face à leur historique" },
  { code: "QUAL", title: "Qualité et santé", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Score de Piotroski, Z d'Altman, M de Beneish, ROIC, qualité des bénéfices, dilution" },
  { code: "ERN", title: "Résultats", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Trimestres, croissance sur un an, marges, réaction du cours aux publications" },
  { code: "HDS", title: "Actionnaires", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Franchissements de 5 % (13D, 13G), ventes d'initiés prévues (144), émissions de titres" },
  { code: "SI", title: "Ventes à découvert", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Part quotidienne du volume vendu à découvert (FINRA), comparaison au secteur" },
  { code: "DVD", title: "Dividendes et rachats", group: "Investissement (plus tard)", hidden: true, symbol: true, equityOnly: true, help: "Rendement, croissance, années de hausse, taux de distribution, rachats d'actions" },
  { code: "FSCR", title: "Screener fondamental", group: "Investissement (plus tard)", hidden: true, symbol: false, help: "Décote, qualité, croissance raisonnable, rendement, signaux d'alerte" },
  { code: "EQS", title: "Screener swing", group: "Investissement (plus tard)", hidden: true, symbol: false, help: "Momentum, pullbacks, cassures, compressions, survente sur les grandes valeurs US" },
  { code: "SECT", title: "Rotation sectorielle", group: "Investissement (plus tard)", hidden: true, symbol: false, help: "Performance des secteurs et position face au S&P 500" },
  { code: "WEI", title: "Marchés mondiaux", group: "Marchés", symbol: false, help: "Indices, devises, taux, matières premières, crypto" },
  { code: "W", title: "Listes de suivi", group: "Marchés", symbol: false, help: "Tes listes avec cours, variation, note technique" },
  { code: "CORR", title: "Corrélations", group: "Marchés", symbol: false, help: "Matrice de corrélation des rendements journaliers" },
  { code: "RISK", title: "Risk-on / risk-off", group: "Macro", symbol: false, hidden: true, help: "Baromètre du sentiment à partir de signaux croisés" },
  { code: "ECOW", title: "Économie mondiale", group: "Macro", symbol: false, help: "Taux directeurs, inflation, chômage, croissance, indicateur avancé, taux réels et dette des 9 grandes économies" },
  { code: "CB", title: "Banques centrales", group: "Macro", symbol: false, help: "Taux, dernier mouvement, prochaine réunion, ton faucon ou colombe, trajectoire anticipée de la Fed, communiqué du FOMC comparé au précédent" },
  { code: "USEC", title: "Économie américaine", group: "Macro avancée", symbol: false, help: "Onglets vue d'ensemble, inflation, emploi, croissance et immobilier (anciens ECO, INFL, LAB, GROW, HOUS)" },
  { code: "USFIN", title: "Conditions financières US", group: "Macro avancée", symbol: false, help: "Onglets crédit, liquidité de la Fed, liquidité mondiale et récession (anciens CRED, LIQ, GLIQ, REC)" },
  { code: "INFL", title: "Inflation US en détail", group: "Macro avancée", symbol: false, hidden: true, help: "CPI, PCE, logement, services, biens, anticipations, salaires" },
  { code: "LAB", title: "Emploi US", group: "Macro avancée", symbol: false, hidden: true, help: "Chômage, règle de Sahm, emplois, inscriptions, JOLTS, salaires" },
  { code: "GROW", title: "Croissance US", group: "Macro avancée", symbol: false, hidden: true, help: "PIB, GDPNow, production, ventes, commandes, confiance" },
  { code: "HOUS", title: "Immobilier US", group: "Macro avancée", symbol: false, hidden: true, help: "Mises en chantier, permis, ventes, prix, taux immobiliers" },
  { code: "CRED", title: "Crédit et conditions financières", group: "Macro avancée", symbol: false, hidden: true, help: "Écarts de crédit, stress financier, conditions de prêt, M2" },
  { code: "LIQ", title: "Liquidité de la Fed", group: "Macro avancée", symbol: false, hidden: true, help: "Bilan de la Fed moins compte du Trésor et prises en pension : le carburant des actifs risqués" },
  { code: "REC", title: "Risque de récession", group: "Macro avancée", symbol: false, hidden: true, help: "Probabilité à 12 mois (modèle de la Fed de New York) et 11 signaux avancés" },
  { code: "ESI", title: "Surprises économiques", group: "Macro", symbol: false, help: "Statistiques américaines comparées à leur tendance, chiffre par chiffre (ancien SURP) ; l'indice par devise attend une source de chiffres réels" },
  { code: "GLIQ", title: "Liquidité mondiale", group: "Macro", symbol: false, hidden: true, help: "Bilans de la Fed, de la BCE et de la BoJ en dollars, et leur lien avec les actions et le bitcoin" },
  { code: "REGM", title: "Régimes macro", group: "Macro", symbol: false, help: "Croissance et inflation par pays : goldilocks, surchauffe, stagflation, ralentissement, et ce qui en profite" },
  { code: "SURP", title: "Surprises économiques", group: "Macro", symbol: false, hidden: true, help: "Les chiffres sortent-ils au-dessus ou en dessous de leur tendance ?" },
  { code: "VOL", title: "Volatilité", group: "Macro", symbol: false, hidden: true, help: "VIX et volatilités implicites, structure par terme, volatilité réalisée" },
  { code: "SENT", title: "Sentiment de marché", group: "Macro", symbol: false, help: "Onglets risk-on / risk-off, peur et avidité, volatilité et largeur du marché (anciens RISK, VOL, BRDT)" },
  { code: "BRDT", title: "Largeur du marché", group: "Macro avancée", symbol: false, hidden: true, help: "Part des grandes valeurs au-dessus de leurs moyennes, hausses contre baisses, par secteur" },
  { code: "ECO", title: "Économie US", group: "Macro", symbol: false, hidden: true, help: "Banques centrales, inflation, emploi, croissance, crédit, régime macro" },
  { code: "GC", title: "Courbe des taux", group: "Macro", symbol: false, help: "Courbe US aujourd'hui, il y a un mois et un an, pentes" },
  { code: "COT", title: "Positions COT", group: "Macro", symbol: false, help: "Positionnement des spéculateurs (CFTC) et extrêmes" },
  { code: "CAL", title: "Calendrier économique", group: "Macro", symbol: false, help: "Annonces de la semaine et de la suivante, prévisions, précédent, impact" },
  { code: "BIAS", title: "Biais de tous les actifs", group: "Biais et thèses", symbol: false, help: "Biais macro, positionnement et technique : forex, indices, matières premières, crypto, actions" },
  { code: "THES", title: "Fiche de biais et thèse", group: "Biais et thèses", symbol: true, help: "Tous les facteurs d'un actif, points de vigilance, stops suggérés ; écris ta thèse, le terminal la vérifie à l'échéance" },
  { code: "THJ", title: "Journal des thèses", group: "Biais et thèses", symbol: false, help: "Toutes tes thèses, leur résultat et ton taux de réussite avec et contre le terminal" },
  { code: "CCY", title: "Fiche devise", group: "Analyse fondamentale forex", symbol: true, help: "Tout sur une devise : taux, anticipations, inflation, emploi, croissance, balance courante, banque centrale, annonces, points clés" },
  { code: "WIRP", title: "Anticipations de taux", group: "Analyse fondamentale forex", symbol: false, help: "Ce que le marché attend des 8 banques centrales : prochaine réunion et horizon 2 ans" },
  { code: "SPRD", title: "Écart de taux et prix", group: "Analyse fondamentale forex", symbol: true, help: "Écart de taux à 2 ans entre les deux pays superposé au prix : la paire est-elle en avance ou en retard ?" },
  { code: "FXF", title: "Fondamentaux forex", group: "Forex et matières premières", symbol: true, help: "Écart de taux, taux réels, inflation, indicateur avancé, PPA, COT, saisonnalité : score de la paire" },
  { code: "CSM", title: "Force des devises", group: "Forex et matières premières", symbol: false, help: "Classement des 8 devises majeures sur 1 jour à 3 mois, meilleures combinaisons" },
  { code: "CMDT", title: "Matières premières", group: "Forex et matières premières", symbol: false, help: "Or contre taux réels, pétrole, gaz, cuivre/or, or/argent, stocks (EIA)" },
  { code: "GPR", title: "Risque géopolitique (indice GPR)", group: "Géopolitique et actualités", symbol: false, help: "Indice quotidien de la Fed (actes et menaces) et réaction de l'or, du pétrole, du yen, du franc et des actions après chaque pic" },
  { code: "GEO", title: "Géopolitique", group: "Géopolitique et actualités", symbol: false, help: "10 thèmes suivis dans la presse mondiale (GDELT), intensité, ton, actifs exposés, incertitude politique" },
  { code: "NEWS", title: "Actualités", group: "Géopolitique et actualités", symbol: false, help: "Banques centrales et grande presse, filtrées par actif, impact estimé" },
  { code: "ELEC", title: "Agenda politique", group: "Géopolitique et actualités", symbol: false, help: "Élections et décisions de banques centrales à venir" },
  { code: "JRNL", title: "Journal de trading", group: "Journal et psychologie", symbol: false, help: "Trades, import The5ers, rapport MT5, CSV et Atlas, stop loss, R, setups, émotions" },
  { code: "SMT", title: "Tracker SMT", group: "Méthode ICT/SMC", symbol: false, help: "Suivi des setups SMT : cassure H1, divergence SMT M5, pattern, niveaux, post-mortem" },
  { code: "LIQM", title: "Carte de liquidité", group: "Méthode ICT/SMC", symbol: false, help: "Plus hauts et plus bas de session, liquidité à prendre" },
  { code: "RSIM", title: "Simulateur de risque", group: "Méthode ICT/SMC", symbol: false, help: "Simulation Monte-Carlo : réussite, R, risque par trade, probabilité de passer ou de casser le compte" },
  { code: "ICT", title: "Antisèche ICT/SMC", group: "Méthode ICT/SMC", symbol: false, help: "Order blocks, FVG, breaker, structure, PD arrays, sessions, SMT, Power of 3" },
  { code: "SETP", title: "Setups", group: "Journal et psychologie", symbol: false, hidden: true, help: "Bibliothèque de setups : code de classement, checklist, résultats de chacun" },
  { code: "BOT", title: "Robot de swing (test sans argent)", group: "Journal et psychologie", symbol: false, help: "35 règles de retour à la moyenne sur 14 marchés, calculées chaque soir : signaux, positions virtuelles, résultats comparés au backtest" },
  { code: "PROP", title: "Prop firm et stats", group: "Journal et psychologie", symbol: false, help: "Progression d'étape, limites, statistiques détaillées" },
  { code: "PSY", title: "Psychologie", group: "Journal et psychologie", symbol: false, help: "État du jour, tilt, alertes comportementales, performance par émotion" },
  { code: "REV", title: "Revue", group: "Journal et psychologie", symbol: false, help: "Plan et bilan du jour, revue de la semaine" },
  { code: "AI", title: "Copilote IA", group: "Copilote", symbol: false, help: "Briefing, contrôle de trade, bilan de séance, questions libres (Claude). Nécessite la clé ANTHROPIC_API_KEY" },
  { code: "ALRT", title: "Alertes", group: "Copilote", symbol: false, help: "Alertes de cours, RSI et variation, avec notification dans le navigateur (et sur Telegram si les clés sont ajoutées)" },
  { code: "STAT", title: "État des sources", group: "Copilote", symbol: false, help: "Fraîcheur et état de chaque source de données, clés manquantes" },
  { code: "HELP", title: "Aide", group: "Copilote", symbol: false, help: "Liste des fonctions et raccourcis" },
]

/** Ordre d'affichage des groupes ; le dernier est replié dans l'aide (pas d'actions à suivre sans capital). */
export const GROUP_ORDER = ["Séance", "Synthèse", "Analyse technique", "Biais et thèses", "Forex et matières premières", "Analyse fondamentale forex", "Macro", "Géopolitique et actualités", "Journal et psychologie", "Méthode ICT/SMC", "Marchés", "Macro avancée", "Copilote", "Investissement (plus tard)"]
export const FOLDED_GROUPS = new Set(["Investissement (plus tard)"])
export const groupsInOrder = () => [...new Set([...GROUP_ORDER, ...FUNCTIONS.map((f) => f.group)])].filter((g) => FUNCTIONS.some((f) => f.group === g && !f.hidden))

export const FN: Record<FnCode, FnDef> = Object.fromEntries(FUNCTIONS.map((f) => [f.code, f])) as Record<FnCode, FnDef>

const NOISE = new Set(["US", "EQUITY", "CURNCY", "INDEX", "COMDTY", "GO", "<GO>"])
const ALIASES: Record<string, FnCode> = { DRIVERS: "DRV", MOTEURS: "DRV", SEMAINE: "WEEK", WPLAN: "WEEK", SEANCE: "POST", SESSION: "POST", SETUPS_LIVE: "POST", ROBOT: "BOT", SWING: "BOT", PAPER: "BOT", CHART: "GP", G: "GP", GIP: "GP", JOURNAL: "JRNL", J: "JRNL", SETUP: "SETP", TRACKER: "SMT", SIM: "RSIM", SIMU: "RSIM", CHEAT: "ICT", SMC: "ICT", LIQMAP: "LIQM", SETUPS: "SETP", PLAYBOOK: "SETP", ATLAS: "JRNL", MACRO: "ECO", NEWS: "CN", SCREEN: "EQS", SCREENER: "EQS", ALERT: "ALRT", ALERTS: "ALRT", IA: "AI", BRIEF: "AI", "?": "HELP", AIDE: "HELP", WATCH: "W", MON: "W", YC: "GC", SECTORS: "SECT", INTRADAY: "DAY", INSIDERS: "INS", PEERS: "RV", COMP: "RV",
  STATUS: "STAT", SOURCES: "STAT", MORNING: "MKT", MATIN: "MKT", HEAT: "IMAP", HEATMAP: "IMAP", WORLD: "ECOW", MONDE: "ECOW", WECO: "ECOW", BC: "CB", FED: "CB",
  CPI: "INFL", INFLATION: "INFL", JOBS: "LAB", NFP: "LAB", EMPLOI: "LAB", GDP: "GROW", PIB: "GROW", HOUSING: "HOUS", CREDIT: "CRED",
  LIQUIDITY: "LIQ", RECESSION: "REC", FEAR: "SENT", FG: "SENT", BREADTH: "BRDT", RISKON: "SENT", SENTIMENT: "SENT", BRDTH: "BRDT", FX: "FXF", FXFUND: "FXF", STRENGTH: "CSM",
  CMDTY: "CMDT", COMMO: "CMDT", GEOPO: "GEO", GEOPOL: "GEO", TOP: "NEWS", ELECTIONS: "ELEC", EVENTS: "EVTS", SEASON: "SEAS",
  DEVISE: "CCY", CURRENCY: "CCY", FICHE: "CCY", FEDWATCH: "WIRP", PRICING: "WIRP", ANTICIPATIONS: "WIRP", SPREAD: "SPRD", ECART: "SPRD", DIFF: "SPRD", BIAIS: "BIAS", SCORE: "BIAS", THESE: "THES", THESIS: "THES", PLAN: "THES", FICHEBIAIS: "THES", THESES: "THJ", SCANNER: "SCAN", SCREENTECH: "SCAN", HEURES: "HOUR", HOURS: "HOUR", KILLZONE: "HOUR", SESSIONS: "HOUR", SURPRISES: "ESI", ECOUS: "USEC", MACROUS: "USEC", FINUS: "USFIN", CONDITIONS: "USFIN", CESI: "ESI", LIQUIDITE: "GLIQ", GLOBALLIQ: "GLIQ", REGIME: "REGM", REGIMES: "REGM", QUADRANT: "REGM",
  DCF: "VAL", VALUATION: "VAL", PIOTROSKI: "QUAL", QUALITY: "QUAL", EARNINGS: "ERN", HOLDERS: "HDS", SHORT: "SI", DIV: "DVD", DVDS: "DVD", FUND: "FSCR" }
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
