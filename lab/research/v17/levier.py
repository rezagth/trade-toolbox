"""v17 F : levier ×2/×3 avec filtre 200 jours (3 essais) + références sans filtre."""
import numpy as np, pandas as pd
P = "/home/claude/ttb/lab/data/v12"
def px(s, col=None):
    d = pd.read_parquet(f"{P}/{s}.parquet"); c = col or ("adj" if "adj" in d.columns else "Adj Close")
    x = d[c].astype(float); x.index = pd.to_datetime(x.index); return x[~x.index.duplicated()].dropna()
irx = px("_IRX", "close" if "close" in pd.read_parquet(f"{P}/_IRX.parquet").columns else "Close") / 100
def lev(sym, L, filt, start="1999-01-01"):
    p = px(sym).loc[start:]; r = p.pct_change().fillna(0)
    rf = irx.reindex(p.index).ffill().fillna(0.02)
    lr = L * r - 0.0095 / 252 - (L - 1) * rf / 252
    sig = (p > p.rolling(200).mean()) if filt else pd.Series(True, index=p.index)
    pos = sig.shift(1).fillna(False).astype(float)
    pos.iloc[:200] = 0.0 if filt else 1.0
    turn = pos.diff().abs().fillna(0)
    return pos * lr + (1 - pos) * rf / 252 - 0.001 * turn
def stats(r):
    eq = (1 + r).cumprod(); dd = (1 - eq / eq.cummax()).max(); yrs = len(r) / 252
    m = (1 + r).resample("ME").prod() - 1; y = (1 + r).groupby(r.index.year).prod() - 1
    return {"par an": eq.iloc[-1] ** (1 / yrs) - 1, "pire baisse": dd, "pire année": y.min(), "moyenne par mois": m.mean(),
            "mois ≥ 7 %": (m >= 0.07).mean(), "mois négatifs": (m < 0).mean()}
V = {"F1 QQQ ×3 + filtre 200 j": ("QQQ", 3, True), "F2 QQQ ×2 + filtre 200 j": ("QQQ", 2, True), "F3 SPY ×3 + filtre 200 j": ("SPY", 3, True),
     "réf. QQQ ×3 conservé": ("QQQ", 3, False), "réf. QQQ conservé": ("QQQ", 1, False), "réf. SPY conservé": ("SPY", 1, False)}
rows = []
for name, (s, L, f) in V.items():
    r = lev(s, L, f)
    for per, a in {"2000 → 2026": "2000-01-01", "2010 → 2026": "2010-01-01", "2018 → 2026": "2018-01-01"}.items():
        rows.append({"stratégie": name, "période": per, **stats(r.loc[a:"2026-11-30"])})
# contrôle : TQQQ réel avec filtre sur QQQ, depuis 2010-03
t = px("TQQQ"); q = px("QQQ").reindex(t.index)
sig = (q > px("QQQ").rolling(200).mean().reindex(t.index)).shift(1).fillna(False).astype(float)
rf = irx.reindex(t.index).ffill().fillna(0.02)
rt = sig * t.pct_change().fillna(0) + (1 - sig) * rf / 252 - 0.001 * sig.diff().abs().fillna(0)
rows.append({"stratégie": "contrôle TQQQ réel + filtre 200 j", "période": "2010 → 2026", **stats(rt.loc["2010-03-01":"2026-11-30"])})
sim = lev("QQQ", 3, True).loc[t.index[0]:"2026-11-30"]
rows.append({"stratégie": "F1 simulé, même période que TQQQ", "période": "2010 → 2026", **stats(sim.loc["2010-03-01":])})
T = pd.DataFrame(rows); T.to_csv("/home/claude/v17/levier.csv", index=False)
pd.set_option("display.width", 220); print(T.round(3).to_string(index=False))
