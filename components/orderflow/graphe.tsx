"use client"
import { useRef } from "react"
import { court, desequilibres, grossit, idx, quantile, volumes, zoneDeValeur, type Barre, type Bougie, type Cellule } from "@/lib/orderflow/calculs"
import type { Gamma } from "@/lib/orderflow/gamma"
import type { VolumeCme } from "@/lib/orderflow/lecture"
import { NH, SIGNAUX, type Moteur, type Signal, type TypeSignal } from "@/lib/orderflow/moteur"
import { C, heure, mono, Toile } from "./outils"

export type Options = { heat: boolean; profil: boolean; gex: boolean; niveaux: boolean; signaux: boolean; vwap: boolean; liq: boolean; cme: boolean }
export type Mode = "bougies" | "footprint"
type B = Bougie & { f?: Barre }
const LETTRE: Partial<Record<TypeSignal, string>> = { prise: "L", absorption: "A", iceberg: "I", divergence: "D", epuisement: "É", empile: "E", mur: "M" }
const AXE = 74, BAS = 20

/** Du fond noir au blanc chaud : plus c'est clair, plus il y a d'ordres en attente. */
const RAMPE: [number, number, number, number][] = [[0, 7, 8, 9], [0.18, 10, 24, 48], [0.42, 16, 74, 128], [0.65, 38, 148, 176], [0.84, 240, 180, 76], [1, 255, 244, 214]]
const LUT = (() => { const l = new Uint8ClampedArray(256 * 3); for (let i = 0; i < 256; i++) { const x = i / 255; let k = 1; while (RAMPE[k][0] < x) k++; const a = RAMPE[k - 1], b = RAMPE[k], f = (x - a[0]) / (b[0] - a[0]); for (let c = 0; c < 3; c++) l[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f } return l })()

type Vue = { bw: number; dec: number; y0: number | null; y1: number | null; mx: number; my: number; dedans: boolean; tire: { x: number; y: number; dec: number; y0: number; y1: number; axe: boolean; bouge: boolean } | null }

export function Graphe({ m, T, mode, o, gamma, cme, cmeProfil, fmt, choisi, choisit }: { m: Moteur; T: number; mode: Mode; o: Options; gamma: Gamma | null; cme: VolumeCme | null; cmeProfil: Map<number, number> | null; fmt: (p: number) => string; choisi: number | null; choisit: (t: number | null) => void }) {
  const vue = useRef<Vue>({ bw: 0, dec: 0, y0: null, y1: null, mx: 0, my: 0, dedans: false, tire: null }), cle = useRef("")
  const cache = useRef<{ v: number; t: number; T: number; m: Moteur | null; l: B[] }>({ v: -1, t: 0, T: 0, m: null, l: [] })
  const prof = useRef<{ t: number; m: Moteur | null; c: Map<number, Cellule> }>({ t: 0, m: null, c: new Map() }), img = useRef<{ t: number; k: string; c: HTMLCanvasElement | null }>({ t: 0, k: "", c: null }), geo = useRef({ xw: 0, h: 0, a: 0, b: 1, n0: 0, l: [] as B[] })
  if (cle.current !== m.m.id + T + mode) { cle.current = m.m.id + T + mode; Object.assign(vue.current, { bw: mode === "footprint" ? 80 : 8, dec: 0, y0: null, y1: null }); cache.current.v = -1 }

  const dessine = (g: CanvasRenderingContext2D, W: number, H: number) => {
    const V = vue.current, now = Date.now(), k = cache.current
    if (k.v !== m.version && (now - k.t > 180 || k.T !== T || k.m !== m)) { k.l = m.bougies(T); k.v = m.version; k.t = now; k.T = T; k.m = m }
    const L = k.l; g.fillStyle = C.fond; g.fillRect(0, 0, W, H)
    if (!L.length) { g.fillStyle = C.doux; g.font = mono(13); g.textAlign = "center"; const src = [...m.sources.values()]; g.fillText(src.length && src.every((s) => s.etat === "absent" || s.etat === "erreur") ? "Aucune place gratuite ne répond pour ce marché. Détail dans le panneau Sources." : "En attente des premières transactions…", W / 2, H / 2, W - 20); return }
    const pane = H > 330 ? Math.min(74, Math.round(H * 0.13)) : 0, xw = W - AXE, h = H - BAS - pane * 2, bw = V.bw, marge = mode === "footprint" ? 40 : 90
    const n = xw / bw, fin = L.length - 1 - V.dec, der = Math.min(L.length - 1, Math.ceil(fin)), i0 = Math.max(0, Math.floor(fin - n) - 1), X = (i: number) => xw - marge - (fin - i + 1) * bw
    const vis = L.slice(i0, der + 1); if (!vis.length) return
    let lo = Infinity, hi = -Infinity; for (const b of vis) { if (b.l < lo) lo = b.l; if (b.h > hi) hi = b.h }
    const mini = m.m.pas * (mode === "footprint" ? 14 : 20), mg = Math.max((hi - lo) * 0.08, (mini - (hi - lo)) / 2, m.m.pas * 2); lo -= mg; hi += mg
    if (V.y0 != null && V.y1 != null) { lo = V.y0; hi = V.y1 }
    const Y = (p: number) => ((hi - p) / (hi - lo)) * h, P = (y: number) => hi - (y / h) * (hi - lo), T0 = T * 1000, XT = (t: number) => { const j = Math.floor(t / T0) * T0; let a = i0, z = der; while (a < z) { const q = (a + z + 1) >> 1; if (L[q].t <= j) a = q; else z = q - 1 } return X(a) + Math.min(1, Math.max(0, (t - L[a].t) / T0)) * bw }
    geo.current = { xw, h, a: hi, b: lo, n0: fin, l: L }
    g.save(); g.beginPath(); g.rect(0, 0, xw, h); g.clip()

    // Liquidité en attente dans le carnet, seconde par seconde
    if (o.heat && m.heat.length > 1) {
      const key = [W, H, bw, V.dec.toFixed(2), lo.toFixed(5), hi.toFixed(5), T].join(), im = img.current
      if (im.k !== key || now - im.t > 900) {
        const PX = 2, w = Math.ceil(xw / PX), hh = Math.ceil(h / 2), c = im.c ?? document.createElement("canvas"); c.width = w; c.height = hh; const q = c.getContext("2d")!, D = q.createImageData(w, hh), pas = m.m.pasHeat, hv = m.heat, ech: number[] = []
        for (let i = Math.max(0, hv.length - 600); i < hv.length; i += 40) for (let j = 0; j < NH; j += 3) if (hv[i].v[j] > 0) ech.push(hv[i].v[j])
        const max = Math.log1p(quantile(ech, 0.985) * 1.15) || 1, mn = Math.log1p(quantile(ech, 0.3)); let ci = 0; const tFin = L[L.length - 1].t + T0, xFin = XT(Math.min(now, tFin))
        // Du plus ancien au plus récent : chaque colonne de pixels prend le carnet connu à cet instant
        const tDe = (px: number) => { const x = px * PX, i = fin + 1 - (xw - marge - x) / bw, a = Math.floor(i), b = L[Math.max(0, Math.min(L.length - 1, a))]; return x >= xFin ? Infinity : b.t + (i - a) * T0 }
        for (let x = 0; x < w; x++) {
          const t = tDe(x); if (t < hv[0].t - T0) continue
          while (ci < hv.length - 1 && hv[ci + 1].t <= t) ci++
          if (hv[ci].t > t || (t !== Infinity && t - hv[ci].t > Math.max(T0, 8000))) continue
          const col = hv[t === Infinity ? hv.length - 1 : ci]
          for (let y = 0; y < hh; y++) { const j = idx(P(y * 2 + 1), pas) - col.base; if (j < 0 || j >= NH) continue; const v = col.v[j]; if (!(v > 0)) continue; const e = Math.max(0, Math.min(255, ((Math.log1p(v) - mn) / (max - mn)) * 255)) | 0, z = (y * w + x) * 4; D.data[z] = LUT[e * 3]; D.data[z + 1] = LUT[e * 3 + 1]; D.data[z + 2] = LUT[e * 3 + 2]; D.data[z + 3] = 255 }
        }
        q.putImageData(D, 0, 0); im.c = c; im.k = key; im.t = now
      }
      g.imageSmoothingEnabled = false; g.globalAlpha = mode === "footprint" ? 0.45 : 0.95; g.drawImage(im.c!, 0, 0, xw, h); g.globalAlpha = 1
    }

    // Grille
    const saut = pasJoli((hi - lo) / (h / 52)), traits: number[] = []; for (let p = Math.ceil(lo / saut) * saut; p < hi; p += saut) traits.push(p)
    g.strokeStyle = o.heat ? "rgba(255,255,255,.05)" : C.grille; g.lineWidth = 1; g.beginPath(); for (const p of traits) { const y = Math.round(Y(p)) + 0.5; g.moveTo(0, y); g.lineTo(xw, y) } g.stroke()

    // Zones laissées par les déséquilibres empilés
    if (o.signaux) for (const z of m.zones) { const x0 = XT(z.t), x1 = z.morte ? XT(z.morte) : xw; if (x1 < 0 || x0 > xw || z.t < L[i0].t) continue; g.fillStyle = z.s > 0 ? "rgba(47,212,138,.10)" : "rgba(255,95,107,.10)"; const y0 = Y(z.haut + m.m.pas / 2); g.fillRect(x0, y0, Math.max(2, x1 - x0), Math.max(2, Y(z.bas - m.m.pas / 2) - y0)) }

    // Profil de volume de la séance (flux direct), et celui du CME en contour ambre
    const LP = Math.min(130, xw * 0.13)
    if (o.profil) {
      if (now - prof.current.t > 1500 || prof.current.m !== m) { const s = m.debutJour, c = new Map<number, Cellule>(); for (const b of m.serie(300)) if (b.t >= s) for (const [i, v] of b.cel) { const x = c.get(i); if (x) { x[0] += v[0]; x[1] += v[1] } else c.set(i, [v[0], v[1]]) } prof.current = { t: now, m, c } }
      const gr = Math.max(1, Math.ceil((3 / h) * (hi - lo) / m.m.pas)), c = grossit(prof.current.c, gr), pas = m.m.pas * gr; let mx = 0; for (const v of c.values()) mx = Math.max(mx, v[0] + v[1])
      if (mx) { const z = zoneDeValeur(volumes(c)), eh = Math.max(1, (pas / (hi - lo)) * h - 1); for (const [i, v] of c) { const y = Y((i + (gr > 1 ? 0.5 : 0)) * pas) - eh / 2; if (y < -5 || y > h) continue; const va = z && i >= z.bas && i <= z.haut, a = (v[0] / mx) * LP, b = (v[1] / mx) * LP; g.fillStyle = va ? "rgba(255,95,107,.50)" : "rgba(255,95,107,.22)"; g.fillRect(0, y, a, eh); g.fillStyle = va ? "rgba(47,212,138,.50)" : "rgba(47,212,138,.22)"; g.fillRect(a, y, b, eh) } }
    }
    if (o.cme && cmeProfil?.size) {
      const pas = m.m.pasHeat, gr = Math.max(1, Math.ceil((4 / h) * (hi - lo) / pas)), c = new Map<number, number>(); for (const [i, v] of cmeProfil) { const j = Math.floor(i / gr); c.set(j, (c.get(j) ?? 0) + v) } let mx = 0; for (const v of c.values()) mx = Math.max(mx, v)
      g.strokeStyle = C.ambre; g.globalAlpha = 0.75; g.lineWidth = 1.2; g.beginPath(); let d = false; for (const j of [...c.keys()].sort((a, b) => b - a)) { const y = Y((j + 0.5) * gr * pas); if (y < -20 || y > h + 20) continue; const x = (c.get(j)! / mx) * LP; if (d) g.lineTo(x, y); else { g.moveTo(x, y); d = true } } g.stroke(); g.globalAlpha = 1
    }

    // Prix moyen du jour et ses écarts
    if (o.vwap) {
      const s = m.debutJour, pts: [number, number, number][] = []; let q = 0, pq = 0, p2 = 0
      for (let i = 0; i <= der; i++) { const b = L[i]; if (b.t < s) continue; const p = (b.h + b.l + b.c) / 3; q += b.v; pq += p * b.v; p2 += p * p * b.v; if (i >= i0 && q > 0) { const v = pq / q; pts.push([X(i) + bw / 2, v, Math.sqrt(Math.max(0, p2 / q - v * v))]) } }
      for (const [e, a] of [[0, 0.95], [1, 0.35], [-1, 0.35], [2, 0.22], [-2, 0.22]] as const) { g.strokeStyle = C.bleu; g.globalAlpha = a; g.lineWidth = e ? 1 : 1.6; g.beginPath(); pts.forEach(([x, v, s2], i) => (i ? g.lineTo(x, Y(v + e * s2)) : g.moveTo(x, Y(v + e * s2)))); g.stroke() } g.globalAlpha = 1
    }

    // Barres
    const lignePx = (m.m.pas / (hi - lo)) * h, gr = Math.max(1, Math.ceil((bw >= 74 ? 13 : 4) / lignePx)), eh = lignePx * gr, chiffres = bw >= 74 && eh >= 11, detail = mode === "footprint" && bw >= 22
    for (let i = i0; i <= der; i++) {
      const b = L[i], x = X(i); if (x > xw || x + bw < 0) continue
      const up = b.c >= b.o, col = up ? C.achat : C.vente, sel = choisi != null && b.t === choisi
      if (sel) { g.fillStyle = "rgba(90,169,255,.10)"; g.fillRect(x, 0, bw, h) }
      if (detail && b.f && b.f.cel.size) {
        const c = grossit(b.f.cel, gr), vs = [...c.values()].map((v) => v[0] + v[1]), mx = Math.max(...vs), ds = new Map(desequilibres(c, 3, quantile(vs, 0.45)).map((d) => [d.i * d.s, d.s])), poc = zoneDeValeur(volumes(c))?.poc, bx = x + 7, cw = bw - 10
        g.fillStyle = C.fond; const yh = Y(b.h) - eh / 2; g.globalAlpha = o.heat ? 0.55 : 0.92; g.fillRect(x, yh, bw - 1, Y(b.l) - yh + eh / 2); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 3.5, Y(b.h)); g.lineTo(x + 3.5, Y(b.l)); g.stroke(); g.fillStyle = col; g.fillRect(x + 1.5, Math.min(Y(b.o), Y(b.c)), 4, Math.max(1, Math.abs(Y(b.o) - Y(b.c))))
        g.textBaseline = "middle"
        for (const [j, v] of c) {
          const y = Y((j + (gr > 1 ? 0.5 : 0)) * gr * m.m.pas) - eh / 2; if (y > h || y + eh < 0) continue
          const t = v[0] + v[1], d = v[1] - v[0], f = t / mx; g.fillStyle = d >= 0 ? `rgba(47,212,138,${0.05 + f * 0.4})` : `rgba(255,95,107,${0.05 + f * 0.4})`; g.fillRect(bx, y + 0.5, cw, Math.max(1, eh - 1))
          if (j === poc) { g.strokeStyle = "rgba(230,233,238,.65)"; g.lineWidth = 1; g.strokeRect(bx + 0.5, y + 1, cw - 1, Math.max(1, eh - 2)) }
          if (chiffres) {
            const da = ds.get(j) === 1, dv = j !== 0 && ds.get(-j) === -1; g.font = mono(Math.min(11, eh - 2), 500); const cx = bx + cw / 2
            g.textAlign = "right"; g.fillStyle = dv ? "#ff8a93" : "rgba(230,233,238,.80)"; if (dv) g.font = mono(Math.min(11, eh - 2), 700); g.fillText(court(v[0]), cx - 5, y + eh / 2 + 0.5)
            g.font = mono(Math.min(11, eh - 2), da ? 700 : 500); g.textAlign = "left"; g.fillStyle = da ? "#5ff0ac" : "rgba(230,233,238,.80)"; g.fillText(court(v[1]), cx + 5, y + eh / 2 + 0.5); g.fillStyle = "rgba(230,233,238,.25)"; g.fillRect(cx, y + 3, 1, eh - 6)
          } else { if (ds.get(j) === 1) { g.fillStyle = C.achat; g.fillRect(bx + cw - 2, y, 2, eh) } if (j !== 0 && ds.get(-j) === -1) { g.fillStyle = C.vente; g.fillRect(bx, y, 2, eh) } }
        }
        g.textBaseline = "alphabetic"
      } else {
        const cx = Math.round(x + bw / 2) + 0.5, w = Math.max(1, Math.min(bw * 0.72, 16)); g.strokeStyle = o.heat ? (up ? "#7dffc4" : "#ff97a0") : col; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, Y(b.h)); g.lineTo(cx, Y(b.l)); g.stroke()
        if (bw >= 3) { const y0 = Math.min(Y(b.o), Y(b.c)), e = Math.max(1, Math.abs(Y(b.o) - Y(b.c))); g.fillStyle = up ? (o.heat ? "#0d3a27" : "#12573b") : o.heat ? "#5a1720" : C.vente; g.fillRect(cx - w / 2, y0, w, e); g.strokeRect(cx - w / 2, y0, w, e) }
      }
    }
    // Grosses transactions en bulles
    if (o.signaux && !(mode === "footprint" && chiffres)) for (const s of m.signaux) if ((s.type === "gros" || s.type === "balayage") && s.t >= L[i0].t) { const x = XT(s.t), y = Y(s.p), r = Math.min(15, 2 + Math.sqrt(s.force) * 3); if (x > xw) continue; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = s.cote > 0 ? "rgba(47,212,138,.28)" : "rgba(255,95,107,.28)"; g.fill(); g.strokeStyle = s.cote > 0 ? C.achat : C.vente; g.lineWidth = s.type === "balayage" ? 2 : 1; g.stroke() }

    // Gamma par prix d'exercice, à droite
    const et: { y: number; txt: string; c: string; plein?: boolean }[] = [], ligne = (p: number | null | undefined, txt: string, c: string, tirets: number[] = [], x0 = 0) => { if (p == null || p < lo || p > hi) return; const y = Math.round(Y(p)) + 0.5; g.strokeStyle = c; g.globalAlpha = 0.75; g.lineWidth = 1; g.setLineDash(tirets); g.beginPath(); g.moveTo(Math.max(0, x0), y); g.lineTo(xw, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; et.push({ y, txt, c }) }
    if (o.gex && gamma) {
      const l = gamma.lignes.filter((s) => s.p >= lo && s.p <= hi), mx = Math.max(1, ...l.map((s) => Math.abs(s.net))), G = Math.min(110, xw * 0.12)
      for (const s of l) { const w = (Math.abs(s.net) / mx) * G, y = Y(s.p); g.fillStyle = s.net >= 0 ? "rgba(157,140,255,.55)" : "rgba(255,159,90,.55)"; g.fillRect(xw - w, y - 2, w, 4) }
      ligne(gamma.murHaut, "Mur de calls", C.gamma, [6, 3]); ligne(gamma.murBas, "Mur de puts", C.gammaNeg, [6, 3]); ligne(gamma.bascule, "Bascule gamma", C.blanc, [2, 3])
    }
    if (o.niveaux) for (const n of m.points) if (n.etat !== "accepte") ligne(n.p, n.nom + (n.etat === "pris" ? " · pris" : ""), n.etat === "pris" ? C.faible : C.blanc, n.etat === "pris" ? [1, 4] : [], XT(n.t))
    if (o.cme && cme) { ligne(cme.poc, "POC CME", C.ambre); ligne(cme.haut, "Haut valeur CME", C.ambre, [4, 4]); ligne(cme.bas, "Bas valeur CME", C.ambre, [4, 4]); ligne(cme.pocV, "POC CME veille", C.ambre, [1, 3]) }
    // Prix de liquidation des plus gros acteurs
    if (o.liq) { const l = [...m.acteurs.values()].filter((a) => a.pos?.liq && a.pos.liq > lo && a.pos.liq < hi).sort((a, b) => b.pos!.valeur - a.pos!.valeur).slice(0, 25), mx = Math.max(1, ...l.map((a) => a.pos!.valeur)); for (const a of l) { const y = Y(a.pos!.liq!), w = 14 + (a.pos!.valeur / mx) * 60; g.strokeStyle = a.pos!.taille > 0 ? C.vente : C.achat; g.lineWidth = 2; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(xw - w, y); g.lineTo(xw, y); g.stroke(); g.globalAlpha = 1 } }

    // Signaux : une lettre dans un rond, du côté qu'ils favorisent
    let vise: Signal | null = null
    if (o.signaux) { const pile = new Map<string, number>(); for (const s of m.signaux) { const lt = LETTRE[s.type]; if (!lt || s.t < L[i0].t) continue; const x = XT(s.t - 1); if (x > xw || x < 0) continue; const kk = `${Math.round(x / 16)}${s.cote}`, r = pile.get(kk) ?? 0; pile.set(kk, r + 1); const b = L.findLast((q) => q.t <= s.t - 1) ?? L[der], y = (s.cote > 0 ? Y(Math.min(b.l, s.p)) + 14 : Y(Math.max(b.h, s.p)) - 14) + s.cote * r * 17; g.beginPath(); g.arc(x, y, 7.5, 0, 7); g.fillStyle = C.fond; g.fill(); g.strokeStyle = s.cote > 0 ? C.achat : C.vente; g.lineWidth = 1.4; g.stroke(); g.fillStyle = s.cote > 0 ? "#5ff0ac" : "#ff8a93"; g.font = mono(10, 700); g.textAlign = "center"; g.fillText(lt, x, y + 3.5); if (V.dedans && Math.hypot(V.mx - x, V.my - y) < 10) vise = s } }
    g.restore()

    // Étiquettes des niveaux, écartées pour rester lisibles
    et.sort((a, b) => a.y - b.y); let py = -99; g.font = mono(10); g.textAlign = "right"; for (const e of et) { const y = Math.max(e.y, py + 13); if (y > h - 3) break; py = y; const w = g.measureText(e.txt).width; g.fillStyle = "rgba(7,8,9,.78)"; g.fillRect(xw - w - 10, y - 12, w + 8, 12); g.fillStyle = e.c; g.fillText(e.txt, xw - 6, y - 2.5) }

    // Delta par barre et delta cumulé depuis le début de la séance
    if (pane) {
      const y0 = h, y1 = h + pane; g.strokeStyle = C.ligne; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(W, y0 + 0.5); g.moveTo(0, y1 + 0.5); g.lineTo(W, y1 + 0.5); g.moveTo(0, y1 + pane + 0.5); g.lineTo(W, y1 + pane + 0.5); g.stroke()
      const md = Math.max(1, ...vis.map((b) => Math.abs(b.d ?? 0))), mid = y0 + pane / 2; g.save(); g.beginPath(); g.rect(0, y0, xw, pane * 2); g.clip()
      for (let i = i0; i <= der; i++) { const b = L[i]; if (b.d == null) continue; const e = (b.d / md) * (pane / 2 - 5); g.fillStyle = b.d >= 0 ? C.achat : C.vente; g.globalAlpha = 0.85; g.fillRect(X(i) + bw * 0.14, Math.min(mid, mid - e), Math.max(1, bw * 0.72), Math.max(1, Math.abs(e))); g.globalAlpha = 1; if (bw >= 60 && X(i) > 34) { g.font = mono(10); g.textAlign = "center"; g.fillStyle = C.texte; g.fillText(court(b.d), X(i) + bw / 2, b.d >= 0 ? y1 - 5 : y0 + 12) } }
      const s = m.debutJour; let cum = 0; const pts: [number, number][] = []; for (let i = 0; i <= der; i++) { const b = L[i]; if (b.t < s || b.d == null) continue; cum += b.d; if (i >= i0) pts.push([X(i) + bw / 2, cum]) }
      if (pts.length > 1) { const a = Math.min(...pts.map((p) => p[1])), z = Math.max(...pts.map((p) => p[1])), f = (v: number) => y1 + pane - 7 - ((v - a) / (z - a || 1)) * (pane - 16); g.strokeStyle = C.bleu; g.lineWidth = 1.6; g.beginPath(); pts.forEach(([x, v], i) => (i ? g.lineTo(x, f(v)) : g.moveTo(x, f(v)))); g.stroke() }
      g.restore(); g.font = mono(10); g.textAlign = "left"; g.fillStyle = C.doux; g.fillText("Delta", 6, y0 + 13); g.fillText("CVD de la séance", 6, y1 + 13); if (pts.length) { g.textAlign = "left"; g.fillStyle = C.bleu; g.fillText(court(pts[pts.length - 1][1]), xw + 7, y1 + pane / 2 + 4) } const dd = L[der].d; if (dd != null) { g.fillStyle = dd >= 0 ? C.achat : C.vente; g.fillText(court(dd), xw + 7, y0 + pane / 2 + 4) }
    }

    // Axe des prix, axe du temps
    g.fillStyle = C.panneau; g.fillRect(xw, 0, AXE, h); g.strokeStyle = C.ligne; g.beginPath(); g.moveTo(xw + 0.5, 0); g.lineTo(xw + 0.5, H); g.stroke(); g.font = mono(11); g.textAlign = "left"; g.fillStyle = C.doux; for (const p of traits) { const y = Y(p); if (y > 8 && y < h - 4) g.fillText(fmt(p), xw + 7, y + 4) }
    const Pn = m.prix; if (Pn != null && Pn > lo && Pn < hi) { const y = Y(Pn), b = L[L.length - 1], c = b.c >= b.o ? C.achat : C.vente; g.strokeStyle = c; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(0, y); g.lineTo(xw, y); g.stroke(); g.setLineDash([]); g.fillStyle = c; g.fillRect(xw + 1, y - 9, AXE - 1, 18); g.fillStyle = "#05070a"; g.font = mono(11, 700); g.fillText(fmt(Pn), xw + 7, y + 4) }
    g.font = mono(10); g.fillStyle = C.doux; g.textAlign = "center"; const tous = Math.max(1, Math.ceil(76 / bw)); for (let i = i0; i <= der; i++) { const x = X(i) + bw / 2; if (Math.round(L[i].t / T0) % tous || x < 22 || x > xw - 20) continue; g.fillText(T >= 3600 && new Date(L[i].t).getHours() < T / 3600 * tous ? new Date(L[i].t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : heure(L[i].t, T < 60), x, H - 6) }

    // Croix, bougie survolée, explication du signal visé
    const iS = V.dedans && V.mx < xw ? Math.max(i0, Math.min(der, Math.floor(fin + 1 - (xw - marge - V.mx) / bw))) : der, b = L[iS]
    if (V.dedans && V.mx < xw && V.my < h && !V.tire?.bouge) { g.strokeStyle = "rgba(213,220,230,.35)"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(V.mx + 0.5, 0); g.lineTo(V.mx + 0.5, H - BAS); g.moveTo(0, V.my + 0.5); g.lineTo(xw, V.my + 0.5); g.stroke(); g.setLineDash([]); g.fillStyle = "#2a313b"; g.fillRect(xw + 1, V.my - 9, AXE - 1, 18); g.fillStyle = C.texte; g.font = mono(11); g.textAlign = "left"; g.fillText(fmt(P(V.my)), xw + 7, V.my + 4) }
    g.font = mono(11); g.textAlign = "left"; const info = `${heure(b.t, T < 60)}  O ${fmt(b.o)}  H ${fmt(b.h)}  B ${fmt(b.l)}  C ${fmt(b.c)}  Vol ${court(b.v)}`, wi = g.measureText(info).width, dt = b.d != null ? `  Δ ${court(b.d)}` : "  Δ inconnu"; const wt = wi + g.measureText(dt).width; if (wt + 20 < xw) { g.fillStyle = "rgba(7,8,9,.72)"; g.fillRect(4, 4, wt + 12, 19); g.fillStyle = C.blanc; g.fillText(info, 10, 17.5); g.fillStyle = b.d == null ? C.faible : b.d >= 0 ? C.achat : C.vente; g.fillText(dt, 10 + wi, 17.5) }
    if (vise) { const s: Signal = vise, t = `${SIGNAUX[s.type].nom} · ${fmt(s.p)} · ${heure(s.t)}`; g.font = mono(11); const w = Math.max(g.measureText(t).width, g.measureText(s.txt).width) + 18, x = Math.min(V.mx + 12, xw - w - 4), y = Math.min(V.my + 12, h - 46); g.fillStyle = "#161b22"; g.strokeStyle = s.cote > 0 ? C.achat : C.vente; g.fillRect(x, y, w, 40); g.strokeRect(x + 0.5, y + 0.5, w, 40); g.fillStyle = s.cote > 0 ? "#5ff0ac" : "#ff8a93"; g.fillText(t, x + 9, y + 16); g.fillStyle = C.texte; g.fillText(s.txt, x + 9, y + 32) }
    if (mode === "footprint" && !vis.some((q) => q.f)) { g.font = mono(12); g.textAlign = "center"; g.fillStyle = C.doux; g.fillText(m.ref ? "Le détail se remplit à partir de maintenant : laisse l'app ouverte." : "Pas de flux en direct ici : bougies du CME, différées.", xw / 2, 44) }
    if (V.dec > 3) { g.fillStyle = "#1c222b"; g.fillRect(xw - 100, h - 30, 92, 22); g.fillStyle = C.texte; g.font = mono(11); g.textAlign = "center"; g.fillText("Revenir →", xw - 54, h - 15) }
  }

  const pos = (e: React.PointerEvent | React.WheelEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  return (
    <div className="of-toile" onWheel={(e) => { const V = vue.current, G = geo.current, [x] = pos(e); if (e.shiftKey || x > G.xw) { const y0 = V.y0 ?? G.b, y1 = V.y1 ?? G.a, c = (y0 + y1) / 2, f = Math.exp((e.deltaY || e.deltaX) * 0.0012); V.y0 = c - (c - y0) * f; V.y1 = c + (y1 - c) * f } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) V.dec = Math.max(0, Math.min(G.l.length - 5, V.dec - e.deltaX / V.bw)); else V.bw = Math.max(2, Math.min(190, V.bw * Math.exp(-e.deltaY * 0.0014))) }}
      onPointerDown={(e) => { const V = vue.current, G = geo.current, [x, y] = pos(e); if (V.dec > 3 && x > G.xw - 100 && x < G.xw && y > G.h - 30 && y < G.h) { V.dec = 0; V.y0 = V.y1 = null; return } (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); V.tire = { x, y, dec: V.dec, y0: V.y0 ?? G.b, y1: V.y1 ?? G.a, axe: x > G.xw, bouge: false } }}
      onPointerMove={(e) => { const V = vue.current, G = geo.current, [x, y] = pos(e); V.mx = x; V.my = y; V.dedans = true; const t = V.tire; if (!t) return; if (Math.hypot(x - t.x, y - t.y) > 4) t.bouge = true; if (!t.bouge) return; if (t.axe) { const c = (t.y0 + t.y1) / 2, f = Math.exp((y - t.y) * 0.005); V.y0 = c - (c - t.y0) * f; V.y1 = c + (t.y1 - c) * f } else { V.dec = Math.max(-20, Math.min(G.l.length - 5, t.dec + (x - t.x) / V.bw)); if (V.y0 != null || Math.abs(y - t.y) > 24) { const d = ((y - t.y) / G.h) * (t.y1 - t.y0); V.y0 = t.y0 + d; V.y1 = t.y1 + d } } }}
      onPointerUp={() => { const V = vue.current, G = geo.current, t = V.tire; V.tire = null; if (!t || t.bouge || t.x > G.xw) return; const i = Math.floor(G.n0 + 1 - (G.xw - (mode === "footprint" ? 40 : 90) - t.x) / V.bw), b = G.l[i]; if (b) choisit(b.t === choisi ? null : b.t) }}
      onPointerLeave={() => { vue.current.dedans = false }} onDoubleClick={() => { vue.current.y0 = vue.current.y1 = null; vue.current.dec = 0 }}>
      <Toile dessine={dessine} ips={24} label={`Graphique ${m.m.nom}, ${mode}`} />
    </div>
  )
}

export function pasJoli(x: number) { const e = 10 ** Math.floor(Math.log10(x)), f = x / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e }
