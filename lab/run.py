"""Labo de backtest du terminal : exécute un test demandé depuis l'écran LAB et renvoie ses résultats en JSON.

    python lab/run.py job.json result.json

Le moteur est celui de la recherche v12 (lab/engine/research_v12.py, copie inchangée de backtest-smc) : mêmes données
journalières, même moteur « trades » (entrée à la clôture, stop en ATR touché en séance, spread et financement de nuit),
mêmes statistiques (Sharpe sur la période de conception, sur ses deux moitiés, Sharpe « dégonflé » de Bailey et López de
Prado avec le nombre TOTAL d'essais). Rien ici ne passe d'ordre.

Périodes : conception jusqu'au 31/12/2017 (moitiés : avant et après 2008). La période 2018-2026 n'est calculée que si le
job le demande (`mode: "oos"`), une seule fois par configuration (verrou tenu par le terminal). Ces années ont déjà été
regardées par les recherches v12 à v15 : leur résultat est exploratoire, pas une validation indépendante.
"""
from __future__ import annotations

import json
import math
import os
import sys
import time
import traceback
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
CALLER_CWD = Path.cwd()             # les chemins passés en argument sont relatifs au dossier d'appel
os.chdir(HERE)                      # le moteur lit data/v12 en chemin relatif
sys.path.insert(0, str(HERE / "engine"))

import research_v12 as r  # noqa: E402

IS_END, H1_END, OOS_START = r.IS_END, r.H1_END, r.OOS_START


def _raw(t):
    """Lecture d'un fichier journalier, colonnes normalisées : certains fichiers ont été retéléchargés plus tard
    (XLE le 15/12/2026, ETF de la v13) avec les noms Yahoo (« Adj Close », « Close »…) au lieu de open/high/low/close/adj."""
    d = pd.read_parquet(r.dv.fname(t))
    if isinstance(d.columns, pd.MultiIndex):
        d.columns = d.columns.get_level_values(0)
    d = d.rename(columns=lambda c: {"adj close": "adj"}.get(str(c).lower(), str(c).lower()))
    d.index = pd.to_datetime(d.index).tz_localize(None).normalize()
    return d[~d.index.duplicated()].sort_index()


r.raw = _raw  # même lecture que la recherche, plus tolérante sur les noms de colonnes

# ─── Stratégies proposées (mêmes définitions que la recherche et que le robot) ────────────────────────────────
STRATEGIES = {
    "rsi2": ("Retour à la moyenne · RSI2", lambda m, p: r.mr_rsi2(m, int(p["th"]), p["sides"], float(p["k"]))),
    "ibs": ("Retour à la moyenne · IBS", lambda m, p: r.mr_ibs(m, float(p["th"]), bool(p["trend"]), float(p["k"]))),
    "double7": ("Retour à la moyenne · plus bas de N jours", lambda m, p: r.mr_double7(m, int(p["n"]), float(p["k"]))),
    "down": ("Retour à la moyenne · N baisses d'affilée", lambda m, p: r.mr_down(m, int(p["n"]), float(p["k"]))),
    "cumrsi": ("Retour à la moyenne · RSI2 cumulé", lambda m, p: r.mr_cumrsi(m, float(p["th"]), float(p["k"]))),
    "tuesday": ("Retour à la moyenne · mardi de rebond", lambda m, p: r.mr_tuesday(m, float(p["k"]))),
    "donchian": ("Tendance · cassure de Donchian, stop suiveur", lambda m, p: r.trend_donchian(m, int(p["N"]), float(p["k"]))),
    "nr7": ("Cassure · NR7", lambda m, p: r.brk_nr7(m, float(p["k"]), float(p["rr"]), bool(p["filt"]))),
    "squeeze": ("Cassure · après compression", lambda m, p: r.brk_squeeze(m, int(p["L"]), float(p["k"]))),
    "tom": ("Saisonnalité · fin de mois", lambda m, p: r.seas_tom(m, int(p["before"]), int(p["after"]))),
    "prehol": ("Saisonnalité · veille de férié", lambda m, p: r.seas_prehol(m, int(p["off"]), int(p["hold"]))),
    "fomc": ("Saisonnalité · FOMC", lambda m, p: r.seas_fomc(m, int(p["ent"]), int(p["hold"]))),
}

# ─── Marchés du robot : mêmes barres (HistData, jour de 17 h à 17 h New York), spreads et financement que le robot ─
ROBOT = {  # clé : (nom, spread en unités de prix, financement annuel compté sur 360 jours)
    "XAUUSD": ("Or", 0.30, 0.05), "NSXUSD": ("Nasdaq 100", 1.5, 0.05), "SPXUSD": ("S&P 500", 0.5, 0.05),
    "GBPUSD": ("GBPUSD", 0.00015, 0.02), "EURUSD": ("EURUSD", 0.0001, 0.02), "UKXGBP": ("FTSE 100", 1.0, 0.05),
    "JPXJPY": ("Nikkei 225", 8.0, 0.05), "XAGUSD": ("Argent", 0.025, 0.05), "BCOUSD": ("Brent", 0.03, 0.05),
    "USDJPY": ("USDJPY", 0.012, 0.02), "EURJPY": ("EURJPY", 0.018, 0.02), "GBPJPY": ("GBPJPY", 0.025, 0.02),
    "CHFJPY": ("CHFJPY", 0.025, 0.02), "EURGBP": ("EURGBP", 0.00012, 0.02),
}


def robot_market(t: str) -> r.Mkt:
    name, sp_abs, fin = ROBOT[t]
    d = r.hd_daily(t)
    d.index = pd.to_datetime(d.index).tz_localize(None) if getattr(d.index, "tz", None) else pd.to_datetime(d.index)
    o, h, l, c = (d[x].to_numpy(float) for x in ("open", "high", "low", "close"))
    pc = np.r_[c[0], c[:-1]]
    tr = pd.Series(np.maximum(h - l, np.maximum(abs(h - pc), abs(l - pc))))
    night = np.full(len(c), fin / 360)
    # spread en fraction du prix, jour par jour, pour que spread × prix = spread du robot en unités de prix
    return r.Mkt(t, name, "robot", d.index, o, h, l, c, sp_abs / c, night, night, tr.rolling(10).mean().to_numpy(), tr.rolling(20).mean().to_numpy())


UNIVERSES = {"robot", "fx", "indices", "bonds", "commos", "stocks", "sectors", "crypto", "us_idx"}


def markets(universe: str, only: list[str] | None):
    if universe == "robot":
        keys = [k for k in ROBOT if not only or k in only]
        return [robot_market(k) for k in keys]
    dv = r.dv
    pick = {
        "fx": list(dv.FX), "indices": list(dv.INDICES), "bonds": list(dv.BONDS), "commos": list(dv.COMMOS),
        "stocks": [t for t in dv.STOCKS if dv.fname(t).exists()], "sectors": list(dv.SECTORS), "crypto": list(dv.CRYPTO),
        "us_idx": ["SPY", "QQQ", "IWM", "DIA"],
    }[universe]
    cls = "indices" if universe == "us_idx" else universe
    return [r.make(t, cls) for t in pick if not only or t in only]


# ─── Statistiques ──────────────────────────────────────────────────────────────
def f(x, nd=4):
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, nd) if math.isfinite(x) else None


def sr_ann(x: pd.Series):
    v = r.sr_daily(x)
    return v * np.sqrt(252) if v == v else np.nan


def period_stats(s: pd.Series, T: pd.DataFrame, start=None, end=None):
    x = s
    if start is not None:
        x = x[x.index >= start]
    if end is not None:
        x = x[x.index <= end]
    span = r.active_span(x)
    if span:
        x = x[x.index >= span[0]]
    Ti = T
    if start is not None:
        Ti = Ti[Ti["date"] >= start]
    if end is not None:
        Ti = Ti[Ti["date"] <= end]
    mm = r.monthly_metrics(x) if len(x) > 20 else {}
    return {
        "from": str(x.index[0].date()) if len(x) else None, "to": str(x.index[-1].date()) if len(x) else None,
        "years": f((span[1] - span[0]).days / 365.25, 1) if span else 0,
        "sharpe": f(sr_ann(x), 3) if len(x) > 20 else None,
        "trades": int(len(Ti)), "r_trade": f(Ti["r"].mean()) if len(Ti) else None, "hit": f((Ti["r"] > 0).mean(), 3) if len(Ti) else None,
        "r_total": f(Ti["r"].sum(), 2) if len(Ti) else 0, "r_month": f(mm.get("r_mois"), 3), "max_dd": f(mm.get("pire_baisse"), 2),
        "neg_months": f(mm.get("mois_neg"), 3),
    }


def run_one(ms, strat: str, params: dict, mode: str, n_trials: int, var_sr: float):
    fn = STRATEGIES[strat][1]
    series, trades = [], []
    for m in ms:
        tr, dr = fn(m, params)
        series.append(pd.Series(dr, index=m.idx, name=m.t))
        trades += [(m.idx[i], m.t, R) for i, _, _, R in tr]
    S = pd.concat(series, axis=1).fillna(0.0)
    s = S.sum(axis=1).sort_index()
    T = pd.DataFrame(trades, columns=["date", "marche", "r"])
    isx = period_stats(s, T, end=IS_END)
    h1 = period_stats(s, T, end=H1_END)
    h2 = period_stats(s, T, start=H1_END + pd.Timedelta(days=1), end=IS_END)
    x = s[s.index <= IS_END]
    span = r.active_span(x)
    if span:  # moitiés calculées exactement comme la recherche v12 (même début de période active)
        xi = x[x.index >= span[0]]
        a1, a2 = xi[xi.index <= H1_END], xi[xi.index > H1_END]
        h1["sharpe"] = f(sr_ann(a1), 3) if len(a1) > 250 else None
        h2["sharpe"] = f(sr_ann(a2), 3) if len(a2) > 250 else None
    dsr = sr0 = None
    if span and (span[1] - span[0]).days > 365 and n_trials > 1:
        d, z = r.deflated_sr(x[x.index >= span[0]], n_trials, var_sr)
        dsr, sr0 = f(d, 3), f(z, 2)
    out = {
        "params": params, "is": isx, "h1": h1, "h2": h2, "dsr": dsr, "sr_luck": sr0,
        "stable_halves": bool((h1["sharpe"] or 0) > 0 and (h2["sharpe"] or 0) > 0),
        "per_market": [], "curve": [],
    }
    for t in S.columns:
        Tm = T[(T["marche"] == t) & (T["date"] <= IS_END)]
        row = {"market": t, "trades_is": int(len(Tm)), "r_trade_is": f(Tm["r"].mean()) if len(Tm) else None, "r_total_is": f(Tm["r"].sum(), 2)}
        if mode == "oos":
            To = T[(T["marche"] == t) & (T["date"] >= OOS_START)]
            row.update(trades_oos=int(len(To)), r_trade_oos=f(To["r"].mean()) if len(To) else None, r_total_oos=f(To["r"].sum(), 2))
        out["per_market"].append(row)
    shown = s if mode == "oos" else s[s.index <= IS_END]
    if r.active_span(shown):
        shown = shown[shown.index >= r.active_span(shown)[0]]
        eq = shown.cumsum().resample("ME").last().dropna()
        out["curve"] = [[d.strftime("%Y-%m"), f(v, 2)] for d, v in eq.items()]
    if mode == "oos":
        out["oos"] = period_stats(s, T, start=OOS_START)
    return out


def main(job_path: str, out_path: str):
    t0 = time.time()
    job = json.loads(Path(job_path).read_text())
    strat, universe, mode = job["strategy"], job["universe"], job.get("mode", "is")
    if strat not in STRATEGIES:
        raise ValueError(f"Stratégie inconnue : {strat}")
    if universe not in UNIVERSES:
        raise ValueError(f"Univers inconnu : {universe}")
    grid = job.get("grid") or [job.get("params", {})]
    if mode == "oos" and len(grid) != 1:
        raise ValueError("La période 2018-2026 ne s'ouvre que pour une configuration figée, pas pour une grille")
    ms = markets(universe, job.get("markets"))
    if not ms:
        raise ValueError("Aucun marché disponible pour cet univers")
    prior = int(job.get("prior_trials", 678))
    var_sr = float(job.get("var_sr", 0.0033654290745113564))
    results = []
    for k, p in enumerate(grid):
        # chaque réglage de la grille compte comme un essai de plus (filtre anti-chance)
        results.append(run_one(ms, strat, p, mode, prior + k + 1, var_sr))
    pos = [x for x in results if (x["is"]["sharpe"] or 0) > 0]
    summary = {
        "n": len(results), "share_positive": f(len(pos) / len(results), 3),
        "median_sharpe": f(np.median([x["is"]["sharpe"] for x in results if x["is"]["sharpe"] is not None]) if results else None, 3),
    }
    summary["stable_group"] = bool(summary["share_positive"] is not None and summary["share_positive"] >= 0.5 and (summary["median_sharpe"] or 0) > 0)
    out = {
        "id": job.get("id"), "strategy": strat, "strategy_name": STRATEGIES[strat][0], "universe": universe, "mode": mode,
        "markets": [m.t for m in ms], "results": results, "summary": summary,
        "seconds": round(time.time() - t0, 1), "engine": "research_v12",
    }
    Path(out_path).write_text(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    job_arg, out_arg = (str(p if p.is_absolute() else CALLER_CWD / p) for p in map(Path, sys.argv[1:3]))
    try:
        main(job_arg, out_arg)
    except Exception as e:  # le terminal affiche l'erreur telle quelle
        Path(out_arg).write_text(json.dumps({"error": f"{type(e).__name__}: {e}", "trace": traceback.format_exc()[-2000:]}, ensure_ascii=False))
        sys.exit(1)
