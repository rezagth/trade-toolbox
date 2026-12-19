import sys, glob, numpy as np, pandas as pd
from scipy.stats import norm
N_TRIALS = 706; VAR_SR = 0.0033654290745113564
def dsr(sr_d, n_obs, skew=0, kurt=3):
    emc = 0.5772156649
    sr0 = np.sqrt(VAR_SR) * ((1 - emc) * norm.ppf(1 - 1 / N_TRIALS) + emc * norm.ppf(1 - 1 / (N_TRIALS * np.e)))
    return norm.cdf((sr_d - sr0) * np.sqrt(n_obs - 1) / np.sqrt(1 - skew * sr_d + (kurt - 1) / 4 * sr_d ** 2))
rows = []
for f in sorted(glob.glob(sys.argv[1])):
    T = pd.read_parquet(f); T["d"] = pd.to_datetime(T.t).dt.normalize()
    # chaque marché au même risque : R par jour = somme des R
    day = T.groupby("d").r.sum()
    idx = pd.bdate_range(day.index.min(), day.index.max()); day = day.reindex(idx, fill_value=0)
    sr = day.mean() / day.std() * np.sqrt(252)
    h1 = day[day.index < "2014-01-01"]; h2 = day[day.index >= "2014-01-01"]
    s = lambda x: x.mean() / x.std() * np.sqrt(252) if len(x) > 20 and x.std() > 0 else np.nan
    rows.append({"variante": f.split("trades_")[1].replace(".parquet", ""), "trades": len(T), "R/trade": T.r.mean(), "gagnants": (T.r > 0).mean(),
                 "R/mois (7 marchés)": day.sum() / (len(day) / 21), "sharpe": sr, "moitié1": s(h1), "moitié2": s(h2),
                 "dsr": dsr(day.mean() / day.std(), len(day), day.skew(), day.kurt() + 3),
                 **{f"R/trade {m}": T[T.m == m].r.mean() for m in sorted(T.m.unique())}})
print(pd.DataFrame(rows).round(3).to_string(index=False))
