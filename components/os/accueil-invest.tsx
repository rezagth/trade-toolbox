"use client"

/** Accueil du pôle Investir : valeur nette, argent disponible, prochaines actions sur les rachats et les biens. */
import { useEffect, useState } from "react"
import { ChevronRight } from "lucide-react"
import { bilan, depuisProjets } from "@/lib/invest/calc"
import { reglagesDefaut, type Donnees } from "@/lib/invest/types"
import type { OsAppId } from "@/lib/os/bridge"
import { Carte, Vide } from "./accueil"

const eur = (v: number) => `${Math.round(v).toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0")} €`
export function AccueilInvest({ ouvre }: { ouvre: (id: OsAppId, suite?: string) => void }) {
  const [d, setD] = useState<Donnees | "err" | null>(null)
  useEffect(() => {
    const lit = () => fetch("/api/invest", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.json() }).then(setD).catch(() => setD((x) => (x && x !== "err" ? x : "err")))
    void lit(); const i = setInterval(() => { if (document.visibilityState === "visible") void lit() }, 20 * 60_000); window.addEventListener("focus", lit); return () => { clearInterval(i); window.removeEventListener("focus", lit) }
  }, [])
  const ok = d && d !== "err" ? d : null, p = ok && depuisProjets(ok.bien, ok.cible), b = ok && p && bilan([...ok.actif, ...p.actifs], [...ok.dette, ...p.dettes], [...ok.flux, ...p.flux], { ...reglagesDefaut, ...ok.reglages[0] })
  const suite = ok ? [...ok.cible.filter((c) => (c.action || c.echeance) && c.etape !== "ecartee").map((c) => ({ cle: c.id, app: "rachat" as const, nom: c.nom, quoi: c.action, quand: c.echeance })), ...ok.bien.filter((x) => x.statut === "etude" || x.statut === "visite" || x.statut === "offre").map((x) => ({ cle: x.id, app: "immobilier" as const, nom: x.nom, quoi: x.statut === "offre" ? "offre en attente" : x.statut === "visite" ? "décider d'une offre" : "à visiter", quand: "" }))].sort((x, y) => (x.quand || "9").localeCompare(y.quand || "9")).slice(0, 6) : []
  const attend = <Vide>{d === "err" ? "Données indisponibles pour l'instant." : "Chargement…"}</Vide>
  return <>
    <Carte c="ac-net" titre="Patrimoine net" droite={<button className="ac-b" onClick={() => ouvre("patrimoine")}>Ouvrir</button>}>{!b ? attend : !b.actifs && !b.revenus ? <Vide>Remplis tes comptes dans Patrimoine : cinq minutes suffisent.</Vide> : <><p><b>{eur(b.net)}</b></p><div className="ac-pile"><div className="ac-ligne"><span>À investir maintenant</span><b className={b.investissable > 0 ? "ac-up" : ""}>{eur(b.investissable)}</b></div><div className="ac-ligne"><span>Épargne par mois</span><b className={b.epargne >= 0 ? "ac-up" : "ac-dn"}>{eur(b.epargne)}</b></div></div></>}</Carte>
    <Carte c="ac-suite" titre="À faire avancer">{!ok ? attend : suite.length ? <div className="ac-pile">{suite.map((s) => <button key={s.cle} className="ac-ligne" onClick={() => ouvre(s.app, `#fiche/${s.cle}`)}><span>{s.nom} <em>{s.quoi}</em></span>{s.quand && <small>{new Date(`${s.quand}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</small>}<ChevronRight size={15} /></button>)}</div> : <Vide>Rien en cours. Cherche une entreprise dans Rachat ou analyse un bien dans Immobilier.</Vide>}</Carte>
  </>
}
