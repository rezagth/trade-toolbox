"use client"

/** Écrans experts du terminal : dossier d'analyse (DOSS), juste valeur (JV), scénarios (SCEN), carte des niveaux (NIV). */
import { useMemo, useRef, useState } from "react"
import { Attente, Bloc, C, Carte, Chiffre, Courbes, jourFr, pc, ROUGE, VERT } from "@/components/quant/kit"
import type { getAssetBias } from "@/lib/terminal/bias"
import type { getFairBoard, getFairValue, getScenarios, getZones } from "@/lib/terminal/expert"
import { choc, precedents, synthese } from "@/lib/terminal/expert-calc"
import type { getAssetContext } from "@/lib/terminal/context"
import { KIND_COLOR } from "@/lib/terminal/context-calc"
import type { getOverview } from "@/lib/terminal/overview"
import type { getMtf } from "@/lib/terminal/pro"
import type { getSeasonality } from "@/lib/terminal/synth"
import type { Go } from "./panels-market"
import { ago, ErrorBox, fmt, fmtSigned, Tabs, tone, useApi } from "./ui"

type Res<F extends (...a: never[]) => unknown> = Awaited<ReturnType<F>>
const D = "/api/terminal/data/", H = 3_600_000
const u = (f: string, s: string, x = "") => (s ? `${D}${f}?s=${encodeURIComponent(s)}${x}` : null)
const pts = (v: number, un: string) => `${fmt(v, un === "%" || un === "pt" ? 2 : v >= 100 ? 1 : 3)}${un ? ` ${un}` : ""}`
const FIA: Record<string, string> = { bonne: "t-up", moyenne: "t-amber", faible: "t-down" }

// ─── JV ──────────────────────────────────────────────────────────────────────
type JV = Res<typeof getFairValue>
const verdictJV = (j: JV) => { const z = j.maintenant.z, a = Math.abs(z); return a < 1 ? "Le prix correspond à ses moteurs" : `${a < 2 ? "Un peu" : "Nettement"} ${z > 0 ? "plus cher" : "moins cher"} que ne le justifient ses moteurs` }
function JvActif({ symbol }: { symbol: string }) {
  const { data: j, error } = useApi<JV>(u("jv", symbol), 3 * H)
  if (error) return <ErrorBox error={error} />
  if (!j) return <Attente t="Dix ans de prix et de moteurs…" />
  const m = j.maintenant, d = j.decimals, e = j.epreuve
  return <div className="q-page">
    <Bloc titre={<span className="q-verdict">{verdictJV(j)}</span>} aide="Le prix est comparé à ce que ses moteurs (taux, dollar, crédit…) expliquaient sur la dernière année. Un écart dit que quelque chose d'autre pousse le prix, pas qu'il va revenir demain.">
      <div className="q-chif"><Chiffre nom={j.symbol} v={fmt(m.prix, d)} /><Chiffre nom="Juste valeur" v={fmt(m.juste, d)} sous={`${fmt(m.bas, d)} à ${fmt(m.haut, d)}`} /><Chiffre nom="Écart" v={`${fmtSigned(m.ecartPct, 1)} %`} sous={`${fmtSigned(m.z, 1)} écart(s)-type(s)`} /><Chiffre nom="Part expliquée" v={pc(m.r2)} sous="par les moteurs, sur un an" /><Chiffre nom="Fiabilité" v={<span className={FIA[j.fiabilite]}>{j.fiabilite}</span>} sous={`liens stables ${pc(j.lien)} du temps`} /></div>
    </Bloc>
    <div className="q-gr">
      <Bloc c="c7" titre="Prix et juste valeur" aide="Recalculée chaque jour avec le passé seulement."><Courbes h={250} x={j.dates} xf={jourFr} f={(v) => fmt(v, v > 1000 ? 0 : d > 3 ? 3 : d)} series={[{ nom: "Prix", couleur: C[2], v: j.prix }, { nom: "Juste valeur", couleur: C[4], v: j.juste }]} /></Bloc>
      <Bloc c="c5" titre="Écart dans le temps" aide="En écarts-types : au-delà de ± 1,5, l'écart est rare."><Courbes h={250} x={j.dates} xf={jourFr} f={(v) => fmt(v, 1)} zero series={[{ nom: "Écart", couleur: C[0], v: j.z.map((v) => (v == null ? null : Math.max(-5, Math.min(5, v)))) }]} reperes={[{ v: 1.5, nom: "cher" }, { v: -1.5, nom: "bon marché" }]} /></Bloc>
      <Bloc c="c7" titre="Ce qui a bougé la juste valeur en trois mois">
        <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Moteur</th><th>Niveau</th><th>Sur 3 mois</th><th>Effet sur {j.symbol}</th><th title="Part des jours où ce moteur agissait dans le même sens qu'aujourd'hui">Lien stable</th></tr></thead><tbody>{j.moteurs.map((x) => <tr key={x.nom}><td className="l"><b>{x.nom}</b></td><td>{pts(x.valeur, x.unite)}</td><td>{fmtSigned(x.delta3m, 2)} {x.unite ? "pt" : "%"}</td><td className={tone(x.effetPct)}>{fmtSigned(x.effetPct, 1)} %</td><td className={x.stable < 0.7 ? "t-down" : "t-muted"}>{pc(x.stable)}</td></tr>)}</tbody></table></div>
        <p className="q-txt">Sous 70 %, le lien change souvent de sens : son effet est à prendre avec prudence.{j.manque.length > 0 && ` Moteur(s) indisponible(s) : ${j.manque.join(", ")}.`}</p>
      </Bloc>
      <Bloc c="c5" titre="Est-ce que ça marche ?" aide="Ce qui a suivi les grands écarts passés, 20 séances plus tard.">
        {!e.n ? <p className="q-txt">Aucun grand écart sur la période.</p> : <><div className="q-chif"><Chiffre nom="Retours vers la valeur" v={pc(e.retour)} cls={e.retour! >= 0.6 ? "t-up" : e.retour! < 0.5 ? "t-down" : ""} sous={`sur ${e.n} épisode(s)`} /><Chiffre nom="Au hasard" v={pc(e.hasard)} sous="même sens, n'importe quel jour" /><Chiffre nom="Gain moyen" v={`${fmtSigned(e.gain, 1)} %`} cls={tone(e.gain)} /></div><p className="q-txt">{e.n < 8 ? "Peu d'épisodes : à lire comme une indication, pas comme une statistique." : e.retour! > (e.hasard ?? 0) + 0.05 ? "Les écarts se sont refermés plus souvent que par hasard." : "Les écarts ne se sont pas refermés plus souvent que par hasard : ne t'appuie pas dessus seul."}</p></>}
      </Bloc>
    </div>
  </div>
}
function JvTous({ go }: { go: Go }) {
  const { data, error } = useApi<Res<typeof getFairBoard>>(`${D}jvboard`, H)
  if (error) return <ErrorBox error={error} />
  if (!data) return <Attente t="Juste valeur de 16 marchés (la première fois, jusqu'à une minute)…" />
  return <div className="q-page"><Bloc titre="Du plus cher au meilleur marché" aide="Écart entre le prix et ses moteurs. Les modèles peu fiables sont en gris."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th>Prix</th><th>Juste valeur</th><th>Écart</th><th style={{ width: "22%" }}>En écarts-types</th><th>Expliqué</th><th>Retours passés</th><th className="l">Moteur principal (3 mois)</th><th className="l">Fiabilité</th></tr></thead><tbody>{data.rows.map((r) => <tr key={r.symbol} data-click onClick={() => go(r.symbol, "JV")} style={{ opacity: r.fiabilite === "faible" ? 0.55 : 1 }}><td className="l"><b className="t-amber">{r.symbol}</b></td><td>{fmt(r.prix, r.decimals)}</td><td>{fmt(r.juste, r.decimals)}</td><td>{fmtSigned(r.ecartPct, 1)} %</td><td><Echelle v={r.z / 3} t={fmtSigned(r.z, 1)} /></td><td>{pc(r.r2)}</td><td>{r.epreuve.n ? `${pc(r.epreuve.retour)} (${r.epreuve.n})` : "–"}</td><td className="l t-muted">{r.moteur} {fmtSigned(r.effet, 1)} %</td><td className={`l ${FIA[r.fiabilite]}`}>{r.fiabilite}</td></tr>)}</tbody></table></div></Bloc></div>
}
/** Barre centrée sur zéro, de −1 à +1. */
function Echelle({ v, t, coul }: { v: number; t: string; coul?: boolean }) {
  const a = Math.min(1, Math.abs(v)) * 50
  return <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="q-barre" style={{ flex: 1, minWidth: 50 }}><i style={{ left: v >= 0 ? "50%" : `${50 - a}%`, right: "auto", width: `${a}%`, borderRadius: 2, background: coul ? (v >= 0 ? VERT : ROUGE) : v >= 0 ? "var(--xd08a1e,#d08a1e)" : "var(--x3f86e0,#3f86e0)" }} /><i style={{ left: "50%", right: "auto", width: 1, background: "var(--x777,#777)", borderRadius: 0 }} /></span><span style={{ minWidth: 36, textAlign: "right" }}>{t}</span></span>
}
export function FairValuePanel({ symbol, go }: { symbol: string; go: Go }) {
  const [t, setT] = useState<"un" | "tous">("un")
  return <div><div className="t-bar"><Tabs value={t} options={[["un", symbol || "Actif"], ["tous", "Tous les marchés"]]} onChange={setT} /></div>{t === "un" ? <JvActif symbol={symbol} /> : <JvTous go={(s, f) => { go(s, f); setT("un") }} />}</div>
}

// ─── SCEN ────────────────────────────────────────────────────────────────────
const PRESETS: [string, string, Record<string, number>][] = [
  ["Fed plus dure", "taux et dollar montent ensemble", { taux: 25, dollar: 1.2 }], ["Peur sur les marchés", "chute des actions, VIX en hausse, crédit qui s'écarte", { actions: -5, vix: 10, credit: 15 }], ["Choc pétrolier", "le baril s'envole, le VIX suit", { petrole: 12, vix: 4 }],
  ["Apaisement", "le VIX retombe, les actions respirent", { vix: -5, actions: 3 }], ["Pivot de la Fed", "taux et dollar baissent", { taux: -25, dollar: -1.2 }], ["Ralentissement", "taux, pétrole et actions baissent", { taux: -20, petrole: -8, actions: -3 }], ["Choc d'inflation", "l'inflation attendue et le pétrole montent", { inflation: 20, petrole: 8 }],
]
const BORNES: Record<string, [number, number, number]> = { taux: [-60, 60, 5], dollar: [-4, 4, 0.2], vix: [-15, 25, 1], petrole: [-25, 25, 1], actions: [-12, 12, 0.5], credit: [-40, 60, 5], inflation: [-40, 40, 5] }
export function ScenarioPanel({ go }: { go: Go }) {
  const { data: S, error } = useApi<Res<typeof getScenarios>>(`${D}scen`, 6 * H), [ch, setCh] = useState<Record<string, number>>(PRESETS[0][2])
  const eff = useMemo(() => (S ? choc(S, ch) : []), [S, ch]), pre = useMemo(() => (S ? precedents(S, ch) : []), [S, ch])
  if (error) return <ErrorBox error={error} />
  if (!S) return <Attente t="Cinq ans de variations hebdomadaires…" />
  const mx = Math.max(1, ...eff.map((e) => Math.abs(e.effet))), nom = PRESETS.find((p) => JSON.stringify(p[2]) === JSON.stringify(ch))?.[0]
  return <div className="q-page">
    <Bloc titre="Que se passe-t-il si…" aide="Choisis un scénario ou règle toi-même les chocs, sur une semaine. Un facteur laissé à zéro n'est pas figé : il suit les autres comme d'habitude.">
      <div className="q-puces">{PRESETS.map(([n, t, v]) => <button key={n} className="q-puce" title={t} data-on={n === nom ? "1" : "0"} onClick={() => setCh(v)}>{n}</button>)}<button className="q-puce" onClick={() => setCh({})}>Tout remettre à zéro</button></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px 20px", marginTop: 12 }}>{S.facteurs.map((f) => { const [a, b, p] = BORNES[f.id]; return <label key={f.id} style={{ fontFamily: "var(--t-sans)" }}><span className="t-row" style={{ justifyContent: "space-between" }}><span className="t-muted">{f.nom}</span><b>{ch[f.id] ? `${fmtSigned(ch[f.id], p % 1 ? 1 : 0)} ${f.unite}` : "libre"}</b></span><input type="range" min={a} max={b} step={p} value={ch[f.id] ?? 0} aria-label={f.nom} onChange={(e) => { const v = +e.target.value, n = { ...ch }; if (v) n[f.id] = v; else delete n[f.id]; setCh(n) }} style={{ width: "100%", accentColor: "var(--t-amber)", padding: 0, border: 0 }} /></label> })}</div>
    </Bloc>
    {!eff.length ? <p className="q-txt">Règle au moins un choc.</p> : <div className="q-gr">
      <Bloc c="c7" titre="Effet attendu sur une semaine" aide={`Calculé sur ${S.dates.length} semaines (depuis le ${jourFr(S.dates[0])}). La fourchette contient deux cas sur trois. En gris : le lien n'est pas assez net.`}>
        <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Actif</th><th style={{ width: "34%" }}>Effet</th><th>Fourchette</th><th title="Part des mouvements de l'actif expliquée par ces facteurs">Expliqué</th></tr></thead><tbody>{eff.map((e) => <tr key={e.sym} data-click onClick={() => go(e.sym, "DOSS")} style={{ opacity: e.sens ? 1 : 0.5 }}><td className="l"><b className="t-amber">{e.sym}</b></td><td><Echelle coul v={e.effet / mx} t={`${fmtSigned(e.effet, 1)} %`} /></td><td className="t-muted">{fmtSigned(e.bas, 1)} à {fmtSigned(e.haut, 1)} %</td><td>{pc(e.r2)}</td></tr>)}</tbody></table></div>
      </Bloc>
      <Bloc c="c5" titre="Les vraies semaines qui y ressemblent" aide="Mêmes sens pour tous les chocs, du plus proche au plus éloigné. Ce qui s'est vraiment passé cette semaine-là.">
        {!pre.length ? <p className="q-txt">Aucune semaine n&apos;a combiné ces chocs en cinq ans : le résultat à gauche est une extrapolation.</p> : <><Carte lignes={pre.map((p) => jourFr(p.date))} colonnes={["XAUUSD", "NAS100", "US500", "EURUSD", "USOIL"].filter((s) => S.actifs.some((a) => a.sym === s))} v={pre.map((p) => ["XAUUSD", "NAS100", "US500", "EURUSD", "USOIL"].filter((s) => S.actifs.some((a) => a.sym === s)).map((s) => S.actifs.find((a) => a.sym === s)!.v[p.i]))} f={(v) => fmtSigned(v, 1)} ech={4} l0="92px" />
          <p className="q-txt">Chocs de ces semaines :</p><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Semaine du</th>{S.facteurs.filter((f) => ch[f.id]).map((f) => <th key={f.id}>{f.nom.replace(/ \(.*/, "")}</th>)}</tr></thead><tbody>{pre.map((p) => <tr key={p.date}><td className="l">{jourFr(p.date)}</td>{S.facteurs.filter((f) => ch[f.id]).map((f) => <td key={f.id}>{fmtSigned(f.v[p.i], f.unite === "pb" ? 0 : 1)} {f.unite}</td>)}</tr>)}</tbody></table></div></>}
      </Bloc>
    </div>}
    {S.manque.length > 0 && <p className="q-txt">Indisponible : {S.manque.join(", ")}.</p>}
  </div>
}

// ─── NIV ─────────────────────────────────────────────────────────────────────
type NIV = Res<typeof getZones>
function Plan({ n, h = 380 }: { n: NIV; h?: number }) {
  const W = 720, L = 8, Dr = 96, b = n.bougies, hi0 = Math.max(...b.map((x) => x[1])), lo0 = Math.min(...b.map((x) => x[2])), hi = Math.min(hi0 + n.atr * 1.5, Math.max(hi0, n.prix + n.atr * 4)), lo = Math.max(lo0 - n.atr * 1.5, Math.min(lo0, n.prix - n.atr * 4)), Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (h - 16), p = (W - L - Dr) / b.length, Z = n.zones.filter((z) => z.force >= 2 && z.centre < hi && z.centre > lo)
  const pose: number[] = []
  return <svg className="q-svg" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`Zones de ${n.symbol}`}>
    {Z.map((z) => { const y1 = Y(z.haut), y2 = Y(z.bas), c = z.cote > 0 ? ROUGE : z.cote < 0 ? VERT : "var(--xd08a1e,#d08a1e)"; return <rect key={z.centre} x={L} width={W - L - Dr} y={Math.min(y1, y2 - 2)} height={Math.max(2, y2 - y1)} fill={c} opacity={0.07 + z.force * 0.07} /> })}
    {b.map((x, i) => { const u2 = x[3] >= x[0], cx = L + (i + 0.5) * p; return <g key={i} stroke={u2 ? "var(--x8fa39a,#8fa39a)" : "var(--x8d7f86,#8d7f86)"} fill={u2 ? "var(--x8fa39a,#8fa39a)" : "var(--x4c4247,#4c4247)"}><line x1={cx} x2={cx} y1={Y(x[1])} y2={Y(x[2])} /><rect x={cx - p * 0.32} width={p * 0.64} y={Y(Math.max(x[0], x[3]))} height={Math.max(1, Math.abs(Y(x[0]) - Y(x[3])))} strokeWidth={0.5} /></g> })}
    {[...Z].sort((a, c) => c.force - a.force).map((z) => { const y = Y(z.centre); if (pose.some((q) => Math.abs(q - y) < 13) || Math.abs(Y(n.prix) - y) < 13) return null; pose.push(y); return <text key={z.centre} x={W - Dr + 6} y={y + 4}>{fmt(z.centre, n.decimals)} {"●".repeat(z.force)}</text> })}
    <line x1={L} x2={W - Dr} y1={Y(n.prix)} y2={Y(n.prix)} stroke="var(--xd08a1e,#d08a1e)" strokeDasharray="4 3" /><text x={W - Dr + 6} y={Y(n.prix) + 4} style={{ fill: "var(--xecebf2,#ecebf2)", fontWeight: 700 }}>{fmt(n.prix, n.decimals)}</text>
  </svg>
}
export function LevelsPanel({ symbol, go }: { symbol: string; go: Go }) {
  const { data: n, error } = useApi<NIV>(u("niv", symbol), 600_000), [min, setMin] = useState<"1" | "2" | "3">("2"), [ouvert, setOuvert] = useState<number | null>(null)
  if (error) return <ErrorBox error={error} />
  if (!n) return <Attente t="Repères techniques et test sur l'historique…" />
  const l = n.zones.filter((z) => z.force >= +min || z.cote === 0), e = n.epreuve
  return <div className="q-page"><div className="q-gr">
    <Bloc c="c7" titre={`Carte des niveaux de ${n.symbol}`} aide={`Zones où plusieurs repères se superposent. Plus les familles sont différentes, plus la zone est forte (●). ATR : ${fmt(n.atr, n.decimals)}, soit ${fmt(n.atrPct, 2)} %.`} droite={<button className="t-btn" onClick={() => go(n.symbol, "GP")}>Graphique</button>}><Plan n={n} /></Bloc>
    <Bloc c="c5" titre="Ces zones tiennent-elles ?" aide="Test sur deux ans, avec la carte telle qu'elle était chaque jour. Tenir : repartir d'un ATR avant de traverser d'un demi ATR.">
      {e.n < 10 ? <p className="q-txt">Pas assez de contacts pour juger ({e.n}).</p> : <><div className="q-chif"><Chiffre nom="Zones de force 3 et plus" v={pc(e.tient)} sous={`${e.n} contacts`} /><Chiffre nom="Niveaux quelconques" v={pc(e.temoin)} sous={`${e.nTemoin} contacts`} /></div><p className="q-txt">{(e.tient ?? 0) - (e.temoin ?? 0) > 2 * Math.sqrt(0.25 / e.n) ? "Sur cet actif, les zones fortes ont mieux tenu que des niveaux pris au hasard." : "Sur cet actif, elles n'ont pas mieux tenu que des niveaux pris au hasard : une zone sert à savoir où regarder, pas à décider seule. Attends ta confirmation."}</p></>}
    </Bloc>
    <Bloc titre="Toutes les zones" droite={<Tabs value={min} options={[["1", "Toutes"], ["2", "Force 2+"], ["3", "Force 3+"]]} onChange={setMin} />}>
      <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Zone</th><th className="l">Force</th><th>Distance</th><th>En ATR</th><th title="Part des jours passés où le prix a parcouru cette distance">Touchée demain</th><th>D&apos;ici 5 séances</th><th className="l">Repères</th></tr></thead><tbody>{l.map((z) => <tr key={z.centre} data-click onClick={() => setOuvert(ouvert === z.centre ? null : z.centre)}><td className="l"><b className={z.cote > 0 ? "t-down" : z.cote < 0 ? "t-up" : "t-amber"}>{z.haut - z.bas > 0.02 * n.atr ? `${fmt(z.bas, n.decimals)} à ${fmt(z.haut, n.decimals)}` : fmt(z.centre, n.decimals)}</b></td><td className="l">{"●".repeat(z.force)}<span className="t-dim">{"●".repeat(5 - z.force)}</span></td><td>{z.cote ? `${fmtSigned(z.distPct, 2)} %` : "prix ici"}</td><td>{fmt(z.distAtr, 1)}</td><td>{z.cote ? pc(z.un) : "–"}</td><td>{z.cote ? pc(z.cinq) : "–"}</td><td className="l t-muted" style={{ whiteSpace: "normal" }}>{(ouvert === z.centre ? z.reperes : z.reperes.slice(0, 3)).map((r) => ouvert === z.centre ? `${r.nom} (${fmt(r.prix, n.decimals)})` : r.nom).join(", ")}{ouvert !== z.centre && z.reperes.length > 3 ? ` et ${z.reperes.length - 3} autres` : ""}</td></tr>)}</tbody></table></div>
    </Bloc>
  </div></div>
}

/** Enregistre le dossier en PDF : la fiche est recopiée seule dans un cadre invisible, puis envoyée à l'impression du navigateur. */
function imprimer(el: HTMLElement | null, titre: string) {
  if (!el) return
  const f = document.createElement("iframe"); f.style.cssText = "position:fixed;right:0;bottom:0;width:1000px;height:10px;border:0;opacity:0;pointer-events:none"; document.body.appendChild(f)
  const d = f.contentDocument!, racine = el.closest(".t-root"), hote = document.createElement("div")
  d.title = titre
  for (const s of document.querySelectorAll('link[rel="stylesheet"], style')) d.head.appendChild(d.importNode(s, true))
  const st = d.createElement("style"); st.textContent = "@page{size:A4;margin:9mm}html,body{margin:0;height:auto!important;overflow:visible!important;background:#0a0a0a!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.t-root{position:static!important;display:block!important;height:auto!important;overflow:visible!important;padding:10px;background:#0a0a0a!important}.q-bloc{break-inside:avoid}button.t-btn{display:none!important}"; d.head.appendChild(st)
  d.documentElement.className = document.documentElement.className; d.body.className = document.body.className
  hote.className = racine?.className ?? "t-root"; const th = racine?.getAttribute("data-theme"); if (th) hote.setAttribute("data-theme", th)
  hote.appendChild(el.cloneNode(true)); d.body.appendChild(d.importNode(hote, true))
  // Le temps que les feuilles de style du cadre soient appliquées
  setTimeout(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60_000) }, 700)
}
const SENS = { up: ["▲ hausse", "t-up"], down: ["▼ baisse", "t-down"], mixed: ["◆ variable", "t-muted"] } as const
type Ctx = Res<typeof getAssetContext>
function MacroGeo({ symbol, go }: { symbol: string; go: Go }) {
  const { data: c, error } = useApi<Ctx>(u("contexte", symbol), 1_800_000)
  if (error) return <Bloc titre="Macro et géopolitique"><ErrorBox error={error} /></Bloc>
  if (!c) return <Bloc titre="Macro et géopolitique"><Attente t="Économies, pays exposés et thèmes de presse…" /></Bloc>
  const val = (v: number | null, l: Ctx["lines"][number]) => (v == null ? "–" : `${l.unit === "pt" ? fmtSigned(v, l.dec) : fmt(v, l.dec)} ${l.unit}`)
  return <>
    <Bloc c="c6" titre="Macro" aide={c.reading ?? "La zone économique dont dépend l'actif."} droite={<button className="t-btn" onClick={() => go(symbol, "ECOW")}>Toutes les économies</button>}>
      {!c.lines.length ? <p className="q-txt">Données indisponibles pour cette zone.</p> : <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Mesure</th>{c.a && <th>{c.a.flag} {c.a.ccy}</th>}{c.b && <th>{c.b.flag} {c.b.ccy}</th>}</tr></thead><tbody>{c.lines.map((l) => <tr key={l.label}><td className="l">{l.label}</td>{c.a && <td className={l.adv === c.a.ccy ? "t-up" : ""}>{val(l.a, l)}</td>}{c.b && <td className={l.adv === c.b.ccy ? "t-up" : ""}>{val(l.b, l)}</td>}</tr>)}</tbody></table></div>}
      {c.a && c.b && <p className="q-txt">En vert : ce qui soutient plutôt la devise. L&apos;inflation, le chômage et la dette jouent dans les deux sens selon le moment, donc ils ne comptent pas.</p>}
    </Bloc>
    <Bloc c="c6" titre="Géopolitique" aide="Pays, thèmes de presse et détroits liés à cet actif." droite={<button className="t-btn" onClick={() => go(symbol, "VIGI")}>Salle de veille</button>}>
      {c.countries.length > 0 && <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Pays exposé</th><th>Risque</th><th>Sur 1 mois</th><th>Balance courante</th></tr></thead><tbody>{c.countries.map((p) => <tr key={p.iso}><td className="l">{p.flag} {p.name}</td><td className={p.score != null && p.score >= 55 ? "t-down" : ""}>{p.score == null ? "–" : `${fmt(p.score, 0)}/100, ${p.level}`}</td><td className={tone(p.chg != null ? -Math.round(p.chg) : null)}>{p.chg == null ? "–" : fmtSigned(Math.round(p.chg), 0)}</td><td>{p.current == null ? "–" : `${fmtSigned(p.current, 1)} % du PIB`}</td></tr>)}</tbody></table></div>}
      {c.themes.length > 0 && <div className="q-tab" style={{ marginTop: 8 }}><table className="t-table"><thead><tr><th className="l">Thème</th><th className="l">Presse</th><th className="l">Effet habituel sur {symbol}</th></tr></thead><tbody>{c.themes.slice(0, 6).map((t) => <tr key={t.id}><td className="l">{t.label}</td><td className={`l ${/hausse/i.test(t.level ?? "") ? "t-down" : ""}`}>{t.level ?? "–"}</td><td className="l" style={{ whiteSpace: "normal" }}><span className={SENS[t.dir][1]}>{SENS[t.dir][0]}</span> <span className="t-dim">{t.why}</span></td></tr>)}</tbody></table></div>}
      {c.chokes.length > 0 && <p className="q-txt">Détroits à surveiller : {c.chokes.map((x) => `${x.name}${x.level && /hausse/i.test(x.level) ? ` (actualité ${x.level.toLowerCase()})` : ""}`).join(", ")}.</p>}
      {!c.countries.length && !c.themes.length && !c.chokes.length && <p className="q-txt">Aucune exposition particulière connue du terminal.</p>}
    </Bloc>
    {c.headlines.length > 0 && <Bloc titre="Actualité de l'actif" droite={<button className="t-btn" onClick={() => go(symbol, "NEWS")}>Tout le fil</button>}>{c.headlines.map((h) => <div key={h.url} style={{ marginBottom: 3 }}><i title={h.kind} style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: KIND_COLOR[h.kind], marginRight: 6 }} /><span className="t-dim">{ago(h.date)}</span> <a href={h.url} target="_blank" rel="noreferrer">{h.title}</a> <span className="t-dim">{h.source}</span></div>)}</Bloc>}
    {c.missing.length > 0 && <p className="q-txt">Sans réponse pour l&apos;instant : {c.missing.join(", ")}.</p>}
  </>
}

// ─── DOSS ────────────────────────────────────────────────────────────────────
export function DossierPanel({ symbol, go }: { symbol: string; go: Go }) {
  const fiche = useRef<HTMLDivElement>(null)
  const b = useApi<Res<typeof getAssetBias>>(u("abias", symbol, "&deep=1"), 900_000), j = useApi<JV>(u("jv", symbol), 3 * H), n = useApi<NIV>(u("niv", symbol), 600_000), m = useApi<Res<typeof getMtf>>(u("mtf", symbol), 300_000), s = useApi<Res<typeof getSeasonality>>(u("seas", symbol), 6 * H), o = useApi<Res<typeof getOverview>>(u("ov", symbol), 300_000)
  if (b.error && n.error && o.error) return <ErrorBox error={b.error} />
  if (!b.data && !o.data && !n.data) return <Attente t="Fondamental, valeur, technique, positions, saison…" />
  const B = b.data, J = j.data, N = n.data, S = s.data, Y = synthese({ biais: B, jv: J, mtf: m.data, saison: S?.current }), d = o.data?.decimals ?? N?.decimals ?? 2, prix = N?.prix ?? B?.price ?? null
  const haut = N?.zones.filter((z) => z.cote > 0 && z.force >= 2).reverse() ?? [], bas = N?.zones.filter((z) => z.cote < 0 && z.force >= 2) ?? [], zn = (z: (typeof haut)[number]) => `${fmt(z.centre, d)} (${z.reperes[0].nom.toLowerCase()}${z.familles > 1 ? `, ${z.familles} familles` : ""})`
  const attente = [b, j, n, m, s].filter((x) => !x.data && !x.error).length, F = B ? [...B.factors].sort((x, y) => Math.abs(y.vote) - Math.abs(x.vote)) : []
  return <div className="q-page" ref={fiche}>
    <Bloc titre={<span className="q-verdict">{symbol} : {Y.titre.toLowerCase()}</span>} droite={<><span className="t-muted">{jourFr(new Date().toISOString())}</span>{prix != null && <b>{fmt(prix, d)}</b>}<button className="t-btn" disabled={attente > 0} title={attente ? "Attends la fin des calculs" : "Dans la fenêtre d'impression, choisis « Enregistrer au format PDF »"} onClick={() => imprimer(fiche.current, `Dossier ${symbol} ${new Date().toISOString().slice(0, 10)}`)}>PDF</button></>} aide={attente ? `Encore ${attente} mesure(s) en cours de calcul.` : `${Y.accord.pour} pilier(s) favorable(s), ${Y.accord.contre} défavorable(s), ${Y.accord.neutres} neutre(s). C'est une lecture du contexte : l'entrée reste ta décision.`}>
      <div className="q-pils">{Y.piliers.map((p) => <button key={p.id} className="q-pil" onClick={() => go(symbol, p.ecran)} title={`Ouvrir ${p.ecran}`}><b>{p.nom}</b><span>{p.note == null ? <span className="t-dim">–</span> : <Echelle coul v={p.note} t={fmtSigned(p.note, 1)} />}</span><i>{p.lecture}</i><em>{p.ecran}</em></button>)}</div>
      {Y.tensions.map((t) => <p key={t} className="q-txt"><b className="t-amber">À noter.</b> {t}</p>)}
    </Bloc>
    <div className="q-gr">
      <Bloc c="c6" titre="Scénario haussier">{!N ? <Attente /> : <><p className="q-txt">Se confirme avec une clôture au-dessus de {haut[0] ? <b>{zn(haut[0])}</b> : "la dernière zone connue"}{haut[1] && <>, ouvre alors la voie vers <b>{zn(haut[1])}</b></>}.</p><p className="q-txt">Ne tient plus sous {bas[0] ? <b>{zn(bas[0])}</b> : "le dernier creux"}.{haut[0]?.cinq != null && <> Cette première zone est atteinte dans les cinq séances {pc(haut[0].cinq)} du temps à cette distance.</>}</p></>}</Bloc>
      <Bloc c="c6" titre="Scénario baissier">{!N ? <Attente /> : <><p className="q-txt">Se confirme avec une clôture sous {bas[0] ? <b>{zn(bas[0])}</b> : "la dernière zone connue"}{bas[1] && <>, ouvre alors la voie vers <b>{zn(bas[1])}</b></>}.</p><p className="q-txt">Ne tient plus au-dessus de {haut[0] ? <b>{zn(haut[0])}</b> : "le dernier sommet"}.{bas[0]?.cinq != null && <> Cette première zone est atteinte dans les cinq séances {pc(bas[0].cinq)} du temps à cette distance.</>}</p></>}</Bloc>
      <Bloc c="c7" titre="Pourquoi : les facteurs qui pèsent" aide={B ? `Score total ${fmtSigned(B.score, 2)} sur 1 (${B.label.toLowerCase()}).` : undefined}>
        {b.error ? <ErrorBox error={b.error} /> : !B ? <Attente /> : <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Facteur</th><th className="l">Valeur</th><th style={{ width: "24%" }}>Sens pour {symbol}</th></tr></thead><tbody>{F.slice(0, 10).map((f) => <tr key={f.label} title={f.detail}><td className="l" style={{ whiteSpace: "normal" }}><b>{f.label}</b><br /><span className="t-dim">{f.detail}</span></td><td className="l">{f.value}</td><td><Echelle coul v={f.vote} t={fmtSigned(f.vote, 1)} /></td></tr>)}</tbody></table></div>}
      </Bloc>
      <div className="c5" style={{ display: "grid", gap: 14 }}>
        <Bloc titre="Ce qui ferait changer d'avis" aide="Si l'un de ces facteurs s'inversait, le score deviendrait :">{!B ? <Attente /> : Y.bascules.map((x) => <div key={x.nom} className="q-epr" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}><b>{x.nom}</b><span className={tone(x.a)}>{fmtSigned(x.de, 2)} → {fmtSigned(x.a, 2)}</span></div>)}</Bloc>
        <Bloc titre="Juste valeur" droite={<button className="t-btn" onClick={() => go(symbol, "JV")}>Détail</button>}>{j.error ? <p className="q-txt">{j.error}</p> : !J ? <Attente /> : <><div className="q-chif"><Chiffre nom="Selon ses moteurs" v={fmt(J.maintenant.juste, d)} sous={`${fmt(J.maintenant.bas, d)} à ${fmt(J.maintenant.haut, d)}`} /><Chiffre nom="Écart" v={`${fmtSigned(J.maintenant.ecartPct, 1)} %`} sous={`fiabilité ${J.fiabilite}`} /></div><p className="q-txt">Sur trois mois, ce qui a le plus compté : {J.moteurs[0].nom.toLowerCase()} ({fmtSigned(J.moteurs[0].effetPct, 1)} %).</p></>}</Bloc>
        <Bloc titre="Rendez-vous des trois prochains jours">{!B ? <Attente /> : B.events.length ? B.events.map((e) => <div key={`${e.at}${e.event}`} className="q-epr" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}><b>{e.currency} {e.event}</b><span className="t-muted">{new Date(e.at).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span></div>) : <p className="q-txt">Aucune annonce majeure.</p>}{B?.warnings.filter((w) => !B.events.some((e) => w.includes(e.event))).slice(0, 4).map((w) => <p key={w} className="q-txt">{w}</p>)}</Bloc>
      </div>
      <MacroGeo symbol={symbol} go={go} />
      {N && <Bloc c="c7" titre="Niveaux" droite={<button className="t-btn" onClick={() => go(symbol, "NIV")}>Toutes les zones</button>}><Plan n={N} h={320} /></Bloc>}
      <Bloc c="c5" titre="Performances et volatilité">{!o.data ? <Attente /> : <><div className="q-chif">{o.data.perf.map((p) => <Chiffre key={p.label} nom={p.label} v={p.v == null ? "–" : `${fmtSigned(p.v, 1)} %`} cls={tone(p.v)} />)}</div><p className="q-txt">Volatilité plus forte que {fmt(o.data.vol.rank, 0)} % du temps. Un jour ordinaire : ± {fmt(o.data.vol.atrPct, 2)} %. Prix à {fmt(o.data.range52.pos, 0)} % de sa plage d&apos;un an.</p></>}{S?.current?.avg != null && <p className="q-txt">En {S.current.label.toLowerCase()} : {fmtSigned(S.current.avg, 1)} % en moyenne sur {S.years} ans, en hausse {fmt(S.current.up, 0)} % du temps.</p>}</Bloc>
    </div>
  </div>
}
