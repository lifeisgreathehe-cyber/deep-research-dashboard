# 제미나이 정성 분석 공유본

여기에 `<종목코드>.json`(예: `005930.json`)을 올리면 어느 기기에서 화면을 열어도 그 분석이 보여요.

1. 화면의 **6. 제미나이 연결** 탭에서 분석을 적용한 뒤 **파일로 내려받기**를 눌러요.
2. 이 폴더에서 **Add file → Upload files**로 그 파일을 올리고 **Commit changes**를 눌러요.

- 이 저장소는 공개예요. 키나 개인 정보는 넣지 마세요.
- 1/1부터 비밀번호 잠금: 비밀번호를 만든 뒤 "파일로 내려받기"는 암호화된 파일을 줘요. 그대로 올리면 비밀번호를 아는 사람만 읽을 수 있어요. 직접 만든 평문 파일은 `node tools/seal.mjs qual/<코드>.json`으로 암호화한 뒤 올려 주세요.
- 파일 안의 숫자(시나리오 적정가 등)는 화면에서 언제나 "제미나이 추정"으로 따로 표시되고, 공시·시세 자동 숫자를 바꾸지 않아요.
- 같은 회사를 브라우저에 더 최근에 붙여 넣었다면 그 브라우저에서는 그쪽이 먼저 보여요.

## 양식 칸 (schema dr-qual-1)
글: summary, business, products, industry, moat, fisher, lynch, management, outlook, opinion
목록: catalysts, risks, signals, moat_strong, moat_weak, drivers, wrong_if, unverified
표·묶음: product_table(제품별 product·use·how_made·share·customers·competitors), earnings_change(period·volume·price·cost·verdict·reason), gurus, scenarios, sources(title·date·url)
예전에 저장한 분석(새 칸이 없는 것)도 그대로 열려요.

## 6부 나눠 받기 (schema dr-qual-2, 12/26부터 기본)
- 요청문은 `parts.js`의 6부(P1 현재 상황·비즈니스 모델, P2 경쟁력·산업, P3 역사·지배구조·주주환원, P4 비용·설비·전략·재무, P5 실적 원인·전망, P6 시장의 시각·투자 판단)로 나뉘고, 항목마다 최소 글자 수가 있어요.
- 제미나이 답은 JSON이 아니라 `@@DRQ2 종목=… 부=…`, `@@섹션 항목id 제목`, `@@해당없음 이유`, `@@데이터`(작은 JSON), `@@끝` 표식 사이의 마크다운이에요.
- 저장 형식: `sections`{항목id: {title, body(마크다운), na_reason, at}}, `parts`{P1: 받은 시각}, 그리고 위의 표·목록 칸. 붙여 넣을 때마다 들어온 항목만 바뀌고 나머지는 그대로예요.
- 최소 분량의 60%보다 짧으면 '짧음'으로 표시하고, '빠진·짧은 항목 다시 요청'으로 그 항목만 다시 받아요.
- 12/26 추가: 제미나이 답은 코드 상자 하나에 담아 오고(복사 버튼 한 번), 한 답에 다 못 쓰면 `@@계속` → "이어서". 상자 여러 개를 이어 붙여 한 번에 적용해도 돼요. 항목마다 `> 핵심:` 한 줄, 본문 끝 `@@출처` 목록(화면에서 리포트 맨 끝 '참고 자료'로 모음).
- 리포트 모양은 `report.js` + `report.css`(window.DRReport)로 그려요. 다른 화면도 이 두 파일을 그대로 가져다 쓰면 같은 모양이 돼요.
