import datetime
import json
import os

def main():
    os.makedirs("data/broker", exist_ok=True)
    consensus_path = "data/broker/consensus.json"
    if not os.path.exists(consensus_path):
        seed = {
            "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
            "source": "Broker Consensus & Research Merge",
            "items": {
                "002350": {"target_price": None, "op_2026e": 1280, "op_2027e": 1462, "note": "SESO 보고서·하나증권 관세 추정 병합"},
                "102710": {"target_price": None, "op_2026e": 962, "op_2027e": 1223, "note": "SESO 보고서·메모리 증설 컨센서스 병합"},
                "014830": {"target_price": None, "op_2026e": None, "op_2027e": None, "note": "유니드 정량·리포트 병합 대기"}
            }
        }
        with open(consensus_path, "w", encoding="utf-8") as f:
            json.dump(seed, f, ensure_ascii=False, indent=2)
    print("Broker consensus merge ready.")

if __name__ == "__main__":
    main()
