import sys, json, io, contextlib, numpy as np, pandas as pd
sys.path.insert(0, "/home/claude/v17")
sr = lambda x, k: (x.mean() / x.std() * np.sqrt(k)) if len(x) > 5 and x.std() > 0 else None
out = []
def add(fam, rule, cls, cfg, years, s, h1, h2, n):
    r = lambda v: None if v is None or not np.isfinite(v) else round(float(v), 4)
    out.append({"v": "v17", "fam": fam, "rule": rule, "cls": cls, "cfg": cfg, "name": f"{rule} | {cls} | {cfg}", "years": round(years, 1),
                "sr": r(s), "h1": r(h1), "h2": r(h2), "n": n, "ok": bool(h1 is not None and h2 is not None and h1 > 0 and h2 > 0 and s is not None and s >= 0.5), "testable": True})
# B scalping (conception 2010-11 → 2017)
names = {"B1a": ("RSI(2) 5 min sens EMA200", "seuils 5/95"), "B1b": ("RSI(2) 5 min sens EMA200", "seuils 10/90"), "B2a": ("Bollinger 5 min retour moyenne", "écart 2"),
         "B2b": ("Bollinger 5 min retour moyenne", "écart 2,5"), "B3a": ("Cassure 5 min sens séance", "30 min"), "B3b": ("Cassure 5 min sens séance", "60 min")}
for v, (rule, cfg) in names.items():
    T = pd.read_parquet(f"trades_{v}.parquet"); T["d"] = pd.to_datetime(T.t).dt.normalize()
    day = T.groupby("d").r.sum(); day = day.reindex(pd.bdate_range(day.index.min(), day.index.max()), fill_value=0)
    add("B scalping 5 min", rule, "7 marchés (intraday 5 min)", cfg, len(day) / 252, sr(day, 252), sr(day[:"2013"], 252), sr(day["2014":], 252), len(T))
# D investissement (mensuel, 2005-2026 ; moitiés 2005-2015 / 2016-2026)
with contextlib.redirect_stdout(io.StringIO()):
    import invest
for name, r in invest.S.items():
    x = r.loc["2005-01-31":"2026-11-30"]
    add("D investissement", name[3:], "ETF", "réglages publiés", len(x) / 12, sr(x, 12), sr(x[:"2015"], 12), sr(x["2016":], 12), None)
# E portefeuilles (exploratoire : période de mesure 2019-02/2021-01 → 2026-11)
P = pd.read_csv("portefeuilles.csv")
for name in ["E1 robot + 6 séries", "E2 robot + crypto", "E3 robot + IBS actions"]:
    row = P[(P.portefeuille == name)].iloc[0]
    add("E portefeuille", name[3:], "robot + compléments", f"poids inverse vol ({row['période']})", 6 if "crypto" in name or "6" in name else 7.8, row["sharpe"], None, None, None)
# F levier (journalier 2000-2026 ; moitiés 2000-2012 / 2013-2026)
with contextlib.redirect_stdout(io.StringIO()):
    import levier as L
for name, (s, Lv, f) in list(L.V.items())[:3]:
    x = L.lev(s, Lv, f).loc["2000-01-01":"2026-11-30"]
    add("F levier + filtre", name[3:], "QQQ/SPY (levier simulé)", "filtre 200 jours", len(x) / 252, sr(x, 252), sr(x[:"2012"], 252), sr(x["2013":], 252), None)
for o in out: o["ok"] = o["ok"] if o["fam"] != "E portefeuille" else False
json.dump(out, open("variantes_v17.json", "w"), ensure_ascii=False, indent=0)
print(pd.DataFrame(out)[["fam", "rule", "cfg", "sr", "h1", "h2", "ok"]].to_string(index=False))
