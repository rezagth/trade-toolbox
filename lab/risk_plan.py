"""Plan de risque robot + actions IBS : grille des risques par trade, mesurée sur les séries journalières de la recherche
(robot corrigé 17 h New York, IBS < 0,1 sur 99 actions), février 2019 → novembre 2026. Usage : risk_plan.py <results_dir> <out.json>"""
import json, sys
import pandas as pd
res, out = sys.argv[1], sys.argv[2]
S = pd.read_parquet(f"{res}/v12/series_toutes_variantes.parquet")["MR IBS | stocks | ibs<0.1 libre stop2"]
R = pd.read_parquet(f"{res}/v12/robot_hd_17h_corrige.parquet")["r"]
S.index = pd.to_datetime(S.index).normalize(); R.index = pd.to_datetime(R.index).normalize()
df = pd.concat([R.rename("rob"), S.rename("stk")], axis=1).fillna(0)["2019-02-01":"2026-11-30"]
rows = []
for rp in [round(0.05 * i, 2) for i in range(1, 13)] + [0.7, 0.8, 0.9, 1.0]:
    for sp in [0, 0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.075, 0.1, 0.15]:
        p = df.rob * rp + df.stk * sp
        eq = p.cumsum(); m = p.resample("ME").sum()
        rows.append({"robot": rp, "stocks": sp, "pctMonth": round(m.mean(), 4), "worstDay": round(-p.min(), 3),
                     "maxDD": round((eq.cummax() - eq).max(), 3), "worst10d": round(-p.rolling(10).sum().min(), 3),
                     "worstMonth": round(-m.min(), 3), "negMonths": round((m < 0).mean(), 3)})
json.dump({"period": "2019-02 → 2026-11", "months": int(len(df.resample("ME").sum())), "source": "backtest-smc results/v12 (robot_hd_17h_corrige, IBS actions)", "rows": rows}, open(out, "w"), separators=(",", ":"))
