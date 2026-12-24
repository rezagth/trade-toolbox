import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { getSessionUserId } from "@/lib/auth"
import { MISTAKES, parseCsv, parsePaste, parseTradeLocker, PROGRAMS, SANS_NUMERO } from "@/lib/terminal/journal-calc"
import { htmlRows, matchSetup, missingFields, parseAtlasExport, parseMt5Report, type ImportedTrade, type ServerTz } from "@/lib/terminal/atlas"

export const dynamic = "force-dynamic"

/** GET : comptes, trades du compte choisi, revues et check-ins du War Room récents. */
export async function GET(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const accountId = new URL(req.url).searchParams.get("account")
  const accounts = await prisma.tradingAccount.findMany({ where: { userId, archived: false }, orderBy: { createdAt: "asc" } })
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0] ?? null
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10)
  const [trades, reviews, warRoom, setups] = await Promise.all([
    account ? prisma.trade.findMany({ where: { userId, accountId: account.id }, orderBy: { openTime: "desc" }, take: 5000 }) : [],
    prisma.journalReview.findMany({ where: { userId, date: { gte: since } }, orderBy: { date: "desc" } }),
    prisma.warRoom.findMany({ where: { userId, date: { gte: since } }, orderBy: { date: "desc" }, select: { date: true, session: true, sleepScore: true, focusScore: true, stressScore: true, decision: true } }),
    prisma.journalSetup.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
  ])
  const [rules, oldPlaybooks, oldNotes, dayReviews] = await Promise.all([
    prisma.tradingRule.findMany({ where: { userId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    prisma.playbook.findMany({ where: { userId, deletedAt: null }, select: { name: true } }),
    prisma.dailyNote.findMany({ where: { userId }, select: { date: true } }),
    prisma.journalReview.findMany({ where: { userId, kind: "day", OR: [{ recap: { not: null } }, { fix: { not: null } }] }, select: { date: true } }),
  ])
  // Données des anciens outils pas encore reprises dans le terminal
  const setupNames = new Set(setups.map((s) => s.name))
  const reviewed = new Set(dayReviews.map((r) => r.date))
  const legacyPlaybooks = oldPlaybooks.filter((p) => !setupNames.has(p.name.trim().slice(0, 60))).length
  const legacyNotes = oldNotes.filter((n) => !reviewed.has(n.date)).length
  return NextResponse.json({ accounts, accountId: account?.id ?? null, trades, reviews, warRoom, setups, rules, legacy: { playbooks: legacyPlaybooks, notes: legacyNotes }, programs: PROGRAMS, mistakes: MISTAKES })
}

const Stage = z.object({ name: z.string().min(1).max(60), size: z.number().nonnegative(), target: z.number().min(0).max(100) })
const AccountInput = z.object({
  id: z.string().optional(),
  login: z.string().trim().max(40).default(""),
  label: z.string().trim().min(1).max(80),
  firm: z.string().max(40).nullish(),
  program: z.string().max(40).nullish(),
  currency: z.string().max(5).default("USD"),
  size: z.number().positive(),
  stageIndex: z.number().int().min(0).default(0),
  stages: z.array(Stage).max(10).default([]),
  stageFrom: z.string().max(30).nullish(),
  maxLossPct: z.number().positive().max(100),
  dailyLossPct: z.number().positive().max(100).nullish(),
  riskMaxPct: z.number().min(0).max(100),
  maxTradesPerDay: z.number().int().min(1).max(100),
  slRequired: z.boolean(),
})
const TradePatch = z.object({
  id: z.string(),
  stopLoss: z.number().positive().nullish(),
  takeProfit: z.number().positive().nullish(),
  setup: z.string().max(60).nullish(),
  style: z.enum(["day", "swing"]).nullish(),
  emotionBefore: z.string().max(30).nullish(),
  emotionAfter: z.string().max(30).nullish(),
  confidence: z.number().int().min(1).max(5).nullish(),
  planFollowed: z.boolean().nullish(),
  mistakes: z.array(z.string().max(30)).max(10).optional(),
  checklist: z.array(z.string().max(120)).max(20).optional(),
  tags: z.string().max(200).nullish(),
  notes: z.string().max(10000).nullish(),
  htfBias: z.enum(["aligned", "counter", "neutral"]).nullish(),
  orderFlow: z.enum(["confirmed", "none", "against"]).nullish(),
  grade: z.enum(["A+", "A", "B", "C"]).nullish(),
})
const ManualTrade = z.object({
  accountId: z.string(),
  symbol: z.string().trim().min(1).max(20),
  side: z.enum(["long", "short"]),
  volume: z.number().positive(),
  openPrice: z.number().positive(),
  closePrice: z.number().positive().nullish(),
  openTime: z.string(),
  closeTime: z.string().nullish(),
  stopLoss: z.number().positive().nullish(),
  takeProfit: z.number().positive().nullish(),
  commission: z.number().default(0),
  swap: z.number().default(0),
  profit: z.number().default(0),
  // Annotations facultatives saisies avec le trade (journal à part)
  setup: z.string().max(60).nullish(),
  style: z.enum(["day", "swing"]).nullish(),
  emotionBefore: z.string().max(30).nullish(),
  mistakes: z.array(z.string().max(30)).max(10).optional(),
  notes: z.string().max(10000).nullish(),
  htfBias: z.enum(["aligned", "counter", "neutral"]).nullish(),
  orderFlow: z.enum(["confirmed", "none", "against"]).nullish(),
  grade: z.enum(["A+", "A", "B", "C"]).nullish(),
})
const Review = z.object({
  kind: z.enum(["day", "week"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plan: z.string().max(10000).nullish(),
  recap: z.string().max(10000).nullish(),
  good: z.string().max(10000).nullish(),
  fix: z.string().max(10000).nullish(),
  mood: z.number().int().min(1).max(5).nullish(),
})

const SetupInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(60),
  code: z.string().trim().max(12).nullish(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  description: z.string().max(600).nullish(),
  checklist: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
})
const TzInput = z.union([z.literal("paris"), z.literal("ny"), z.number().min(-12).max(14)]).default("ny")

/** Ajoute les trades absents (reconnus par leur ticket) et classe ceux qui n'ont pas de setup grâce au code du commentaire. */
async function addTrades(userId: string, accountId: string, list: (ImportedTrade & { setup?: string | null })[]) {
  const setups = await prisma.journalSetup.findMany({ where: { userId } })
  const known = await prisma.trade.findMany({ where: { accountId }, select: { id: true, ticket: true, stopLoss: true, takeProfit: true, closePrice: true, comment: true } })
  const existing = new Set(known.map((t) => t.ticket))
  const fresh = list.filter((t) => !existing.has(t.ticket) && Number.isFinite(t.openPrice) && Number.isFinite(t.profit))
  // Trades déjà présents : un import plus complet (rapport MT5 avec S/L, par exemple) remplit les cases vides
  const byTicket = new Map(known.map((t) => [t.ticket, t]))
  let completed = 0
  for (const t of list) {
    const cur = byTicket.get(t.ticket)
    if (!cur) continue
    const patch = missingFields(cur, t)
    if (Object.keys(patch).length) { await prisma.trade.update({ where: { id: cur.id }, data: patch }); completed++ }
  }
  if (fresh.length) await prisma.trade.createMany({
    data: fresh.map((t) => ({
      userId, accountId, ticket: t.ticket, symbol: t.symbol, side: t.side, volume: t.volume, openPrice: t.openPrice, closePrice: t.closePrice,
      openTime: t.openTime, closeTime: t.closeTime, stopLoss: t.stopLoss, takeProfit: t.takeProfit, commission: t.commission, swap: t.swap, profit: t.profit,
      comment: t.comment, setup: t.setup ?? matchSetup(t.comment, setups)?.name ?? null,
    })),
    skipDuplicates: true,
  })
  return { found: list.length, added: fresh.length, duplicates: list.length - fresh.length, completed }
}

/** Classe les trades sans setup dont le commentaire contient le code d'un setup. */
async function classify(userId: string) {
  const setups = await prisma.journalSetup.findMany({ where: { userId, code: { not: null } } })
  if (!setups.length) return 0
  const todo = await prisma.trade.findMany({ where: { userId, setup: null, comment: { not: null } }, select: { id: true, comment: true } })
  let n = 0
  for (const t of todo) {
    const s = matchSetup(t.comment, setups)
    if (s) { await prisma.trade.update({ where: { id: t.id }, data: { setup: s.name } }); n++ }
  }
  return n
}

export async function POST(req: Request) {
  const userId = await getSessionUserId()
  if (!userId) return NextResponse.json({ error: "Non authentifié" }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { action?: string; [k: string]: unknown } | null
  if (!body?.action) return NextResponse.json({ error: "Action manquante" }, { status: 400 })
  try {
    switch (body.action) {
      case "account.save": {
        const a = AccountInput.parse(body.account)
        const { id, ...data } = a
        if (id) {
          const own = await prisma.tradingAccount.findFirst({ where: { id, userId } })
          if (!own) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
          if (!data.login) data.login = own.login
        } else if (!data.login) data.login = `${SANS_NUMERO}${Date.now().toString(36)}`
        // Un numéro ne sert qu'une fois : on dit quel compte l'a déjà, même archivé
        const pris = await prisma.tradingAccount.findFirst({ where: { userId, login: data.login, ...(id ? { NOT: { id } } : {}) } })
        if (pris) return NextResponse.json({ error: pris.archived ? `Le numéro ${data.login} est celui de ton compte archivé « ${pris.label} ». Rouvre-le en bas de l'écran « Comptes », ou laisse le numéro vide.` : `Tu as déjà un compte avec le numéro ${data.login} : « ${pris.label} ».` }, { status: 409 })
        return NextResponse.json(id ? await prisma.tradingAccount.update({ where: { id }, data }) : await prisma.tradingAccount.create({ data: { ...data, userId } }))
      }
      case "account.archive": {
        const id = z.string().parse(body.id)
        const r = await prisma.tradingAccount.updateMany({ where: { id, userId }, data: { archived: true } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "account.restore": {
        const r = await prisma.tradingAccount.updateMany({ where: { id: z.string().parse(body.id), userId }, data: { archived: false } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "stage.next": {
        const id = z.string().parse(body.id)
        const acc = await prisma.tradingAccount.findFirst({ where: { id, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        const stages = (acc.stages as { size: number }[]) ?? []
        const next = Math.min(acc.stageIndex + 1, Math.max(0, stages.length - 1))
        return NextResponse.json(await prisma.tradingAccount.update({ where: { id }, data: { stageIndex: next, size: stages[next]?.size || acc.size, stageFrom: new Date().toISOString() } }))
      }
      case "trades.import": {
        const { accountId, text, format, tz, serverTz } = z.object({ accountId: z.string(), text: z.string().max(8_000_000), format: z.enum(["paste", "csv", "mt5", "tradelocker"]), tz: z.string().max(40).default("Europe/Paris"), serverTz: TzInput }).parse(body)
        const acc = await prisma.tradingAccount.findFirst({ where: { id: accountId, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        if (format === "mt5") {
          const rep = parseMt5Report(htmlRows(text), serverTz as ServerTz)
          if (!rep.trades.length) return NextResponse.json({ error: "Aucune position trouvée : enregistre l'historique depuis MT5 (clic droit dans Historique › Rapport › HTML) en vue « Positions »." }, { status: 400 })
          if (rep.login && acc.login.startsWith(SANS_NUMERO) && !(await prisma.tradingAccount.findFirst({ where: { userId, login: rep.login } }))) { await prisma.tradingAccount.update({ where: { id: acc.id }, data: { login: rep.login } }); acc.login = rep.login }
          if (rep.login && rep.login !== acc.login) return NextResponse.json({ error: `Ce rapport est celui du compte ${rep.login}, pas du compte ${acc.login}.` }, { status: 400 })
          return NextResponse.json({ ...(await addTrades(userId, accountId, rep.trades)), expected: null, skipped: 0 })
        }
        if (format === "tradelocker") {
          let tl: ReturnType<typeof parseTradeLocker>
          try { tl = parseTradeLocker(text.split("\n<<<FICHIER>>>\n"), tz) } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }) }
          if (!tl.trades.length) return NextResponse.json({ error: "Aucune position fermée trouvée dans l'historique des trades TradeLocker." }, { status: 400 })
          const res = await addTrades(userId, accountId, tl.trades.map((t) => ({ ...t, closePrice: t.closePrice ?? null, stopLoss: t.stopLoss ?? null, takeProfit: t.takeProfit ?? null, comment: null })))
          return NextResponse.json({ ...res, expected: null, skipped: 0, withStop: tl.withStop, ordersFile: tl.ordersFile })
        }
        const parsed = format === "paste" ? { ...parsePaste(text, tz), skipped: 0 } : { ...parseCsv(text, tz), expected: null }
        const res = await addTrades(userId, accountId, parsed.trades.map((t) => ({ ...t, closePrice: t.closePrice ?? null, stopLoss: t.stopLoss ?? null, takeProfit: t.takeProfit ?? null, comment: null })))
        return NextResponse.json({ ...res, expected: parsed.expected, skipped: parsed.skipped })
      }
      case "atlas.import": {
        const data = parseAtlasExport(z.string().max(20_000_000).parse(body.text))
        let setupsAdded = 0
        for (const [i, st] of data.setups.entries()) {
          const had = await prisma.journalSetup.findUnique({ where: { userId_name: { userId, name: st.name } } })
          if (!had) { await prisma.journalSetup.create({ data: { ...st, userId, position: i } }); setupsAdded++ }
        }
        const accounts = []
        for (const a of data.accounts) {
          const { trades, ...info } = a
          let acc = await prisma.tradingAccount.findUnique({ where: { userId_login: { userId, login: a.login } } })
          const created = !acc
          if (!acc) acc = await prisma.tradingAccount.create({ data: { ...info, userId } })
          const res = await addTrades(userId, acc.id, trades)
          // Trades déjà présents : les annotations remplies dans Atlas remplacent celles du terminal (une case vide n'efface rien)
          let updated = 0
          const known = await prisma.trade.findMany({ where: { accountId: acc.id, ticket: { in: trades.map((t) => t.ticket) } } })
          const byTicket = new Map(known.map((t) => [t.ticket, t]))
          for (const t of trades) {
            const cur = byTicket.get(t.ticket)
            if (!cur) continue
            const patch: Record<string, unknown> = {}
            if (t.stopLoss && t.stopLoss !== cur.stopLoss) patch.stopLoss = t.stopLoss
            if (t.takeProfit && t.takeProfit !== cur.takeProfit) patch.takeProfit = t.takeProfit
            if (t.setup && t.setup !== cur.setup) patch.setup = t.setup
            if (t.emotionBefore && t.emotionBefore !== cur.emotionBefore) patch.emotionBefore = t.emotionBefore
            if (t.notes && t.notes !== cur.notes) patch.notes = t.notes
            if (t.comment && !cur.comment) patch.comment = t.comment
            if (t.checklist.length && JSON.stringify(t.checklist) !== JSON.stringify(cur.checklist)) patch.checklist = t.checklist
            if (Object.keys(patch).length) { await prisma.trade.update({ where: { id: cur.id }, data: patch }); updated++ }
          }
          accounts.push({ login: a.login, label: acc.label, created, ...res, updated })
        }
        let reviews = 0
        for (const r of data.reviews) {
          const cur = await prisma.journalReview.findUnique({ where: { userId_kind_date: { userId, kind: r.kind, date: r.date } } })
          const patch = Object.fromEntries(Object.entries({ plan: r.plan, recap: r.recap, good: r.good, fix: r.fix }).filter(([, v]) => v))
          if (!cur) { await prisma.journalReview.create({ data: { userId, kind: r.kind, date: r.date, ...patch } }); reviews++ }
          else if (Object.entries(patch).some(([k, v]) => cur[k as keyof typeof cur] !== v)) { await prisma.journalReview.update({ where: { id: cur.id }, data: patch }); reviews++ }
        }
        const classified = await classify(userId)
        return NextResponse.json({ accounts, setupsAdded, reviews, classified })
      }
      case "setup.save": {
        const { id, ...data } = SetupInput.parse(body.setup)
        const code = data.code ? data.code.toUpperCase() : null
        if (id) {
          const own = await prisma.journalSetup.findFirst({ where: { id, userId } })
          if (!own) return NextResponse.json({ error: "Setup introuvable" }, { status: 404 })
          const saved = await prisma.journalSetup.update({ where: { id }, data: { ...data, code } })
          // Renommer le setup renomme aussi les trades qui le portent
          if (own.name !== saved.name) await prisma.trade.updateMany({ where: { userId, setup: own.name }, data: { setup: saved.name } })
          return NextResponse.json({ setup: saved, classified: await classify(userId) })
        }
        const count = await prisma.journalSetup.count({ where: { userId } })
        const saved = await prisma.journalSetup.create({ data: { ...data, code, userId, position: count } })
        return NextResponse.json({ setup: saved, classified: await classify(userId) })
      }
      case "legacy.import": {
        // Anciens outils : playbooks → setups, notes du journal quotidien → revues du jour (rien n'est écrasé)
        const [pbs, dn] = await Promise.all([
          prisma.playbook.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: "asc" } }),
          prisma.dailyNote.findMany({ where: { userId } }),
        ])
        let setups = 0, reviews = 0
        const count = await prisma.journalSetup.count({ where: { userId } })
        for (const [i, p] of pbs.entries()) {
          const name = p.name.trim().slice(0, 60)
          if (!name || (await prisma.journalSetup.findUnique({ where: { userId_name: { userId, name } } }))) continue
          const desc = [p.description, p.entrySetup && `Entrée : ${p.entrySetup}`, p.slLogic && `Stop : ${p.slLogic}`, p.tpLogic && `Objectif : ${p.tpLogic}`].filter(Boolean).join("\n").slice(0, 600)
          const checklist = (Array.isArray(p.conditions) ? p.conditions : []).map(String).map((x) => x.trim()).filter(Boolean).slice(0, 20)
          await prisma.journalSetup.create({ data: { userId, name, description: desc || null, checklist, position: count + i } })
          setups++
        }
        const MOOD: Record<string, number> = { terrible: 1, bad: 2, neutral: 3, good: 4, great: 5 }
        for (const n of dn) {
          const cur = await prisma.journalReview.findUnique({ where: { userId_kind_date: { userId, kind: "day", date: n.date } } })
          if (cur && (cur.recap || cur.fix)) continue
          const data = { recap: n.content || null, fix: n.lessons || null, mood: n.mood ? MOOD[n.mood] ?? null : null }
          if (cur) await prisma.journalReview.update({ where: { id: cur.id }, data })
          else await prisma.journalReview.create({ data: { userId, kind: "day", date: n.date, ...data } })
          reviews++
        }
        return NextResponse.json({ setups, reviews })
      }
      case "rule.save": {
        const r = z.object({ id: z.string().optional(), text: z.string().trim().min(1).max(300), active: z.boolean().default(true) }).parse(body.rule)
        if (r.id) {
          const u = await prisma.tradingRule.updateMany({ where: { id: r.id, userId }, data: { text: r.text, active: r.active } })
          return NextResponse.json({ ok: u.count === 1 })
        }
        const order = await prisma.tradingRule.count({ where: { userId } })
        return NextResponse.json(await prisma.tradingRule.create({ data: { userId, text: r.text, active: r.active, order } }))
      }
      case "rule.delete": {
        const r = await prisma.tradingRule.deleteMany({ where: { id: z.string().parse(body.id), userId } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "checkin.save": {
        const c = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), sleep: z.number().int().min(1).max(5).nullish(), focus: z.number().int().min(1).max(5).nullish(), stress: z.number().int().min(1).max(5).nullish(), decision: z.enum(["green", "yellow", "red"]).nullish() }).parse(body.checkin)
        const data = { sleepScore: c.sleep ?? null, focusScore: c.focus ?? null, stressScore: c.stress ?? null, decision: c.decision ?? null }
        return NextResponse.json(await prisma.warRoom.upsert({ where: { userId_date_session: { userId, date: c.date, session: "Terminal" } }, create: { userId, date: c.date, session: "Terminal", ...data }, update: data }))
      }
      case "setup.delete": {
        const id = z.string().parse(body.id)
        const r = await prisma.journalSetup.deleteMany({ where: { id, userId } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "trade.create": {
        const t = ManualTrade.parse(body.trade)
        const acc = await prisma.tradingAccount.findFirst({ where: { id: t.accountId, userId } })
        if (!acc) return NextResponse.json({ error: "Compte introuvable" }, { status: 404 })
        const openTime = new Date(t.openTime), closeTime = t.closeTime ? new Date(t.closeTime) : null
        if (Number.isNaN(openTime.getTime()) || (closeTime && Number.isNaN(closeTime.getTime()))) return NextResponse.json({ error: "Date invalide" }, { status: 400 })
        return NextResponse.json(await prisma.trade.create({ data: { ...t, symbol: t.symbol.toUpperCase(), userId, ticket: `manuel-${Date.now()}`, openTime, closeTime } }))
      }
      case "trade.update": {
        const { id, ...data } = TradePatch.parse(body.trade)
        const r = await prisma.trade.updateMany({ where: { id, userId }, data })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "trade.delete": {
        const id = z.string().parse(body.id)
        const r = await prisma.trade.deleteMany({ where: { id, userId } })
        return NextResponse.json({ ok: r.count === 1 })
      }
      case "review.save": {
        const r = Review.parse(body.review)
        const saved = await prisma.journalReview.upsert({ where: { userId_kind_date: { userId, kind: r.kind, date: r.date } }, create: { ...r, userId }, update: r })
        return NextResponse.json(saved)
      }
      default:
        return NextResponse.json({ error: "Action inconnue" }, { status: 400 })
    }
  } catch (e) {
    if (e instanceof z.ZodError) return NextResponse.json({ error: "Données invalides", issues: e.issues.slice(0, 5) }, { status: 400 })
    throw e
  }
}
