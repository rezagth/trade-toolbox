"""v17 A + B : mur des frais et scalping 5 min (années de conception 2010-11 → 2017 seulement, sauf --oos)."""
import sys, json, numpy as np, pandas as pd
D = "/mnt/user-data/uploads/backtest-smc/data/v13"
MK = {  # fichier, spread (unités de prix), séance NY (début, fin) en minutes
    "NSX": ("NSXUSD", 1.5, (570, 960)), "SPX": ("SPXUSD", 0.5, (570, 960)), "UKX": ("UKXGBP", 1.0, (180, 690)),
    "XAU": ("XAUUSD", 0.30, (180, 720)), "EUR": ("EURUSD", 0.0001, (180, 720)), "GBP": ("GBPUSD", 0.00015, (180, 720)),
    "JPY": ("USDJPY", 0.012, (180, 720)),
}
OOS = "--oos" in sys.argv
GROSS = "--gross" in sys.argv
def load(k):
    f, sp, (a, b) = MK[k]
    d = pd.read_parquet(f"{D}/M1_{f}.parquet")
    d = d[d.index < "2018-01-01"] if not OOS else d[d.index >= "2018-01-01"]
    m = d.index.hour * 60 + d.index.minute
    return d[(m >= a) & (m < b)], (0.0 if GROSS else sp)

def wall():
    out = []
    for k in MK:
        d, sp = load(k); c = d.close
        day = d.index.normalize()
        row = {"marché": k, "spread": sp}
        for h in (1, 5, 15, 60, 240):
            mv = (c.shift(-h) - c).abs()
            mv = mv[day == pd.Series(day, index=d.index).shift(-h).values]   # même séance
            row[f"{h}m"] = float(mv.median())
            row[f"cout_{h}m"] = sp / float(mv.median())
        out.append(row)
    return pd.DataFrame(out)

def bars5(d):
    b = d.resample("5min", label="left", closed="left").agg({"open": "first", "high": "max", "low": "min", "close": "last"}).dropna()
    return b

def ema(x, n): return pd.Series(x).ewm(span=n, adjust=False).mean().to_numpy()
def rsi(c, n):
    dl = np.diff(c, prepend=c[0]); up = pd.Series(np.clip(dl, 0, None)).ewm(alpha=1/n, adjust=False).mean(); dn = pd.Series(np.clip(-dl, 0, None)).ewm(alpha=1/n, adjust=False).mean()
    return (100 - 100 / (1 + up / dn.replace(0, np.nan))).fillna(50).to_numpy()
def atr(o, h, l, c, n=14):
    pc = np.r_[c[0], c[:-1]]; tr = np.maximum(h - l, np.maximum(abs(h - pc), abs(l - pc)))
    return pd.Series(tr).rolling(n).mean().to_numpy()

def simulate(b, sp, rule, p):
    o, h, l, c = (b[x].to_numpy(float) for x in ("open", "high", "low", "close"))
    t = b.index; day = t.normalize().to_numpy(); n = len(c)
    a = atr(o, h, l, c)
    last_of_day = np.r_[day[1:] != day[:-1], True]
    if rule == "rsi":
        r2 = rsi(c, 2); e = ema(c, 200)
        sig = np.where((r2 < p) & (c > e), 1, np.where((r2 > 100 - p) & (c < e), -1, 0))
    elif rule == "bb":
        m = pd.Series(c).rolling(20).mean().to_numpy(); s = pd.Series(c).rolling(20).std().to_numpy()
        sig = np.where(c < m - p * s, 1, np.where(c > m + p * s, -1, 0))
    else:  # brk : plus haut / bas des N minutes, dans le sens de la séance
        k = p // 5
        hh = pd.Series(h).shift(1).rolling(k).max().to_numpy(); ll = pd.Series(l).shift(1).rolling(k).min().to_numpy()
        dopen = pd.Series(o).groupby(day).transform("first").to_numpy()
        sig = np.where((c > hh) & (c > dopen), 1, np.where((c < ll) & (c < dopen), -1, 0))
    trades = []; i = 0
    while i < n - 1:
        d0 = sig[i]
        if d0 == 0 or not np.isfinite(a[i]) or a[i] <= 0 or last_of_day[i] or day[i + 1] != day[i]: i += 1; continue
        j = i + 1; entry = o[j] + (sp / 2) * d0; stop = entry - d0 * 1.5 * a[i]; risk = 1.5 * a[i]
        ext = entry; px = None
        while True:
            if d0 == 1 and l[j] - sp / 2 <= stop: px = min(o[j] - sp / 2, stop); break
            if d0 == -1 and h[j] + sp / 2 >= stop: px = max(o[j] + sp / 2, stop); break
            done = last_of_day[j]
            if rule == "rsi": done = done or (r2[j] > 70 if d0 == 1 else r2[j] < 30) or j - i >= 12
            elif rule == "bb": done = done or (c[j] >= m[j] if d0 == 1 else c[j] <= m[j]) or j - i >= 12
            else:
                ext = max(ext, h[j]) if d0 == 1 else min(ext, l[j])
                stop = max(stop, ext - 1.5 * a[j]) if d0 == 1 else min(stop, ext + 1.5 * a[j])
            if done: px = c[j] - d0 * sp / 2; break
            j += 1
            if j >= n: px = c[n - 1]; break
        trades.append((t[i], d0 * (px - entry) / risk))
        i = j + 1
    return pd.DataFrame(trades, columns=["t", "r"])

VARIANTS = {"B1a": ("rsi", 5), "B1b": ("rsi", 10), "B2a": ("bb", 2.0), "B2b": ("bb", 2.5), "B3a": ("brk", 30), "B3b": ("brk", 60)}
if __name__ == "__main__":
    if sys.argv[1] == "wall":
        w = wall(); w.to_csv("/home/claude/v17/mur_des_frais.csv", index=False); print(w.round(4).to_string(index=False))
    else:
        bars = {}
        for k in MK:
            d, sp = load(k); bars[k] = (bars5(d), sp)
        res = {}
        for v, (rule, p) in VARIANTS.items():
            daily = []
            for k, (b, sp) in bars.items():
                tr = simulate(b, sp, rule, p); tr["m"] = k; daily.append(tr)
            T = pd.concat(daily); T.to_parquet(f"/home/claude/v17/trades_{v}{'_oos' if OOS else ''}{'_brut' if GROSS else ''}.parquet")
            print(v, len(T), round(T.r.mean(), 4))
