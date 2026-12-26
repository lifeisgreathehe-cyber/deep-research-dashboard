# 심층 기업분석 화면 (Deep Research Dashboard)

https://lifeisgreathehe-cyber.github.io/deep-research-dashboard/

- **숫자**: [kcosmetics-dashboard](https://github.com/lifeisgreathehe-cyber/kcosmetics-dashboard)가 매일 자동으로 모아 GitHub Pages에 올린 공개 파일을 화면이 직접 읽어요(실적·재무 10년, 시세, 지분, 배당, 5년 시나리오, 자동 체크리스트, 뉴스, IR). 전체 약 2,500개 종목.
  이 저장소는 DART·KOSIS를 직접 부르지 않고, 자료를 복사해 두지도 않아요. 그래서 API 키가 필요 없고, 기존 대시보드의 하루 호출 한도를 나눠 쓰지 않아요.
- **정성 분석**: `6. 제미나이 연결` 탭에서 6부로 나뉜 요청문(P1~P6)을 하나씩 복사해 제미나이 채팅에 붙여 넣고, 돌아온 답을 붙여 넣어요. 붙여 넣을 때마다 이미 받은 부와 합쳐지고, 짧거나 빠진 항목만 다시 요청할 수 있어요. 제미나이 숫자는 언제나 "제미나이 추정"으로 따로 보여 주고 자동 숫자를 바꾸지 않아요.
- **다른 기기에서 보기**: 분석을 `qual/<종목코드>.json`으로 올리면 모든 기기에서 보여요([qual/README.md](qual/README.md)).
- **보안**: 페이지는 저장소 안의 스크립트만 실행하고(Content-Security-Policy), 붙여 넣은 글은 글자로만 그려요. Gemini API 키(선택 기능)는 기본으로 저장하지 않고 Google API로만 보내요.

파일: `index.html`(화면), `app.js`(동작), `style.css`, `vendor/chart.umd.min.js`(Chart.js 4.6.4, MIT).
