import json
import os
import requests

CANDIDATE_URLS = [
    "https://lifeisgreathehe-cyber.github.io/kcosmetics-dashboard/data/manifest.json",
    "https://lifeisgreathehe-cyber.github.io/kcosmetics-dashboard/docs/data/manifest.json",
    "https://raw.githubusercontent.com/lifeisgreathehe-cyber/kcosmetics-dashboard/main/docs/data/summary.json",
    "https://raw.githubusercontent.com/lifeisgreathehe-cyber/kcosmetics-dashboard/main/data/summary.json",
]

def main():
    os.makedirs("data/kcosmetics_cache", exist_ok=True)
    fetched = None
    used_url = None
    for url in CANDIDATE_URLS:
        try:
            r = requests.get(url, timeout=15)
            if r.status_code == 200:
                fetched = r.json()
                used_url = url
                break
        except Exception:
            continue

    payload = {
        "source": "kcosmetics-dashboard",
        "used_url": used_url,
        "status": "ok" if fetched is not None else "fallback_empty",
        "data": fetched or {}
    }
    with open("data/kcosmetics_cache/latest.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"kcosmetics sync status: {payload['status']} ({used_url})")

if __name__ == "__main__":
    main()
