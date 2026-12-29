"use client"

/** Moteur fondamental, données : obligations (OBLI), devises (REER), contrats à terme (FUT), crypto (CRYP), cycle (CYCL), données d'époque (VINT), référentiel (REFI), recherche (CHER). */
import { useEffect, useMemo, useState } from "react"
import { Attente, Barres, Bloc, C, Chiffre, Courbes, pc, useGarde } from "@/components/quant/kit"
import type { getCrypto, getCycle, getDevises, getEpoque, getFicheDonnee, getMatieres, getObligations, getRecherche } from "@/lib/moteur/serveur"
import { CHOCS, chocCourbe, couru, defautImplicite, forward, interp, lisse, rendement, rendementPire, sensibilites } from "@/lib/moteur/taux-calc"
import { CATALOG } from "@/lib/terminal/explore-calc"
import type { Go } from "./panels-market"
import { ago, big, ErrorBox, fmt, fmtSigned, LineChart, Pill, Spark, Tabs, tone, useApi } from "./ui"

type R<T extends (...a: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>
const D = "/api/terminal/data/", H = 3_600_000
const mois = (ym: string) => new Date(`${ym.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" })
const an = (t: number) => (t < 1 ? `${Math.round(t * 12)} mois` : `${fmt(t, t % 1 ? 1 : 0)} ans`)

/** Saisie d'un nombre : virgule ou point acceptés, valeur appliquée dès qu'elle est lisible. */
export function Champ({ nom, v, set, u = "", d = 2, k = 1, min = -1e12, max = 1e15 }: { nom: string; v: number; set: (v: number) => void; u?: string; d?: number; k?: number; min?: number; max?: number }) {
  const aff = (x: number) => String(+(x * k).toFixed(d)).replace(".", ","), [t, setT] = useState(aff(v)), [focus, setFocus] = useState(false)
  useEffect(() => { if (!focus) setT(aff(v)) }, [v, focus]) // eslint-disable-line react-hooks/exhaustive-deps
  const lire = (s: string) => { const n = parseFloat(s.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) && n >= min && n <= max ? n / k : null }
  return <label className="q-champ"><span>{nom}</span><span className="t-row" style={{ flexWrap: "nowrap", gap: 5 }}><input inputMode="decimal" value={t} aria-invalid={lire(t) == null} style={{ width: 84 }} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} onChange={(e) => { setT(e.target.value); const n = lire(e.target.value); if (n != null) set(n) }} />{u && <small className="t-dim">{u}</small>}</span></label>
}

// ─── OBLI ───────────────────────────────────────────────────────────────────
export function BondPanel() {
  const { data: o, error } = useApi<R<typeof getObligations>>(`${D}obli`, 3 * H)
  const [cp, setCp] = useGarde("obli:c", 4.5), [T, setT] = useGarde("obli:t", 10), [mode, setMode] = useState<"y" | "p">("y"), [y, setY] = useState<number | null>(null), [p, setP] = useState(98), [rappel, setRappel] = useState(0), [prixR, setPrixR] = useState(100), [nominal, setNominal] = useState(100000)
  const zero = useMemo(() => o?.zero.map((z) => ({ t: z.t, y: z.z })) ?? [], [o])
  if (error) return <ErrorBox error={error} />
  if (!o) return <Attente t="Courbe des taux…" />
  // Le prix saisi et affiché est le prix coté (hors coupon couru), comme sur le marché
  const cc = couru(cp, T), y0 = mode === "y" ? y ?? +interp(o.pair, T).toFixed(3) : rendement(cp, T, p + cc), s = sensibilites(cp, T, y0), ytw = rappel > 0 && rappel < T ? rendementPire(cp, T, s.prix, [{ t: rappel, prix: prixR }]) : null, spread = (y0 - interp(o.pair, T)) * 100
  const X = o.zero.filter((z) => z.t === 0.5 || z.t % 1 === 0), fw = (t: number) => forward(o.zero, t, t + 1)
  return <div className="q-page">
    <Bloc titre="Calculette d'obligation" aide="Coupons semestriels, nominal 100. Donne un rendement pour avoir le prix, ou un prix pour avoir le rendement." droite={<Tabs value={mode} options={[["y", "Je connais le rendement"], ["p", "Je connais le prix"]]} onChange={setMode} />}>
      <div className="q-champs"><Champ nom="Coupon" v={cp} set={setCp} u="%" min={0} max={30} d={3} /><Champ nom="Durée restante" v={T} set={setT} u="ans" min={0.1} max={50} />{mode === "y" ? <Champ nom="Rendement" v={y0} set={setY} u="%" min={-5} max={60} d={3} /> : <Champ nom="Prix coté" v={p} set={setP} u="pour 100" min={1} max={400} d={3} />}<Champ nom="Rappel possible dans" v={rappel} set={setRappel} u="ans (0 = non)" min={0} max={50} /><Champ nom="Prix de rappel" v={prixR} set={setPrixR} min={50} max={200} /><Champ nom="Montant détenu" v={nominal} set={setNominal} u="$" min={0} d={0} /></div>
      <div className="q-chif" style={{ marginTop: 14 }}><Chiffre nom="Prix coté" v={fmt(s.prix - cc, 3)} sous={`${fmt(s.prix, 3)} avec coupon couru`} /><Chiffre nom="Rendement" v={`${fmt(y0, 3)} %`} sous={`${fmtSigned(spread, 0)} pb face au Trésor US`} /><Chiffre nom="Rendement au pire" v={ytw == null ? "–" : `${fmt(ytw, 3)} %`} sous={ytw == null ? "sans rappel" : ytw < y0 - 1e-6 ? "si rappelée" : "à l'échéance"} /><Chiffre nom="Duration de Macaulay" v={`${fmt(s.macaulay, 2)} ans`} /><Chiffre nom="Duration modifiée" v={fmt(s.modifiee, 2)} sous="% perdu si +1 pt" /><Chiffre nom="Convexité" v={fmt(s.convexite, 1)} /><Chiffre nom="DV01" v={`${fmt((s.dv01 * nominal) / 100, 2)} $`} sous="par point de base" /></div>
    </Bloc>
    <div className="q-gr">
      <Bloc c="c7" titre="Courbe américaine" aide={`Au ${o.date ?? "–"}. Zéro-coupon : taux pur pour une date, calculé à partir des rendements du Trésor. Forward : taux à un an que la courbe suppose à cette date.`}><Courbes x={X.map((z) => an(z.t))} series={[{ nom: "Trésor (au pair)", couleur: C[0], v: X.map((z) => lisse(o.pair)(z.t)) }, { nom: "Zéro-coupon", couleur: C[1], v: X.map((z) => z.z) }, { nom: "Forward à 1 an", couleur: C[2], v: X.map((z) => fw(z.t)) }, { nom: "Il y a un mois", couleur: "#6d6885", pointille: true, v: X.map((z) => lisse(o.mois)(z.t)) }]} f={(v) => `${fmt(v, 2)} %`} /></Bloc>
      <Bloc c="c5" titre="Cette obligation si la courbe bouge" aide="Chaque flux est recalculé sur la courbe, sans approximation."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Choc</th><th>Variation</th><th>Sur {fmt(nominal, 0)} $</th></tr></thead><tbody>{CHOCS.map((c) => { const k = chocCourbe(cp, T, zero.map((z) => ({ ...z, y: z.y + spread / 100 })), c.pb); return <tr key={c.id}><td className="l">{c.nom}</td><td className={tone(k.pct)}>{fmtSigned(k.pct, 2)} %</td><td className={tone(k.pct)}>{fmtSigned(((k.apres - k.avant) * nominal) / 100, 0)} $</td></tr> })}</tbody></table></div></Bloc>
      <Bloc c="c7" titre="Crédit par note" aide="Écart moyen au Trésor, et probabilité de défaut que cet écart suppose (40 % récupérés en cas de défaut)."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Note</th><th>Écart</th><th>Sur un mois</th><th title="Position dans l'historique disponible, 100 = le plus large">Rang</th><th>Défaut 1 an</th><th>5 ans</th></tr></thead><tbody>{o.credit.map((c) => <tr key={c.note}><td className="l">{c.nom}</td><td>{fmt(c.ecart, 0)} pb</td><td className={tone(-c.mois)}>{fmtSigned(c.mois, 0)}</td><td>{fmt(c.rang, 0)}</td><td>{pc(defautImplicite(c.ecart, 1), 1)}</td><td>{pc(defautImplicite(c.ecart, 5), 1)}</td></tr>)}</tbody></table></div></Bloc>
      <Bloc c="c5" titre="Taux réels et inflation attendue" aide="Point mort : inflation moyenne au-delà de laquelle l'obligation indexée rapporte plus que la classique."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Durée</th><th>Nominal</th><th>Réel</th><th>Point mort</th></tr></thead><tbody>{o.reels.map((r) => <tr key={r.nom}><td className="l">{r.nom}</td><td>{fmt(r.nominal)} %</td><td>{fmt(r.reel)} %</td><td><b>{fmt(r.pointMort)} %</b></td></tr>)}</tbody></table></div></Bloc>
    </div>
    <p className="q-txt">{o.note}</p>
  </div>
}

// ─── REER ───────────────────────────────────────────────────────────────────
export function CurrencyValuePanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getDevises>>(`${D}devises`, 12 * H), [sel, setSel] = useState("EUR")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Attente t="Taux de change réels et balances de 8 pays…" />
  const L = [...d.rows].sort((a, b) => (b.z ?? -99) - (a.z ?? -99)), r = d.rows.find((x) => x.ccy === sel) ?? d.rows[0], w = (x: { value: number; year: string | number } | null, k = 0) => (x ? <span title={`Année ${x.year}`}>{fmt(x.value, k)}</span> : "–")
  return <div className="q-page">
    <Bloc titre="Quelle monnaie est chère, laquelle est bon marché ?" aide="Écart du taux de change réel à sa moyenne sur 10 ans. Clique sur une ligne pour voir son historique.">
      <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Monnaie</th><th>Écart à la moyenne</th><th className="l">Lecture</th><th>Sur un an</th><th title="Prix des exportations rapporté au prix des importations, 100 en année de base">Termes de l&apos;échange</th><th title="Exportations moins importations, % du PIB">Commerce</th><th title="% du PIB">Balance courante</th><th title="Réserves de change, % du PIB">Réserves</th><th title="Crédit au secteur privé, % du PIB">Crédit privé</th></tr></thead><tbody>{L.map((x) => <tr key={x.ccy} data-click data-on={x.ccy === r.ccy ? "1" : "0"} onClick={() => setSel(x.ccy)}><td className="l">{x.flag} <b>{x.ccy}</b></td><td>{x.ecart == null ? "–" : `${fmtSigned(x.ecart, 1)} %`}</td><td className="l">{x.z == null ? "–" : Math.abs(x.z) < 1 ? <span className="t-dim">proche de la normale</span> : <Pill tone="amber">{x.z > 0 ? "chère" : "bon marché"}{Math.abs(x.z) >= 2 ? " (rare)" : ""}</Pill>}</td><td className={tone(x.an)}>{x.an == null ? "–" : `${fmtSigned(x.an, 1)} %`}</td><td>{w(x.termes)}</td><td>{w(x.commerce, 1)}</td><td>{w(x.courant, 1)}</td><td>{x.reservesPib == null ? "–" : fmt(x.reservesPib, 0)}</td><td>{w(x.prive)}</td></tr>)}</tbody></table></div>
    </Bloc>
    <div className="q-gr">
      <Bloc c="c7" titre={`${r.flag} Taux de change réel : ${r.ccy}`} droite={r.ccy !== "USD" && <button className="t-btn" onClick={() => go(["EUR", "GBP", "AUD", "NZD"].includes(r.ccy) ? `${r.ccy}USD` : `USD${r.ccy}`, "FXF")}>Voir la paire</button>}>{r.serie.length > 2 ? <LineChart h={220} series={[{ name: r.ccy, color: C[0], points: r.serie }]} /> : <p className="q-txt">Série indisponible.</p>}</Bloc>
      <Bloc c="c5" titre="Est-ce que ça marche ?" aide="À chaque fois qu'une monnaie s'est écartée d'au moins un écart-type, est-elle revenue vers sa moyenne deux ans après ?">{d.test.ok == null || d.test.n < 20 ? <p className="q-txt">Pas assez de cas pour juger.</p> : <><div className="q-chif"><Chiffre nom="Retour vers la moyenne" v={pc(d.test.ok)} sous={`${d.test.n} cas, qui se chevauchent`} /></div><p className="q-txt">{d.test.ok > 0.6 ? "Un vrai penchant, mais lent : c'est un repère de fond, pas un signal d'entrée." : "À peine mieux que le hasard : ne t'en sers pas seul."}</p></>}</Bloc>
    </div>
    <p className="q-txt">{d.note}</p>
  </div>
}

// ─── FUT ────────────────────────────────────────────────────────────────────
export function FuturesPanel({ go }: { go: Go }) {
  const { data: d, error } = useApi<R<typeof getMatieres>>(`${D}matieres`, H), [sel, setSel] = useState("CL")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Attente t="Une centaine de contrats à terme… (la première fois peut prendre une minute)" />
  const p = d.produits.find((x) => x.id === sel) ?? d.produits[0], s = p.structure, q = d.raffinage, bl = (z: string) => d.bilans.filter((b) => b.zone === z)
  return <div className="q-page">
    <Bloc titre="Forme des courbes" aide="Déport : le contrat proche vaut plus cher que le lointain, signe d'un besoin immédiat. Contango : l'inverse, l'offre est confortable.">
      <div className="q-tab"><table className="t-table"><thead><tr><th className="l">Marché</th><th>Contrat proche</th><th className="l">Forme</th><th title="Écart entre le contrat proche et celui d'un an plus tard, par an">Pente par an</th><th title="Gain ou perte par an d'un acheteur qui renouvelle son contrat, si la courbe ne bouge pas">Portage</th><th>Courbe</th></tr></thead><tbody>{d.produits.map((x) => <tr key={x.id} data-click data-on={x.id === p.id ? "1" : "0"} onClick={() => setSel(x.id)}><td className="l"><b>{x.nom}</b></td><td>{fmt(x.courbe[0].prix, x.decimals)} <span className="t-dim">{x.unite}</span></td><td className="l">{x.structure && <Pill tone={x.structure.forme === "déport" ? "up" : x.structure.forme === "contango" ? "amber" : undefined}>{x.structure.forme}</Pill>}</td><td>{fmtSigned(x.structure?.pente, 1)} %</td><td className={tone(x.structure?.portage)}>{fmtSigned(x.structure?.portage, 1)} %</td><td><Spark data={x.courbe.map((c) => c.prix)} /></td></tr>)}</tbody></table></div>
    </Bloc>
    <div className="q-gr">
      <Bloc c="c7" titre={`${p.nom} : prix par échéance`} aide={p.unite} droite={<button className="t-btn" onClick={() => go(p.sym, "DOSS")}>Dossier</button>}><Courbes x={p.courbe.map((c) => mois(c.ym))} series={[{ nom: p.nom, couleur: C[0], v: p.courbe.map((c) => c.prix) }]} f={(v) => fmt(v, p.decimals)} /></Bloc>
      <Bloc c="c5" titre="Écarts entre échéances" aide="Prix du mois suivant moins prix du mois. Négatif : le proche est recherché.">{s && <Barres signe d={s.ecarts.map((e) => ({ x: `${mois(e.de)} → ${mois(e.a)}`, v: e.v }))} f={(v) => fmtSigned(v, p.decimals)} />}</Bloc>
      <Bloc c="c5" titre="Marges de raffinage" aide="Ce que gagne une raffinerie en transformant un baril. Une marge élevée soutient la demande de brut.">{q ? <div className="q-chif"><Chiffre nom="Marge 3-2-1" v={q.m321 == null ? "–" : `${fmt(q.m321, 1)} $`} sous="3 bruts → 2 essence, 1 fioul" /><Chiffre nom="Essence" v={q.essence == null ? "–" : `${fmt(q.essence, 1)} $`} sous="par baril" /><Chiffre nom="Fioul, gazole" v={q.fioul == null ? "–" : `${fmt(q.fioul, 1)} $`} sous="par baril" /></div> : <p className="q-txt">Cours indisponibles.</p>}</Bloc>
      <Bloc c="c7" titre="Le monde produit-il trop de pétrole ?" aide="Production moins consommation, en millions de barils par jour. Les derniers mois sont des prévisions de l'EIA.">{d.equilibre.length ? <><Barres signe d={d.equilibre.slice(-24).map((e) => ({ x: `${mois(e.date)}${e.prevision ? " (prévision)" : ""}`, v: e.value }))} f={(v) => fmtSigned(v, 2)} /></> : <p className="q-txt">{d.cle ? "Séries indisponibles pour le moment." : "Il manque la clé gratuite EIA_API_KEY dans les réglages du site."}</p>}</Bloc>
    </div>
    {d.bilans.length > 0 && <Bloc titre="Stocks et bilans" aide="Comparés à la moyenne des années précédentes à la même période."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Donnée</th><th>Dernier</th><th>Variation</th><th>Face à la normale</th><th>Prévu</th><th>Date</th></tr></thead><tbody>{[...bl("monde"), ...bl("us")].map((b) => { const k = Math.abs(b.valeur ?? 0) < 1000 ? 1 : 0; return <tr key={b.id}><td className="l">{b.nom}</td><td>{fmt(b.valeur, k)} <span className="t-dim">{b.unite}</span></td><td>{fmtSigned(b.var, k)}</td><td>{b.vsNormale == null ? "–" : `${fmtSigned(b.vsNormale, 1)} %`}</td><td>{b.prevu ? <span title={mois(b.prevu.date)}>{fmt(b.prevu.value, k)}</span> : "–"}</td><td>{b.date}</td></tr> })}</tbody></table></div></Bloc>}
    <p className="q-txt">{d.note}</p>
  </div>
}

// ─── CRYP ───────────────────────────────────────────────────────────────────
export function CryptoPanel() {
  const { data: d, error } = useApi<R<typeof getCrypto>>(`${D}crypto`, 1_800_000), [t, setT] = useState<"jetons" | "protos" | "chaines">("jetons"), [q, setQ] = useState("")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Attente t="Offre, frais et dépôts…" />
  const f = <T extends { nom: string }>(l: T[]) => l.filter((x) => x.nom.toLowerCase().includes(q.trim().toLowerCase())), tot = d.stables.reduce((a, x) => a + x.v, 0), totM = d.stables.reduce((a, x) => a + x.m, 0)
  return <div className="q-page">
    <div className="q-chif">{d.btc && <><Chiffre nom="Bitcoin créés par an" v={`${fmt(d.btc.inflation, 2)} %`} sous="de l'offre existante" /><Chiffre nom="Bitcoin restant à créer" v={big(d.btc.restant)} sous="sur 21 millions" /></>}{tot > 0 && <Chiffre nom="Dollars numériques en circulation" v={`${big(tot)} $`} sous={totM ? `${fmtSigned((tot / totM - 1) * 100, 1)} % sur un mois : ${tot > totM ? "de l'argent entre" : "de l'argent sort"}` : "stablecoins"} />}</div>
    <Bloc titre="Fondamentaux" droite={<><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer" aria-label="Filtrer" style={{ width: 120 }} /><Tabs value={t} options={[["jetons", "Offre et dilution"], ["protos", "Frais et valorisation"], ["chaines", "Dépôts"]]} onChange={setT} /></>} aide={t === "jetons" ? "Dilution : hausse de l'offre encore à venir. À demande égale, elle pèse sur le prix." : t === "protos" ? "Frais payés par les utilisateurs sur 30 jours, ramenés à l'année. Capitalisation / frais se lit comme un ratio cours sur chiffre d'affaires." : "Argent déposé dans les applications de chaque chaîne (TVL)."}>
      <div className="q-tab">{t === "jetons" ? <table className="t-table"><thead><tr><th className="l">Jeton</th><th>Prix</th><th>Capitalisation</th><th>Déjà créé</th><th>Dilution à venir</th><th>7 j</th><th>30 j</th><th>1 an</th><th>Sous le record</th></tr></thead><tbody>{f(d.jetons).map((c) => <tr key={c.id}><td className="l"><b>{c.sym}</b> <span className="t-dim">{c.nom}</span></td><td>{fmt(c.prix, c.prix < 1 ? 4 : 2)} $</td><td>{big(c.mcap)}</td><td>{c.circule == null ? "–" : `${fmt(c.circule, 0)} %`}{!c.plafonne && <span className="t-dim" title="Pas de plafond : de nouveaux jetons peuvent être créés sans limite"> ∞</span>}</td><td className={(c.dilution ?? 0) > 50 ? "t-down" : ""}>{c.dilution == null ? "–" : `${fmt(c.dilution, 0)} %`}</td>{[c.d7, c.d30, c.a1, c.ath].map((v, i) => <td key={i} className={tone(v)}>{v == null ? "–" : `${fmtSigned(v, 0)} %`}</td>)}</tr>)}</tbody></table>
        : t === "protos" ? <table className="t-table"><thead><tr><th className="l">Protocole</th><th className="l">Type</th><th>Frais par an</th><th>Revenus par an</th><th>Capi / frais</th><th>Capi / revenus</th><th>Dépôts</th></tr></thead><tbody>{f(d.protocoles).map((x) => <tr key={x.nom}><td className="l"><b>{x.nom}</b></td><td className="l t-muted">{x.cat}</td><td>{big(x.frais)}</td><td>{x.revenus ? big(x.revenus) : "–"}</td><td>{x.pf == null ? "–" : fmt(x.pf, 1)}</td><td>{x.pr == null ? "–" : fmt(x.pr, 1)}</td><td>{x.tvl ? big(x.tvl) : "–"}</td></tr>)}</tbody></table>
        : <table className="t-table"><thead><tr><th className="l">Chaîne</th><th>Dépôts</th></tr></thead><tbody>{d.chaines.map((c) => <tr key={c.name}><td className="l">{c.name}</td><td>{big(c.tvl)} $</td></tr>)}</tbody></table>}</div>
    </Bloc>
    <p className="q-txt">{d.note}</p>
  </div>
}

// ─── CYCL ───────────────────────────────────────────────────────────────────
export function CyclePanel() {
  const { data: d, error } = useApi<R<typeof getCycle>>(`${D}cycle`, 12 * H), [sel, setSel] = useState("ecart")
  if (error) return <ErrorBox error={error} />
  if (!d) return <Attente t="Trente ans de données américaines…" />
  const l = d.lignes.find((x) => x.id === sel) ?? d.lignes[0]
  return <div className="q-page">
    <Bloc titre="Où en est l'économie américaine dans son cycle ?" aide="Rang : 100 = plus haut depuis 1995. Clique pour voir la courbe."><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Indicateur</th><th>Dernier</th><th>Sur un an</th><th>Rang</th><th className="l">Comment le lire</th><th>Date</th></tr></thead><tbody>{d.lignes.map((x) => <tr key={x.id} data-click data-on={x.id === l.id ? "1" : "0"} onClick={() => setSel(x.id)}><td className="l"><b>{x.nom}</b></td><td>{fmt(x.valeur, 1)} <span className="t-dim">{x.unite}</span></td><td>{fmtSigned(x.an, 1)}</td><td>{fmt(x.rang, 0)}</td><td className="l t-muted" style={{ whiteSpace: "normal", minWidth: 220 }}>{x.lecture}</td><td>{x.date.slice(0, 7)}</td></tr>)}</tbody></table></div></Bloc>
    <Bloc titre={l.nom} aide={l.unite}><LineChart h={230} zero={l.s.some((x) => x.value < 0)} series={[{ name: l.nom, color: C[0], points: l.s }]} /></Bloc>
    <p className="q-txt">{d.note}</p>
  </div>
}

// ─── VINT ───────────────────────────────────────────────────────────────────
const SERIES_V = CATALOG.filter((c) => c.id.startsWith("f:")), jourDe = (j: number) => new Date(Date.now() - j * 86_400_000).toISOString().slice(0, 10)
export function VintagePanel() {
  const [id, setId] = useState("PAYEMS"), [date, setDate] = useState(() => jourDe(550)), ok = /^[A-Z0-9_]{2,30}$/.test(id) && /^(19|20)\d{2}-\d{2}-\d{2}$/.test(date) && date <= jourDe(0)
  const { data: d, error } = useApi<R<typeof getEpoque>>(ok ? `${D}epoque?id=${id}&date=${date}` : null), c = d && d.id === id && d.date === date ? d : null
  return <div className="q-page">
    <Bloc titre="Que savait-on vraiment à cette date ?" aide="Les chiffres économiques sont corrigés pendant des mois. Tester une idée avec les chiffres d'aujourd'hui, c'est tricher sans le vouloir : ici tu vois ceux de l'époque.">
      <div className="t-row"><select value={SERIES_V.some((s) => s.id === `f:${id}`) ? id : ""} onChange={(e) => e.target.value && setId(e.target.value)} aria-label="Série"><option value="">Autre série</option>{SERIES_V.map((s) => <option key={s.id} value={s.id.slice(2)}>{s.label}</option>)}</select><input value={id} onChange={(e) => setId(e.target.value.toUpperCase().trim())} aria-label="Code FRED" title="Code FRED" style={{ width: 130 }} /><label className="t-row"><span className="t-muted">connue le</span><input type="date" value={date} max={jourDe(0)} onChange={(e) => setDate(e.target.value)} /></label></div>
    </Bloc>
    {!ok ? <p className="q-txt">Choisis une série et une date passée.</p> : error ? <ErrorBox error={error} /> : !c ? <Attente t="Archives de la Fed…" /> : <>
      <div className="q-chif"><Chiffre nom="Dernier chiffre connu ce jour-là" v={fmt(c.epoque.at(-1)?.value, 2)} sous={`période ${c.epoque.at(-1)?.date ?? "–"}`} /><Chiffre nom="Périodes corrigées depuis" v={`${c.revises} sur ${c.epoque.length}`} /><Chiffre nom="Correction moyenne" v={c.moyen == null ? "–" : `${fmt(c.moyen, 2)} %`} sous="en valeur absolue" /><Chiffre nom="Pas encore publiées" v={c.invisibles.length} sous={c.invisibles.length ? c.invisibles.slice(-3).join(", ") : "rien de caché"} /></div>
      <div className="q-gr"><Bloc c="c7" titre={c.nom}><LineChart h={240} series={[{ name: `Connu le ${date}`, color: C[2], points: c.epoque }, { name: "Chiffres d'aujourd'hui", color: C[0], points: c.aujourdhui }]} /></Bloc>
        <Bloc c="c5" titre="Corrections, période par période"><div className="q-tab"><table className="t-table"><thead><tr><th className="l">Période</th><th>À l&apos;époque</th><th>Aujourd&apos;hui</th><th>Écart</th></tr></thead><tbody>{c.lignes.map((x) => <tr key={x.date}><td className="l">{x.date}</td><td>{fmt(x.alors, 2)}</td><td>{fmt(x.maintenant, 2)}</td><td className={tone(x.ecart)}>{fmtSigned(x.ecart, 2)}</td></tr>)}</tbody></table></div></Bloc></div>
      <p className="q-txt">Archives FRED et ALFRED de la Fed de Saint-Louis. Les cours de marché ne sont jamais corrigés : seules les statistiques le sont.</p>
    </>}
  </div>
}

// ─── REFI ───────────────────────────────────────────────────────────────────
export function ReferencePanel({ symbol }: { symbol: string }) {
  const { data: d, error } = useApi<R<typeof getFicheDonnee>>(symbol ? `${D}fichedonnee?s=${encodeURIComponent(symbol)}` : null, 6 * H)
  if (!symbol) return <p className="t-pad t-dim">Choisis un symbole.</p>
  if (error) return <ErrorBox error={error} />
  if (!d) return <Attente t="Identifiants et contrôle des données…" />
  const c = d.controle
  return <div className="q-page"><div className="q-gr">
    <Bloc c="c5" titre={d.nom} aide={`Classe : ${d.classe}. Codes utilisés par chaque fournisseur.`}><div className="q-tab"><table className="t-table"><tbody>{Object.entries(d.codes).filter(([, v]) => v).map(([k, v]) => <tr key={k}><td className="l t-muted">{k}</td><td className="l" style={{ userSelect: "all" }}>{v}</td></tr>)}{d.isins != null && <tr><td className="l t-muted">Titres (ISIN) déclarés sous ce LEI</td><td className="l">{fmt(d.isins, 0)}</td></tr>}</tbody></table></div>{d.action && !d.codes.LEI && <p className="q-txt">Aucun LEI trouvé sous ce nom exact.</p>}</Bloc>
    <Bloc c="c7" titre="Qualité de l'historique" aide="Contrôle automatique : trous, valeurs aberrantes, doublons, cours figés et retard.">{!c ? <p className="q-txt">Historique indisponible.</p> : <><div className="q-chif"><Chiffre nom="Note" v={`${c.note} / 100`} cls={c.note >= 85 ? "t-up" : c.note < 60 ? "t-down" : ""} /><Chiffre nom="Historique" v={`${fmt(c.n, 0)} points`} sous={`depuis le ${c.debut}`} /><Chiffre nom="Dernier point" v={c.fin} sous={c.retard ? "en retard" : "à jour"} cls={c.retard ? "t-down" : ""} /><Chiffre nom="Trous" v={c.nTrous} /><Chiffre nom="Mouvements anormaux" v={c.nAberrantes} /></div>
      {c.aberrantes.length > 0 && <p className="q-txt">Mouvements à vérifier : {c.aberrantes.map((a) => `${a.date} (${fmt(a.value, 2)})`).join(", ")}. Souvent une vraie nouvelle, parfois une erreur.</p>}{c.trous.length > 0 && <p className="q-txt">Trous : {c.trous.map((t) => `${t.de} → ${t.a}`).join(", ")}.</p>}</>}
      <p className="q-txt">{d.double ? <>Comparé à la source officielle sur {d.double.n} jours : écart habituel <b>{fmt(d.double.median, 2)} %</b>, le pire {fmtSigned(d.double.pire.pct, 2)} % le {d.double.pire.date}.{d.contrat ? " Un petit écart est normal ici : contrat à terme d'un côté, comptant de l'autre." : " Un petit écart est normal : les heures de relevé diffèrent."}</> : "Pas de seconde source gratuite pour comparer ce cours."}</p></Bloc>
  </div><p className="q-txt">LEI : GLEIF. FIGI : OpenFIGI. CIK : SEC. Le CUSIP appartient à une société qui le fait payer : le FIGI, libre, le remplace.</p></div>
}

// ─── CHER ───────────────────────────────────────────────────────────────────
const TON_Q = { 3: ["up", "source officielle"], 2: ["amber", "source reconnue"], 1: [undefined, "à recouper"] } as const, IDEES = ["pourquoi l'or monte", "risque de récession", "dette de la France", "baisse des taux de la Fed", "pétrole et détroit d'Ormuz", "valoriser une action"]
export function SearchPanel({ run }: { run: (cmd: string) => void }) {
  const [t, setT] = useState(""), [q, setQ] = useState(""), [f, setF] = useState("tout"), [histo, setHisto] = useGarde<string[]>("cher:h", []), { data: d, error, loading } = useApi<R<typeof getRecherche>>(q ? `${D}recherche?q=${encodeURIComponent(q)}` : null)
  const lance = (s: string) => { const v = s.trim(); if (v.length < 2) return; setT(v); setQ(v); setF("tout"); setHisto([v, ...histo.filter((x) => x !== v)].slice(0, 8)) }
  const res = d && d.q === q ? d : null, types = [...new Set(res?.resultats.map((r) => r.type) ?? [])], l = res?.resultats.filter((r) => f === "tout" || r.type === f) ?? []
  return <div className="q-page">
    <Bloc titre="Chercher dans tout le terminal" aide="Écrans, études des banques centrales, actualités, séries, pays et marchés de prédiction. Chaque résultat garde sa source.">
      <form className="t-row" onSubmit={(e) => { e.preventDefault(); lance(t) }}><input autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="Pose ta question en français" aria-label="Ta question" style={{ flex: 1, minWidth: 200 }} /><button className="t-btn">Chercher</button></form>
      <div className="q-puces" style={{ marginTop: 8 }}>{(histo.length ? histo : IDEES).map((x) => <button key={x} className="q-puce" onClick={() => lance(x)}>{x}</button>)}</div>
    </Bloc>
    {error ? <ErrorBox error={error} /> : q && !res && loading ? <Attente t="Lecture de toutes les bases…" /> : res && <>
      <div className="t-row"><Tabs value={f} options={[["tout", `Tout (${res.resultats.length})`], ...types.map((x) => [x, x] as [string, string])]} onChange={setF} /></div>
      {!l.length ? <p className="q-txt">Rien trouvé sur {fmt(res.total, 0)} éléments. Essaie un mot plus simple.</p> : <Bloc titre="Résultats">{l.map((r) => <div key={r.id} className="q-res"><div className="t-row"><span className="t-tag">{r.type}</span>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.titre}</a> : <button className="q-lien" onClick={() => run(r.cmd!)}>{r.titre} <span className="t-amber">{r.cmd}</span></button>}</div>{r.texte && r.type !== "Actualité" && <p>{r.texte}</p>}<small>{r.type !== "Écran" && <Pill tone={TON_Q[r.qualite as 1 | 2 | 3][0]}>{TON_Q[r.qualite as 1 | 2 | 3][1]}</Pill>} {r.source}{r.date ? ` · ${ago(r.date)}` : ""}</small></div>)}</Bloc>}
      {res.manque.length > 0 && <p className="q-txt">Bases indisponibles pour cette recherche : {res.manque.join(", ")}.</p>}
      <p className="q-txt">Classement par mots, sans IA : le terminal retrouve les textes, il ne rédige pas la réponse. Il ne peut donc rien inventer.</p>
    </>}
  </div>
}
