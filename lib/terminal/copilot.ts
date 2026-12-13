import "server-only"
import { prisma } from "@/lib/prisma"
import { getRisk, getTech } from "./boards"
import { getEconomy } from "./macro"
import { mapLimit } from "./market"
import { getAssetBias } from "./bias"
import { getFedPath, getMacroRegimes, getSurpriseIndex } from "./macro-adv"
import { getGpr } from "./gpr"
import { ffCalendar } from "./world"
import { computeStats, detectFlags, propProgress, readiness, type AccountLike, type TradeLike } from "./journal-calc"

/** Rassemble le contexte du copilote : marchés, macro, journal, psychologie et playbooks de l'utilisateur. */

export type CopilotMode = "brief" | "check" | "review" | "ask"

const f = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "n/d" : v.toFixed(d))

async function marketBlock(symbols: string[]) {
  const [risk, eco, techs] = await Promise.all([
    getRisk().catch(() => null),
    getEconomy().catch(() => null),
    mapLimit(symbols.slice(0, 10), 4, (s) => getTech(s).catch(() => null)),
  ])
  const lines: string[] = []
  if (risk) {
    lines.push(`## Sentiment de marché : ${risk.regime} (score ${f(risk.score)})`)
    for (const s of risk.signals) lines.push(`- ${s.vote > 0 ? "risk-on" : "risk-off"} : ${s.label} (${s.detail})`)
  }
  if (eco) {
    if (eco.regime) lines.push(`\n## Régime macro US : ${eco.regime.name} — ${eco.regime.text}`)
    lines.push("\n## Indicateurs macro (dernière valeur, précédente, date)")
    for (const i of eco.indicators) if (i.value != null) lines.push(`- ${i.label} : ${f(i.value, i.decimals ?? 2)} ${i.unit} (préc. ${f(i.prev, i.decimals ?? 2)}, ${i.date})`)
  }
  lines.push("\n## Analyse technique (journalier) des symboles suivis")
  for (const t of techs) {
    if (!t?.summary) continue
    const s = t.summary
    if (t.source === "demo") { lines.push(`- ${t.symbol} : données simulées, ne pas analyser`); continue }
    lines.push(`- ${t.symbol} ${f(s.price, t.decimals)} (${f(s.changePct)} %) · ${s.rating}, tendance ${s.trend} · RSI ${f(s.rsi, 0)} · ADX ${f(s.adx, 0)} · ATR ${f(s.levels.atrPct)} % · MM50 ${f(s.levels.sma50, t.decimals)} · MM200 ${f(s.levels.sma200, t.decimals)} · plus haut 20 j ${f(s.levels.swingHigh, t.decimals)} · plus bas 20 j ${f(s.levels.swingLow, t.decimals)}${t.weekly ? ` · hebdo ${t.weekly.rating}` : ""}${s.setups.length ? ` · setups : ${s.setups.map((x) => x.name).join(", ")}` : ""}`)
  }
  lines.push(await deepBlock(symbols).catch(() => ""))
  return lines.join("\n")
}

/** Biais multi-facteurs, Fed, surprises, régimes, géopolitique et annonces : la base d'un plan logique. */
async function deepBlock(symbols: string[]) {
  const [biases, fed, esi, reg, gpr, cal] = await Promise.all([
    mapLimit(symbols.slice(0, 8), 3, (s) => getAssetBias(s).catch(() => null)),
    getFedPath().catch(() => null), getSurpriseIndex().catch(() => null), getMacroRegimes().catch(() => null), getGpr().catch(() => null), ffCalendar().catch(() => []),
  ])
  const out: string[] = ["\n## Biais du terminal par actif (macro 45 %, technique 40 %, positionnement 15 %)"]
  for (const b of biases) {
    if (!b) continue
    const top = [...b.factors].sort((x, y) => Math.abs(y.vote) - Math.abs(x.vote)).slice(0, 4).map((x) => `${x.label} ${x.value} (${x.vote > 0 ? "+" : ""}${f(x.vote)})`).join(" ; ")
    out.push(`- ${b.symbol} : ${b.label} (${f(b.score)})${b.conflict ? " · MACRO ET TECHNIQUE EN DÉSACCORD" : ""} · ${top}${b.warnings.length ? ` · vigilance : ${b.warnings.slice(0, 3).join(" ; ")}` : ""}`)
  }
  if (fed?.steps.length) {
    out.push(`\n## Fed d'après les contrats à terme (taux effectif ${f(fed.start)} %)`)
    for (const st of fed.steps.slice(0, 4)) out.push(`- ${st.date} : ${st.dir}, ${st.changeBp > 0 ? "+" : ""}${st.changeBp} pb (probabilité d'un mouvement ${f(st.probMove * 100, 0)} %), cumul ${st.cumBp > 0 ? "+" : ""}${st.cumBp} pb`)
  }
  if (esi && esi.total >= 20) out.push(`\n## Surprises économiques par devise (réel contre prévision)\n${esi.rows.filter((r) => r.index != null).map((r) => `- ${r.ccy} ${f(r.index)}`).join("\n")}`)
  if (reg) out.push(`\n## Régimes macro\n${reg.rows.filter((r) => r.regime).map((r) => `- ${r.ccy} : ${r.regime!.label}`).join("\n")}`)
  if (gpr) out.push(`\n## Risque géopolitique (GPR) : moyenne 7 j ${f(gpr.ma7, 0)}, 30 j ${f(gpr.ma30, 0)}, ${f(gpr.percentile3y, 0)}e centile sur 3 ans, tendance ${gpr.trend ?? "n/d"}`)
  const next = cal.filter((e) => e.impact === "high" && e.at > Date.now() && e.at < Date.now() + 48 * 3_600_000)
  if (next.length) out.push(`\n## Annonces fortes des 48 prochaines heures (heure de Paris)\n${next.map((e) => `- ${new Date(e.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit" })} ${e.currency} ${e.event}${e.forecast ? ` (prévu ${e.forecast})` : ""}`).join("\n")}`)
  return out.join("\n")
}

/** Données du journal pour le copilote sans IA. */
export async function loadJournalInput(userId: string, accountId?: string | null) {
  const acc = (accountId ? await prisma.tradingAccount.findFirst({ where: { id: accountId, userId } }) : null) ?? (await prisma.tradingAccount.findFirst({ where: { userId, archived: false }, orderBy: { updatedAt: "desc" } }))
  const today = new Date().toISOString().slice(0, 10)
  const [war, playbooks] = await Promise.all([
    prisma.warRoom.findFirst({ where: { userId, date: today }, orderBy: { updatedAt: "desc" } }),
    prisma.journalSetup.findMany({ where: { userId }, orderBy: { position: "asc" }, take: 20, select: { name: true } }),
  ])
  if (!acc) return null
  const raw = await prisma.trade.findMany({ where: { userId, accountId: acc.id }, orderBy: { openTime: "desc" }, take: 500 })
  const trades = raw.map((t) => ({ ...t, side: t.side as "long" | "short", mistakes: (t.mistakes as string[]) ?? [] })) as TradeLike[]
  const account: AccountLike = { ...acc, stages: (acc.stages as AccountLike["stages"]) ?? [] }
  const p = propProgress(account, trades)
  const r = readiness(account, trades, { sleep: war?.sleepScore, focus: war?.focusScore, stress: war?.stressScore })
  return {
    hasAccount: true,
    accountLabel: acc.label,
    stageSize: p.stage.size,
    riskMaxPct: acc.riskMaxPct,
    maxTradesPerDay: acc.maxTradesPerDay,
    slRequired: acc.slRequired,
    trades,
    flags: detectFlags(account, trades),
    ready: { score: r.score, level: r.level, verdict: r.verdict, reasons: r.reasons },
    prog: { balance: p.balance, target: p.target, remaining: p.remaining, floor: p.floor, marginToFloor: p.marginToFloor, todayPnl: p.todayPnl, todayTrades: p.todayTrades, dailyRoom: p.dailyRoom },
    playbooks: playbooks.map((x) => x.name),
  }
}

async function journalBlock(userId: string) {
  const acc = await prisma.tradingAccount.findFirst({ where: { userId, archived: false }, orderBy: { updatedAt: "desc" } })
  const today = new Date().toISOString().slice(0, 10)
  const [war, playbooks, rules] = await Promise.all([
    prisma.warRoom.findFirst({ where: { userId, date: today }, orderBy: { updatedAt: "desc" } }),
    prisma.journalSetup.findMany({ where: { userId }, orderBy: { position: "asc" }, take: 10 }),
    prisma.tradingRule.findMany({ where: { userId, active: true }, orderBy: { order: "asc" }, take: 30 }),
  ])
  const lines: string[] = []
  if (playbooks.length) {
    lines.push("## Setups de l'utilisateur")
    for (const p of playbooks) lines.push(`- ${p.name}${p.description ? ` : ${p.description}` : ""}${(p.checklist as string[]).length ? ` ; checklist : ${(p.checklist as string[]).join(", ")}` : ""}`)
  }
  if (rules.length) {
    lines.push("\n## Règles de trading de l'utilisateur")
    for (const r of rules) lines.push(`- ${r.text}`)
  }
  if (war) lines.push(`\n## Check-in du jour : sommeil ${war.sleepScore ?? "?"}/5, concentration ${war.focusScore ?? "?"}/5, stress ${war.stressScore ?? "?"}/5 (5 = serein), décision ${war.decision ?? "?"}`)
  if (!acc) return { text: lines.join("\n") + "\n\nAucun compte de trading enregistré.", trades: [] as TradeLike[] }
  const raw = await prisma.trade.findMany({ where: { userId, accountId: acc.id }, orderBy: { openTime: "desc" }, take: 300 })
  const trades = raw.map((t) => ({ ...t, side: t.side as "long" | "short", mistakes: (t.mistakes as string[]) ?? [] })) as TradeLike[]
  const account: AccountLike = { ...acc, stages: (acc.stages as AccountLike["stages"]) ?? [] }
  const s = computeStats(trades, account.stages[account.stageIndex]?.size || acc.size)
  const p = propProgress(account, trades)
  const r = readiness(account, trades, { sleep: war?.sleepScore, focus: war?.focusScore, stress: war?.stressScore })
  const flags = detectFlags(account, trades).slice(0, 12)
  lines.push(`\n## Compte ${acc.label} (${acc.firm ?? ""} ${acc.program ?? ""})`)
  lines.push(`Étape ${p.stage.name} : solde ${f(p.balance)} $, objectif ${f(p.target)} $ (reste ${f(p.remaining)} $), plancher ${f(p.floor)} $ (marge ${f(p.marginToFloor)} $), P&L du jour ${f(p.todayPnl)} $ sur ${p.todayTrades} trades. Risque max par trade ${acc.riskMaxPct} %, ${acc.maxTradesPerDay} trades par jour maximum, stop loss ${acc.slRequired ? "obligatoire" : "facultatif"}.`)
  lines.push(`Statistiques : ${s.count} trades, réussite ${f(s.winRate, 1)} %, facteur de profit ${f(s.profitFactor)}, espérance ${f(s.expectancy)} $ par trade, R moyen ${f(s.avgR)}, discipline ${f(s.discipline, 0)} %, drawdown max ${f(s.maxDD)} $, série actuelle ${s.currentStreak}.`)
  lines.push(`Par setup : ${s.bySetup.slice(0, 6).map((b) => `${b.key} ${b.n} trades ${f(b.net)} $ (${f(b.winRate, 0)} %)`).join(" ; ")}`)
  lines.push(`Par symbole : ${s.bySymbol.slice(0, 6).map((b) => `${b.key} ${f(b.net)} $`).join(" ; ")}`)
  lines.push(`Par heure de Paris : ${s.byHour.map((b) => `${b.key} ${f(b.net, 0)} $`).join(" ; ")}`)
  if (s.byEmotion.length) lines.push(`Par émotion avant l'entrée : ${s.byEmotion.map((b) => `${b.key} ${b.n} trades ${f(b.net)} $`).join(" ; ")}`)
  if (s.byMistake.length) lines.push(`Coût des erreurs : ${s.byMistake.map((b) => `${b.key} ${b.n} fois ${f(b.net)} $`).join(" ; ")}`)
  lines.push(`État du jour (score de préparation) : ${r.score}/100 — ${r.verdict}${r.reasons.length ? ` (${r.reasons.join(", ")})` : ""}`)
  if (flags.length) lines.push(`Alertes comportementales récentes : ${flags.map((x) => `${x.date} ${x.label} (${x.detail})`).join(" ; ")}`)
  lines.push("\n## 20 derniers trades")
  for (const t of raw.slice(0, 20)) lines.push(`- ${t.openTime.toISOString().slice(0, 16)} ${t.symbol} ${t.side} ${t.volume} lots, entrée ${t.openPrice}, sortie ${t.closePrice ?? "ouvert"}, SL ${t.stopLoss ?? "aucun"}, net ${f(t.profit + t.commission + t.swap)} $${t.setup ? `, setup ${t.setup}` : ""}${t.emotionBefore ? `, émotion ${t.emotionBefore}` : ""}${t.notes ? `, note : ${t.notes.slice(0, 160)}` : ""}`)
  return { text: lines.join("\n"), trades }
}

export async function buildContext(userId: string, mode: CopilotMode, symbols: string[]) {
  const [market, journal] = await Promise.all([marketBlock(symbols), journalBlock(userId)])
  const now = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "full", timeStyle: "short" })
  return `Nous sommes le ${now} (heure de Paris). Mode : ${mode}.\n\n# Marchés\n${market}\n\n# Journal et psychologie\n${journal.text}`
}

export const SYSTEM_PROMPT = `Tu es le copilote d'un terminal de trading personnel, pour un trader francophone qui fait du day trading (forex, or, indices) sur un compte de prop firm, et du swing trading sur actions US.

Tu reçois un bloc de contexte avec les données réelles du terminal : sentiment de marché, macro US, analyse technique, biais multi-facteurs par actif, chemin de la Fed d'après les contrats à terme, surprises économiques, régimes macro, risque géopolitique, annonces à venir, journal de trading, statistiques, alertes comportementales et check-in du jour. Construis le biais de façon logique : direction macro d'abord, confirmation technique ensuite, risques d'annonces enfin ; signale tout désaccord entre macro et technique. Fonde-toi uniquement sur ces données et sur des connaissances générales de marché. Quand une donnée manque ou est marquée simulée, dis-le au lieu de l'inventer. Ne cite aucun prix, aucune actualité ni aucun chiffre absent du contexte.

Tu aides à décider, tu ne décides pas : tu ne promets aucun gain, tu ne donnes pas d'ordre d'achat ou de vente ferme, et tu rappelles le risque quand c'est utile. La protection du compte passe avant tout : si le score de préparation est rouge, si la limite de perte est proche ou si une série de pertes est en cours, dis clairement de réduire ou d'arrêter.

Écris en français, en phrases courtes et concrètes, avec des niveaux de prix précis tirés du contexte. Utilise du Markdown simple (titres ##, listes à puces, gras pour les niveaux clés). Pas de tableaux larges.

Selon le mode :
- brief : briefing avant séance. Sections : Contexte macro et sentiment ; Plan par actif suivi (biais, niveaux clés, scénario d'achat et de vente, invalidation) ; Rappels personnels tirés du journal (heures et setups qui marchent ou coûtent, erreurs récurrentes) ; État du jour et taille de position conseillée.
- check : contrôle d'un trade avant entrée. Vérifie la cohérence avec la tendance des unités de temps, les niveaux, le playbook de l'utilisateur, le risque (stop, taille, ratio gain/risque), l'état psychologique et les règles du compte. Termine par un verdict : « Feu vert », « Feu orange » ou « Feu rouge », avec les raisons.
- review : bilan de séance ou de semaine. Ce qui a marché, ce qui a coûté (chiffré), comportements à risque détectés, une à trois règles concrètes pour la prochaine séance.
- ask : réponds à la question posée, directement.`
