"""v19 : compléments hors actions US (H1, H2, H3) à côté du robot sans forex."""
import numpy as np, pandas as pd
P = "/home/claude/ttb/lab/data/v12"; RES = "/mnt/user-data/uploads/backtest-smc/results/v12"
def px(s):
    d = pd.read_parquet(f"{P}/{s}.parquet"); c = "adj" if "adj" in d.columns else ("close" if "close" in d.columns else "Close")
    x = d[c].astype(float); x.index = pd.to_datetime(x.index).tz_localize(None).normalize(); return x[~x.index.duplicated()].dropna()
BASKET = ["GLD", "SLV", "DBC", "USO", "IEF", "TLT", "UUP", "EURUSD_X", "USDJPY_X", "AUDUSD_X"]
prices = pd.DataFrame({s: px(s) for s in BASKET}).sort_index().ffill()
prices = prices[prices.index.dayofweek < 5]
rets = prices.pct_change()
vol60 = rets.rolling(60).std() * np.sqrt(252)
me = prices.resample("ME").last().index
def tsmom(blend):
    w = pd.DataFrame(0.0, index=prices.index, columns=BASKET)
    for t in me:
        if t < pd.Timestamp("2008-01-31"): continue
        hist = prices.loc[:t]
        if len(hist) < 260: continue
        last = hist.iloc[-1]
        def r(m):
            past = hist.index[hist.index <= t - pd.DateOffset(months=m)]
            return last / hist.loc[past[-1]] - 1 if len(past) else pd.Series(np.nan, index=BASKET)
        sig = np.sign(r(12)) if not blend else (np.sign(r(1)) + np.sign(r(3)) + np.sign(r(12))) / 3
        v = vol60.loc[:t].iloc[-1]
        wt = (0.10 / v).clip(upper=2.0) / len(BASKET) * sig
        nxt = prices.index[(prices.index > t)]
        if not len(nxt): continue
        end = me[me > t][0] if (me > t).any() else prices.index[-1]
        w.loc[nxt[0]:end] = wt.fillna(0).values
    gross = (w.shift(1).fillna(0) * rets.fillna(0)).sum(axis=1)
    turn = w.diff().abs().sum(axis=1).fillna(0)
    return gross - 0.0005 * turn
def faber_gold():
    g = prices["GLD"]; m = g.resample("ME").last(); on = (m > m.rolling(10).mean()).astype(float)
    pos = on.reindex(prices.index, method="ffill").shift(1).fillna(0)
    return pos * rets["GLD"].fillna(0) - 0.001 * pos.diff().abs().fillna(0)
H = {"H1 tendance 12 mois": tsmom(False), "H2 tendance 1-3-12 mois": tsmom(True), "H3 or au-dessus de sa moyenne 10 mois": faber_gold()}
# Robot sans forex, R réalisés -> % du compte à 1 %
T = pd.read_parquet(f"{RES}/robot_hd_trades_17h_corrige.parquet")
T["exit"] = pd.to_datetime(T.exit_time).dt.tz_convert(None).dt.normalize(); T["mkt"] = T.key.str.split("|").str[0]
FX = {"GBPUSD", "EURUSD", "USDJPY", "EURJPY", "GBPJPY", "CHFJPY", "EURGBP"}
rob = T[~T.mkt.isin(FX)].groupby("exit").r.sum().reindex(pd.bdate_range("2009-01-01", "2026-11-30"), fill_value=0.0) / 100
U, S = ("2010-01-01", "2018-12-31"), ("2019-02-01", "2026-11-30")
def st(x):
    m = x.resample("ME").sum(); eq = x.cumsum(); dd = (eq.cummax() - eq).max()
    return {"par mois %": m.mean() * 100, "Sharpe": x.mean() / x.std() * np.sqrt(252), "pire baisse %": dd * 100, "mois positifs %": (m > 0).mean() * 100}
rows = []
for name, h in H.items():
    h = h.reindex(rob.index, fill_value=0.0)
    k = 0.5 * rob.loc[U[0]:U[1]].std() / h.loc[U[0]:U[1]].std()
    hs = h * k; comb = rob + hs
    for per, (a, b) in {"U 2010-2018": U, "S 2019-2026": S}.items():
        corr = rob.loc[a:b].resample("ME").sum().corr(hs.loc[a:b].resample("ME").sum())
        rows.append({"complément": name, "période": per, "corr. mensuelle": corr, **{f"seul {k2}": v for k2, v in st(hs.loc[a:b]).items() if k2 in ("Sharpe", "par mois %")},
                     **{f"ensemble {k2}": v for k2, v in st(comb.loc[a:b]).items()}, **{f"robot {k2}": v for k2, v in st(rob.loc[a:b]).items()}})
R = pd.DataFrame(rows); R.to_csv("/home/claude/v19/diversification.csv", index=False)
pd.set_option("display.width", 260); pd.set_option("display.max_columns", 30); print(R.round(2).to_string(index=False))
for name in H:
    g = R[R["complément"] == name]
    ok = all(g["ensemble Sharpe"] >= g["robot Sharpe"]) and all(g["corr. mensuelle"] < 0.3)
    print(name, "=> retenu" if ok else "=> non retenu")
