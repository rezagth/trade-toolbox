"""Étude d'exécution (descriptive, aucun essai) : coût d'un trade du robot en CFD, micro-contrats à terme et ETF.
Conditions récentes (2025-01 → 2026-11) : prix et ATR(10) médians sur les barres HistData 17 h New York.
Hypothèses de frais (ordres de grandeur, de mémoire, à vérifier chez le courtier) en tête de fichier."""
import re, numpy as np, pandas as pd
P = "/home/claude/ttb/lab/data/v12"; RES = "/mnt/user-data/uploads/backtest-smc/results/v12"
CFD = {"NSXUSD": 1.5, "SPXUSD": 0.5, "XAUUSD": 0.30, "XAGUSD": 0.025, "BCOUSD": 0.03, "JPXJPY": 8.0, "UKXGBP": 1.0}   # écart du robot
CFD_FIN = 0.05            # financement annuel sur le notionnel (base 360), comme le backtest
FUT = {  # micro-contrat : multiplicateur ($ par point), échelon (points), portage annuel implicite payé par un acheteur
    "NSXUSD": ("MNQ", 2, 0.25, 0.025), "SPXUSD": ("MES", 5, 0.25, 0.025), "XAUUSD": ("MGC", 10, 0.1, 0.04),
    "XAGUSD": ("SIL", 1000, 0.005, 0.04), "BCOUSD": ("MCL (WTI)", 100, 0.01, 0.0)}
FUT_COMM = 2.0            # $ aller-retour, commission et frais de bourse compris
ETF = {"NSXUSD": "QQQ", "SPXUSD": "SPY", "XAUUSD": "GLD", "XAGUSD": "SLV"}
ETF_SPREAD = 0.0001       # 0,01 % du prix aller-retour, commission nulle
src = open("/home/claude/ttb/lib/terminal/bot-calc.ts").read()
rules = re.findall(r'\{ market: "(\w+)", rule: \{ kind: "(\w+)"[^}]*?k: ([\d.]+)[^}]*\}, exp: ([-\d.]+), trades: (\d+) \}', src)
R = pd.DataFrame(rules, columns=["m", "kind", "k", "exp", "n"]).astype({"k": float, "exp": float, "n": int})
R = R[R.m.isin(CFD)]
T = pd.read_parquet(f"{RES}/robot_hd_trades_17h_corrige.parquet"); T["m"] = T.key.str.split("|").str[0]
T["nights"] = (pd.to_datetime(T.exit_time).dt.tz_convert(None) - pd.to_datetime(T.entry_time)).dt.total_seconds() / 86400
T = T[pd.to_datetime(T.entry_time) >= "2019-02-01"]
rows = []
for m in CFD:
    d = pd.read_parquet(f"{P}/D_hd_{m}.parquet"); d.columns = [c.lower() for c in d.columns]; d.index = pd.to_datetime(d.index).tz_localize(None)
    pc = d.close.shift(1); tr = pd.concat([d.high - d.low, (d.high - pc).abs(), (d.low - pc).abs()], axis=1).max(axis=1)
    atr = tr.ewm(alpha=0.1, adjust=False).mean(); rec = d.index >= "2025-01-01"
    price, a = float(d.close[rec].median()), float(atr[rec].median())
    g = R[R.m == m]; k = float((g.k * g.n).sum() / g.n.sum()); stop = k * a
    nights = float(T[T.m == m].nights.mean()); edge = float((g.exp * g.n).sum() / g.n.sum())
    row = {"marché": m, "règles": len(g), "prix": price, "stop (points)": stop, "stop % du prix": stop / price * 100, "nuits moy.": nights, "espérance R": edge,
           "CFD : écart R": CFD[m] / stop, "CFD : financement R": price * CFD_FIN / 360 * nights / stop}
    row["CFD total R"] = row["CFD : écart R"] + row["CFD : financement R"]
    if m in FUT:
        name, mult, tick, carry = FUT[m]
        risk_usd = stop * mult
        row.update({"micro-contrat": name, "risque d'1 contrat $": risk_usd, "compte mini à 1 % $": risk_usd / 0.01,
                    "contrat total R": (FUT_COMM + tick * mult) / risk_usd + price * carry / 365 * nights / stop})
    if m in ETF:
        row.update({"ETF": ETF[m], "ETF total R": price * ETF_SPREAD / stop, "notionnel par position à 1 % (% du compte)": 1 / (stop / price)})
    rows.append(row)
X = pd.DataFrame(rows); X.to_csv("/home/claude/v19/execution.csv", index=False)
pd.set_option("display.width", 300); pd.set_option("display.max_columns", 40); print(X.round(4).to_string(index=False))
w = R.groupby("m").n.sum()
for col in ["CFD total R", "contrat total R", "ETF total R"]:
    s = X.set_index("marché")[col].dropna(); ww = w.reindex(s.index)
    print(col, "moyenne pondérée par trades :", round(float((s * ww).sum() / ww.sum()), 4), "sur", list(s.index))
