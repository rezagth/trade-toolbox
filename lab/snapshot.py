"""
Relevé des chaînes d'options et du consensus des analystes (Yahoo, via yfinance) pour le terminal.

Yahoo refuse les requêtes des serveurs Vercel ; ce script tourne dans GitHub Actions (job market-snapshot),
télécharge les données avec yfinance et les envoie au terminal (/api/terminal/ingest, protégé par CRON_SECRET).
MODE = options | consensus | all
"""
import datetime as dt
import json
import math
import os
import sys
import time
import urllib.request

import pandas as pd
import yfinance as yf

APP = os.environ.get("APP_URL", "").rstrip("/")
SECRET = os.environ.get("CRON_SECRET", "")
MODE = os.environ.get("MODE", "all")


def api(method, path, body=None):
    data = json.dumps(body, allow_nan=False).encode() if body is not None else None
    req = urllib.request.Request(APP + path, data=data, method=method, headers={"Authorization": f"Bearer {SECRET}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read())


def num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def integer(v):
    f = num(v)
    return int(f) if f is not None else 0


def pick_expiries(exps, near=3, targets=(30, 60, 90, 180, 365)):
    today = dt.date.today()
    dates = sorted(d for d in (dt.date.fromisoformat(e) for e in exps) if d >= today)
    out = set(dates[:near])
    for t in targets:
        if not dates:
            break
        best = min(dates, key=lambda d: abs((d - today).days - t))
        if abs((best - today).days - t) < t * 0.5:
            out.add(best)
    return sorted(out)


def option_rows(df, spot):
    rows = []
    for r in df.itertuples(index=False):
        k = num(r.strike)
        if k is None or (spot and not (0.5 * spot <= k <= 1.6 * spot)):
            continue
        ltd = getattr(r, "lastTradeDate", None)
        ts = int(pd.Timestamp(ltd).timestamp()) if ltd is not None and not pd.isna(ltd) else None
        rows.append({"strike": k, "lastPrice": num(r.lastPrice), "bid": num(r.bid), "ask": num(r.ask), "volume": integer(r.volume),
                     "openInterest": integer(r.openInterest), "impliedVolatility": num(r.impliedVolatility), "lastTradeDate": ts})
    return rows


def snapshot_options(ticker):
    tk = yf.Ticker(ticker)
    exps = list(tk.options or [])
    if not exps:
        return 0
    results = []
    for d in pick_expiries(exps):
        oc = tk.option_chain(d.isoformat())
        spot = num((oc.underlying or {}).get("regularMarketPrice"))
        exp_ts = int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp())
        results.append({"quote": {"regularMarketPrice": spot}, "options": [{"expirationDate": exp_ts, "calls": option_rows(oc.calls, spot), "puts": option_rows(oc.puts, spot)}]})
        time.sleep(0.4)
    if results:
        api("POST", "/api/terminal/ingest", {"kind": "options", "ticker": ticker, "results": results})
    return len(results)


LABELS = {"0q": "Trimestre en cours", "+1q": "Trimestre suivant", "0y": "Exercice en cours", "+1y": "Exercice suivant"}


def consensus(sym):
    tk = yf.Ticker(sym)
    ee = tk.earnings_estimate
    er = tk.eps_revisions
    rows = {"quarterly": [], "yearly": []}
    if ee is not None and not ee.empty:
        for period, r in ee.iterrows():
            rev = er.loc[period] if er is not None and not er.empty and period in er.index else None
            item = {"period": LABELS.get(period, str(period)), "eps": num(r.get("avg")), "high": num(r.get("high")), "low": num(r.get("low")),
                    "n": num(r.get("numberOfAnalysts")), "up": num(rev.get("upLast30days")) if rev is not None else None,
                    "down": num(rev.get("downLast30days")) if rev is not None else None}
            rows["yearly" if str(period).endswith("y") else "quarterly"].append(item)
    surprises = []
    eh = tk.earnings_history
    if eh is not None and not eh.empty:
        for q, r in eh.sort_index(ascending=False).iterrows():
            sp = num(r.get("surprisePercent"))
            surprises.append({"period": str(q)[:10], "date": "", "eps": num(r.get("epsActual")), "consensus": num(r.get("epsEstimate")), "surprisePct": sp * 100 if sp is not None else None})
    pt = tk.analyst_price_targets or {}
    rec = tk.recommendations
    r0 = rec.iloc[0] if rec is not None and not rec.empty else None
    target = {"mean": num(pt.get("mean")), "high": num(pt.get("high")), "low": num(pt.get("low")),
              "buy": (integer(r0.get("strongBuy")) + integer(r0.get("buy"))) if r0 is not None else None,
              "hold": integer(r0.get("hold")) if r0 is not None else None,
              "sell": (integer(r0.get("sell")) + integer(r0.get("strongSell"))) if r0 is not None else None}
    if not rows["quarterly"] and not rows["yearly"] and not surprises and target["mean"] is None:
        return None
    return {"symbol": sym, "source": "Yahoo Finance (consensus LSEG), révisions sur 30 jours", **rows, "surprises": surprises, "target": target}


EIA_SERIES = ["PET.WCESTUS1.W", "NG.NW2_EPG0_SWO_R48_BCF.W"]


def snapshot_eia():
    """Stocks hebdomadaires de pétrole et de gaz (EIA) : l'EIA bloque les serveurs Vercel."""
    key = os.environ.get("EIA_API_KEY", "").strip().strip('"').strip("'")
    if not key:
        print("EIA : secret EIA_API_KEY absent, relevé ignoré")
        return 0
    series = {}
    for sid in EIA_SERIES:
        url = f"https://api.eia.gov/v2/seriesid/{sid}?api_key={key}&length=110"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "application/json"}), timeout=60) as r:
                data = json.loads(r.read()).get("response", {}).get("data", [])
            series[sid] = [{"period": d.get("period"), "value": num(d.get("value"))} for d in data if num(d.get("value")) is not None]
            print(f"EIA {sid} : {len(series[sid])} semaines")
        except Exception as e:
            print(f"EIA {sid} : échec ({e})")
    if series:
        api("POST", "/api/terminal/ingest", {"kind": "eia", "series": series})
    return len(series)


def main():
    if not APP or not SECRET:
        print("ÉCHEC : secrets APP_URL et CRON_SECRET requis.")
        sys.exit(1)
    lists = api("GET", "/api/terminal/ingest")
    ok = fail = 0
    try:
        ok += snapshot_eia()
    except Exception as e:
        print(f"EIA : échec ({e})")
    if MODE in ("options", "all"):
        for t in lists.get("options", []):
            try:
                n = snapshot_options(t)
                print(f"options {t} : {n} échéances")
                ok += 1
            except Exception as e:  # un sous-jacent en échec n'arrête pas les autres
                print(f"options {t} : échec ({e})")
                fail += 1
    if MODE in ("consensus", "all"):
        items = {}
        for s in lists.get("consensus", []):
            try:
                c = consensus(s)
                if c:
                    items[s] = c
                print(f"consensus {s} : {'ok' if c else 'vide'}")
            except Exception as e:
                print(f"consensus {s} : échec ({e})")
                fail += 1
            time.sleep(0.3)
            if len(items) >= 20:
                api("POST", "/api/terminal/ingest", {"kind": "consensus", "items": items})
                ok += len(items)
                items = {}
        if items:
            api("POST", "/api/terminal/ingest", {"kind": "consensus", "items": items})
            ok += len(items)
    print(f"Terminé : {ok} envois, {fail} échecs")
    if ok == 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
