"use client"

import type { getOverview } from "@/lib/terminal/overview"
import type { getAssetBias } from "@/lib/terminal/bias"
import { FUNCTIONS, functionsFor, SECTOR_SYMBOLS, SECTORS } from "@/lib/terminal/functions"
import { resolveSymbol } from "@/lib/terminal/symbols"
import type { Quote } from "@/lib/terminal/market"
import { Card, ErrorBox, Flash, fmt, fmtSigned, Gauge, Kpi, Loading, Pct, Pill, SourceNote, Spark, tone, useApi } from "./ui"
import type { Go } from "./panels-market"

type O = Awaited<ReturnType<typeof getOverview>>
type B = Awaited<ReturnType<typeof getAssetBias>>
type N = { items: { title: string; url: string; date: string | null; source: string; impact?: string }[] }

const CLS: Record<string, string> = { forex: "Forex", indice: "Indice", action: "Action", etf: "ETF", matiere: "Matière première", crypto: "Crypto", taux: "Taux" }

/** Fiche instrument : tout un actif sur un écran, et le menu de ses fonctions (comme un ticker suivi de <GO>). */
export function OverviewPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data, error } = useApi<O>(`/api/terminal/data/ov?s=${encodeURIComponent(symbol)}`, 60_000)
  const bias = useApi<B>(`/api/terminal/data/abias?s=${encodeURIComponent(symbol)}`, 300_000)
  const news = useApi<N>(`/api/terminal/data/news?s=${encodeURIComponent(symbol)}`, 300_000)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Loading />
  const d = data.decimals
  const b = bias.data
  const fns = functionsFor(data.cls)
  const groups = [...new Set(fns.map((f) => f.group))]
  return (
    <div>
      <SourceNote source={data.source} />
      <div className="t-pad">
        <div className="t-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div><b className="t-amber" style={{ fontSize: 15 }}>{data.symbol}</b> <span className="t-muted">{data.name} · {CLS[data.cls] ?? data.cls}{data.exchange ? ` · ${data.exchange}` : ""}{data.currency ? ` · ${data.currency}` : ""}</span></div>
            <div className="t-row" style={{ gap: 10, marginTop: 2 }}>
              <span className="t-hero"><Flash v={data.last} d={d} /></span>
              <span className={tone(data.change)}>{fmtSigned(data.change, d)}</span> <Pct v={data.changePct} />
            </div>
            <div className="t-dim">Séance : {fmt(data.dayLow, d)} – {fmt(data.dayHigh, d)} · {new Date(data.time * 1000).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>
          </div>
          <div style={{ width: 220 }}><Spark data={data.spark} w={220} h={46} area /></div>
        </div>

        <div className="t-kpis" style={{ marginTop: 8 }}>
          {data.perf.map((p) => <Kpi key={p.label} label={p.label} value={<Pct v={p.v} d={1} />} />)}
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <Card title="Prix et volatilité">
            <div className="t-label" style={{ marginBottom: 2 }}>Position dans le range 52 semaines</div>
            <Gauge pct={data.range52.pos ?? 0} />
            <div className="t-row t-dim" style={{ justifyContent: "space-between", fontSize: 11 }}><span>{fmt(data.range52.lo, d)}</span><span>{data.range52.pos != null ? `${fmt(data.range52.pos, 0)} %` : ""}</span><span>{fmt(data.range52.hi, d)}</span></div>
            <table className="t-table" style={{ marginTop: 6 }}><tbody>
              <tr><td className="l">Volatilité réalisée 20 j (annualisée)</td><td>{data.vol.v20 != null ? `${fmt(data.vol.v20 * 100, 1)} %` : "—"}</td><td className="t-muted wrap">{data.vol.rank != null ? `rang ${data.vol.rank} / 100 sur 2 ans` : ""}</td></tr>
              <tr><td className="l">ATR 14 jours</td><td>{fmt(data.vol.atr, d)}</td><td className="t-muted wrap">{fmt(data.vol.atrPct, 2)} % du cours</td></tr>
              <tr><td className="l">Moyenne 50 jours</td><td>{fmt(data.ma.m50, d)}</td><td className={tone(data.ma.d50)}>{data.ma.d50 != null ? `${fmtSigned(data.ma.d50, 1)} %` : ""}</td></tr>
              <tr><td className="l">Moyenne 200 jours</td><td>{fmt(data.ma.m200, d)}</td><td className={tone(data.ma.d200)}>{data.ma.d200 != null ? `${fmtSigned(data.ma.d200, 1)} %` : ""}</td></tr>
            </tbody></table>
          </Card>
          <Card title="Biais directionnel" right={<button className="t-btn" onClick={() => go(data.symbol, "THES")}>Détail THES</button>}>
            {bias.error ? <p className="t-dim">{bias.error}</p> : !b ? <Loading /> : (
              <>
                <div className="t-row" style={{ gap: 8 }}>
                  <Pill tone={b.score > 0.15 ? "up" : b.score < -0.15 ? "down" : undefined}>{b.label}</Pill>
                  <span className="t-num">{fmtSigned(b.score * 100, 0)}</span><span className="t-dim">sur ±100</span>
                  {b.conflict && <Pill tone="amber">macro et technique en désaccord</Pill>}
                </div>
                <table className="t-table" style={{ marginTop: 6 }}><tbody>
                  {b.factors.slice().sort((x, y) => Math.abs(y.vote) - Math.abs(x.vote)).slice(0, 6).map((f) => (
                    <tr key={f.label}><td className="l t-muted">{f.group}</td><td className="l">{f.label}</td><td>{f.value}</td><td className={f.vote > 0 ? "t-up" : f.vote < 0 ? "t-down" : "t-muted"}>{f.vote > 0 ? "▲" : f.vote < 0 ? "▼" : "■"}</td></tr>
                  ))}
                </tbody></table>
              </>
            )}
          </Card>
        </div>

        <div className="t-grid2" style={{ marginTop: 10 }}>
          <Card title={`Annonces fortes à 72 h (${data.currencies.join(", ")})`}>
            {!b ? <Loading /> : b.events.length ? (
              <table className="t-table"><tbody>
                {b.events.map((e, i) => <tr key={i}><td className="l t-amber">{e.currency}</td><td className="l">{e.event}</td><td>{new Date(e.at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</td></tr>)}
              </tbody></table>
            ) : <p className="t-dim">Aucune annonce à fort impact dans les 72 prochaines heures.</p>}
          </Card>
          <Card title="Actualités" right={<button className="t-btn" onClick={() => go(data.symbol, "NEWS")}>NEWS</button>}>
            {!news.data ? <Loading /> : (
              <div className="t-col">
                {news.data.items.slice(0, 7).map((n) => (
                  <a key={n.url} className="t-href" href={n.url} target="_blank" rel="noreferrer noopener" style={{ fontSize: 12 }}>
                    {n.impact === "high" && <Pill tone="amber">fort</Pill>} {n.title} <span className="t-dim">· {n.source}</span>
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="t-h">Fonctions pour {data.symbol}</div>
        <div className="t-cards" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
          {groups.map((g) => (
            <div key={g} className="t-box">
              <div className="t-label" style={{ marginBottom: 4 }}>{g}</div>
              {fns.filter((f) => f.group === g).map((f) => (
                <button key={f.code} className="t-btn" style={{ display: "block", width: "100%", textAlign: "left", marginBottom: 2 }} onClick={() => go(data.symbol, f.code)} title={f.help}>
                  <b className="t-amber" style={{ display: "inline-block", width: 44 }}>{f.code}</b>{f.title}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Menu d'une classe d'actifs (touche de secteur) : ses fonctions et ses principaux instruments, avec leur cours. */
export function MenuPanel({ group, run, go }: { group: string; run: (cmd: string) => void; go: Go }) {
  const sector = SECTORS.find((s) => s.group === group) ?? SECTORS[0]
  const fns = FUNCTIONS.filter((f) => f.group === sector.group && !f.hidden)
  const syms = SECTOR_SYMBOLS[sector.group] ?? []
  const { data } = useApi<Quote[]>(syms.length ? `/api/terminal/data/quotes?s=${syms.join(",")}` : null, 60_000)
  return (
    <div className="t-pad">
      <div className="t-row" style={{ justifyContent: "space-between" }}>
        <b className="t-amber" style={{ fontSize: 15 }}>{sector.key} · {sector.group}</b>
        <span className="t-dim">Clique une fonction, ou un instrument pour ouvrir sa fiche</span>
      </div>
      <div className="t-h">Fonctions</div>
      <table className="t-table"><tbody>
        {fns.map((f) => (
          <tr key={f.code} data-click onClick={() => run(f.code)}><td className="t-amber" style={{ width: 54 }}>{f.code}</td><td className="l"><b>{f.title}</b></td><td className="l t-muted">{f.help}{f.symbol ? " · s'applique au symbole du panneau" : ""}</td></tr>
        ))}
      </tbody></table>
      {syms.length > 0 && (
        <>
          <div className="t-h">Instruments</div>
          <table className="t-table">
            <thead><tr><th className="l">Symbole</th><th className="l">Nom</th><th>Cours</th><th>Jour</th><th>30 j</th></tr></thead>
            <tbody>
              {syms.map((s) => {
                const q = data?.find((x) => x.symbol === resolveSymbol(s)?.symbol)
                return (
                  <tr key={s} data-click onClick={() => go(resolveSymbol(s)?.symbol ?? s, "OV")}>
                    <td className="l t-amber">{s}</td><td className="l">{q?.name ?? resolveSymbol(s)?.name ?? s}</td>
                    <td>{q ? <Flash v={q.price} d={q.decimals} /> : "…"}</td><td>{q ? <Pct v={q.changePct} /> : ""}</td><td>{q ? <Spark data={q.spark} /> : null}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

