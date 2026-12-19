"""v17 C + D : crypto (descriptif) et investissement long terme (6 essais), mesures mensuelles."""
import numpy as np, pandas as pd
P = "/home/claude/ttb/lab/data/v12"
def adj(s):
    d = pd.read_parquet(f"{P}/{s}.parquet"); col = "adj" if "adj" in d.columns else "Adj Close"
    x = d[col].astype(float); x.index = pd.to_datetime(x.index); return x[~x.index.duplicated()].dropna()
M = {s: adj(s).resample("ME").last() for s in ["SPY", "QQQ", "IEF", "SHY", "EFA", "TLT", "GLD"]}
R = pd.DataFrame({s: v.pct_change() for s, v in M.items()})
start, end = "2005-01-31", "2026-11-30"
COST = 0.001

def run_alloc(weights_fn, rebalance="M"):
    """weights_fn(t) -> dict de poids décidés à la fin du mois t, appliqués au mois t+1."""
    idx = R.loc[start:end].index; out = []; prev = {}
    for i, t in enumerate(idx):
        tp = R.index[R.index.get_loc(t) - 1]
        w = weights_fn(tp)
        turn = sum(abs(w.get(k, 0) - prev.get(k, 0)) for k in set(w) | set(prev))
        ret = sum(w[k] * R.loc[t, k] for k in w) - COST * turn
        out.append(ret)
        # dérive des poids dans le mois (pour mesurer la rotation au rééquilibrage suivant)
        tot = sum(w[k] * (1 + R.loc[t, k]) for k in w)
        prev = {k: w[k] * (1 + R.loc[t, k]) / tot for k in w} if tot else {}
    return pd.Series(out, index=idx)

def faber(t):
    px = M["SPY"].loc[:t]; return {"SPY": 1.0} if px.iloc[-1] > px.iloc[-10:].mean() else {"SHY": 1.0}
def gem(t):
    r12 = {s: M[s].loc[:t].iloc[-1] / M[s].loc[:t].iloc[-13] - 1 for s in ["SPY", "EFA", "SHY"]}
    if r12["SPY"] > r12["SHY"]: return {"SPY": 1.0} if r12["SPY"] >= r12["EFA"] else {"EFA": 1.0}
    return {"IEF": 1.0}
def perm_factory():
    state = {"y": None, "w": None}
    def f(t):
        if state["y"] != t.year: state["y"] = t.year; state["w"] = {"SPY": .25, "TLT": .25, "GLD": .25, "SHY": .25}
        return state["w"]
    return f

S = {
    "D1 SPY conservé": run_alloc(lambda t: {"SPY": 1.0}),
    "D2 QQQ conservé": run_alloc(lambda t: {"QQQ": 1.0}),
    "D3 60/40 SPY/IEF": run_alloc(lambda t: {"SPY": .6, "IEF": .4}),
    "D4 SPY + filtre 10 mois": run_alloc(faber),
    "D5 momentum double GEM": run_alloc(gem),
    "D6 portefeuille permanent": run_alloc(lambda t: {"SPY": .25, "TLT": .25, "GLD": .25, "SHY": .25}),
}
# D6 : rééquilibrage annuel (approché) — la version mensuelle ci-dessus surestime peu ; on garde la mensuelle, notée.

def stats(r):
    eq = (1 + r).cumprod(); dd = (1 - eq / eq.cummax()).max()
    yrs = len(r) / 12; cagr = eq.iloc[-1] ** (1 / yrs) - 1
    yr = (1 + r).groupby(r.index.year).prod() - 1
    return {"rendement annuel": cagr, "volatilité": r.std() * np.sqrt(12), "pire baisse": dd, "pire année": yr.min(),
            "mois positifs": (r > 0).mean(), "moyenne par mois": r.mean()}

# Robot (17 h NY) en % du compte à 0,25 % par trade, et crypto (descriptif)
rob = pd.read_parquet("/mnt/user-data/uploads/backtest-smc/results/v12/robot_hd_17h_corrige.parquet")["r"]
rob.index = pd.to_datetime(rob.index); rob_m = (rob * 0.0025).resample("ME").sum()
def crypto():
    out = {}
    btc = adj("BTC_USD"); eth = adj("ETH_USD")
    for name, px in [("BTC", btc), ("ETH", eth)]:
        out[f"C {name} conservé"] = px.resample("ME").last().pct_change()
    # croisement 10/50 jours (v14 C2), long ou liquidités, 50/50 BTC+ETH dès qu'ETH existe, frais 0,2 % par mouvement
    def cross(px):
        r = px.pct_change().fillna(0); f = px.rolling(10).mean() > px.rolling(50).mean()
        pos = f.shift(1).fillna(False).astype(float); turn = pos.diff().abs().fillna(0)
        return r * pos - 0.002 * turn
    cb, ce = cross(btc), cross(eth)
    both = pd.concat([cb, ce], axis=1).loc["2018-01-01":]
    mix = pd.concat([cb.loc[:"2017-12-31"], both.mean(axis=1)])
    out["C croisement 10/50 (BTC, puis BTC+ETH)"] = (1 + mix).resample("ME").prod() - 1
    return out
if __name__ == "__main__":
    rows = []
    for name, r in S.items():
        for per, (a, b) in {"2005-2026": (start, end), "2018-2026": ("2018-01-31", end)}.items():
            rows.append({"stratégie": name, "période": per, **stats(r.loc[a:b])})
    for per, (a, b) in {"2005-2026": ("2005-01-31", end), "2018-2026": ("2018-01-31", end)}.items():
        x = rob_m.loc[a:b]; x = x[x.index >= rob_m[rob_m != 0].index.min()]
        rows.append({"stratégie": "Robot (0,25 % par trade)", "période": per if per == "2018-2026" else "2001-2026", **stats(x)})
    for name, r in crypto().items():
        r = r.dropna(); r = r.loc["2015-01-31":end]
        for per, (a, b) in {"complet": ("2015-01-31", end), "2018-2026": ("2018-01-31", end), "2021-2026": ("2021-01-31", end)}.items():
            if len(r.loc[a:b]) > 12: rows.append({"stratégie": name, "période": per, **stats(r.loc[a:b])})
    T = pd.DataFrame(rows); T.to_csv("/home/claude/v17/investissement_crypto.csv", index=False)
    pd.set_option("display.width", 250); print(T.round(3).to_string(index=False))
