"""Recherche v12 : existe-t-il mieux que le robot de 35 règles (retour à la moyenne journalier, 14 marchés) ?

Toutes les familles testées sur données journalières gratuites (Yahoo, HistData, FRED, Fed), 2000-2026, frais compris.

RÈGLES FIXÉES AVANT TOUT RÉSULTAT (ne pas modifier après avoir vu les chiffres) :
  Période de conception et de sélection (« IS ») : jusqu'au 31/12/2017. Période cachée (« OOS ») : 2018-2026, ouverte
  une seule fois par `python research_v12.py final`, après que la liste des candidats a été figée dans candidats.json.
  Une variante = une famille × une règle × une classe de marchés (la même règle appliquée à tous les marchés de la
  classe : pas de choix marché par marché).
  Pour chaque groupe (même règle, même classe, réglages différents) :
    a. stabilité : au moins la moitié des réglages du groupe gagnent sur l'IS, et la médiane du groupe est positive ;
    b. on prend le meilleur réglage du groupe (rendement par unité de risque sur l'IS), s'il gagne sur les deux moitiés
       de l'IS (avant 2009 / 2009-2017), avec au moins 100 trades (règles à trades) ou 5 ans de données ;
    c. ratio de Sharpe « dégonflé » (Bailey et López de Prado, 2014) calculé avec le nombre TOTAL de variantes testées :
       ≥ 0,95 pour être « retenu strict » ; sinon le candidat est seulement « informatif ».
  OOS (une seule fois) : le candidat doit gagner aussi sur 2018-2026 (rendement par unité de risque > 0, espérance par
  trade > 0, au moins 30 trades pour les règles à trades).
  Comparaison à risque égal : chaque candidat est mis à la même volatilité quotidienne que le robot (facteur calculé avec
  la volatilité du candidat sur l'IS seulement). Ensemble = robot + candidats retenus stricts, parts de risque égales,
  remis au risque du robot avec les corrélations de l'IS (robot recalculé sur HistData 2000-2017).
Frais : spread payé à chaque trade (ou à chaque changement de position) ; financement de nuit des CFD : taux court
américain (^IRX) + 2,5 %/an à l'achat, max(0 ; 2,5 % − taux) à la vente ; forex : 1 %/an de marge du courtier − écart de
taux entre les deux devises (le portage est donc payé ou reçu) ; crypto : 20 %/an dans les deux sens.
"""
from __future__ import annotations

import itertools
import json
import sys
import warnings
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import norm

import data_v12 as dv

warnings.filterwarnings("ignore")
OUT = Path("results/v12")
IS_END = pd.Timestamp("2017-12-31")
H1_END = pd.Timestamp("2008-12-31")
OOS_START = pd.Timestamp("2018-01-01")


# ─── Chargement et nettoyage ────────────────────────────────────────────────
@dataclass
class Mkt:
    t: str
    name: str
    cls: str
    idx: pd.DatetimeIndex
    o: np.ndarray
    h: np.ndarray
    l: np.ndarray
    c: np.ndarray
    sp: float          # spread aller-retour en fraction du prix
    finL: np.ndarray   # coût de financement par jour (fraction du nominal), position acheteuse
    finS: np.ndarray   # idem, position vendeuse (peut être négatif = portage reçu)
    atr10: np.ndarray = None
    atr20: np.ndarray = None


def raw(t):
    d = pd.read_parquet(dv.fname(t))
    d.index = pd.to_datetime(d.index).tz_localize(None).normalize()
    d = d[~d.index.duplicated()].sort_index()
    return d


def clean_ohlc(d, kind):
    d = d[["open", "high", "low", "close"] + (["adj"] if "adj" in d else [])].copy()
    d = d[d["close"] > 0].dropna(subset=["close"])
    if "adj" in d and kind in ("stock", "etf"):
        f = (d["adj"] / d["close"]).fillna(1.0)
        for x in ("open", "high", "low", "close"):
            d[x] = d[x] * f
    d = d.drop(columns=["adj"], errors="ignore")
    if kind not in ("stock", "crypto", "level"):  # pointes isolées (mauvais ticks) : aller-retour > seuil
        th = 0.04 if kind == "fx" else 0.10
        for _ in range(3):
            r = d["close"].pct_change()
            bad = (r.abs() > th) & (r.shift(-1).abs() > 0.7 * th) & (np.sign(r) != np.sign(r.shift(-1)))
            if not bad.any():
                break
            d = d[~bad]
    o = d["open"].where(d["open"] > 0, d["close"])
    pc = d["close"].shift(1).fillna(d["close"])
    h = pd.concat([d["high"], o, d["close"]], axis=1).max(axis=1)
    l = pd.concat([d["low"], o, d["close"]], axis=1).min(axis=1)
    zero = (h - l) <= 0  # jours sans plus haut/plus bas (anciennes données) : on prend l'écart entre clôtures
    h = h.where(~zero, np.maximum(d["close"], pc))
    l = l.where(~zero, np.minimum(d["close"], pc))
    return pd.DataFrame({"open": o, "high": h, "low": l, "close": d["close"]})


_irx = None
_fx_rates = None


def irx():
    global _irx
    if _irx is None:
        s = raw("^IRX")["close"] / 100
        _irx = s.clip(0, 0.2).ffill()
    return _irx


def fx_rates():
    global _fx_rates
    if _fx_rates is None:
        r = pd.read_parquet(dv.DIR / "fred_taux3m.parquet") / 100
        r.index = pd.to_datetime(r.index) + pd.offsets.MonthBegin(2)  # moyenne du mois m connue début du mois m+2 (prudent)
        r["JPY"] = r["JPY"].fillna(0.001)
        _fx_rates = r.ffill()
    return _fx_rates


def rate_on(cur, idx):
    return fx_rates()[cur].reindex(fx_rates().index.union(idx)).ffill().reindex(idx).fillna(0.0).to_numpy()


HD_V12 = dv.DIR / "histdata"


def hd_daily(sym):
    """Barres journalières (jour de 17 h à 17 h, heure de New York, comme le robot) reconstruites depuis les minutes
    HistData : 2000-2018 téléchargé pour la v12 (data/v12/histdata), 2019-2026 = barres déjà utilisées par le robot (v10)."""
    cache = dv.DIR / f"D_hd_{sym}.parquet"
    if cache.exists():
        return pd.read_parquet(cache)
    import zipfile
    from data import HISTDATA_TZ_OFFSET
    from research_v5 import daily
    from research_v8 import clean
    parts = []
    for z in sorted((HD_V12 / sym).glob("*.zip")):
        with zipfile.ZipFile(z) as zf:
            name = next(n for n in zf.namelist() if n.lower().endswith(".csv"))
            with zf.open(name) as f:
                parts.append(pd.read_csv(f, sep=";", header=None, names=["dt", "open", "high", "low", "close", "volume"]))
    D_old = None
    if parts:
        df = pd.concat(parts, ignore_index=True)
        idx = pd.to_datetime(df.pop("dt"), format="%Y%m%d %H%M%S") + HISTDATA_TZ_OFFSET
        df.index = pd.DatetimeIndex(idx).tz_localize("UTC")
        df = df.sort_index()
        df = df[~df.index.duplicated(keep="first")]
        df = clean(df)[0]
        D_old = daily(df)
        D_old.index = D_old.index.tz_convert(None)
        D_old = D_old[D_old.index < "2019-01-01"]
    newp = Path(f"results/v10/D_{sym}.parquet")
    D_new = None
    if newp.exists():
        D_new = pd.read_parquet(newp)
        D_new.index = D_new.index.tz_convert(None)
    D = pd.concat([x for x in (D_old, D_new) if x is not None]).sort_index()
    D = D[~D.index.duplicated(keep="last")][["open", "high", "low", "close"]]
    D.to_parquet(cache)
    return D


def make(t, cls, name=None, sp=None, kind=None):
    if kind is None:
        kind = "fx" if t in dv.FX else "crypto" if t in dv.CRYPTO else "stock" if t in dv.STOCKS else \
            "other" if (t.startswith("^") or t.endswith("=F")) else "etf"
    d = hd_daily(t) if kind == "fx" else clean_ohlc(raw(dv.yahoo_ticker(t)), kind)
    idx = d.index
    if kind == "fx":
        diff = rate_on(t[:3], idx) - rate_on(t[3:], idx)
        finL, finS = (0.01 - diff) / 252, (0.01 + diff) / 252
    elif kind == "crypto":
        finL = finS = np.full(len(idx), 0.20 / 252)
    else:
        ir = irx().reindex(irx().index.union(idx)).ffill().reindex(idx).fillna(0.02).to_numpy()
        finL, finS = (ir + 0.025) / 252, np.maximum(0.0, 0.025 - ir) / 252
    if sp is None:
        sp = (dv.FX.get(t) or dv.INDICES.get(t) or dv.BONDS.get(t) or dv.COMMOS.get(t) or dv.CRYPTO.get(t) or (None, 0.10 if kind == "stock" else 0.05))[1]
        if t in dv.FX:
            sp = dv.FX[t][1]
    o, h, l, c = (d[x].to_numpy(float) for x in ("open", "high", "low", "close"))
    pc = np.r_[c[0], c[:-1]]
    tr = pd.Series(np.maximum(h - l, np.maximum(abs(h - pc), abs(l - pc))))
    m = Mkt(t, name or t, cls, idx, o, h, l, c, sp / 100, finL, finS, tr.rolling(10).mean().to_numpy(), tr.rolling(20).mean().to_numpy())
    return m


def universe():
    U = {}
    U["fx"] = [make(t, "fx") for t in dv.FX]
    U["indices"] = [make(t, "indices") for t in dv.INDICES]
    U["bonds"] = [make(t, "bonds") for t in dv.BONDS]
    U["commos"] = [make(t, "commos") for t in dv.COMMOS]
    U["stocks"] = [make(t, "stocks") for t in dv.STOCKS if dv.fname(t).exists()]
    U["sectors"] = [make(t, "sectors") for t in dv.SECTORS]
    U["crypto"] = [make(t, "crypto") for t in dv.CRYPTO]
    U["us_idx"] = [m for m in U["indices"] if m.t in ("SPY", "QQQ", "IWM", "DIA")]
    return U


# ─── Moteur « trades » : entrée à la clôture, stop en ATR touché en séance ─
def run_trades(m: Mkt, sig, ex_long, ex_short, k, max_days, rr=None, trail=False, above_entry=False, atr=None):
    """Renvoie (trades [(i, j, dir, R)], R par jour). 1 R = distance au stop. Frais : spread + nuits."""
    o, h, l, c = m.o, m.h, m.l, m.c
    atr = m.atr10 if atr is None else atr
    n = len(c)
    spp = m.sp * c
    dr = np.zeros(n)
    trades = []
    nxt = 0
    for i in np.flatnonzero(sig):
        if i < nxt or i >= n - 1:
            continue
        d = int(sig[i])
        a = atr[i]
        if not a > 0:
            continue
        risk = k * a
        entry = c[i] + (spp[i] if d == 1 else 0.0)
        stop = entry - d * risk
        prev, ext, j, px, cost = entry, entry, i + 1, None, 0.0
        while j < n:
            night = (m.finL[j] if d == 1 else m.finS[j]) * c[j - 1] / risk
            dr[j] -= night
            cost += night
            if d == 1 and l[j] <= stop:
                px = min(o[j], stop)
            elif d == -1 and h[j] + spp[j] >= stop:
                px = max(o[j] + spp[j], stop)
            if px is None:
                done = (ex_long[j] if d == 1 else ex_short[j]) or j - i >= max_days
                if rr is not None and d * (c[j] - c[i]) >= rr * risk:
                    done = True
                if above_entry and d * (c[j] - c[i]) > 0:
                    done = True
                if done:
                    px = c[j] + (spp[j] if d == -1 else 0.0)
            if px is not None:
                dr[j] += d * (px - prev) / risk
                break
            mark = c[j] + (spp[j] if d == -1 else 0.0)
            dr[j] += d * (mark - prev) / risk
            prev = mark
            if trail:
                ext = max(ext, h[j]) if d == 1 else min(ext, l[j])
                stop = max(stop, ext - risk_k_trail(trail) * atr[j]) if d == 1 else min(stop, ext + risk_k_trail(trail) * atr[j])
            j += 1
        if px is None:
            j, px = n - 1, prev
        trades.append((i, j, d, d * (px - entry) / risk - cost))
        nxt = j + 1
    return trades, dr


def risk_k_trail(trail):
    return float(trail)


def sma(x, n):
    return pd.Series(x).rolling(n).mean().to_numpy()


def rsi(c, n):
    d = np.diff(c, prepend=c[0])
    up = pd.Series(np.clip(d, 0, None)).ewm(alpha=1 / n, adjust=False).mean()
    dn = pd.Series(np.clip(-d, 0, None)).ewm(alpha=1 / n, adjust=False).mean()
    return (100 - 100 / (1 + up / dn.replace(0, np.nan))).fillna(50).to_numpy()


F = np.zeros(1, bool)


def never(n):
    return np.zeros(n, bool)


# Famille 1 : retour à la moyenne (les 8 concepts du robot, mêmes définitions que v5/v6)
def mr_rsi2(m, th, sides, k):
    c = m.c; r2, s200, s5 = rsi(c, 2), sma(c, 200), sma(c, 5)
    sig = np.where((r2 < th) & (c > s200), 1, 0)
    if sides == "both":
        sig = np.where((r2 > 100 - th) & (c < s200), -1, sig)
    return run_trades(m, sig, c > s5, c < s5, k, 10)


def mr_ibs(m, th, trend, k):
    c, h, l = m.c, m.h, m.l
    ibs = (c - l) / np.where(h - l > 0, h - l, np.nan)
    ok = (c > sma(c, 200)) if trend else np.ones(len(c), bool)
    sig = np.where((ibs < th) & ok, 1, 0)
    return run_trades(m, sig, c > np.r_[np.inf, h[:-1]], never(len(c)), k, 10)


def mr_double7(m, n, k):
    c = m.c
    lo, hi = pd.Series(c).rolling(n).min().to_numpy(), pd.Series(c).rolling(n).max().to_numpy()
    sig = np.where((c <= lo) & (c > sma(c, 200)), 1, 0)
    return run_trades(m, sig, c >= hi, never(len(c)), k, 15)


def mr_down(m, n, k):
    c, h = m.c, m.h
    dn = pd.Series(np.r_[False, c[1:] < c[:-1]].astype(int)).rolling(n).sum().to_numpy() == n
    sig = np.where(dn & (c > sma(c, 200)), 1, 0)
    return run_trades(m, sig, c > np.r_[np.inf, h[:-1]], never(len(c)), k, 10)


def mr_cumrsi(m, th, k):
    c = m.c; r2 = rsi(c, 2)
    cum = r2 + np.r_[50, r2[:-1]]
    sig = np.where((cum < th) & (c > sma(c, 200)), 1, 0)
    return run_trades(m, sig, r2 > 65, never(len(c)), k, 10)


def mr_tuesday(m, k):
    c = m.c
    sig = np.where((m.idx.weekday == 0) & (c < np.r_[c[0], c[:-1]]), 1, 0)
    return run_trades(m, sig, never(len(c)), never(len(c)), k, 4, above_entry=True)


def grid_mr():
    for th, sides, k in itertools.product((5, 10, 20), ("long", "both"), (2, 3)):
        yield "MR RSI2", f"rsi<{th} {sides} stop{k}", lambda m, a=(th, sides, k): mr_rsi2(m, *a)
    for th, trend in itertools.product((0.1, 0.2), (False, True)):
        yield "MR IBS", f"ibs<{th} {'mm200' if trend else 'libre'} stop2", lambda m, a=(th, trend): mr_ibs(m, *a, 2)
    for n, k in itertools.product((7, 10), (2, 3)):
        yield "MR Double7", f"plus bas {n}j stop{k}", lambda m, a=(n, k): mr_double7(m, *a)
    for n, k in itertools.product((2, 3, 4), (2, 3)):
        yield "MR Baisses", f"{n} baisses stop{k}", lambda m, a=(n, k): mr_down(m, *a)
    for th in (20, 35):
        yield "MR RSI2 cumulé", f"cum<{th} stop2", lambda m, a=th: mr_cumrsi(m, a, 2)
    for k in (2, 3):
        yield "MR Mardi", f"stop{k}", lambda m, a=k: mr_tuesday(m, a)


# Famille 2b : cassure de Donchian, stop suiveur (deux sens, filtre MM200)
def trend_donchian(m, N, k):
    c, h, l = m.c, m.h, m.l
    hiN = pd.Series(h).rolling(N).max().shift(1).to_numpy()
    loN = pd.Series(l).rolling(N).min().shift(1).to_numpy()
    s200 = sma(c, 200)
    sig = np.where((c > hiN) & (c > s200), 1, np.where((c < loN) & (c < s200), -1, 0))
    return run_trades(m, sig, never(len(c)), never(len(c)), k, 10 ** 6, trail=k, atr=m.atr20)


# Famille 6 : cassures après compression
def brk_nr7(m, k, rr, filt):
    c, h, l = m.c, m.h, m.l
    rng = h - l
    nr7 = np.r_[False, (rng == pd.Series(rng).rolling(7).min().to_numpy())[:-1]]
    s200 = sma(c, 200)
    ph, pl = np.r_[np.inf, h[:-1]], np.r_[-np.inf, l[:-1]]
    up = nr7 & (c > ph) & ((c > s200) if filt else True)
    dn = nr7 & (c < pl) & ((c < s200) if filt else True)
    sig = np.where(up, 1, np.where(dn, -1, 0))
    return run_trades(m, sig, never(len(c)), never(len(c)), k, 20, rr=rr * 1.0)


def brk_squeeze(m, L, k):
    c = m.c
    s = pd.Series(c)
    mid, sd = s.rolling(20).mean(), s.rolling(20).std()
    width = (4 * sd / mid).to_numpy()
    comp = width <= pd.Series(width).rolling(L).min().to_numpy() * 1.0001
    recent = pd.Series(comp.astype(float)).rolling(5).max().fillna(0).to_numpy() > 0
    up, lo = (mid + 2 * sd).to_numpy(), (mid - 2 * sd).to_numpy()
    sig = np.where(recent & (c > up), 1, np.where(recent & (c < lo), -1, 0))
    return run_trades(m, sig, never(len(c)), never(len(c)), k, 20, rr=3.0)


def grid_breakout():
    for k, rr, filt in itertools.product((1, 2), (3, 5), (False, True)):
        yield "Cassure NR7", f"stop{k} obj{rr}R {'mm200' if filt else 'libre'}", lambda m, a=(k, rr, filt): brk_nr7(m, *a)
    for L, k in itertools.product((60, 120), (2, 3)):
        yield "Cassure compression", f"min {L}j stop{k}", lambda m, a=(L, k): brk_squeeze(m, *a)


def grid_donchian():
    for N, k in itertools.product((20, 55), (3, 5)):
        yield "Tendance Donchian", f"N{N} suiveur{k}", lambda m, a=(N, k): trend_donchian(m, *a)


# Famille 3 : saisonnalité
def month_pos(m):
    per = m.idx.to_period("M")
    one = pd.Series(1, index=m.idx)
    return one.groupby(per).cumcount(ascending=False).to_numpy(), one.groupby(per).cumcount().to_numpy()


def seas_tom(m, before, after):
    pe, ps = month_pos(m)
    sig = np.where(pe == before, 1, 0)
    ex = ps == after - 1
    return run_trades(m, sig, ex, never(len(m.c)), 2, 15)


_hol = None


def preholiday_days():
    """Jours de bourse US suivis d'un jour férié en semaine (calendrier de SPY) : connus à l'avance."""
    global _hol
    if _hol is None:
        cal = raw("SPY").index
        nxt = cal[1:]
        cur = cal[:-1]
        gap = np.array([np.busday_count(a.date(), b.date()) for a, b in zip(cur, nxt)])
        _hol = set(cur[gap > 1])
    return _hol


def seas_prehol(m, off, hold):
    ph = np.array([d in preholiday_days() for d in m.idx])
    pos = np.flatnonzero(ph)
    sig = np.zeros(len(m.c), int)
    ex = np.zeros(len(m.c), bool)
    for p in pos:
        if p - off >= 0 and p + hold < len(m.c):
            sig[p - off] = 1
            ex[p + hold] = True
    return run_trades(m, sig, ex, never(len(m.c)), 2, 6)


_fomc = None


def fomc_days():
    global _fomc
    if _fomc is None:
        _fomc = pd.DatetimeIndex(pd.read_parquet(dv.DIR / "fomc.parquet")["date"])
    return _fomc


def seas_fomc(m, ent, hold):
    sig = np.zeros(len(m.c), int)
    ex = np.zeros(len(m.c), bool)
    pos = m.idx.get_indexer(fomc_days())
    for p in pos[pos >= 0]:
        if p - ent >= 0 and p + hold < len(m.c):
            sig[p - ent] = 1
            ex[p + hold] = True
    return run_trades(m, sig, ex, never(len(m.c)), 2, 5)


def grid_tom():
    for b, a in itertools.product((0, 1, 2, 3), (1, 3, 5)):
        yield "Saison fin de mois", f"J-{b + 1} -> J+{a}", lambda m, x=(b, a): seas_tom(m, *x)


def grid_prehol():
    for off, hold in itertools.product((1, 2), (0, 1)):
        yield "Saison veille de férié", f"entrée J-{off} sortie J{'+1' if hold else ''}", lambda m, x=(off, hold): seas_prehol(m, *x)


def grid_fomc():
    for ent, hold in itertools.product((1, 2), (0, 1)):
        yield "Saison FOMC", f"entrée J-{ent} sortie J{'+1' if hold else ''}", lambda m, x=(ent, hold): seas_fomc(m, *x)


def overnight(m, skip_fri):
    """Achat à la clôture, vente à l'ouverture suivante, chaque jour : renvoie une série de rendements (fraction)."""
    o, c = m.o, m.c
    r = np.r_[0.0, o[1:] / c[:-1] - 1]
    days = np.r_[1, np.diff(m.idx.values).astype("timedelta64[D]").astype(int)]
    fin = m.finL * days  # nuits réellement passées (week-end = 3)
    take = np.ones(len(c), bool)
    if skip_fri:
        take = np.r_[False, (m.idx.weekday[:-1] != 4)]
    take[0] = False
    ret = np.where(take, r - m.sp - fin, 0.0)
    return int(take.sum()), ret


# ─── Moteur « portefeuille » : poids décidés à la clôture t, appliqués à t+1 ─
def panel(ms, field="c"):
    return pd.DataFrame({m.t: pd.Series(getattr(m, field), index=m.idx) for m in ms}).sort_index()


def port_returns(ms, W):
    """W : poids (fraction du capital, signe = sens) décidés à la clôture. Renvoie rendements journaliers nets de frais."""
    C = panel(ms).reindex(W.index).ffill()
    R = C.pct_change().fillna(0.0)
    W = W.reindex(columns=C.columns).fillna(0.0)
    sp = pd.Series({m.t: m.sp for m in ms})
    FL = pd.DataFrame({m.t: pd.Series(m.finL, index=m.idx) for m in ms}).reindex(W.index).ffill().fillna(0.0)
    FS = pd.DataFrame({m.t: pd.Series(m.finS, index=m.idx) for m in ms}).reindex(W.index).ffill().fillna(0.0)
    Wp = W.shift(1).fillna(0.0)
    gross = (Wp * R).sum(axis=1)
    cost = (W - Wp).abs().mul(sp, axis=1).sum(axis=1) + (Wp.clip(lower=0) * FL).sum(axis=1) + ((-Wp).clip(lower=0) * FS).sum(axis=1)
    turn = ((W - Wp).abs() > 1e-9).sum(axis=1)
    return gross - cost, int(turn.sum())


def vol_ann(C, n=60):
    return C.pct_change().ewm(span=n, min_periods=n).std() * np.sqrt(252)


def buffered(T, buf=0.25):
    """Ne réajuste que si l'écart à la cible dépasse 25 % (moins de frais)."""
    A = T.to_numpy().copy()
    out = np.zeros_like(A)
    for i in range(1, len(A)):
        prev, t = out[i - 1], np.nan_to_num(A[i])
        chg = (np.sign(t) != np.sign(prev)) | (np.abs(t - prev) > buf * np.abs(t))
        out[i] = np.where(chg, t, prev)
    return pd.DataFrame(out, index=T.index, columns=T.columns)


def month_ends(idx):
    s = pd.Series(idx, index=idx)
    return set(s.groupby(idx.to_period("M")).max())


def hold_monthly(T):
    """Poids recalculés le dernier jour de chaque mois, gardés tout le mois."""
    me = month_ends(T.index)
    mask = pd.Series([d in me for d in T.index], index=T.index)
    return T.where(mask, np.nan).ffill().fillna(0.0)


# Famille 2a : tendance par marché (façon CTA, comme v10)
def tsmom(ms, look):
    C = panel(ms).ffill()
    vol = vol_ann(C)
    if look == "blend":
        sig = sum(np.sign(C / C.shift(n) - 1) for n in (21, 63, 126, 252)) / 4
    else:
        sig = np.sign(C / C.shift(look) - 1)
    T = (sig * 0.02 / vol).clip(-4, 4)
    T = T.where(C.notna())
    return port_returns(ms, buffered(T.fillna(0.0)))


# Famille 2c : momentum en classement entre marchés
def xsmom(ms, look, mode):
    C = panel(ms).ffill()
    vol = vol_ann(C)
    score = C.shift(21) / C.shift(look) - 1 if look == 252 else C / C.shift(look) - 1
    rk = score.rank(axis=1, pct=True)
    cnt = score.notna().sum(axis=1)
    sig = (rk > 2 / 3).astype(float) - ((rk <= 1 / 3).astype(float) if mode == "ls" else 0.0)
    sig = sig.where(cnt >= 4, 0.0)
    T = (sig * 0.02 / vol).clip(-4, 4).fillna(0.0)
    return port_returns(ms, hold_monthly(T))


# Famille 4 : portage (carry) forex
def carry(U, n, filt):
    pairs = {m.t: m for m in U["fx"]}
    cur = ["EUR", "GBP", "AUD", "NZD", "JPY", "CHF", "CAD"]
    idx = pairs["EURUSD"].idx.union(pairs["USDJPY"].idx)
    usd = {}
    for c in cur:
        if c + "USD" in pairs:
            s = pd.Series(pairs[c + "USD"].c, index=pairs[c + "USD"].idx)
            if c == "AUD":  # si AUDUSD manque au début : AUDJPY / USDJPY
                alt = pd.Series(pairs["AUDJPY"].c, index=pairs["AUDJPY"].idx) / pd.Series(pairs["USDJPY"].c, index=pairs["USDJPY"].idx)
                s = s.combine_first(alt)
        else:
            s = 1 / pd.Series(pairs["USD" + c].c, index=pairs["USD" + c].idx)
        usd[c] = s
    P = pd.DataFrame(usd).reindex(idx).ffill()
    rates = pd.DataFrame({c: rate_on(c, idx) for c in cur + ["USD"]}, index=idx)
    R = P.pct_change().fillna(0.0) + (rates[cur].sub(rates["USD"], axis=0)) / 252  # rendement d'une position achat devise/USD, portage compris
    vol = (P.pct_change().ewm(span=60, min_periods=60).std() * np.sqrt(252))
    me = month_ends(idx)
    W = pd.DataFrame(0.0, index=idx, columns=cur)
    mom = P / P.shift(63) - 1
    w = pd.Series(0.0, index=cur)
    for d in idx:
        if d in me:
            rk = rates.loc[d].sort_values()
            lo, hi = list(rk.index[:n]), list(rk.index[-n:])
            w = pd.Series(0.0, index=cur)
            for c in hi:
                if c != "USD" and (not filt or mom.at[d, c] > 0):
                    w[c] = 0.02 / vol.at[d, c] if vol.at[d, c] > 0 else 0.0
            for c in lo:
                if c != "USD" and (not filt or mom.at[d, c] < 0):
                    w[c] = -0.02 / vol.at[d, c] if vol.at[d, c] > 0 else 0.0
            w = w.fillna(0.0)
        W.loc[d] = w.values
    sp = pd.Series({c: (pairs.get(c + "USD") or pairs.get("USD" + c)).sp for c in cur})
    Wp = W.shift(1).fillna(0.0)
    ret = (Wp * R).sum(axis=1) - (W - Wp).abs().mul(sp, axis=1).sum(axis=1) - Wp.abs().sum(axis=1) * 0.01 / 252
    return ret, int(((W - Wp).abs() > 1e-9).sum().sum())


# Famille 5 : paires (écart entre deux marchés liés)
STOCK_PAIRS = [("KO", "PEP"), ("XOM", "CVX"), ("V", "MA"), ("HD", "LOW"), ("JPM", "BAC"), ("GS", "MS"), ("UPS", "FDX"),
               ("PG", "CL"), ("MRK", "PFE"), ("VZ", "T"), ("LMT", "GD"), ("WFC", "USB"), ("DUK", "SO"), ("COP", "XOM"), ("MCD", "SBUX")]
OTHER_PAIRS = [("^GDAXI", "^FCHI"), ("^AEX", "^FCHI"), ("DIA", "SPY"), ("GLD", "SLV"), ("AUDUSD", "NZDUSD"), ("XLU", "XLP")]


def pair_trade(ma, mb, W, E, T):
    idx = ma.idx.intersection(mb.idx)
    a = pd.Series(ma.c, index=ma.idx).reindex(idx)
    b = pd.Series(mb.c, index=mb.idx).reindex(idx)
    la, lb = np.log(a), np.log(b)
    cov = la.rolling(252).cov(lb)
    beta = (cov / lb.rolling(252).var()).shift(1).clip(0.2, 5)
    spread = la - beta * lb
    z = ((spread - spread.rolling(W).mean()) / spread.rolling(W).std()).to_numpy()
    bt = beta.to_numpy()
    pos = np.zeros(len(idx)); held = np.zeros(len(idx)); bet = np.zeros(len(idx))
    cur, age, cb = 0, 0, 1.0
    for i in range(len(idx)):
        if np.isnan(z[i]) or np.isnan(bt[i]):
            cur = 0
        elif cur == 0:
            if abs(z[i]) > E:
                cur, age, cb = -int(np.sign(z[i])), 0, bt[i]
        else:
            age += 1
            if abs(z[i]) < 0.5 or age >= T or abs(z[i]) > 4:
                cur = 0
        pos[i] = cur; bet[i] = cb
    gross = 1 + bet
    Wt = pd.DataFrame({ma.t: pos / gross, mb.t: -pos * bet / gross}, index=idx)
    return port_returns([ma, mb], Wt)


def pairs_family(U, kind, W, E, T):
    allm = {m.t: m for cls in ("stocks", "indices", "commos", "fx", "sectors") for m in U[cls]}
    lst = STOCK_PAIRS if kind == "actions" else OTHER_PAIRS
    rets, n = [], 0
    for a, b in lst:
        if a in allm and b in allm:
            r, k = pair_trade(allm[a], allm[b], W, E, T)
            rets.append(r); n += k
    return pd.concat(rets, axis=1).fillna(0.0).sum(axis=1), n


# Famille 7 : VIX extrême (achat des indices US quand la peur est forte)
def vix_trade(m, cond, exit_mode):
    v = raw("^VIX")["close"].reindex(m.idx).ffill()
    if cond[0] == "ma":
        s = (v > v.rolling(10).mean() * cond[1])
    elif cond[0] == "pct":
        s = v.rolling(252).rank(pct=True) > cond[1]
    elif cond[0] == "lvl":
        s = v > cond[1]
    else:
        v3 = raw("^VIX3M")["close"].reindex(m.idx).ffill()
        s = (v / v3) > 1
    sig = s.fillna(False).to_numpy().astype(int)
    c = m.c
    if exit_mode == "5j":
        return run_trades(m, sig, never(len(c)), never(len(c)), 3, 5)
    return run_trades(m, sig, c > sma(c, 5), never(len(c)), 3, 10)


def grid_vix():
    conds = [("ma", 1.1), ("ma", 1.2), ("ma", 1.3), ("pct", 0.9), ("pct", 0.95), ("lvl", 25), ("lvl", 30), ("lvl", 35), ("ts", 1)]
    for cnd, ex in itertools.product(conds, ("5j", "mm5")):
        yield "VIX extrême", f"{cnd[0]}{cnd[1]} sortie {ex}", lambda m, a=(cnd, ex): vix_trade(m, *a)


# Famille 8 : obligations
def bond_yield_mom(U, L, mode):
    ms = U["bonds"]
    C = panel(ms).ffill()
    y = raw("^TNX")["close"].reindex(C.index).ffill()
    s = np.where(y < y.rolling(L).mean(), 1.0, -1.0 if mode == "ls" else 0.0)
    s = pd.Series(s, index=C.index).where(y.rolling(L).mean().notna(), 0.0)
    T = (pd.DataFrame({c: s for c in C.columns}) * 0.02 / vol_ann(C)).clip(-4, 4).fillna(0.0)
    return port_returns(ms, buffered(T))


def bond_slope(U, L, mode):
    ms = U["bonds"]
    C = panel(ms).ffill()
    sl = (raw("^TNX")["close"] - raw("^IRX")["close"]).reindex(C.index).ffill()
    up = sl > sl.rolling(L).mean()
    s = (up if mode == "pentification" else ~up).astype(float).where(sl.rolling(L).mean().notna(), 0.0)
    T = (pd.DataFrame({c: s for c in C.columns}) * 0.02 / vol_ann(C)).clip(-4, 4).fillna(0.0)
    return port_returns(ms, buffered(T))


def rotation_spy_tlt(U, L):
    ms = [m for m in U["us_idx"] if m.t == "SPY"] + [m for m in U["bonds"] if m.t == "TLT"]
    C = panel(ms).ffill()
    mom = C / C.shift(L) - 1
    pick = (mom["SPY"] > mom["TLT"]).astype(float)
    T = pd.DataFrame({"SPY": pick, "TLT": 1 - pick}).where(mom.notna().all(axis=1), 0.0)
    T = T * (0.10 / vol_ann(C)).clip(upper=3)
    return port_returns(ms, hold_monthly(T.fillna(0.0)))


# Famille 9 : actions
def stock_mom(U, L, N, hedge):
    ms = U["stocks"]
    C = panel(ms).ffill()
    score = C.shift(21) / C.shift(L) - 1
    rk = score.rank(axis=1, ascending=False)
    T = (rk <= N).astype(float) / N
    T = T.where(score.notna(), 0.0)
    if hedge:
        spy = [m for m in U["us_idx"] if m.t == "SPY"][0]
        T["SPY"] = -T.sum(axis=1)
        ms = ms + [spy]
    return port_returns(ms, hold_monthly(T))


def stock_lowvol(U, N):
    ms = U["stocks"]
    C = panel(ms).ffill()
    v = C.pct_change().rolling(252).std()
    rk = v.rank(axis=1)
    T = ((rk <= N) & v.notna()).astype(float) / N
    return port_returns(ms, hold_monthly(T))


def sector_rot(U, K, L, filt):
    ms = U["sectors"]
    C = panel(ms).ffill()
    score = C / C.shift(L) - 1
    rk = score.rank(axis=1, ascending=False)
    T = ((rk <= K) & score.notna()).astype(float) / K
    if filt:
        sm = [m for m in U["us_idx"] if m.t == "SPY"][0]
        spy = pd.Series(sm.c, index=sm.idx).reindex(C.index).ffill()
        T = T.mul((spy > spy.rolling(200).mean()).astype(float), axis=0)
    return port_returns(ms, hold_monthly(T))


def stock_reversal(U, N):
    ms = U["stocks"]
    C = panel(ms).ffill()
    r5 = C / C.shift(5) - 1
    rk = r5.rank(axis=1)
    T = ((rk <= N) & r5.notna()).astype(float) / N
    keep = np.arange(len(T)) % 5 == 0
    T = T.where(pd.Series(keep, index=T.index), np.nan).ffill().fillna(0.0)
    return port_returns(ms, T)


# ─── Exécution de toutes les variantes ──────────────────────────────────────
def class_trades(ms, fn):
    """Applique une règle à trades à chaque marché d'une classe ; somme des R par jour (1 R par trade)."""
    series, trades = [], []
    for m in ms:
        tr, dr = fn(m)
        series.append(pd.Series(dr, index=m.idx))
        trades += [(m.idx[i], m.t, r) for i, _, _, r in tr]
    return pd.concat(series, axis=1).fillna(0.0).sum(axis=1), trades


def all_variants(U):
    """Génère (famille, règle, classe, réglage, type, fonction) — la liste complète, fixée avant les résultats."""
    V = []
    cls7 = ("fx", "indices", "bonds", "commos", "stocks", "sectors", "crypto")
    for cls in cls7:
        for fam, cfg, fn in grid_mr():
            V.append(("1 Retour à la moyenne", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    for cls in cls7:
        for look in (63, 126, 252, "blend"):
            V.append(("2 Tendance", "Tendance par marché", cls, f"{look}j", "port", lambda cls=cls, look=look: tsmom(U[cls], look)))
        for fam, cfg, fn in grid_donchian():
            V.append(("2 Tendance", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    for cls in ("fx", "indices", "commos", "bonds", "sectors", "toutes"):
        ms = U["fx"] + U["indices"] + U["commos"] + U["bonds"] if cls == "toutes" else U[cls]
        for look, mode in itertools.product((63, 126, 252), ("ls", "long")):
            V.append(("2 Tendance", "Momentum classement", cls, f"{look}j {mode}", "port", lambda ms=ms, look=look, mode=mode: xsmom(ms, look, mode)))
    for cls in ("indices", "bonds", "commos", "sectors", "stocks"):
        for fam, cfg, fn in grid_tom():
            V.append(("3 Saisonnalité", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    for cls in ("us_idx", "sectors", "stocks"):
        for fam, cfg, fn in grid_prehol():
            V.append(("3 Saisonnalité", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    for cls in ("us_idx", "indices", "bonds", "commos"):
        for fam, cfg, fn in grid_fomc():
            V.append(("3 Saisonnalité", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    for cls in ("us_idx", "stocks"):
        for skip in (False, True):
            def on(cls=cls, skip=skip):
                rs, n = [], 0
                for m in U[cls]:
                    k, r = overnight(m, skip)
                    rs.append(pd.Series(r, index=m.idx)); n += k
                return pd.concat(rs, axis=1).fillna(0.0).sum(axis=1), n
            V.append(("3 Saisonnalité", "Effet de nuit", cls, "sauf vendredi" if skip else "tous les jours", "port", on))
    for n, filt in itertools.product((1, 2, 3), (False, True)):
        V.append(("4 Portage forex", "Portage", "fx", f"{n} devises {'+ filtre tendance' if filt else 'pur'}", "port", lambda n=n, filt=filt: carry(U, n, filt)))
    for kind in ("actions", "autres"):
        for W, E, T in itertools.product((20, 60), (2.0, 2.5), (10, 20)):
            V.append(("5 Paires", "Paires", kind, f"z{W} entrée{E} max{T}j", "port", lambda kind=kind, W=W, E=E, T=T: pairs_family(U, kind, W, E, T)))
    for cls in cls7:
        for fam, cfg, fn in grid_breakout():
            V.append(("6 Cassures", fam, cls, cfg, "trades", lambda fn=fn, cls=cls: class_trades(U[cls], fn)))
    vixm = [m for m in U["indices"] if m.t in ("SPY", "QQQ")]
    for fam, cfg, fn in grid_vix():
        V.append(("7 VIX extrême", fam, "SPY+QQQ", cfg, "trades", lambda fn=fn: class_trades(vixm, fn)))
    for L, mode in itertools.product((63, 126, 252), ("ls", "long")):
        V.append(("8 Obligations", "Taux en baisse -> achat", "bonds", f"MM{L} {mode}", "port", lambda L=L, mode=mode: bond_yield_mom(U, L, mode)))
    for L, mode in itertools.product((126, 252), ("pentification", "aplatissement")):
        V.append(("8 Obligations", "Pente des taux", "bonds", f"MM{L} {mode}", "port", lambda L=L, mode=mode: bond_slope(U, L, mode)))
    for L in (63, 126):
        V.append(("8 Obligations", "Rotation actions/obligations", "SPY/TLT", f"{L}j", "port", lambda L=L: rotation_spy_tlt(U, L)))
    for L, N, hedge in itertools.product((126, 252), (10, 20), (False, True)):
        V.append(("9 Actions", "Momentum actions", "stocks", f"{L}j top{N} {'couvert' if hedge else 'achat seul'}", "port", lambda L=L, N=N, hedge=hedge: stock_mom(U, L, N, hedge)))
    for N in (10, 20, 30):
        V.append(("9 Actions", "Faible volatilité", "stocks", f"top{N}", "port", lambda N=N: stock_lowvol(U, N)))
    for K, L, filt in itertools.product((2, 3), (126, 252), (False, True)):
        V.append(("9 Actions", "Rotation sectorielle", "sectors", f"top{K} {L}j {'filtre MM200' if filt else 'libre'}", "port", lambda K=K, L=L, filt=filt: sector_rot(U, K, L, filt)))
    for N in (10, 20):
        V.append(("9 Actions", "Retournement 1 semaine", "stocks", f"{N} pires", "port", lambda N=N: stock_reversal(U, N)))
    return V


# ─── Statistiques ──────────────────────────────────────────────────────────
def sr_daily(x):
    x = x.dropna()
    return x.mean() / x.std() if len(x) > 20 and x.std() > 0 else np.nan


def active_span(x):
    nz = x[x != 0]
    if len(nz) == 0:
        return None
    return nz.index[0], nz.index[-1]


def deflated_sr(x, n_trials, var_sr):
    """Probabilité que le vrai Sharpe dépasse le meilleur Sharpe attendu par hasard parmi n_trials essais."""
    x = x.dropna()
    sr = x.mean() / x.std()
    g = 0.5772156649
    sr0 = np.sqrt(var_sr) * ((1 - g) * norm.ppf(1 - 1 / n_trials) + g * norm.ppf(1 - 1 / (n_trials * np.e)))
    sk, ku = x.skew(), x.kurt() + 3
    den = np.sqrt(max(1e-12, 1 - sk * sr + (ku - 1) / 4 * sr ** 2))
    return float(norm.cdf((sr - sr0) * np.sqrt(len(x) - 1) / den)), float(sr0 * np.sqrt(252))


# ─── Robot de 35 règles recalculé sur HistData 2000-2026 (même code et mêmes frais que v5/v6/v9/v10) ─
def robot_hd():
    import re as _re
    import research_v10 as v10
    from research_v5 import strat_rsi2, strat_ibs, strat_tom, strat_trend
    from research_v6 import strat_double7, strat_3down, strat_cumrsi, strat_tuesday
    from research_v9 import strat_nr7
    markets = v10.market_list()
    dec = {}
    for v in ("v5", "v6", "v8", "v9"):
        for k, x in json.load(open(f"results/{v}/decision.json")).items():
            if x["ok"]:
                dec[k] = x["config"]
    series, trs = {}, []
    for key, cfg in dec.items():
        sym, concept = key.split("|")
        D = hd_daily(sym).copy()
        D.index = D.index.tz_localize("UTC")
        sp, fin = markets[sym]
        f = lambda pat: _re.search(pat, cfg)
        c = concept[0]
        if c == "A": tr, dr = strat_rsi2(D, sp, fin, int(f(r"rsi<(\d+)").group(1)), f(r"(long|both)").group(1), float(f(r"stop([\d.]+)").group(1)))
        elif c == "B": tr, dr = strat_ibs(D, sp, fin, float(f(r"ibs<([\d.]+)").group(1)), "sma200" in cfg, float(f(r"stop([\d.]+)").group(1)))
        elif c == "C": mm = f(r"J-(\d+) -> J\+(\d+) stop([\d.]+)"); tr, dr = strat_tom(D, sp, fin, int(mm.group(1)) - 1, int(mm.group(2)), float(mm.group(3)))
        elif c == "E": mm = f(r"N(\d+) k([\d.]+)"); tr, dr = strat_trend(D, sp, fin, int(mm.group(1)), float(mm.group(2)))
        elif c == "F": mm = f(r"plus bas (\d+)j stop([\d.]+)"); tr, dr = strat_double7(D, sp, fin, int(mm.group(1)), float(mm.group(2)))
        elif c == "G": mm = f(r"(\d+) baisses stop([\d.]+)"); tr, dr = strat_3down(D, sp, fin, int(mm.group(1)), float(mm.group(2)))
        elif c == "H": mm = f(r"cum<(\d+) stop([\d.]+)"); tr, dr = strat_cumrsi(D, sp, fin, int(mm.group(1)), float(mm.group(2)))
        elif c == "I": tr, dr = strat_tuesday(D, sp, fin, float(f(r"stop([\d.]+)").group(1)))
        elif c == "K": mm = f(r"stop([\d.]+)ATR obj([\d.]+)R"); tr, dr = strat_nr7(D, sp, fin, float(mm.group(1)), float(mm.group(2)), "mm200" in cfg)
        dr.index = dr.index.tz_convert(None)
        series[key] = dr
        tr = tr.copy()
        tr["key"] = key
        trs.append(tr)
    R = pd.DataFrame(series).fillna(0.0)
    T = pd.concat(trs)
    T["entry_time"] = pd.to_datetime(T["entry_time"]).dt.tz_convert(None)
    return R.sum(axis=1), T, R


def monthly_metrics(x):
    """x : R par jour. Renvoie R/mois, pire baisse (R), part de mois négatifs."""
    m = x.groupby(x.index.to_period("M")).sum()
    eq = x.cumsum()
    return dict(r_mois=float(m.mean()), pire_baisse=float((eq.cummax() - eq).max()), mois_neg=float((m < 0).mean()),
                sharpe=float(x.mean() / x.std() * np.sqrt(252)) if x.std() > 0 else np.nan)


# ─── Étape 1 : conception et sélection sur l'IS seulement ──────────────────
def stage_is():
    OUT.mkdir(parents=True, exist_ok=True)
    U = universe()
    print({k: len(v) for k, v in U.items()}, flush=True)
    V = all_variants(U)
    print("variantes :", len(V), flush=True)
    full, rows, trade_log = {}, [], {}
    for vid, (fam, rule, cls, cfg, typ, fn) in enumerate(V):
        name = f"{rule} | {cls} | {cfg}"
        try:
            out = fn()
        except Exception as e:
            print("ERREUR", name, e, flush=True)
            continue
        if typ == "trades":
            s, trades = out
            T = pd.DataFrame(trades, columns=["date", "marche", "r"])
            trade_log[name] = T
        else:
            s, n = out
            T = None
        s = s.sort_index()
        full[name] = s
        x = s[s.index <= IS_END]
        span = active_span(x)
        years = (span[1] - span[0]).days / 365.25 if span else 0.0
        if span:
            x = x[x.index >= span[0]]
        h1, h2 = x[x.index <= H1_END], x[x.index > H1_END]
        row = dict(id=vid, famille=fam, regle=rule, classe=cls, reglage=cfg, type=typ, nom=name, annees_is=round(years, 1),
                   sharpe_is=sr_daily(x) * np.sqrt(252) if len(x) else np.nan,
                   sharpe_h1=sr_daily(h1) * np.sqrt(252) if len(h1) > 250 else np.nan,
                   sharpe_h2=sr_daily(h2) * np.sqrt(252) if len(h2) > 250 else np.nan)
        if typ == "trades":
            Ti = T[T["date"] <= IS_END]
            row.update(trades_is=len(Ti), r_trade_is=Ti["r"].mean() if len(Ti) else np.nan)
        else:
            row.update(trades_is=np.nan, r_trade_is=np.nan)
        rows.append(row)
        if vid % 25 == 0:
            print(vid, name, f"sharpe IS {row['sharpe_is']:.2f}", flush=True)
    S = pd.DataFrame(rows)
    pd.DataFrame(full).to_parquet(OUT / "series_toutes_variantes.parquet")  # séries complètes (OOS non regardé ici)
    pd.concat({k: v for k, v in trade_log.items()}, names=["variante"]).reset_index(level=0).to_parquet(OUT / "trades_toutes_variantes.parquet")

    # sélection
    valid = S[S["annees_is"] >= 5].copy()
    n_trials = len(S)
    var_sr = (valid["sharpe_is"] / np.sqrt(252)).var()
    S["testable"] = S["annees_is"] >= 5
    S["ok_variante"] = S["testable"] & (S["sharpe_h1"] > 0) & (S["sharpe_h2"] > 0) & (S["sharpe_is"] > 0) & \
        ((S["type"] == "port") | (S["trades_is"] >= 100))
    cands = []
    for (rule, cls), g in S[S["testable"]].groupby(["regle", "classe"], sort=False):
        share = (g["sharpe_is"] > 0).mean()
        med = g["sharpe_is"].median()
        stable = share >= 0.5 and med > 0
        best = g[g["ok_variante"]].sort_values("sharpe_is", ascending=False).head(1)
        rec = dict(regle=rule, classe=cls, n_reglages=len(g), part_positifs=round(share, 2), mediane_sharpe=round(med, 2), stable=stable,
                   meilleur=None)
        if stable and len(best):
            b = best.iloc[0]
            x = full[b["nom"]]
            x = x[(x.index <= IS_END)]
            x = x[x.index >= active_span(x)[0]]
            dsr, sr0 = deflated_sr(x, n_trials, var_sr)
            rec.update(meilleur=b["nom"], famille=b["famille"], type=b["type"], sharpe_is=round(b["sharpe_is"], 2), sharpe_h1=round(b["sharpe_h1"], 2),
                       sharpe_h2=round(b["sharpe_h2"], 2), trades_is=b["trades_is"], r_trade_is=b["r_trade_is"], dsr=round(dsr, 3),
                       sharpe_seuil_hasard=round(sr0, 2), strict=bool(dsr >= 0.95))
        cands.append(rec)
    C = pd.DataFrame(cands)
    S.round(3).to_csv(OUT / "variantes_is.csv", index=False)
    C.to_csv(OUT / "groupes_is.csv", index=False)
    sel = C[C["meilleur"].notna()]
    json.dump(dict(n_variantes=n_trials, n_testables=int(S["testable"].sum()), var_sr_jour=var_sr,
                   candidats=sel.drop(columns=[c for c in sel.columns if c not in ("meilleur", "famille", "regle", "classe", "type", "dsr", "strict", "sharpe_is")]).to_dict("records")),
              open(OUT / "candidats.json", "w"), ensure_ascii=False, indent=1, default=float)
    pd.set_option("display.width", 250); pd.set_option("display.max_rows", 500); pd.set_option("display.max_colwidth", 70)
    print(f"\nvariantes : {n_trials}, testables : {int(S['testable'].sum())}, seuil de hasard (Sharpe annualisé) ≈ {sel['sharpe_seuil_hasard'].max() if len(sel) else float('nan')}")
    print("\nGroupes (IS) :")
    print(C[["regle", "classe", "n_reglages", "part_positifs", "mediane_sharpe", "stable"]].to_string())
    print("\nCandidats (IS) :")
    print(sel[["meilleur", "sharpe_is", "sharpe_h1", "sharpe_h2", "trades_is", "r_trade_is", "dsr", "strict"]].to_string())

    # robot recalculé sur HistData : période jamais vue par le robot (ses règles ont été choisies sur 2023-24)
    rob, rt, RR = robot_hd()
    rob.to_frame("r").to_parquet(OUT / "robot_hd.parquet")
    rt.to_parquet(OUT / "robot_hd_trades.parquet")
    ri = rob[rob.index <= IS_END]
    ri = ri[ri.index >= active_span(ri)[0]]
    ti = rt[rt["entry_time"] <= IS_END]
    print("\nRobot (HistData) jusqu'à 2017 — période jamais vue par ses règles :", monthly_metrics(ri), "trades", len(ti), "R/trade", round(ti["r"].mean(), 3))
    print("début des données par règle :", {k: str(v[v != 0].index[0].date()) for k, v in RR.items() if (v != 0).any()})


# ─── Étape 2 : ouverture unique de 2018-2026 ────────────────────────────────
def stage_final():
    full = pd.read_parquet(OUT / "series_toutes_variantes.parquet")
    TR = pd.read_parquet(OUT / "trades_toutes_variantes.parquet")
    meta = json.load(open(OUT / "candidats.json"))
    cands = meta["candidats"]
    S = pd.read_csv(OUT / "variantes_is.csv")

    # Référence corrigée : données HistData en heure locale New York, journée coupée à 17 h comme le robot en direct.
    ry = pd.read_parquet("results/v12/robot_hd_17h_corrige.parquet")["r"]
    ryt = pd.read_parquet("results/v12/robot_hd_trades_17h_corrige.parquet")
    ry.index = pd.DatetimeIndex(ry.index).tz_localize(None) if getattr(ry.index, "tz", None) else ry.index
    W0, W1 = pd.Timestamp("2019-02-01"), pd.Timestamp("2026-11-30")
    rob = ry[(ry.index >= W0) & (ry.index <= W1)]
    ry_is = ry[ry.index <= IS_END]
    ry_is = ry_is[ry_is.index >= active_span(ry_is)[0]]
    rob_std = ry_is.std()
    ref = monthly_metrics(rob)
    print("Robot officiel 2019-02 -> 2026-11 :", ref, flush=True)

    def win(x, a, b):
        return x[(x.index >= a) & (x.index <= b)]

    rows, scaled_oos, scaled_is = [], {}, {}
    for c in cands:
        name = c["meilleur"]
        s = full[name].dropna()
        x_is = s[s.index <= IS_END]
        x_is = x_is[x_is.index >= active_span(x_is)[0]]
        k = rob_std / x_is.std()   # même risque que le robot, facteur figé sur l'IS
        oos = s[s.index >= OOS_START]
        row = dict(candidat=name, famille=c["famille"], strict=c["strict"], dsr=c["dsr"], sharpe_is=c["sharpe_is"],
                   sharpe_oos=float(oos.mean() / oos.std() * np.sqrt(252)) if oos.std() > 0 else np.nan)
        if c["type"] == "trades":
            t = TR[TR["variante"] == name]
            to = t[t["date"] >= OOS_START]
            row.update(trades_oos=len(to), r_trade_oos=float(to["r"].mean()) if len(to) else np.nan, r_trade_is=float(t[t["date"] <= IS_END]["r"].mean()))
        else:
            row.update(trades_oos=np.nan, r_trade_oos=np.nan, r_trade_is=np.nan)
        ok_oos = row["sharpe_oos"] > 0 and (c["type"] == "port" or (row["trades_oos"] >= 30 and row["r_trade_oos"] > 0))
        row["positif_oos"] = bool(ok_oos)
        row["retenu"] = bool(ok_oos and c["strict"])
        cw = win(oos * k, W0, W1)
        mm = monthly_metrics(cw)
        al = pd.concat([rob, cw], axis=1).fillna(0.0)
        mo = al.groupby(al.index.to_period("M")).sum()
        row.update(r_mois_risque_egal=mm["r_mois"], pire_baisse_R=mm["pire_baisse"], mois_negatifs=mm["mois_neg"],
                   corr_robot_jour=float(al.iloc[:, 0].corr(al.iloc[:, 1])), corr_robot_mois=float(mo.iloc[:, 0].corr(mo.iloc[:, 1])))
        rows.append(row)
        scaled_oos[name] = oos * k
        scaled_is[name] = x_is * k
    R = pd.DataFrame(rows)

    # ensembles (règle fixée d'avance : parts de risque égales, remis au risque du robot avec les corrélations de l'IS)
    ry_is = ry_is * (rob_std / ry_is.std())

    def ensemble(names, label):
        if not names:
            return None
        A = pd.concat([ry_is] + [scaled_is[n] for n in names], axis=1).fillna(0.0)
        A = A[A.index >= ry_is.index[0]]
        kk = rob_std / A.sum(axis=1).std()
        E = pd.concat([rob] + [win(scaled_oos[n], W0, W1) for n in names], axis=1).fillna(0.0).sum(axis=1) * kk
        E = win(E, W0, W1)
        m = monthly_metrics(E)
        al = pd.concat([rob, E], axis=1).fillna(0.0)
        mo = al.groupby(al.index.to_period("M")).sum()
        return dict(ensemble=label, n_ajouts=len(names), facteur=round(kk, 3), **m, corr_robot_mois=float(mo.iloc[:, 0].corr(mo.iloc[:, 1])))

    ens = [dict(ensemble="robot seul", n_ajouts=0, facteur=1.0, **ref, corr_robot_mois=1.0)]
    strict_names = list(R.loc[R["retenu"], "candidat"])
    # ajouté le 13/12/2026 APRÈS l'étape IS (aucun candidat strict) mais AVANT l'ouverture de 2018-26 : le meilleur candidat
    # IS de chaque famille, quel que soit son résultat 2018-26 (choix fait sur l'IS seulement)
    Cd = pd.DataFrame(cands)
    per_fam = list(Cd.sort_values("sharpe_is", ascending=False).groupby("famille").head(1)["meilleur"])
    print("ensemble B (meilleur IS par famille) :", per_fam, flush=True)
    info_names = list(R.loc[R["positif_oos"], "candidat"])
    for e in (ensemble(strict_names, "robot + retenus stricts"),
              ensemble(per_fam, "robot + meilleur candidat de chaque famille (choisi sur 2000-17, non strict)"),
              ensemble(info_names, "robot + tous les candidats positifs en 2018-26 (choisi APRÈS coup : trop flatteur)")):
        if e:
            ens.append(e)
    E = pd.DataFrame(ens)

    # contrôle : robot recalculé, 2000-2017 (jamais vu par ses règles) et 2019-2026 (doit retrouver la référence)
    ctrl = []
    for a, b, lab in (("2000-01-01", "2008-12-31", "2000-2008"), ("2009-01-01", "2017-12-31", "2009-2017"), ("2018-01-01", "2018-12-31", "2018"), ("2019-02-01", "2026-11-30", "2019-02 -> 2026-11")):
        x = win(ry, pd.Timestamp(a), pd.Timestamp(b))
        t = ryt[(ryt["entry_time"] >= a) & (ryt["entry_time"] <= b)]
        ctrl.append(dict(periode=lab, trades=len(t), r_trade=float(t["r"].mean()), **monthly_metrics(x)))
    Ctl = pd.DataFrame(ctrl)

    R.to_csv(OUT / "candidats_oos_corrige.csv", index=False)
    E.to_csv(OUT / "ensembles_corrige.csv", index=False)
    Ctl.to_csv(OUT / "robot_hd_controle_corrige.csv", index=False)
    pd.set_option("display.width", 250); pd.set_option("display.max_colwidth", 70)
    print(R.round(3).to_string())
    print(E.round(3).to_string())
    print(Ctl.round(3).to_string())


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "final":
        stage_final()
    else:
        stage_is()
