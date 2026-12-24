/**
 * Flux publics gratuits, sans clé, ouverts directement par le navigateur : Hyperliquid (indices, or, devises en
 * perpétuels), Binance (or, EUR/USDT), Bybit (or), Kraken (devises au comptant). Aucun identifiant n'est envoyé.
 */
import type { Bougie, Niveaux, Trade } from "./calculs"
import { MARCHES, type Marche, type MarcheId } from "./marches"
import type { Moteur, Source } from "./moteur"

type J = Record<string, unknown>
const n = Number
const attend = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function json<T>(url: string, init?: RequestInit): Promise<T> { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return (await r.json()) as T }

/** Connexion qui se rouvre toute seule, avec une attente croissante ; `urls` : adresses essayées tour à tour. */
class Prise {
  ws: WebSocket | null = null; essais = 0; dernier = 0; fini = false; ouvert = false; private i = 0; private garde: ReturnType<typeof setInterval>
  constructor(private urls: string[], private o: { ouvre: (w: WebSocket) => void; recoit: (m: unknown) => void; etat?: (ok: boolean, msg?: string) => void; ping?: string }) {
    this.va(); let k = 0
    this.garde = setInterval(() => { k++; if (!this.ouvert) return; if (o.ping && k % 3 === 0) this.dit(o.ping); if (Date.now() - this.dernier > 40_000) this.ws?.close() }, 7000)
  }
  dit(x: string) { try { if (this.ws?.readyState === 1) this.ws.send(x) } catch { /* fermé */ } }
  private va() {
    if (this.fini) return; let w: WebSocket
    try { w = new WebSocket(this.urls[this.i % this.urls.length]) } catch { return void setTimeout(() => this.va(), 10_000) }
    this.ws = w; let recu = false
    w.onopen = () => { this.ouvert = true; this.dernier = Date.now(); this.o.ouvre(w) }
    w.onmessage = (e) => { this.dernier = Date.now(); if (!recu) { recu = true; this.essais = 0; this.o.etat?.(true) } if (typeof e.data !== "string") return; let m: unknown; try { m = JSON.parse(e.data) } catch { return } this.o.recoit(m) }
    w.onclose = () => { if (this.ws !== w) return; this.ouvert = false; if (this.fini) return; if (!recu) this.i++; this.essais++; this.o.etat?.(false, "connexion coupée, nouvel essai"); setTimeout(() => this.va(), Math.min(30_000, 800 * 1.7 ** Math.min(this.essais, 8))) }
  }
  ferme() { this.fini = true; clearInterval(this.garde); this.ws?.close() }
}

type HlActif = { coin: string; vol: number; prix: number }
const HL = "https://api.hyperliquid.xyz/info"
const hl = <T,>(b: J) => json<T>(HL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) })

/** Le bon contrat d'un marché : nom reconnu, prix plausible, puis le plus gros volume. */
export function choisitActifs(m: Marche, actifs: HlActif[], attendu?: number): HlActif[] {
  const nom = (c: string) => c.slice(c.indexOf(":") + 1).toUpperCase()
  return actifs.filter((a) => (m.id === "BTCUSD" ? a.coin === "BTC" : a.coin.includes(":")) && m.hl.test(nom(a.coin)) && a.prix > 0 && (attendu ? Math.abs(a.prix / attendu - 1) < 0.05 : a.prix >= m.plage[0] && a.prix <= m.plage[1])).sort((a, b) => b.vol - a.vol).slice(0, 2)
}

/** Carnet Binance : photo, puis modifications numérotées ; une photo neuve si un numéro manque. */
export class CarnetSuivi {
  pret = false; private u = 0; private file: J[] = []; private charge = false
  constructor(private photo: () => Promise<{ lastUpdateId: number; bids: [string, string][]; asks: [string, string][] }>, private s: Source, private fini: (t: number) => void) {}
  niveaux(l: [string, string][]): Niveaux { return l.map(([p, q]) => [n(p), n(p) * n(q)]) }
  async recoit(e: J) {
    if (!this.pret) { this.file.push(e); if (this.file.length > 2000) this.file.shift(); if (!this.charge) { this.charge = true; await this.demarre() } return }
    this.applique(e)
  }
  private async demarre() {
    try {
      await attend(400); const p = await this.photo(); this.u = p.lastUpdateId; this.s.carnet.remplace(this.niveaux(p.bids), this.niveaux(p.asks), Date.now()); this.pret = true
      const f = this.file; this.file = []; for (const e of f) if (n(e.u) >= this.u) this.applique(e, true)
    } catch (e) { this.s.msg = `carnet : ${(e as Error).message}`; await attend(8000) } finally { this.charge = false }
  }
  private applique(e: J, debut = false) {
    if (n(e.u) < this.u) return
    const suite = e.pu != null ? n(e.pu) === this.u : n(e.U) <= this.u + 1
    if (!suite && !debut) { this.pret = false; this.file = [e]; return }
    this.u = n(e.u); const t = n(e.E) || Date.now(); this.s.carnet.change(this.niveaux(e.b as [string, string][]), this.niveaux(e.a as [string, string][]), t); this.fini(t)
  }
}

export class Flux {
  private prises: Prise[] = []; private arrete = false; private minuteurs: ReturnType<typeof setInterval>[] = []
  hlActifs = new Map<string, { m: Moteur; s: Source }>()
  actif: MarcheId = "NAS100"
  constructor(private moteurs: Map<MarcheId, Moteur>, private attendu: () => Partial<Record<MarcheId, number>>, private change: () => void) {}

  demarre() { void this.hyperliquid(); void this.binanceFutures(); void this.binanceComptant(); this.kraken(); this.bybit() }
  arret() { this.arrete = true; this.prises.forEach((p) => p.ferme()); this.minuteurs.forEach(clearInterval) }
  private tranche(l: Source[]) { return (ok: boolean, msg?: string) => { for (const s of l) if (ok) s.msg = undefined; else { s.etat = "erreur"; s.msg = msg } this.change() } }

  // ─── Hyperliquid ──────────────────────────────────────────────────────────
  private async hyperliquid(): Promise<void> {
    const actifs: HlActif[] = []
    try {
      const dexs = (await hl<({ name: string } | null)[]>({ type: "perpDexs" })).map((d) => d?.name ?? "")
      await Promise.all([...new Set(dexs)].map(async (dex) => {
        const [meta, ctx] = await hl<[{ universe: { name: string; isDelisted?: boolean }[] }, { dayNtlVlm: string; markPx: string }[]]>({ type: "metaAndAssetCtxs", ...(dex ? { dex } : {}) }).catch(() => [{ universe: [] }, []] as never)
        meta.universe.forEach((u: { name: string; isDelisted?: boolean }, i: number) => { if (!u.isDelisted && ctx[i]) actifs.push({ coin: u.name, vol: n(ctx[i].dayNtlVlm), prix: n(ctx[i].markPx) }) })
      }))
    } catch (e) { for (const m of this.moteurs.values()) this.absente(m, "Hyperliquid", (e as Error).message, "erreur"); this.change(); await attend(20_000); if (!this.arrete) return this.hyperliquid(); return }
    const at = this.attendu()
    for (const m of this.moteurs.values()) {
      const l = choisitActifs(m.m, actifs, at[m.m.id]); if (!l.length) this.absente(m, "Hyperliquid", "pas de contrat sur ce marché")
      for (const a of l) { m.sources.delete("Hyperliquid:–"); this.hlActifs.set(a.coin, { m, s: m.source("Hyperliquid", a.coin, { vol24: a.vol }) }) }
    }
    void this.histoiresHl()
    if (this.arrete || !this.hlActifs.size) return
    const srcs = [...this.hlActifs.values()].map((x) => x.s)
    this.prises.push(new Prise(["wss://api.hyperliquid.xyz/ws"], {
      ping: '{"method":"ping"}', etat: this.tranche(srcs),
      ouvre: (w) => { for (const coin of this.hlActifs.keys()) for (const type of ["trades", "l2Book", "activeAssetCtx"]) w.send(JSON.stringify({ method: "subscribe", subscription: { type, coin } })) },
      recoit: (m) => this.recoitHl(m as { channel: string; data: unknown }),
    }))
    // Carnet élargi (prix arrondis) du marché affiché : il montre la liquidité plus loin que les 20 premiers prix
    this.minuteurs.push(setInterval(() => { for (const [coin, { m, s }] of this.hlActifs) if (m.m.id === this.actif && s.actif && !document.hidden) void hl<{ levels: { px: string; sz: string }[][] }>({ type: "l2Book", coin, nSigFigs: 4 }).then((r) => {
      const L = r?.levels?.map((c) => c.map((x) => [n(x.px), n(x.px) * n(x.sz)] as [number, number])); if (!L?.[0]?.length || L[0].length < 2) return
      s.large ??= { c: new (s.carnet.constructor as new () => Source["carnet"])(), pas: 0 }; s.large.pas = Math.min(...L[0].slice(1).map((x, i) => L[0][i][0] - x[0]).filter((d) => d > 0)); s.large.c.remplace(L[0], L[1] ?? [], Date.now())
    }).catch(() => {}) }, 3000))
    this.minuteurs.push(setInterval(() => void this.positions(), 20_000))
  }
  private recoitHl(e: { channel: string; data: unknown }) {
    if (e.channel === "trades") for (const x of e.data as { coin: string; side: string; px: string; sz: string; time: number; users?: [string, string] }[]) {
      const a = this.hlActifs.get(x.coin); if (!a || Date.now() - x.time > 120_000) continue
      a.m.onTrade(a.s, { t: x.time, p: n(x.px), q: n(x.px) * n(x.sz), s: x.side === "B" ? 1 : -1, ach: x.users?.[0], ven: x.users?.[1] })
    } else if (e.channel === "l2Book") {
      const d = e.data as { coin: string; time: number; levels: { px: string; sz: string }[][] }, a = this.hlActifs.get(d.coin); if (!a || !d.levels) return
      const L = (l: { px: string; sz: string }[]): Niveaux => l.map((x) => [n(x.px), n(x.px) * n(x.sz)]); a.s.carnet.remplace(L(d.levels[0]), L(d.levels[1]), d.time); a.m.onCarnet(a.s, d.time)
    } else if (e.channel === "activeAssetCtx") {
      const d = e.data as { coin: string; ctx: { openInterest?: string; funding?: string; dayNtlVlm?: string } }, a = this.hlActifs.get(d.coin); if (!a || !d.ctx) return
      if (d.ctx.dayNtlVlm) a.s.vol24 = n(d.ctx.dayNtlVlm)
      const premier = [...this.hlActifs.values()].find((x) => x.m === a.m); if (premier !== a) return
      a.m.funding = n(d.ctx.funding ?? 0); const t = Date.now(), v = n(d.ctx.openInterest), l = a.m.oi; if (v > 0 && (!l.length || t - l[l.length - 1].t > 5000)) { l.push({ t, v }); if (l.length > 5000) l.splice(0, 1000) }
    }
  }
  /** Le marché affiché d'abord, puis les autres un par un : l'historique pèse lourd dans la limite d'appels d'Hyperliquid. */
  private async histoiresHl() { const l = [...this.hlActifs].sort(([, a], [, b]) => Number(b.m.m.id === this.actif) - Number(a.m.m.id === this.actif)), faits = new Set<Moteur>(); for (const [coin, { m }] of l) { if (this.arrete) return; if (faits.has(m)) continue; faits.add(m); await this.histHl(m, coin); await attend(6000) } }
  private async histHl(m: Moteur, coin: string) {
    const fin = Date.now()
    try {
      const l = await hl<{ t: number; o: string; h: string; l: string; c: string; v: string }[]>({ type: "candleSnapshot", req: { coin, interval: "1m", startTime: fin - 3.4 * 86_400_000, endTime: fin } })
      this.histoire(m, `Hyperliquid:${coin}`, l.map((k) => ({ t: k.t, o: n(k.o), h: n(k.h), l: n(k.l), c: n(k.c), v: n(k.v) * n(k.c), d: null })))
    } catch { /* l'historique est un plus */ }
  }
  /** Un seul historique par marché : celui de la place de référence dès qu'elle est connue. */
  private histoires = new Map<string, Bougie[]>()
  private histoire(m: Moteur, cle: string, l: Bougie[]) { if (l.length < 5) return; this.histoires.set(m.m.id + cle, l); this.majHist(m) }
  majHist(m: Moteur) { const r = m.ref && this.histoires.get(m.m.id + m.ref.cle), l = r ?? [...this.histoires].find(([k]) => k.startsWith(m.m.id))?.[1]; if (l && m.hist !== l) { m.hist = l; m.majPoints(Date.now()); m.version++; this.change() } }

  private async positions() {
    const m = this.moteurs.get(this.actif); if (!m || document.hidden) return
    const coins = [...this.hlActifs].filter(([, x]) => x.m === m).map(([c]) => c); if (!coins.length) return
    const t = Date.now(), l = [...m.acteurs.values()].filter((a) => !a.tPos || t - a.tPos > 120_000).sort((a, b) => b.achA + b.venA + b.achP + b.venP - (a.achA + a.venA + a.achP + a.venP)).slice(0, 12)
    for (const a of l) {
      a.tPos = t; const coin = coins[0], dex = coin.includes(":") ? coin.split(":")[0] : ""
      try {
        const r = await hl<{ assetPositions: { position: { coin: string; szi: string; entryPx: string; liquidationPx: string | null; unrealizedPnl: string; positionValue: string; leverage?: { value: number } } }[] }>({ type: "clearinghouseState", user: a.id, ...(dex ? { dex } : {}) })
        const p = r.assetPositions?.map((x) => x.position).find((x) => coins.includes(x.coin)); a.pos = p ? { taille: n(p.szi), entree: n(p.entryPx), liq: p.liquidationPx ? n(p.liquidationPx) : null, pnl: n(p.unrealizedPnl), valeur: n(p.positionValue), levier: p.leverage?.value ?? 0 } : null
      } catch { /* prochain passage */ }
      await attend(150)
    }
    this.change()
  }

  private absente(m: Moteur, place: string, msg: string, etat: Source["etat"] = "absent") { m.source(place, "–", { etat, msg }) }

  // ─── Binance : perpétuels ─────────────────────────────────────────────────
  private async binanceFutures() {
    const l: { m: Moteur; s: Source; c: CarnetSuivi; sym: string; vu: boolean }[] = []
    await Promise.all([...this.moteurs.values()].flatMap((m) => m.m.perps.map(async (p) => {
      try {
        const t = await json<{ quoteVolume?: string; lastPrice?: string }>(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${p.s}`); if (!(n(t.lastPrice) > 0)) return
        const s = m.source("Binance", p.s, { vol24: n(t.quoteVolume), echelle: p.echelle, msg: undefined })
        l.push({ m, s, sym: p.s, vu: false, c: new CarnetSuivi(() => json(`https://fapi.binance.com/fapi/v1/depth?symbol=${p.s}&limit=1000`), s, (x) => m.onCarnet(s, x)) })
        if (!p.echelle) void this.histBinance(m, s, "https://fapi.binance.com/fapi/v1", p.s)
      } catch (e) { m.source("Binance", p.s, { etat: /HTTP 4/.test((e as Error).message) ? "absent" : "erreur", msg: /HTTP 4/.test((e as Error).message) ? "contrat indisponible" : "place injoignable depuis cette connexion" }) }
    })))
    this.change(); if (!l.length || this.arrete) return
    const par = new Map(l.map((x) => [x.sym, x])), recoit = (e: unknown) => {
      const d = ((e as J).data ?? e) as J, x = par.get(String(d.s)); if (!x) return
      if (d.e === "aggTrade") { x.m.onTrade(x.s, { t: n(d.T), p: n(d.p), q: n(d.p) * n(d.q), s: d.m ? -1 : 1 }); if (!x.vu) { x.vu = true; if (!x.s.echelle) void this.reprend(x.m, x.s, x.sym, n(d.a)) } }
      else if (d.e === "depthUpdate") void x.c.recoit(d)
    }
    const f = (suf: string) => l.map((x) => x.sym.toLowerCase() + suf).join("/"), etat = this.tranche(l.map((x) => x.s)), B = "wss://fstream.binance.com"
    // Deux adresses possibles selon la version de l'API : la nouvelle (par type de flux), puis l'ancienne
    this.prises.push(new Prise([`${B}/market/stream?streams=${f("@aggTrade")}`, `${B}/stream?streams=${f("@aggTrade")}`], { ouvre: () => {}, recoit, etat }))
    this.prises.push(new Prise([`${B}/public/stream?streams=${f("@depth@100ms")}`, `${B}/stream?streams=${f("@depth@100ms")}`], { ouvre: () => { for (const x of l) x.c.pret = false }, recoit }))
  }
  private async histBinance(m: Moteur, s: Source, api: string, sym: string) {
    const out: Bougie[] = []; let fin = Date.now()
    try {
      for (let k = 0; k < 4; k++) { const r = await json<(string | number)[][]>(`${api}/klines?symbol=${sym}&interval=1m&limit=1000&endTime=${fin}`); if (!r.length) break; out.unshift(...r.map((x) => ({ t: n(x[0]), o: n(x[1]), h: n(x[2]), l: n(x[3]), c: n(x[4]), v: n(x[7]), d: 2 * n(x[10]) - n(x[7]) }))); fin = n(r[0][0]) - 1 }
      this.histoire(m, s.cle, out)
    } catch { /* l'historique est un plus */ }
  }
  /** Reprend les transactions précédentes pour que le footprint ne parte pas de zéro (environ 30 000). */
  private async reprend(m: Moteur, s: Source, sym: string, a: number) {
    const l: Omit<Trade, "v">[] = []; let de = a
    try { for (let k = 0; k < 30 && de > 1000 && !this.arrete; k++) { de -= 1000; const r = await json<J[]>(`https://fapi.binance.com/fapi/v1/aggTrades?symbol=${sym}&fromId=${de}&limit=1000`); l.unshift(...r.filter((x) => n(x.a) < a).map((x) => ({ t: n(x.T), p: n(x.p), q: n(x.p) * n(x.q), s: (x.m ? -1 : 1) as 1 | -1 }))); if (!r.length || Date.now() - n(r[0].T) > 6 * 3_600_000) break; await attend(250) } } catch { /* on garde ce qui est reçu */ }
    if (l.length && m.ref === s) { m.injecte(l); this.change() }
  }

  // ─── Binance : comptant (EUR/USDT) ────────────────────────────────────────
  private async binanceComptant() {
    const l: { m: Moteur; s: Source; c: CarnetSuivi; sym: string }[] = [], API = "https://data-api.binance.vision/api/v3"
    await Promise.all([...this.moteurs.values()].filter((m) => m.m.spot).map(async (m) => {
      const sym = m.m.spot!
      try {
        const t = await json<{ quoteVolume: string }>(`${API}/ticker/24hr?symbol=${sym}`), s = m.source("Binance comptant", sym, { vol24: n(t.quoteVolume), secours: true })
        l.push({ m, s, sym, c: new CarnetSuivi(() => json(`${API}/depth?symbol=${sym}&limit=1000`), s, (x) => m.onCarnet(s, x)) }); void this.histBinance(m, s, API, sym)
      } catch { m.source("Binance comptant", sym, { etat: "erreur", msg: "place injoignable depuis cette connexion" }) }
    }))
    if (!l.length || this.arrete) return
    const par = new Map(l.map((x) => [x.sym, x]))
    this.prises.push(new Prise([`wss://data-stream.binance.vision/stream?streams=${l.flatMap((x) => [`${x.sym.toLowerCase()}@aggTrade`, `${x.sym.toLowerCase()}@depth@100ms`]).join("/")}`], {
      ouvre: () => { for (const x of l) x.c.pret = false }, etat: this.tranche(l.map((x) => x.s)),
      recoit: (e) => { const d = ((e as J).data ?? e) as J, x = par.get(String(d.s)); if (!x) return; if (d.e === "aggTrade") x.m.onTrade(x.s, { t: n(d.T), p: n(d.p), q: n(d.p) * n(d.q), s: d.m ? -1 : 1 }); else if (d.e === "depthUpdate") void x.c.recoit(d) },
    }))
  }

  // ─── Kraken : devises au comptant ─────────────────────────────────────────
  private kraken() {
    // Le yen se compte à l'envers : la quantité est déjà en dollars
    const usd = (m: Moteur, p: number, q: number) => (m.m.inverse ? q : p * q)
    const par = new Map([...this.moteurs.values()].filter((m) => m.m.kraken).map((m) => [m.m.kraken!, { m, s: m.source("Kraken", m.m.kraken!) }])); if (!par.size) return
    const symbol = [...par.keys()], sub = (channel: string, plus: J = {}) => JSON.stringify({ method: "subscribe", params: { channel, symbol, ...plus } })
    this.prises.push(new Prise(["wss://ws.kraken.com/v2"], {
      ping: '{"method":"ping"}', etat: this.tranche([...par.values()].map((x) => x.s)),
      ouvre: (w) => { w.send(sub("trade", { snapshot: false })); w.send(sub("book", { depth: 500 })); w.send(sub("ticker")); w.send(sub("ohlc", { interval: 1, snapshot: true })) },
      recoit: (e) => {
        const x = e as { channel?: string; type?: string; data?: J[] }; if (!Array.isArray(x.data)) return
        if (x.channel === "ohlc" && x.type === "snapshot") { const l = new Map<string, Bougie[]>(); for (const d of x.data) { const k = String(d.symbol), b = l.get(k) ?? []; b.push({ t: Date.parse(String(d.interval_begin)), o: n(d.open), h: n(d.high), l: n(d.low), c: n(d.close), v: k.startsWith("USD") ? n(d.volume) : n(d.volume) * n(d.vwap || d.close), d: null }); l.set(k, b) } for (const [k, b] of l) { const a = par.get(k); if (a) this.histoire(a.m, a.s.cle, b.filter((y) => y.o > 0)) } return }
        for (const d of x.data) {
          const a = par.get(String(d.symbol)); if (!a) continue
          if (x.channel === "trade") a.m.onTrade(a.s, { t: Date.parse(String(d.timestamp)), p: n(d.price), q: usd(a.m, n(d.price), n(d.qty)), s: d.side === "buy" ? 1 : -1 })
          else if (x.channel === "ticker") a.s.vol24 = usd(a.m, n(d.last), n(d.volume))
          else if (x.channel === "book") { const L = (l: unknown): Niveaux => ((l ?? []) as { price: number; qty: number }[]).map((y) => [n(y.price), usd(a.m, n(y.price), n(y.qty))]), t = d.timestamp ? Date.parse(String(d.timestamp)) : Date.now(); if (x.type === "snapshot") a.s.carnet.remplace(L(d.bids), L(d.asks), t); else { a.s.carnet.change(L(d.bids), L(d.asks), t); borne(a.s, 500) } a.m.onCarnet(a.s, Date.now()) }
        }
      },
    }))
  }

  // ─── Bybit : perpétuels ───────────────────────────────────────────────────
  private bybit() {
    const par = new Map([...this.moteurs.values()].flatMap((m) => m.m.perps.filter((p) => p.s !== "PAXGUSDT").map((p) => [p.s, { m, p, s: null as Source | null }] as [string, { m: Moteur; p: Marche["perps"][number]; s: Source | null }]))); if (!par.size) return
    const src = (k: string) => { const a = par.get(k)!; return (a.s ??= a.m.source("Bybit", k, { echelle: a.p.echelle })) }
    this.prises.push(new Prise(["wss://stream.bybit.com/v5/public/linear"], {
      ping: '{"op":"ping"}', etat: (ok, msg) => this.tranche([...par.values()].flatMap((x) => (x.s ? [x.s] : [])))(ok, msg),
      ouvre: (w) => { for (const k of par.keys()) w.send(JSON.stringify({ op: "subscribe", args: [`publicTrade.${k}`, `orderbook.200.${k}`, `tickers.${k}`] })) },
      recoit: (e) => {
        const x = e as { topic?: string; type?: string; ts?: number; data?: unknown }; if (!x.topic) return
        const k = x.topic.slice(x.topic.lastIndexOf(".") + 1), a = par.get(k); if (!a) return; const s = src(k)
        if (x.topic.startsWith("publicTrade")) for (const d of x.data as { T: number; S: string; v: string; p: string }[]) a.m.onTrade(s, { t: d.T, p: n(d.p), q: n(d.p) * n(d.v), s: d.S === "Buy" ? 1 : -1 })
        else if (x.topic.startsWith("tickers")) { const v = (x.data as { turnover24h?: string }).turnover24h; if (v) s.vol24 = n(v) }
        else { const d = x.data as { b: [string, string][]; a: [string, string][] }, L = (l: [string, string][]): Niveaux => l.map(([p, q]) => [n(p), n(p) * n(q)]), t = x.ts ?? Date.now(); if (x.type === "snapshot") s.carnet.remplace(L(d.b), L(d.a), t); else s.carnet.change(L(d.b), L(d.a), t); a.m.onCarnet(s, t) }
      },
    }))
  }
}

/** Kraken n'annonce pas les prix sortis de la profondeur demandée : on coupe nous-mêmes. */
function borne(s: Source, max: number) {
  const c = s.carnet
  if (c.achats.size > max * 1.2) c.achats = new Map([...c.achats].sort((a, b) => b[0] - a[0]).slice(0, max))
  if (c.ventes.size > max * 1.2) c.ventes = new Map([...c.ventes].sort((a, b) => a[0] - b[0]).slice(0, max))
}

export const tousLesMarches = MARCHES
