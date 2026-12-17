"""Recherche v16 : moteur intraday (bougies de 5 min, heure de New York) pour les concepts ICT/SMC pré-enregistrés.
Voir PREENREGISTREMENT.md. Calcul de la période de conception par défaut ; 2018-2026 seulement avec --oos.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import norm

import os
SRC = Path(os.environ.get("V16_DATA", "data/v13"))          # minutes HistData corrigées (backtest-smc/data/v13)
CACHE = Path(os.environ.get("V16_CACHE", "cache_v16")); CACHE.mkdir(parents=True, exist_ok=True)
SPREAD = {"NSXUSD": 1.5, "SPXUSD": 0.5, "UKXGBP": 1.0, "XAUUSD": 0.30, "EURUSD": 0.0001, "GBPUSD": 0.00015, "USDJPY": 0.012}
MARKETS = list(SPREAD)
START = pd.Timestamp("2010-01-01")
IS_END, H1_END, OOS_START = pd.Timestamp("2017-12-31"), pd.Timestamp("2013-12-31"), pd.Timestamp("2018-01-01")
N_TRIALS, VAR_SR = 679 + 12, 0.0033654290745113564
EXIT_TOD = 16 * 60          # fermeture forcée à 16 h (New York)
MIN_RISK_SPREADS = 5


def bars5(sym: str) -> pd.DataFrame:
    p = CACHE / f"B5_{sym}.parquet"
    if p.exists():
        return pd.read_parquet(p)
    m = pd.read_parquet(SRC / f"M1_{sym}.parquet")
    b = m.resample("5min", label="left", closed="left").agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()
    b["sday"] = (b.index + pd.Timedelta(hours=7)).normalize()      # séance de 17 h à 17 h, datée par son jour de fin
    b["tod"] = b.index.hour * 60 + b.index.minute
    b.to_parquet(p)
    return b


def sessions(sym: str):
    """Liste de séances : (date, tableaux o h l c tod) + PDH/PDL de la séance précédente."""
    b = bars5(sym)
    out = []
    prev = None
    for d, g in b.groupby("sday", sort=True):
        if d < START:
            continue
        arr = (g["open"].to_numpy(), g["high"].to_numpy(), g["low"].to_numpy(), g["close"].to_numpy(), g["tod"].to_numpy())
        if prev is not None and len(g) > 100:      # séance complète (> 8 h de données)
            out.append((d, arr, prev))
        if len(g) > 100:
            prev = (float(g["high"].max()), float(g["low"].min()))
    return out


def walk(h, l, c, tod, j0, d, entry, stop, target):
    """Suit le trade de la bougie j0 (incluse) jusqu'à 16 h. Le stop prime si stop et objectif dans la même bougie."""
    n = len(c)
    for j in range(j0, n):
        if tod[j] >= EXIT_TOD:
            return c[j - 1] if j > j0 else entry, "heure"
        if d == 1:
            if l[j] <= stop:
                return min(stop, h[j] if h[j] < stop else stop), "stop"
            if target is not None and h[j] >= target:
                return target, "objectif"
        else:
            if h[j] >= stop:
                return max(stop, l[j] if l[j] > stop else stop), "stop"
            if target is not None and l[j] <= target:
                return target, "objectif"
    return c[-1], "fin"


def gap_open_stop(o, j, d, stop):
    """Ouverture au-delà du stop : sortie à l'ouverture (pire que le stop)."""
    return o[j] if (d == 1 and o[j] < stop) or (d == -1 and o[j] > stop) else stop


def trade_R(d, entry, exitp, risk, sp):
    return d * (exitp - entry) / risk - sp / risk


# ─── Familles ─────────────────────────────────────────────────────────────
def fam_A(arr, prev, sp, win, k):
    """Balayage du PDH/PDL puis clôture 5 min revenue de l'autre côté."""
    o, h, l, c, tod = arr
    pdh, pdl = prev
    a, z = win
    idx = np.flatnonzero((tod >= a) & (tod < z))
    if not len(idx):
        return None
    hi_run = lo_run = None
    for i in idx:
        hi_run = h[i] if hi_run is None else max(hi_run, h[i])
        lo_run = l[i] if lo_run is None else min(lo_run, l[i])
        if hi_run > pdh and c[i] < pdh:
            d, entry, stop = -1, c[i], hi_run + sp
        elif lo_run < pdl and c[i] > pdl:
            d, entry, stop = 1, c[i], lo_run - sp
        else:
            continue
        risk = abs(entry - stop)
        if risk < MIN_RISK_SPREADS * sp:
            return None
        return simulate(arr, i + 1, d, entry, stop, entry + d * k * risk, risk, sp)
    return None


def fam_B(arr, prev, sp, win, target):
    """Balayage du range asiatique (20 h-minuit) puis clôture revenue dans le range."""
    o, h, l, c, tod = arr
    # les bougies de 20 h à minuit sont au début de la séance (avant minuit)
    first_mid = np.flatnonzero(tod < 17 * 60)
    if not len(first_mid):
        return None
    start_day = first_mid[0]
    asia = np.arange(0, start_day)[tod[:start_day] >= 20 * 60]
    if len(asia) < 24:      # au moins 2 h de range asiatique
        return None
    ahi, alo = h[asia].max(), l[asia].min()
    a, z = win
    idx = np.flatnonzero((tod >= a) & (tod < z) & (np.arange(len(tod)) >= start_day))
    hi_run = lo_run = None
    for i in idx:
        hi_run = h[i] if hi_run is None else max(hi_run, h[i])
        lo_run = l[i] if lo_run is None else min(lo_run, l[i])
        inside = alo < c[i] < ahi
        if hi_run > ahi and inside:
            d, entry, stop = -1, c[i], hi_run + sp
            tgt_opp = alo
        elif lo_run < alo and inside:
            d, entry, stop = 1, c[i], lo_run - sp
            tgt_opp = ahi
        else:
            continue
        risk = abs(entry - stop)
        if risk < MIN_RISK_SPREADS * sp:
            return None
        tgt = tgt_opp if target == "opp" else entry + d * 2 * risk
        return simulate(arr, i + 1, d, entry, stop, tgt, risk, sp)
    return None


def fam_C(arr, prev, sp, k, bias_filter):
    """Premier FVG (3 bougies de 5 min) formé entre 10 h et 11 h, entrée au retour dans l'écart jusqu'à 11 h."""
    o, h, l, c, tod = arr
    n = len(c)
    start_day = np.flatnonzero(tod < 17 * 60)
    if not len(start_day):
        return None
    sd = start_day[0]
    w = [i for i in range(sd + 2, n) if 600 <= tod[i - 2] and tod[i] <= 655]
    mid = np.flatnonzero((tod == 0) & (np.arange(n) >= sd))
    ten = np.flatnonzero((tod == 600) & (np.arange(n) >= sd))
    bias = 0
    if len(mid) and len(ten):
        bias = np.sign(o[ten[0]] - o[mid[0]])
    for i in w:
        if l[i] > h[i - 2]:
            d, edge, stop = 1, l[i], l[i - 2] - sp
        elif h[i] < l[i - 2]:
            d, edge, stop = -1, h[i], h[i - 2] + sp
        else:
            continue
        if bias_filter and d != bias:
            return None          # premier FVG seulement : s'il va contre le sens, pas de trade ce jour
        risk = abs(edge - stop)
        if risk < MIN_RISK_SPREADS * sp:
            return None
        for j in range(i + 1, n):
            if tod[j] >= 660 or tod[j] >= EXIT_TOD:
                return None      # pas de retour dans l'écart avant 11 h
            if (d == 1 and l[j] <= edge) or (d == -1 and h[j] >= edge):
                entry = edge
                # stop dans la bougie d'entrée : prudent
                if (d == 1 and l[j] <= stop) or (d == -1 and h[j] >= stop):
                    return trade_R(d, entry, stop, risk, sp), "stop"
                return simulate(arr, j + 1, d, entry, stop, entry + d * k * risk, risk, sp)
        return None
    return None


def simulate(arr, j0, d, entry, stop, target, risk, sp):
    o, h, l, c, tod = arr
    exitp, why = walk(h, l, c, tod, j0, d, entry, stop, target)
    if why == "stop":
        jj = next((j for j in range(j0, len(c)) if (d == 1 and l[j] <= stop) or (d == -1 and h[j] >= stop)), None)
        if jj is not None:
            exitp = gap_open_stop(o, jj, d, stop)
    return trade_R(d, entry, exitp, risk, sp), why


VARIANTS = []
for win_name, win in (("Londres 2h-5h", (120, 300)), ("New York 8h30-11h", (510, 660))):
    for k in (1.5, 3.0):
        VARIANTS.append(("A balayage PDH/PDL", f"{win_name} obj {k}R", lambda arr, prev, sp, win=win, k=k: fam_A(arr, prev, sp, win, k)))
for win_name, win in (("Londres 2h-5h", (120, 300)), ("2h-11h", (120, 660))):
    for tg in ("opp", "2R"):
        VARIANTS.append(("B balayage du range asiatique", f"{win_name} obj {'côté opposé' if tg == 'opp' else '2R'}", lambda arr, prev, sp, win=win, tg=tg: fam_B(arr, prev, sp, win, tg)))
for k in (2.0, 3.0):
    for bf in (False, True):
        VARIANTS.append(("C FVG 10h-11h", f"obj {k}R {'filtre sens minuit' if bf else 'sans filtre'}", lambda arr, prev, sp, k=k, bf=bf: fam_C(arr, prev, sp, k, bf)))


# ─── Statistiques ─────────────────────────────────────────────────────────
def sr_ann(x):
    x = x.dropna()
    return float(x.mean() / x.std() * np.sqrt(252)) if len(x) > 250 and x.std() > 0 else np.nan


def deflated(x, n_trials=N_TRIALS, var_sr=VAR_SR):
    x = x.dropna()
    sr = x.mean() / x.std()
    g = 0.5772156649
    sr0 = np.sqrt(var_sr) * ((1 - g) * norm.ppf(1 - 1 / n_trials) + g * norm.ppf(1 - 1 / (n_trials * np.e)))
    sk, ku = x.skew(), x.kurt() + 3
    den = np.sqrt(max(1e-12, 1 - sk * sr + (ku - 1) / 4 * sr ** 2))
    return float(norm.cdf((sr - sr0) * np.sqrt(len(x) - 1) / den)), float(sr0 * np.sqrt(252))


def monthly(x):
    m = x.groupby(x.index.to_period("M")).sum()
    eq = x.cumsum()
    return dict(r_mois=float(m.mean()), pire_baisse=float((eq.cummax() - eq).max()), mois_neg=float((m < 0).mean()))


def run(oos=False):
    data = {s: sessions(s) for s in MARKETS}
    rows, series, trades_all = [], {}, {}
    for vid, (fam, cfg, fn) in enumerate(VARIANTS):
        daily, trades = {}, []
        for s in MARKETS:
            sp = SPREAD[s]
            for d, arr, prev in data[s]:
                if not oos and d > IS_END:
                    break
                res = fn(arr, prev, sp)
                if res is None:
                    continue
                R, why = res
                daily[d] = daily.get(d, 0.0) + R
                trades.append((d, s, R, why))
        cal = sorted({d for s in MARKETS for d, _, _ in data[s] if oos or d <= IS_END})
        x = pd.Series(daily).reindex(cal).fillna(0.0)
        T = pd.DataFrame(trades, columns=["date", "marche", "r", "sortie"])
        series[f"{fam} | {cfg}"] = x
        trades_all[f"{fam} | {cfg}"] = T
        xi = x[x.index <= IS_END]
        Ti = T[T["date"] <= IS_END]
        h1, h2 = xi[xi.index <= H1_END], xi[xi.index > H1_END]
        dsr, sr0 = deflated(xi)
        row = dict(id=vid, famille=fam, reglage=cfg, sharpe_is=sr_ann(xi), sharpe_h1=sr_ann(h1), sharpe_h2=sr_ann(h2), trades_is=len(Ti),
                   r_trade_is=float(Ti["r"].mean()) if len(Ti) else np.nan, gagnants_is=float((Ti["r"] > 0).mean()) if len(Ti) else np.nan,
                   dsr=dsr, seuil_hasard=sr0, **{f"{k}_is": v for k, v in monthly(xi).items()},
                   par_marche={m: round(float(Ti[Ti.marche == m]["r"].mean()), 4) if (Ti.marche == m).any() else None for m in MARKETS})
        if oos:
            xo = x[x.index >= OOS_START]; To = T[T["date"] >= OOS_START]
            row.update(sharpe_oos=sr_ann(xo), trades_oos=len(To), r_trade_oos=float(To["r"].mean()) if len(To) else np.nan, **{f"{k}_oos": v for k, v in monthly(xo).items()})
        rows.append(row)
        print(f"{vid:2d} {fam} | {cfg}: Sharpe {row['sharpe_is']:.2f} ({row['sharpe_h1']:.2f} / {row['sharpe_h2']:.2f}) trades {row['trades_is']} R/trade {row['r_trade_is']:+.3f} R/mois {row['r_mois_is']:+.2f}", flush=True)
    return pd.DataFrame(rows), series, trades_all


if __name__ == "__main__":
    oos = "--oos" in sys.argv
    S, series, trades = run(oos)
    out = Path(os.environ.get("V16_OUT", "results_v16")); out.mkdir(exist_ok=True)
    S.to_csv(out / ("variantes_oos.csv" if oos else "variantes_is.csv"), index=False)
    pd.DataFrame(series).to_parquet(out / ("series_oos.parquet" if oos else "series_is.parquet"))
    pd.concat(trades, names=["variante"]).reset_index(level=0).to_parquet(out / ("trades_oos.parquet" if oos else "trades_is.parquet"))
