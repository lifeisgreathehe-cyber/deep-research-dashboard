# Deep Research Dashboard v3 (Hybrid Architecture)

1. **수집 계층 (GitHub Actions: `.github/workflows/update-research-data.yml`)**
   - `scripts/collect_dart.py` → `data/dart/{종목코드}.json`
   - `scripts/collect_market.py` → `data/market/{종목코드}.json`
   - `scripts/collect_macro.py` → `data/macro/latest.json` (KOSIS·관세청·`kospi-data` 연계)
   - `scripts/merge_broker.py` → `data/broker/consensus.json`
   - `scripts/sync_kcosmetics.py` → `data/kcosmetics_cache/latest.json` (`kcosmetics-dashboard` 공개 스냅샷 동기화)

2. **분석·표시 계층 (GitHub Pages: `index.html`)**
   - 저장소 내 정량 JSON과 `kcosmetics-dashboard` 캐시를 먼저 읽고, Gemini API의 `google_search` 도구로 최신 주가·이슈·증권사 코멘트를 보강합니다.

3. **GitHub Secrets 설정**
   - `DART_API_KEY` (선택)
   - `KOSIS_API_KEY` (선택)
