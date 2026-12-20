/**
 * Copilote sans IA : briefing, contrôle de trade et bilan calculés par règles à partir des données du terminal.
 * Module pur (aucun accès réseau ni base) pour pouvoir le tester.
 */
import type { TechSummary } from "./indicators"
import { computeStats, localParts, NEGATIVE_EMOTIONS, netOf, type Flag, type TradeLike } from "./journal-calc"

export type TechInput = {
  symbol: string
  decimals: number
  demo: boolean
  summary: TechSummary | null
  weekly: { rating: string; trend: string } | null
  pivot: { P: number; R1: number; S1: number; R2: number; S2: number } | null
}
export type CalEvent = { date: string; time: string; event: string; currency: string; impact: "high" | "medium" | "low"; forecast: string | null; previous: string | null }
export type JournalInput = {
  hasAccount: boolean
  accountLabel: string
  stageSize: number
  riskMaxPct: number
  maxTradesPerDay: number
  slRequired: boolean
  trades: TradeLike[]
  flags: Flag[]
  ready: { score: number; level: string; verdict: string; reasons: string[] }
  prog: { balance: number; target: number | null; remaining: number | null; floor: number; marginToFloor: number; todayPnl: number; todayTrades: number; dailyRoom: number | null }
  playbooks: string[]
}
export type TradeInput = { symbol: string; side: "long" | "short"; entry: number; stop?: number | null; target?: number | null; setup?: string | null; reason?: string | null; emotion?: string | null }
export type MarketInput = { riskRegime: string | null; riskScore: number | null; macroRegime: { name: string; text: string; favors: string[]; avoid: string[] } | null; extra?: string[] }
/** Contexte macro et géopolitique ajouté au contrôle de trade (facultatif). */
export type MacroContext = {
  geo?: { label: string; ratio: number; level: string; assets: { symbol: string; dir: string; why: string }[] }[]
  fx?: { label: string; score: number } | null
  sentiment?: { score: number; label: string } | null
  meetings?: { cb: string; ccy: string; at: number }[]
}

const n = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "n/d" : v.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }))
const usd = (v: number | null | undefined) => `${n(v, 2)} $`

/** Devises dont les annonces font bouger un symbole. */
export function currenciesOf(symbol: string): string[] {
  const s = symbol.toUpperCase()
  const fx = /^([A-Z]{3})([A-Z]{3})$/.exec(s)
  const known: Record<string, string[]> = {
    XAUUSD: ["USD"], XAGUSD: ["USD"], USOIL: ["USD"], UKOIL: ["USD"], NATGAS: ["USD"], COPPER: ["USD", "CNY"],
    GER40: ["EUR"], FRA40: ["EUR"], UK100: ["GBP"], JP225: ["JPY"], DXY: ["USD"],
  }
  if (known[s]) return known[s]
  if (fx && !["BTC", "ETH", "SOL"].includes(fx[1])) return [fx[1], fx[2]]
  return ["USD"]
}

/** Annonces à fort impact pour ces devises dans les `hours` prochaines heures, avec le délai en minutes. */
export function upcomingNews(events: CalEvent[], currencies: string[], now: number, hours = 24) {
  return events
    .filter((e) => e.impact === "high" && currencies.includes(e.currency))
    .map((e) => ({ ...e, at: Date.parse(`${e.date}T${e.time || "00:00"}:00Z`) }))
    .filter((e) => Number.isFinite(e.at) && e.at >= now - 5 * 60_000 && e.at <= now + hours * 3_600_000)
    .sort((a, b) => a.at - b.at)
    .map((e) => ({ ...e, inMin: Math.round((e.at - now) / 60_000) }))
}

const paris = (ms: number) => new Date(ms).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" })

/** Valeur d'un point de prix pour 1 lot standard, en dollars, quand elle se déduit du symbole. */
export function usdPerPointPerLot(symbol: string, price: number): number | null {
  const s = symbol.toUpperCase()
  if (s === "XAUUSD") return 100
  if (s === "XAGUSD") return 5000
  const fx = /^([A-Z]{3})([A-Z]{3})$/.exec(s)
  if (!fx || ["BTC", "ETH", "SOL"].includes(fx[1])) return null
  if (fx[2] === "USD") return 100_000
  if (fx[1] === "USD") return 100_000 / price
  return null
}

export type Check = { level: "ok" | "warn" | "block"; title: string; text: string }

/** Contrôle d'un trade avant entrée : liste de vérifications et verdict. */
export function checkTrade(t: TradeInput, tech: TechInput | null, j: JournalInput | null, events: CalEvent[], now = Date.now(), macro: MacroContext = {}) {
  const out: Check[] = []
  const add = (level: Check["level"], title: string, text: string) => out.push({ level, title, text })
  const long = t.side === "long"
  const dec = tech?.decimals ?? 5
  const p = (v: number | null | undefined) => n(v, dec)
  const s = tech?.summary ?? null
  const atr = s?.levels.atr ?? null

  // Stop et objectif
  const dist = t.stop != null ? Math.abs(t.entry - t.stop) : null
  if (t.stop == null) add(j?.slRequired ? "block" : "warn", "Pas de stop", j?.slRequired ? "Ton compte impose un stop loss : sans stop, ce trade enfreint les règles." : "Sans stop, la perte n'est pas limitée. Place-le avant d'entrer.")
  else if ((long && t.stop >= t.entry) || (!long && t.stop <= t.entry)) add("block", "Stop du mauvais côté", `Pour un${long ? " achat" : "e vente"}, le stop doit être ${long ? "sous" : "au-dessus de"} l'entrée.`)
  if (t.target != null && ((long && t.target <= t.entry) || (!long && t.target >= t.entry))) add("block", "Objectif du mauvais côté", `L'objectif doit être ${long ? "au-dessus de" : "sous"} l'entrée.`)
  const rr = dist && t.target != null ? Math.abs(t.target - t.entry) / dist : null
  if (t.target == null) add("warn", "Pas d'objectif", "Sans objectif, impossible de mesurer le gain espéré face au risque.")
  else if (rr != null) {
    if (rr < 1) add("block", `Gain / risque de ${n(rr)} R`, "Tu risques plus que tu ne peux gagner : il faudrait plus de 50 % de réussite juste pour être à l'équilibre.")
    else if (rr < 1.5) add("warn", `Gain / risque de ${n(rr)} R`, "Ratio faible : vise au moins 1,5 à 2 R, ou attends une meilleure entrée.")
    else add("ok", `Gain / risque de ${n(rr)} R`, rr >= 2 ? "Bon ratio." : "Ratio correct.")
  }

  // Stop face à la volatilité
  if (dist && atr) {
    const k = dist / atr
    if (k < 0.15) add("warn", "Stop très serré", `${n(k)} ATR journalier : le bruit normal du marché peut te sortir. ATR = ${p(atr)}.`)
    else if (k > 2) add("warn", "Stop très large", `${n(k)} ATR journalier : la taille de position devra être petite pour respecter ton risque.`)
    else add("ok", "Stop cohérent avec la volatilité", `${n(k)} ATR journalier (ATR = ${p(atr)}).`)
  }

  // Taille et risque autorisé
  if (j?.hasAccount) {
    const budget = (j.stageSize * j.riskMaxPct) / 100
    const factor = j.ready.level === "green" ? 1 : j.ready.level === "yellow" ? 0.5 : 0
    const allowed = Math.min(budget * factor, j.prog.dailyRoom ?? Infinity, j.prog.marginToFloor)
    const ppl = usdPerPointPerLot(t.symbol, t.entry)
    const lots = dist && ppl && allowed > 0 ? Math.floor((allowed / (dist * ppl)) * 100 + 1e-6) / 100 : null
    if (allowed <= 0) add("block", "Plus de risque disponible", "Ton état du jour ou tes limites de perte ne laissent plus de place pour un trade.")
    else add(factor < 1 ? "warn" : "ok", `Risque maximum : ${usd(allowed)}`, `${factor < 1 ? "Moitié de ta limite habituelle vu ton état du jour. " : ""}Limite du compte : ${n(j.riskMaxPct, 1)} % soit ${usd(budget)}.${lots != null ? ` Taille maximale : **${n(lots)} lot${lots >= 2 ? "s" : ""}**.` : " Calcule la taille avec SIZE."}`)
    if (j.prog.todayTrades >= j.maxTradesPerDay) add("block", "Nombre de trades du jour atteint", `${j.prog.todayTrades} trades sur ${j.maxTradesPerDay} autorisés.`)
  }

  // Tendance et momentum
  if (s && !tech?.demo) {
    const dUp = s.trend === "Haussière", dDown = s.trend === "Baissière"
    const wUp = tech?.weekly?.trend === "Haussière", wDown = tech?.weekly?.trend === "Baissière"
    const withD = long ? dUp : dDown, againstD = long ? dDown : dUp
    const withW = long ? wUp : wDown, againstW = long ? wDown : wUp
    if (withD && withW) add("ok", "Dans le sens de la tendance", `Journalier et hebdomadaire ${long ? "haussiers" : "baissiers"}.`)
    else if (againstD && againstW) add("warn", "À contre-tendance", `Journalier et hebdomadaire ${long ? "baissiers" : "haussiers"} : trade de retournement, plus risqué. Réduis la taille et vise court.`)
    else if (againstD) add("warn", "Contre la tendance journalière", `Tendance journalière ${s.trend.toLowerCase()}.`)
    else add("ok", "Tendance", `Journalier ${s.trend.toLowerCase()}${tech?.weekly ? `, hebdomadaire ${tech.weekly.trend.toLowerCase()}` : ""}.`)
    if (s.rsi != null && long && s.rsi > 70) add("warn", `RSI à ${n(s.rsi, 0)}`, "Marché en surachat : tu achètes peut-être en haut d'un mouvement. Attends un repli.")
    if (s.rsi != null && !long && s.rsi < 30) add("warn", `RSI à ${n(s.rsi, 0)}`, "Marché en survente : tu vends peut-être en bas d'un mouvement. Attends un rebond.")
    const lvl = long ? s.levels.swingHigh : s.levels.swingLow
    if (atr && lvl != null) {
      const room = long ? lvl - t.entry : t.entry - lvl
      if (room > 0 && room < atr * 0.3) add("warn", long ? "Résistance juste au-dessus" : "Support juste en dessous", `${long ? "Plus haut" : "Plus bas"} des 20 dernières séances à ${p(lvl)}, à ${n(room / atr)} ATR de l'entrée.`)
      if (t.target != null && room > 0 && Math.abs(t.target - t.entry) > room) add("warn", "Objectif derrière un niveau", `L'objectif dépasse le ${long ? "plus haut" : "plus bas"} des 20 séances (${p(lvl)}) : le prix devra le casser.`)
    }
    const aligned = s.setups.filter((x) => x.side === t.side)
    if (aligned.length) add("ok", "Setup détecté par le terminal", aligned.map((x) => x.name).join(", ") + ".")
  } else if (tech?.demo) add("warn", "Données simulées", "Les cours de ce symbole sont simulés : l'analyse technique n'est pas fiable ici.")

  // Annonces économiques
  const news = upcomingNews(events, currenciesOf(t.symbol), now, 4)
  const near = news.find((e) => e.inMin <= 30)
  if (near) add("block", "Annonce majeure imminente", `${near.currency} ${near.event} à ${paris(near.at)} (${near.inMin <= 0 ? "maintenant" : `dans ${near.inMin} min`}). Les prop firms sanctionnent souvent le trading des news : attends la publication.`)
  else if (news.length) add("warn", "Annonce majeure dans les 4 heures", news.slice(0, 3).map((e) => `${e.currency} ${e.event} à ${paris(e.at)}`).join(" ; ") + ". Prévois de sortir ou de protéger avant.")
  else if (events.length) add("ok", "Pas d'annonce majeure", "Aucune annonce à fort impact dans les 4 heures sur ces devises.")

  // Banques centrales, fondamentaux, sentiment, géopolitique
  const ccys = currenciesOf(t.symbol)
  const meeting = (macro.meetings ?? []).find((m) => ccys.includes(m.ccy) && m.at > now && m.at - now < 48 * 3_600_000)
  if (meeting) add("warn", `Décision de la ${meeting.cb} sous 48 heures`, `Le ${new Date(meeting.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", hour: "2-digit", minute: "2-digit" })} : volatilité forte attendue, évite de garder la position pendant l'annonce.`)
  if (macro.fx) {
    const against = (long && macro.fx.score < -0.25) || (!long && macro.fx.score > 0.25)
    const withF = (long && macro.fx.score > 0.25) || (!long && macro.fx.score < -0.25)
    if (against) add("warn", "Contre les fondamentaux de la paire", `Score fondamental ${macro.fx.label.toLowerCase()} (${n(macro.fx.score)}) : écarts de taux et d'inflation jouent contre toi. Plutôt un trade court terme.`)
    else if (withF) add("ok", "Dans le sens des fondamentaux", `Score fondamental ${macro.fx.label.toLowerCase()} (${n(macro.fx.score)}).`)
  }
  if (macro.sentiment) {
    if (long && macro.sentiment.score >= 80) add("warn", `Avidité extrême (${macro.sentiment.score}/100)`, "Le marché est très euphorique : les achats tardifs se font souvent piéger. Réduis la taille.")
    if (!long && macro.sentiment.score <= 20) add("warn", `Peur extrême (${macro.sentiment.score}/100)`, "Le marché est en panique : les ventes tardives subissent souvent des rebonds violents.")
  }
  for (const g of macro.geo ?? []) {
    const a = g.assets.find((x) => x.symbol === t.symbol)
    if (a && g.ratio >= 1.2) add("warn", `Géopolitique : ${g.label}`, `${g.level} (×${n(g.ratio, 1)} sur 7 jours). Impact attendu sur ${t.symbol} : ${a.dir === "up" ? "hausse" : a.dir === "down" ? "baisse" : "incertain"} (${a.why}). Risque de gap ou de mouvement brutal.`)
  }

  // Psychologie et historique personnel
  if (j?.hasAccount) {
    if (j.ready.level === "red") add("block", `État du jour : ${j.ready.score}/100`, `${j.ready.verdict}.${j.ready.reasons.length ? ` ${j.ready.reasons.join(", ")}.` : ""}`)
    else if (j.ready.level === "yellow") add("warn", `État du jour : ${j.ready.score}/100`, `${j.ready.verdict}.${j.ready.reasons.length ? ` ${j.ready.reasons.join(", ")}.` : ""}`)
    else add("ok", `État du jour : ${j.ready.score}/100`, "Rien à signaler.")
    const st = computeStats(j.trades)
    if (st.currentStreak <= -3) add("warn", `${-st.currentStreak} pertes d'affilée`, "Fais une pause avant ce trade : les séries de pertes poussent à forcer.")
    const lastLoss = [...j.trades].filter((x) => x.closeTime && netOf(x) < 0).sort((a, b) => Date.parse(String(b.closeTime)) - Date.parse(String(a.closeTime)))[0]
    if (lastLoss && now - Date.parse(String(lastLoss.closeTime)) < 15 * 60_000) add("warn", "Perte il y a moins de 15 minutes", "Risque de trade de revanche : attends 15 minutes et relis ton plan.")
    const hour = String(localParts(new Date(now)).hour).padStart(2, "0") + " h"
    const hb = st.byHour.find((b) => b.key === hour)
    if (hb && hb.n >= 5 && hb.net < 0) add("warn", `Créneau de ${hour} perdant`, `${hb.n} trades à cette heure pour ${usd(hb.net)} (réussite ${n(hb.winRate, 0)} %).`)
    if (t.setup) {
      const sb = st.bySetup.find((b) => b.key.toLowerCase() === t.setup!.toLowerCase())
      if (sb && sb.n >= 5) add(sb.net < 0 ? "warn" : "ok", `Ton setup « ${sb.key} »`, `${sb.n} trades, ${usd(sb.net)}, réussite ${n(sb.winRate, 0)} %${sb.net < 0 ? " : il te coûte de l'argent jusqu'ici." : "."}`)
      else if (j.playbooks.length && !j.playbooks.some((x) => x.toLowerCase() === t.setup!.toLowerCase())) add("warn", "Setup hors playbook", `« ${t.setup} » ne fait pas partie de tes playbooks (${j.playbooks.slice(0, 4).join(", ")}).`)
    }
  }
  if (t.emotion && NEGATIVE_EMOTIONS.has(t.emotion)) add("warn", `Émotion : ${t.emotion}`, "Les trades pris dans cet état sont souvent impulsifs. Vérifie que c'est un setup de ton plan, pas une envie.")
  if (!t.reason?.trim()) add("warn", "Pas de raison écrite", "Écris en une phrase pourquoi tu prends ce trade : si tu n'y arrives pas, ne le prends pas.")

  const blocks = out.filter((c) => c.level === "block").length, warns = out.filter((c) => c.level === "warn").length
  const verdict = blocks ? "Feu rouge" : warns >= 3 ? "Feu orange" : warns ? "Feu orange" : "Feu vert"
  return { checks: out, verdict, rr, blocks, warns }
}

export function checkMarkdown(t: TradeInput, r: ReturnType<typeof checkTrade>) {
  const icon = { ok: "✅", warn: "⚠️", block: "⛔" }
  const order = { block: 0, warn: 1, ok: 2 }
  const lines = [`## ${r.verdict === "Feu vert" ? "🟢" : r.verdict === "Feu orange" ? "🟠" : "🔴"} ${r.verdict} · ${t.side === "long" ? "achat" : "vente"} ${t.symbol} à ${t.entry}`]
  lines.push(r.blocks ? `**${r.blocks} point${r.blocks > 1 ? "s" : ""} bloquant${r.blocks > 1 ? "s" : ""}** : ne prends pas ce trade tel quel.` : r.warns ? `**${r.warns} point${r.warns > 1 ? "s" : ""} d'attention** : trade possible si tu acceptes ces risques, idéalement avec une taille réduite.` : "Tout est conforme à ton plan et à tes règles.")
  lines.push("")
  for (const c of [...r.checks].sort((a, b) => order[a.level] - order[b.level])) lines.push(`- ${icon[c.level]} **${c.title}** : ${c.text}`)
  return lines.join("\n")
}

/** Briefing avant séance. */
export function briefMarkdown(market: MarketInput, techs: TechInput[], j: JournalInput | null, events: CalEvent[], now = Date.now()) {
  const L: string[] = []
  L.push("## Contexte")
  if (market.riskRegime) L.push(`- Sentiment : **${market.riskRegime}**${market.riskScore != null ? ` (score ${n(market.riskScore)})` : ""}.`)
  if (market.macroRegime) L.push(`- Régime macro US : **${market.macroRegime.name}**. ${market.macroRegime.text} Favorise : ${market.macroRegime.favors.join(", ")}.`)
  const today = upcomingNews(events, ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNY"], now, 24)
  if (today.length) L.push(`- Annonces majeures des 24 prochaines heures : ${today.slice(0, 8).map((e) => `**${paris(e.at)}** ${e.currency} ${e.event}`).join(" ; ")}. Pas de nouvelle position 30 minutes avant.`)
  else if (events.length) L.push("- Aucune annonce majeure dans les 24 prochaines heures.")
  for (const x of market.extra ?? []) L.push(`- ${x}`)

  L.push("", "## Plan par actif")
  for (const t of techs) {
    const s = t.summary
    if (!s) { L.push(`### ${t.symbol}`, "Données indisponibles."); continue }
    const p = (v: number | null | undefined) => n(v, t.decimals)
    L.push(`### ${t.symbol} · ${p(s.price)} · ${s.rating}${t.demo ? " (données simulées)" : ""}`)
    const bias = s.score > 0.25 ? "acheteur" : s.score < -0.25 ? "vendeur" : "neutre"
    L.push(`- Biais **${bias}** : tendance journalière ${s.trend.toLowerCase()}${t.weekly ? `, hebdomadaire ${t.weekly.trend.toLowerCase()} (${t.weekly.rating})` : ""}, RSI ${n(s.rsi, 0)}, ADX ${n(s.adx, 0)}${s.adx != null ? (s.adx >= 25 ? " (marché directionnel)" : " (marché sans direction nette)") : ""}.`)
    const lv = [`plus haut 20 j **${p(s.levels.swingHigh)}**`, `plus bas 20 j **${p(s.levels.swingLow)}**`, `MM20 ${p(s.levels.sma20)}`, `MM50 ${p(s.levels.sma50)}`, `MM200 ${p(s.levels.sma200)}`]
    if (t.pivot) lv.push(`pivot ${p(t.pivot.P)} (R1 ${p(t.pivot.R1)}, S1 ${p(t.pivot.S1)})`)
    L.push(`- Niveaux : ${lv.join(" · ")}. ATR ${p(s.levels.atr)} (${n(s.levels.atrPct)} %).`)
    if (bias !== "vendeur") L.push(`- Scénario achat : repli vers ${p(s.levels.sma20)} tenu, ou cassure de ${p(s.levels.swingHigh)} ; invalidation sous ${p(s.levels.stopLong)}.`)
    if (bias !== "acheteur") L.push(`- Scénario vente : rejet sous ${p(s.levels.sma20)}, ou cassure de ${p(s.levels.swingLow)} ; invalidation au-dessus de ${p(s.levels.stopShort)}.`)
    if (s.setups.length) L.push(`- Setups détectés : ${s.setups.map((x) => `${x.name} (${x.side === "long" ? "achat" : "vente"})`).join(", ")}.`)
    const nw = upcomingNews(events, currenciesOf(t.symbol), now, 24)
    if (nw.length) L.push(`- Attention : ${nw.slice(0, 3).map((e) => `${e.currency} ${e.event} à ${paris(e.at)}`).join(" ; ")}.`)
  }

  if (j?.hasAccount) {
    const st = computeStats(j.trades)
    const at = L.length
    L.push("", "## Rappels tirés de ton journal")
    const pick = <T extends { n: number; net: number }>(rows: T[], min = 3) => rows.filter((r) => r.n >= min)
    const hours = pick(st.byHour)
    const bestH = hours.filter((b) => b.net > 0).sort((a, b) => b.net - a.net)[0]
    const worstH = hours.filter((b) => b.net < 0).sort((a, b) => a.net - b.net)[0]
    if (bestH) L.push(`- Meilleur créneau : **${bestH.key}** (${usd(bestH.net)}, réussite ${n(bestH.winRate, 0)} %).`)
    if (worstH) L.push(`- Créneau qui te coûte : **${worstH.key}** (${usd(worstH.net)}), à éviter.`)
    const setups = pick(st.bySetup).filter((b) => b.key !== "Sans setup")
    const bestS = setups.filter((b) => b.net > 0).sort((a, b) => b.net - a.net)[0]
    const worstS = setups.filter((b) => b.net < 0).sort((a, b) => a.net - b.net)[0]
    if (bestS) L.push(`- Setup le plus rentable : **${bestS.key}** (${usd(bestS.net)}).`)
    if (worstS) L.push(`- Setup qui te coûte : **${worstS.key}** (${usd(worstS.net)}).`)
    if (!st.bySetup.some((b) => b.key !== "Sans setup") && j.trades.length) L.push("- Aucun setup renseigné : note le setup de chaque trade pour savoir lequel te rapporte.")
    if (st.byMistake[0]?.net < 0) L.push(`- Erreur la plus chère : **${st.byMistake[0].key}** (${st.byMistake[0].n} fois, ${usd(st.byMistake[0].net)}).`)
    const em = st.byEmotion.filter((b) => b.net < 0).sort((a, b) => a.net - b.net)[0]
    if (em) L.push(`- Émotion qui te coûte le plus : **${em.key}** (${usd(em.net)}).`)
    const noSl = j.trades.filter((t) => !t.stopLoss).length
    if (noSl) L.push(`- ${noSl} trade${noSl > 1 ? "s" : ""} sans stop renseigné dans ton journal.`)
    if (L.length === at + 2) L.splice(at, 2)

    L.push("", "## État du jour et taille")
    L.push(`- Score de préparation : **${j.ready.score}/100**, ${j.ready.verdict.toLowerCase()}.${j.ready.reasons.length ? ` (${j.ready.reasons.join(", ")})` : ""}`)
    const factor = j.ready.level === "green" ? 1 : j.ready.level === "yellow" ? 0.5 : 0
    L.push(`- Risque par trade conseillé : **${usd((j.stageSize * j.riskMaxPct * factor) / 100)}** (${n(j.riskMaxPct * factor, 1)} % du compte), ${j.maxTradesPerDay} trades maximum.`)
    L.push(`- Compte ${j.accountLabel} : solde ${usd(j.prog.balance)}${j.prog.remaining != null ? `, reste ${usd(j.prog.remaining)} pour l'objectif` : ""}, marge avant le plancher ${usd(j.prog.marginToFloor)}${j.prog.dailyRoom != null ? `, perte encore possible aujourd'hui ${usd(j.prog.dailyRoom)}` : ""}.`)
  }
  return L.join("\n")
}

/** Bilan de la dernière séance et des 7 derniers jours. */
export function reviewMarkdown(j: JournalInput | null, now = Date.now()) {
  if (!j?.hasAccount || !j.trades.length) return "## Bilan\nAucun trade dans le journal : importe tes trades dans le journal (/journal) pour obtenir un bilan."
  const closed = j.trades.filter((t) => t.closeTime)
  const dayOf = (t: TradeLike) => localParts(String(t.closeTime)).date
  const lastDay = closed.map(dayOf).sort().at(-1)!
  const weekStart = new Date(now - 7 * 86_400_000).toISOString().slice(0, 10)
  const L: string[] = []
  const block = (title: string, ts: TradeLike[], from: string, to?: string) => {
    const st = computeStats(ts)
    const fl = j.flags.filter((f) => f.date >= from && (!to || f.date <= to))
    L.push(`## ${title}`)
    if (!st.count) { L.push("Aucun trade.", ""); return }
    L.push(`- **${usd(st.net)}** sur ${st.count} trades, réussite ${n(st.winRate, 0)} %${st.totalR != null ? `, ${n(st.totalR)} R au total` : ""}, facteur de profit ${st.profitFactor === Infinity ? "∞" : n(st.profitFactor)}.`)
    const sorted = [...ts].sort((a, b) => netOf(b) - netOf(a))
    L.push(`- Meilleur trade : ${sorted[0].symbol} ${usd(netOf(sorted[0]))}. Pire : ${sorted.at(-1)!.symbol} ${usd(netOf(sorted.at(-1)!))}.`)
    if (st.byMistake.length) L.push(`- Erreurs : ${st.byMistake.map((m) => `${m.key} ${m.n} fois (${usd(m.net)})`).join(" ; ")}.`)
    if (fl.length) L.push(`- Comportements à risque : ${[...new Set(fl.map((f) => f.label))].map((l) => `${l} (${fl.filter((f) => f.label === l).length})`).join(", ")}.`)
    L.push(`- Discipline : ${n(st.discipline, 0)} % des trades avec stop, plan suivi et sans erreur.`, "")
  }
  block(`Dernière séance (${lastDay})`, closed.filter((t) => dayOf(t) === lastDay), lastDay, lastDay)
  block("7 derniers jours", closed.filter((t) => dayOf(t) >= weekStart), weekStart)

  const st = computeStats(closed.filter((t) => dayOf(t) >= weekStart))
  const fl = j.flags.filter((f) => f.date >= weekStart)
  const rules: string[] = []
  const has = (k: string) => fl.some((f) => f.kind === k)
  if (has("revenge")) rules.push("Après une perte, pause obligatoire de 30 minutes avant le trade suivant.")
  if (has("overtrading")) rules.push(`Maximum ${j.maxTradesPerDay} trades par jour : au-delà, ferme la plateforme.`)
  if (has("no_sl") || j.trades.some((t) => !t.stopLoss)) rules.push("Stop posé dans la plateforme avant de valider l'ordre, sans exception.")
  if (has("oversize")) rules.push(`Taille calculée avec SIZE avant chaque trade, risque plafonné à ${n(j.riskMaxPct, 1)} %.`)
  if (has("loss_streak")) rules.push("Après 3 pertes d'affilée, arrêt pour la journée.")
  if (has("after_limit")) rules.push("Limite de perte du jour atteinte = plateforme fermée, même pour « se refaire ».")
  const worstHour = st.byHour.filter((b) => b.n >= 3 && b.net < 0).sort((a, b) => a.net - b.net)[0]
  if (worstHour) rules.push(`Ne plus trader le créneau de ${worstHour.key} (${usd(worstHour.net)} cette semaine).`)
  const worstSetup = st.bySetup.filter((b) => b.n >= 3 && b.net < 0).sort((a, b) => a.net - b.net)[0]
  if (worstSetup && worstSetup.key !== "Sans setup") rules.push(`Mettre en pause le setup « ${worstSetup.key} » (${usd(worstSetup.net)}).`)
  if (st.bySetup.some((b) => b.key === "Sans setup")) rules.push("Renseigner le setup de chaque trade dans le journal pour savoir ce qui marche.")
  L.push("## Règles pour la prochaine séance")
  L.push(...(rules.length ? rules.slice(0, 3).map((r, i) => `${i + 1}. ${r}`) : ["1. Rien à corriger de particulier : garde le même plan et la même taille."]))
  return L.join("\n")
}
