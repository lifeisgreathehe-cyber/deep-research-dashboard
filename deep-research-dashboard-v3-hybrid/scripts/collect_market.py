import datetime
import json
import os
import requests

TICKERS = [t.strip() for t in os.environ.get("TARGET_TICKERS", "002350,102710,014830,005930").split(",") if t.strip()]

def fetch_naver_quote(code: str):
    url = f"https://m.stock.naver.com/api/stock/{code}/basic"
    try:
        r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=12)
        if r.status_code == 200:
            data = r.json()
            return {
                "code": code,
                "name": data.get("stockName", code),
                "market": data.get("stockExchangeType", {}).get("name", "KRX"),
                "price": data.get("closePrice"),
                "change": data.get("compareToPreviousClosePrice"),
                "change_pct": data.get("fluctuationsRatio"),
                "market_cap": data.get("marketValue"),
                "per": data.get("perRatio"),
                "pbr": data.get("pbrRatio"),
                "dividend_yield": data.get("dividendYieldRatio"),
                "source": "Naver/KRX snapshot",
                "updated_at": datetime.datetime.utcnow().isoformat() + "Z"
            }
    except Exception as e:
        return {"code": code, "error": str(e), "source": "KRX snapshot"}
    return {"code": code, "source": "KRX snapshot"}

def main():
    os.makedirs("data/market", exist_ok=True)
    index_summary = {}
    for code in TICKERS:
        snap = fetch_naver_quote(code)
        with open(f"data/market/{code}.json", "w", encoding="utf-8") as f:
            json.dump(snap, f, ensure_ascii=False, indent=2)
        index_summary[code] = snap
    with open("data/market/index.json", "w", encoding="utf-8") as f:
        json.dump({
            "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
            "tickers": index_summary
        }, f, ensure_ascii=False, indent=2)
    print(f"Collected market snapshots for {len(TICKERS)} tickers.")

if __name__ == "__main__":
    main()
