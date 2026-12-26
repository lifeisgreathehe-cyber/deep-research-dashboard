# Claude 정성분석 리포트 대시보드

https://lifeisgreathehe-cyber.github.io/deep-research-dashboard/claude/

- 화면과 숫자는 상위 폴더의 제미나이 대시보드와 같은 코드(`../app.js`, `../report.js`, `../parts.js`)를 그대로 씁니다. `config.js`의 `window.DR_CFG`가 이 화면을 "붙여넣기 없는 Claude 원고 모드"로 바꿉니다.
- 정성 분석은 제미나이 요청문과 같은 6부 50개 항목(parts.js)에 Claude가 직접 답한 원고이고, `qual/<종목코드>.json`(schema dr-qual-2)에 있습니다. 기업명을 치면 이 파일을 바로 읽어 보여 줍니다.
- 기존 대시보드의 판단(적정가·시나리오·원고)은 옮기지 않고, 사업보고서·IR·뉴스·증권사 리포트를 보고 독자적으로 분석합니다. 이 회사의 과거 실적·주가 숫자는 요청문의 '확정 숫자'만 씁니다.
- `queue.json`: 작성 목록(order)과 원고가 있는 회사(done). 자동 예약 없이 채진이 고른 종목을 차례로 씁니다.
- 원고에는 키·개인 정보를 넣지 않습니다(공개 저장소).
