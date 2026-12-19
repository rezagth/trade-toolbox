"""v17 E : portefeuilles (3 essais). Poids = inverse de la volatilité sur les années de conception, mis à l'échelle
pour que la volatilité du portefeuille égale celle du robot sur ces mêmes années. Aucune règle nouvelle."""
import numpy as np, pandas as pd
RES = "/mnt/user-data/uploads/backtest-smc/results"
def col(v, name):
    s = pd.read_parquet(f"{RES}/{v}/series_toutes_variantes.parquet")[name]; s.index = pd.to_datetime(s.index).normalize(); return s
rob = pd.read_parquet(f"{RES}/v12/robot_hd_17h_corrige.parquet")["r"]; rob.index = pd.to_datetime(rob.index).normalize()
S = {
    "robot": rob,
    "IBS ETF sectoriels": col("v12", "MR IBS | sectors | ibs<0.1 libre stop2"),
    "IBS 99 actions": col("v12", "MR IBS | stocks | ibs<0.1 libre stop2"),
    "VIX extrême": col("v12", "VIX extrême | SPY+QQQ | ma1.1 sortie mm5"),
    "crypto 10/50": col("v14", "C2 croisement de moyennes (freqtrade) | crypto BTC+ETH au comptant | 10/50 j"),
    "or séance asiatique": col("v13", "G1 or aux heures asiatiques | or (CFD) | achat 18 h → 2 h"),
    "prime de volatilité": col("v13", "D1 prime de volatilité | ETF / indices | Cooper : VIX − vol réalisée (vendeur/acheteur)"),
}
df = pd.concat(S, axis=1).fillna(0)
df = df[df.index.dayofweek < 5]
CONC = {k: ("2015-01-01", "2020-12-31") if k == "crypto 10/50" else ("2010-01-01", "2017-12-31") for k in S}
vol = {k: df.loc[a:b, k].std() for k, (a, b) in CONC.items()}
rob_vol = vol["robot"]
def build(members):
    w = {k: 1 / vol[k] for k in members}
    win = ("2015-01-01", "2017-12-31") if "crypto 10/50" in members else ("2010-01-01", "2017-12-31")
    p_is = sum(w[k] * df.loc[win[0]:win[1], k] for k in members)
    scale = df.loc[win[0]:win[1], "robot"].std() / p_is.std()
    w = {k: w[k] * scale for k in w}
    return w, sum(w[k] * df[k] for k in members)
def stats(x):
    m = x.resample("ME").sum(); eq = x.cumsum(); dd = (eq.cummax() - eq).max()
    return {"R/mois": m.mean(), "pire baisse (R)": dd, "mois négatifs": (m < 0).mean(), "sharpe": x.mean() / x.std() * np.sqrt(252), "pire mois (R)": m.min()}
VARS = {"E1 robot + 6 séries": list(S), "E2 robot + crypto": ["robot", "crypto 10/50"], "E3 robot + IBS actions": ["robot", "IBS 99 actions"]}
rows = []
for name, mem in VARS.items():
    w, p = build(mem)
    for per, (a, b) in {"2019-02 → 2026-11": ("2019-02-01", "2026-11-30"), "2021-01 → 2026-11": ("2021-01-01", "2026-11-30"), "2010 → 2017": ("2010-01-01", "2017-12-31")}.items():
        if "crypto 10/50" in mem and per != "2021-01 → 2026-11": continue
        rows.append({"portefeuille": name, "période": per, **stats(p.loc[a:b]), "poids": {k: round(v * vol[k], 2) for k, v in w.items()}})
for per, (a, b) in {"2019-02 → 2026-11": ("2019-02-01", "2026-11-30"), "2021-01 → 2026-11": ("2021-01-01", "2026-11-30"), "2010 → 2017": ("2010-01-01", "2017-12-31")}.items():
    rows.append({"portefeuille": "Robot seul", "période": per, **stats(df.loc[a:b, "robot"]), "poids": {}})
for k in S:
    if k == "robot": continue
    x = df[k] * (rob_vol / vol[k])
    for per, (a, b) in {"2019-02 → 2026-11": ("2019-02-01", "2026-11-30"), "2021-01 → 2026-11": ("2021-01-01", "2026-11-30")}.items():
        rows.append({"portefeuille": f"{k} seul (risque du robot)", "période": per, **stats(x.loc[a:b]), "poids": {}})
T = pd.DataFrame(rows); T.to_csv("/home/claude/v17/portefeuilles.csv", index=False)
pd.set_option("display.width", 250); pd.set_option("display.max_colwidth", 120); print(T.round(3).to_string(index=False))
print({k: round(v, 3) for k, v in vol.items()})
