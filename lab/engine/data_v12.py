"""Recherche v12 — données journalières gratuites (Yahoo via yfinance, FRED, site de la Fed), mises en cache dans data/v12/.

Aucune clé API, aucun service payant. Lancer une fois : `.venv/bin/python data_v12.py`.
"""
from __future__ import annotations

import io
import re
import time
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

DIR = Path("data/v12")

# ─── Univers ─────────────────────────────────────────────────────────────────
# classe -> {ticker: (nom, spread en % du prix, type de financement)}
# spreads : valeurs typiques d'un courtier CFD grand public (Capital.com et équivalents) en 2024-2026 ;
# appliqués aussi à 2000-2017, où ils étaient plutôt plus larges (léger optimisme, signalé).
FX = {t: (t, sp, "fx") for t, sp in {
    "EURUSD": 0.008, "GBPUSD": 0.012, "USDJPY": 0.010, "USDCHF": 0.015, "AUDUSD": 0.015, "USDCAD": 0.015,
    "NZDUSD": 0.020, "EURJPY": 0.015, "GBPJPY": 0.020, "EURGBP": 0.015, "EURCHF": 0.020, "AUDJPY": 0.020,
    "CHFJPY": 0.025, "CADJPY": 0.025, "EURAUD": 0.020}.items()}
# Forex : barres journalières reconstruites depuis les minutes HistData (même source que le robot). Les barres
# journalières Yahoo du forex sont inutilisables : leur « clôture » est le cours du DÉBUT de journée (vérifié).
INDICES = {
    "SPY": ("S&P 500 (SPY)", 0.015), "QQQ": ("Nasdaq 100 (QQQ)", 0.015), "IWM": ("Russell 2000 (IWM)", 0.05), "DIA": ("Dow Jones (DIA)", 0.015),
    "^GDAXI": ("DAX", 0.015), "^FCHI": ("CAC 40", 0.02), "^STOXX50E": ("Euro Stoxx 50", 0.03), "^FTSE": ("FTSE 100", 0.02),
    "^N225": ("Nikkei 225", 0.03), "^HSI": ("Hang Seng", 0.05), "^AXJO": ("ASX 200", 0.02), "^SSMI": ("SMI", 0.03),
    "^IBEX": ("IBEX 35", 0.05), "^AEX": ("AEX", 0.03), "^KS11": ("KOSPI", 0.1), "^BVSP": ("Bovespa", 0.1),
    "EEM": ("Émergents (EEM)", 0.05), "^GSPTSE": ("TSX", 0.03)}
BONDS = {  # ETF obligataires (coupons inclus, prix ajustés). Les contrats à terme Yahoo (ZN=F...) sont écartés :
    # leur clôture est le prix de règlement, en milieu de séance, alors que plus haut/plus bas couvrent toute la séance.
    "TLT": ("Obligations US 20 ans+ (TLT)", 0.03), "IEF": ("Obligations US 7-10 ans (IEF)", 0.03),
    "SHY": ("Obligations US 1-3 ans (SHY)", 0.03), "LQD": ("Oblig. entreprises (LQD)", 0.05)}
COMMOS = {  # ETF seulement (même défaut de clôture sur GC=F, SI=F, HG=F, BZ=F ; le coût de roulement est réel dans un ETF)
    "GLD": ("Or (GLD)", 0.015), "SLV": ("Argent (SLV)", 0.08),
    "USO": ("Pétrole (USO)", 0.05), "UNG": ("Gaz naturel (UNG)", 0.1), "DBA": ("Agricoles (DBA)", 0.1),
    "DBC": ("Matières premières (DBC)", 0.08), "CORN": ("Maïs (CORN)", 0.15), "WEAT": ("Blé (WEAT)", 0.15),
    "SOYB": ("Soja (SOYB)", 0.15), "CPER": ("Cuivre (CPER)", 0.15)}
STOCKS = """AAPL MSFT NVDA AMZN GOOGL META BRK-B TSLA AVGO JPM LLY V UNH XOM MA JNJ PG HD COST ABBV MRK CVX KO PEP WMT BAC
ORCL CRM ADBE AMD NFLX TMO CSCO ACN MCD ABT LIN DHR WFC TXN DIS PM VZ INTU AMGN CMCSA NEE IBM QCOM CAT GE UNP LOW HON SPGI
RTX AXP GS BKNG ISRG MS BLK PFE T SBUX ELV MDT DE LMT PLD GILD ADP MDLZ C SCHW CVS BMY MO TJX SO DUK CL MMM USB BK GD EMR
NKE UPS COP AMT CI MET AIG F GM INTC COF FDX TGT""".split()
SECTORS = "XLK XLF XLE XLV XLY XLP XLI XLB XLU XLRE XLC".split()
US_ETF = []
CRYPTO = {"BTC-USD": ("Bitcoin", 0.5), "ETH-USD": ("Ether", 0.6)}
RATES = "^TNX ^IRX ^FVX ^TYX ^VIX ^VIX3M".split()
# marchés du robot (pour une copie du robot sur données Yahoo, 2000-2026) — tickers de bot-calc.ts
ROBOT_YAHOO = {"XAUUSD": "GC=F", "NSXUSD": "NQ=F", "SPXUSD": "ES=F", "GBPUSD": "GBPUSD=X", "EURUSD": "EURUSD=X",
               "UKXGBP": "^FTSE", "JPXJPY": "NIY=F", "XAGUSD": "SI=F", "BCOUSD": "BZ=F", "USDJPY": "USDJPY=X",
               "EURJPY": "EURJPY=X", "GBPJPY": "GBPJPY=X", "CHFJPY": "CHFJPY=X", "EURGBP": "EURGBP=X"}

FRED = {"USD": "IR3TIB01USM156N", "EUR": "IR3TIB01EZM156N", "JPY": "IR3TIB01JPM156N", "GBP": "IR3TIB01GBM156N",
        "CHF": "IR3TIB01CHM156N", "AUD": "IR3TIB01AUM156N", "CAD": "IR3TIB01CAM156N", "NZD": "IR3TIB01NZM156N"}


def yahoo_ticker(t):
    return t + "=X" if t in FX else t


def all_tickers():
    t = [yahoo_ticker(x) for x in FX] + list(INDICES) + list(BONDS) + list(COMMOS) + STOCKS + SECTORS + US_ETF + list(CRYPTO) + RATES
    t += list(ROBOT_YAHOO.values())
    return sorted(set(t))


def fname(t):
    return DIR / (re.sub(r"[^A-Za-z0-9]", "_", t) + ".parquet")


def download_yahoo(tickers, force=False):
    import yfinance as yf
    todo = [t for t in tickers if force or not fname(t).exists()]
    for k in range(0, len(todo), 20):
        chunk = todo[k:k + 20]
        df = yf.download(chunk, start="1999-01-01", end="2026-12-12", auto_adjust=False, progress=False, group_by="ticker", threads=True)
        for t in chunk:
            try:
                d = df[t].dropna(how="all")
            except KeyError:
                print("absent :", t, flush=True)
                continue
            d = d.rename(columns=str.lower).rename(columns={"adj close": "adj"})
            if len(d) < 100:
                print("trop court :", t, len(d), flush=True)
                continue
            d.to_parquet(fname(t))
        print(f"{min(k + 20, len(todo))}/{len(todo)}", flush=True)
        time.sleep(1)


def download_fred():
    out = {}
    for cur, sid in FRED.items():
        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}"
        txt = urllib.request.urlopen(url, timeout=60).read().decode()
        s = pd.read_csv(io.StringIO(txt), index_col=0, parse_dates=True).iloc[:, 0]
        out[cur] = pd.to_numeric(s, errors="coerce")
    pd.DataFrame(out).to_parquet(DIR / "fred_taux3m.parquet")


def fetch(url):
    import subprocess
    return subprocess.run(["curl", "-s", "-f", "-m", "60", url], capture_output=True, check=True).stdout.decode("utf-8", "ignore")


def download_fomc():
    """Dates des réunions programmées du FOMC (dernier jour = jour de l'annonce), depuis les pages publiques de la Fed."""
    months = "January February March April May June July August September October November December".split()
    dates = []
    pat = re.compile(r"(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:-(?:(January|February|March|April|May|June|July|August|September|October|November|December)\s+)?(\d{1,2}))?\s+Meeting")
    pages = [(y, f"https://www.federalreserve.gov/monetarypolicy/fomchistorical{y}.htm") for y in range(2000, 2021)]
    for y, url in pages:
        try:
            html = fetch(url)
        except Exception as e:
            print("FOMC", y, e)
            continue
        for m in pat.finditer(html):
            mo = m.group(3) or m.group(1)
            day = int(m.group(4) or m.group(2))
            dates.append(pd.Timestamp(y, months.index(mo) + 1, day))
    # années récentes : page du calendrier (sections par année)
    html = fetch("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm")
    parts = re.split(r">\s*(\d{4}) FOMC Meetings\s*<", html)
    for i in range(1, len(parts), 2):
        y = int(parts[i])
        for m in re.finditer(r'fomc-meeting__month[^>]*>\s*<strong>([A-Za-z/]+)</strong>.*?fomc-meeting__date[^>]*>([\d\-*]+)', parts[i + 1], re.S):
            mo = m.group(1).split("/")[-1]
            day = int(re.findall(r"\d+", m.group(2))[-1])
            mo_full = next(x for x in months if x.startswith(mo[:3]))
            dates.append(pd.Timestamp(y, months.index(mo_full) + 1, day))
    # corrections vérifiées à la main : réunions manquantes sur les pages, et deux dates qui ne sont pas des annonces
    dates = set(dates) - {pd.Timestamp("2003-09-15"), pd.Timestamp("2025-08-22")}
    dates |= {pd.Timestamp("2017-02-01"), pd.Timestamp("2017-11-01"), pd.Timestamp("2018-08-01")}
    s = pd.Series(sorted(dates))
    s.to_frame("date").to_parquet(DIR / "fomc.parquet")
    return s


if __name__ == "__main__":
    DIR.mkdir(parents=True, exist_ok=True)
    download_yahoo(all_tickers())
    if not (DIR / "fred_taux3m.parquet").exists():
        download_fred()
    f = download_fomc()
    print("FOMC :", len(f), f.min(), f.max())
    print(f.groupby(f.dt.year).size().to_string())
