"use client"

import { useState } from "react"
import type { getAssetBias, getBiasTrack, getMultiBias, listTheses } from "@/lib/terminal/bias"
import type { Go } from "./panels-market"
import { BiasPanel } from "./panels-fxfund"
import { Dial, ErrorBox, fmt, fmtSigned, Gauge, Kpi, Loading, postJson, SourceNote, Tabs, tone, useApi } from "./ui"

type R<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/"
const GROUPS = ["Forex", "Indices", "Matières premières", "Crypto", "Actions"] as const
const lab = (s: number) => (s >= 0.2 ? "t-up" : s <= -0.2 ? "t-down" : "t-muted")
const pct = (v: number | null | undefined) => (v == null ? "—" : `${fmtSigned(v * 100, 0)}`)

// ─── BIAS : tous les actifs ─────────────────────────────────────────────────
export function BiasHub({ go }: { go: Go }) {
  const [g, setG] = useState<(typeof GROUPS)[number]>("Forex")
  return (
    <div>
      <div className="t-bar"><Tabs value={g} options={GROUPS.map((x) => [x, x] as [string, string])} onChange={(v) => setG(v as (typeof GROUPS)[number])} /></div>
      {g === "Forex" ? <BiasPanel go={go} /> : <MultiBias group={g} go={go} />}
    </div>
  )
}

function MultiBias({ group, go }: { group: string; go: Go }) {
  const { data: d, error } = useApi<R<typeof getMultiBias>>(`${D}mbias?g=${encodeURIComponent(group)}`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Macro, positionnement et technique de chaque actif…" />
  return (
    <div>
      <table className="t-table">
        <thead><tr><th className="l">Actif</th><th>Cours</th><th>Jour</th><th style={{ width: 110 }}>Score</th><th className="l">Biais</th><th>Macro</th><th>Positionnement</th><th>Technique</th><th className="l">Facteurs principaux</th></tr></thead>
        <tbody>
          {d.rows.map((r) => (
            <tr key={r.symbol} data-click="1" onClick={() => go(r.symbol, "THES")}>
              <td className="l"><b className="t-amber">{r.symbol}</b> <span className="t-dim">{r.name}</span></td>
              <td>{fmt(r.price, r.decimals)}</td>
              <td className={tone(r.changePct)}>{fmtSigned(r.changePct, 2)} %</td>
              <td><Gauge pct={50 + r.score * 50} color={r.score >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td>
              <td className={`l ${lab(r.score)}`}>{r.label} <span className="t-dim">{fmtSigned(r.score * 100, 0)}</span>{r.conflict && <span className="t-amber" title="Macro et technique en désaccord"> ⚠</span>}{r.events > 0 && <span className="t-dim" title="Annonces fortes dans les 72 h"> · {r.events} annonce{r.events > 1 ? "s" : ""}</span>}</td>
              <td className={r.macro != null ? lab(r.macro) : "t-dim"}>{pct(r.macro)}</td>
              <td className={r.pos != null ? lab(r.pos) : "t-dim"}>{pct(r.pos)}</td>
              <td className={r.tech != null ? lab(r.tech) : "t-dim"}>{pct(r.tech)}</td>
              <td className="l" style={{ whiteSpace: "normal" }}>{r.reasons.map((x, i) => <span key={i} className={x.vote > 0 ? "t-up" : x.vote < 0 ? "t-down" : "t-muted"}>{i ? " · " : ""}{x.label} {x.value}</span>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-dim t-pad">Score de −100 à +100 : macro 45 %, technique 40 %, positionnement COT 15 %. ⚠ : la macro et la technique se contredisent, c&apos;est souvent le moment d&apos;attendre. Clic : fiche de biais et thèse (THES).</p>
    </div>
  )
}

// ─── THES : fiche de biais et thèses suivies ────────────────────────────────
type Theses = R<typeof listTheses>

export function ThesisPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data: d, error } = useApi<R<typeof getAssetBias>>(`${D}abias?s=${encodeURIComponent(symbol)}&deep=1`, 900_000)
  const th = useApi<Theses>(`/api/terminal/theses?s=${encodeURIComponent(symbol)}`, 0)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Biais macro, positionnement, technique et annonces…" />
  const groups: Record<string, string> = { macro: "Macro et fondamentaux", positionnement: "Positionnement", technique: "Technique" }
  return (
    <div className="t-pad">
      <SourceNote source={d.source} />
      <div className="t-row" style={{ gap: 24, alignItems: "flex-start" }}>
        <Dial value={50 + d.score * 50} label={`${d.symbol} : ${d.label}`} />
        <div style={{ flex: 1, minWidth: 300 }}>
          <div className="t-kpis">
            <Kpi label="Cours" value={fmt(d.price, d.decimals)} sub={d.changePct != null ? `${fmtSigned(d.changePct, 2)} % aujourd'hui` : undefined} cls={tone(d.changePct)} />
            {d.groups.map((g) => <Kpi key={g.group} label={groups[g.group]} value={g.score != null ? fmtSigned(g.score * 100, 0) : "—"} cls={g.score != null ? lab(g.score) : ""} sub={`${g.n} facteur${g.n > 1 ? "s" : ""}`} />)}
          </div>
          {d.warnings.length > 0 && (
            <div className="t-box" style={{ marginTop: 8, borderColor: "var(--t-amber)" }}>
              <div className="t-h">Points de vigilance</div>
              {d.warnings.map((w, i) => <div key={i} className={i === 0 && d.conflict ? "t-amber" : ""}>• {w}</div>)}
            </div>
          )}
        </div>
      </div>
      <table className="t-table" style={{ marginTop: 10 }}>
        <thead><tr><th className="l">Famille</th><th className="l">Facteur</th><th>Valeur</th><th style={{ width: 120 }}>Vote</th><th className="l">Pourquoi</th></tr></thead>
        <tbody>
          {d.factors.map((f, i) => (
            <tr key={i}>
              <td className="l t-dim">{groups[f.group]}</td>
              <td className="l">{f.label}</td>
              <td className={tone(f.vote)}>{f.value}</td>
              <td><Gauge pct={50 + f.vote * 50} color={f.vote >= 0 ? "var(--t-up)" : "var(--t-down)"} /></td>
              <td className="l t-muted" style={{ whiteSpace: "normal" }}>{f.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {d.levels && (
        <div className="t-kpis" style={{ marginTop: 10 }}>
          <Kpi label="ATR 14 jours" value={fmt(d.levels.atr, d.decimals)} sub="mouvement moyen par jour" />
          <Kpi label="Dernier sommet" value={fmt(d.levels.swingHigh, d.decimals)} />
          <Kpi label="Dernier creux" value={fmt(d.levels.swingLow, d.decimals)} />
          <Kpi label="Stop achat suggéré" value={fmt(d.levels.stopLong, d.decimals)} sub="sous le creux, marge d'un ATR" />
          <Kpi label="Stop vente suggéré" value={fmt(d.levels.stopShort, d.decimals)} />
          <Kpi label="MM200" value={fmt(d.levels.sma200, d.decimals)} />
        </div>
      )}
      <ThesisForm symbol={d.symbol} price={d.price} decimals={d.decimals} levels={d.levels} score={d.score} onSaved={th.reload} />
      <ThesisList data={th.data} error={th.error} reload={th.reload} go={go} decimals={d.decimals} />
    </div>
  )
}

function ThesisForm({ symbol, price, decimals, levels, score, onSaved }: { symbol: string; price: number | null; decimals: number; levels: R<typeof getAssetBias>["levels"]; score: number; onSaved: () => void }) {
  const [side, setSide] = useState<"long" | "short">(score >= 0 ? "long" : "short")
  const [horizon, setHorizon] = useState("10")
  const [inv, setInv] = useState("")
  const [tgt, setTgt] = useState("")
  const [reasons, setReasons] = useState("")
  const [msg, setMsg] = useState<string | null>(null)
  const suggestion = side === "long" ? levels?.stopLong : levels?.stopShort
  const num = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : null)
  const save = async () => {
    setMsg(null)
    try {
      await postJson("/api/terminal/theses", { symbol, side, horizonDays: Number(horizon), invalidation: num(inv), target: num(tgt), reasons })
      setReasons(""); setInv(""); setTgt(""); setMsg("Thèse enregistrée : le terminal la vérifiera seul à l'échéance.")
      onSaved()
    } catch (e) { setMsg(e instanceof Error ? e.message : "Erreur") }
  }
  return (
    <div className="t-box" style={{ marginTop: 10 }}>
      <div className="t-h">Écrire ma thèse sur {symbol}</div>
      <div className="t-row">
        <button className="t-btn" data-on={side === "long" ? "1" : "0"} onClick={() => setSide("long")}>Haussier (achat)</button>
        <button className="t-btn" data-on={side === "short" ? "1" : "0"} onClick={() => setSide("short")}>Baissier (vente)</button>
        <label className="t-dim">Horizon <select className="t-input" value={horizon} onChange={(e) => setHorizon(e.target.value)}>{[["1", "1 jour"], ["3", "3 jours"], ["5", "1 semaine"], ["10", "2 semaines"], ["21", "1 mois"], ["63", "3 mois"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="t-dim">Invalidation <input className="t-input" style={{ width: 100 }} value={inv} placeholder={suggestion != null ? fmt(suggestion, decimals) : "prix"} onChange={(e) => setInv(e.target.value)} /></label>
        {suggestion != null && !inv && <button className="t-btn" onClick={() => setInv(String(+suggestion.toFixed(decimals)))}>Prendre le stop suggéré</button>}
        <label className="t-dim">Objectif <input className="t-input" style={{ width: 100 }} value={tgt} placeholder="facultatif" onChange={(e) => setTgt(e.target.value)} /></label>
      </div>
      <textarea className="t-input" style={{ width: "100%", minHeight: 60, marginTop: 6 }} value={reasons} onChange={(e) => setReasons(e.target.value)} placeholder="Pourquoi ? (ex. Fed plus restrictive que prévu, dollar fort, cassure du creux hebdomadaire…). Ce qui me ferait changer d'avis ?" />
      <div className="t-row" style={{ marginTop: 6 }}>
        <button className="t-btn primary" disabled={!reasons.trim()} onClick={save}>Enregistrer la thèse</button>
        <span className="t-dim">Prix de référence : {fmt(price, decimals)} · biais du terminal enregistré avec ({fmtSigned(score * 100, 0)})</span>
        {msg && <span className="t-amber">{msg}</span>}
      </div>
    </div>
  )
}

const STATUS_CLS: Record<string, string> = { juste: "t-up", "objectif atteint": "t-up", fausse: "t-down", "invalidée": "t-down", ouverte: "t-amber" }

export function ThesisList({ data, error, reload, go, decimals = 4 }: { data: Theses | null; error: string | null; reload: () => void; go: Go; decimals?: number }) {
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading text="Tes thèses…" />
  const act = async (id: string, action: "delete" | "juste" | "fausse") => { await postJson("/api/terminal/theses", { id, action }).catch(() => null); reload() }
  const s = data.stats
  const rate = (x: { n: number; hit: number | null }) => (x.n ? `${fmt((x.hit ?? 0) * 100, 0)} % sur ${x.n}` : "—")
  return (
    <div className="t-box" style={{ marginTop: 10 }}>
      <div className="t-h">Mes thèses et leur résultat</div>
      <div className="t-kpis">
        <Kpi label="Thèses justes" value={rate(s.all)} sub={`${s.open} en cours`} />
        <Kpi label="Avec le terminal d'accord" value={rate(s.withTerminal)} />
        <Kpi label="Contre le terminal" value={rate(s.againstTerminal)} />
        <Kpi label="Invalidées" value={String(s.invalidated)} sub="niveau d'invalidation touché" />
      </div>
      {data.rows.length ? (
        <table className="t-table">
          <thead><tr><th className="l">Date</th><th className="l">Actif</th><th className="l">Sens</th><th>Prix</th><th>Invalidation</th><th>Objectif</th><th className="l">Biais terminal</th><th className="l">Résultat</th><th>Mouvement</th><th className="l">Raisons</th><th /></tr></thead>
          <tbody>
            {data.rows.map(({ t, o }) => (
              <tr key={t.id}>
                <td className="l">{t.createdAt.slice(0, 10)}</td>
                <td className="l"><a className="t-href" onClick={() => go(t.symbol, "THES")} style={{ cursor: "pointer" }}>{t.symbol}</a></td>
                <td className={`l ${t.side === "long" ? "t-up" : "t-down"}`}>{t.side === "long" ? "Achat" : "Vente"} · {t.horizonDays} j</td>
                <td>{fmt(t.entry, decimals)}</td>
                <td>{fmt(t.invalidation, decimals)}</td>
                <td>{fmt(t.target, decimals)}</td>
                <td className={`l ${t.bias ? lab(t.bias.score) : "t-dim"}`}>{t.bias ? `${t.bias.label} (${fmtSigned(t.bias.score * 100, 0)})` : "—"}</td>
                <td className={`l ${STATUS_CLS[o.status]}`}>{o.status}{o.daysLeft ? <span className="t-dim"> · {o.daysLeft} j</span> : ""}{o.at ? <span className="t-dim"> · {o.at}</span> : ""}</td>
                <td className={tone(o.movePct)}>{o.movePct != null ? `${fmtSigned(o.movePct, 2)} %` : "—"}</td>
                <td className="l t-muted" style={{ whiteSpace: "normal", maxWidth: 320 }}>{t.reasons}</td>
                <td className="l" style={{ whiteSpace: "nowrap" }}>
                  {o.status === "ouverte" && <><button className="t-btn" onClick={() => act(t.id, "juste")} title="Clôturer : juste">✓</button> <button className="t-btn" onClick={() => act(t.id, "fausse")} title="Clôturer : fausse">✗</button> </>}
                  <button className="t-btn danger" onClick={() => act(t.id, "delete")} title="Supprimer">🗑</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <div className="t-msg">Aucune thèse pour l&apos;instant. Écris la première au-dessus : le terminal la vérifiera seul.</div>}
      <p className="t-dim">Une thèse est « juste » si le prix a avancé dans ton sens à l&apos;échéance, « invalidée » si ton niveau d&apos;invalidation a été touché avant. Avec une vingtaine de thèses, tu sauras si suivre le biais du terminal t&apos;aide vraiment.</p>
    </div>
  )
}

/** Toutes les thèses (journal des biais). */
export function ThesisJournal({ go }: { go: Go }) {
  const th = useApi<Theses>("/api/terminal/theses", 0)
  return <div className="t-pad"><ThesisList data={th.data} error={th.error} reload={th.reload} go={go} /><BiasTrack go={go} /></div>
}

/** Le biais du terminal, relevé chaque jour, vérifié 5 séances plus tard. */
function BiasTrack({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getBiasTrack>>(`${D}btrack`, 1_800_000)
  if (error) return <ErrorBox error={error} />
  if (!d) return <Loading text="Historique du biais du terminal…" />
  const hit = (v: number | null) => (v == null ? "—" : `${fmt(v * 100, 0)} %`)
  const hitCls = (v: number | null, n: number) => (v == null || n < 10 ? "" : v >= 0.55 ? "t-up" : v <= 0.45 ? "t-down" : "t-muted")
  return (
    <div style={{ marginTop: 14 }}>
      <div className="t-h">Le biais du terminal a-t-il raison ? (vérifié {d.horizon} séances plus tard)</div>
      {d.all.n < 30 && <div className="t-box" style={{ borderColor: "var(--t-amber)", marginBottom: 8 }}>Mesure en construction : {d.all.n} biais vérifié{d.all.n > 1 ? "s" : ""} sur {d.days} jour{d.days > 1 ? "s" : ""} de relevés{d.since ? ` depuis le ${d.since}` : ""}, {d.pending} en attente des {d.horizon} séances. Le terminal relève son biais chaque jour de semaine (en ouvrant BIAS ou par la tâche planifiée) ; il faut une centaine de vérifications pour juger.</div>}
      <div className="t-kpis">
        <Kpi label="Réussite (biais non neutre)" value={hit(d.all.hit)} cls={hitCls(d.all.hit, d.all.n)} sub={`${d.all.n} vérifications`} />
        <Kpi label="Biais fort (|score| ≥ 0,5)" value={hit(d.strong.hit)} cls={hitCls(d.strong.hit, d.strong.n)} sub={`${d.strong.n} · gain moyen ${d.strong.avg != null ? `${fmtSigned(d.strong.avg, 2)} %` : "—"}`} />
        <Kpi label="Biais modéré" value={hit(d.moderate.hit)} cls={hitCls(d.moderate.hit, d.moderate.n)} sub={`${d.moderate.n} · gain moyen ${d.moderate.avg != null ? `${fmtSigned(d.moderate.avg, 2)} %` : "—"}`} />
        <Kpi label="Neutres écartés" value={String(d.neutral)} />
      </div>
      {d.byClass.length > 0 && (
        <table className="t-table">
          <thead><tr><th className="l">Classe</th><th>Vérifications</th><th>Réussite</th><th>Gain moyen en suivant le biais</th></tr></thead>
          <tbody>{d.byClass.map((r) => <tr key={r.key}><td className="l">{r.key}</td><td>{r.n}</td><td className={hitCls(r.hit, r.n)}>{hit(r.hit)}</td><td className={tone(r.avg)}>{r.avg != null ? `${fmtSigned(r.avg, 2)} %` : "—"}</td></tr>)}</tbody>
        </table>
      )}
      {d.bySymbol.length > 0 && (
        <table className="t-table" style={{ marginTop: 8 }}>
          <thead><tr><th className="l">Actif</th><th>Vérifications</th><th>Réussite</th><th>Gain moyen</th></tr></thead>
          <tbody>{d.bySymbol.slice(0, 15).map((r) => <tr key={r.key} data-click="1" onClick={() => go(r.key, "THES")}><td className="l"><b className="t-amber">{r.key}</b></td><td>{r.n}</td><td className={hitCls(r.hit, r.n)}>{hit(r.hit)}</td><td className={tone(r.avg)}>{r.avg != null ? `${fmtSigned(r.avg, 2)} %` : "—"}</td></tr>)}</tbody>
        </table>
      )}
      <p className="t-dim">Réussite : part des biais haussiers suivis d&apos;une hausse et des baissiers suivis d&apos;une baisse, de la clôture du jour du relevé à {d.horizon} séances plus tard. Au-dessus de 55 % sur une centaine de cas, le biais apporte quelque chose ; autour de 50 %, il ne vaut pas mieux qu&apos;une pièce.</p>
    </div>
  )
}
