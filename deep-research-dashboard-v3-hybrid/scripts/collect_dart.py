import datetime
import json
import os
import requests

TICKERS = [t.strip() for t in os.environ.get("TARGET_TICKERS", "002350,102710,014830,005930").split(",") if t.strip()]
DART_KEY = os.environ.get("DART_API_KEY", "").strip()

def main():
    os.makedirs("data/dart", exist_ok=True)
    for code in TICKERS:
        out_path = f"data/dart/{code}.json"
        existing = {}
        if os.path.exists(out_path):
            with open(out_path, "r", encoding="utf-8") as f:
                existing = json.load(f)

        record = {
            "code": code,
            "source": "OpenDART",
            "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
            "api_configured": bool(DART_KEY),
            "filings": existing.get("filings", []),
            "financials_summary": existing.get("financials_summary", {})
        }

        if DART_KEY:
            # 최근 공시 목록 조회 (corp_code 매핑 테이블이 있는 경우 확장 가능)
            try:
                params = {
                    "crtfc_key": DART_KEY,
                    "bgn_de": "20250101",
                    "page_count": 20
                }
                r = requests.get("https://opendart.fss.or.kr/api/list.json", params=params, timeout=15)
                if r.status_code == 200:
                    payload = r.json()
                    if payload.get("status") == "000":
                        matched = [x for x in payload.get("list", []) if x.get("stock_code") == code]
                        record["filings"] = matched[:10]
            except Exception as e:
                record["error"] = str(e)

        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(record, f, ensure_ascii=False, indent=2)
    print(f"Processed DART metadata for {len(TICKERS)} tickers.")

if __name__ == "__main__":
    main()
