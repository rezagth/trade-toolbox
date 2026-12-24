/** Écrans de l'app Quant et lecture de son adresse (?go=BOT, ?go=QNT&s=XAUUSD, ?go=robot.sante). Partagé avec le terminal. */
export const SECTIONS: { id: string; nom: string; vues: [string, string][] }[] = [
  { id: "poste", nom: "Poste", vues: [["poste", "Poste"]] },
  { id: "robot", nom: "Robot", vues: [["robot.pilotage", "Pilotage"], ["robot.signaux", "Signaux et positions"], ["robot.sante", "Santé"], ["robot.regles", "Règles"], ["robot.actions", "Actions US"], ["robot.suivi", "Suivi et contrôles"], ["robot.investisseur", "Fiche investisseur"]] },
  { id: "atelier", nom: "Atelier", vues: [["atelier", "Atelier"]] },
  { id: "labo", nom: "Labo", vues: [["labo", "Labo"]] },
  { id: "portefeuille", nom: "Portefeuille", vues: [["portefeuille.marches", "Marchés"], ["portefeuille.robot", "Robot"]] },
  { id: "risque", nom: "Risque", vues: [["risque.compte", "Simulateur de compte"], ["risque.plan", "Plan robot et actions"]] },
  { id: "stats", nom: "Statistiques", vues: [["stats.profil", "Profil d'un marché"], ["stats.regimes", "Régimes et volatilité"], ["stats.regression", "Régression"], ["stats.correlations", "Corrélations"], ["stats.facteurs", "Facteurs"], ["stats.paires", "Paires"], ["stats.backtests", "Backtests"]] },
]
export const VUES: Record<string, string> = Object.fromEntries(SECTIONS.flatMap((s) => s.vues))
/** Anciennes commandes du terminal parties dans l'app Quant. */
export const CODES_QUANT: Record<string, string> = {
  BOT: "robot.pilotage", ALGO: "robot.pilotage", SWING: "robot.pilotage", PAPER: "robot.pilotage", ROBOT: "robot.pilotage", LAB: "labo", LABO: "labo", RECHERCHE: "labo", RESEARCH: "labo", BTST: "stats.backtests", BT: "stats.backtests", BACKTEST: "atelier", BACKTESTS: "stats.backtests", RSIM: "risque.compte", SIM: "risque.compte", SIMU: "risque.compte", MONTECARLO: "risque.compte",
  QNT: "stats.profil", QUANT: "poste", STATS: "stats.profil", HVOL: "stats.regimes", HVT: "stats.regimes", HRA: "stats.regression", REGRESSION: "stats.regression", BETA: "stats.regression", CORR: "stats.correlations", FACT: "stats.facteurs", FACTORS: "stats.facteurs", FACTEURS: "stats.facteurs", CARRY: "stats.facteurs", MOMENTUM: "stats.facteurs", PAIR: "stats.paires", PAIRS: "stats.paires", PAIRES: "stats.paires", COINT: "stats.paires", COINTEGRATION: "stats.paires", ATELIER: "atelier", PORTEFEUILLE: "portefeuille.marches", SANTE: "robot.sante",
}
export function lireAdresse(qs: string): { vue: string; sym: string | null } | null {
  const q = new URLSearchParams(qs), g = (q.get("go") ?? "").trim(), v = VUES[g] ? g : CODES_QUANT[g.toUpperCase()]; if (!v) return null
  const s = (q.get("s") ?? "").trim().toUpperCase(); return { vue: v, sym: /^[A-Z0-9.^=-]{1,12}$/.test(s) ? s : null }
}
/** Commande tapée au terminal (« XAUUSD QNT », « BOT ») : adresse Quant correspondante, ou null si elle reste au terminal. */
export function versQuant(cmd: string): string | null {
  const m = cmd.trim().toUpperCase().split(/\s+/), i = m.findIndex((x) => CODES_QUANT[x]); if (i < 0) return null
  const s = m.find((_, j) => j !== i && /^[A-Z0-9.]{2,12}$/.test(m[j])); return `/quant?go=${m[i]}${s ? `&s=${s}` : ""}`
}
/** Commandes Quant proposées pendant la frappe au terminal. */
export function suggereQuant(cmd: string): { label: string; value: string; hint: string }[] {
  const m = cmd.trim().toUpperCase().split(/\s+/), d = m[m.length - 1]; if (d.length < 2) return []
  const vu = new Set<string>(); return Object.entries(CODES_QUANT).filter(([c, v]) => c.startsWith(d) && !vu.has(v) && !!vu.add(v)).slice(0, 3).map(([c, v]) => ({ label: [...m.slice(0, -1), c].join(" "), value: [...m.slice(0, -1), c].join(" "), hint: `app Quant : ${VUES[v]}` }))
}
