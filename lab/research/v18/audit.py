"""v18 : audit quant du robot (A) et 4 améliorations de dosage (B)."""
import numpy as np, pandas as pd
RES = "/mnt/user-data/uploads/backtest-smc/results/v12"
T = pd.read_parquet(f"{RES}/robot_hd_trades_17h_corrige.parquet")
T["exit"] = pd.to_datetime(T.exit_time).dt.tz_convert(None).dt.normalize(); T["entry"] = pd.to_datetime(T.entry_time).dt.normalize()
D = pd.read_parquet(f"{RES}/robot_hd_17h_corrige.parquet")["r"]; D.index = pd.to_datetime(D.index).normalize(); D = D[D.index.dayofweek < 5]
FX = {"GBPUSD", "EURUSD", "USDJPY", "EURJPY", "GBPJPY", "CHFJPY", "EURGBP"}
T["mkt"] = T.key.str.split("|").str[0]; T["fx"] = T.mkt.isin(FX)
PER = {"U 2010-2018 (jamais vues)": ("2010-01-01", "2018-12-31"), "S 2019-2026 (années de choix)": ("2019-02-01", "2026-11-30")}

def rule_stats(t):
    if not len(t): return dict(trades=0)
    w, l = t.r[t.r > 0], t.r[t.r <= 0]
    eq = t.sort_values("exit").r.cumsum(); dd = (eq.cummax().clip(lower=0) - eq).max()
    streak = mx = 0
    for v in t.sort_values("exit").r:
        streak = streak + 1 if v <= 0 else 0; mx = max(mx, streak)
    return dict(trades=len(t), gagnants=(t.r > 0).mean(), esperance=t.r.mean(), facteur_profit=w.sum() / -l.sum() if l.sum() < 0 else np.inf,
                gain_perte=(w.mean() / -l.mean()) if len(w) and len(l) else np.nan, r_total=t.r.sum(), pire_baisse_R=dd, pertes_daffilee=mx)
rows = []
for key, g in T.groupby("key"):
    for p, (a, b) in PER.items():
        rows.append({"règle": key, "forex": key.split("|")[0] in FX, "période": p[0], **rule_stats(g[(g.entry >= a) & (g.entry <= b)])})
R = pd.DataFrame(rows)
piv = R.pivot(index="règle", columns="période", values=["trades", "esperance"])
cls = {}
for k in piv.index:
    nU, eU, eS = piv.loc[k, ("trades", "U")], piv.loc[k, ("esperance", "U")], piv.loc[k, ("esperance", "S")]
    cls[k] = "perdante" if not (eS > 0) else ("robuste" if (nU >= 30 and eU > 0) else "fragile")
R["classe"] = R["règle"].map(cls)
R.to_csv("/home/claude/v18/regles.csv", index=False)

def tear(x, risk=1.0):
    p = x * risk / 100                          # rendement journalier du compte (fraction)
    m = p.resample("ME").sum(); y = p.groupby(p.index.year).sum(); w = p.resample("W").sum()
    eq = p.cumsum(); dd = eq.cummax() - eq
    under = dd > 0; dur = 0; best = 0
    for u in under: dur = dur + 1 if u else 0; best = max(best, dur)
    neg = p[p < 0]
    var = np.percentile(p, 5); cvar = p[p <= var].mean()
    ann = p.mean() * 252; vol = p.std() * np.sqrt(252)
    return {"par mois %": m.mean() * 100, "par an %": ann * 100, "volatilité %": vol * 100, "Sharpe": ann / vol,
            "Sortino": ann / (neg.std() * np.sqrt(252)), "Calmar": ann / dd.max() if dd.max() > 0 else np.nan,
            "Ulcer %": np.sqrt((dd ** 2).mean()) * 100, "pire baisse %": dd.max() * 100, "durée pire baisse (jours)": best,
            "VaR 95 % jour": var * 100, "CVaR 95 % jour": cvar * 100, "asymétrie": p.skew(), "aplatissement": p.kurt(),
            "rapport de queue": np.percentile(p, 95) / -np.percentile(p, 5), "pire jour %": p.min() * 100, "pire semaine %": w.min() * 100,
            "pire mois %": m.min() * 100, "pire année %": y.min() * 100, "mois positifs %": (m > 0).mean() * 100}
def realized(t):  # R réalisés par jour de sortie
    s = t.groupby("exit").r.sum(); return s.reindex(pd.bdate_range("2010-01-01", "2026-11-30"), fill_value=0.0)

base_mtm = D.loc["2010-01-01":"2026-11-30"]
base_real = realized(T)
# B1 volatilité pilotée
s60 = base_mtm.rolling(60).std().shift(1); tgt = s60.expanding().median().shift(1)
B1 = base_mtm * (tgt / s60).clip(0.5, 2).fillna(1.0)
# B2 filtre de courbe
eq = base_mtm.cumsum(); on = (eq.shift(1) >= eq.rolling(100).mean().shift(1)).astype(float); on.iloc[:100] = 1.0
B2 = base_mtm * on
B3 = realized(T[~T.fx])
rob = [k for k, c in cls.items() if c == "robuste"]
B4 = realized(T[T.key.isin(rob)])
VAR = {"Robot tel quel (journalier)": base_mtm, "B1 volatilité pilotée": B1, "B2 filtre de courbe": B2,
       "Robot tel quel (R réalisés)": base_real, "B3 sans forex": B3, "B4 règles robustes seulement": B4}
rows = []
for name, x in VAR.items():
    for p, (a, b) in {**PER, "2010-2026": ("2010-01-01", "2026-11-30")}.items():
        z = x.loc[a:b]; m = z.resample("ME").sum(); eqz = z.cumsum(); dd = (eqz.cummax() - eqz).max()
        rows.append({"variante": name, "période": p.split(" ")[0], "R/mois": m.mean(), "Sharpe": z.mean() / z.std() * np.sqrt(252),
                     "Calmar (R/an ÷ pire baisse)": m.mean() * 12 / dd, "pire baisse R": dd, "mois négatifs %": (m < 0).mean() * 100})
B = pd.DataFrame(rows); B.to_csv("/home/claude/v18/ameliorations.csv", index=False)
TS = pd.DataFrame({p: tear(base_mtm.loc[a:b]) for p, (a, b) in {**PER, "2010-2026": ("2010-01-01", "2026-11-30")}.items()})
TS.to_csv("/home/claude/v18/fiche_robot_1pct.csv")
pd.set_option("display.width", 250); pd.set_option("display.max_rows", 200)
print(TS.round(2).to_string()); print()
print(B.round(3).to_string(index=False)); print()
print(pd.Series(cls).value_counts().to_dict(), "robustes:", rob)

# Fiche comparée (R réalisés à la sortie, 1 % par trade) : robot complet contre robot sans forex
F = {}
for name, x in {"Robot 35 règles": base_real, "Robot sans forex (22 règles)": B3}.items():
    for p, (a, b) in {**PER, "2010-2026": ("2010-01-01", "2026-11-30")}.items():
        F[(name, p.split(" ")[0])] = tear(x.loc[a:b])
FT = pd.DataFrame(F); FT.to_csv("/home/claude/v18/fiche_comparee_1pct.csv")
print(FT.round(2).to_string())
