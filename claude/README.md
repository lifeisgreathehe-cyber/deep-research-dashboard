# Claude 정성분석 리포트 대시보드

https://lifeisgreathehe-cyber.github.io/deep-research-dashboard/claude/

- 화면과 숫자는 상위 폴더의 제미나이 대시보드와 같은 코드(`../app.js`, `../report.js`, `../parts.js`)를 그대로 씁니다. `config.js`의 `window.DR_CFG`가 이 화면을 "붙여넣기 없는 Claude 원고 모드"로 바꿉니다.
- 정성 분석은 제미나이 요청문과 같은 6부 50개 항목(parts.js)에 Claude가 직접 답한 원고이고, `qual/<종목코드>.json`(schema dr-qual-2)에 있습니다. 기업명을 치면 이 파일을 바로 읽어 보여 줍니다.
- 기존 대시보드의 판단(적정가·시나리오·원고)은 옮기지 않고, 사업보고서·IR·뉴스·증권사 리포트를 보고 독자적으로 분석합니다. 이 회사의 과거 실적·주가 숫자는 요청문의 '확정 숫자'만 씁니다.
- `queue.json`: 작성 목록(order)과 원고가 있는 회사(done). 자동 예약 없이 채진이 고른 종목을 차례로 씁니다.
- 원고에는 키·개인 정보를 넣지 않습니다(공개 저장소).

## 비밀번호 잠금 (1/1 채진: "나만 볼 수 있도록")
- 화면은 `lock/lock.js`가 비밀번호를 받아야 열려요. 같은 비밀번호로 산업 대시보드(kcosmetics-dashboard)까지 한 번에 열려요(같은 주소 아래라 브라우저가 열쇠를 함께 씀).
- 저장소가 공개라서 **원고 파일은 암호문으로만 올립니다.** `qual/<코드>.json`과 `queue.json`은 `{"drlock":1,...}` 형식이고, 비밀번호로 푼 열쇠가 있어야 읽혀요.
- 원고를 새로 쓰거나 고친 뒤 커밋 전에 반드시: `node tools/seal.mjs claude/qual/<코드>.json claude/queue.json` → `node tools/seal.mjs --check`가 통과해야 해요. 평문을 한 번이라도 커밋하면 공개 기록에 영구히 남아요.
- 암호화는 공개키(`lock/key.json`의 pub)만 쓰므로 비밀번호가 필요 없어요. 비밀번호는 채진만 알고, 채팅·저장소 어디에도 두지 않아요.
- 새 원고를 더할 때 queue.json(암호문, 비밀번호 없이는 못 고침)은 건드리지 않아요. 대신 ① `config.js`의 codes에 코드 추가 ② `claude/queue.d/<코드>.json`에 `{"code":"<코드>","head":"<headline>"}` 작성 ③ `node tools/seal.mjs claude/qual/<코드>.json claude/queue.d/<코드>.json` ④ `node tools/seal.mjs --check`. 화면이 queue.json과 queue.d 조각을 합쳐 목록을 만들어요.
