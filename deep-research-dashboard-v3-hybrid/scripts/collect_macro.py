import datetime
import json
import os
import requests

KOSIS_KEY = os.environ.get("KOSIS_API_KEY", "").strip()

def main():
    os.makedirs("data/macro", exist_ok=True)
    macro_payload = {
        "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "sources": {
            "kosis": {"configured": bool(KOSIS_KEY), "note": "산업활동동향(생산·출하·재고) 연동 슬롯"},
            "customs": {"note": "관세청 품목별 수출입 실적(HS코드) 연동 슬롯"},
            "kospi_repo_ref": "https://lifeisgreathehe-cyber.github.io/kospi-data/"
        },
        "indicators": {}
    }

    if KOSIS_KEY:
        try:
            url = "https://kosis.kr/openapi/Param/statisticsParameterData.do"
            params = {
                "method": "getList",
                "apiKey": KOSIS_KEY,
                "itmId": "ALL",
                "objL1": "ALL",
                "format": "json",
                "jsonVD": "Y",
                "prdSe": "M",
                "newEstPrdCnt": "12",
                "orgId": "101",
                "tblId": "DT_1F22001"
            }
            r = requests.get(url, params=params, timeout=15)
            if r.status_code == 200:
                macro_payload["indicators"]["kosis_raw_sample"] = r.json()[:24]
        except Exception as e:
            macro_payload["kosis_error"] = str(e)

    with open("data/macro/latest.json", "w", encoding="utf-8") as f:
        json.dump(macro_payload, f, ensure_ascii=False, indent=2)
    print("Updated data/macro/latest.json")

if __name__ == "__main__":
    main()
